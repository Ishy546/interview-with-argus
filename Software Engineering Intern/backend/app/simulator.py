from __future__ import annotations

from collections.abc import Sequence

import numpy as np

from app.models import HouseholdPlan, PlanMetrics, WhatIfOption, YearRule
from app.scenarios import ReturnPaths

# Schedule-by-path cells simulated together. Small enough for the working arrays to stay in
# CPU cache, large enough to spread out NumPy's per-call overhead.
_BATCH_CELLS = 16_000

# In the order balances are stored: cash, bonds, equities.
_TARGET_FIELDS = ("target_cash", "target_bond", "target_equity")


def build_schedule(plan: HouseholdPlan, option: WhatIfOption | None = None) -> list[YearRule]:
    """Expand a household plan and optional what-if adjustment into yearly rules."""
    rules: list[YearRule] = []
    base_cash = plan.target_cash_share
    base_bond = plan.target_bond_share
    base_equity = plan.target_equity_share

    for year in range(plan.horizon_years):
        real_spending = plan.annual_spending
        target_cash = base_cash
        target_bond = base_bond
        target_equity = base_equity

        if option is not None:
            if option.category == "spending_step":
                if option.spending_delta is None:
                    raise ValueError(f"Option {option.id} missing spending_delta")
                if year >= option.year:
                    real_spending = max(0.0, plan.annual_spending + option.spending_delta)

            elif option.category == "allocation_step":
                if option.target_equity is None:
                    raise ValueError(f"Option {option.id} missing target_equity")
                if year >= option.year:
                    target_equity = min(option.target_equity, 1.0 - base_cash)
                    target_bond = max(0.0, 1.0 - base_cash - target_equity)

            elif option.category == "glidepath":
                if option.target_equity is None:
                    raise ValueError(f"Option {option.id} missing target_equity")
                end_equity = min(option.target_equity, 1.0 - base_cash)
                if option.year <= 0 or year >= option.year:
                    progress = 1.0
                else:
                    progress = year / option.year
                target_equity = base_equity + progress * (end_equity - base_equity)
                target_bond = max(0.0, 1.0 - base_cash - target_equity)

        rules.append(
            YearRule(
                real_spending=real_spending,
                target_cash=target_cash,
                target_bond=target_bond,
                target_equity=target_equity,
            )
        )

    return rules


def _simulate(
    plan: HouseholdPlan,
    schedules: list[list[YearRule]],
    growth: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Simulate several schedules over every return path, one year at a time.

    ``growth`` has shape (years, assets, paths). Returns ending balances, total shortfalls
    and survival flags, each with shape (schedules, paths).

    Results must match the starter engine bit for bit, so keep the order of the arithmetic.
    """
    shape = (len(schedules), growth.shape[2])
    balances = np.empty((3, *shape))
    balances[0] = plan.initial_cash
    balances[1] = plan.initial_bonds
    balances[2] = plan.initial_equities
    total_shortfall = np.zeros(shape)
    survived = np.ones(shape, dtype=bool)

    # Reused every year to avoid reallocating.
    withdrawal = np.empty(shape)
    total = np.empty(shape)
    drift = np.empty((3, *shape))

    for year, rules in enumerate(zip(*schedules, strict=True)):
        # 1. Compute inflation-adjusted spending for this year.
        inflation = (1.0 + plan.inflation_rate) ** year
        remaining = np.empty(shape)
        remaining[:] = [[rule.real_spending * inflation] for rule in rules]

        # 2. Fund spending in waterfall order: cash -> bonds -> equities.
        for asset in balances:
            np.minimum(asset, remaining, out=withdrawal)
            asset -= withdrawal
            remaining -= withdrawal

        # Any spending still unfunded means all three balances are already exactly zero.
        unfunded = remaining > 1e-9
        if unfunded.any():
            np.add(total_shortfall, remaining, out=total_shortfall, where=unfunded)
            survived &= ~unfunded

        # 3. Rebalance to target weights if drift exceeds band.
        np.add(balances[0], balances[1], out=total)
        total += balances[2]
        targets = np.array([[[getattr(rule, name)] for rule in rules] for name in _TARGET_FIELDS])
        # Depleted paths give 0/0 = NaN, which never exceeds the band, so they stay at zero.
        with np.errstate(invalid="ignore"):
            np.divide(balances, total, out=drift)
        drift -= targets
        np.abs(drift, out=drift)
        rebalance = (drift > plan.rebalance_band).any(axis=0)
        for asset, target in zip(balances, targets, strict=True):
            np.multiply(total, target, out=asset, where=rebalance)

        # 4. Apply annual market returns net of the expense ratio.
        balances *= growth[year][:, np.newaxis, :]

    return balances[0] + balances[1] + balances[2], total_shortfall, survived


def _annual_growth(plan: HouseholdPlan, return_paths: ReturnPaths) -> np.ndarray:
    """Convert (paths, years, assets) returns to (years, assets, paths) growth factors."""
    growth = 1.0 + return_paths.transpose(1, 2, 0)
    growth[:, 1:] -= plan.expense_ratio
    # Balances are never negative, so flooring growth at zero floors balances at zero.
    return np.maximum(growth, 0.0, order="C")


def evaluate_plans(
    plan: HouseholdPlan,
    return_paths: ReturnPaths,
    options: Sequence[WhatIfOption | None],
) -> list[PlanMetrics]:
    """Evaluate the plan once per option across all return paths (``None`` = base plan)."""
    num_scenarios = len(return_paths)
    if num_scenarios == 0:
        raise ValueError("return_paths must not be empty")
    growth = _annual_growth(plan, return_paths)
    schedules = [build_schedule(plan, option) for option in options]
    batch_size = max(1, _BATCH_CELLS // num_scenarios)

    metrics: list[PlanMetrics] = []
    for start in range(0, len(schedules), batch_size):
        endings, shortfalls, survived = _simulate(
            plan, schedules[start : start + batch_size], growth
        )
        medians, p10s = np.percentile(endings, (50, 10), axis=1)
        for i in range(len(endings)):
            success_rate = int(np.count_nonzero(survived[i])) / num_scenarios
            metrics.append(
                PlanMetrics(
                    success_rate=success_rate,
                    meets_target=success_rate >= plan.success_threshold,
                    median_ending_balance=float(medians[i]),
                    p10_ending_balance=float(p10s[i]),
                    # Built-in sum, because np.sum rounds differently from the starter engine.
                    mean_shortfall=sum(shortfalls[i].tolist()) / num_scenarios,
                )
            )
    return metrics


def evaluate_plan(
    plan: HouseholdPlan,
    return_paths: ReturnPaths,
    option: WhatIfOption | None = None,
) -> PlanMetrics:
    """Evaluate a household plan (with an optional what-if adjustment) across all return paths."""
    return evaluate_plans(plan, return_paths, [option])[0]
