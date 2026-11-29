"use client";

import { AnimatePresence, animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { EASE } from "@/lib/motion";
import { fmtN } from "@/lib/stockIntel";
import "./stock-intel.css";

// 📊 STOCK INTELLIGENCE chart kit (SVG + CSS transitions, no chart library).
//   Motion lives in stock-intel.css: a chart card (<Reveal>) gets [data-in] when it scrolls into view and every mark glides from 0 to its
//   value on the compositor (transform / opacity / stroke dash) with the dropdown curve; live refreshes keep the marks and glide to new values.
//   Every mark: hover tooltip + aria-label; clickable marks are buttons (keyboard Enter / Space).

export const BLUE = { a: "#4f8dff", b: "#1b3fae" };
/** categorical palette (blue / navy / sky / violet / pink), fixed order, no repeats; colour follows the entity (index), never the rank */
export const PAL = ["#2563eb", "#8b5cf6", "#ec4899", "#0ea5e9", "#4f46e5", "#d946ef", "#06b6d4", "#1e3a8a", "#f472b6", "#a78bfa", "#38bdf8", "#7c3aed"];
export const pal = (i: number) => PAL[((i % PAL.length) + PAL.length) % PAL.length];
const short = (v: number) => (Math.abs(v) >= 1e6 ? `${Number((v / 1e6).toFixed(2))}M` : Math.abs(v) >= 1e3 ? `${Number((v / 1e3).toFixed(1))}K` : `${Math.round(v * 10) / 10}`);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const ms = (v: number) => ({ "--d": `${Math.round(v)}ms` }) as React.CSSProperties;
const lighten = (c: string, p = 55) => `color-mix(in srgb, ${c} ${p}%, white)`;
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

// ---------- reveal (drives every .si-* transition inside)

/** card that rises in when it scrolls into view; i = stagger slot */
export function Reveal({ i = 0, className = "", children }: { i?: number; className?: string; children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<0 | 1 | 2>(0);
  useEffect(() => {
    if (!el || phase) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        raf = requestAnimationFrame(() => setPhase(1)); // next frame: the hidden state is painted first, so the transition always runs
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [el, phase]);
  useEffect(() => {
    if (phase !== 1) return;
    const t = setTimeout(() => setPhase(2), 2200);
    return () => clearTimeout(t);
  }, [phase]);
  return (
    <div ref={setEl} className={`si-rise min-w-0 ${className}`} style={ms(Math.min(i * 70, 280))} data-in={phase ? "" : undefined} data-done={phase === 2 ? "" : undefined}>
      {children}
    </div>
  );
}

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
          className="pointer-events-none absolute left-0 top-0 z-20 w-max max-w-64 rounded-xl border border-[#e2e4f0] bg-surface/95 px-3 py-2 text-xs font-bold text-ink shadow-[0_14px_34px_-14px_rgb(40_45_110/0.45)] backdrop-blur"
          initial={{ opacity: 0, scale: 0.92, x: tip.x, y: tip.y }}
          animate={{ opacity: 1, scale: 1, x: Math.min(Math.max(tip.x - 70, 4), Math.max(4, tip.w - 190)), y: Math.max(tip.y - 70, 0) }}
          exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.12 } }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 38, mass: 0.6 }}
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

/** number that counts to its value once it is on screen (from the old value on refresh) */
export function CountUp({ value, d = 0 }: { value: number; d?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => fmtN(v, d));
  useEffect(() => {
    if (!seen) return;
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration: 1.2, ease: EASE });
    return () => c.stop();
  }, [value, reduce, mv, seen]);
  return <motion.span ref={ref} className="tabular-nums">{text}</motion.span>;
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

// ---------- ranked bars: rank chip + label / value on top, glowing gradient bar below

export type BarItem = { key: string; label: string; value: number; color: string; sub?: string };

