"""Run the live image API, then evaluate independent series with simulated clocks."""

import json
from pathlib import Path
from statistics import mean
from time import perf_counter
import httpx

root = Path(__file__).resolve().parents[1]
client = httpx.Client(base_url="http://127.0.0.1:8050", trust_env=False, timeout=60)
times = []


def read(group):
    images = []
    for i in range(1, 17):
        data = (root / f"sample_data/{group}/{i:02d}.png").read_bytes()
        start = perf_counter()
        result = (
            client.post(
                "/api/analyze", files={"file": ("frame.png", data, "image/png")}
            )
            .raise_for_status()
            .json()
        )
        times.append(round(1000 * (perf_counter() - start), 1))
        images.append(result["points"])
    return images


results = {}


def check(name, images, interval, expect, **options):
    payload = dict(frames=images, interval=interval, **options)
    response = client.post("/api/evaluate", json=payload).raise_for_status().json()
    events = response["events"]
    correct = [e["kind"] for e in events] == expect
    counts = [r["total"] for r in response["rows"]]
    results[name] = dict(
        interval=interval,
        options=options,
        expected=expect,
        events=events,
        correct=correct,
        counts=counts,
        peak=[r["peak"] for r in response["rows"]],
    )
    print(name, correct, events, counts[:8])


p = read("plaza")
w = read("winter")
for key, data in [("plaza", p), ("winter", w)]:
    check(key + "_rise", data[:4], 10, ["rise"])
    check(key + "_stay", data[4:8], 60, ["stay"])
    check(key + "_pass", data[12:], 60, [])
check("queue_no_exemption", p[8:12], 60, [])
check("queue_whitelist", p[8:12], 60, [], queue=[0.04, 0.29, 0.88, 0.8])
check("show_whitelist", p[4:8], 60, [], show=[0.2, 0.31, 0.84, 0.84])
check("time_whitelist", p[:4], 10, [], quiet=[48600, 54000])
# 121 observations, 120 steps. Repeat only normal scenes, no whitelists.
check("hour_replay", (w[8:] * 16)[:121], 30, [])
result = dict(
    device=client.get("/api/status").json(),
    scenarios=results,
    ms=times,
    avg_ms=round(mean(times), 1),
    max_ms=max(times),
)
print(result["avg_ms"], result["max_ms"])
(root / "deliverables/selftest.json").write_text(
    json.dumps(result, indent=2, ensure_ascii=False)
)
