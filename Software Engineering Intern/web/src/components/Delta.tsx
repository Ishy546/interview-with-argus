import { formatPointsDelta, formatUsdDelta } from "@/lib/format";
import { METRICS, type MetricKey } from "@/lib/options";

export function Delta({ metric, value }: { metric: MetricKey; value: number }) {
  const text = metric === "success_rate" ? formatPointsDelta(value) : formatUsdDelta(value);
  const higherIsBetter = METRICS.find(({ key }) => key === metric)?.higherIsBetter;
  let color = "text-stone-500";
  if (text !== "No change") color = value > 0 === higherIsBetter ? "text-emerald-800" : "text-red-700";
  return <span className={`${color} tabular-nums`}>{text}</span>;
}