function RankBars({ items, onPick, active, empty, unit, subLine }: { items: BarItem[]; onPick?: (k: string) => void; active?: string | null; empty: string; unit: string; subLine: boolean }) {
  const { tip, show, hide, setBox } = useTip();
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!items.length || items.every((i) => i.value === 0)) return <NoData text={empty} />;
  return (
    <div ref={setBox} className="relative" onPointerLeave={hide}>
      <ul className="grid gap-1">
        {items.map((i, n) => {
          const on = active === i.key;
          return (
            <li key={i.key}>
              <button
                type="button"
                disabled={!onPick}
                onClick={() => onPick?.(i.key)}
                onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{i.label}</div>{subLine && i.sub && <div className="mb-1 max-w-56 truncate text-ink-soft">{i.sub}</div>}<TipRow color={i.color} label={subLine ? unit : i.sub ?? unit} value={fmtN(i.value)} /><TipRow label="SHARE" value={`${pct(i.value, total)}%`} /></>)}
                aria-label={`${i.label} ${fmtN(i.value)}`}
                aria-pressed={onPick ? on : undefined}
                className={`group grid w-full gap-1.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-200 ${onPick ? "hover:bg-[#f3f6fd]" : "cursor-default"} ${on ? "bg-[#eef3fd] ring-1 ring-[#2563eb]/40" : ""}`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-lg text-[10.5px] font-extrabold text-white shadow-sm" style={{ background: `linear-gradient(145deg, ${lighten(i.color, 70)}, ${i.color})` }}>{n + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-extrabold text-ink">{i.label}</span>
                    {subLine && i.sub && <span className="block truncate text-[10.5px] font-semibold text-ink-soft">{i.sub}</span>}
                  </span>
                  <span className="shrink-0 text-right text-xs font-extrabold tabular-nums text-ink">
                    {short(i.value)} <span className="font-semibold text-ink-soft">{pct(i.value, total)}%</span>
                  </span>
                </span>
                <span className="relative block h-2 rounded-full bg-[#eef1f8]">
                  <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${Math.max(1.5, (i.value / max) * 100)}%` }}>
                    <span className="si-bar si-shine block size-full rounded-full" style={{ ...ms(80 + n * 55), background: `linear-gradient(90deg, ${lighten(i.color, 45)}, ${i.color})` }} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Tip tip={tip} />
    </div>
  );
}
export function BarList({ items, onPick, active, empty = "ไม่มีข้อมูล" }: { items: BarItem[]; onPick?: (k: string) => void; active?: string | null; empty?: string }) {
  return <RankBars items={items} onPick={onPick} active={active} empty={empty} unit="VALUE" subLine={false} />;
}
/** top-N parts: like BarList, with the part name on a second line */
export function Lollipop({ items, onPick, empty = "ไม่มีข้อมูล", unit = "QTY" }: { items: BarItem[]; onPick?: (k: string) => void; empty?: string; unit?: string }) {
  return <RankBars items={items} onPick={onPick} empty={empty} unit={unit} subLine />;
}

// ---------- 100% stacked rows (one per warehouse): label + total on top, slim segmented bar, counts below

export type StackRow = { key: string; label: string; segs: { key: string; label: string; value: number; color: string }[] };

export function StackBars({ rows, onPick, active }: { rows: StackRow[]; onPick?: (row: string, seg: string) => void; active?: { row: string | null; seg: string | null } }) {
  const { tip, show, hide, setBox } = useTip();
  if (!rows.length) return <NoData />;
  return (
    <div ref={setBox} className="relative" onPointerLeave={hide}>
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-x-6">
        {rows.map((r, ri) => {
          const total = r.segs.reduce((a, s) => a + s.value, 0);
          return (
            <li key={r.key} className="grid gap-1.5 rounded-xl px-1 py-1">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span className="truncate text-[#1f2350]" title={r.label}>{r.label}</span>
                <span className="ml-auto rounded-full bg-[#eef3fd] px-2 py-0.5 text-[10.5px] tabular-nums text-[#1e3a8a]">{fmtN(total)} PARTS</span>
              </div>
              <div className="flex h-3 gap-[3px] overflow-hidden rounded-full">
                {r.segs.map((s, si) => {
                  if (!s.value) return null;
                  const on = active && active.row === r.key && active.seg === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => onPick?.(r.key, s.key)}
                      onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{r.label}</div><TipRow color={s.color} label={s.label} value={`${fmtN(s.value)} (${pct(s.value, total)}%)`} /><TipRow label="TOTAL" value={fmtN(total)} /></>)}
                      aria-label={`${r.label} ${s.label} ${fmtN(s.value)}`}
                      className={`si-w relative h-full min-w-[4px] transition-[filter] duration-200 first:rounded-l-full last:rounded-r-full hover:brightness-110 ${on ? "brightness-110" : ""}`}
                      style={{ flexGrow: s.value, flexBasis: 0 }}
                    >
                      <span className="si-bar si-shine absolute inset-0 rounded-[inherit]" style={{ ...ms(ri * 70 + si * 90), background: `linear-gradient(180deg, ${lighten(s.color, 75)}, ${s.color})`, boxShadow: on ? `inset 0 0 0 2px white, 0 0 0 2px ${s.color}` : undefined }} />
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] font-bold text-ink-soft">
                {r.segs.filter((s) => s.value).map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full" style={{ background: s.color }} />
                    <span className="tabular-nums text-ink">{fmtN(s.value)}</span> {pct(s.value, total)}%
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- donut: thick ring, arcs sweep in one after another, hovered arc swells, centre shows the hovered slice

export type Slice = { key: string; label: string; value: number; color: string };

export function Donut({ slices, onPick, active, title = "TOTAL", unit = "" }: { slices: Slice[]; onPick?: (k: string) => void; active?: string | null; title?: string; unit?: string }) {
  const [hov, setHov] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (!total) return <NoData />;
  const live = slices.filter((s) => s.value > 0);
  const starts = live.map((_, i) => live.slice(0, i).reduce((a, x) => a + x.value, 0) / total * 100);
  const focus = slices.find((s) => s.key === (hov ?? active));
  return (
    <div className="my-auto flex w-full flex-wrap items-center justify-center gap-x-8 gap-y-5">
      <div className="relative size-44 shrink-0 sm:size-52 2xl:size-56">
        <svg viewBox="0 0 120 120" className="size-full overflow-visible" role="img" aria-label={`${title} ${fmtN(total)}`}>
          <circle cx={60} cy={60} r={46} fill="none" stroke="#eef1f8" strokeWidth={18} />
          <g transform="rotate(-90 60 60)">
            {live.map((s, i) => {
              const on = hov === s.key || active === s.key;
              const len = (s.value / total) * 100;
              const gap = live.length > 1 && len > 1.2 ? 0.25 : 0; // hairline so the ring reads as one piece
              return (
                <circle
                  key={s.key}
                  cx={60}
                  cy={60}
                  r={46}
                  pathLength={100}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={on ? 22 : 18}
                  className={`si-arc ${onPick ? "cursor-pointer outline-none" : ""}`}
                  style={{ ...ms(120 + i * 140), "--len": Math.max(0.01, len - gap), "--off": -(starts[i] + gap / 2), opacity: hov && !on ? 0.4 : 1 } as React.CSSProperties}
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
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={focus?.key ?? "_all"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2, ease: EASE }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{focus ? focus.label : title}</div>
              <div className="text-2xl font-extrabold tracking-tight text-[#0a1a3a]">{focus ? fmtN(focus.value) : <CountUp value={total} />}{unit}</div>
              {focus && <div className="text-[11px] font-extrabold text-ink-soft">{pct(focus.value, total)}%</div>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <ul className="grid min-w-48 gap-1 text-xs font-bold">
        {slices.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => onPick?.(s.key)}
              disabled={!onPick}
              onPointerEnter={() => setHov(s.key)}
              onPointerLeave={() => setHov(null)}
              className={`grid w-full gap-1 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-200 ${onPick ? "hover:bg-[#f3f6fd]" : "cursor-default"} ${active === s.key ? "bg-[#eef3fd] ring-1 ring-[#2563eb]/40" : ""}`}
            >
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
                <span className="font-extrabold text-ink">{s.label}</span>
                <span className="ml-auto pl-2 tabular-nums text-ink">{fmtN(s.value)}</span>
                <span className="w-9 text-right tabular-nums text-ink-soft">{pct(s.value, total)}%</span>
              </span>
              <span className="relative block h-1 rounded-full bg-[#eef1f8]">
                <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${(s.value / total) * 100}%` }}>
                  <span className="si-bar block size-full rounded-full" style={{ ...ms(200 + i * 80), background: s.color }} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- half-circle gauge (score 0..1)

export function Gauge({ value, label, caption }: { value: number; label: string; caption?: React.ReactNode }) {
  const gid = useId().replace(/:/g, "");
  const v = Math.max(0, Math.min(1, value));
  const tone = v >= 0.8 ? "#16a34a" : v >= 0.6 ? "#eab308" : "#ef4444";
  return (
    <div className="grid justify-items-center gap-1">
      <div className="relative w-full max-w-64">
        <svg viewBox="0 0 140 82" className="w-full overflow-visible" role="img" aria-label={`${label} ${Math.round(v * 100)}%`}>
          <defs>
            <linearGradient id={`g${gid}`} x1="0" x2="1">
              <stop offset="0" stopColor="#ef4444" />
              <stop offset="0.5" stopColor="#eab308" />
              <stop offset="1" stopColor="#16a34a" />
            </linearGradient>
          </defs>
          <path d="M16,66A54,54 0 0 1 124,66" fill="none" stroke="#eef1f8" strokeWidth={13} strokeLinecap="round" />
          <path d="M16,66A54,54 0 0 1 124,66" pathLength={100} fill="none" stroke={`url(#g${gid})`} strokeWidth={13} strokeLinecap="round" className="si-arc" style={{ ...ms(150), "--len": v * 100 } as React.CSSProperties} />
          <g className="si-turn" style={{ ...ms(150), transformOrigin: "70px 66px", "--a": `${v * 180}deg` } as React.CSSProperties}>
            <circle cx={16} cy={66} r={7.5} fill="var(--surface)" stroke={tone} strokeWidth={3.5} />
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 grid justify-items-center leading-none">
          <span className="text-[30px] font-extrabold tracking-tight text-[#0a1a3a]"><CountUp value={Math.round(v * 100)} />%</span>
          <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{label}</span>
        </div>
      </div>
      {caption && <div className="text-center text-xs font-semibold text-ink-soft">{caption}</div>}
    </div>
  );
}

// ---------- radial progress (concentric arcs) + legend with bars; centre = hovered (or first) rate

export function Rings({ rings }: { rings: { key: string; label: string; value: number; total: number; color: string; hint?: string }[] }) {
  const gid = useId().replace(/:/g, "");
  const [hov, setHov] = useState<string | null>(null);
  const focus = rings.find((r) => r.key === hov) ?? rings[0];
  // outer ring fixed, step/stroke shrink with count so the centre hole stays >= ~64 units wide
  const step = rings.length > 1 ? Math.min(11, 18.5 / (rings.length - 1)) : 0;
  const sw = Math.min(7.5, Math.max(4, step - 2));
  return (
    <div className="my-auto flex w-full flex-wrap items-center justify-center gap-x-8 gap-y-5">
      <div className="relative size-48 shrink-0 sm:size-52">
        <svg viewBox="0 0 120 120" className="size-full" role="img" aria-label={rings.map((r) => `${r.label} ${pct(r.value, r.total)}%`).join(", ")}>
          <defs>
            {rings.map((r, i) => (
              <linearGradient key={r.key} id={`r${gid}${i}`} x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor={lighten(r.color, 55)} />
                <stop offset="1" stopColor={r.color} />
              </linearGradient>
            ))}
          </defs>
          <g transform="rotate(-90 60 60)">
            {rings.map((r, i) => {
              const R = 54 - i * step;
              const f = r.total > 0 ? Math.min(1, r.value / r.total) : 0;
              const dim = hov && hov !== r.key;
              return (
                <g key={r.key} onPointerEnter={() => setHov(r.key)} onPointerLeave={() => setHov(null)}>
                  <circle cx={60} cy={60} r={R} fill="none" stroke={`color-mix(in srgb, ${r.color} 12%, #f3f4fa)`} strokeWidth={sw} />
                  <circle cx={60} cy={60} r={R} pathLength={100} fill="none" stroke={`url(#r${gid}${i})`} strokeWidth={sw} strokeLinecap="round" className="si-arc" style={{ ...ms(150 + i * 160), "--len": Math.max(0.01, f * 100), opacity: dim ? 0.35 : 1 } as React.CSSProperties} />
                </g>
              );
            })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={focus?.key} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.2, ease: EASE }}>
              <div className="text-[22px] font-extrabold leading-none text-[#0a1a3a]">{pct(focus?.value ?? 0, focus?.total ?? 0)}%</div>
              <div className="mx-auto mt-0.5 max-w-[72px] text-[8.5px] font-extrabold uppercase leading-tight tracking-wide text-ink-soft">{focus?.label}</div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <ul className="grid min-w-48 gap-2 text-xs font-bold">
        {rings.map((r, i) => (
          <li key={r.key} onPointerEnter={() => setHov(r.key)} onPointerLeave={() => setHov(null)} className={`grid gap-1 rounded-xl px-2.5 py-1.5 transition-[opacity,background-color] duration-200 hover:bg-[#f3f6fd] ${hov && hov !== r.key ? "opacity-50" : ""}`}>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-[3px]" style={{ background: r.color }} />
              <span className="font-extrabold text-ink">{r.label}</span>
              <span className="ml-auto pl-3 text-base font-extrabold text-[#0a1a3a]"><CountUp value={pct(r.value, r.total)} />%</span>
            </div>
            <span className="relative block h-1.5 rounded-full bg-[#eef1f8]">
              <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${r.total > 0 ? Math.min(100, (r.value / r.total) * 100) : 0}%` }}>
                <span className="si-bar block size-full rounded-full" style={{ ...ms(250 + i * 120), background: `linear-gradient(90deg, ${lighten(r.color, 50)}, ${r.color})` }} />
              </span>
            </span>
            <div className="text-[11px] font-semibold text-ink-soft">{r.hint ?? `${fmtN(r.value)} / ${fmtN(r.total)}`}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- smooth area / line chart with crosshair

export type Series = { name: string; color: string; values: number[] };

export function AreaChart({ labels, series, height = 240, empty = "ไม่มีข้อมูล", fmtLabel = (s: string) => s }: { labels: string[]; series: Series[]; height?: number; empty?: string; fmtLabel?: (s: string) => string }) {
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
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H, visibility: width ? "visible" : "hidden" }} role="img" aria-label={series.map((s) => s.name).join(" / ")}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.name} id={`a${gid}${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity={0.28} />
              <stop offset="1" stopColor={s.color} stopOpacity={0.01} />
            </linearGradient>
          ))}
        </defs>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={sy((top * k) / 4)} y2={sy((top * k) / 4)} stroke="#e6ecf7" strokeDasharray={k ? "3 4" : undefined} />
            <text x={m.l - 6} y={sy((top * k) / 4) + 3} textAnchor="end" className="fill-ink-soft text-[10px] font-bold">{short((top * k) / 4)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 || i === n - 1) && (
          <text key={l} x={sx(i)} y={H - 8} textAnchor="middle" className="fill-ink-soft text-[10px] font-bold">{fmtLabel(l)}</text>
        ))}
        {paths.map(({ s, area }, i) => <path key={`a-${s.name}`} d={area} fill={`url(#a${gid}${i})`} className="si-fade" style={ms(600 + i * 150)} />)}
        {paths.map(({ s, line }, i) => (
          <g key={`l-${s.name}`}>
            <path d={line} pathLength={1} fill="none" stroke="var(--surface)" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} className="si-line" style={ms(i * 180)} />
            <path d={line} pathLength={1} fill="none" stroke={s.color} strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className="si-line" style={ms(i * 180)} />
          </g>
        ))}
        <g pointerEvents="none" style={{ opacity: hi >= 0 ? 1 : 0, transition: "opacity .2s" }}>
          <line x1={sx(Math.max(0, hi))} x2={sx(Math.max(0, hi))} y1={m.t} y2={sy(0)} stroke="#94a3b8" strokeOpacity={0.5} strokeDasharray="3 3" />
          {hi >= 0 && series.map((s) => <circle key={s.name} cx={sx(hi)} cy={sy(s.values[hi])} r={4.5} fill="var(--surface)" stroke={s.color} strokeWidth={2.5} />)}
        </g>
        <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="transparent" className="touch-pan-y" onPointerMove={pickAt} onPointerDown={pickAt} />
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- grouped columns (category axis)

export function Columns({ labels, series, height = 220, onPick, active, empty = "ไม่มีข้อมูล" }: { labels: string[]; series: Series[]; height?: number; onPick?: (i: number) => void; active?: number | null; empty?: string }) {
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
  const bw = Math.min(34, (band * 0.62) / series.length);
  const sy = (v: number) => m.t + (H - m.t - m.b) * (1 - v / top);
  return (
    <div ref={(el) => { ref(el); setBox(el); }} className="relative grid gap-2" onPointerLeave={() => { setHi(-1); hide(); }}>
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H, visibility: width ? "visible" : "hidden" }} role="img" aria-label={series.map((s) => s.name).join(" / ")}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.name} id={`c${gid}${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={lighten(s.color, 50)} />
              <stop offset="1" stopColor={s.color} />
            </linearGradient>
          ))}
        </defs>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={m.l} x2={W - m.r} y1={sy((top * k) / 4)} y2={sy((top * k) / 4)} stroke="#e6ecf7" strokeDasharray={k ? "3 4" : undefined} />
            <text x={m.l - 6} y={sy((top * k) / 4) + 3} textAnchor="end" className="fill-ink-soft text-[10px] font-bold">{short((top * k) / 4)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const x0 = m.l + i * band + (band - bw * series.length - 4 * (series.length - 1)) / 2;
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
              <rect x={m.l + i * band + 2} y={m.t} width={band - 4} height={H - m.t - m.b} rx={10} fill={on ? "rgba(37,99,235,.07)" : "transparent"} className="transition-[fill] duration-200" />
              {series.map((s, si) => {
                const v = s.values[i];
                const y = sy(v), h = Math.max(0, sy(0) - y);
                if (h < 0.5) return null;
                return (
                  <g key={s.name} className="si-col" style={ms(80 + i * 60 + si * 50)}>
                    <rect x={x0 + si * (bw + 4)} y={y} width={bw} height={h} rx={Math.min(7, bw / 2.2)} fill={`url(#c${gid}${si})`} opacity={hi >= 0 && !on ? 0.45 : 1} style={{ transition: "opacity .25s" }} />
                  </g>
                );
              })}
              <text x={m.l + i * band + band / 2} y={H - 8} textAnchor="middle" className={`text-[10px] font-bold ${on ? "fill-ink" : "fill-ink-soft"}`}>{l}</text>
            </g>
          );
        })}
        <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} stroke="#cfd8ea" />
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- weekday x hour heatmap (one hue, light -> dark)

