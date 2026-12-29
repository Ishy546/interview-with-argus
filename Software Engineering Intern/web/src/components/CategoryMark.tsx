import { CATEGORIES } from "@/lib/options";
import type { WhatIfCategory } from "@/lib/types";

const COLORS = Object.fromEntries(CATEGORIES.map(({ id, color }) => [id, color]));

/** An SVG shape centred on (0, 0). Shape and colour both identify the category. */
export function CategoryShape({ category, size = 5 }: { category: WhatIfCategory; size?: number }) {
  const fill = COLORS[category];
  if (category === "spending_step") return <circle r={size} fill={fill} />;
  if (category === "allocation_step") {
    const half = size * 0.9;
    return <rect x={-half} y={-half} width={half * 2} height={half * 2} rx={1} fill={fill} />;
  }
  const r = size * 1.25;
  return <path d={`M0 ${-r} L${r} ${r * 0.8} L${-r} ${r * 0.8} Z`} fill={fill} />;
}

export function CategoryMark({ category }: { category: WhatIfCategory }) {
  return (
    <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true" className="shrink-0">
      <CategoryShape category={category} />
    </svg>
  );
}
