"use client";

import { memo, useMemo } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { Panel } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { currentShift, hhmm, isOffline, nf, stateColor, type Machine, type MState } from "@/lib/oee";
import { Since } from "../_kit/clock";
import { AreaChart, Columns, Count } from "../_kit/charts";
import { OfflineNotice, ReasonBadges, ReasonChips, RingGrid, Section, useLiveData, useServerNow } from "../_kit/ui";

const IC = "/images/dashboard/chart.png";
const hourOf = (end: string) => String((Number(end.replace("T", " ").slice(11, 13)) + 23) % 24).padStart(2, "0");

/** time-weighted shift values over the machines in scope (IDLE left out) */
export function weigh(ms: Machine[]) {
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
  const srv = useServerNow();
  const ms = useMemo(() => machines.filter((m) => (!group || String(m.group) === group) && (!machine || m.key === machine)), [machines, group, machine]);
  const sh = srv ? (currentShift(new Date(srv)).shift === 1 ? "DAY" : "NIGHT") : ""; // LIVE always follows FiSMaC 08:00 / 20:00, whatever the filter says
  return (
    <Section id="oee-live" title="LIVE NOW" hint={`กะปัจจุบัน${sh ? ` (${sh})` : ""} · อัพเดทเองทุกครั้งที่ข้อมูลเปลี่ยน`}>
      <OfflineNotice ms={ms} />
      <ReasonChips ms={ms} />
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <Reveal i={0} className="oee-up lg:col-span-8"><Production ms={ms} /></Reveal>
        <Reveal i={1} className="oee-up lg:col-span-4"><LiveOee ms={ms} /></Reveal>
        <Reveal i={0} className="oee-up lg:col-span-12"><States ms={ms} /></Reveal>
      </div>
    </Section>
  );
});

const Production = memo(function Production({ ms }: { ms: Machine[] }) {
  const hourEnd = !ms.some((m) => m.src === "FISMAC"); // live feed in use: pieces arrive all the time, not only at the end of the hour
  const srv = useServerNow();
  const rows = useMemo(() => {
    const m = new Map<string, { plan: number; actual: number }>();
    ms.forEach((x) => x.hourly.forEach((h) => { const c = m.get(h.end) ?? { plan: 0, actual: 0 }; c.plan += h.plan; c.actual += h.actual; m.set(h.end, c); }));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([end, v]) => ({ end, ...v }));
  }, [ms]);
  const cur = srv ? rows.findIndex((r) => Date.parse(r.end) > srv) : -1;
  const labels = rows.map((r) => hourOf(r.end));
  const plan = rows.map((r) => r.plan);
  const actual = rows.map((r, i) => (cur >= 0 && i > cur ? 0 : r.actual));
  const tPlan = plan.reduce((a, x) => a + x, 0), tAct = actual.reduce((a, x) => a + x, 0);
  return (
    <Panel icon={IC} title="LIVE PRODUCTION" subtitle={`ชิ้นต่อชั่วโมงของกะปัจจุบัน · แผน ${nf(tPlan)} · ทำได้ ${nf(tAct)} ชิ้น ${hourEnd ? "· ยอดชิ้นเข้าทุกต้นชั่วโมงจาก FIS" : "· ยอดชิ้นสดจาก FiSMaC"}`} table={{ head: ["HOUR", "PLAN", "ACTUAL"], rows: rows.map((r, i) => [labels[i], r.plan, actual[i]]) }}>
      <Columns labels={labels} active={cur >= 0 ? cur : null} height={240} showValues empty="ยังไม่มีข้อมูลการผลิตของกะนี้" series={[{ name: "PLAN", color: "#64748b", values: plan, ghost: true }, { name: "ACTUAL", color: "#2563eb", values: actual }]} />
    </Panel>
  );
});

const LiveOee = memo(function LiveOee({ ms }: { ms: Machine[] }) {
  const w = useMemo(() => weigh(ms), [ms]);
  return (
    <Panel icon={IC} title="LIVE OEE (SHIFT)" subtitle="ถ่วงน้ำหนักตามเวลา · ตัดเครื่องที่ไม่มีงาน">
      <RingGrid a={w.A} p={w.P} q={w.Q} oee={w.OEE} />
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
                <ReasonBadges m={m} /><span className="text-ink-soft">{isOffline(m) ? "ขาดการเชื่อมต่อ " : ""}ตั้งแต่ {hhmm(m.since)}</span>
                <Since since={m.since} className="w-16 text-right font-extrabold text-danger" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
});

/** single-day range: the hourly attainment of today (actual / plan, %) from the live feed instead of a 1-point trend */
export const HourlyAttain = memo(function HourlyAttain({ group, machine }: { group: string; machine: string }) {
  const { machines } = useLiveData();
  const srv = useServerNow();
  const ms = useMemo(() => machines.filter((m) => (!group || String(m.group) === group) && (!machine || m.key === machine)), [machines, group, machine]);
  const rows = useMemo(() => {
    const m = new Map<string, { plan: number; actual: number }>();
    ms.forEach((x) => x.hourly.forEach((h) => { const c = m.get(h.end) ?? { plan: 0, actual: 0 }; c.plan += h.plan; c.actual += h.actual; m.set(h.end, c); }));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([end, v]) => ({ end, ...v })).filter((r) => !srv || Date.parse(r.end) <= srv); // completed hours only: FIS lands an hour's pcs at its end, the open hour would read 0%
  }, [ms, srv]);
  return (
    <AreaChart labels={rows.map((r) => hourOf(r.end))} fmt={(v) => `${v.toFixed(0)}%`} target={100} series={[{ name: "ACTUAL / PLAN %", color: "#2563eb", values: rows.map((r) => (r.plan ? Math.round((r.actual / r.plan) * 1000) / 10 : 0)) }]} empty="ยังไม่มีข้อมูลรายชั่วโมงของวันนี้" />
  );
});