const DOW = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export function Heatmap({ cells, color = BLUE.b, empty = "ไม่มีข้อมูลการสแกน" }: { cells: { dow: number; hour: number; n: number }[]; color?: string; empty?: string }) {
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
                <span
                  key={h}
                  role="img"
                  aria-label={`${DOW[d]} ${h}:00 ${n} scans`}
                  onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{DOW[d]} · {String(h).padStart(2, "0")}:00–{String(h).padStart(2, "0")}:59</div><TipRow color={color} label="SCANS" value={fmtN(n)} /></>)}
                  className="si-pop aspect-square rounded-[5px] hover:brightness-110"
                  style={{ ...ms(Math.min(h * 14 + d * 30, 520)), background: n ? `color-mix(in srgb, ${color} ${Math.round(14 + (n / max) * 86)}%, #eef1f8)` : "#f3f4fa" }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-ink-soft">
        <span>ช่วงที่สแกนมากที่สุด: {DOW[busiest.d]} {String(busiest.h).padStart(2, "0")}:00 ({fmtN(busiest.n)} ครั้ง)</span>
        <span className="inline-flex items-center gap-1">LESS {[14, 40, 70, 100].map((p) => <span key={p} className="size-3 rounded-[3px]" style={{ background: `color-mix(in srgb, ${color} ${p}%, #eef1f8)` }} />)} MORE</span>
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
export function Treemap({ items, onPick, active, height = 260, riskLabel = "AT RISK" }: { items: TreeItem[]; onPick?: (k: string) => void; active?: string | null; height?: number; riskLabel?: string }) {
  const { tip, show, hide, setBox } = useTip();
  const boxes = useMemo(() => {
    const out: Box[] = [];
    layout([...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value), 0, 0, 100, 100, out);
    return out;
  }, [items]);
  if (!boxes.length) return <NoData />;
  const total = items.reduce((a, i) => a + i.value, 0);
  return (
    <div ref={setBox} className="relative -m-[3px]" style={{ height }} onPointerLeave={hide}>
      {boxes.map(({ it, x, y, w, h }, n) => {
        const ph = (h / 100) * height;
        const big = w > 14 && ph >= 58;
        const inline = w > 24; // room for the risk badge beside the number
        return (
          <button
            key={it.key}
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(it.key)}
            onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{it.label}</div><TipRow color={it.color} label="PARTS" value={`${fmtN(it.value)} (${pct(it.value, total)}%)`} /><TipRow color="#ef4444" label={riskLabel} value={`${fmtN(it.risk)} (${pct(it.risk, it.value)}%)`} /></>)}
            aria-label={`${it.label} ${fmtN(it.value)} parts, ${fmtN(it.risk)} at risk`}
            className="si-w absolute p-[3px]"
            style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
          >
            <span
              className={`si-pop flex size-full flex-col justify-between overflow-hidden rounded-xl p-2.5 text-left text-white hover:brightness-110 ${active === it.key ? "ring-2 ring-white ring-offset-2 ring-offset-[#2563eb]" : ""}`}
              style={{ ...ms(80 + n * 60), background: `linear-gradient(140deg, ${lighten(it.color, 72)}, ${it.color})`, boxShadow: `0 10px 22px -16px ${it.color}` }}
            >
              {big && (
                <>
                  <span className="truncate text-xs font-extrabold drop-shadow-sm">{it.label}</span>
                  <span className="flex items-center gap-1.5">
                    <span className="text-[18px] font-extrabold leading-none tabular-nums">{fmtN(it.value)}</span>
                    {inline && it.risk > 0 && <span className="whitespace-nowrap rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-extrabold leading-none backdrop-blur-sm">⚠ {fmtN(it.risk)}</span>}
                  </span>
                </>
              )}
            </span>
          </button>
        );
      })}
      <Tip tip={tip} />
    </div>
  );
}

