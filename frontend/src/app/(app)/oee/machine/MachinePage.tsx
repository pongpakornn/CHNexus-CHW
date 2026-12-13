"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { memo, useMemo } from "react";
import { BarList, Columns, Donut, Reveal } from "@/app/(app)/cims/stock-intel/IntelCharts";
import { Panel, TH, type PanelTable } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { DateField } from "@/components/forms/DateField";
import { Card, Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { currentShift, hhmm, hm, hms, nf, pc, shiftWindow, stateColor, stopOf, type Job, type Machine, type MachineRes } from "@/lib/oee";
import { ClockCtx, Since } from "../_kit/clock";
import { useOee, useOnline } from "../_kit/useOee";
import { Bar, Denied, ErrorCard, isStale, LagBadgeLive, LiveProvider, PageSkeleton, Ring, StateChip, StaleGate, StopLegend, Tabs, Timeline, useLiveData } from "../_kit/ui";

const IC = "/images/dashboard/chart.png";
const SHIFTS = [{ v: "1", l: "DAY 08-20" }, { v: "2", l: "NIGHT 20-08" }];
const tbl = (head: string[], rows: PanelTable["rows"]): PanelTable => ({ head, rows });
const hourLabel = (end: string) => String((Number(end.replace("T", " ").slice(11, 13)) + 23) % 24).padStart(2, "0");

// 🏭 OEE › MACHINE RESULT: one machine, one shift (live while the shift is current, history otherwise)
export default function MachinePage() {
  return (
    <LiveProvider>
      <Inner />
    </LiveProvider>
  );
}

function Inner() {
  const { me, loading: authLoading } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const { data: live, at, error: liveErr } = useLiveData();
  const online = useOnline();

  const cur = currentShift();
  const m = sp.get("m") ?? "";
  const date = sp.get("date") || cur.date;
  const shift = (sp.get("shift") === "2" ? 2 : sp.get("shift") === "1" ? 1 : cur.shift) as 1 | 2;
  const isCur = date === cur.date && shift === cur.shift;
  const setQ = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) n.set(k, v);
      else n.delete(k);
    }
    router.replace(`${path}?${n}`, { scroll: false });
  };

  const det = useOee<MachineRes>(m ? `/oee/machine/${encodeURIComponent(m)}` : null, { date, shift }, { live: isCur });
  const d = det.data;
  const lm = live?.machines.find((x) => x.key === m) ?? null;
  const stale = isCur && isStale(live?.lagSec, !!det.error || !!liveErr, online);
  const clock = useMemo(() => ({ skew: live ? Date.parse(live.now) - at : 0, frozenAt: stale && live ? Date.parse(live.syncAt) : null }), [live, at, stale]);
  const options = useMemo(() => [...(live?.machines ?? [])].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name)).map((x) => ({ value: x.key, label: x.name, sub: live?.groups.find((g) => g.id === x.group)?.name ?? x.group })), [live]);

  if (!authLoading && ((me && !me.can.oee) || det.denied)) return <Denied />;

  const win = shiftWindow(date, shift);
  const nowMs = isCur && live ? Date.parse(live.now) : null;
  const hourly = d?.hourly ?? [];
  const curIdx = nowMs ? Math.max(0, hourly.findIndex((h) => Date.parse(h.end) > nowMs)) : null;

  return (
    <ClockCtx.Provider value={clock}>
      <PageBody>
        <PageHeader icon="/icons/64engine_motorFF.png" title="OEE • MACHINE RESULT" subtitle={<span className="flex flex-wrap items-center gap-x-3">{lm?.name ?? d?.machine.name ?? "เลือกเครื่อง"}<LagBadgeLive /></span>} />
        <Card clip={false} bodyClass="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
          <div className="w-56">
            <ComboBox value={m} onChange={(v) => setQ({ m: v || null })} ariaLabel="MACHINE" placeholder="MACHINE" options={options} />
          </div>
          <DateField label="DATE" value={date} onChange={(v) => setQ({ date: v || null })} />
          <Tabs value={String(shift) as "1" | "2"} onChange={(v) => setQ({ shift: v })} options={SHIFTS as { v: "1" | "2"; l: string }[]} label="SHIFT" />
          {!isCur && <span className="rounded-full bg-surface-2 px-3 py-1 text-[11px] font-extrabold text-ink-soft">ย้อนหลัง</span>}
        </Card>

        {isCur && <StaleGate error={!!det.error && !!d} />}
        {det.error && !d && <ErrorCard message={det.error} onRetry={det.retry} busy={det.busy} />}

        {!m ? (
          <Card bodyClass="p-8"><Empty>เลือกเครื่องเพื่อดูผลการผลิต</Empty></Card>
        ) : !d ? (
          !det.error && <PageSkeleton kpis={0} panels={4} />
        ) : (
          <div className={`grid gap-4 transition-opacity duration-300 ${det.busy ? "opacity-60" : ""}`}>
            <div className="grid items-start gap-4 lg:grid-cols-12">
              <Reveal i={0} className="lg:col-span-12"><Hero lm={isCur ? lm : null} d={d} stale={stale} /></Reveal>
              <Reveal i={1} className="lg:col-span-5"><JobCard job={isCur ? lm?.job ?? null : null} operator={isCur ? lm?.operator ?? null : null} past={!isCur} /></Reveal>
              <Reveal i={1} className="lg:col-span-7"><HourlyPanel hourly={hourly} curIdx={curIdx} /></Reveal>
              <Reveal i={0} className="lg:col-span-12"><TimelinePanel segs={d.timeline ?? []} from={win.from} to={win.to} nowMs={nowMs} /></Reveal>
              <Reveal i={0} className="lg:col-span-5"><StatePanel d={d} /></Reveal>
              <Reveal i={1} className="lg:col-span-7"><NgPanel ng={d.ng ?? []} /></Reveal>
              <Reveal i={0} className="lg:col-span-12"><JobsPanel jobs={d.jobs ?? []} /></Reveal>
            </div>
          </div>
        )}
      </PageBody>
    </ClockCtx.Provider>
  );
}

