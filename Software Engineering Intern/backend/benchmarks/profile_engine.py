"""Show where engine time goes. Run from backend/: uv run python -m benchmarks.profile_engine

Profiling slows the code down, so use this for proportions and bench_api.py for real timings.
"""

import cProfile
import pstats

from app.explorer import explore_what_ifs
from app.scenarios import default_plan, default_what_if_options, generate_return_paths

plan = default_plan()
options = default_what_if_options()[::10]  # 12 of the 120 options, from all three categories

profiler = cProfile.Profile()
profiler.enable()
paths = generate_return_paths()
explore_what_ifs(plan, options, paths)
profiler.disable()
pstats.Stats(profiler).strip_dirs().sort_stats("tottime").print_stats(10)
