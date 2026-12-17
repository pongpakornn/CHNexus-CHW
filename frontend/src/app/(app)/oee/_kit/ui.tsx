"use client";

import { createContext, memo, useContext, useMemo, useState, type CSSProperties } from "react";
import { Card, Empty, PageBody } from "@/components/layout/Page";
import { hhmmss, hms, pc, pct1, stateColor, STATE_TH, stopBg, stopOf, TARGET, TONE_COLOR, TONE_MARK, toneOf, countReasons, isOffline, reasonBadges, type LiveRes, type Machine, type MState, type RM } from "@/lib/oee";
import { ClockCtx, useAgo } from "./clock";
import { Count, Meter, toneColor, useFlash } from "./charts";
import { useOee, useOnline } from "./useOee";
import "./oee.css";

export const Skel = ({ className = "" }: { className?: string }) => <div className={`nx-skel ${className}`} aria-hidden />;

/** first-load skeleton: n KPI blocks + panels (house shimmer, static under reduced motion) */
export function PageSkeleton({ kpis = 6, panels = 4, cards = 0 }: { kpis?: number; panels?: number; cards?: number }) {
  return (
    <div role="status" aria-live="polite" className="nx-fade grid gap-4">
      <span className="text-xs font-semibold text-ink-soft">กำลังโหลดข้อมูล OEE…</span>
      {kpis > 0 && <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: kpis }, (_, i) => <Skel key={i} className="h-[150px] !rounded-[22px]" />)}</div>}
      {cards > 0 && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{Array.from({ length: cards }, (_, i) => <Skel key={i} className="h-40 !rounded-2xl" />)}</div>}
      {panels > 0 && <div className="grid gap-4 lg:grid-cols-12">{Array.from({ length: panels }, (_, i) => <Skel key={i} className={`h-64 !rounded-[22px] ${i % 2 ? "lg:col-span-7" : "lg:col-span-5"}`} />)}</div>}
    </div>
  );
}

export const Denied = () => (
  <PageBody>
    <Card><Empty>ไม่มีสิทธิ์ใช้งานระบบ OEE</Empty></Card>
  </PageBody>
);

export function ErrorCard({ message, onRetry, busy }: { message: string; onRetry: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3">
      <span className="text-sm font-extrabold text-danger">โหลดข้อมูล OEE ไม่สำเร็จ</span>
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink-soft">{message}</span>
      <button type="button" disabled={busy} onClick={onRetry} className="rounded-xl border border-danger/40 bg-surface px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-danger transition hover:-translate-y-0.5 active:scale-95 disabled:opacity-50">RETRY</button>
    </div>
  );
}

export function StaleBanner({ syncAt, feedSec }: { syncAt?: string; feedSec?: number | null }) {
  // feed-only delay: our DB sync is fine but FiSMaC's live snapshot is old
  const feed = feedSec != null && feedSec > FEED_STALE_SEC;
  return (
    <div role="status" aria-live="polite" className="nx-fade rounded-2xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm font-bold text-[#9a3412]">
      <span aria-hidden>! </span>
      {feed ? `ข้อมูลสดจาก FiSMaC ไม่อัพเดทมา ${Math.round(feedSec)} วินาที — ตัวเลขยังไม่ใช่ค่าปัจจุบัน ระบบกำลังพยายามเชื่อมต่อใหม่` : `ข้อมูลไม่เป็นปัจจุบัน — ล่าสุดเมื่อ ${syncAt ? hhmmss(syncAt) : "-"} ระบบกำลังพยายามเชื่อมต่อใหม่`}
    </div>
  );
}

/** red notice: machines WITH a W/O that FiSMaC lost contact with (their figures are the last ones before the drop) */
export const OfflineNotice = memo(function OfflineNotice({ ms }: { ms: (Pick<Machine, "name" | "job" | "offline"> & { fis?: { offline?: boolean } | null })[] }) {
  const off = ms.filter((m) => m.job && isOffline(m));
  if (!off.length) return null;
  const names = off.slice(0, 4).map((m) => m.name).join(", ") + (off.length > 4 ? ` +${off.length - 4}` : "");
  return (
    <div role="status" aria-live="polite" className="nx-fade flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-2xl border border-danger/40 bg-danger/5 px-4 py-2.5 text-sm font-bold text-[#9a1b1b]">
      <span aria-hidden>! </span>ขาดการเชื่อมต่อกับ FiSMaC {off.length} เครื่อง · ตัวเลขเป็นค่าล่าสุดก่อนหลุด
      <span className="min-w-0 max-w-full truncate text-xs font-semibold text-ink-soft">({names})</span>
    </div>
  );
});

