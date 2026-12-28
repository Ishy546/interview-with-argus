import { formatPct, formatUsdShort } from "@/lib/format";
import {
  METRICS,
  type MetricKey,
  describeOption,
  optionLabel,
  summarizeTradeoff,
} from "@/lib/options";
import type { WhatIfResult } from "@/lib/types";
import type { Exploration } from "@/lib/useExplore";
import { CategoryMark } from "./CategoryMark";
import { Delta } from "./Delta";
import { SuccessBar } from "./SuccessBar";
import { TargetBadge } from "./TargetBadge";

const formatMetric = (key: MetricKey, value: number) =>
  key === "success_rate" ? formatPct(value) : formatUsdShort(value);

interface OptionDetailsProps {
  exploration: Exploration;
  result: WhatIfResult;
  /** Why this option is shown before the user has picked one. */
  suggestion: string | null;
}

export function OptionDetails({ exploration, result, suggestion }: OptionDetailsProps) {
  const { plan, response } = exploration;
  const { option, metrics } = result;
  const base = response.base_metrics;
  return (
    <div>
      <p className="text-sm font-medium text-stone-600">{suggestion ?? "Selected change"}</p>
      <h2 className="mt-1 flex items-start gap-2 text-lg leading-snug font-semibold">
        <span className="mt-1.5">
          <CategoryMark category={option.category} />
        </span>
        {optionLabel(option)}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-stone-700">{describeOption(option, plan)}</p>
      <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm leading-relaxed">
        {summarizeTradeoff(result)}
      </p>

      <div className="mt-5 space-y-3 text-sm">
        {[
          { label: "Now", rate: base.success_rate },
          { label: "With change", rate: metrics.success_rate },
        ].map(({ label, rate }) => (
          <div key={label}>
            <div className="mb-1.5 flex justify-between">
              <span className="text-stone-600">{label}</span>
              <span className="font-semibold tabular-nums">{formatPct(rate)}</span>
            </div>
            <SuccessBar rate={rate} target={plan.success_threshold} />
          </div>
        ))}
        <TargetBadge reached={metrics.meets_target} />
      </div>

      <table className="mt-5 w-full text-sm">
        <caption className="sr-only">Your plan now compared with this change</caption>
        <thead className="text-xs text-stone-600">
          <tr className="border-b border-stone-200">
            <th className="pb-2 text-left font-medium">
              <span className="sr-only">Measure</span>
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              Now
            </th>
            <th scope="col" className="pb-2 pl-3 text-right font-medium">
              With change
            </th>
          </tr>
        </thead>
        <tbody>
          {METRICS.map(({ key, label, help }) => (
            <tr key={key} className="border-b border-stone-100 align-top last:border-0">
              <th scope="row" title={help} className="py-2.5 pr-2 text-left font-normal">
                {label}
              </th>
              <td className="py-2.5 text-right text-stone-600 tabular-nums">
                {formatMetric(key, base[key])}
              </td>
              <td className="py-2.5 pl-2 text-right">
                <span className="font-semibold tabular-nums">{formatMetric(key, metrics[key])}</span>
                <span className="block text-xs">
                  <Delta metric={key} value={result.delta_vs_base[key]} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