// ---------- paired bars per part (two measures side by side, replaces the bubble scatter)

export type PairRow = { key: string; label: string; sub?: string; a: number; b: number; flag?: string; color?: string };
export function PairBars({ rows, aLabel, bLabel, aColor = "#2563eb", bColor = "#ec4899", bDigits = 1, onPick, empty = "ไม่มีข้อมูล" }: { rows: PairRow[]; aLabel: string; bLabel: string; aColor?: string; bColor?: string; bDigits?: number; onPick?: (k: string) => void; empty?: string }) {
  const { tip, show, hide, setBox } = useTip();
  if (!rows.length) return <NoData text={empty} />;
  const ma = Math.max(1, ...rows.map((r) => r.a)), mb = Math.max(1, ...rows.map((r) => r.b));
  const bar = (v: number, m: number, c: string, d: number) => (
    <span className="relative block h-2 rounded-full bg-[#eef1f8]">
      <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${Math.max(2, (v / m) * 100)}%` }}>
        <span className="si-bar block size-full rounded-full" style={{ ...ms(d), background: `linear-gradient(90deg, ${lighten(c, 45)}, ${c})`, boxShadow: `0 3px 10px -4px ${c}` }} />
      </span>
    </span>
  );
  return (
    <div ref={setBox} className="relative grid gap-2" onPointerLeave={hide}>
      <Legend items={[{ label: aLabel, color: aColor }, { label: bLabel, color: bColor }]} />
      <ul className="grid gap-1 lg:grid-cols-2 lg:gap-x-6">
        {rows.map((r, n) => (
          <li key={r.key}>
            <button
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(r.key)}
              onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{r.label}</div>{r.sub && <div className="mb-1 max-w-56 truncate text-ink-soft">{r.sub}</div>}<TipRow color={aColor} label={aLabel} value={fmtN(r.a)} /><TipRow color={bColor} label={bLabel} value={fmtN(r.b, bDigits)} />{r.flag && <TipRow label="STATUS" value={r.flag} />}</>)}
              aria-label={`${r.label} ${aLabel} ${r.a} ${bLabel} ${r.b}`}
              className="grid w-full grid-cols-[minmax(0,40%)_1fr] items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-200 hover:bg-[#f3f6fd]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2 shrink-0 rounded-full" style={{ background: r.color ?? aColor }} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-extrabold text-ink">{r.label}</span>
                  <span className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold text-ink-soft">
                    {r.flag && <span className="shrink-0 rounded-full bg-[#fde2e7] px-1.5 text-[9.5px] font-extrabold text-[#be123c]">{r.flag}</span>}
                    <span className="truncate">{r.sub}</span>
                  </span>
                </span>
              </span>
              <span className="grid gap-1 text-[10.5px] font-extrabold tabular-nums text-ink">
                <span className="grid grid-cols-[1fr_2.6rem] items-center gap-2">{bar(r.a, ma, aColor, 80 + n * 45)}<span className="text-right">{fmtN(r.a)}</span></span>
                <span className="grid grid-cols-[1fr_2.6rem] items-center gap-2">{bar(r.b, mb, bColor, 140 + n * 45)}<span className="text-right">{fmtN(r.b, bDigits)}</span></span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Tip tip={tip} />
    </div>
  );
}

// ---------- bullet rows: MIN..MAX band, qty bar, MIN marker

export type BulletRow = { key: string; label: string; sub?: string; qty: number; min: number; max: number; color: string };
export function Bullets({ rows, onPick, empty = "ไม่มีข้อมูล" }: { rows: BulletRow[]; onPick?: (k: string) => void; empty?: string }) {
  const { tip, show, hide, setBox } = useTip();
  if (!rows.length) return <NoData text={empty} />;
  return (
    <div ref={setBox} className="relative grid gap-1.5" onPointerLeave={hide}>
      <Legend items={[{ label: "QTY", color: "#ef4444" }, { label: "MIN – MAX", color: "#bbf7d0" }, { label: "MIN", color: "#1f2350" }]} />
      {rows.map((r, i) => {
        const top = Math.max(1, r.max, r.min, r.qty) * 1.1;
        return (
          <button
            key={r.key}
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(r.key)}
            onPointerMove={(e) => show(e, <><div className="mb-1 text-ink">{r.label}</div>{r.sub && <div className="mb-1 max-w-56 truncate text-ink-soft">{r.sub}</div>}<TipRow color={r.color} label="QTY" value={fmtN(r.qty)} /><TipRow label="MIN" value={fmtN(r.min)} /><TipRow label="MAX" value={fmtN(r.max)} /></>)}
            aria-label={`${r.label} qty ${fmtN(r.qty)} min ${fmtN(r.min)} max ${fmtN(r.max)}`}
            className="grid grid-cols-[minmax(80px,32%)_1fr_auto] items-center gap-3 rounded-xl px-2.5 py-1.5 text-left text-xs font-bold transition-colors duration-200 hover:bg-[#f3f6fd]"
          >
            <span className="min-w-0">
              <span className="block truncate font-extrabold text-ink">{r.label}</span>
              {r.sub && <span className="block truncate text-[10.5px] font-semibold text-ink-soft">{r.sub}</span>}
            </span>
            <span className="relative h-5 rounded-lg bg-[#f3f4fa]">
              <span className="si-fade absolute inset-y-0 rounded-lg" style={{ ...ms(100 + i * 50), left: `${(r.min / top) * 100}%`, width: `${(Math.max(0, r.max - r.min) / top) * 100}%`, background: "color-mix(in srgb, #22c55e 22%, transparent)" }} />
              <span className="si-w absolute left-0 top-1/2 block h-2 -translate-y-1/2" style={{ width: `${Math.max(1, (r.qty / top) * 100)}%` }}>
                <span className="si-bar block size-full rounded-full" style={{ ...ms(150 + i * 55), background: r.color, boxShadow: `0 3px 10px -3px ${r.color}` }} />
              </span>
              <span className="absolute inset-y-0.5 w-[3px] rounded bg-[#1f2350]" style={{ left: `${(r.min / top) * 100}%` }} />
            </span>
            <span className="min-w-14 text-right tabular-nums text-ink">{short(r.qty)} <span className="text-ink-soft">/ {short(r.min)}</span></span>
          </button>
        );
      })}
      <Tip tip={tip} />
    </div>
  );
}