/** "อัพเดทล่าสุด 08:05:10" = last time FiSMaC heard the machine's box (static text, no timer) */
export const UpdatedAt = ({ upAt, className = "" }: { upAt?: string | null; className?: string }) =>
  upAt ? <span className={`text-[10px] font-semibold tabular-nums text-ink-soft ${className}`}>อัพเดทล่าสุด {hhmmss(upAt)}</span> : null;

/** "อัพเดท N วินาทีที่แล้ว" with a status dot (own 1 s tick: the page itself does not re-render) */
export function LagBadge({ lagSec, at }: { lagSec: number | undefined; at: number }) {
  const s = Math.round(useAgo(lagSec, at));
  const c = s < 5 ? "#0ea5e9" : s <= 30 ? "var(--warning)" : "var(--danger)";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-soft">
      <span className="size-2 rounded-full" style={{ background: c }} aria-hidden />
      อัพเดท {s} วินาทีที่แล้ว
    </span>
  );
}

export function StateChip({ state, stale }: { state: MState; stale?: boolean }) {
  const c = stateColor({ state });
  const ink = "#fff";
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold" style={{ background: c, color: ink }}>
      {STATE_TH[state]}
      {stale && <span className="rounded bg-black/25 px-1 text-[10px]">ค้าง</span>}
    </span>
  );
}

/** metric value with tone mark (not color alone) */
export const OeeValue = ({ v, className = "" }: { v: number | null | undefined; className?: string }) => {
  const t = toneOf(v);
  const fl = useFlash<HTMLSpanElement>(v == null ? null : Math.round(v * 1000));
  return <span ref={fl} className={`inline-block rounded tabular-nums ${className}`} style={{ color: TONE_COLOR[t] }}><span aria-hidden className="mr-0.5 text-[0.7em]">{TONE_MARK[t]}</span>{pct1(v)}</span>;
};

/** OEE value that counts up / tweens (cards, hero); tables use the static OeeValue */
export const OeeCount = ({ v, className = "" }: { v: number | null | undefined; className?: string }) => {
  const t = toneOf(v);
  return <span className={`tabular-nums ${className}`} style={{ color: TONE_COLOR[t] }}><span aria-hidden className="mr-0.5 text-[0.7em]">{TONE_MARK[t]}</span><Count value={pc(v)} fmt="pct" /></span>;
};

/** small centred figure: label over value (machine card, model panel) */
export const Num = ({ k, children, col }: { k: string; children: React.ReactNode; col?: string }) => (
  <div className="min-w-0 text-center"><div className="text-[9px] font-extrabold uppercase tracking-wide text-ink-soft">{k}</div><div className="truncate text-[15px] font-extrabold leading-tight tabular-nums text-ink" style={col ? { color: col } : undefined}>{children}</div></div>
);

/** thin bar: grows from the left on entrance, follows new data after */
export const Bar = ({ v, color, h = 6 }: { v: number; color: string; h?: number }) => <Meter v={v} color={color} h={h} />;


