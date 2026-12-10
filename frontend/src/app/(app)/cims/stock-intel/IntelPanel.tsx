"use client";

import { useId, useState } from "react";
import { ChartHeader, ViewFade, ViewSwitch, type ChartView } from "@/components/charts/ChartHeader";
import { fmtN } from "@/lib/stockIntel";
import { CountUp, Reveal } from "./IntelCharts";

// 🧩 STOCK INTELLIGENCE building blocks in the house dashboard look
//   Panel   = chart card like FORECAST / ORDER / DELIVERY (purple icon header + CHART / TABLE switch that slides)
//   KpiCard = number card like the STORE (MAX / MIN) cards: gradient badge + count-up + share pill + sparkline
//   Motion = components/motion/reveal.css (rise in on scroll, marks glide to their values), driven by <Reveal>.

export type PanelTable = { head: string[]; rows: (string | number | null | undefined)[][] };
const CARD = "rounded-[22px] border border-[#e2e4f0] bg-surface shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgb(20_25_60/0.05),0_22px_44px_-22px_rgb(37_99_235/0.35)]";

const VIEWS = new Map<string, ChartView>();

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
  // remembered per panel: STOCK INTELLIGENCE unmounts cards that leave the screen, the CHART / TABLE choice must survive that
  const vk = typeof title === "string" ? title : "";
  const [view, setViewState] = useState<ChartView>(() => VIEWS.get(vk) ?? "chart");
  const setView = (v: ChartView) => (VIEWS.set(vk, v), setViewState(v));
  return (
    <section className={`flex h-full min-w-0 flex-col overflow-hidden ${CARD} ${className}`}>
      <ChartHeader icon={icon} title={title} subtitle={subtitle} actions={(actions || table) && <>{actions}{table && <ViewSwitch value={view} onChange={setView} />}</>} />
      <ViewFade view={table ? view : "chart"} className={`flex min-w-0 flex-1 flex-col ${bodyClass}`}>
        {table && view === "table" ? <MiniTable t={table} /> : children}
      </ViewFade>
    </section>
  );
}

/** house DarkGray table header (same gradient as .data-table th), sticky */
export const TH = "sticky top-0 z-10 whitespace-nowrap bg-[linear-gradient(180deg,#55515e,#3f3c47)] px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-[inset_0_-2px_0_var(--accent)]";

function MiniTable({ t }: { t: PanelTable }) {
  if (!t.rows.length) return <div className="py-10 text-center text-sm font-semibold text-ink-soft">ไม่มีข้อมูล</div>;
  return (
    <div className="max-h-[340px] overflow-auto">
      <table className="w-full min-w-[320px] border-collapse text-sm tabular-nums">
        <thead>
          <tr>
            {t.head.map((h, i) => (
              <th key={h} className={`${TH} ${i ? "text-right" : "text-left"}`}>{h}</th>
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

export type KpiTone = "success" | "deep" | "yellow" | "danger" | "warning" | "info" | "accent" | "pink" | "primary";
const TONE: Record<KpiTone, { value: string; text: string; soft: string; badge: [string, string]; line: string }> = {
  success: { value: "#16a34a", text: "#14532d", soft: "#e8f8ee", badge: ["#4ade80", "#16a34a"], line: "#22c55e" },
  deep: { value: "#166534", text: "#14532d", soft: "#e3f1e7", badge: ["#22c55e", "#14532d"], line: "#166534" },
  yellow: { value: "#ca8a04", text: "#713f12", soft: "#fef9db", badge: ["#fde047", "#eab308"], line: "#eab308" },
  danger: { value: "#dc2626", text: "#991b1b", soft: "#fdecec", badge: ["#fb7185", "#dc2626"], line: "#ef4444" },
  warning: { value: "#ea580c", text: "#9a3412", soft: "#fff3e6", badge: ["#fdba74", "#f97316"], line: "#f97316" },
  info: { value: "#2563eb", text: "#1e3a8a", soft: "#e8f0fe", badge: ["#60a5fa", "#2563eb"], line: "#2563eb" },
  accent: { value: "#7c3aed", text: "#4c1d95", soft: "#f1ebfe", badge: ["#c4b5fd", "#7c3aed"], line: "#8b5cf6" },
  pink: { value: "#db2777", text: "#831843", soft: "#fdeaf4", badge: ["#f9a8d4", "#db2777"], line: "#ec4899" },
  primary: { value: "#1f2350", text: "#334155", soft: "#f1f4f9", badge: ["#94a3b8", "#475569"], line: "#64748b" },
};
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

/** tiny trend line with soft area; draws in with its card, then only morphs on live refresh */
export function Spark({ values, color, height = 34 }: { values: number[]; color: string; height?: number }) {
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
      <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#s${gid})`} className="si-fade" style={{ "--d": "600ms" } as React.CSSProperties} />
      <path d={line} pathLength={1} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="si-line" style={{ "--d": "250ms" } as React.CSSProperties} />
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
  const c = TONE[tone];
  const share = total ? (value / total) * 100 : null;
  const El = onClick ? "button" : "div";
  return (
    <Reveal i={i} className="h-full">
      <El
        type={onClick ? "button" : undefined}
        onClick={onClick}
        aria-pressed={onClick ? !!active : undefined}
        title={hint}
        className={`group relative flex h-full min-h-[150px] w-full min-w-0 flex-col overflow-hidden p-4 text-left ${CARD}`}
        style={active ? { borderColor: tint(c.line, 70), boxShadow: `0 0 0 1px ${tint(c.line, 55)}, 0 18px 40px -22px ${c.line}`, background: `linear-gradient(120deg, ${tint(c.line, 7)} 0%, var(--surface) 45%, ${tint(c.line, 12)} 100%)` } : undefined}
      >
        <span className="absolute inset-y-0 left-0 w-1" style={{ background: c.line }} />
        <span className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full opacity-[.08] transition-transform duration-500 group-hover:scale-125" style={{ background: c.line }} />
        <div className="relative flex items-start justify-between gap-2">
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
        <div className="relative mt-auto grid gap-1.5 pt-2">
          {spark && <Spark values={spark} color={c.line} />}
          {share !== null && (
            <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold" style={{ background: c.soft, color: c.text }}>
              <span className="relative h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: tint(c.line, 15) }}>
                <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${Math.min(100, share)}%` }}>
                  <span className="si-bar block size-full rounded-full" style={{ "--d": `${300 + i * 60}ms`, background: c.line } as React.CSSProperties} />
                </span>
              </span>
              <span className="whitespace-nowrap tabular-nums">{share.toFixed(1)}% · {fmtN(total)} {totalLabel}</span>
            </div>
          )}
        </div>
      </El>
    </Reveal>
  );
}
