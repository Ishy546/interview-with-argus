"""The live API must return exactly what the frozen starter engine returns.

Floats are compared with ==, not a tolerance. The reference runs on the same machine as the
live code, so results don't depend on platform-specific rounding in the random draws.
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.reference_engine import explorer, models, scenarios

client = TestClient(app)

SMALL = 200  # scenarios for edge cases; the full-size cases use 2,000

ALL_EQUITY = {"target_cash_share": 0.0, "target_bond_share": 0.0, "target_equity_share": 1.0}
ALL_CASH = {"target_cash_share": 1.0, "target_bond_share": 0.0, "target_equity_share": 0.0}
EMPTY = {"initial_cash": 0, "initial_bonds": 0, "initial_equities": 0}

# name -> (plan overrides, num_scenarios, seed)
CASES = {
    "full_default": ({}, 2000, 42),
    "full_modified": (
        {
            "annual_spending": 81_234.56,
            "initial_equities": 912_345.67,
            "target_bond_share": 0.27,
            "target_equity_share": 0.65,
        },
        2000,
        42,
    ),
    "other_seed": ({}, SMALL, 7),
    "one_scenario": ({}, 1, 42),
    "two_scenarios": ({}, 2, 42),
    "horizon_2": ({"horizon_years": 2}, SMALL, 42),
    "horizon_3": ({"horizon_years": 3}, SMALL, 42),
    "horizon_50": ({"horizon_years": 50}, 50, 42),
    "everyone_runs_out": ({"annual_spending": 400_000}, SMALL, 42),
    "nobody_runs_out": ({"annual_spending": 1}, SMALL, 42),
    "zero_balances": (EMPTY, SMALL, 42),
    "only_cash_held": ({"initial_bonds": 0, "initial_equities": 0}, SMALL, 42),
    "all_equity_target": (ALL_EQUITY, SMALL, 42),
    "all_cash_target": (ALL_CASH, SMALL, 42),
    "always_rebalance": ({"rebalance_band": 0}, SMALL, 42),
    "never_rebalance": ({"rebalance_band": 1}, SMALL, 42),
    "zero_inflation": ({"inflation_rate": 0}, SMALL, 42),
    "high_inflation_and_fees": ({"inflation_rate": 0.2, "expense_ratio": 0.05}, SMALL, 42),
    # The default plan succeeds in exactly 1,790 of 2,000 paths, so this tests >= at a tie.
    "threshold_tie": ({"success_threshold": 0.895}, 2000, 42),
    "threshold_zero": ({"success_threshold": 0}, SMALL, 42),
    "threshold_one": ({"success_threshold": 1}, SMALL, 42),
}

# Valid requests that the default catalog never makes.
CUSTOM_OPTIONS = [
    {"id": "spend_now", "category": "spending_step", "year": 0, "spending_delta": -5000},
    {"id": "spend_noop", "category": "spending_step", "year": 5, "spending_delta": 0},
    {"id": "spend_below_zero", "category": "spending_step", "year": 3, "spending_delta": -1e6},
    {"id": "spend_too_late", "category": "spending_step", "year": 99, "spending_delta": 9000},
    {"id": "alloc_now", "category": "allocation_step", "year": 0, "target_equity": 0},
    {"id": "alloc_capped", "category": "allocation_step", "year": 4, "target_equity": 1},
    {"id": "alloc_too_late", "category": "allocation_step", "year": 99, "target_equity": 0.3},
    {"id": "glide_now", "category": "glidepath", "year": 0, "target_equity": 0.2},
    {"id": "glide_capped", "category": "glidepath", "year": 10, "target_equity": 1},
    {"id": "glide_past_end", "category": "glidepath", "year": 40, "target_equity": 0.2},
]
CUSTOM_OPTIONS = [{"label": opt["id"], **opt} for opt in CUSTOM_OPTIONS]


def post(path, body):
    response = client.post(path, json=body)
    assert response.status_code == 200, response.text
    data = response.json()
    data.pop("elapsed_ms")  # timing is the only field allowed to differ
    return data


def reference_explore(plan, options, num_scenarios, seed):
    plan = models.HouseholdPlan(**plan)
    if options is None:
        options = scenarios.default_what_if_options(plan.horizon_years)
    else:
        options = [models.WhatIfOption(**opt) for opt in options]
    paths = scenarios.generate_return_paths(num_scenarios, plan.horizon_years, seed)
    data = explorer.explore_what_ifs(plan, options, paths).model_dump(mode="json")
    data.pop("elapsed_ms")
    return data


def assert_same(actual, expected):
    # Results first, matched by id, so a failure names the options that changed.
    actual_by_id = {r["option"]["id"]: r for r in actual["results"]}
    expected_by_id = {r["option"]["id"]: r for r in expected["results"]}
    assert actual_by_id.keys() == expected_by_id.keys()
    changed = [key for key in expected_by_id if actual_by_id[key] != expected_by_id[key]]
    if changed:
        key = changed[0]
        pytest.fail(
            f"{len(changed)} of {len(expected_by_id)} options changed, first: {key}\n"
            f"expected {expected_by_id[key]}\nactual   {actual_by_id[key]}"
        )
    # Then everything, including ranking order, base metrics and the recommendation.
    assert actual == expected


@pytest.mark.parametrize("name", CASES)
def test_explore_default_catalog(name):
    plan, num_scenarios, seed = CASES[name]
    actual = post("/api/explore", {"plan": plan, "num_scenarios": num_scenarios, "seed": seed})
    expected = reference_explore(plan, None, num_scenarios, seed)
    if name.startswith("full_"):
        assert len(actual["results"]) == 120
    assert_same(actual, expected)


@pytest.mark.parametrize("options", [CUSTOM_OPTIONS, []], ids=["custom", "empty"])
def test_explore_explicit_options(options):
    actual = post("/api/explore", {"plan": {}, "options": options, "num_scenarios": SMALL})
    assert_same(actual, reference_explore({}, options, SMALL, 42))


@pytest.mark.parametrize("option", CUSTOM_OPTIONS, ids=lambda opt: opt["id"])
def test_preview(option):
    actual = post("/api/preview", {"plan": {}, "option": option, "num_scenarios": SMALL})
    expected = reference_explore({}, [option], SMALL, 42)
    assert actual["base_metrics"] == expected["base_metrics"]
    assert actual["result"] == expected["results"][0]
    assert actual["num_scenarios"] == SMALL


def test_threshold_tie_case_is_really_a_tie():
    plan = models.HouseholdPlan(success_threshold=0.895)
    paths = scenarios.generate_return_paths(2000, plan.horizon_years, 42)
    metrics = explorer.evaluate_plan(plan, paths)
    assert metrics.success_rate == plan.success_threshold
    assert metrics.meets_target
