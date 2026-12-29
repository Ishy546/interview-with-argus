/** Decorative: the same numbers always appear as text beside it. */
export function SuccessBar({ rate, target }: { rate: number; target: number }) {
  return (
    <div className="relative h-2.5 rounded-full bg-stone-200" aria-hidden="true">
      <div className="h-full rounded-full bg-stone-800" style={{ width: `${rate * 100}%` }} />
      <div
        className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 bg-stone-900 ring-2 ring-white"
        style={{ left: `${target * 100}%` }}
      />
    </div>
  );
}
