"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { memo, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { Spark, type KpiTone } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { Reveal, useSeen } from "@/components/motion/Reveal";
import { EASE } from "@/lib/motion";
import { hm, lampOf, nf, type Machine } from "@/lib/oee";

// number formats (module-level so a Count effect does not restart on every render)
export const FMT = {
  n: (v: number) => nf(Math.round(v)),
  pct: (v: number) => `${v.toFixed(1)}%`,
  hm: (v: number) => hm(v),
  signed: (v: number) => `${Math.round(v) > 0 ? "+" : ""}${nf(Math.round(v))}`,
};
export type Fmt = keyof typeof FMT;

/** LIVE UPDATE highlight: when `dep` changes (not on the first render) the element gets the indigo .oee-flash for 1.6 s; nothing re-renders */
export function useFlash<T extends HTMLElement>(dep: unknown): RefObject<T | null> {
  const ref = useRef<T>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = ref.current;
    if (!el) return;
    el.classList.remove("oee-flash");
    void el.offsetWidth; // restart on back-to-back changes
    el.classList.add("oee-flash");
    const end = (e: Event) => e.target === el && el.classList.remove("oee-flash");
    el.addEventListener("animationend", end);
    return () => el.removeEventListener("animationend", end);
  }, [dep]);
  return ref;
}

/** Counts 0 -> value when it first scrolls into view (after `delay` ms, 1.1 s, house ease); later changes tween from the OLD value (0.6 s, no restart). Reduced motion = instant. */
export function Count({ value: raw, fmt = "n", delay = 0, className = "" }: { value: number; fmt?: Fmt; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const mv = useMotionValue(0);
  const first = useRef(true);
  const f = FMT[fmt];
  const text = useTransform(mv, f);
  useEffect(() => {
    if (!seen) return;
    const value = Number.isFinite(raw) ? raw : 0; // API sends null for "no data"; animate(mv, null) crashes framer
    if (reduce) {
      mv.set(value);
      return;
    }
    const intro = first.current;
    first.current = false;
    const c = animate(mv, value, { duration: intro ? 0.8 : 0.6, ease: EASE, delay: intro ? delay / 1000 : 0 });
    return () => c.stop();
  }, [raw, seen, reduce, mv, delay]);
  const fl = useFlash<HTMLSpanElement>(raw);
  return <span ref={fl} className="inline-block rounded"><motion.span ref={ref} className={`tabular-nums ${className}`}>{text}</motion.span></span>;
}

const TONE: Record<KpiTone, { value: string; soft: string; text: string; badge: [string, string]; line: string }> = {
  success: { value: "#0284c7", text: "#0c4a6e", soft: "#e0f2fe", badge: ["#7dd3fc", "#0ea5e9"], line: "#38bdf8" },
  deep: { value: "#1d4ed8", text: "#1e3a8a", soft: "#e0e7ff", badge: ["#93c5fd", "#2563eb"], line: "#3b82f6" },
  yellow: { value: "#ca8a04", text: "#713f12", soft: "#fef9db", badge: ["#fde047", "#eab308"], line: "#eab308" },
  danger: { value: "#dc2626", text: "#991b1b", soft: "#fdecec", badge: ["#fb7185", "#dc2626"], line: "#ef4444" },
  warning: { value: "#ea580c", text: "#9a3412", soft: "#fff3e6", badge: ["#fdba74", "#f97316"], line: "#f97316" },
  info: { value: "#2563eb", text: "#1e3a8a", soft: "#e8f0fe", badge: ["#60a5fa", "#2563eb"], line: "#2563eb" },
  accent: { value: "#7c3aed", text: "#4c1d95", soft: "#f1ebfe", badge: ["#c4b5fd", "#7c3aed"], line: "#8b5cf6" },
  pink: { value: "#db2777", text: "#831843", soft: "#fdeaf4", badge: ["#f9a8d4", "#db2777"], line: "#ec4899" },
  primary: { value: "#1f2350", text: "#334155", soft: "#f1f4f9", badge: ["#94a3b8", "#475569"], line: "#64748b" },
};
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
const CARD = "rounded-[22px] border border-[#e2e4f0] bg-surface shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgb(20_25_60/0.05),0_22px_44px_-22px_rgb(37_99_235/0.35)]";

/** KPI card like IntelPanel KpiCard, but EVERY number counts up (percent / h:mm / pieces) with the house stagger (120 ms + 60 ms per card) */
export function KpiTile({ label, value = 0, fmt = "n", text, total, totalLabel = "PCS", tone, icon, spark, hint, onClick, i = 0 }: {
  label: string; value?: number; fmt?: Fmt; text?: string; total?: number; totalLabel?: string; tone: KpiTone; icon?: string; spark?: number[]; hint?: string; onClick?: () => void; i?: number;
}) {
  const c = TONE[tone];
  const share = total ? Math.min(100, (value / total) * 100) : null;
  const El = onClick ? "button" : "div";
  const d = 40 + i * 50;
  return (
    <Reveal i={i} className="oee-up h-full">
      <El type={onClick ? "button" : undefined} onClick={onClick} title={hint} className={`group relative flex h-full min-h-[150px] w-full min-w-0 flex-col overflow-hidden p-4 text-left focus-visible:outline-2 focus-visible:outline-accent ${CARD}`}>
        <span className="absolute inset-y-0 left-0 w-1" style={{ background: c.line }} />
        <span className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full opacity-[.08] transition-transform duration-500 group-hover:scale-125" style={{ background: c.line }} />
        <div className="relative flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[12px] font-extrabold uppercase tracking-wide text-[#1f2350]">{label}</div>
            <div className="mt-0.5 text-[22px] font-extrabold leading-tight tabular-nums sm:text-[28px] 2xl:text-[32px]" style={{ color: c.value }}>
              {text !== undefined ? <span className="si-fade" style={{ "--d": `${d}ms` } as React.CSSProperties}>{text}</span> : <Count value={value} fmt={fmt} delay={d} />}
            </div>
          </div>
          <span className="grid size-11 shrink-0 place-items-center rounded-[14px] transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" style={{ background: `linear-gradient(145deg, ${c.badge[0]}, ${c.badge[1]})`, boxShadow: `0 8px 18px -8px ${c.badge[1]}, inset 0 1px 0 rgb(255 255 255 / .35)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon ?? "/images/dashboard/chart.png"} alt="" draggable={false} className="size-6 object-contain" />
          </span>
        </div>
        <div className="relative mt-auto grid gap-1.5 pt-2">
          {spark && <Spark values={spark} color={c.line} />}
          {share !== null && (
            <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold" style={{ background: c.soft, color: c.text }}>
              <span className="relative h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: tint(c.line, 15) }}>
                <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${share}%` }}>
                  <span className="si-bar block size-full rounded-full" style={{ "--d": `${d + 200}ms`, background: c.line } as React.CSSProperties} />
                </span>
              </span>
              <span className="whitespace-nowrap tabular-nums">{share.toFixed(1)}% · {nf(total)} {totalLabel}</span>
            </div>
          )}
        </div>
      </El>
    </Reveal>
  );
}

