"""Time POST /api/explore (120 options, 2,000 paths) over HTTP against a running server.

Run from backend/: uv run python -m benchmarks.bench_api [base_url]
Every request uses a different plan, so a response cache cannot hide the real cost.
"""

import json
import os
import platform
import statistics
import sys
import time
import urllib.request

RUNS = 5
base_url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"


def explore_seconds(annual_spending: float) -> float:
    request = urllib.request.Request(
        f"{base_url}/api/explore",
        data=json.dumps({"plan": {"annual_spending": annual_spending}}).encode(),
        headers={"Content-Type": "application/json"},
    )
    started = time.perf_counter()
    with urllib.request.urlopen(request) as response:
        body = json.load(response)
    elapsed = time.perf_counter() - started
    assert len(body["results"]) == 120 and body["num_scenarios"] == 2000
    return elapsed


print(f"{platform.platform()}, Python {platform.python_version()}, {os.cpu_count()} CPUs")
# Offset by the clock so rerunning the script also sends plans the server has not seen.
first_spending = 70_000 + time.time() % 1000
timings = []
for run in range(RUNS):
    timings.append(explore_seconds(first_spending + 1000 * run))
    print(f"run {run + 1}: {timings[-1] * 1000:,.1f} ms")
print(
    f"median {statistics.median(timings) * 1000:,.1f} ms, "
    f"min {min(timings) * 1000:,.1f}, max {max(timings) * 1000:,.1f}"
)
