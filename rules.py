"""Stateless sequence evaluation. All times are observation times, never CPU time."""

from typing import Annotated
from pydantic import BaseModel, Field, model_validator
import numpy as np

Unit = Annotated[float, Field(ge=0, le=1)]
Point = tuple[Unit, Unit]
Box = tuple[Unit, Unit, Unit, Unit]


class Series(BaseModel):
    frames: list[Annotated[list[Point], Field(max_length=300)]] = Field(
        min_length=1, max_length=180
    )
    start: int = Field(default=50400, ge=0, lt=86400)
    interval: int = Field(default=10, ge=1, le=600)
    roi: Box = (0, 0, 1, 1)
    queue: Box | None = None
    show: Box | None = None
    quiet: (
        tuple[
            Annotated[int, Field(ge=0, lt=86400)], Annotated[int, Field(ge=0, lt=86400)]
        ]
        | None
    ) = None
    window: int = Field(default=60, ge=5, le=600)
    rise: int = Field(default=10, ge=1, le=300)
    minimum: int = Field(default=8, ge=2, le=300)
    dwell: int = Field(default=180, ge=10, le=3600)
    radius: float = Field(default=0.34, ge=0.05, le=0.7)
    cooldown: int = Field(default=300, ge=0, le=3600)

    @model_validator(mode="after")
    def check(self):
        for b in [self.roi, self.queue, self.show]:
            if b and (b[0] >= b[2] or b[1] >= b[3]):
                raise ValueError("所选区域过小")
        if self.quiet and self.quiet[0] == self.quiet[1]:
            raise ValueError("活动起止时间不能相同")
        return self


def contains(b, p):
    return b is not None and b[0] <= p[0] <= b[2] and b[1] <= p[1] <= b[3]


def quiet_at(span, t):
    if not span:
        return False
    a, b = span
    return (t - a) % 86400 < (b - a) % 86400


def cluster(points, r):
    """Peak local occupancy in normalized image coordinates; no track IDs."""
    if not points:
        return 0, None
    pts = np.array(points)

    # Refine each person-centered neighbourhood once toward its centroid.
    def adjacent(centers):
        return np.square(centers[:, None, :] - pts[None, :, :]).sum(axis=2) <= r * r

    mask = adjacent(pts)
    means = (mask @ pts) / mask.sum(1)[:, None]
    centers = np.concatenate((means, pts))
    counts = adjacent(centers).sum(1)
    peak = counts.max()
    tied = centers[counts == peak]
    center = tied[np.argmin(np.square(tied - pts.mean(0)).sum(1))]
    return int(peak), center.tolist()


def evaluate(s):
    rows = []
    events = []
    history = []
    anchor = None
    since = None
    samples = 0
    previous = set()
    last = {}
    for i, points in enumerate(s.frames):
        t = s.start + i * s.interval
        inside = [p for p in points if contains(s.roi, p)]
        valid = [p for p in inside if not (contains(s.queue, p) or contains(s.show, p))]
        n = len(valid)
        quiet = quiet_at(s.quiet, t)
        # A new session starts after a skipped quiet period, even if no frame was taken inside it.
        crossed = s.quiet and i and (t - s.quiet[0]) % 86400 < s.interval
        if quiet or crossed:
            history.clear()
            anchor = None
            previous.clear()
            last.clear()
        history = [x for x in history if t - x[0] <= s.window]
        base = min(history, key=lambda x: x[1]) if history else None
        delta = n - base[1] if base else None
        peak, center = cluster(valid, s.radius)
        if not quiet and peak >= s.minimum and s.interval <= 120:
            if (
                anchor is None
                or sum((a - b) ** 2 for a, b in zip(center, anchor))
                > (s.radius * 0.55) ** 2
            ):
                anchor = center
                since = t
                samples = 0
            samples += 1
        else:
            anchor = None
        duration = t - since if anchor else 0
        active = set()
        if not quiet:
            history.append((t, n))
            if base and delta >= s.rise:
                active.add("rise")
            if duration >= s.dwell and samples >= 3:
                active.add("stay")
        fired = []
        for kind in sorted(active - previous):
            if t - last.get(kind, -100000) >= s.cooldown:
                events.append(dict(index=i, kind=kind))
                fired.append(kind)
                last[kind] = t
        previous = active
        rows.append(
            dict(
                time=t,
                total=len(inside),
                ignored=len(inside) - n,
                count=n,
                quiet=quiet,
                delta=delta,
                span=t - base[0] if base else None,
                peak=peak,
                center=center,
                duration=duration,
                active=sorted(active),
                fired=fired,
            )
        )
    return dict(rows=rows, events=events)
