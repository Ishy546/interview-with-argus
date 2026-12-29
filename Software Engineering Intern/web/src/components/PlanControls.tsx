import { formatUsd, roundTo } from "@/lib/format";
import type { HouseholdPlan } from "@/lib/types";
import { NumberControl } from "./NumberControl";

const MAX_DOLLARS = 1e12; // API limit

interface PlanControlsProps {
  plan: HouseholdPlan;
  defaults: HouseholdPlan;
  onChange: (plan: HouseholdPlan) => void;
}

export function PlanControls({ plan, defaults, onChange }: PlanControlsProps) {
  const update = (changes: Partial<HouseholdPlan>) => onChange({ ...plan, ...changes });

  const percent = (share: number) => roundTo(share * 100, 4);
  const cash = percent(plan.target_cash_share);
  const equity = percent(plan.target_equity_share);
  const bonds = percent(plan.target_bond_share);

  // Bonds absorb every change, so the three shares always add up to 100%.
  function updateMix(nextCash: number, nextEquity: number) {
    update({
      target_cash_share: nextCash / 100,
      target_equity_share: nextEquity / 100,
      target_bond_share: roundTo(100 - nextCash - nextEquity, 4) / 100,
    });
  }

  const savings = plan.initial_cash + plan.initial_bonds + plan.initial_equities;
  const isDefault = (Object.keys(defaults) as (keyof HouseholdPlan)[]).every(
    (key) => plan[key] === defaults[key],
  );

  return (
    <section aria-labelledby="plan-heading" className="card p-5">
      <div className="mb-5 flex items-center justify-between">
        <h2 id="plan-heading" className="text-base font-semibold">
          Your plan
        </h2>
        <button
          type="button"
          onClick={() => onChange(defaults)}
          disabled={isDefault}
          className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900 disabled:invisible"
        >
          Reset
        </button>
      </div>

      <div className="space-y-6">
        <NumberControl
          label="Yearly spending"
          prefix="$"
          value={plan.annual_spending}
          onChange={(annual_spending) => update({ annual_spending })}
          min={1}
          max={MAX_DOLLARS}
          slider={{ min: 20_000, max: 200_000, step: 1_000 }}
          help="In today's dollars. It rises with inflation each year."
        />
        <NumberControl
          label="Years to cover"
          value={plan.horizon_years}
          onChange={(horizon_years) => update({ horizon_years })}
          min={2}
          max={50}
          integer
          slider={{ min: 2, max: 50, step: 1 }}
        />

        <fieldset className="space-y-2.5 border-t border-stone-200 pt-5">
          <legend className="sr-only">Savings today</legend>
          <div className="flex justify-between text-sm">
            <span className="font-medium text-stone-800">Savings today</span>
            <span className="pr-2.5 font-semibold tabular-nums">{formatUsd(savings)}</span>
          </div>
          <NumberControl
            label="Cash"
            prefix="$"
            value={plan.initial_cash}
            onChange={(initial_cash) => update({ initial_cash })}
            min={0}
            max={MAX_DOLLARS}
          />
          <NumberControl
            label="Bonds"
            prefix="$"
            value={plan.initial_bonds}
            onChange={(initial_bonds) => update({ initial_bonds })}
            min={0}
            max={MAX_DOLLARS}
          />
          <NumberControl
            label="Stocks"
            prefix="$"
            value={plan.initial_equities}
            onChange={(initial_equities) => update({ initial_equities })}
            min={0}
            max={MAX_DOLLARS}
          />
        </fieldset>

        <div className="border-t border-stone-200 pt-5">
          <NumberControl
            label="Target in stocks"
            suffix="%"
            value={equity}
            onChange={(next) => updateMix(cash, next)}
            min={0}
            max={roundTo(100 - cash, 4)}
            slider={{ min: 0, max: roundTo(100 - cash, 4), step: 1 }}
          />
          <MixBar cash={cash} bonds={bonds} equity={equity} />
        </div>

        <div className="border-t border-stone-200 pt-5">
          <NumberControl
            label="Success target"
            suffix="%"
            value={percent(plan.success_threshold)}
            onChange={(next) => update({ success_threshold: next / 100 })}
            min={0}
            max={100}
            slider={{ min: 50, max: 100, step: 1 }}
            help="How sure you want to be that the money lasts."
          />
        </div>

        <details className="group border-t border-stone-200 pt-4">
          <summary className="cursor-pointer text-sm font-medium text-stone-700 hover:text-stone-900">
            More settings
          </summary>
          <div className="mt-4 space-y-5">
            <NumberControl
              label="Target in cash"
              suffix="%"
              value={cash}
              onChange={(next) => updateMix(next, equity)}
              min={0}
              max={roundTo(100 - equity, 4)}
              help="Bonds make up the rest."
            />
            <NumberControl
              label="Inflation"
              suffix="%"
              value={percent(plan.inflation_rate)}
              onChange={(next) => update({ inflation_rate: next / 100 })}
              min={0}
              max={20}
            />
            <NumberControl
              label="Yearly fund fees"
              suffix="%"
              value={percent(plan.expense_ratio)}
              onChange={(next) => update({ expense_ratio: next / 100 })}
              min={0}
              max={5}
              help="Charged on bonds and stocks."
            />
            <NumberControl
              label="Rebalance after drift of"
              suffix="%"
              value={percent(plan.rebalance_band)}
              onChange={(next) => update({ rebalance_band: next / 100 })}
              min={0}
              max={100}
              help="How far the mix may move from target before it's reset."
            />
          </div>
        </details>
      </div>
    </section>
  );
}

function MixBar({ cash, bonds, equity }: { cash: number; bonds: number; equity: number }) {
  const parts = [
    { label: "Stocks", value: equity, className: "bg-stone-800" },
    { label: "Bonds", value: bonds, className: "bg-stone-400" },
    { label: "Cash", value: cash, className: "bg-stone-300" },
  ];
  return (
    <div className="mt-2">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.map(
          (part) =>
            part.value > 0 && (
              <div key={part.label} className={part.className} style={{ flexGrow: part.value }} />
            ),
        )}
      </div>
      <p className="mt-2 text-xs text-stone-600">
        {parts.map((part) => `${part.label} ${part.value}%`).join(" · ")}
      </p>
      <p className="mt-1 text-xs text-stone-500">Bonds adjust automatically.</p>
    </div>
  );
}
