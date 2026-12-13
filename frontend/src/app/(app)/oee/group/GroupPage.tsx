"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { memo, useMemo, useState, type ReactNode } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { Panel } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { Card, Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { hhmm, hms, lampOf, pc, pct1, reasonKey, stateColor, type GroupRes, type Machine } from "@/lib/oee";
import { Since } from "../_kit/clock";
import { Columns, Count, RankList, SERIES, toneColor, useFlash } from "../_kit/charts";
import { useOee } from "../_kit/useOee";
import { Bar, Denied, ErrorCard, LagBadgeLive, LiveProvider, OeeCount, OeeValue, PageSkeleton, ReasonBadges, ReasonChips, StaleGate, StateChip, StopLegend, Tabs, Timeline, useLiveData, useServerNow } from "../_kit/ui";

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
  const live = useLiveData();
  const gq = Number(sp.get("g"));
  // 0 = ALL machines (default view: every machine of the plant on one screen)
  const g = live.groups.length === 0 ? null : sp.get("g") && live.groups.some((x) => x.id === gq) ? gq : 0;
  const setG = (v: number) => router.replace(`${path}?g=${v}`, { scroll: false });

  const res = useOee<GroupRes>(g !== null ? `/oee/group/${g}` : null, { shift: "current" });
  const d = res.data;
  const stale = live.stale || !!res.error;
  const machines = useMemo(() => [...(d?.machines ?? [])].sort((a, b) => a.group - b.group || a.name.localeCompare(b.name)), [d]);
  const tabs = [{ v: 0, l: `ALL (${live.machines.length})` }, ...live.groups.map((x) => ({ v: x.id, l: `${x.name} (${live.machines.filter((m) => m.group === x.id).length})` }))];
  const w = useMemo(() => weigh(machines), [machines]);
  const [reason, setReason] = useState<string | null>(null);
  const shown = useMemo(() => (reason ? machines.filter((m) => reasonKey(m) === reason) : machines).slice().sort(byActivity), [machines, reason]);
  const srv = useServerNow();
  const nowMin = srv ? Math.floor(srv / 60000) * 60000 : 0; // minute grain: cards re-render once a minute, not every refresh

  if (!authLoading && ((me && !me.can.oee) || res.denied)) return <Denied />;
  const from = d ? Date.parse(d.from) : 0, to = d ? Date.parse(d.to) : 0;

  return (
    <>
      <PageBody>
        <PageHeader icon="/icons/Capacity.png" title="OEE • GROUP MONITOR" subtitle={<span className="flex flex-wrap items-center gap-x-3">{d ? `กะ ${hhmm(d.from)} – ${hhmm(d.to)}` : "กำลังโหลด…"}<LagBadgeLive /></span>} />
        <Card clip={false} bodyClass="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
          {tabs.length > 0 && g !== null && <Tabs value={g} onChange={setG} options={tabs} label="GROUP" />}
          {d && machines.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold" aria-label="GROUP SUMMARY">
              {([["A", w.A], ["P", w.P], ["Q", w.Q], ["OEE", w.OEE]] as const).map(([k, v]) => (
                <span key={k} className="rounded-full bg-surface-2 px-3 py-1">{k} {k === "OEE" ? <OeeValue v={v} /> : pct1(v)}</span>
              ))}
            </div>
          )}
        </Card>

        <StaleGate error={!!res.error && !!d} />
        {d && machines.length > 0 && <ReasonChips ms={machines} active={reason} onPick={setReason} />}
        {res.error && !d && <ErrorCard message={res.error} onRetry={res.retry} busy={res.busy} />}

        {!d ? (
          !res.error && <PageSkeleton kpis={0} panels={0} cards={8} />
        ) : machines.length === 0 ? (
          <Card bodyClass="p-8"><Empty>ยังไม่มีเครื่องในกลุ่มนี้</Empty></Card>
        ) : (
          <div className={`grid gap-4 transition-opacity duration-300 ${res.busy ? "opacity-60" : ""}`}>
            <Reveal i={0} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {shown.map((m) => (
                <motion.div key={m.key} layout="position" initial={false} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className={m.state === "IDLE" && !m.job ? "self-start" : "h-full"}><MachineCard m={m} stale={stale} now={nowMin} /></motion.div>
              ))}
            </Reveal>
            <Reveal i={1} className="oee-up"><TimelineRows machines={machines} from={from} to={to} /></Reveal>
            <Reveal i={2} className="oee-up"><CompareChart machines={machines} /></Reveal>
          </div>
        )}
      </PageBody>
    </>
  );
}

