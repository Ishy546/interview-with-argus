const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const usdThousands = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 0,
});
const usdMillions = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});
// Two decimals, because 89.95% must not be shown as 90.0% beside a 90% target.
const percent = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export const formatUsd = (value: number) => usd.format(value);

export const formatUsdShort = (value: number) =>
  (Math.abs(value) >= 1_000_000 ? usdMillions : usdThousands).format(value);

export const formatPct = (share: number) => `${percent.format(share * 100)}%`;

/** For values set in whole or simple percents, such as targets and asset shares. */
export const formatPctPlain = (share: number) => `${roundTo(share * 100, 2)}%`;

export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function signed(value: number, text: string): string {
  return value === 0 ? "No change" : `${value > 0 ? "+" : "−"}${text}`;
}

export function formatPointsDelta(delta: number): string {
  const points = roundTo(delta * 100, 2);
  return signed(points, `${percent.format(Math.abs(points))} pts`);
}

export function formatUsdDelta(delta: number): string {
  const dollars = Math.round(delta);
  return signed(dollars, formatUsdShort(Math.abs(dollars)));
}