function Hero({ lm, d, stale }: { lm: Machine | null; d: MachineRes; stale: boolean }) {
  const name = lm?.name ?? d.machine.name;
  const k = d.kpi;
  const color = lm ? stateColor(lm) : "#94a3b8";
  return (
    <section className="relative overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface p-4 pl-6 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)]">
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} aria-hidden />
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex min-w-0 items-center gap-4">
          <span key={lm?.lastCode ?? "x"} className="oee-ring-pulse grid size-14 shrink-0 place-items-center rounded-full text-xl font-extrabold text-white" style={{ background: color, ["--pc" as string]: `${color}80` }} aria-hidden>{lm ? (lm.state === "RUN" ? "▶" : lm.state === "STOP" ? "■" : "–") : "–"}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-xl font-extrabold text-primary">{name}</h3>{lm && <StateChip state={lm.state} code={lm.lastCode} stale={stale} />}</div>
            {lm ? (
              <>
                <div className="text-3xl font-extrabold leading-tight text-ink sm:text-4xl"><Since since={lm.since} /></div>
                <div className="text-xs font-semibold text-ink-soft">ตั้งแต่ {hhmm(lm.since)} · {lm.lastName || stopOf(lm.lastCode).name}</div>
              </>
            ) : (
              <div className="text-xs font-semibold text-ink-soft">สรุปผลการผลิตของกะที่เลือก</div>
            )}
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-start gap-4">
          <Ring v={k.a} color="#2563eb" label="A" />
          <Ring v={Math.min(1, k.p)} color="#8b5cf6" label="P" sub={k.p > 1 ? "CT ผิด?" : undefined} />
          <Ring v={k.q} color="#ec4899" label="Q" />
          <Ring v={k.oee} color={pc(k.oee) >= 85 ? "#2e7d32" : pc(k.oee) >= 60 ? "#ef6c00" : "#c62828"} label="OEE" size={72} />
        </div>
      </div>
    </section>
  );
}

