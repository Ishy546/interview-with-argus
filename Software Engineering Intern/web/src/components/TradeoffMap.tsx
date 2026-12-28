import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { formatPct, formatPctPlain, formatUsdShort } from "@/lib/format";
import { optionLabel } from "@/lib/options";
import type { WhatIfResult } from "@/lib/types";
import type { Exploration } from "@/lib/useExplore";
import { CategoryShape } from "./CategoryMark";

const HEIGHT = 360;
const MARGIN = { top: 28, right: 20, bottom: 46, left: 62 };
const HOVER_RADIUS = 24;

/** Round tick values covering [min, max]. */
function niceTicks(min: number, max: number, count: number): number[] {
  const rough = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = magnitude * ([1, 2, 5, 10].find((m) => m * magnitude >= rough) ?? 10);
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

function paddedRange(values: number[], minimumSpan: number): [number, number] {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = Math.max((high - low) * 0.04, (minimumSpan - (high - low)) / 2, 0);
  return [Math.max(0, low - pad), high + pad];
}

interface TradeoffMapProps {
  exploration: Exploration;
  visibleIds: Set<string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function TradeoffMap({ exploration, visibleIds, selectedId, onSelect }: TradeoffMapProps) {
  const { plan, response } = exploration;
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const { x, y, xTicks, yTicks, points } = useMemo(() => {
    const all = [response.base_metrics, ...response.results.map((result) => result.metrics)];
    const [xLow, xHigh] = paddedRange(
      [...all.map((m) => m.success_rate), plan.success_threshold],
      0.04,
    );
    const xMin = xLow;
    const xMax = Math.min(xHigh, 1.005);
    const [yLow, yHigh] = paddedRange(
      all.map((m) => m.median_ending_balance),
      10_000,
    );
    const yTicks = niceTicks(yLow, yHigh, 5);
    const yMin = yTicks[0];
    const yMax = yTicks[yTicks.length - 1];
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    const x = (rate: number) => MARGIN.left + ((rate - xMin) / (xMax - xMin)) * plotWidth;
    const y = (usd: number) => MARGIN.top + (1 - (usd - yMin) / (yMax - yMin)) * plotHeight;
    return {
      x,
      y,
      xTicks: niceTicks(xMin, xMax, width < 480 ? 3 : 6).filter((t) => t >= xMin && t <= xMax),
      yTicks,
      points: response.results.map((result) => ({
        result,
        cx: x(result.metrics.success_rate),
        cy: y(result.metrics.median_ending_balance),
      })),
    };
  }, [response, plan.success_threshold, width]);

  function nearestId(event: PointerEvent<SVGSVGElement>): string | null {
    const box = event.currentTarget.getBoundingClientRect();
    let nearest: string | null = null;
    let best = HOVER_RADIUS;
    for (const { result, cx, cy } of points) {
      if (!visibleIds.has(result.option.id)) continue;
      const distance = Math.hypot(event.clientX - box.left - cx, event.clientY - box.top - cy);
      if (distance < best) {
        best = distance;
        nearest = result.option.id;
      }
    }
    return nearest;
  }

  const hovered = points.find((p) => p.result.option.id === hoveredId && visibleIds.has(hoveredId));
  const selected = points.find((p) => p.result.option.id === selectedId);
  const baseX = x(response.base_metrics.success_rate);
  const baseY = y(response.base_metrics.median_ending_balance);
  const targetX = x(plan.success_threshold);
  const right = width - MARGIN.right;
  const bottom = HEIGHT - MARGIN.bottom;
  const targetLabelFitsRight = right - targetX > 110;
  const planLabelFitsLeft = baseX - MARGIN.left > 75;

  return (
    <div ref={containerRef} className="relative" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Chart of ${visibleIds.size} changes by chance of lasting and typical ending balance. The list below has the same data.`}
          className={hovered ? "cursor-pointer" : undefined}
          onPointerMove={(event) => setHoveredId(nearestId(event))}
          onPointerLeave={() => setHoveredId(null)}
          onPointerUp={(event) => {
            const id = nearestId(event);
            if (id) onSelect(id);
          }}
        >
          <rect
            x={targetX}
            y={MARGIN.top}
            width={Math.max(0, right - targetX)}
            height={bottom - MARGIN.top}
            className="fill-emerald-50"
          />
          {yTicks.map((tick) => (
            <g key={tick}>
              <line x1={MARGIN.left} x2={right} y1={y(tick)} y2={y(tick)} stroke="#e7e5e4" />
              <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="axis">
                {formatUsdShort(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text key={tick} x={x(tick)} y={bottom + 18} textAnchor="middle" className="axis">
              {formatPctPlain(tick)}
            </text>
          ))}
          <text x={right} y={HEIGHT - 6} textAnchor="end" className="axis">
            Chance of lasting (safer →)
          </text>
          <text x={0} y={12} className="axis">
            ↑ Typical ending balance
          </text>

          <line
            x1={targetX}
            x2={targetX}
            y1={MARGIN.top}
            y2={bottom}
            stroke="#57534e"
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <text
            x={targetX + (targetLabelFitsRight ? 6 : -6)}
            y={bottom - 8}
            textAnchor={targetLabelFitsRight ? "start" : "end"}
            className="halo fill-stone-700 text-xs font-medium"
          >
            {formatPctPlain(plan.success_threshold)} target
          </text>

          {points.map(({ result, cx, cy }) => {
            const visible = visibleIds.has(result.option.id);
            return (
              <g
                key={result.option.id}
                transform={`translate(${cx} ${cy})`}
                opacity={visible ? 1 : 0.12}
                stroke="#fff"
                strokeWidth={1.5}
              >
                <CategoryShape category={result.option.category} />
              </g>
            );
          })}

          <g transform={`translate(${baseX} ${baseY})`}>
            <path d="M0 -8 L8 0 L0 8 L-8 0 Z" fill="#1c1917" stroke="#fff" strokeWidth={2} />
            <text
              x={planLabelFitsLeft ? -12 : 0}
              y={planLabelFitsLeft ? 0 : -16}
              dy="0.32em"
              textAnchor={planLabelFitsLeft ? "end" : "start"}
              className="halo text-xs font-semibold"
            >
              Your plan
            </text>
          </g>

          {[selected, hovered].map(
            (point, i) =>
              point && (
                <g key={i} transform={`translate(${point.cx} ${point.cy})`} stroke="#fff">
                  <CategoryShape category={point.result.option.category} size={7} />
                  <circle r={12} fill="none" stroke="#1c1917" strokeWidth={i === 0 ? 2 : 1} />
                </g>
              ),
          )}
        </svg>
      )}
      {hovered && <MapTooltip result={hovered.result} x={hovered.cx} y={hovered.cy} width={width} />}
    </div>
  );
}

function MapTooltip({
  result,
  x,
  y,
  width,
}: {
  result: WhatIfResult;
  x: number;
  y: number;
  width: number;
}) {
  const tooltipWidth = Math.min(230, width);
  const left = Math.min(Math.max(0, x - tooltipWidth / 2), width - tooltipWidth);
  return (
    <div
      className="pointer-events-none absolute z-10 rounded-lg bg-stone-900 px-3 py-2 text-xs text-white shadow-lg"
      style={{
        left,
        top: y,
        width: tooltipWidth,
        transform: y > 110 ? "translateY(calc(-100% - 18px))" : "translateY(18px)",
      }}
    >
      <p className="font-medium">{optionLabel(result.option)}</p>
      <p className="mt-1">
        <strong>{formatPct(result.metrics.success_rate)}</strong>
        <span className="text-stone-300"> chance of lasting</span>
      </p>
      <p>
        <strong>{formatUsdShort(result.metrics.median_ending_balance)}</strong>
        <span className="text-stone-300"> typical ending balance</span>
      </p>
    </div>
  );
}
