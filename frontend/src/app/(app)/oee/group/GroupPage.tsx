"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { memo, useMemo } from "react";
import { BarList, Columns, Reveal } from "@/app/(app)/cims/stock-intel/IntelCharts";
import { Panel } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { Card, Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { hhmm, nf, pc, pct1, stateColor, stopOf, toneOf, TONE_COLOR, type GroupRes, type Machine } from "@/lib/oee";
import { ClockCtx, Since } from "../_kit/clock";
import { useOee, useOnline } from "../_kit/useOee";
import { Bar, Denied, ErrorCard, isStale, LagBadgeLive, LiveProvider, OeeValue, PageSkeleton, StaleGate, StateChip, StopLegend, Tabs, Timeline, useLiveData } from "../_kit/ui";

const IC = "/images/dashboard/chart.png";

// 🖥 OEE › GROUP MONITOR: every machine of a group at a glance (cards update in place, timelines below)
export default function GroupPage() {
  return (
    <LiveProvider>
      <Inner />
    </LiveProvider>
  );
}

/** time-weighted group values (sum of seconds / pieces), IDLE machines left out */
function weigh(ms: Machine[]) {
  const a = ms.filter((m) => m.state !== "IDLE");
  const run = a.reduce((x, m) => x + m.shift.runSec, 0), plan = a.reduce((x, m) => x + m.shift.plannedSec, 0), pcs = a.reduce((x, m) => x + m.shift.pcs, 0);
  const A = plan ? run / plan : 0;
  const P = run ? a.reduce((x, m) => x + m.shift.p * m.shift.runSec, 0) / run : 0;
  const Q = pcs ? a.reduce((x, m) => x + m.shift.q * m.shift.pcs, 0) / pcs : 0;
  return { A, P, Q, OEE: A * Math.min(P, 1.5) * Q };
}

function Inner() {
  const { me, loading: authLoading } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const { data: live, at, error: liveErr } = useLiveData();
  const online = useOnline();
  const g = sp.get("g") || live?.groups[0]?.id || "";
  const setG = (v: string) => router.replace(`${path}?g=${encodeURIComponent(v)}`, { scroll: false });

  const res = useOee<GroupRes>(g ? `/oee/group/${encodeURIComponent(g)}` : null, { shift: "current" });
  const d = res.data;
  const stale = isStale(live?.lagSec, !!res.error || !!liveErr, online);
  const clock = useMemo(() => ({ skew: live ? Date.parse(live.now) - at : 0, frozenAt: stale && live ? Date.parse(live.syncAt) : null }), [live, at, stale]);
  const machines = useMemo(() => [...(d?.machines ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [d]);
  const tabs = (live?.groups ?? []).map((x) => ({ v: x.id, l: `${x.name} (${live?.machines.filter((m) => m.group === x.id).length ?? 0})` }));
  const w = useMemo(() => weigh(machines), [machines]);

  if (!authLoading && ((me && !me.can.oee) || res.denied)) return <Denied />;
  const from = d ? Date.parse(d.from) : 0, to = d ? Date.parse(d.to) : 0;
  const nowMs = live ? Date.parse(live.now) : null;

  return (
    <ClockCtx.Provider value={clock}>
      <PageBody>
        <PageHeader icon="/icons/Capacity.png" title="OEE • GROUP MONITOR" subtitle={<span className="flex flex-wrap items-center gap-x-3">{d ? `กะ ${hhmm(d.from)} – ${hhmm(d.to)}` : "กำลังโหลด…"}<LagBadgeLive /></span>} />
        <Card clip={false} bodyClass="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
          {tabs.length > 0 && <Tabs value={g} onChange={setG} options={tabs} label="GROUP" />}
          {d && machines.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold" aria-label="GROUP SUMMARY">
              {([["A", w.A], ["P", w.P], ["Q", w.Q], ["OEE", w.OEE]] as const).map(([k, v]) => (
                <span key={k} className="rounded-full bg-surface-2 px-3 py-1">{k} {k === "OEE" ? <OeeValue v={v} /> : pct1(v)}</span>
              ))}
            </div>
          )}
        </Card>

        <StaleGate error={!!res.error && !!d} />
        {res.error && !d && <ErrorCard message={res.error} onRetry={res.retry} busy={res.busy} />}

        {!d ? (
          !res.error && <PageSkeleton kpis={0} panels={0} cards={8} />
        ) : machines.length === 0 ? (
          <Card bodyClass="p-8"><Empty>ยังไม่มีเครื่องในกลุ่มนี้</Empty></Card>
        ) : (
          <div className={`grid gap-4 transition-opacity duration-300 ${res.busy ? "opacity-60" : ""}`}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {machines.map((m, i) => (
                <Reveal key={m.key} i={Math.min(i, 8) * 0.571} className="h-full"><MachineCard m={m} stale={stale} /></Reveal>
              ))}
            </div>
            <Reveal i={0}><TimelineRows machines={machines} from={from} to={to} nowMs={nowMs} /></Reveal>
            <Reveal i={1}><CompareChart machines={machines} /></Reveal>
          </div>
        )}
      </PageBody>
    </ClockCtx.Provider>
  );
}

type CardP = { m: Machine; stale: boolean };
const eq = ({ m: a, stale: sa }: CardP, { m: b, stale: sb }: CardP) =>
  sa === sb && a === b ? true : sa === sb && a.key === b.key && a.state === b.state && a.lastCode === b.lastCode && a.since === b.since && a.operator === b.operator &&
    JSON.stringify(a.shift) === JSON.stringify(b.shift) && a.job?.order === b.job?.order && a.job?.actual === b.job?.actual && a.job?.target === b.job?.target &&
    a.hourly.at(-1)?.actual === b.hourly.at(-1)?.actual;

const MachineCard = memo(function MachineCard({ m, stale }: CardP) {
  const c = stateColor(m);
  const idle = m.state === "IDLE";
  const j = m.job;
  const diff = j ? j.actual - j.target : 0;
  return (
    <Link href={`/oee/machine?m=${encodeURIComponent(m.key)}`} aria-label={`${m.name} ${m.state}`} className={`group relative flex h-full min-h-[11rem] flex-col gap-2 overflow-hidden rounded-2xl border border-[#e2e4f0] bg-surface p-4 pl-5 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-22px_rgb(37_99_235/0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${idle ? "opacity-60" : ""}`}>
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: c }} aria-hidden />
      <div className="flex items-center gap-2">
        <b className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">{m.name}</b>
        <StateChip state={m.state} code={m.lastCode} stale={stale} />
      </div>
      <div className="truncate text-xs font-semibold text-ink-soft">{j ? `${j.order} · ${j.partNo}` : "ไม่มีงาน"}</div>
      {j && (
        <div className="grid grid-cols-3 gap-1.5 text-center">
          {([["TARGET", nf(j.target), undefined], ["ACTUAL", nf(j.actual), undefined], ["DIFF", `${diff > 0 ? "+" : ""}${nf(diff)}`, diff >= 0 ? "var(--success)" : "var(--danger)"]] as const).map(([k, v, col]) => (
            <div key={k} className="rounded-lg bg-surface-2 px-1 py-1"><div className="text-[9px] font-extrabold uppercase text-ink-soft">{k}</div><div className="text-sm font-extrabold tabular-nums" style={col ? { color: col } : undefined}>{v}</div></div>
          ))}
        </div>
      )}
      {m.state === "STOP" && (
        <div className="text-xs font-extrabold" style={{ color: c }}>หยุด <Since since={m.since} /> <span className="font-semibold text-ink-soft">· {m.lastName || stopOf(m.lastCode).name}</span></div>
      )}
      <div className="mt-auto flex items-end gap-3">
        <div className="text-2xl font-extrabold leading-none"><OeeValue v={m.shift.oee} /></div>
        <div className="grid flex-1 gap-1 text-[9px] font-extrabold text-ink-soft">
          {([["A", m.shift.a, "#2563eb"], ["P", Math.min(1, m.shift.p), "#8b5cf6"], ["Q", m.shift.q, "#ec4899"]] as const).map(([k, v, col]) => (
            <span key={k} className="grid grid-cols-[10px_1fr] items-center gap-1">{k}<Bar v={v} color={col} h={4} /></span>
          ))}
        </div>
      </div>
    </Link>
  );
}, eq);

