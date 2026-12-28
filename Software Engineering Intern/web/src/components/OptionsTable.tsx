import { formatPct, formatUsdShort } from "@/lib/format";
import { METRICS, type Sort, optionLabel } from "@/lib/options";
import type { WhatIfResult } from "@/lib/types";
import { CategoryMark } from "./CategoryMark";
import { Delta } from "./Delta";
import { TargetBadge } from "./TargetBadge";

interface OptionsTableProps {
  results: WhatIfResult[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function OptionsTable({ results, sort, onSort, selectedId, onSelect }: OptionsTableProps) {
  return (
    <div className="max-h-[36rem] overflow-auto">
      <table className="w-full min-w-[42rem] text-left text-sm">
        <thead className="sticky top-0 z-10 bg-white text-xs text-stone-600 shadow-[inset_0_-1px_0_#d6d3d1]">
          <tr>
            <th scope="col" className="py-2.5 pr-3 pl-5 font-medium">
              Change
            </th>
            {METRICS.map((metric) => {
              const active = sort.key === metric.key;
              return (
                <th
                  key={metric.key}
                  scope="col"
                  aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                  className="p-0 text-right font-medium"
                >
                  <button
                    type="button"
                    title={`${metric.help}. Click to sort.`}
                    onClick={() =>
                      onSort({
                        key: metric.key,
                        // The first click puts the best options on top.
                        descending: active ? !sort.descending : metric.higherIsBetter,
                      })
                    }
                    className={`w-full px-3 py-2.5 text-right hover:text-stone-900 ${active ? "font-semibold text-stone-900" : ""}`}
                  >
                    {metric.label}{" "}
                    <span aria-hidden="true">{active ? (sort.descending ? "↓" : "↑") : "↕"}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {results.map(({ option, metrics, delta_vs_base }) => {
            const selected = option.id === selectedId;
            return (
              <tr
                key={option.id}
                onClick={() => onSelect(option.id)}
                className={`cursor-pointer border-b border-stone-100 ${
                  selected ? "bg-stone-100 shadow-[inset_3px_0_0_#1c1917]" : "hover:bg-stone-50"
                }`}
              >
                <td className="py-2.5 pr-3 pl-5">
                  {/* The button makes rows reachable by keyboard; clicks bubble to the row. */}
                  <button
                    type="button"
                    aria-pressed={selected}
                    className="flex items-center gap-2 text-left font-medium"
                  >
                    <CategoryMark category={option.category} />
                    {optionLabel(option)}
                  </button>
                  <span className="mt-1 ml-[22px] block">
                    <TargetBadge reached={metrics.meets_target} />
                  </span>
                </td>
                {METRICS.map(({ key }) => (
                  <td key={key} className="px-3 py-2.5 text-right align-top tabular-nums">
                    {key === "success_rate" ? formatPct(metrics[key]) : formatUsdShort(metrics[key])}
                    <span className="block text-xs">
                      <Delta metric={key} value={delta_vs_base[key]} />
                    </span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {results.length === 0 && (
        <p className="px-5 py-10 text-center text-sm text-stone-600">
          No changes match these filters.
        </p>
      )}
    </div>
  );
}