const Kv = ({ k, v, c }: { k: string; v: React.ReactNode; c?: string }) => (
  <div className="rounded-xl bg-surface-2 px-3 py-2">
    <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{k}</div>
    <div className="text-base font-extrabold tabular-nums" style={c ? { color: c } : undefined}>{v}</div>
  </div>
);

const JobCard = memo(function JobCard({ job, operator, past }: { job: Job | null; operator: string | null; past: boolean }) {
  const diff = job ? job.actual - job.target : 0;
  return (
    <Panel icon={IC} title="CURRENT JOB" subtitle={job ? `W/O ${job.order}` : undefined}>
      {!job ? (
        <div className="grid min-h-32 place-items-center text-sm font-semibold text-ink-soft">{past ? "ดูงานของกะนี้ได้ที่ตารางงานด้านล่าง" : "ไม่มีงานที่กำลังผลิต"}</div>
      ) : (
        <div className="grid gap-3">
          <div><div className="text-sm font-extrabold text-ink">{job.partNo}</div><div className="text-xs font-semibold text-ink-soft">{job.partName}</div></div>
          <div className="grid grid-cols-2 gap-2"><Kv k="CT (SEC)" v={job.ct} /><Kv k="OPERATOR" v={operator || "-"} /></div>
          <div className="grid grid-cols-3 gap-2">
            <Kv k="TARGET" v={nf(job.target)} /><Kv k="ACTUAL" v={nf(job.actual)} />
            <Kv k="DIFF" v={`${diff > 0 ? "+" : ""}${nf(diff)}`} c={diff >= 0 ? "var(--success)" : "var(--danger)"} />
          </div>
          <Bar v={job.target ? job.actual / job.target : 0} color={diff >= 0 ? "var(--success)" : "var(--accent)"} h={8} />
          <div className="text-xs font-bold text-ink-soft">REMAIN {job.actual >= job.target ? "0:00" : hm((job.target - job.actual) * job.ct)} ชม:นาที</div>
        </div>
      )}
    </Panel>
  );
});

const HourlyPanel = memo(function HourlyPanel({ hourly, curIdx }: { hourly: MachineRes["hourly"]; curIdx: number | null }) {
  const labels = hourly.map((h) => hourLabel(h.end));
  const actual = hourly.map((h, i) => (curIdx !== null && i > curIdx ? 0 : h.actual));
  return (
    <Panel icon={IC} title="HOURLY PLAN VS ACTUAL" subtitle="ชั่วโมงปัจจุบันถูกไฮไลต์ · ชั่วโมงที่ยังไม่ถึงแสดงเฉพาะแผน" table={tbl(["HOUR", "PLAN", "ACTUAL"], hourly.map((h, i) => [labels[i], h.plan, actual[i]]))}>
      <Columns labels={labels} active={curIdx} series={[{ name: "PLAN", color: "#c7d2fe", values: hourly.map((h) => h.plan) }, { name: "ACTUAL", color: "#2563eb", values: actual }]} empty="ยังไม่มีข้อมูลรายชั่วโมง" />
    </Panel>
  );
});

const TimelinePanel = memo(function TimelinePanel({ segs, from, to, nowMs }: { segs: MachineRes["timeline"]; from: number; to: number; nowMs: number | null }) {
  const rows = segs.map((s) => [hhmm(s.from), hhmm(s.to), stopOf(s.code).name, hms((Date.parse(s.to) - Date.parse(s.from)) / 1000)]);
  return (
    <Panel icon={IC} title="SHIFT TIMELINE" subtitle="สถานะเครื่องตลอดกะ (ไฮไลต์ตามสาเหตุ) · เส้นดำ = ตอนนี้" bodyClass="grid gap-3 p-4" table={tbl(["FROM", "TO", "STATE", "TIME"], rows)}>
      <Timeline segs={segs} from={from} to={to} nowMs={nowMs} />
      <StopLegend codes={segs.map((s) => s.code)} />
    </Panel>
  );
});