type CardP = { m: Machine; stale: boolean; now: number };
const eq = ({ m: a, stale: sa, now: na }: CardP, { m: b, stale: sb, now: nb }: CardP) =>
  sa === sb && na === nb && (a === b || (a.key === b.key && a.state === b.state && a.lastCode === b.lastCode && a.since === b.since && a.operator === b.operator && a.noJob === b.noJob && a.reason?.code === b.reason?.code &&
    JSON.stringify(a.shift) === JSON.stringify(b.shift) && JSON.stringify(a.job) === JSON.stringify(b.job) && JSON.stringify(a.hourly) === JSON.stringify(b.hourly) && JSON.stringify(a.fis) === JSON.stringify(b.fis)));

const HOUR = 3600000;
const RANK = { RUN: 0, STOP: 1, IDLE: 2 } as const;
/** RUN first, then STOP, then IDLE; with a W/O before none; more shift pieces first; then name */
const byActivity = (a: Machine, b: Machine) => RANK[a.state] - RANK[b.state] || Number(!a.job) - Number(!b.job) || b.shift.pcs - a.shift.pcs || a.name.localeCompare(b.name);

/** tiny hourly PLAN (outline) vs ACTUAL (solid) bars; current hour has a tinted column */
const MiniHourly = memo(function MiniHourly({ hourly, now }: { hourly: Machine["hourly"]; now: number }) {
  const n = hourly.length;
  if (!n) return null;
  const max = Math.max(1, ...hourly.map((h) => Math.max(h.plan, h.actual)));
  const W = 10, G = 2, H = 48;
  return (
    <svg viewBox={`0 0 ${n * (W + G) - G} ${H}`} preserveAspectRatio="none" className="h-12 w-full" role="img" aria-label="HOURLY PLAN / ACTUAL">
      {hourly.map((h, i) => {
        const end = Date.parse(h.end), reached = end - HOUR <= now, cur = reached && now < end;
        const x = i * (W + G), ph = (h.plan / max) * (H - 2), ah = (h.actual / max) * (H - 2);
        return (
          <g key={h.end}>
            {cur && <rect x={x - 1} y={0} width={W + 2} height={H} rx={2} fill="#2563eb" opacity={0.12} />}
            {reached && ah > 0 && <rect x={x} y={H - ah} width={W} height={ah} rx={1} fill={h.actual >= h.plan ? "#0ea5e9" : "#ef5b6b"} />}
            {h.plan > 0 && <rect x={x + 0.5} y={H - ph} width={W - 1} height={ph} rx={1} fill="none" stroke="#64748b" strokeWidth={1} strokeDasharray={reached ? undefined : "2 2"} vectorEffect="non-scaling-stroke" opacity={0.7} />}
          </g>
        );
      })}
    </svg>
  );
});

const Cell = ({ k, children, col }: { k: string; children: ReactNode; col?: string }) => (
  <div className="rounded-lg bg-surface-2 px-1 py-1"><div className="text-[9px] font-extrabold uppercase text-ink-soft">{k}</div><div className="text-sm font-extrabold tabular-nums" style={col ? { color: col } : undefined}>{children}</div></div>
);

