"""Stateless sequence evaluation. All times are observation times, never CPU time."""

from backend.app.algorithms.clustering import cluster, contains, quiet_at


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
