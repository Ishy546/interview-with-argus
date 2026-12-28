import { formatPctPlain, formatPointsDelta, formatUsd, formatUsdShort, roundTo } from "./format";
import type {
  ExploreResponse,
  HouseholdPlan,
  PlanMetrics,
  WhatIfCategory,
  WhatIfOption,
  WhatIfResult,
} from "./types";

export const CATEGORIES: { id: WhatIfCategory; label: string; color: string }[] = [
  { id: "spending_step", label: "Change spending", color: "#257de0" },
  { id: "allocation_step", label: "Shift stock mix", color: "#f47230" },
  { id: "glidepath", label: "Shift mix gradually", color: "#00b894" },
];

export type MetricKey = Exclude<keyof PlanMetrics, "meets_target">;

export const METRICS: {
  key: MetricKey;
  label: string;
  help: string;
  higherIsBetter: boolean;
}[] = [
  {
    key: "success_rate",
    label: "Chance of lasting",
    help: "Share of simulated futures where every year's spending is covered",
    higherIsBetter: true,
  },
  {
    key: "median_ending_balance",
    label: "Typical ending balance",
    help: "Median: half of futures end with more, half with less",
    higherIsBetter: true,
  },
  {
    key: "p10_ending_balance",
    label: "Bad-luck ending balance",
    help: "10th percentile (P10): 1 in 10 futures end at or below this",
    higherIsBetter: true,
  },
  {
    key: "mean_shortfall",
    label: "Average shortfall",
    help: "Spending that couldn't be covered, averaged over all futures",
    higherIsBetter: false,
  },
];

export type SortKey = "suggested" | MetricKey;
export interface Sort {
  key: SortKey;
  descending: boolean;
}

export interface Filters {
  category: WhatIfCategory | "all";
  reachesTargetOnly: boolean;
  search: string;
}

export const NO_FILTERS: Filters = { category: "all", reachesTargetOnly: false, search: "" };

/** The API's label in the words the rest of the page uses. */
export const optionLabel = (option: WhatIfOption) => option.label.replace("equities", "stocks");

export function filterResults(results: WhatIfResult[], filters: Filters): WhatIfResult[] {
  const words = filters.search.toLowerCase().split(/\s+/).filter(Boolean);
  return results.filter(({ option, metrics }) => {
    const label = optionLabel(option).toLowerCase();
    return (
      (filters.category === "all" || option.category === filters.category) &&
      (!filters.reachesTargetOnly || metrics.meets_target) &&
      words.every((word) => label.includes(word))
    );
  });
}

/**
 * The API ranks options that reach the target first, then by how much spending they allow.
 * When nothing reaches the target that would put the biggest spending increases on top, so
 * the suggested order falls back to the best chance of lasting.
 */
export function suggestedOrder(results: WhatIfResult[]): WhatIfResult[] {
  if (results.some((result) => result.metrics.meets_target)) return results;
  return sortResults(results, { key: "success_rate", descending: true });
}

export function sortResults(results: WhatIfResult[], sort: Sort): WhatIfResult[] {
  if (sort.key === "suggested") return results;
  const key = sort.key;
  const direction = sort.descending ? -1 : 1;
  return [...results].sort(
    (a, b) =>
      direction * (a.metrics[key] - b.metrics[key]) ||
      b.metrics.median_ending_balance - a.metrics.median_ending_balance,
  );
}

/** What the household would actually do. Years are 0-indexed, so year 4 is "after 4 years". */
export function describeOption(option: WhatIfOption, plan: HouseholdPlan): string {
  const when = option.year === 0 ? "from the start" : `after ${plural(option.year, "year")}`;
  if (option.category === "spending_step") {
    const spending = Math.max(0, plan.annual_spending + option.spending_delta);
    return `Spend ${formatUsd(spending)} a year instead of ${formatUsd(plan.annual_spending)}, starting ${when} (in today's dollars).`;
  }
  // The engine keeps the cash share fixed, which limits how high the stock share can go.
  const equity = Math.min(option.target_equity, 1 - plan.target_cash_share);
  const from = formatPctPlain(plan.target_equity_share);
  const to = formatPctPlain(equity);
  if (from === to) return `Keep ${to} in stocks, the same as your plan.`;
  return option.category === "allocation_step"
    ? `Move from ${from} to ${to} in stocks ${when}, with bonds making up the difference.`
    : `Move gradually from ${from} to ${to} in stocks over ${plural(option.year, "year")}, with bonds making up the difference.`;
}

export function summarizeTradeoff(result: WhatIfResult): string {
  const points = roundTo(result.delta_vs_base.success_rate * 100, 2);
  const dollars = Math.round(result.delta_vs_base.median_ending_balance);
  const chance =
    points === 0
      ? "Doesn't change your chance of lasting"
      : `${points > 0 ? "Improves" : "Lowers"} your chance of lasting by ${formatPointsDelta(Math.abs(result.delta_vs_base.success_rate)).slice(1).replace("pts", "points")}`;
  if (dollars === 0) return `${chance}, with about the same typical ending balance.`;
  const joiner = points !== 0 && points > 0 === dollars > 0 ? "and" : "but";
  return `${chance}, ${joiner} typically leaves you with ${formatUsdShort(Math.abs(dollars))} ${dollars > 0 ? "more" : "less"} at the end.`;
}

export function countReachingTarget(response: ExploreResponse): number {
  return response.results.filter((result) => result.metrics.meets_target).length;
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
