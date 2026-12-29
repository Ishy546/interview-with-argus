# Findings

## Baseline

I started by figuring out why comparing 120 retirement strategies took around six seconds. The original API had a median response time of 6,095 ms. Using Python's profiler, I found that about 92% of the time was spent in `simulate_path`, with another 4% spent generating return paths. For a 12-option test, the function-call count was over 9.7 million.

## Before and after

My first change was to calculate the unchanged baseline only once, reducing 240 evaluations to 121. The median fell to 3,110 ms, a 2.0× improvement. I then rewrote the simulation using NumPy so it could process all market paths together instead of one at a time. This brought the median to 1,168 ms.

Finally, I used the profiler to find another bottleneck: the engine was converting the same return paths from lists back into NumPy arrays every time it evaluated an option. Since the paths were already NumPy arrays when generated, I removed that unnecessary conversion. The final median was **224.5 ms, about 27× faster**.

| Benchmark | Median | Speedup |
| --- | ---: | ---: |
| Original | 6,095 ms | — |
| Baseline calculated once | 3,110 ms | 2.0× |
| NumPy rewrite | 1,168 ms | 5.2× |
| Removed repeated conversion | **224.5 ms** | **27×** |

Measurements used different plans for each request, with no response cache. The environment was an Intel i7-1185G7 (8 threads), 7.7 GB available to WSL2, and Python 3.13.14.

## Correctness

Keeping the financial results unchanged was just as important as speed. I preserved the following rules:

- Withdrawals remain in cash → bonds → equities order.
- Rebalancing uses the same target allocations and drift threshold.
- Fund fees are applied in the same way.
- Shortfalls and survival status are calculated consistently.
- The success threshold and ending-balance statistics remain unchanged.
- Calculation order is preserved to avoid unnecessary rounding differences.

I compared the optimized engine against an untouched copy of the original, except for import lines. All 38 committed tests pass, and five deliberately introduced bugs were caught. A separate check of 215 random plans also matched across 36,670 option results, with up to 60 return paths per plan.

## UI

I also updated the frontend so users can edit assumptions and compare strategies directly. One ranking flaw meant that when no option reached the target, the API could recommend spending more; the interface now highlights the closest option instead.

A production build tested in a headless browser updated in about 0.46 seconds, including the 0.2-second debounce. All browser checks passed, including the check for late responses. Before the changes, the page waited for the roughly six-second API call. I did not measure that original experience separately in a browser.

## Rejected and next steps

I considered a few other approaches but did not include them. Caching would not help much when users submit plans the engine has not seen before. I also kept the existing strategy catalog instead of building a custom what-if builder, and did not add a chart library because the existing interface was sufficient. I kept Python's original summation method because `np.sum` produced small rounding differences.

The first request after startup took about 240 ms, and 20,000 return paths took about 1.65 seconds. The main remaining limitation is a 50-year plan with 330 options, which takes about 1.4 seconds. I tested an earlier version that evaluated several options together and completed the same plan in about 0.46 seconds, so batching options together would be my first next step.

For a much larger strategy catalog, I would batch options together to reduce repeated work, then look into parallel processing if that was still not fast enough. Since response time grows with the number of options, this would matter more as the catalog gets larger. Outdated requests are ignored by the frontend but still finish on the server.

## Reproducing the checks

Run these commands from `backend/`:

```bash
uv run pytest tests/test_equivalence.py -q
uv run python -m benchmarks.bench_api
```

The API must be running on port 8000 for the benchmark command. The random-plan and browser checks were run separately and are not all part of the committed test suite.

## AI Assistance

I used AI assistance to help build the benchmark and test scripts. I used those tools to measure performance and check that the changes produced the same results as the original engine. The additional random-plan and browser checks are not all part of the committed test suite.