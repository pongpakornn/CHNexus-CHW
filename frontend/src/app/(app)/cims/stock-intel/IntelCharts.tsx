"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { EASE } from "@/lib/motion";
import { fmtN } from "@/lib/stockIntel";

// 📊 STOCK INTELLIGENCE chart kit (SVG + framer-motion, no chart library).
//   Entrance = draw / grow once on mount (tab switch remounts = plays again); a live reload keeps the mounted marks and only moves them to the new value.
//   Every mark: hover tooltip + aria-label; clickable marks are buttons (keyboard Enter / Space). Transform / opacity / pathLength only.

export const BLUE = { a: "#4f8dff", b: "#1b3fae" };
const short = (v: number) => (Math.abs(v) >= 1e6 ? `${Number((v / 1e6).toFixed(2))}M` : Math.abs(v) >= 1e3 ? `${Number((v / 1e3).toFixed(1))}K` : `${Math.round(v * 10) / 10}`);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const niceTop = (v: number, ticks = 4) => {
  if (v <= 0) return ticks;
  const raw = (v * 1.08) / ticks;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  return ([1, 2, 2.5, 5, 10].find((f) => f * p >= raw) ?? 10) * p * ticks;
};
function curve(p: [number, number][]) {
  if (!p.length) return "";
  let d = `M${p[0][0]},${p[0][1]}`;
  const t = 0.18;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    d += `C${b[0] + (c[0] - a[0]) * t},${b[1] + (c[1] - a[1]) * t} ${c[0] - (e[0] - b[0]) * t},${c[1] - (e[1] - b[1]) * t} ${c[0]},${c[1]}`;
  }
  return d;
}
const onKeyPick = (fn?: () => void) => (e: React.KeyboardEvent) => {
  if (fn && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    fn();
  }
};

// ---------- shared pieces

/** width of a box, tracked with ResizeObserver (callback ref: measures when the box is really on screen) */
function useWidth(): [(el: HTMLElement | null) => void, number] {
  const [w, setW] = useState(0);
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}

type TipState = { x: number; y: number; w: number; body: React.ReactNode } | null;
/** floating tooltip that glides between marks (spring on transform) */
function useTip() {
  const [tip, setTip] = useState<TipState>(null);
  const [box, setBox] = useState<HTMLElement | null>(null);
  const show = useCallback(
    (e: { clientX: number; clientY: number }, body: React.ReactNode) => {
      if (!box) return;
      const r = box.getBoundingClientRect();
      setTip({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, body });
    },
    [box],
  );
  const hide = useCallback(() => setTip(null), []);
  return { tip, show, hide, setBox };
}
function Tip({ tip }: { tip: TipState }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {tip && (
        <motion.div
          key="tip"
          className="pointer-events-none absolute left-0 top-0 z-20 w-max max-w-64 rounded-xl border border-line/60 bg-surface/95 px-3 py-2 text-xs font-bold text-ink shadow-lg backdrop-blur"
          initial={{ opacity: 0, scale: 0.92, x: tip.x, y: tip.y }}
          animate={{ opacity: 1, scale: 1, x: Math.min(Math.max(tip.x - 70, 4), Math.max(4, tip.w - 180)), y: Math.max(tip.y - 64, 0) }}
          exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.12 } }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38, mass: 0.6 }}
        >
          {tip.body}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
const TipRow = ({ color, label, value }: { color?: string; label: string; value: React.ReactNode }) => (
  <div className="flex items-center gap-2">
    {color && <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />}
    <span className="text-ink-soft">{label}</span>
    <span className="ml-auto pl-3 tabular-nums">{value}</span>
  </div>
);

export function NoData({ text = "ไม่มีข้อมูล" }: { text?: string }) {
  return <div className="grid min-h-32 place-items-center py-8 text-center text-sm font-semibold text-ink-soft">{text}</div>;
}

/** number that counts to its value (from 0 on mount, from the old value on refresh) */
export function CountUp({ value, d = 0 }: { value: number; d?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => fmtN(v, d));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration: 1.1, ease: EASE });
    return () => c.stop();
  }, [value, reduce, mv]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-ink-soft">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

// ---------- ranked horizontal bars (gradient, staggered grow)

export type BarItem = { key: string; label: string; value: number; color: string; sub?: string };

