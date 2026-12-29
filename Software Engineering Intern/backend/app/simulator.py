from __future__ import annotations

import numpy as np

from app.models import HouseholdPlan, PlanMetrics, WhatIfOption, YearRule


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


def evaluate_plan(
    plan: HouseholdPlan,
    return_paths: np.ndarray,
    option: WhatIfOption | None = None,
) -> PlanMetrics:
    """Evaluate a household plan (with an optional what-if adjustment) across all return paths."""
    if len(return_paths) == 0:
        raise ValueError("return_paths must not be empty")

    schedule = build_schedule(plan, option)

    ending_balances, shortfalls, survived = simulate_all_paths(plan, schedule, return_paths)

    num_scenarios = len(return_paths)
    survived_count = int(np.count_nonzero(survived))
    success_rate = float(survived_count / num_scenarios)

    return PlanMetrics(
        success_rate=success_rate,
        meets_target=bool(success_rate >= plan.success_threshold),
        median_ending_balance=float(np.percentile(ending_balances, 50)),
        p10_ending_balance=float(np.percentile(ending_balances, 10)),
        mean_shortfall=float(sum(shortfalls.tolist()) / num_scenarios),
    )


def simulate_all_paths(
    plan: HouseholdPlan,
    schedule: list[YearRule],
    returns: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Simulate all return paths simultaneously over the full horizon."""

    num_paths = returns.shape[0]

    cash = np.full(num_paths, plan.initial_cash, dtype=np.float64)
    bonds = np.full(num_paths, plan.initial_bonds, dtype=np.float64)
    equities = np.full(num_paths, plan.initial_equities, dtype=np.float64)

    total_shortfall = np.zeros(num_paths, dtype=np.float64)
    survived = np.ones(num_paths, dtype=bool)

    for year, rule in enumerate(schedule):
        # 1. Compute inflation-adjusted spending for this year.
        spending = rule.real_spending * ((1.0 + plan.inflation_rate) ** year)

        # 2. Fund spending in waterfall order: cash -> bonds -> equities.
        from_cash = np.minimum(cash, spending)
        cash -= from_cash
        remaining = spending - from_cash

        from_bonds = np.minimum(bonds, remaining)
        bonds -= from_bonds
        remaining -= from_bonds

        from_equities = np.minimum(equities, remaining)
        equities -= from_equities
        remaining -= from_equities

        # 3. Track shortfalls and mark failed paths.
        failed = remaining > 1e-9
        total_shortfall += np.where(failed, remaining, 0.0)
        survived &= ~failed

        # 4. Rebalance to target weights if drift exceeds band.
        total = cash + bonds + equities

        with np.errstate(divide="ignore", invalid="ignore"):
            cash_drift = np.abs(cash / total - rule.target_cash)
            bond_drift = np.abs(bonds / total - rule.target_bond)
            equity_drift = np.abs(equities / total - rule.target_equity)

        max_drift = np.maximum(
            np.maximum(cash_drift, bond_drift),
            equity_drift,
        )

        needs_rebalance = (total > 0.0) & (max_drift > plan.rebalance_band)

        cash = np.where(needs_rebalance, total * rule.target_cash, cash)
        bonds = np.where(needs_rebalance, total * rule.target_bond, bonds)
        equities = np.where(needs_rebalance, total * rule.target_equity, equities)

        # 5. Apply annual market returns and fund expense ratio.
        r_cash = returns[:, year, 0]
        r_bond = returns[:, year, 1]
        r_equity = returns[:, year, 2]

        cash = np.maximum(0.0, cash * (1.0 + r_cash))
        bonds = np.maximum(0.0, bonds * (1.0 + r_bond - plan.expense_ratio))
        equities = np.maximum(0.0, equities * (1.0 + r_equity - plan.expense_ratio))

    ending_balance = cash + bonds + equities

    return ending_balance, total_shortfall, survived