const TimelineRows = memo(function TimelineRows({ machines, from, to, nowMs }: { machines: Machine[]; from: number; to: number; nowMs: number | null }) {
  const codes = machines.flatMap((m) => (m.timeline ?? []).map((s) => s.code));
  return (
    <Panel icon={IC} title="SHIFT TIMELINE" subtitle="สถานะของทุกเครื่องตลอดกะ · เส้นดำ = ตอนนี้" bodyClass="grid gap-2 p-4">
      <div className="grid gap-x-3 sm:grid-cols-[96px_1fr]" aria-hidden>
        <span className="max-sm:hidden" />
        <Timeline segs={[]} from={from} to={to} height={0} />
      </div>
      {machines.map((m) => (
        <div key={m.key} className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[96px_1fr] sm:items-center">
          <span className="truncate text-xs font-extrabold text-ink">{m.name}</span>
          <Timeline segs={m.timeline ?? []} from={from} to={to} nowMs={nowMs} axis={false} height={20} />
        </div>
      ))}
      <StopLegend codes={codes} />
    </Panel>
  );
});

const CompareChart = memo(function CompareChart({ machines }: { machines: Machine[] }) {
  const act = machines.filter((m) => m.state !== "IDLE");
  const v = (f: (m: Machine) => number) => act.map((m) => Number(pc(f(m)).toFixed(1)));
  return (
    <Panel
      icon={IC}
      title="A / P / Q / OEE BY MACHINE"
      subtitle="เทียบทุกเครื่องในกลุ่ม (%)"
      table={{ head: ["MACHINE", "A", "P", "Q", "OEE"], rows: act.map((m) => [m.name, pct1(m.shift.a), pct1(m.shift.p), pct1(m.shift.q), pct1(m.shift.oee)]) }}
    >
      <div className="hidden lg:block">
        <Columns labels={act.map((m) => m.name)} series={[{ name: "A", color: "#2563eb", values: v((m) => m.shift.a) }, { name: "P", color: "#8b5cf6", values: v((m) => m.shift.p) }, { name: "Q", color: "#ec4899", values: v((m) => m.shift.q) }, { name: "OEE", color: "#2e7d32", values: v((m) => m.shift.oee) }]} empty="ยังไม่มีเครื่องที่เดินในกะนี้" />
      </div>
      <div className="lg:hidden">
        <BarList max={8} items={act.map((m) => ({ key: m.key, label: m.name, value: Number(pc(m.shift.oee).toFixed(1)), color: TONE_COLOR[toneOf(m.shift.oee)], sub: "OEE %" }))} empty="ยังไม่มีเครื่องที่เดินในกะนี้" />
      </div>
    </Panel>
  );
});
