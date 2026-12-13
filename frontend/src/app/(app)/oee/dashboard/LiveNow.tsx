"use client";

import { memo, useMemo } from "react";
import { Reveal } from "@/app/(app)/cims/stock-intel/IntelCharts";
import { Panel } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { hhmm, nf, stateColor, type Machine, type MState } from "@/lib/oee";
import { Since } from "../_kit/clock";
import { Count, SERIES, useFlash } from "../_kit/charts";
import { ReasonBadges, ReasonChips, Ring, Section, useLiveData, useServerNow } from "../_kit/ui";

const IC = "/images/dashboard/chart.png";
const hourOf = (end: string) => String((Number(end.replace("T", " ").slice(11, 13)) + 23) % 24).padStart(2, "0");

/** time-weighted shift values over the machines in scope (IDLE left out) */
function weigh(ms: Machine[]) {
  const a = ms.filter((m) => m.state !== "IDLE");
  const run = a.reduce((x, m) => x + m.shift.runSec, 0), plan = a.reduce((x, m) => x + m.shift.plannedSec, 0), pcs = a.reduce((x, m) => x + m.shift.pcs, 0);
  const A = plan ? run / plan : 0;
  const P = run ? a.reduce((x, m) => x + m.shift.p * m.shift.runSec, 0) / run : 0;
  const Q = pcs ? a.reduce((x, m) => x + m.shift.q * m.shift.pcs, 0) / pcs : 0;
  return { A, P, Q, OEE: A * Math.min(P, 1.5) * Q };
}

// ⚡ LIVE NOW: current shift, fed by the page's LiveProvider (/oee/live, topic "oee"). Every mark moves to its new value with transform transitions.
export const LiveNow = memo(function LiveNow({ group, machine }: { group: string; machine: string }) {
  const { machines } = useLiveData();
  const ms = useMemo(() => machines.filter((m) => (!group || String(m.group) === group) && (!machine || m.key === machine)), [machines, group, machine]);
  return (
    <Section id="oee-live" title="LIVE NOW" hint="กะปัจจุบัน · อัพเดทเองทุกครั้งที่ข้อมูลเปลี่ยน">
      <ReasonChips ms={ms} />
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <Reveal i={0} className="lg:col-span-8"><Production ms={ms} /></Reveal>
        <Reveal i={1} className="lg:col-span-4"><LiveOee ms={ms} /></Reveal>
        <Reveal i={0} className="lg:col-span-12"><States ms={ms} /></Reveal>
      </div>
    </Section>
  );
});

const Production = memo(function Production({ ms }: { ms: Machine[] }) {
  const srv = useServerNow();
  const rows = useMemo(() => {
    const m = new Map<string, { plan: number; actual: number }>();
    ms.forEach((x) => x.hourly.forEach((h) => { const c = m.get(h.end) ?? { plan: 0, actual: 0 }; c.plan += h.plan; c.actual += h.actual; m.set(h.end, c); }));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([end, v]) => ({ end, ...v }));
  }, [ms]);
  const cur = srv ? rows.findIndex((r) => Date.parse(r.end) > srv) : -1;
  const top = Math.max(1, ...rows.map((r) => Math.max(r.plan, r.actual))) * 1.1;
  const tPlan = rows.reduce((a, r) => a + r.plan, 0), tAct = rows.reduce((a, r) => a + (cur >= 0 && rows.indexOf(r) > cur ? 0 : r.actual), 0);
  return (
    <Panel icon={IC} title="LIVE PRODUCTION" subtitle={`ชิ้นต่อชั่วโมงของกะปัจจุบัน · แผน ${nf(tPlan)} · ทำได้ ${nf(tAct)} ชิ้น`} table={{ head: ["HOUR", "PLAN", "ACTUAL"], rows: rows.map((r) => [hourOf(r.end), r.plan, r.actual]) }}>
      {!rows.length ? (
        <div className="grid min-h-40 place-items-center text-sm font-semibold text-ink-soft">ยังไม่มีข้อมูลการผลิตของกะนี้</div>
      ) : (
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-x-3 text-[11px] font-bold text-ink-soft"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-[#c7d2fe]" />PLAN</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-[#2563eb]" />ACTUAL</span></div>
          <div role="img" aria-label={`ผลิตรายชั่วโมง แผน ${nf(tPlan)} ทำได้ ${nf(tAct)}`} className="relative flex h-52 items-stretch gap-1.5">
            <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-rows-4">{[0, 1, 2, 3].map((g) => <span key={g} className="border-t border-dashed border-line/70" />)}</div>
            {rows.map((r, i0) => <HourCol key={r.end} r={r} i0={i0} on={i0 === cur} future={cur >= 0 && i0 > cur} top={top} />)}
          </div>
          <div className="flex gap-1.5 text-center text-[10px] font-bold tabular-nums text-ink-soft" aria-hidden>
            {rows.map((r, i) => <span key={r.end} className={`min-w-0 flex-1 ${i === cur ? "font-extrabold text-[#2563eb]" : ""}`}>{hourOf(r.end)}</span>)}
          </div>
        </div>
      )}
    </Panel>
  );
});

