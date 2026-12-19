"use client";

import { memo } from "react";
import { SYMBOL_LABEL, type StatusSymbol, type SymbolShape } from "@/lib/npi";
import { useSymbols } from "./npiApi";

// Status symbol = shape + colour (GET lookups, per-heading override via props); never colour alone.
// Look = sister SPTT dashboard legend: green circle, yellow triangle, red circle, gray pill, thin black outline.
const FALLBACK: Record<StatusSymbol, { shape: SymbolShape; color: string }> = {
  NOT_STARTED: { shape: "PILL", color: "#D9D9D9" }, ON_TIME: { shape: "CIRCLE", color: "#92D050" }, AT_RISK: { shape: "TRIANGLE", color: "#FFFF00" },
  DELAY: { shape: "CIRCLE", color: "#FF0000" }, COMPLETED: { shape: "CIRCLE", color: "#92D050" },
};
const LINE = { stroke: "#000", strokeWidth: 1, strokeLinejoin: "round" as const };
function Shape({ shape, color }: { shape: SymbolShape; color: string }) {
  switch (shape) {
    case "PILL": return <rect x="2" y="7.5" width="20" height="9" rx="4.5" fill={color} {...LINE} />;
    case "TRIANGLE": return <path d="M12 3.5 21.5 20.5H2.5Z" fill={color} {...LINE} />;
    case "SQUARE": return <rect x="3.5" y="3.5" width="17" height="17" rx="3" fill={color} {...LINE} />;
    case "DIAMOND": return <path d="M12 2.5 21.5 12 12 21.5 2.5 12Z" fill={color} {...LINE} />;
    case "CROSS": return <path d="M5 5 19 19M19 5 5 19" stroke={color} strokeWidth="4.5" strokeLinecap="round" />;
    default: return <circle cx="12" cy="12" r="8.5" fill={color} {...LINE} />;
  }
}

export const NpiSymbol = memo(function NpiSymbol({ code, size = 22, withLabel, shape, color }: { code: StatusSymbol; size?: number; withLabel?: boolean; shape?: SymbolShape; color?: string }) {
  const base: { shape: SymbolShape; color: string } = useSymbols()?.find((s) => s.code === code) ?? FALLBACK[code];
  const d = { shape: shape ?? base.shape, color: color ?? base.color }; // overrides = per-heading symbol / unsaved preview
  return (
    <span className="inline-flex items-center gap-1.5" role="img" aria-label={SYMBOL_LABEL[code].th} title={`${SYMBOL_LABEL[code].en} · ${SYMBOL_LABEL[code].th}`}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><Shape shape={d.shape} color={d.color} /></svg>
      {withLabel && <span className="text-xs font-semibold text-slate-700">{SYMBOL_LABEL[code].en}</span>}
    </span>
  );
});

// legend with EN + Thai text (under the grid)
export function SymbolLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5" aria-label="สัญลักษณ์สถานะ">
      {(["ON_TIME", "COMPLETED", "AT_RISK", "DELAY", "NOT_STARTED"] as const).map((c) => (
        <li key={c} className="flex items-center gap-1.5"><NpiSymbol code={c} size={18} /><span className="text-xs font-semibold text-slate-700">{SYMBOL_LABEL[c].en}</span><span className="text-xs text-slate-500">{SYMBOL_LABEL[c].th}</span></li>
      ))}
    </ul>
  );
}
