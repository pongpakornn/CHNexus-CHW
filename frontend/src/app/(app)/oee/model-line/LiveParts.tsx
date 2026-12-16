"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { hhmm, hms, nf, pct1, reasonLabel, STATE_TH, type Machine } from "@/lib/oee";
import { Since } from "../_kit/clock";
import { PartImg } from "../_kit/PartImg";
import { Count, FlashNum, MiniHourly, toneColor, useFlash } from "../_kit/charts";
import { Num, ReasonBadges, Ring, StateChip, UpdatedAt, useLiveData, useServerNow } from "../_kit/ui";
import { isAuto, isOffline, isPress, liveColor, liveItems, modelIdOf, oeeInk, pcsOf } from "./oeeMap";
import type { LiveItem } from "@/app/(app)/model-line/engine";

// HUD pieces of OEE › MODEL LINE. Each one reads the live data itself, so a refresh never re-renders the page around it.

const HOUR = 3600000;
const resultHref = (m: Machine) => `/oee/machine?m=${encodeURIComponent(m.key)}`;
const byName = (a: Machine, b: Machine) => a.name.localeCompare(b.name, undefined, { numeric: true });

// simulated pieces (SIMULATOR mode): written by the engine at stroke time, read only by the small numbers below -> nothing else re-renders
const simPcs = new Map<string, number>();
const simSubs = new Set<() => void>();
export const pushSim = (id: string, n: number) => {
  simPcs.set(id, n);
  simSubs.forEach((f) => f());
};
const subSim = (f: () => void) => {
  simSubs.add(f);
  return () => void simSubs.delete(f);
};
/** simulated pieces, or pieces - target */
function SimNum({ id, minus }: { id: string; minus?: number }) {
  const n = useSyncExternalStore(subSim, () => simPcs.get(id) ?? null, () => null);
  const v = n === null ? null : n - (minus ?? 0);
  return <span className="tabular-nums" style={{ color: minus !== undefined && v !== null ? tone(v) : undefined }}>{minus !== undefined && v !== null && v > 0 ? "+" : ""}{nf(v)}</span>;
}

/** live data -> 3D engine (renders nothing) */
export function LiveBridge({ onLive }: { onLive: (items: LiveItem[], stale: boolean) => void }) {
  const { machines, stale } = useLiveData();
  const items = useMemo(() => liveItems(machines), [machines]);
  useEffect(() => onLive(items, stale), [onLive, items, stale]);
  return null;
}

