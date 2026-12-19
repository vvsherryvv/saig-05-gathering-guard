"""Stateless sequence evaluation. All times are observation times, never CPU time."""

import numpy as np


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
