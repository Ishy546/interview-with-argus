# Findings

## Baseline

I wanted to find out why comparing 120 retirement strategies was taking around six seconds. The original API took a median of 6,095 ms. I ran the profiler and found that about 92% of the time was going to `simulate_path`, with another 4% spent generating return paths. A 12-option test also made over 9.7 million function calls.

## Changes and results

The first thing I changed was the baseline calculation. The engine was recalculating the same baseline for every option, so I moved it outside the loop. This cut the number of evaluations from 240 to 121 and brought the median down to 3,110 ms.

Next, I rewrote the simulation with NumPy. Instead of looping through each market path in Python, it processes all the paths together. That brought the median down to 1,168 ms.

There was still more time to save. Looking at the profiler again, I found that `evaluate_plan` was spending about 6.7 ms converting the return paths into a NumPy array. I traced this back to `generate_return_paths`, which was already producing an array but converting it to Python lists before returning. I changed it to return the array directly, removing the repeated conversion. The final median was **224.5 ms, about 27× faster than the original**.

| Benchmark | Median | Speedup |
| --- | ---: | ---: |
| Original | 6,095 ms | — |
| Baseline calculated once | 3,110 ms | 2.0× |
| NumPy rewrite | 1,168 ms | 5.2× |
| Removed repeated conversion | **224.5 ms** | **27×** |

I used different plans for each request and did not use response caching. Tests were run on an Intel i7-1185G7 (8 threads), with 7.7 GB available to WSL2 and Python 3.13.14.

## Correctness

I wanted to make sure the optimizations did not change the actual results. The withdrawal order, rebalancing rules, fund fees, shortfall handling, success threshold, and calculation order all stay the same.

I compared the new engine against an untouched copy of the original, except for import lines. All 38 committed tests pass, and five deliberately introduced bugs were caught. I also ran a separate check against 215 random plans. All 36,670 option results matched, with up to 60 return paths per plan.

The rules I checked were:
- Withdraw cash first, then bonds, then equities.
- Rebalance using the same target allocations and drift threshold.
- Apply the same fund fees.
- Calculate shortfalls and survival the same way.
- Keep the same success threshold and ending-balance calculations.
- Preserve calculation order to avoid rounding differences.

## UI

I updated the frontend so users can edit their plan and compare the available strategies. I also fixed a ranking issue where the API could recommend spending more even when no option reached the target. The UI now highlights the closest option instead.

In a production build, the page updated in about 0.46 seconds, including the 0.2-second debounce. All browser checks passed, including the late-response test. Before these changes, the page waited for the roughly six-second API response, although I didn't measure that separately in a browser.

## Rejected and next steps

I considered caching, but it wouldn't help much when each request contains a plan the engine hasn't evaluated before. I also kept the existing strategy catalog rather than building a custom what-if builder. The existing charts were enough, so I didn't add another chart library.

I kept Python's original summation method because `np.sum` introduced small rounding differences.

The first request after startup took about 240 ms, and 20,000 return paths took about 1.65 seconds. A 50-year plan with 330 options still takes about 1.4 seconds. I tried an earlier version that evaluated several options together, and it completed the same plan in about 0.46 seconds. That's probably the first thing I'd work on next. If the strategy catalog gets much larger, I'd also look into parallel processing. Response time currently grows with the number of options.

One other thing worth noting: the frontend ignores outdated responses, but those requests still finish running on the server.

## Reproducing the checks

Run from `backend/`:

```bash
uv run pytest tests/test_equivalence.py -q
uv run python -m benchmarks.bench_api
```

The API needs to be running on port 8000 for the benchmark. The random-plan and browser checks were run separately and aren't all part of the committed test suite.

## AI assistance

I used AI to help put together the benchmark and test scripts. I used them to measure the changes and check the new engine against the original. The additional random-plan and browser checks aren't all included in the repository.