const LiveOee = memo(function LiveOee({ ms }: { ms: Machine[] }) {
  const w = useMemo(() => weigh(ms), [ms]);
  const oeeC = w.OEE * 100 >= 85 ? "#2e7d32" : w.OEE * 100 >= 60 ? "#ef6c00" : "#c62828";
  return (
    <Panel icon={IC} title="LIVE OEE (SHIFT)" subtitle="ถ่วงน้ำหนักตามเวลา · ตัดเครื่องที่ไม่มีงาน" bodyClass="grid grid-cols-2 place-items-center gap-4 p-4">
      <Ring v={w.A} color="#2563eb" label="A" size={84} />
      <Ring v={Math.min(1, w.P)} color="#8b5cf6" label="P" size={84} sub={w.P > 1 ? "CT ผิด?" : undefined} />
      <Ring v={w.Q} color={SERIES.q} label="Q" size={84} />
      <Ring v={w.OEE} color={oeeC} label="OEE" size={84} />
    </Panel>
  );
});

const ORDER: { s: MState; l: string; th: string }[] = [{ s: "RUN", l: "RUN", th: "เดินเครื่อง" }, { s: "STOP", l: "STOP", th: "หยุด" }, { s: "IDLE", l: "IDLE", th: "ไม่มีงาน" }];

const States = memo(function States({ ms }: { ms: Machine[] }) {
  const n = { RUN: 0, STOP: 0, IDLE: 0 } as Record<MState, number>;
  ms.forEach((m) => n[m.state]++);
  const total = Math.max(1, ms.length);
  const stops = useMemo(() => ms.filter((m) => m.state === "STOP").sort((a, b) => Date.parse(a.since) - Date.parse(b.since)), [ms]);
  const segs = ORDER.map((o, i) => ({ ...o, f: n[o.s] / total, start: ORDER.slice(0, i).reduce((x, y) => x + n[y.s], 0) / total }));
  return (
    <Panel icon={IC} title="MACHINE STATES NOW" subtitle={`${nf(ms.length)} เครื่อง · เครื่องที่หยุดอยู่นับเวลาสดตั้งแต่เริ่มหยุด`} bodyClass="grid gap-4 p-4 lg:grid-cols-2">
      <div className="grid content-start gap-3">
        <div className="grid grid-cols-3 gap-2">
          {segs.map((o) => (
            <div key={o.s} className="rounded-xl border border-line/60 p-3 text-center">
              <div className="text-3xl font-extrabold leading-none" style={{ color: stateColor({ state: o.s }) }}><Count value={n[o.s]} /></div>
              <div className="mt-1 text-[11px] font-extrabold uppercase text-ink-soft">{o.l}</div>
              <div className="text-[11px] font-semibold text-ink-soft">{o.th}</div>
            </div>
          ))}
        </div>
        <div role="img" aria-label={`เดิน ${n.RUN} หยุด ${n.STOP} ไม่มีงาน ${n.IDLE}`} className="oee-wipe relative h-4 overflow-hidden rounded-full bg-[#eef1f8]">
          {segs.map((o) => (
            <span key={o.s} className="oee-bar absolute inset-0 block" style={{ background: stateColor({ state: o.s }), transform: `translateX(${o.start * 100}%) scaleX(${o.f})`, transformOrigin: "left" }} />
          ))}
        </div>
      </div>
      <div>
        <h4 className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">STOPPED NOW ({stops.length})</h4>
        {!stops.length ? (
          <div className="py-6 text-sm font-semibold text-ink-soft">ไม่มีเครื่องหยุดในขณะนี้</div>
        ) : (
          <ul className="grid max-h-48 gap-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
            {stops.map((m) => (
              <li key={m.key} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5 text-xs font-bold">
                <span className="size-2 shrink-0 rounded-full" style={{ background: stateColor(m) }} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-ink">{m.name}</span>
                <ReasonBadges m={m} /><span className="text-ink-soft">ตั้งแต่ {hhmm(m.since)}</span>
                <Since since={m.since} className="w-16 text-right font-extrabold text-danger" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
});

/** one hour column: re-renders only when its own plan / actual / highlight changes, and flashes indigo when its value changes */
const HourCol = memo(function HourCol({ r, i0, on, future, top }: { r: { end: string; plan: number; actual: number }; i0: number; on: boolean; future: boolean; top: number }) {
  const fl = useFlash<HTMLDivElement>(r.actual);
  return (
    <div ref={fl} title={`${hourOf(r.end)}:00 · PLAN ${nf(r.plan)} · ACTUAL ${nf(r.actual)}`} className={`relative flex min-w-0 flex-1 flex-col justify-end rounded-lg transition-colors duration-500 ${on ? "bg-[#eef3fd]" : ""}`}>
      <span className="oee-h absolute inset-x-[18%] bottom-0 block" style={{ height: `${(r.plan / top) * 100}%` }}><span className="si-col block size-full rounded-t-md bg-[#c7d2fe]" style={{ "--d": `${i0 * 50}ms` } as React.CSSProperties} /></span>
      <span className="oee-h absolute inset-x-[30%] bottom-0 block" style={{ height: `${((future ? 0 : r.actual) / top) * 100}%` }}><span className="si-col block size-full rounded-t-md bg-gradient-to-t from-[#1d4ed8] to-[#4f8dff] shadow-[0_6px_14px_-6px_rgba(37,99,235,.7)]" style={{ "--d": `${i0 * 50 + 120}ms` } as React.CSSProperties} /></span>
    </div>
  );
});