export function BarList({ items, onPick, active, empty = "ไม่มีข้อมูล" }: { items: BarItem[]; onPick?: (k: string) => void; active?: string | null; empty?: string }) {
  const reduce = useReducedMotion();
  const { tip, show, hide, setBox } = useTip();
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!items.length || items.every((i) => i.value === 0)) return <NoData text={empty} />;
  return (
    <div ref={setBox} className="relative" onPointerLeave={hide}>
      <ul className="grid gap-1.5">
        {items.map((i, n) => (
          <li key={i.key}>
            <button
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(i.key)}
              onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{i.label}</div><TipRow color={i.color} label={i.sub ?? "VALUE"} value={fmtN(i.value)} /><TipRow label="SHARE" value={`${pct(i.value, total)}%`} /></>)}
              aria-label={`${i.label} ${fmtN(i.value)}`}
              aria-pressed={active === i.key}
              className={`group grid w-full grid-cols-[1.4rem_minmax(70px,30%)_1fr_auto] items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-bold transition-colors duration-200 ${onPick ? "hover:bg-surface-2" : "cursor-default"} ${active === i.key ? "bg-surface-2 ring-1 ring-accent" : ""}`}
            >
              <span className="grid size-5 place-items-center rounded-md bg-surface-2 text-[10px] text-ink-soft group-hover:bg-surface">{n + 1}</span>
              <span className="truncate text-ink">{i.label}</span>
              <span className="relative h-3.5 overflow-hidden rounded-full bg-surface-2">
                <motion.span
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: i.value / max }}
                  transition={{ duration: reduce ? 0 : 0.9, ease: EASE, delay: reduce ? 0 : Math.min(n * 0.05, 0.5) }}
                  className="absolute inset-0 origin-left rounded-full"
                  style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${i.color} 55%, white), ${i.color})` }}
                />
              </span>
              <span className="min-w-10 text-right tabular-nums text-ink-soft">{short(i.value)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- lollipop (top N): stem grows, head slides out

export function Lollipop({ items, onPick, empty = "ไม่มีข้อมูล" }: { items: BarItem[]; onPick?: (k: string) => void; empty?: string }) {
  const reduce = useReducedMotion();
  const { tip, show, hide, setBox } = useTip();
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <NoData text={empty} />;
  return (
    <div ref={setBox} className="relative grid gap-2" onPointerLeave={hide}>
      {items.map((i, n) => {
        const f = i.value / max;
        const delay = reduce ? 0 : Math.min(n * 0.06, 0.6);
        return (
          <button
            key={i.key}
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(i.key)}
            onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{i.label}</div>{i.sub && <div className="mb-1 max-w-56 truncate text-ink-soft">{i.sub}</div>}<TipRow color={i.color} label="OUT QTY" value={fmtN(i.value)} /></>)}
            aria-label={`${i.label} ${fmtN(i.value)}`}
            className="grid grid-cols-[minmax(80px,34%)_1fr_auto] items-center gap-2 rounded-lg px-1 py-0.5 text-left text-xs font-bold transition-colors hover:bg-surface-2"
          >
            <span className="truncate text-ink">{i.label}</span>
            <span className="relative h-4">
              <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: f }} transition={{ duration: reduce ? 0 : 0.8, ease: EASE, delay }} className="absolute left-0 right-0 top-1/2 h-0.5 origin-left -translate-y-1/2 rounded-full" style={{ background: i.color }} />
              <motion.span
                initial={{ left: "0%", scale: 0 }}
                animate={{ left: `${f * 100}%`, scale: 1 }}
                transition={{ duration: reduce ? 0 : 0.8, ease: EASE, delay }}
                className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                style={{ background: i.color, boxShadow: `0 0 0 4px color-mix(in srgb, ${i.color} 20%, transparent)` }}
              />
            </span>
            <span className="min-w-10 text-right tabular-nums text-ink-soft">{short(i.value)}</span>
          </button>
        );
      })}
      <Tip tip={tip} />
    </div>
  );
}

// ---------- 100% stacked rows (one per warehouse)

export type StackRow = { key: string; label: string; segs: { key: string; label: string; value: number; color: string }[] };

export function StackBars({ rows, onPick, active }: { rows: StackRow[]; onPick?: (row: string, seg: string) => void; active?: { row: string | null; seg: string | null } }) {
  const reduce = useReducedMotion();
  const { tip, show, hide, setBox } = useTip();
  if (!rows.length) return <NoData />;
  return (
    <div ref={setBox} className="relative" onPointerLeave={hide}>
      <ul className="grid gap-2.5">
        {rows.map((r, ri) => {
          const total = r.segs.reduce((a, s) => a + s.value, 0);
          let acc = 0;
          return (
            <li key={r.key} className="grid grid-cols-[minmax(70px,24%)_1fr_auto] items-center gap-2 text-xs font-bold">
              <span className="truncate text-ink" title={r.label}>{r.label}</span>
              <span className="relative h-6 overflow-hidden rounded-lg bg-surface-2">
                {r.segs.map((s, si) => {
                  const left = total ? (acc / total) * 100 : 0;
                  const w = total ? (s.value / total) * 100 : 0;
                  acc += s.value;
                  if (!s.value) return null;
                  const on = active && active.row === r.key && active.seg === s.key;
                  return (
                    <motion.button
                      key={s.key}
                      type="button"
                      onClick={() => onPick?.(r.key, s.key)}
                      onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{r.label}</div><TipRow color={s.color} label={s.label} value={`${fmtN(s.value)} (${pct(s.value, total)}%)`} /><TipRow label="TOTAL" value={fmtN(total)} /></>)}
                      aria-label={`${r.label} ${s.label} ${fmtN(s.value)}`}
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1, left: `${left}%`, width: `${w}%` }}
                      transition={{ duration: reduce ? 0 : 0.7, ease: EASE, delay: reduce ? 0 : Math.min(ri * 0.07 + si * 0.06, 0.8) }}
                      className={`absolute inset-y-0 origin-left border-r-2 border-surface transition-[filter] duration-200 hover:brightness-110 ${on ? "z-10 ring-2 ring-inset ring-white" : ""}`}
                      style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${s.color} 78%, white), ${s.color})` }}
                    >
                      {w >= 9 && <span className="pointer-events-none text-[10px] font-extrabold text-white drop-shadow">{pct(s.value, total)}%</span>}
                    </motion.button>
                  );
                })}
              </span>
              <span className="min-w-10 text-right tabular-nums text-ink-soft">{fmtN(total)}</span>
            </li>
          );
        })}
      </ul>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- donut: arcs draw in one after another, hovered arc swells, centre shows the hovered slice

