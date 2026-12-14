"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { Panel } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { Card, Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { hhmm, hms, lampOf, pc, pct1, reasonKey, stateColor, type GroupRes, type Machine } from "@/lib/oee";
import { Since } from "../_kit/clock";
import { Columns, Count, RankList, SERIES, toneColor, useFlash } from "../_kit/charts";
import { useOee } from "../_kit/useOee";
import { AlertSettingsButton } from "../_kit/AlertSettings";
import { Bar, Denied, ErrorCard, LagBadgeLive, LiveProvider, OeeCount, OeeValue, PageSkeleton, ReasonBadges, ReasonChips, Ring, StaleGate, StateChip, StopLegend, Tabs, Timeline, useLiveData, useServerNow } from "../_kit/ui";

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
        <PageHeader
          icon="/icons/Capacity.png"
          title="OEE • GROUP MONITOR"
          subtitle={<span className="flex flex-wrap items-center gap-x-3">{d ? `กะ ${hhmm(d.from)} – ${hhmm(d.to)} · Real-time Overall Equipment Effectiveness` : "กำลังโหลด…"}<LagBadgeLive /></span>}
          actions={<div className="flex flex-wrap items-center gap-3"><AlertSettingsButton /><LiveClock srv={srv} stale={stale} /></div>}
        />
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
            <Reveal i={0} className="oee-up"><GroupHero w={w} /></Reveal>
            <Reveal i={1} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {shown.map((m) => (
                <motion.div key={m.key} layout="position" initial={false} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className={m.state === "IDLE" && !m.job ? "self-start" : "h-full"}><MachineCard m={m} stale={stale} now={nowMin} /></motion.div>
              ))}
            </Reveal>
            <Reveal i={2} className="oee-up"><TimelineRows machines={machines} from={from} to={to} /></Reveal>
            <Reveal i={3} className="oee-up"><CompareChart machines={machines} /></Reveal>
          </div>
        )}
      </PageBody>
    </>
  );
}

/** LIVE + server clock; ticks every second from the last server time (only this chip re-renders) */
function LiveClock({ srv, stale }: { srv: number | null; stale: boolean }) {
  const [ms, setMs] = useState<number | null>(null);
  const off = useRef<number | null>(null);
  useEffect(() => { off.current = srv ? srv - Date.now() : null; }, [srv]);
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setMs(off.current === null ? null : Date.now() + off.current); }, 1000);
    return () => clearInterval(t);
  }, []);
  const t = ms !== null ? new Date(ms) : null;
  const z = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line/70 bg-surface px-3.5 py-1.5 text-sm font-extrabold shadow-sm">
      <span className={`size-2.5 rounded-full ${stale ? "bg-[#f59e0b]" : "bg-[#00c853]"}`} aria-hidden />
      <span className={stale ? "text-[#b45309]" : "text-[#0b7a01]"}>{stale ? "DELAY" : "LIVE"}</span>
      <span className="tabular-nums text-ink">{t ? `${z(t.getHours())}:${z(t.getMinutes())}:${z(t.getSeconds())}` : "--:--:--"}</span>
    </span>
  );
}

const ICONS = {
  A: <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
  P: <path d="M12 14l4-4M3.5 17a9 9 0 1 1 17 0" />,
  Q: <path d="M8 12.5l2.5 2.5L16 9.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
};

