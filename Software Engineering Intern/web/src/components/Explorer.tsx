import { useMemo, useRef, useState } from "react";
import {
  NO_FILTERS,
  type Filters,
  type Sort,
  filterResults,
  sortResults,
  suggestedOrder,
} from "@/lib/options";
import type { Exploration } from "@/lib/useExplore";
import { BaselineSummary } from "./BaselineSummary";
import { FilterBar } from "./FilterBar";
import { OptionDetails } from "./OptionDetails";
import { OptionsTable } from "./OptionsTable";
import { TradeoffMap } from "./TradeoffMap";

const SUGGESTED: Sort = { key: "suggested", descending: true };

/** Results for one exploration. Filtering, sorting and selecting never call the API. */
export function Explorer({ exploration }: { exploration: Exploration }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>(SUGGESTED);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const detailsRef = useRef<HTMLElement>(null);

  const { response } = exploration;
  const ordered = useMemo(() => suggestedOrder(response.results), [response]);
  const visible = useMemo(
    () => sortResults(filterResults(ordered, filters), sort),
    [ordered, filters, sort],
  );
  const visibleIds = useMemo(() => new Set(visible.map((r) => r.option.id)), [visible]);

  // A pick survives plan edits, unless the new horizon no longer offers that option.
  const picked = response.results.find((result) => result.option.id === pickedId);
  const selected = picked ?? ordered[0];
  const selectedId = selected?.option.id ?? null;

  const nothingLeft = [response.base_metrics, ...response.results.map((r) => r.metrics)].every(
    (metrics) => metrics.median_ending_balance === 0,
  );

  let suggestion: string | null = null;
  if (selected && !picked) {
    const spendsMore = (selected.option.spending_delta ?? 0) > 0;
    if (!selected.metrics.meets_target) suggestion = "Closest to your target";
    else suggestion = spendsMore ? "You could afford this" : "Suggested change";
  }

  function selectFromTable(id: string) {
    setPickedId(id);
    // On narrow screens the details sit above the list, so bring them into view.
    if (!window.matchMedia("(min-width: 80rem)").matches) {
      detailsRef.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <div className="space-y-5">
      <BaselineSummary exploration={exploration} />

      <div className="space-y-4 pt-3">
        <h2 className="text-lg font-semibold">What could you change?</h2>
        <FilterBar
          filters={filters}
          onChange={setFilters}
          shown={visible.length}
          total={response.results.length}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="map-heading" className="card p-5">
          <h3 id="map-heading" className="font-semibold">
            Safety versus money left over
          </h3>
          <p className="mt-0.5 mb-4 text-sm text-stone-600">
            Each mark is one change to your plan. The shaded side reaches your target. Select a mark
            to compare it.
            {nothingLeft &&
              " With these settings, a typical future ends with $0 whatever you change, so only the chance of lasting differs."}
          </p>
          <TradeoffMap
            exploration={exploration}
            visibleIds={visibleIds}
            selectedId={selectedId}
            onSelect={setPickedId}
          />
        </section>

        <aside
          ref={detailsRef}
          aria-label="Comparison with your plan"
          className="scroll-mt-4 xl:row-span-2"
        >
          <div className="card p-5 xl:sticky xl:top-5">
            {selected && (
              <OptionDetails exploration={exploration} result={selected} suggestion={suggestion} />
            )}
          </div>
        </aside>

        <section aria-labelledby="list-heading" className="card overflow-hidden">
          <div className="flex items-baseline justify-between px-5 pt-5 pb-2">
            <h3 id="list-heading" className="font-semibold">
              All changes
            </h3>
            {sort.key === "suggested" ? (
              <span className="text-sm text-stone-600">In suggested order</span>
            ) : (
              <button
                type="button"
                onClick={() => setSort(SUGGESTED)}
                className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900"
              >
                Back to suggested order
              </button>
            )}
          </div>
          <OptionsTable
            results={visible}
            sort={sort}
            onSort={setSort}
            selectedId={selectedId}
            onSelect={selectFromTable}
          />
        </section>
      </div>
    </div>
  );
}