export type Slice = { key: string; label: string; value: number; color: string };

export function Donut({ slices, onPick, active, title = "TOTAL", unit = "" }: { slices: Slice[]; onPick?: (k: string) => void; active?: string | null; title?: string; unit?: string }) {
  const reduce = useReducedMotion();
  const [hov, setHov] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (!total) return <NoData />;
  const R = 46, cx = 60, cy = 60;
  const live = slices.filter((s) => s.value > 0);
  const arcs = live
    .map((s, i) => {
      const a0 = -Math.PI / 2 + (live.slice(0, i).reduce((a, x) => a + x.value, 0) / total) * Math.PI * 2;
      const span = (s.value / total) * Math.PI * 2;
      const gap = span > 0.08 ? 0.035 : 0;
      const s0 = a0 + gap / 2, s1 = a0 + span - gap / 2;
      const big = s1 - s0 > Math.PI ? 1 : 0;
      const d = span >= Math.PI * 2 - 0.001
        ? `M${cx},${cy - R}A${R},${R} 0 1 1 ${cx - 0.01},${cy - R}`
        : `M${cx + R * Math.cos(s0)},${cy + R * Math.sin(s0)}A${R},${R} 0 ${big} 1 ${cx + R * Math.cos(s1)},${cy + R * Math.sin(s1)}`;
      return { s, d };
    });
  const focus = slices.find((s) => s.key === (hov ?? active));
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 120 120" className="size-full overflow-visible" role="img" aria-label={`${title} ${fmtN(total)}`}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--surface-2)" strokeWidth={14} />
          {arcs.map(({ s, d }, i) => {
            const on = hov === s.key || active === s.key;
            return (
              <motion.path
                key={s.key}
                d={d}
                fill="none"
                stroke={s.color}
                strokeLinecap="butt"
                initial={{ pathLength: 0, strokeWidth: 14 }}
                animate={{ pathLength: 1, strokeWidth: on ? 20 : 14, opacity: hov && !on ? 0.45 : 1 }}
                transition={{ pathLength: { duration: reduce ? 0 : 0.7, ease: EASE, delay: reduce ? 0 : i * 0.12 }, default: { duration: 0.25, ease: EASE } }}
                className={onPick ? "cursor-pointer outline-none" : ""}
                role={onPick ? "button" : undefined}
                tabIndex={onPick ? 0 : undefined}
                aria-label={`${s.label} ${fmtN(s.value)}`}
                onPointerEnter={() => setHov(s.key)}
                onPointerLeave={() => setHov(null)}
                onFocus={() => setHov(s.key)}
                onBlur={() => setHov(null)}
                onClick={() => onPick?.(s.key)}
                onKeyDown={onKeyPick(onPick && (() => onPick(s.key)))}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={focus?.key ?? "_all"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{focus ? focus.label : title}</div>
              <div className="text-xl font-extrabold text-ink">{focus ? fmtN(focus.value) : <CountUp value={total} />}{unit}</div>
              {focus && <div className="text-[11px] font-bold" style={{ color: focus.color }}>{pct(focus.value, total)}%</div>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <ul className="grid min-w-36 gap-1 text-xs font-bold">
        {slices.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => onPick?.(s.key)}
              disabled={!onPick}
              onPointerEnter={() => setHov(s.key)}
              onPointerLeave={() => setHov(null)}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors ${onPick ? "hover:bg-surface-2" : "cursor-default"} ${active === s.key ? "bg-surface-2 ring-1 ring-accent" : ""}`}
            >
              <span className="size-2.5 rounded-full" style={{ background: s.color }} />
              <span className="text-ink">{s.label}</span>
              <span className="ml-auto pl-2 tabular-nums text-ink-soft">{fmtN(s.value)}</span>
              <span className="w-9 text-right tabular-nums text-ink-soft/70">{pct(s.value, total)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- half-circle gauge (score 0..1)

export function Gauge({ value, label, caption }: { value: number; label: string; caption?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const gid = useId().replace(/:/g, "");
  const v = Math.max(0, Math.min(1, value));
  const p = useMotionValue(0);
  useEffect(() => {
    if (reduce) {
      p.set(v);
      return;
    }
    const c = animate(p, v, { duration: 1.3, ease: EASE });
    return () => c.stop();
  }, [v, reduce, p]);
  const dx = useTransform(p, (t) => 70 - 54 * Math.cos(Math.PI * t));
  const dy = useTransform(p, (t) => 66 - 54 * Math.sin(Math.PI * t));
  const pctText = useTransform(p, (t) => `${Math.round(t * 100)}%`);
  const tone = v >= 0.8 ? "var(--success)" : v >= 0.6 ? "var(--warning)" : "var(--danger)";
  return (
    <div className="grid justify-items-center gap-1">
      <svg viewBox="0 0 140 80" className="w-full max-w-64 overflow-visible" role="img" aria-label={`${label} ${Math.round(v * 100)}%`}>
        <defs>
          <linearGradient id={`g${gid}`} x1="0" x2="1">
            <stop offset="0" stopColor="var(--danger)" />
            <stop offset="0.55" stopColor="var(--warning)" />
            <stop offset="1" stopColor="var(--success)" />
          </linearGradient>
        </defs>
        <path d="M16,66A54,54 0 0 1 124,66" fill="none" stroke="var(--surface-2)" strokeWidth={12} strokeLinecap="round" />
        <motion.path d="M16,66A54,54 0 0 1 124,66" fill="none" stroke={`url(#g${gid})`} strokeWidth={12} strokeLinecap="round" style={{ pathLength: p }} />
        <motion.circle r={7} cx={dx} cy={dy} fill="var(--surface)" stroke={tone} strokeWidth={3.5} />
        <motion.text x={70} y={60} textAnchor="middle" className="fill-ink text-[20px] font-extrabold">{pctText}</motion.text>
        <text x={70} y={76} textAnchor="middle" className="fill-ink-soft text-[8px] font-extrabold uppercase tracking-wide">{label}</text>
      </svg>
      {caption && <div className="text-center text-xs font-semibold text-ink-soft">{caption}</div>}
    </div>
  );
}

// ---------- concentric progress rings

export function Rings({ rings }: { rings: { key: string; label: string; value: number; total: number; color: string; hint?: string }[] }) {
  const reduce = useReducedMotion();
  const [hov, setHov] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <svg viewBox="0 0 120 120" className="size-44 shrink-0" role="img" aria-label={rings.map((r) => `${r.label} ${pct(r.value, r.total)}%`).join(", ")}>
        <g transform="rotate(-90 60 60)">
          {rings.map((r, i) => {
            const R = 50 - i * 13;
            const f = r.total > 0 ? Math.min(1, r.value / r.total) : 0;
            return (
              <g key={r.key} onPointerEnter={() => setHov(r.key)} onPointerLeave={() => setHov(null)}>
                <circle cx={60} cy={60} r={R} fill="none" stroke={`color-mix(in srgb, ${r.color} 14%, transparent)`} strokeWidth={10} />
                <motion.circle
                  cx={60}
                  cy={60}
                  r={R}
                  fill="none"
                  stroke={r.color}
                  strokeWidth={10}
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: Math.max(f, 0.001), opacity: hov && hov !== r.key ? 0.35 : 1 }}
                  transition={{ duration: reduce ? 0 : 1.1, ease: EASE, delay: reduce ? 0 : i * 0.15 }}
                />
              </g>
            );
          })}
        </g>
      </svg>
      <ul className="grid gap-2 text-xs font-bold">
        {rings.map((r) => (
          <li key={r.key} onPointerEnter={() => setHov(r.key)} onPointerLeave={() => setHov(null)} className={`rounded-lg px-2 py-1 transition-opacity ${hov && hov !== r.key ? "opacity-50" : ""}`}>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: r.color }} />
              <span className="text-ink-soft">{r.label}</span>
              <span className="ml-auto pl-3 text-base font-extrabold text-ink"><CountUp value={pct(r.value, r.total)} />%</span>
            </div>
            <div className="pl-4.5 text-[11px] font-semibold text-ink-soft">{r.hint ?? `${fmtN(r.value)} / ${fmtN(r.total)}`}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- smooth area / line chart with crosshair

export type Series = { name: string; color: string; values: number[] };

export function AreaChart({ labels, series, height = 240, empty = "ไม่มีข้อมูล", fmtLabel = (s: string) => s }: { labels: string[]; series: Series[]; height?: number; empty?: string; fmtLabel?: (s: string) => string }) {
  const reduce = useReducedMotion();
  const gid = useId().replace(/:/g, "");
  const [ref, width] = useWidth();
  const [hi, setHi] = useState(-1);
  const { tip, show, hide, setBox } = useTip();
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  const W = Math.max(280, width || 640), H = height;
  const m = { t: 14, r: 12, b: 26, l: 44 };
  const top = niceTop(max);
  const n = labels.length;
  const sx = (i: number) => m.l + (n <= 1 ? (W - m.l - m.r) / 2 : (i * (W - m.l - m.r)) / (n - 1));
  const sy = (v: number) => m.t + (H - m.t - m.b) * (1 - v / top);
  const paths = useMemo(
    () => series.map((s) => {
      const pts = s.values.map((v, i) => [sx(i), sy(v)] as [number, number]);
      const line = curve(pts);
      return { s, line, area: pts.length ? `${line}L${pts[pts.length - 1][0]},${sy(0)}L${pts[0][0]},${sy(0)}Z` : "" };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, W, H, top, n],
  );
  if (!n || max === 0) return <NoData text={empty} />;
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - m.l) / 70))));
  const pickAt = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((x - m.l) / (W - m.l - m.r)) * (n - 1))));
    setHi(i);
    show(e, <><div className="mb-1 text-ink">{fmtLabel(labels[i])}</div>{series.map((s) => <TipRow key={s.name} color={s.color} label={s.name} value={fmtN(s.values[i])} />)}</>);
  };
  return (
    <div ref={(el) => { ref(el); setBox(el); }} className="relative grid gap-2" onPointerLeave={() => { setHi(-1); hide(); }}>
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }} role="img" aria-label={series.map((s) => s.name).join(" / ")}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.name} id={`a${gid}${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity={0.32} />
              <stop offset="1" stopColor={s.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={sy((top * k) / 4)} y2={sy((top * k) / 4)} stroke="var(--line)" strokeDasharray={k ? "3 4" : undefined} />
            <text x={m.l - 6} y={sy((top * k) / 4) + 3} textAnchor="end" className="fill-ink-soft text-[10px] font-bold">{short((top * k) / 4)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 || i === n - 1) && (
          <text key={l} x={sx(i)} y={H - 8} textAnchor="middle" className="fill-ink-soft text-[10px] font-bold">{fmtLabel(l)}</text>
        ))}
        {paths.map(({ s, area }, i) => (
          <motion.path key={`a-${s.name}`} d={area} fill={`url(#a${gid}${i})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.8, delay: reduce ? 0 : 0.5 + i * 0.15 }} />
        ))}
        {paths.map(({ s, line }, i) => (
          <motion.path key={`l-${s.name}`} d={line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1.2, ease: EASE, delay: reduce ? 0 : i * 0.15 }} />
        ))}
        {hi >= 0 && (
          <g pointerEvents="none">
            <line x1={sx(hi)} x2={sx(hi)} y1={m.t} y2={sy(0)} stroke="var(--ink-soft)" strokeOpacity={0.35} strokeDasharray="3 3" />
            {series.map((s) => <circle key={s.name} cx={sx(hi)} cy={sy(s.values[hi])} r={4.5} fill="var(--surface)" stroke={s.color} strokeWidth={2.5} />)}
          </g>
        )}
        <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="transparent" onPointerMove={pickAt} />
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- grouped columns (category axis)