/** LIVE / DELAY (look of the GROUP MONITOR clock chip) */
export function LiveStatus({ sim, short, className = "" }: { sim: boolean; short?: boolean; className?: string }) {
  const { machines, stale } = useLiveData();
  if (sim) return <span role="status" title="ยอดผลิตในโหมดนี้เป็นค่าจำลอง ไม่ใช่ข้อมูลจริง" className={`inline-flex shrink-0 items-center rounded-full bg-[#7c3aed] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm ${className}`}>{short ? "SIM" : "SIMULATOR"} · ค่าจำลอง</span>;
  const wait = !stale && machines.length === 0;
  return (
    <span role="status" title={stale ? "ข้อมูลไม่เป็นปัจจุบัน แสดงค่าล่าสุดที่ได้รับ" : undefined} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line/70 bg-surface px-2.5 py-0.5 text-[11px] font-extrabold shadow-sm ${className}`}>
      <span className={`size-2 rounded-full ${stale ? "bg-[#f59e0b]" : wait ? "bg-[#94a3b8]" : "bg-[#00c853]"}`} aria-hidden />
      <span className={stale ? "text-[#b45309]" : wait ? "text-ink-soft" : "text-[#0b7a01]"}>{stale ? "DELAY" : wait ? "LOADING" : "LIVE"}</span>
    </span>
  );
}

const Dot = ({ m, stale }: { m: Machine; stale: boolean }) => <i className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_1px_rgb(26_28_30/0.18)]" style={{ background: stale ? "#94a3b8" : liveColor(m) }} aria-hidden />;
const OeeText = ({ m }: { m: Machine }) => {
  const fl = useFlash<HTMLElement>(pct1(m.shift.oee));
  return <b ref={fl} className="shrink-0 rounded text-[13px] font-extrabold tabular-nums" style={{ color: oeeInk(m.shift.oee) }}>{pct1(m.shift.oee)}</b>;
};

type RowP = { m: Machine; stale: boolean; sim: boolean; i: number; onPick: (id: string) => void };
const Row = memo(function Row({ m, stale, sim, i, onPick }: RowP) {
  const id = modelIdOf(m);
  const why = m.state === "RUN" ? (m.job ? m.job.order : STATE_TH.RUN) : reasonLabel(m); // offline -> "DISCONNECT" (reasonBadges)
  const body = (
    <>
      <Dot m={m} stale={stale} />
      <PartImg url={m.job?.imageUrl} name={m.job?.partName || m.job?.partNo} size={36} className="!rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-extrabold text-ink">{m.name}</span>
        <span className="block truncate text-[11px] font-semibold text-ink-soft">{why}</span>
        {!id && <span className="block truncate text-[10.5px] font-semibold text-ink-soft/80">ยังไม่มีตำแหน่งในโมเดล</span>}
      </span>
      <span className="grid shrink-0 justify-items-end">
        <OeeText m={m} />
        {id && <span className={`text-[11px] font-bold tabular-nums ${sim ? "text-[#7c3aed]" : "text-ink-soft"}`}>{sim ? <SimNum id={id} /> : <FlashNum value={pcsOf(m)} />}</span>}
      </span>
    </>
  );
  const cls = "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent";
  return (
    <li className="mln-row" style={{ ["--i" as string]: Math.min(i, 9) }}>
      {id ? (
        <button type="button" onClick={() => onPick(id)} title={STATE_TH[m.state]} className={cls}>{body}</button>
      ) : (
        <Link href={resultHref(m)} title="เปิดหน้า MACHINE RESULT" className={cls}>{body}</Link>
      )}
    </li>
  );
});

/** right card: PRODUCTION AUTO (Prg / Transfer) first, then every other OEE machine · slides away while the info panel is open */
export const LiveList = memo(function LiveList({ open, sim, onPick, className }: { open: boolean; sim: boolean; onPick: (id: string) => void; className: string }) {
  const { machines, stale } = useLiveData();
  const [auto, rest] = useMemo(() => {
    const s = [...machines].sort(byName);
    return [s.filter((m) => isAuto(m.name)), s.filter((m) => !isAuto(m.name))];
  }, [machines]);
  const on = open && (machines.length > 0 || stale);
  return (
    <section className={`mln-panel ${on ? "is-open" : ""} ${className}`} aria-label="PRODUCTION AUTO" aria-hidden={!on} inert={!on}>
      <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-3.5">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-ink">PRODUCTION AUTO</h2>
        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-ink-soft">RUN {auto.filter((m) => m.state === "RUN" && !isOffline(m)).length}/{auto.length}</span>
      </div>
      {machines.length === 0 && <p className="px-4 py-3 text-sm font-semibold text-ink-soft">ยังไม่ได้รับข้อมูล OEE กำลังพยายามเชื่อมต่อ…</p>}
      <ul className="px-2 pb-2">{auto.map((m, i) => <Row key={m.key} m={m} stale={stale} sim={sim && isPress(modelIdOf(m))} i={i} onPick={onPick} />)}</ul>
      {rest.length > 0 && (
        <>
          <h3 className="border-t border-line/60 px-4 pb-1 pt-3 text-[11px] font-extrabold tracking-wide text-ink-soft">เครื่องอื่นในระบบ OEE</h3>
          <ul className="px-2 pb-3">{rest.map((m, i) => <Row key={m.key} m={m} stale={stale} sim={sim && isPress(modelIdOf(m))} i={auto.length + i} onPick={onPick} />)}</ul>
        </>
      )}
    </section>
  );
});

const Chip = memo(function Chip({ m, id, stale, onPick, cls }: { m: Machine; id: string; stale: boolean; onPick: (id: string) => void; cls: string }) {
  return (
    <button type="button" onClick={() => onPick(id)} title={m.name} className={`${cls} flex items-center gap-1.5 border-line bg-white/[0.92] text-ink`}>
      <Dot m={m} stale={stale} />
      {id}
      <OeeText m={m} />
    </button>
  );
});
/** phone: OEE machines of the model as a chip row (in place of the category chips) */
export const LiveChips = memo(function LiveChips({ onPick, cls }: { onPick: (id: string) => void; cls: string }) {
  const { machines, stale } = useLiveData();
  const list = useMemo(() => [...machines].sort(byName).flatMap((m) => { const id = modelIdOf(m); return id ? [{ m, id }] : []; }), [machines]);
  return <>{list.map(({ m, id }) => <Chip key={m.key} m={m} id={id} stale={stale} onPick={onPick} cls={cls} />)}</>;
});

const R = ({ i, children, className = "" }: { i: number; children: ReactNode; className?: string }) => <div className={`mln-row ${className}`} style={{ ["--i" as string]: i }}>{children}</div>;
const OrDash = ({ v }: { v: number | null | undefined }) => (v == null ? "-" : <Count value={v} />);
const tone = (d: number) => (d >= 0 ? "#0ea5e9" : "var(--danger)");
/** ring, or "-" when there is no value yet (a null is never shown as 0%) */
const RingOr = ({ v, label }: { v: number | null | undefined; label: string }) =>
  v == null ? (
    <div className="grid justify-items-center gap-1" aria-label={`${label} -`}>
      <span className="grid size-16 place-items-center rounded-full border-[7px] border-surface-2 text-sm font-extrabold text-ink-soft">-</span>
      <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink">{label}</span>
    </div>
  ) : (
    <Ring v={Math.min(1, v)} color={toneColor(v)} label={label} />
  );

/** same figures and field rules as MachineCard (GROUP MONITOR) */
const InfoBody = memo(function InfoBody({ m, id, stale, sim, now }: { m: Machine; id: string; stale: boolean; sim: boolean; now: number }) {
  const j = m.job;
  const s = m.shift;
  const known = j?.target != null && j.actual != null;
  const diff = known ? j.actual! - j.target! : 0;
  // where ACTUAL comes from, whenever it is not FiSMaC's own live figure
  const note = sim
    ? j && j.ct > 0 ? "ยอดจำลองจาก CT จริงของงาน" : "ยอดจำลองที่ CT 5 วินาที (ไม่มีงาน / ไม่มี CT)"
    : m.fis || pcsOf(m) === null ? null : `${j?.actual == null ? "ยอดที่ระบบนับได้" : "ยอดล่าสุด"}${m.pcsAt ? ` · นับถึง ${hhmm(m.pcsAt)}` : ""}`;
  const plan = m.hourly.length && now ? m.hourly.reduce((x, h) => (Date.parse(h.end) - HOUR <= now ? x + h.plan : x), 0) : null;
  return (
    <>
      <R i={0} className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <StateChip state={m.state} stale={stale} />
          <ReasonBadges m={m} />
        </div>
        <div className="flex items-baseline gap-2">
          <b className="text-2xl font-extrabold leading-tight" style={{ color: m.state === "STOP" ? "var(--danger)" : "var(--ink)" }}><Since since={m.since} /></b>
          <span className="min-w-0 truncate text-[11px] font-semibold text-ink-soft">{isOffline(m) ? "ขาดการเชื่อมต่อ · " : ""}{m.name}</span>
        </div>
        <UpdatedAt upAt={m.upAt} />
      </R>
      <R i={1} className="grid grid-cols-4 gap-1">
        <RingOr v={s.oee} label="OEE" />
        <RingOr v={s.a} label="A" />
        <RingOr v={s.p} label="P" />
        <RingOr v={s.q} label="Q" />
      </R>
      <R i={2} className="flex min-w-0 items-center gap-3 text-xs font-semibold text-ink-soft">
        <PartImg url={j?.imageUrl} name={j?.partName || j?.partNo} size={96} />
        <div className="min-w-0 flex-1">
          <p className="truncate">{j ? <><b className="font-extrabold text-ink">W/O</b> {j.order}</> : "ไม่มีงาน"}</p>
          {j && <p className="truncate">{j.partNo}{j.partName ? ` · ${j.partName}` : ""}</p>}
        </div>
      </R>
      <R i={3} className="grid grid-cols-3 gap-x-2 gap-y-2.5 rounded-xl bg-surface-2/70 px-2 py-2.5">
        <Num k="TARGET"><OrDash v={j?.target} /></Num>
        <Num k="ACTUAL" col={sim ? "#7c3aed" : undefined}>{sim ? <SimNum id={id} /> : <OrDash v={pcsOf(m)} />}</Num>
        {sim ? <Num k="DIFF">{j?.target != null ? <SimNum id={id} minus={j.target} /> : "-"}</Num> : <Num k="DIFF" col={known ? tone(diff) : undefined}>{known ? <Count value={diff} fmt="signed" /> : "-"}</Num>}
        {note && <p className={`col-span-3 -mt-1 text-center text-[11px] font-bold ${sim ? "text-[#7c3aed]" : "text-ink-soft"}`}>{note}</p>}
        <Num k="SHIFT PLAN"><OrDash v={plan} /></Num>
        <Num k="SHIFT ACTUAL"><OrDash v={s.pcs} /></Num>
        <Num k="STOP TIME">{hms(m.fis?.totalStopSec)}</Num>
        <Num k="OK / FG"><OrDash v={s.pcs == null || s.ng == null ? null : s.pcs - s.ng} /></Num>
        <Num k="NG" col={s.ng > 0 ? "var(--danger)" : undefined}><OrDash v={s.ng} /></Num>
      </R>
      {m.hourly.length > 0 && (
        <R i={4}>
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">HOURLY PLAN / ACTUAL</p>
          <MiniHourly hourly={m.hourly} now={now} id={`ml-${m.key}`} className="mx-auto max-w-[13rem]" />
        </R>
      )}
      <R i={5}>
        <Link href={resultHref(m)} className="btn h-10 w-full bg-accent">MACHINE RESULT</Link>
      </R>
    </>
  );
});

/** OEE part of the info panel for one 3D machine */
export function LiveInfo({ id, sim }: { id: string; sim: boolean }) {
  const { machines, stale } = useLiveData();
  const srv = useServerNow();
  const m = useMemo(() => machines.find((x) => modelIdOf(x) === id), [machines, id]);
  if (!m) return <R i={0}><p className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm font-bold text-ink-soft">ยังไม่เชื่อมข้อมูล OEE</p></R>;
  return <InfoBody m={m} id={id} stale={stale} sim={sim && isPress(id)} now={srv ? Math.floor(srv / 60000) * 60000 : 0} />;
}