const StatePanel = memo(function StatePanel({ d }: { d: MachineRes }) {
  const st = d.states ?? [];
  return (
    <Panel icon={IC} title="TIME BY STATE" subtitle={`เวลาตามสถานะ · แผนการเดิน ${hm(d.kpi.plannedSec)} ชม:นาที`} table={tbl(["STATE", "TIME"], st.map((s) => [s.name || stopOf(s.code).name, hms(s.sec)]))}>
      <Donut title="SEC" slices={st.map((s) => ({ key: String(s.code), label: s.name || stopOf(s.code).name, value: s.sec, color: stopOf(s.code).color }))} />
    </Panel>
  );
});

const NgPanel = memo(function NgPanel({ ng }: { ng: MachineRes["ng"] }) {
  return (
    <Panel icon={IC} title="NG IN THIS SHIFT" subtitle="ของเสียแยกสาเหตุ" table={tbl(["REASON", "PCS"], ng.map((x) => [x.name, x.qty]))}>
      <BarList max={6} items={[...ng].sort((a, b) => b.qty - a.qty).map((x, i) => ({ key: String(x.code), label: x.name, value: x.qty, color: ["#c62828", "#ef6c00", "#6750a4", "#0e7490", "#d4a017", "#475569"][i % 6], sub: "NG PCS" }))} empty="ไม่มี NG ในกะนี้" />
    </Panel>
  );
});

const JobsPanel = memo(function JobsPanel({ jobs }: { jobs: MachineRes["jobs"] }) {
  return (
    <Panel icon={IC} title="JOBS IN THIS SHIFT" subtitle="งานที่ผลิตในกะ" bodyClass="p-0">
      {!jobs.length ? (
        <div className="grid min-h-24 place-items-center text-sm font-semibold text-ink-soft">ไม่มีงานในกะนี้</div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] border-collapse text-sm tabular-nums">
              <thead><tr>{["W/O", "PART", "CT", "TARGET", "ACTUAL", "NG", "START", "END"].map((h, i) => <th key={h} className={`${TH} ${i > 1 && i < 6 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
              <tbody>
                {jobs.map((j, i) => (
                  <tr key={`${j.order}-${i}`} className="border-b border-line/50 hover:bg-[#e8f0ff]">
                    <td className="px-3 py-2 font-bold">{j.order}</td><td className="px-3 py-2">{j.partNo}<div className="text-[11px] text-ink-soft">{j.partName}</div></td>
                    <td className="px-3 py-2 text-right">{j.ct}</td><td className="px-3 py-2 text-right">{nf(j.target)}</td><td className="px-3 py-2 text-right">{nf(j.actual)}</td><td className="px-3 py-2 text-right">{nf(j.ng)}</td>
                    <td className="px-3 py-2">{hhmm(j.start)}</td><td className="px-3 py-2">{j.end ? hhmm(j.end) : "กำลังผลิต"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-2 p-3 md:hidden">
            {jobs.map((j, i) => (
              <li key={`${j.order}-${i}`} className="rounded-xl border border-line/60 p-3 text-xs font-semibold">
                <div className="flex justify-between"><b className="text-sm">W/O {j.order}</b><span className="text-ink-soft">{hhmm(j.start)}–{j.end ? hhmm(j.end) : "…"}</span></div>
                <div className="text-ink-soft">{j.partNo} · {j.partName}</div>
                <div>TARGET {nf(j.target)} · ACTUAL {nf(j.actual)} · NG {nf(j.ng)} · CT {j.ct}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
});