export function Columns({ labels, series, height = 220, onPick, active, empty = "ไม่มีข้อมูล" }: { labels: string[]; series: Series[]; height?: number; onPick?: (i: number) => void; active?: number | null; empty?: string }) {
  const reduce = useReducedMotion();
  const gid = useId().replace(/:/g, "");
  const [ref, width] = useWidth();
  const [hi, setHi] = useState(-1);
  const { tip, show, hide, setBox } = useTip();
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  if (!labels.length || max === 0) return <NoData text={empty} />;
  const W = Math.max(260, width || 520), H = height;
  const m = { t: 18, r: 8, b: 26, l: 40 };
  const top = niceTop(max);
  const band = (W - m.l - m.r) / labels.length;
  const bw = Math.min(30, (band * 0.7) / series.length);
  const sy = (v: number) => m.t + (H - m.t - m.b) * (1 - v / top);
  return (
    <div ref={(el) => { ref(el); setBox(el); }} className="relative grid gap-2" onPointerLeave={() => { setHi(-1); hide(); }}>
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }} role="img" aria-label={series.map((s) => s.name).join(" / ")}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.name} id={`c${gid}${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={`color-mix(in srgb, ${s.color} 60%, white)`} />
              <stop offset="1" stopColor={s.color} />
            </linearGradient>
          ))}
        </defs>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={sy((top * k) / 4)} y2={sy((top * k) / 4)} stroke="var(--line)" strokeDasharray={k ? "3 4" : undefined} />
            <text x={m.l - 6} y={sy((top * k) / 4) + 3} textAnchor="end" className="fill-ink-soft text-[10px] font-bold">{short((top * k) / 4)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const x0 = m.l + i * band + (band - bw * series.length - 3 * (series.length - 1)) / 2;
          const on = hi === i || active === i;
          return (
            <g
              key={l}
              className={onPick ? "cursor-pointer outline-none" : ""}
              role={onPick ? "button" : undefined}
              tabIndex={onPick ? 0 : undefined}
              aria-label={`${l} ${series.map((s) => `${s.name} ${fmtN(s.values[i])}`).join(" ")}`}
              onClick={() => onPick?.(i)}
              onKeyDown={onKeyPick(onPick && (() => onPick(i)))}
              onPointerMove={(e) => { setHi(i); show(e, <><div className="mb-1 text-ink">{l}</div>{series.map((s) => <TipRow key={s.name} color={s.color} label={s.name} value={fmtN(s.values[i])} />)}</>); }}
            >
              <rect x={m.l + i * band + 2} y={m.t} width={band - 4} height={H - m.t - m.b} rx={8} fill={on ? "var(--surface-2)" : "transparent"} className="transition-[fill] duration-200" />
              {series.map((s, si) => {
                const v = s.values[i];
                const y = sy(v), h = sy(0) - y;
                return (
                  <motion.rect
                    key={s.name}
                    x={x0 + si * (bw + 3)}
                    width={bw}
                    rx={Math.min(5, bw / 2)}
                    fill={`url(#c${gid}${si})`}
                    initial={{ y: sy(0), height: 0 }}
                    animate={{ y, height: Math.max(h, 0) }}
                    transition={{ duration: reduce ? 0 : 0.75, ease: EASE, delay: reduce ? 0 : Math.min(i * 0.06 + si * 0.05, 0.7) }}
                  />
                );
              })}
              <text x={m.l + i * band + band / 2} y={H - 8} textAnchor="middle" className={`text-[10px] font-bold ${on ? "fill-ink" : "fill-ink-soft"}`}>{l}</text>
            </g>
          );
        })}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- weekday x hour heatmap

