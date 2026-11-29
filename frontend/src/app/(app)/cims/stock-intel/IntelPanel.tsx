"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useId, useState } from "react";
import { ChartHeader, ViewFade, ViewSwitch, type ChartView } from "@/components/charts/ChartHeader";
import { EASE } from "@/lib/motion";
import { fmtN } from "@/lib/stockIntel";
import { CountUp } from "./IntelCharts";

// 🧩 STOCK INTELLIGENCE building blocks in the house dashboard look
//   Panel   = chart card like FORECAST / ORDER / DELIVERY (purple icon header + CHART / TABLE switch that slides)
//   KpiCard = number card like the STORE (MAX / MIN) cards: gradient badge + count-up + share pill + sparkline

export type PanelTable = { head: string[]; rows: (string | number | null | undefined)[][] };

export function Panel({
  icon = "/images/dashboard/chart.png",
  title,
  subtitle,
  actions,
  table,
  className = "",
  bodyClass = "p-4",
  children,
}: {
  icon?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** given = CHART / TABLE switch on the header */
  table?: PanelTable;
  className?: string;
  bodyClass?: string;
  children: React.ReactNode;
}) {
  const [view, setView] = useState<ChartView>("chart");
  return (
    <section className={`flex h-full min-w-0 flex-col overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] ${className}`}>
      <ChartHeader icon={icon} title={title} subtitle={subtitle} actions={(actions || table) && <>{actions}{table && <ViewSwitch value={view} onChange={setView} />}</>} />
      <ViewFade view={table ? view : "chart"} className={`min-w-0 flex-1 ${bodyClass}`}>
        {table && view === "table" ? <MiniTable t={table} /> : children}
      </ViewFade>
    </section>
  );
}

function MiniTable({ t }: { t: PanelTable }) {
  if (!t.rows.length) return <div className="py-10 text-center text-sm font-semibold text-ink-soft">ไม่มีข้อมูล</div>;
  return (
    <div className="max-h-[340px] overflow-auto">
      <table className="w-full min-w-[320px] border-collapse text-sm tabular-nums">
        <thead className="sticky top-0 bg-surface">
          <tr className="text-[11px] uppercase tracking-wider text-ink-soft">
            {t.head.map((h, i) => (
              <th key={h} className={`border-b border-line px-3 py-2 font-bold ${i ? "text-right" : "text-left"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, ri) => (
            <tr key={ri} className="transition-colors hover:bg-[#e8f0ff]">
              {r.map((c, i) => (
                <td key={i} className={`border-b border-line px-3 py-2 ${i ? "text-right font-semibold" : "font-bold"}`}>
                  {typeof c === "number" ? fmtN(c) : c ?? "-"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type KpiTone = "success" | "danger" | "warning" | "info" | "accent" | "primary";
const TONE: Record<KpiTone, { value: string; text: string; soft: string; badge: [string, string]; line: string }> = {
  success: { value: "var(--success)", text: "#1b5e20", soft: "#e8f5e9", badge: ["#4ade80", "#15803d"], line: "#16a34a" },
  danger: { value: "var(--danger)", text: "#b71c1c", soft: "#ffebee", badge: ["#fb7185", "#e11d48"], line: "#e11d48" },
  warning: { value: "var(--warning)", text: "#c2410c", soft: "#fff3e0", badge: ["#fbbf24", "#f97316"], line: "#f97316" },
  info: { value: "#2563eb", text: "#0d47a1", soft: "#e3f2fd", badge: ["#38bdf8", "#2563eb"], line: "#2563eb" },
  accent: { value: "#6d28d9", text: "#5b21b6", soft: "#f3e8ff", badge: ["#a78bfa", "#6d28d9"], line: "#7c3aed" },
  primary: { value: "#1f2350", text: "#334155", soft: "#f1f5f9", badge: ["#94a3b8", "#475569"], line: "#475569" },
};
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

/** tiny trend line with soft area; draws once on mount, then just morphs on live refresh */
export function Spark({ values, color, height = 34 }: { values: number[]; color: string; height?: number }) {
  const reduce = useReducedMotion();
  const gid = useId().replace(/:/g, "");
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const W = 160, H = height, max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 3 - (v / max) * (H - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height: H }} aria-hidden>
      <defs>
        <linearGradient id={`s${gid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#s${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.6, delay: reduce ? 0 : 0.5 }} />
      <motion.path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1.1, ease: EASE, delay: reduce ? 0 : 0.25 }} />
    </svg>
  );
}

export function KpiCard({
  label,
  value,
  text,
  total,
  totalLabel = "PARTS",
  tone,
  icon,
  spark,
  hint,
  active,
  onClick,
  i = 0,
}: {
  label: string;
  value: number;
  /** shown instead of the number (e.g. "3.2 วัน") */
  text?: string;
  total?: number;
  totalLabel?: string;
  tone: KpiTone;
  icon?: string;
  spark?: number[];
  hint?: string;
  active?: boolean;
  onClick?: () => void;
  i?: number;
}) {
  const reduce = useReducedMotion();
  const c = TONE[tone];
  const share = total ? (value / total) * 100 : null;
  const El = onClick ? motion.button : motion.div;
  return (
    <El
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? !!active : undefined}
      title={hint}
      initial={{ opacity: 0, y: reduce ? 0 : 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0.15 : 0.5, ease: EASE, delay: reduce ? 0 : Math.min(i * 0.06, 0.4) }}
      className="group relative flex min-h-[150px] min-w-0 flex-col overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface p-4 text-left shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgb(20_25_60/0.05),0_20px_40px_-22px_rgb(40_45_110/0.38)]"
      style={active ? { borderColor: tint(c.line, 70), boxShadow: `0 0 0 1px ${tint(c.line, 55)}, 0 18px 40px -22px ${c.line}`, background: `linear-gradient(120deg, ${tint(c.line, 7)} 0%, var(--surface) 45%, ${tint(c.line, 12)} 100%)` } : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[12px] font-extrabold uppercase tracking-wide text-[#1f2350]">{label}</div>
          <div className="mt-0.5 text-[22px] font-extrabold leading-tight tabular-nums sm:text-[28px] 2xl:text-[32px]" style={{ color: c.value }}>
            {text ?? <CountUp value={value} />}
          </div>
        </div>
        <span
          className="grid size-11 shrink-0 place-items-center rounded-[14px] transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105"
          style={{ background: `linear-gradient(145deg, ${c.badge[0]}, ${c.badge[1]})`, boxShadow: `0 8px 18px -8px ${c.badge[1]}, inset 0 1px 0 rgb(255 255 255 / .35)` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon ?? "/images/dashboard/chart.png"} alt="" draggable={false} className="size-6 object-contain" />
        </span>
      </div>
      <div className="mt-auto grid gap-1.5 pt-2">
        {spark && <Spark values={spark} color={c.line} />}
        {share !== null && (
          <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold" style={{ background: c.soft, color: c.text }}>
            <span className="relative h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: tint(c.line, 15) }}>
              <motion.span className="absolute inset-y-0 left-0 w-full origin-left rounded-full" style={{ background: c.line }} initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, (share ?? 0) / 100) }} transition={{ duration: reduce ? 0 : 0.9, ease: EASE, delay: reduce ? 0 : 0.3 + i * 0.05 }} />
            </span>
            <span className="whitespace-nowrap tabular-nums">{share.toFixed(1)}% · {fmtN(total)} {totalLabel}</span>
          </div>
        )}
      </div>
    </El>
  );
}
