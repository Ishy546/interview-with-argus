import { useId, useState } from "react";

interface NumberControlProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  prefix?: string;
  suffix?: string;
  help?: string;
  integer?: boolean;
  /** Adds a slider. Its range can be narrower than what the box accepts. */
  slider?: { min: number; max: number; step: number };
}

const formatNumber = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 4 });

export function NumberControl({
  label,
  value,
  onChange,
  min,
  max,
  prefix,
  suffix,
  help,
  integer = false,
  slider,
}: NumberControlProps) {
  const id = useId();
  // While typing we keep the raw text. Otherwise the box shows the plan's value.
  const [draft, setDraft] = useState<string | null>(null);

  function problemWith(text: string): string | null {
    const cleaned = text.replace(/[$,%\s]/g, "");
    const number = Number(cleaned);
    if (cleaned === "" || !Number.isFinite(number)) return "Enter a number.";
    if (integer && !Number.isInteger(number)) return "Enter a whole number.";
    if (number < min || number > max) {
      return `Enter ${formatNumber(min)} to ${formatNumber(max)}.`;
    }
    return null;
  }

  const problem = draft === null ? null : problemWith(draft);
  const describedBy = [help && `${id}-help`, problem && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-stone-800">
          {label}
        </label>
        <div
          className={`flex w-32 shrink-0 items-center rounded-lg border bg-white px-2.5 py-1.5 text-sm focus-within:ring-2 ${
            problem
              ? "border-red-600 focus-within:ring-red-200"
              : "border-stone-300 focus-within:border-stone-900 focus-within:ring-stone-200"
          }`}
        >
          {prefix && <span className="text-stone-500">{prefix}</span>}
          <input
            id={id}
            type="text"
            inputMode={integer ? "numeric" : "decimal"}
            autoComplete="off"
            value={draft ?? formatNumber(value)}
            aria-invalid={problem !== null}
            aria-describedby={describedBy || undefined}
            onChange={(event) => {
              const text = event.target.value;
              setDraft(text);
              if (!problemWith(text)) onChange(Number(text.replace(/[$,%\s]/g, "")));
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className="w-full min-w-0 bg-transparent text-right tabular-nums outline-none"
          />
          {suffix && <span className="pl-1 text-stone-500">{suffix}</span>}
        </div>
      </div>
      {slider && (
        <input
          type="range"
          aria-label={`${label} slider`}
          aria-valuetext={`${prefix ?? ""}${formatNumber(value)}${suffix ? ` ${suffix}` : ""}`}
          min={slider.min}
          max={slider.max}
          step={slider.step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="mt-2 block h-6 w-full cursor-pointer accent-stone-900"
        />
      )}
      {problem && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
          {problem} Results still use {prefix}
          {formatNumber(value)}
          {suffix && ` ${suffix}`}.
        </p>
      )}
      {help && (
        <p id={`${id}-help`} className="mt-1 text-xs leading-relaxed text-stone-500">
          {help}
        </p>
      )}
    </div>
  );
}