const DOW = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export function Heatmap({ cells, color = BLUE.b, empty = "ไม่มีข้อมูลการสแกน" }: { cells: { dow: number; hour: number; n: number }[]; color?: string; empty?: string }) {
  const reduce = useReducedMotion();
  const { tip, show, hide, setBox } = useTip();
  const grid = useMemo(() => {
    const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    cells.forEach((c) => { if (c.dow >= 0 && c.dow < 7 && c.hour >= 0 && c.hour < 24) g[c.dow][c.hour] += c.n; });
    return g;
  }, [cells]);
  const max = Math.max(0, ...grid.flat());
  if (!max) return <NoData text={empty} />;
  const busiest = grid.flatMap((r, d) => r.map((n, h) => ({ d, h, n }))).sort((a, b) => b.n - a.n)[0];
  return (
    <div ref={setBox} className="relative grid gap-2" onPointerLeave={hide}>
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[560px] grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-[3px] text-[10px] font-bold text-ink-soft">
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center">{h % 3 === 0 ? h : ""}</span>)}
          {grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="self-center">{DOW[d]}</span>
              {row.map((n, h) => (
                <motion.span
                  key={h}
                  role="img"
                  aria-label={`${DOW[d]} ${h}:00 ${n} scans`}
                  onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{DOW[d]} · {String(h).padStart(2, "0")}:00–{String(h).padStart(2, "0")}:59</div><TipRow color={color} label="SCANS" value={fmtN(n)} /></>)}
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: reduce ? 0 : 0.35, ease: EASE, delay: reduce ? 0 : Math.min(h * 0.018 + d * 0.03, 0.7) }}
                  whileHover={{ scale: 1.25 }}
                  className="aspect-square rounded-[4px]"
                  style={{ background: n ? `color-mix(in srgb, ${color} ${Math.round(15 + (n / max) * 85)}%, var(--surface-2))` : "var(--surface-2)" }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-ink-soft">
        <span>ช่วงที่สแกนมากที่สุด: {DOW[busiest.d]} {String(busiest.h).padStart(2, "0")}:00 ({fmtN(busiest.n)} ครั้ง)</span>
        <span className="inline-flex items-center gap-1">LESS {[15, 40, 65, 100].map((p) => <span key={p} className="size-3 rounded-[3px]" style={{ background: `color-mix(in srgb, ${color} ${p}%, var(--surface-2))` }} />)} MORE</span>
      </div>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- treemap (binary split by value, longer side first)

export type TreeItem = { key: string; label: string; value: number; risk: number; color: string };
type Box = { it: TreeItem; x: number; y: number; w: number; h: number };
function layout(items: TreeItem[], x: number, y: number, w: number, h: number, out: Box[]) {
  if (!items.length) return;
  if (items.length === 1) {
    out.push({ it: items[0], x, y, w, h });
    return;
  }
  const total = items.reduce((a, i) => a + i.value, 0);
  let acc = 0, cut = 1;
  for (let i = 0; i < items.length - 1; i++) {
    acc += items[i].value;
    cut = i + 1;
    if (acc >= total / 2) break;
  }
  const f = items.slice(0, cut).reduce((a, i) => a + i.value, 0) / total;
  if (w >= h) {
    layout(items.slice(0, cut), x, y, w * f, h, out);
    layout(items.slice(cut), x + w * f, y, w * (1 - f), h, out);
  } else {
    layout(items.slice(0, cut), x, y, w, h * f, out);
    layout(items.slice(cut), x, y + h * f, w, h * (1 - f), out);
  }
}
export function Treemap({ items, onPick, active, height = 260 }: { items: TreeItem[]; onPick?: (k: string) => void; active?: string | null; height?: number }) {
  const reduce = useReducedMotion();
  const { tip, show, hide, setBox } = useTip();
  const boxes = useMemo(() => {
    const out: Box[] = [];
    layout([...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value), 0, 0, 100, 100, out);
    return out;
  }, [items]);
  if (!boxes.length) return <NoData />;
  const total = items.reduce((a, i) => a + i.value, 0);
  return (
    <div ref={setBox} className="relative overflow-hidden rounded-xl" style={{ height }} onPointerLeave={hide}>
      {boxes.map(({ it, x, y, w, h }, n) => (
        <motion.button
          key={it.key}
          type="button"
          disabled={!onPick}
          onClick={() => onPick?.(it.key)}
          onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{it.label}</div><TipRow color={it.color} label="PARTS" value={`${fmtN(it.value)} (${pct(it.value, total)}%)`} /><TipRow color="var(--danger)" label="LOW + CRITICAL" value={`${fmtN(it.risk)} (${pct(it.risk, it.value)}%)`} /></>)}
          aria-label={`${it.label} ${fmtN(it.value)} parts, ${fmtN(it.risk)} at risk`}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1, left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
          transition={{ duration: reduce ? 0 : 0.6, ease: EASE, delay: reduce ? 0 : Math.min(n * 0.04, 0.6) }}
          whileHover={{ filter: "brightness(1.08)" }}
          className={`absolute overflow-hidden border-2 border-surface p-2 text-left text-white ${active === it.key ? "z-10 ring-2 ring-inset ring-white" : ""}`}
          style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${it.color} 70%, white), ${it.color})`, borderRadius: 10 }}
        >
          {w > 9 && h > 12 && (
            <span className="grid gap-0.5 drop-shadow">
              <span className="truncate text-xs font-extrabold">{it.label}</span>
              <span className="text-[11px] font-bold opacity-90">{fmtN(it.value)}</span>
              {it.risk > 0 && <span className="w-max rounded-full bg-white/25 px-1.5 text-[10px] font-extrabold">⚠ {fmtN(it.risk)}</span>}
            </span>
          )}
        </motion.button>
      ))}
      <Tip tip={tip} />
    </div>
  );
}

// ---------- bubble scatter (x / y numeric, click = open part)

export type Dot = { key: string; label: string; x: number; y: number; r?: number; color: string; sub?: string };
export function Scatter({ dots, xLabel, yLabel, onPick, height = 260, empty = "ไม่มีข้อมูล" }: { dots: Dot[]; xLabel: string; yLabel: string; onPick?: (k: string) => void; height?: number; empty?: string }) {
  const reduce = useReducedMotion();
  const [ref, width] = useWidth();
  const [hov, setHov] = useState<string | null>(null);
  const { tip, show, hide, setBox } = useTip();
  if (!dots.length) return <NoData text={empty} />;
  const W = Math.max(260, width || 520), H = height;
  const m = { t: 14, r: 14, b: 34, l: 42 };
  const xt = niceTop(Math.max(1, ...dots.map((d) => d.x)));
  const yt = niceTop(Math.max(1, ...dots.map((d) => d.y)));
  const sx = (v: number) => m.l + ((W - m.l - m.r) * v) / xt;
  const sy = (v: number) => m.t + (H - m.t - m.b) * (1 - v / yt);
  const jit = (k: string) => ((k.split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100) / 100 - 0.5) * 10;
  return (
    <div ref={(el) => { ref(el); setBox(el); }} className="relative" onPointerLeave={() => { setHov(null); hide(); }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }} role="img" aria-label={`${xLabel} × ${yLabel}`}>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={sy((yt * k) / 4)} y2={sy((yt * k) / 4)} stroke="var(--line)" strokeDasharray={k ? "3 4" : undefined} />
            <text x={m.l - 6} y={sy((yt * k) / 4) + 3} textAnchor="end" className="fill-ink-soft text-[10px] font-bold">{short((yt * k) / 4)}</text>
            <text x={sx((xt * k) / 4)} y={H - 18} textAnchor="middle" className="fill-ink-soft text-[10px] font-bold">{short((xt * k) / 4)}</text>
          </g>
        ))}
        <text x={(W + m.l) / 2} y={H - 3} textAnchor="middle" className="fill-ink-soft text-[10px] font-extrabold uppercase">{xLabel} →</text>
        <text x={12} y={m.t + 4} className="fill-ink-soft text-[10px] font-extrabold uppercase">↑ {yLabel}</text>
        {dots.map((d, i) => (
          <motion.circle
            key={d.key}
            cx={sx(d.x) + jit(d.key)}
            cy={sy(d.y)}
            fill={d.color}
            fillOpacity={hov && hov !== d.key ? 0.25 : 0.75}
            stroke="var(--surface)"
            strokeWidth={1.5}
            initial={{ r: 0 }}
            animate={{ r: (d.r ?? 6) * (hov === d.key ? 1.5 : 1) }}
            transition={{ duration: reduce ? 0 : 0.5, ease: EASE, delay: reduce ? 0 : Math.min(i * 0.008, 0.8) }}
            className={onPick ? "cursor-pointer outline-none" : ""}
            role={onPick ? "button" : undefined}
            tabIndex={onPick ? 0 : undefined}
            aria-label={`${d.label} ${xLabel} ${d.x} ${yLabel} ${d.y}`}
            onClick={() => onPick?.(d.key)}
            onKeyDown={onKeyPick(onPick && (() => onPick(d.key)))}
            onPointerMove={(e) => { setHov(d.key); show(e, <><div className="mb-1 text-ink">{d.label}</div>{d.sub && <div className="mb-1 max-w-56 truncate text-ink-soft">{d.sub}</div>}<TipRow color={d.color} label={xLabel} value={fmtN(d.x)} /><TipRow label={yLabel} value={fmtN(d.y, 1)} /></>); }}
          />
        ))}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- bullet rows: MIN..MAX band, qty bar, MIN marker

export type BulletRow = { key: string; label: string; sub?: string; qty: number; min: number; max: number; color: string };
export function Bullets({ rows, onPick, empty = "ไม่มีข้อมูล" }: { rows: BulletRow[]; onPick?: (k: string) => void; empty?: string }) {
  const reduce = useReducedMotion();
  const { tip, show, hide, setBox } = useTip();
  if (!rows.length) return <NoData text={empty} />;
  return (
    <div ref={setBox} className="relative grid gap-2.5" onPointerLeave={hide}>
      <Legend items={[{ label: "QTY", color: "var(--danger)" }, { label: "MIN – MAX", color: "color-mix(in srgb, var(--success) 30%, transparent)" }, { label: "MIN", color: "var(--ink)" }]} />
      {rows.map((r, i) => {
        const top = Math.max(1, r.max, r.min, r.qty) * 1.1;
        const delay = reduce ? 0 : Math.min(i * 0.06, 0.6);
        return (
          <button
            key={r.key}
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(r.key)}
            onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{r.label}</div>{r.sub && <div className="mb-1 max-w-56 truncate text-ink-soft">{r.sub}</div>}<TipRow color={r.color} label="QTY" value={fmtN(r.qty)} /><TipRow label="MIN" value={fmtN(r.min)} /><TipRow label="MAX" value={fmtN(r.max)} /></>)}
            aria-label={`${r.label} qty ${fmtN(r.qty)} min ${fmtN(r.min)} max ${fmtN(r.max)}`}
            className="grid grid-cols-[minmax(80px,30%)_1fr_auto] items-center gap-2 rounded-lg px-1 py-0.5 text-left text-xs font-bold transition-colors hover:bg-surface-2"
          >
            <span className="truncate text-ink">{r.label}</span>
            <span className="relative h-5 rounded-md bg-surface-2">
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay, duration: 0.4 }} className="absolute inset-y-0 rounded-md" style={{ left: `${(r.min / top) * 100}%`, width: `${(Math.max(0, r.max - r.min) / top) * 100}%`, background: "color-mix(in srgb, var(--success) 22%, transparent)" }} />
              <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: r.qty / top }} transition={{ duration: reduce ? 0 : 0.8, ease: EASE, delay }} className="absolute inset-x-0 top-1/2 h-2 origin-left -translate-y-1/2 rounded-full" style={{ background: r.color }} />
              <span className="absolute inset-y-0.5 w-0.5 rounded bg-ink" style={{ left: `${(r.min / top) * 100}%` }} />
            </span>
            <span className="min-w-14 text-right tabular-nums text-ink-soft">{short(r.qty)} / {short(r.min)}</span>
          </button>
        );
      })}
      <Tip tip={tip} />
    </div>
  );
}
