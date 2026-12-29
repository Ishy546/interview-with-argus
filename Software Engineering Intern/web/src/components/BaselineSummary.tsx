import { formatPct, formatPctPlain, formatUsdShort, roundTo } from "@/lib/format";
import { METRICS, countReachingTarget } from "@/lib/options";
import type { Exploration } from "@/lib/useExplore";
import { SuccessBar } from "./SuccessBar";
import { TargetBadge } from "./TargetBadge";

export function BaselineSummary({ exploration }: { exploration: Exploration }) {
  const { plan, response } = exploration;
  const base = response.base_metrics;
  const target = formatPctPlain(plan.success_threshold);
  const gap = roundTo(Math.abs(base.success_rate - plan.success_threshold) * 100, 2);
  const reaching = countReachingTarget(response);
  const total = response.results.length;

  let position = `exactly at your ${target} target`;
  if (gap > 0) {
    const side = base.meets_target ? "above" : "below";
    position = `${gap} ${gap === 1 ? "point" : "points"} ${side} your ${target} target`;
  }

  let changes = `${reaching} of ${total} possible changes would reach your target.`;
  if (reaching === 0) {
    changes = `None of the ${total} changes below reaches your target on its own. Try editing your plan.`;
  } else if (base.meets_target) {
    changes = `${reaching} of ${total} possible changes would keep you there.`;
  }

  return (
    <section aria-labelledby="summary-heading" className="card p-6">
      <h2 id="summary-heading" className="text-sm font-medium text-stone-600">
        If you keep your current plan
      </h2>
      <div className="mt-2 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-5xl font-semibold tracking-tight">
              {formatPct(base.success_rate)}
            </span>
            <span className="text-lg text-stone-700">
              chance your money lasts {plan.horizon_years} years
            </span>
          </p>
          <div className="mt-4">
            <SuccessBar rate={base.success_rate} target={plan.success_threshold} />
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-stone-700">
            <TargetBadge reached={base.meets_target} /> That&apos;s {position}. {changes}
          </p>
        </div>
        <dl className="space-y-3 lg:border-l lg:border-stone-200 lg:pl-8">
          {METRICS.slice(1).map((metric) => (
            <div key={metric.key} className="flex items-baseline justify-between gap-4">
              <dt>
                <span className="text-sm font-medium">{metric.label}</span>
                <span className="block text-xs text-stone-500">{metric.help}</span>
              </dt>
              <dd className="text-xl font-semibold">{formatUsdShort(base[metric.key])}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