/** group OEE ring + A / P / Q tiles + factory picture (same numbers as the summary chips) */
const GroupHero = memo(function GroupHero({ w }: { w: ReturnType<typeof weigh> }) {
  const tiles = [["A", "AVAILABILITY", w.A, "#2563eb"], ["P", "PERFORMANCE", Math.min(1, w.P), "#8b5cf6"], ["Q", "QUALITY", w.Q, "#0b9e01"]] as const;
  return (
    <section className="relative grid items-center gap-4 overflow-hidden rounded-2xl border border-[#e2e4f0] bg-surface p-4 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] sm:grid-cols-[auto_1fr] lg:grid-cols-[auto_1fr_minmax(0,300px)]">
      <div className="justify-self-center px-2"><Ring v={w.OEE} color={lampOf(w.OEE).fill} size={128} label="GROUP OEE" /></div>
      <div className="grid grid-cols-1 divide-line/60 sm:grid-cols-3 sm:divide-x">
        {tiles.map(([k, label, v, col]) => (
          <div key={k} className="flex items-center gap-3 px-4 py-2">
            <span className="grid size-11 shrink-0 place-items-center rounded-full text-white shadow-md" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${col} 70%, white), ${col})` }}>
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[k]}</svg>
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">{label}</div>
              <div className="text-3xl font-extrabold leading-tight tabular-nums text-ink"><Count value={pc(v)} fmt="pct" /></div>
            </div>
          </div>
        ))}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/oee/factory.webp" alt="" width={720} height={260} className="hidden w-full max-w-[300px] justify-self-end object-contain opacity-90 lg:block" />
    </section>
  );
});

type CardP = { m: Machine; stale: boolean; now: number };
const eq = ({ m: a, stale: sa, now: na }: CardP, { m: b, stale: sb, now: nb }: CardP) =>
  sa === sb && na === nb && (a === b || (a.key === b.key && a.state === b.state && a.lastCode === b.lastCode && a.since === b.since && a.operator === b.operator && a.noJob === b.noJob && a.reason?.code === b.reason?.code && a.offline === b.offline &&
    JSON.stringify(a.shift) === JSON.stringify(b.shift) && JSON.stringify(a.job) === JSON.stringify(b.job) && JSON.stringify(a.hourly) === JSON.stringify(b.hourly) && JSON.stringify(a.fis) === JSON.stringify(b.fis)));

const HOUR = 3600000;
const RANK = { RUN: 0, STOP: 1, IDLE: 2 } as const;
/** RUN first, then STOP, then IDLE; with a W/O before none; more shift pieces first; then name */
const byActivity = (a: Machine, b: Machine) => RANK[a.state] - RANK[b.state] || Number(!a.job) - Number(!b.job) || b.shift.pcs - a.shift.pcs || a.name.localeCompare(b.name);

/** tiny FORECAST / ORDER style chart: ACTUAL = blue gradient bars, R.PLAN = navy line + dots; hover shows the hour */
const MiniHourly = memo(function MiniHourly({ hourly, now, id }: { hourly: Machine["hourly"]; now: number; id: string }) {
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
    <div className="relative h-12 min-w-0 max-w-[9rem] flex-1" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${n * W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" role="img" aria-label="HOURLY R.PLAN / ACTUAL">
        <defs>
          <linearGradient id={`mh-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4f8dff" /><stop offset="1" stopColor="#1b3fae" /></linearGradient>
        </defs>
        {hourly.map((hh, i) => {
          const reached = pts[i].end - HOUR <= now, cur = reached && now < pts[i].end;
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
        <span key={i} className="pointer-events-none absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#0a1f5c]" style={{ left: `${(p.x / (n * W)) * 100}%`, top: `${(p.y / H) * 100}%`, opacity: p.end - HOUR <= now ? 1 : 0.35 }} aria-hidden />
      ))}
      {h && tip !== null && (
        <span className="pointer-events-none absolute bottom-full z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#0a1f5c] px-2 py-1 text-[10px] font-bold leading-tight text-[#f3f7ff] shadow-lg" style={{ left: `${((tip + 0.5) / n) * 100}%` }}>
          <b className="block text-[#9cc4ff]">{lbl(h.end) === "00" ? "23" : String(Number(lbl(h.end)) - 1).padStart(2, "0")}:00 – {lbl(h.end)}:00</b>
          R.PLAN {h.plan.toLocaleString("en-US")} · ACTUAL <b className={h.actual >= h.plan ? "text-[#3fe3ae]" : "text-[#ff8aa0]"}>{pts[tip].end - HOUR <= now ? h.actual.toLocaleString("en-US") : "-"}</b>
        </span>
      )}
    </div>
  );
});

const Num = ({ k, children, col }: { k: string; children: ReactNode; col?: string }) => (
  <div className="min-w-0 text-center"><div className="text-[9px] font-extrabold uppercase tracking-wide text-ink-soft">{k}</div><div className="truncate text-[15px] font-extrabold leading-tight tabular-nums text-ink" style={col ? { color: col } : undefined}>{children}</div></div>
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
    <Link ref={fl} href={href} aria-label={`${m.name} ${m.state}`} className={`group relative flex h-full flex-col gap-3 overflow-hidden rounded-2xl border border-[#e2e4f0] bg-gradient-to-b from-[#f7f9ff] to-surface p-4 pl-5 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-22px_rgb(37_99_235/0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${idle ? "opacity-75" : ""}`}>
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: c }} aria-hidden />
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/oee/press.webp" alt="" width={200} height={205} loading="lazy" className={`size-16 shrink-0 object-contain drop-shadow-md ${idle ? "grayscale-[60%]" : ""}`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <b className="min-w-0 flex-1 truncate text-[15px] font-extrabold text-ink">{m.name}</b>
            {disc}
            <StateChip state={m.state} stale={stale} />
          </div>
          <div className="truncate text-xs font-semibold text-ink-soft">{j ? <><b className="font-extrabold text-ink">W/O</b> {j.order}</> : "ไม่มีงาน"}</div>
          {j && <div className="truncate text-[11px] text-ink-soft">{j.partNo}{j.partName ? ` · ${j.partName}` : ""}</div>}
          <div className="mt-1.5 flex items-end justify-between gap-3">
            <div className="flex shrink-0 items-baseline gap-1 whitespace-nowrap leading-none"><span className="text-2xl font-extrabold" style={{ color: lamp.ink }}><OeeCount v={m.shift.oee} /></span><span className="text-xs font-extrabold text-ink-soft">OEE</span></div>
            <MiniHourly hourly={m.hourly} now={now} id={m.key} />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-x-2 gap-y-2.5 rounded-xl bg-surface-2/70 px-2 py-2.5">
        {j ? (<>
          <Num k="TARGET">{j.target != null ? <Count value={j.target} /> : "-"}</Num>
          <Num k="ACTUAL">{j.actual != null ? <Count value={j.actual} /> : "-"}</Num>
          <Num k="DIFF" col={known ? tone(diff) : undefined}>{known ? <Count value={diff} fmt="signed" /> : "-"}</Num>
        </>) : null}
        <Num k="SHIFT PLAN"><Count value={plan} /></Num>
        <Num k="SHIFT ACTUAL"><Count value={m.shift.pcs} /></Num>
        <Num k="SHIFT DIFF" col={tone(m.shift.pcs - plan)}><Count value={m.shift.pcs - plan} fmt="signed" /></Num>
        <Num k="OK / FG"><Count value={m.shift.pcs - ng} /></Num>
        <Num k="NG" col={ng > 0 ? "var(--danger)" : undefined}><Count value={ng} /></Num>
        <Num k="STOP TIME">{stopSec != null ? hms(stopSec) : "-"}</Num>
      </div>
      <div className="mt-auto flex items-end gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <ReasonBadges m={m} />
          {m.state === "STOP" && <div className="text-xs font-extrabold" style={{ color: c }}>หยุด <Since since={m.since} /></div>}
        </div>
        <div className="grid w-[45%] shrink-0 gap-1 text-[9px] font-extrabold text-ink-soft">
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