/** ring (0..1): centre value never wraps, font scales with the ring; arc sweeps in with the card and tweens on live data */
export function Ring({ v, color, size = 64, label, sub, hint }: { v: number | null; color: string; size?: number; label: string; sub?: string; hint?: string }) {
  const f = Math.max(0, Math.min(1, v ?? 0));
  const fl = useFlash<HTMLDivElement>(Math.round(f * 1000));
  return (
    <div ref={fl} className="grid justify-items-center gap-1 rounded-xl" role="img" aria-label={`${label} ${pct1(v)}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 40 40" className="size-full -rotate-90">
          <circle cx={20} cy={20} r={16} fill="none" stroke={`color-mix(in srgb, ${color} 12%, #eef1f8)`} strokeWidth={4.5} />
          <circle cx={20} cy={20} r={16} fill="none" stroke={color} strokeWidth={4.5} strokeLinecap="round" pathLength={100} className="si-arc" style={{ "--len": Math.max(0.01, f * 100) } as CSSProperties} />
        </svg>
        <span className="absolute inset-0 grid place-items-center whitespace-nowrap font-extrabold tabular-nums text-ink" style={{ fontSize: Math.max(11, Math.round(size * 0.21)) }}>
          <span className="flex items-baseline">{v == null || Number.isNaN(v) ? "-" : <><Count value={f * 100} /><span className="ml-px text-[0.7em]">%</span></>}</span>
        </span>
      </div>
      <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink">{label}</span>
      {sub && <span className="-mt-1 text-[10px] font-bold text-warning">{sub}</span>}
      {hint && <span className="-mt-1 max-w-[9rem] text-center text-[10.5px] font-semibold leading-tight text-ink-soft">{hint}</span>}
    </div>
  );
}

/** A / P / Q / OEE as a bold 2 x 2 (meaning colors: >= 85 sky, 60-85 amber, < 60 rose) */
export function RingGrid({ a, p, q, oee, hints, size = 112 }: { a: number; p: number; q: number; oee: number; hints?: { a?: string; p?: string; q?: string }; size?: number }) {
  return (
    <div className="grid grid-cols-2 place-items-center gap-x-4 gap-y-5 py-1">
      <Ring v={a} color={toneColor(a)} label="AVAILABILITY" size={size} hint={hints?.a} />
      <Ring v={p == null ? null : Math.min(1, p)} color={toneColor(p)} label="PERFORMANCE" size={size} sub={p > 1 ? "CT ผิด?" : undefined} hint={hints?.p} />
      <Ring v={q} color={toneColor(q)} label="QUALITY" size={size} hint={hints?.q} />
      <Ring v={oee} color={toneColor(oee)} label="OEE" size={size} hint={`เป้าหมาย ${TARGET}%`} />
    </div>
  );
}

export const FilterChip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3 py-1.5 text-xs font-extrabold uppercase transition active:scale-95 focus-visible:outline-2 focus-visible:outline-accent ${on ? "border-accent bg-accent text-white" : "border-line/60 bg-surface text-ink-soft hover:text-ink"}`}>
    {children}
  </button>
);

export function Section({ id, title, hint, children }: { id?: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-16 gap-4 pt-2">
      <div className="flex items-center gap-3">
        <h2 className="shrink-0 text-[13px] font-extrabold uppercase tracking-[.16em] text-[#1f2350]">{title}</h2>
        {hint && <span className="hidden truncate text-xs font-semibold text-ink-soft md:inline">{hint}</span>}
        <span className="h-px flex-1 bg-gradient-to-r from-[#c7d2fe] to-transparent" />
      </div>
      {children}
    </section>
  );
}

/** accessible tab list (arrow keys move), segmented pill look */
export function Tabs<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[]; label: string }) {
  const i = options.findIndex((o) => o.v === value);
  const move = (e: React.KeyboardEvent, d: number) => {
    e.preventDefault();
    const n = options[(i + d + options.length) % options.length];
    onChange(n.v);
    requestAnimationFrame(() => document.getElementById(`tab-${label}-${n.v}`)?.focus());
  };
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-full border border-[#dbe4f5] bg-[#eef3fd] p-[3px]">
      {options.map((o) => (
        <button
          key={o.v}
          id={`tab-${label}-${o.v}`}
          role="tab"
          type="button"
          aria-selected={o.v === value}
          tabIndex={o.v === value ? 0 : -1}
          onClick={() => onChange(o.v)}
          onKeyDown={(e) => (e.key === "ArrowRight" ? move(e, 1) : e.key === "ArrowLeft" ? move(e, -1) : undefined)}
          className={`rounded-full px-3.5 py-2 text-xs font-bold uppercase tracking-wide whitespace-nowrap transition-[background,color,box-shadow] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-accent ${o.v === value ? "bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] text-white shadow-[0_4px_12px_-4px_rgba(37,99,235,.7)]" : "text-[#4b5b8f] hover:text-[#1f2350]"}`}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

/** ranked rows: OEE vs the 85% target (bar = value, tick = target), worst first */
export function TargetBars({ rows, onPick, empty = "ไม่มีข้อมูล" }: { rows: { key: string; label: string; sub?: string; v: number }[]; onPick?: (k: string) => void; empty?: string }) {
  if (!rows.length) return <div className="grid min-h-32 place-items-center text-sm font-semibold text-ink-soft">{empty}</div>;
  return (
    <ul className="grid max-h-[360px] gap-0.5 overflow-y-auto pr-1 [scrollbar-width:thin]">
      {rows.map((r) => {
        const t = toneOf(r.v / 100);
        const body = (
          <>
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate text-xs font-extrabold text-ink">{r.label}</span>
              {r.sub && <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-ink-soft">{r.sub}</span>}
              <span className="ml-auto shrink-0 text-xs font-extrabold tabular-nums" style={{ color: TONE_COLOR[t] }}><span aria-hidden>{TONE_MARK[t]} </span>{r.v.toFixed(1)}%</span>
            </span>
            <Meter v={r.v / 100} color={toneColor(r.v / 100)} target={TARGET / 100} />
          </>
        );
        return (
          <li key={r.key}>
            {onPick ? (
              <button type="button" onClick={() => onPick(r.key)} className="grid w-full gap-1 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[#f3f6fd] focus-visible:outline-2 focus-visible:outline-accent">{body}</button>
            ) : (
              <div className="grid gap-1 px-2 py-1.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** state timeline strip (segments by stop color, hour ticks, now marker, hover / tap tooltip) */
export const Timeline = memo(function Timeline({ segs, from, to, height = 28, showNow, axis = true }: { segs: { from: string; to: string; code: number }[]; from: number; to: number; height?: number; showNow?: boolean; axis?: boolean }) {
  const srv = useServerNow();
  const nowMs = showNow ? srv : null;
  const [tip, setTip] = useState<{ l: number; t: string } | null>(null);
  const span = to - from;
  const items = useMemo(
    () =>
      segs.flatMap((s) => {
        const a = Math.max(from, Date.parse(s.from)), b = Math.min(to, Date.parse(s.to));
        return b > a ? [{ ...s, l: ((a - from) / span) * 100, w: ((b - a) / span) * 100, sec: (b - a) / 1000 }] : [];
      }),
    [segs, from, to, span],
  );
  const sum = useMemo(() => {
    const m = new Map<number, number>();
    items.forEach((i) => m.set(i.code, (m.get(i.code) ?? 0) + i.sec));
    return [...m.entries()].map(([c, s]) => `${stopOf(c).name} ${hms(s)}`).join(", ");
  }, [items]);
  const hours = Math.round(span / 3600_000);
  const nowPct = nowMs && nowMs >= from && nowMs <= to ? ((nowMs - from) / span) * 100 : null;
  return (
    <div className="relative min-w-0" onPointerLeave={() => setTip(null)}>
      {axis && (
        <div className="relative mb-1 h-4 text-[10px] font-bold text-ink-soft" aria-hidden>
          {Array.from({ length: hours + 1 }, (_, h) => (
            <span key={h} className={`absolute -translate-x-1/2 tabular-nums ${h % 2 ? "max-sm:hidden" : ""}`} style={{ left: `${(h / hours) * 100}%` }}>{String(new Date(from + h * 3600_000).getHours()).padStart(2, "0")}</span>
          ))}
        </div>
      )}
      <div role="img" aria-label={`ไทม์ไลน์สถานะเครื่อง: ${sum || "ไม่มีข้อมูล"}`} className="oee-wipe relative w-full overflow-hidden rounded-lg bg-[#f3f4fa]" style={{ height }}>
        {items.map((s, i) => (
          <span
            key={i}
            className="absolute inset-y-0 block"
            style={{ left: `${s.l}%`, width: `${s.w}%`, ...stopBg(s.code) }}
            onPointerEnter={() => setTip({ l: s.l + s.w / 2, t: `${stopOf(s.code).name} · ${hms(s.sec)}` })}
            onPointerDown={() => setTip({ l: s.l + s.w / 2, t: `${stopOf(s.code).name} · ${hms(s.sec)}` })}
            title={`${stopOf(s.code).name} · ${hms(s.sec)}`}
          />
        ))}
        {nowPct !== null && <span className="absolute inset-y-0 w-0.5 bg-[#1a1c1e]" style={{ left: `${nowPct}%` }} aria-hidden />}
      </div>
      {tip && <div className="pointer-events-none absolute -top-7 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#1f2350] px-2 py-1 text-[11px] font-bold text-white" style={{ left: `${Math.min(92, Math.max(8, tip.l))}%` }}>{tip.t}</div>}
    </div>
  );
});

/** legend chips for the codes that appear */
export function StopLegend({ codes }: { codes: number[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-ink-soft">
      {[...new Set(codes)].sort((a, b) => a - b).map((c) => (
        <span key={c} className="inline-flex items-center gap-1.5"><span className="size-3 rounded-[3px]" style={stopBg(c)} />{stopOf(c).name}</span>
      ))}
    </div>
  );
}

// ---------- live status (sync lag + groups + machine list): its own provider, so a new answer never re-renders the page around it
// CoreCtx = groups / machines / stale (identity changes only when they really change); MetaCtx = clock + lag (changes every answer, read by tiny components only)
type Core = { groups: LiveRes["groups"]; machines: Machine[]; stale: boolean };
type Meta = { now: string | null; syncAt: string | null; lagSec: number | undefined; feedSec: number | null; at: number };
const CoreCtx = createContext<Core>({ groups: [], machines: [], stale: false });
const MetaCtx = createContext<Meta>({ now: null, syncAt: null, lagSec: undefined, feedSec: null, at: 0 });
export const FEED_STALE_SEC = 30;
/** one definition: our sync lags, the page lost its network / fetch, or FiSMaC's live snapshot is old (feedSec null / undefined = feed not used) */
export const isStale = (lagSec: number | undefined, error: boolean, online: boolean, feedSec?: number | null) => error || !online || (lagSec ?? 0) > FEED_STALE_SEC || (feedSec ?? 0) > FEED_STALE_SEC;
export function LiveProvider({ children }: { children: React.ReactNode }) {
  const l = useOee<LiveRes>("/oee/live", {}, { stamp: true });
  const online = useOnline();
  const d = l.data;
  const stale = isStale(d?.lagSec, !!l.error, online, d?.feedSec);
  const groups = d?.groups, machines = d?.machines;
  const core = useMemo<Core>(() => ({ groups: groups ?? [], machines: machines ?? [], stale }), [groups, machines, stale]);
  const meta = useMemo<Meta>(() => ({ now: d?.now ?? null, syncAt: d?.syncAt ?? null, lagSec: d?.lagSec, feedSec: d?.feedSec ?? null, at: l.at }), [d?.now, d?.syncAt, d?.lagSec, d?.feedSec, l.at]);
  return (
    <CoreCtx.Provider value={core}>
      <MetaCtx.Provider value={meta}>
        <ClockBridge stale={stale}>{children}</ClockBridge>
      </MetaCtx.Provider>
    </CoreCtx.Provider>
  );
}
/** server-clock skew (rounded to 2 s so the context value stays the same between answers) + freeze while stale */
function ClockBridge({ stale, children }: { stale: boolean; children: React.ReactNode }) {
  const m = useContext(MetaCtx);
  const skew = m.now && m.at ? Math.round((Date.parse(m.now) - m.at) / 2000) * 2000 : 0;
  const frozenAt = stale && m.syncAt ? Date.parse(m.syncAt) : null;
  const v = useMemo(() => ({ skew, frozenAt }), [skew, frozenAt]);
  return <ClockCtx.Provider value={v}>{children}</ClockCtx.Provider>;
}
export const useLiveData = () => useContext(CoreCtx);
/** server "now" in ms (re-renders only the component that calls it) */
export const useServerNow = () => { const m = useContext(MetaCtx); return m.now ? Date.parse(m.now) : null; };

export function LagBadgeLive() {
  const m = useContext(MetaCtx);
  return <LagBadge lagSec={m.lagSec} at={m.at} />;
}
/** amber banner while the sync lags (> 30 s), the connection is down or the page's own fetch failed */
export function StaleGate({ error }: { error?: boolean }) {
  const { stale } = useContext(CoreCtx);
  const m = useContext(MetaCtx);
  return stale || error ? <StaleBanner syncAt={m.syncAt ?? undefined} feedSec={m.feedSec} /> : null;
}

/** why the machine is not producing, in the stop-code color (RUN = nothing) */
export function ReasonBadges({ m, className = "" }: { m: RM; className?: string }) {
  const bs = reasonBadges(m);
  if (!bs.length) return null;
  return (
    <span className={`flex flex-wrap items-center gap-1 ${className}`}>
      {bs.map((b) => (
        <span key={b.label} className="rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shadow-sm" style={{ background: b.color, color: b.ink }}>{b.label}</span>
      ))}
    </span>
  );
}

/** "BREAK DOWN 2 · PLAN DOWNTIME 9" chips; with onPick they filter (aria-pressed) */
export function ReasonChips({ ms, active, onPick }: { ms: RM[]; active?: string | null; onPick?: (k: string | null) => void }) {
  const cs = useMemo(() => countReasons(ms), [ms]);
  if (!cs.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="สาเหตุที่เครื่องไม่เดิน">
      <span className="text-[11px] font-extrabold uppercase text-ink-soft">REASONS</span>
      {cs.map((c) => {
        const on = active === c.key;
        return (
          <button key={c.key} type="button" disabled={!onPick} aria-pressed={onPick ? on : undefined} onClick={() => onPick?.(on ? null : c.key)} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition-[background-color,translate,opacity] duration-200 enabled:hover:-translate-y-px enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-accent ${on ? "border-transparent text-white" : "border-line/60 bg-surface text-ink"} ${onPick && active && !on ? "opacity-50" : ""}`} style={on ? { background: c.color, color: c.ink } : undefined}>
            <span className="size-2.5 rounded-full" style={{ background: c.color }} aria-hidden />
            {c.label} <b className="tabular-nums">{c.count}</b>
          </button>
        );
      })}
    </div>
  );
}
