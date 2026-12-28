export function TargetBadge({ reached }: { reached: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
        reached ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-700"
      }`}
    >
      <span aria-hidden="true">{reached ? "✓" : "✕"}</span>
      {reached ? "Reaches target" : "Below target"}
    </span>
  );
}
