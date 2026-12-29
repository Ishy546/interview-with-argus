import { CATEGORIES, NO_FILTERS, type Filters } from "@/lib/options";
import { CategoryMark } from "./CategoryMark";

interface FilterBarProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  shown: number;
  total: number;
}

export function FilterBar({ filters, onChange, shown, total }: FilterBarProps) {
  const isFiltered =
    filters.category !== "all" || filters.reachesTargetOnly || filters.search.trim() !== "";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
      <div role="group" aria-label="Type of change" className="flex flex-wrap gap-1.5">
        {[{ id: "all" as const, label: "All" }, ...CATEGORIES].map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filters.category === id}
            onClick={() => onChange({ ...filters, category: id })}
            className="flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm hover:border-stone-500 aria-pressed:border-stone-900 aria-pressed:ring-1 aria-pressed:ring-stone-900"
          >
            {id !== "all" && <CategoryMark category={id} />}
            {label}
          </button>
        ))}
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={filters.reachesTargetOnly}
          onChange={(event) => onChange({ ...filters, reachesTargetOnly: event.target.checked })}
          className="size-4 accent-stone-900"
        />
        Reaches target only
      </label>
      <input
        type="search"
        aria-label="Search changes"
        placeholder="Search, e.g. year 4"
        value={filters.search}
        onChange={(event) => onChange({ ...filters, search: event.target.value })}
        className="w-40 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm outline-none placeholder:text-stone-500 focus:border-stone-900 focus:ring-2 focus:ring-stone-200"
      />
      <p className="text-sm text-stone-600" role="status">
        {shown} of {total} shown
        {isFiltered && (
          <button
            type="button"
            onClick={() => onChange(NO_FILTERS)}
            className="ml-3 underline underline-offset-4 hover:text-stone-900"
          >
            Clear
          </button>
        )}
      </p>
    </div>
  );
}