// ---------- palette: meaning colors only (good / warn / bad) + house blue / violet for neutral series
export const GOOD = "#0ea5e9", WARN = "#f59e0b", BAD = "#ef5b6b"; // soft sky / amber / rose (นนท์ 2026-12-13: no dark green)
export const SERIES = { oee: "#1d4ed8", a: "#2563eb", p: "#8b5cf6", q: "#0e9aa7", plan: "#c7d2fe" } as const;
/** OEE / A / P / Q lamp (PLAN STATUS traffic light, thresholds 92 / 70): green / yellow / red fill */
export const toneColor = (frac: number | null | undefined) => lampOf(frac).fill;
/** same lamp as a text-safe ink (yellow -> dark amber) */
export const toneInk = (frac: number | null | undefined) => lampOf(frac).ink;
/** NG share (fraction): <= 1% good, 1-3% warn, > 3% bad */
export const ngColor = (frac: number | null | undefined) => { const v = (frac ?? 0) * 100; return v <= 1 ? GOOD : v <= 3 ? WARN : BAD; };

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mixHex = (a: string, b: string, t: number) => {
  const x = hex(a), y = hex(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};
/** n shades of one base color (darkest first) for ranked slices: sequential, never a rainbow */
export const ramp = (base: string, n: number) => Array.from({ length: n }, (_, i) => mixHex(base, "#ffffff", n < 2 ? 0 : (i / (n - 1)) * 0.55));

/** the one progress bar ("หลอด"): 10 px rounded track, soft gradient fill, inner highlight, optional target tick, striped cap when v > 1 */
export function Meter({ v, color, h = 10, target, delay = 0 }: { v: number; color: string; h?: number; target?: number; delay?: number }) {
  const w = Math.max(0, Math.min(1, v)) * 100;
  const fl = useFlash<HTMLSpanElement>(Math.round(v * 1000));
  return (
    <span ref={fl} className="relative block rounded-full" style={{ height: h, background: `color-mix(in srgb, ${color} 10%, #eef1f8)` }}>
      <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${v > 0 ? Math.max(1.5, w) : 0}%` }}>
        <span className="si-bar block size-full rounded-full" style={{ "--d": `${delay}ms`, background: `linear-gradient(90deg, color-mix(in srgb, ${color} 55%, white), ${color})`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / .07), inset 0 1px 0 rgb(255 255 255 / .45)" } as React.CSSProperties} />
      </span>
      {v > 1 && <span className="absolute inset-y-0 right-0 w-[7%] rounded-r-full" style={{ backgroundImage: "repeating-linear-gradient(135deg, rgb(255 255 255 / .75) 0 2px, transparent 2px 5px)" }} title="เกิน 100%" aria-hidden />}
      {target !== undefined && <span className="absolute inset-y-0 w-[2px] bg-[#1f2350]/70" style={{ left: `${target * 100}%` }} aria-hidden />}
    </span>
  );
}

export type RankItem = { key: string; label: string; sub?: string; value: number; color: string; text?: string };
/** ranked list: rank chip, label, value + share, Meter. One tone per list (or per item for meaning colors). */
export function RankList({ items, onPick, active, unit = "", max, empty = "ไม่มีข้อมูล", percent }: { items: RankItem[]; onPick?: (k: string) => void; active?: string | null; unit?: string; max?: number; empty?: string; percent?: boolean }) {
  const top = percent ? 100 : Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!items.length || items.every((i) => i.value === 0)) return <div className="grid min-h-32 place-items-center py-8 text-center text-sm font-semibold text-ink-soft">{empty}</div>;
  return (
    <ul className="grid gap-0.5 overflow-y-auto pr-1 [scrollbar-width:thin]" style={max ? { maxHeight: `calc(${max} * 3.1rem)` } : undefined}>
      {items.map((it, n) => {
        const on = active === it.key;
        const body = (
          <>
            <span className="flex min-w-0 items-center gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-md bg-[#eef1f8] text-[10px] font-extrabold text-[#4b5b8f]">{n + 1}</span>
              <span className="flex min-w-0 flex-1 items-baseline gap-2">
                <span className="truncate text-xs font-extrabold text-ink">{it.label}</span>
                {it.sub && <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-ink-soft">{it.sub}</span>}
              </span>
              <span className="shrink-0 text-right text-xs font-extrabold tabular-nums text-ink">
                {it.text ?? nf(it.value)}{unit}
                {!percent && total > 0 && <span className="ml-1.5 inline-block w-9 font-semibold text-ink-soft">{((it.value / total) * 100).toFixed(0)}%</span>}
              </span>
            </span>
            <Meter v={it.value / top} color={it.color} delay={80 + n * 50} />
          </>
        );
        return (
          <li key={it.key}>
            {onPick ? (
              <button type="button" onClick={() => onPick(it.key)} aria-pressed={on} className={`grid w-full gap-1.5 rounded-lg px-2 py-1.5 text-left transition-[background-color,translate] duration-200 hover:-translate-y-px hover:bg-[#f3f6fd] focus-visible:outline-2 focus-visible:outline-accent ${on ? "bg-[#eef3fd] ring-1 ring-[#2563eb]/40" : ""}`}>{body}</button>
            ) : (
              <div className="grid gap-1.5 px-2 py-1.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// =====================================================================================================
// LOCAL CHARTS (replace IntelCharts on the OEE pages): draw in when the card is revealed (si-* kit), tween on live data,
// hover = lift + others dim to 40% + tooltip in the .ms-menu look, indigo flash when a value changes. Palette = meaning colors / one hue.
// =====================================================================================================
export const niceMax = (v: number) => {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};
const TIP = "pointer-events-none z-30 rounded-2xl border border-line/60 bg-surface px-3 py-2 text-xs font-bold text-ink shadow-[0_12px_30px_-12px_rgb(40_45_110/.35)]";
const Dot = ({ c }: { c: string }) => <span className="inline-block size-2.5 rounded-[3px]" style={{ background: c }} />;
export const ChartLegend = ({ items }: { items: { label: string; color: string; ghost?: boolean }[] }) => (
  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-ink-soft">
    {items.map((i) => (
      <span key={i.label} className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-3.5 rounded-[3px]" style={i.ghost ? { border: `1.5px dashed ${i.color}` } : { background: i.color }} />
        {i.label}
      </span>
    ))}
  </div>
);
const NoChart = ({ text }: { text: string }) => <div className="grid min-h-40 place-items-center py-8 text-center text-sm font-semibold text-ink-soft">{text}</div>;
const YAxis = ({ max, fmt }: { max: number; fmt: (v: number) => string }) => (
  <div className="flex w-10 shrink-0 flex-col-reverse justify-between pr-1.5 text-right text-[10px] font-bold tabular-nums text-ink-soft" aria-hidden>
    {[0, 0.5, 1].map((t) => <span key={t}>{fmt(max * t)}</span>)}
  </div>
);
const Grid = () => <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-rows-4">{[0, 1, 2, 3].map((g) => <span key={g} className="border-t border-dashed border-line/70" />)}</div>;

/** a number cell that flashes indigo when it changes (tables / lists) */
export function FlashNum({ value, fmt = "n", className = "" }: { value: number | null | undefined; fmt?: Fmt; className?: string }) {
  const fl = useFlash<HTMLSpanElement>(value);
  return <span ref={fl} className={`inline-block rounded tabular-nums ${className}`}>{value == null ? "-" : FMT[fmt](value)}</span>;
}

// ---------- COLUMNS (grouped; a "ghost" series is drawn as a dashed outline = plan / target)
export type CSeries = { name: string; color: string; values: number[]; ghost?: boolean; colors?: string[] };
type GroupP = { i: number; n: number; label: string; vals: number[]; sig: string; series: CSeries[]; max: number; on: boolean; values: boolean; fmt: (v: number) => string; picked: boolean; onPick?: (i: number) => void };
const ColGroup = memo(function ColGroup({ i, n, label, vals, series, max, on, values, fmt, picked, onPick }: GroupP) {
  const fl = useFlash<HTMLDivElement>(vals.join("|"));
  const side = i < n / 3 ? "left-0" : i > (2 * n) / 3 ? "right-0" : "left-1/2 -translate-x-1/2";
  const bars = series.map((s, k) => ({ s, k, v: vals[k] ?? 0 }));
  const Wrap = onPick ? "button" : "div";
  return (
    <Wrap type={onPick ? "button" : undefined} onClick={onPick ? () => onPick(i) : undefined} aria-label={`${label}: ${series.map((s, k) => `${s.name} ${fmt(vals[k] ?? 0)}`).join(", ")}`} className={`oee-colg group/c relative flex h-full min-w-0 flex-1 items-end justify-center gap-[3px] rounded-lg transition-[opacity,transform,background-color,box-shadow] duration-300 hover:z-20 hover:scale-[1.03] focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-accent ${on ? "bg-[#eef3fd] shadow-[0_0_0_1px_rgba(37,99,235,.25),0_8px_22px_-10px_rgba(37,99,235,.55)]" : ""} ${picked ? "ring-2 ring-[#2563eb]/50" : ""}`}>
      <span ref={fl} className="absolute inset-0 rounded-lg" aria-hidden />
      {bars.map(({ s, k, v }) =>
        s.ghost ? (
          <span key={k} className="oee-h pointer-events-none absolute inset-x-[6%] bottom-0 block rounded-t-md border-2 border-dashed border-b-0" style={{ height: `${(v / max) * 100}%`, borderColor: s.color }} />
        ) : (
          <span key={k} className="oee-h relative z-[1] block w-full max-w-9 self-end" style={{ height: `${(v / max) * 100}%` }}>
            <span className="si-col block size-full rounded-t-xl" style={{ "--d": `${i * 45 + k * 80}ms`, background: `linear-gradient(0deg, color-mix(in srgb, ${s.colors?.[i] ?? s.color} 45%, white), ${s.colors?.[i] ?? s.color})`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / .07), inset 0 1px 0 rgb(255 255 255 / .5)" } as React.CSSProperties} />
            {values && v > 0 && <span className="si-fade absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-extrabold tabular-nums text-ink" style={{ "--d": `${i * 45 + 500}ms` } as React.CSSProperties}>{fmt(v)}</span>}
          </span>
        ),
      )}
      <span className={`${TIP} absolute top-1 hidden min-w-28 text-left group-hover/c:block group-focus-visible/c:block ${side}`}>
        <span className="mb-1 block text-ink">{label}</span>
        {series.map((s, k) => <span key={s.name} className="flex items-center justify-between gap-3 whitespace-nowrap font-semibold text-ink-soft"><span className="inline-flex items-center gap-1.5"><Dot c={s.colors?.[i] ?? s.color} />{s.name}</span><b className="tabular-nums text-ink">{fmt(vals[k] ?? 0)}</b></span>)}
      </span>
    </Wrap>
  );
}, (a, b) => a.sig === b.sig && a.max === b.max && a.on === b.on && a.picked === b.picked && a.n === b.n && a.label === b.label && a.values === b.values);

export const Columns = memo(function Columns({ labels, series, height = 220, onPick, active, picked, empty = "ไม่มีข้อมูล", fmt = FMT.n, showValues, axisLabels = labels }: { labels: string[]; series: CSeries[]; height?: number; onPick?: (i: number) => void; active?: number | null; picked?: number | null; empty?: string; fmt?: (v: number) => string; showValues?: boolean; axisLabels?: string[] }) {
  const all = series.flatMap((s) => s.values);
  const max = niceMax(Math.max(0, ...all) * 1.08);
  if (!labels.length || all.every((v) => !v)) return <NoChart text={empty} />;
  const step = Math.ceil(labels.length / 12);
  return (
    <div className="grid gap-2">
      {series.length > 1 && <ChartLegend items={series.map((s) => ({ label: s.name, color: s.color, ghost: s.ghost }))} />}
      <div className="flex" style={{ height }}>
        <YAxis max={max} fmt={fmt} />
        <div className="oee-cols relative flex min-w-0 flex-1 items-stretch gap-1 sm:gap-1.5">
          <Grid />
          {labels.map((l, i) => {
            const vals = series.map((s) => s.values[i] ?? 0);
            return <ColGroup key={`${l}-${i}`} i={i} n={labels.length} label={l} vals={vals} sig={vals.join("|")} series={series} max={max} on={active === i} picked={picked === i} values={!!showValues && labels.length <= 14} fmt={fmt} onPick={onPick && vals.some((v) => v > 0) ? onPick : undefined} />;
          })}
        </div>
      </div>
      <div className="flex pl-10 text-center text-[10px] font-bold tabular-nums text-ink-soft" aria-hidden>
        {axisLabels.map((l, i) => <span key={i} className={`min-w-0 flex-1 gap-1 sm:mx-[3px] ${i % step ? "invisible" : ""} ${active === i ? "font-extrabold text-[#2563eb]" : ""}`}>{l}</span>)}
      </div>
    </div>
  );
});

// ---------- AREA / LINE (smooth path tweens to new data, wipes in left -> right, crosshair + tooltip)
const smooth = (pts: [number, number][]) => pts.map(([x, y], i) => (i ? `C${((pts[i - 1][0] + x) / 2).toFixed(1)},${pts[i - 1][1].toFixed(1)} ${((pts[i - 1][0] + x) / 2).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}` : `M${x.toFixed(1)},${y.toFixed(1)}`)).join(" ");
export const AreaChart = memo(function AreaChart({ labels, series, height = 240, empty = "ไม่มีข้อมูล", fmt = FMT.n, fmtLabel = (s: string) => s, target }: { labels: string[]; series: { name: string; color: string; values: number[] }[]; height?: number; empty?: string; fmt?: (v: number) => string; fmtLabel?: (s: string) => string; target?: number }) {
  const [hi, setHi] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const n = labels.length;
  const all = series.flatMap((s) => s.values);
  const max = niceMax(Math.max(0, target ?? 0, ...all) * 1.08);
  const fl = useFlash<HTMLDivElement>(all.join("|"));
  if (!n || all.every((v) => !v)) return <NoChart text={empty} />;
  const W = 600, H = 200;
  const X = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const Y = (v: number) => H - 4 - (v / max) * (H - 8);
  const step = Math.ceil(n / 7);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHi(n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  return (
    <div className="grid gap-2">
      <ChartLegend items={series.map((s) => ({ label: s.name, color: s.color }))} />
      <div className="flex" style={{ height }}>
        <YAxis max={max} fmt={fmt} />
        <div ref={fl} className="relative min-w-0 flex-1 rounded-lg" onPointerMove={move} onPointerLeave={() => setHi(null)}>
          <Grid />
          {target !== undefined && target <= max && (
            <>
              <span className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-[#1f2350]/35" style={{ top: `${(Y(target) / H) * 100}%` }} aria-hidden />
              <span className="pointer-events-none absolute right-1 -translate-y-full rounded bg-surface/80 px-1 text-[9.5px] font-extrabold text-[#1f2350]/70" style={{ top: `${(Y(target) / H) * 100}%` }} aria-hidden>TARGET {fmt(target)}</span>
            </>
          )}
          <div className="oee-wipe absolute inset-0">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" role="img" aria-label={series.map((s) => s.name).join(", ")}>
              <defs>{series.map((s, k) => <linearGradient key={s.name} id={`a${gid}${k}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity=".32" /><stop offset="1" stopColor={s.color} stopOpacity="0" /></linearGradient>)}</defs>
              {series.map((s, k) => {
                const pts = s.values.map((v, i) => [X(i), Y(v)] as [number, number]);
                const line = n === 1 ? `M0,${pts[0][1]} L${W},${pts[0][1]}` : smooth(pts);
                return (
                  <g key={s.name}>
                    {(k === 0 || series.length === 1) && <motion.path initial={false} animate={{ d: `${line} L${W},${H} L0,${H} Z` }} transition={reduce ? { duration: 0 } : { duration: 0.6, ease: EASE }} fill={`url(#a${gid}${k})`} />}
                    <motion.path initial={false} animate={{ d: line }} transition={reduce ? { duration: 0 } : { duration: 0.6, ease: EASE }} fill="none" stroke={s.color} strokeWidth={k === 0 || series.length === 1 ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
            </svg>
          </div>
          {hi !== null && (
            <>
              <span className="pointer-events-none absolute inset-y-0 w-px bg-[#1f2350]/25" style={{ left: `${n === 1 ? 50 : (hi / (n - 1)) * 100}%` }} aria-hidden />
              {series.map((s) => <span key={s.name} className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: `${n === 1 ? 50 : (hi / (n - 1)) * 100}%`, top: `${(Y(s.values[hi] ?? 0) / H) * 100}%`, background: s.color }} aria-hidden />)}
              <div className={`${TIP} absolute top-1 min-w-32 ${hi > n / 2 ? "right-2" : "left-2"}`}>
                <span className="mb-1 block text-ink">{fmtLabel(labels[hi])}</span>
                {series.map((s) => <span key={s.name} className="flex items-center justify-between gap-3 font-semibold text-ink-soft"><span className="inline-flex items-center gap-1.5"><Dot c={s.color} />{s.name}</span><b className="tabular-nums text-ink">{fmt(s.values[hi] ?? 0)}</b></span>)}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="relative ml-10 h-4 text-[10px] font-bold tabular-nums text-ink-soft" aria-hidden>
        {labels.map((l, i) => (i % step === 0 ? <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${n === 1 ? 50 : (i / (n - 1)) * 100}%` }}>{fmtLabel(l)}</span> : null))}
      </div>
    </div>
  );
});

// ---------- DONUT (sweeps in, slice lifts + others dim on hover, centre follows the hover, legend list = same hover / click)
export type DSlice = { key: string; label: string; value: number; color: string };
export const Donut = memo(function Donut({ slices, title, fmt = FMT.n, onPick, empty = "ไม่มีข้อมูล" }: { slices: DSlice[]; title: string; fmt?: (v: number) => string; onPick?: (k: string) => void; empty?: string }) {
  const [hov, setHov] = useState<string | null>(null);
  const live = slices.filter((s) => s.value > 0);
  const total = live.reduce((a, s) => a + s.value, 0);
  const fl = useFlash<HTMLDivElement>(live.map((s) => s.value).join("|"));
  if (!total) return <NoChart text={empty} />;
  const foc = live.find((s) => s.key === hov);
  const arcs = live.map((s, i) => ({ s, len: (s.value / total) * 100, start: (live.slice(0, i).reduce((x, y) => x + y.value, 0) / total) * 100 }));
  return (
    <div className="my-auto flex w-full flex-wrap items-center justify-center gap-x-8 gap-y-4" onPointerLeave={() => setHov(null)}>
      <div ref={fl} className="relative size-44 shrink-0 rounded-full sm:size-48">
        <svg viewBox="0 0 120 120" className="size-full overflow-visible" role="img" aria-label={`${title} ${fmt(total)}`}>
          <circle cx={60} cy={60} r={46} fill="none" stroke="#eef1f8" strokeWidth={12} />
          <g transform="rotate(-90 60 60)">
            {arcs.map(({ s, len, start }, i) => (
              <circle key={s.key} cx={60} cy={60} r={46} pathLength={100} fill="none" stroke={s.color} strokeWidth={hov === s.key ? 16 : 12} className={`si-arc ${onPick ? "cursor-pointer" : ""}`} style={{ "--len": Math.max(0.2, len - (live.length > 1 ? 0.6 : 0)), "--off": -start, "--d": `${i * 70}ms`, opacity: hov && hov !== s.key ? 0.4 : 1 } as React.CSSProperties} onPointerEnter={() => setHov(s.key)} onClick={() => onPick?.(s.key)} />
            ))}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="whitespace-nowrap text-2xl font-extrabold leading-none tabular-nums text-[#0a1a3a]">{fmt(foc ? foc.value : total)}</div>
            <div className="mx-auto mt-1 max-w-24 truncate text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{foc ? `${foc.label} · ${((foc.value / total) * 100).toFixed(0)}%` : title}</div>
          </div>
        </div>
      </div>
      <ul className="grid min-w-44 max-w-full gap-1 text-xs font-bold">
        {live.map((s) => (
          <li key={s.key} className={`transition-opacity duration-200 ${hov && hov !== s.key ? "opacity-40" : ""}`} onPointerEnter={() => setHov(s.key)}>
            <button type="button" disabled={!onPick} onClick={() => onPick?.(s.key)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left enabled:hover:bg-[#f3f6fd] focus-visible:outline-2 focus-visible:outline-accent">
              <Dot c={s.color} /><span className="min-w-0 flex-1 truncate text-ink">{s.label}</span><span className="tabular-nums text-ink-soft">{fmt(s.value)} · {((s.value / total) * 100).toFixed(0)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});

// ---------- TREEMAP (binary split, cells pop in, hover lift + dim)
type TItem = { key: string; label: string; value: number; color: string };
function split(items: TItem[], x: number, y: number, w: number, h: number, out: { it: TItem; x: number; y: number; w: number; h: number }[]) {
  if (items.length === 1) return void out.push({ it: items[0], x, y, w, h });
  const total = items.reduce((a, i) => a + i.value, 0);
  let cum = 0, k = 0;
  while (k < items.length - 1 && cum + items[k].value < total / 2) cum += items[k++].value;
  k = Math.max(1, k);
  const a = items.slice(0, k), b = items.slice(k);
  const r = a.reduce((s, i) => s + i.value, 0) / total;
  if (w >= h) { split(a, x, y, w * r, h, out); split(b, x + w * r, y, w * (1 - r), h, out); }
  else { split(a, x, y, w, h * r, out); split(b, x, y + h * r, w, h * (1 - r), out); }
}
export const Tree = memo(function Tree({ items, height = 260, fmt = FMT.n, empty = "ไม่มีข้อมูล" }: { items: TItem[]; height?: number; fmt?: (v: number) => string; empty?: string }) {
  const [hov, setHov] = useState<string | null>(null);
  const boxes = useMemo(() => { const out: { it: TItem; x: number; y: number; w: number; h: number }[] = []; const live = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value); if (live.length) split(live, 0, 0, 100, 100, out); return out; }, [items]);
  if (!boxes.length) return <NoChart text={empty} />;
  const total = items.reduce((a, i) => a + i.value, 0);
  return (
    <div className="relative" style={{ height }} onPointerLeave={() => setHov(null)}>
      {boxes.map(({ it, x, y, w, h }, n) => (
        <div key={it.key} onPointerEnter={() => setHov(it.key)} className="absolute p-[2px]" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}>
          <div className={`si-pop size-full overflow-hidden rounded-xl p-2 text-white transition-[opacity,transform] duration-300 ${hov === it.key ? "scale-[1.03]" : ""} ${hov && hov !== it.key ? "opacity-40" : ""}`} style={{ "--d": `${n * 45}ms`, background: `linear-gradient(145deg, color-mix(in srgb, ${it.color} 80%, white), ${it.color})` } as React.CSSProperties} title={`${it.label} · ${fmt(it.value)} (${((it.value / total) * 100).toFixed(1)}%)`}>
            <div className="truncate text-xs font-extrabold">{it.label}</div>
            {w > 12 && h > 22 && <div className="text-[11px] font-bold tabular-nums opacity-90">{fmt(it.value)} · {((it.value / total) * 100).toFixed(0)}%</div>}
          </div>
        </div>
      ))}
    </div>
  );
});

/** tiny FORECAST / ORDER style chart: ACTUAL = blue gradient bars, R.PLAN = navy line + dots; hover shows the hour */
export const MiniHourly = memo(function MiniHourly({ hourly, now, id, className = "max-w-[9rem]" }: { hourly: Machine["hourly"]; now: number; id: string; className?: string }) {
  const [tip, setTip] = useState<number | null>(null);
  const n = hourly.length;
  if (!n) return null;
  const W = 12, H = 44, T = 4;
  const max = Math.max(1, ...hourly.map((h) => Math.max(h.plan, h.actual)));
  const y = (v: number) => H - (v / max) * (H - T);
  const pts = hourly.map((h, i) => ({ x: i * W + W / 2, y: y(h.plan), end: Date.parse(h.end) }));
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
  const h = tip !== null ? hourly[tip] : null;
  const lbl = (end: string) => end.replace("T", " ").slice(11, 13);
  return (
    <div className={`relative h-12 min-w-0 flex-1 ${className}`} onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${n * W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" role="img" aria-label="HOURLY R.PLAN / ACTUAL">
        <defs>
          <linearGradient id={`mh-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4f8dff" /><stop offset="1" stopColor="#1b3fae" /></linearGradient>
        </defs>
        {hourly.map((hh, i) => {
          const reached = pts[i].end - 3600000 <= now, cur = reached && now < pts[i].end;
          const bh = reached ? H - y(hh.actual) : 0;
          return (
            <g key={hh.end}>
              {(cur || tip === i) && <rect x={i * W} y={0} width={W} height={H} rx={2} fill="#2563eb" opacity={tip === i ? 0.14 : 0.08} />}
              {bh > 0 && <rect x={i * W + 2.5} y={H - bh} width={W - 5} height={bh} rx={2} fill={`url(#mh-${id})`} />}
              <rect x={i * W} y={0} width={W} height={H} fill="transparent" onMouseEnter={() => setTip(i)} />
            </g>
          );
        })}
        <path d={line} fill="none" stroke="#0a1f5c" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" pointerEvents="none" />
      </svg>
      {pts.map((p, i) => (
        <span key={i} className="pointer-events-none absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#0a1f5c]" style={{ left: `${(p.x / (n * W)) * 100}%`, top: `${(p.y / H) * 100}%`, opacity: p.end - 3600000 <= now ? 1 : 0.35 }} aria-hidden />
      ))}
      {h && tip !== null && (
        <span className="pointer-events-none absolute bottom-full z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#0a1f5c] px-2 py-1 text-[10px] font-bold leading-tight text-[#f3f7ff] shadow-lg" style={{ left: `${((tip + 0.5) / n) * 100}%` }}>
          <b className="block text-[#9cc4ff]">{lbl(h.end) === "00" ? "23" : String(Number(lbl(h.end)) - 1).padStart(2, "0")}:00 – {lbl(h.end)}:00</b>
          R.PLAN {h.plan.toLocaleString("en-US")} · ACTUAL <b className={h.actual >= h.plan ? "text-[#3fe3ae]" : "text-[#ff8aa0]"}>{pts[tip].end - 3600000 <= now ? h.actual.toLocaleString("en-US") : "-"}</b>
        </span>
      )}
    </div>
  );
});
