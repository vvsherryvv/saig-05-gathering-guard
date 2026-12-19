import pytest
from fastapi.testclient import TestClient

from backend.app.api.schemas import Series
from backend.app.main import BASE, app
from backend.app.services.gathering import evaluate


def group(n, x=0.5):
    return [(x + (i % 4) * 0.01, 0.45 + (i // 4) * 0.01) for i in range(n)]


def events(frames, **cfg):
    return evaluate(Series(frames=frames, **cfg))["events"]


def test_single():
    assert not events([group(60)])


def test_rise_boundary():
    frames = [group(2), group(12)]
    assert events(frames, interval=60) == [{"index": 1, "kind": "rise"}]
    assert not events(frames, interval=61)


def test_cooldown():
    assert len(events([group(i) for i in (0, 11, 0, 12)], interval=10)) == 1
    assert len(events([group(i) for i in (0, 11, 0, 12)], interval=10, cooldown=0)) == 2


def test_stable_and_moving():
    assert events([group(8)] * 10, interval=60) == [{"index": 3, "kind": "stay"}]
    assert not events([group(8, i) for i in (0.1, 0.4, 0.6, 0.85)], interval=60)
    assert not events([group(8)] * 5, interval=121)


@pytest.mark.parametrize("key", ["queue", "show"])
def test_partial(key):
    cfg = {key: (0, 0, 0.5, 1)}
    a, b = group(12, 0.1), group(12, 0.7)
    assert not events([[], a], **cfg)
    assert events([[], a + b], **cfg)
    assert not events([[], b], roi=(0, 0, 0.5, 1))


def test_midnight():
    assert not events([[], group(12)], start=86390, quiet=(82800, 3600))
    assert not events([[], group(12)], start=3590, quiet=(82800, 3600))
    assert events([[], group(12)], start=3600, quiet=(82800, 3600))
    assert not events([[], group(12)], start=0, interval=60, quiet=(10, 30))


def test_invalid():
    with pytest.raises(ValueError):
        Series(frames=[[]], quiet=(2, 2))
    with pytest.raises(ValueError):
        Series(frames=[[]], roi=(0.5, 0.5, 0.4, 0.4))


def test_pixels():
    with TestClient(app) as c:
        assert (
            c.post("/api/analyze", files={"file": ("x.png", b"abc")}).status_code == 422
        )
        frames = []
        for i in range(1, 5):
            raw = (BASE / "sample_data/plaza" / f"{i:02d}.png").read_bytes()
            frames.append(
                c.post("/api/analyze", files={"file": ("x.png", raw)}).json()["points"]
            )
        assert events(frames) == [{"index": 3, "kind": "rise"}]