const MachineCard = memo(function MachineCard({ m, stale, now }: CardP) {
  const fl = useFlash<HTMLAnchorElement>(`${m.state}|${m.reason?.code}|${m.job?.order}|${m.shift.pcs}`);
  const c = stateColor(m);
  const idle = m.state === "IDLE";
  const j = m.job;
  const known = j?.target != null && j.actual != null;
  const diff = known ? j.actual! - j.target! : 0;
  const offline = !!(m.offline || m.fis?.offline);
  const lamp = lampOf(m.shift.oee);
  const tone = (d: number) => (d >= 0 ? "#0ea5e9" : "var(--danger)");
  const href = `/oee/machine?m=${encodeURIComponent(m.key)}`;
  const disc = offline && <span className="rounded-full bg-[#ff0310] px-2 py-0.5 text-[9px] font-extrabold text-white">DISCONNECT</span>;
  if (idle && !j) {
    return (
      <Link ref={fl} href={href} aria-label={`${m.name} ${m.state}`} className="relative flex items-center gap-2 overflow-hidden rounded-xl border border-[#e2e4f0] bg-surface py-2 pl-4 pr-3 opacity-70 transition-[opacity,translate] duration-300 hover:-translate-y-0.5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: c }} aria-hidden />
        <b className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">{m.name}</b>
        {disc}
        <StateChip state={m.state} stale={stale} />
      </Link>
    );
  }
  // shift plan so far = sum of the hours already started
  const plan = m.hourly.reduce((x, h) => (Date.parse(h.end) - HOUR <= now ? x + h.plan : x), 0);
  const ng = m.shift.ng;
  const stopSec = m.fis?.totalStopSec;
  return (
    <Link ref={fl} href={href} aria-label={`${m.name} ${m.state}`} className={`group relative flex h-full min-h-[11rem] flex-col gap-2 overflow-hidden rounded-2xl border border-[#e2e4f0] bg-surface p-4 pl-5 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-22px_rgb(37_99_235/0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${idle ? "opacity-60" : ""}`}>
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: c }} aria-hidden />
      <div className="flex items-center gap-2">
        <b className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">{m.name}</b>
        {disc}
        <StateChip state={m.state} stale={stale} />
      </div>
      <div className="min-w-0 text-xs font-semibold text-ink-soft">
        {j ? (<>
          <div className="truncate"><b className="font-extrabold text-ink">W/O</b> {j.order}</div>
          <div className="truncate">{j.partNo}{j.partName ? ` · ${j.partName}` : ""}</div>
        </>) : "ไม่มีงาน"}
      </div>
      {j && (
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <Cell k="TARGET">{j.target != null ? <Count value={j.target} /> : "-"}</Cell>
          <Cell k="ACTUAL">{j.actual != null ? <Count value={j.actual} /> : "-"}</Cell>
          <Cell k="DIFF" col={known ? tone(diff) : undefined}>{known ? <Count value={diff} fmt="signed" /> : "-"}</Cell>
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <Cell k="SHIFT PLAN"><Count value={plan} /></Cell>
        <Cell k="SHIFT ACTUAL"><Count value={m.shift.pcs} /></Cell>
        <Cell k="SHIFT DIFF" col={tone(m.shift.pcs - plan)}><Count value={m.shift.pcs - plan} fmt="signed" /></Cell>
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <Cell k="OK / FG"><Count value={m.shift.pcs - ng} /></Cell>
        <Cell k="NG" col={ng > 0 ? "var(--danger)" : undefined}><Count value={ng} /></Cell>
        <Cell k="STOP TIME">{stopSec != null ? hms(stopSec) : "-"}</Cell>
      </div>
      <MiniHourly hourly={m.hourly} now={now} />
      <ReasonBadges m={m} />
      {m.state === "STOP" && (
        <div className="text-xs font-extrabold" style={{ color: c }}>หยุด <Since since={m.since} /></div>
      )}
      <div className="mt-auto flex items-end gap-3">
        <div className="text-2xl font-extrabold leading-none" style={{ color: lamp.ink }}><OeeCount v={m.shift.oee} /></div>
        <div className="grid flex-1 gap-1 text-[9px] font-extrabold text-ink-soft">
          {([["A", m.shift.a, "#2563eb"], ["P", Math.min(1, m.shift.p), "#8b5cf6"], ["Q", m.shift.q, SERIES.q]] as const).map(([k, v, col]) => (
            <span key={k} className="grid grid-cols-[10px_1fr] items-center gap-1">{k}<Bar v={v} color={col} h={6} /></span>
          ))}
        </div>
      </div>
    </Link>
  );
}, eq);

const TimelineRows = memo(function TimelineRows({ machines, from, to }: { machines: Machine[]; from: number; to: number }) {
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
          <Timeline segs={m.timeline ?? []} from={from} to={to} showNow axis={false} height={20} />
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
        <Columns fmt={(x) => `${x.toFixed(1)}%`} labels={act.map((m) => m.name)} series={[{ name: "A", color: "#2563eb", values: v((m) => m.shift.a) }, { name: "P", color: "#8b5cf6", values: v((m) => m.shift.p) }, { name: "Q", color: SERIES.q, values: v((m) => m.shift.q) }, { name: "OEE", color: "#0e9aa7", values: v((m) => m.shift.oee) }]} empty="ยังไม่มีเครื่องที่เดินในกะนี้" />
      </div>
      <div className="lg:hidden">
        <RankList percent max={8} items={act.map((m) => ({ key: m.key, label: m.name, value: Number(pc(m.shift.oee).toFixed(1)), text: pct1(m.shift.oee), color: toneColor(m.shift.oee) }))} empty="ยังไม่มีเครื่องที่เดินในกะนี้" />
      </div>
    </Panel>
  );
});
