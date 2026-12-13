"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect, useRef, type RefObject } from "react";
import { Spark, type KpiTone } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { Reveal, useSeen } from "@/components/motion/Reveal";
import { EASE } from "@/lib/motion";
import { hm, nf } from "@/lib/oee";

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
export function Count({ value, fmt = "n", delay = 0, className = "" }: { value: number; fmt?: Fmt; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const mv = useMotionValue(0);
  const first = useRef(true);
  const f = FMT[fmt];
  const text = useTransform(mv, f);
  useEffect(() => {
    if (!seen) return;
    if (reduce) {
      mv.set(value);
      return;
    }
    const intro = first.current;
    first.current = false;
    const c = animate(mv, value, { duration: intro ? 1.1 : 0.6, ease: EASE, delay: intro ? delay / 1000 : 0 });
    return () => c.stop();
  }, [value, seen, reduce, mv, delay]);
  const fl = useFlash<HTMLSpanElement>(value);
  return <span ref={fl} className="inline-block rounded"><motion.span ref={ref} className={`tabular-nums ${className}`}>{text}</motion.span></span>;
}

const TONE: Record<KpiTone, { value: string; soft: string; text: string; badge: [string, string]; line: string }> = {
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
const CARD = "rounded-[22px] border border-[#e2e4f0] bg-surface shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgb(20_25_60/0.05),0_22px_44px_-22px_rgb(37_99_235/0.35)]";

/** KPI card like IntelPanel KpiCard, but EVERY number counts up (percent / h:mm / pieces) with the house stagger (120 ms + 60 ms per card) */
export function KpiTile({ label, value = 0, fmt = "n", text, total, totalLabel = "PCS", tone, icon, spark, hint, onClick, i = 0 }: {
  label: string; value?: number; fmt?: Fmt; text?: string; total?: number; totalLabel?: string; tone: KpiTone; icon?: string; spark?: number[]; hint?: string; onClick?: () => void; i?: number;
}) {
  const c = TONE[tone];
  const share = total ? Math.min(100, (value / total) * 100) : null;
  const El = onClick ? "button" : "div";
  const d = 120 + i * 60;
  return (
    <Reveal i={i} className="h-full">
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
export const GOOD = "#2e7d32", WARN = "#d97706", BAD = "#c62828";
export const SERIES = { oee: "#1d4ed8", a: "#2563eb", p: "#8b5cf6", q: "#0e9aa7", plan: "#c7d2fe" } as const;
/** OEE / A / P tone: >= 85 good, 60-85 warn, < 60 bad */
export const toneColor = (frac: number | null | undefined) => { const v = (frac ?? 0) * 100; return v >= 85 ? GOOD : v >= 60 ? WARN : BAD; };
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
        <span className="si-bar block size-full rounded-full" style={{ "--d": `${delay}ms`, background: `linear-gradient(90deg, color-mix(in srgb, ${color} 55%, white), ${color})`, boxShadow: "inset 0 1px 0 rgb(255 255 255 / .45)" } as React.CSSProperties} />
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
