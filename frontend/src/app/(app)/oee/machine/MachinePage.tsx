"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { memo, useMemo } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { Panel, TH, type PanelTable } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { DateField } from "@/components/forms/DateField";
import { Card, Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { currentShift, hhmm, hm, hms, isOffline, nf, pc, reasonLabel, shiftWindow, stateColor, stopOf, type CtSrc, type Fis, type Job, type Machine, type MachineRes } from "@/lib/oee";
import { MonthChart, type MonthPoint } from "@/components/charts/Charts";
import { Since } from "../_kit/clock";
import { BAD, Count, Donut, FlashNum, RankList, SERIES } from "../_kit/charts";
import { useOee } from "../_kit/useOee";
import { PartImg } from "../_kit/PartImg";
import { Bar, Denied, ErrorCard, LagBadgeLive, LiveProvider, PageSkeleton, ReasonBadges, Ring, StateChip, StaleGate, StopLegend, Tabs, Timeline, UpdatedAt, useLiveData, useServerNow } from "../_kit/ui";

const IC = "/images/dashboard/chart.png";
const SHIFTS = [{ v: "1", l: "DAY 08-20" }, { v: "2", l: "NIGHT 20-08" }];
const tbl = (head: string[], rows: PanelTable["rows"]): PanelTable => ({ head, rows });
const hourLabel = (end: string) => String((Number(end.replace("T", " ").slice(11, 13)) + 23) % 24).padStart(2, "0");

// 🏭 OEE › MACHINE RESULT: one machine, one shift (live while the shift is current, history otherwise)
// status light in the MACHINE picker (live): green = running, red = stopped, white = no job (shared ComboBox takes text only, so a colour emoji)
const LIGHT: Record<string, string> = { RUN: "🟢", STOP: "🔴", IDLE: "⚪" }; // offline (FiSMaC DISCONNECT) = ⚫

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
  const live = useLiveData();

  const cur = currentShift();
  // no machine in the URL: open on a running one (else the first non-idle) instead of an empty page
  const m = sp.get("m") || (live.machines.find((x) => x.state === "RUN") ?? live.machines.find((x) => x.state !== "IDLE") ?? live.machines[0])?.key || "";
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
  const lm = live.machines.find((x) => x.key === m) ?? (isCur ? det.data?.live ?? null : null);
  const stale = isCur && (live.stale || !!det.error);
  const options = useMemo(() => [...live.machines].sort((a, b) => a.group - b.group || a.name.localeCompare(b.name)).map((x) => ({ value: x.key, label: `${isOffline(x) ? "⚫" : LIGHT[x.state] ?? LIGHT.IDLE} ${x.name}`, sub: `${live.groups.find((g) => g.id === x.group)?.name ?? String(x.group)} · ${x.state === "RUN" ? "เดินเครื่อง" : reasonLabel(x)}` })), [live]);

  if (!authLoading && ((me && !me.can.oee) || det.denied)) return <Denied />;

  const win = shiftWindow(date, shift);
  const hourly = d?.hourly ?? [];

  return (
    <>
      <PageBody>
        <PageHeader icon="/icons/64engine_motorFF.png" title="OEE • MACHINE RESULT" subtitle={<span className="flex flex-wrap items-center gap-x-3">{lm?.name ?? d?.machine.name ?? "เลือกเครื่อง"}<LagBadgeLive /></span>} />
        <Card clip={false} className="relative z-30" bodyClass="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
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
              <Reveal i={0} className="oee-up lg:col-span-12"><Hero lm={isCur ? lm : null} d={d} stale={stale} /></Reveal>
              <Reveal i={1} className="oee-up lg:col-span-12"><OutputPanel d={d} isCur={isCur} fis={isCur ? lm?.fis ?? null : null} /></Reveal>
              <Reveal i={1} className="oee-up lg:col-span-12"><TimelinePanel segs={d.timeline ?? []} hourly={hourly} from={win.from} to={win.to} showNow={isCur} /></Reveal>
              <Reveal i={1} className="oee-up lg:col-span-5"><JobCard wo={d.wo ?? null} job={isCur ? lm?.job ?? null : null} operator={isCur ? lm?.operator ?? null : null} past={!isCur} shiftPcs={d.jobs?.find((j) => j.order === d.wo?.order)?.pcs ?? null} /></Reveal>
              <Reveal i={1} className="oee-up lg:col-span-7"><HourlyPanel hourly={hourly} breaks={d.breaks ?? []} isCur={isCur} /></Reveal>
              {isCur && lm && <Reveal i={1} className="oee-up lg:col-span-12"><StopPanel lm={lm} /></Reveal>}
              <Reveal i={0} className="oee-up lg:col-span-5"><StatePanel d={d} /></Reveal>
              <Reveal i={1} className="oee-up lg:col-span-7"><NgPanel ng={d.ng ?? []} /></Reveal>
              <Reveal i={0} className="oee-up lg:col-span-12"><JobsPanel jobs={d.jobs ?? []} /></Reveal>
            </div>
          </div>
        )}
      </PageBody>
    </>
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
          <span key={lm?.state ?? "x"} className="oee-ring-pulse grid size-14 shrink-0 place-items-center rounded-full text-xl font-extrabold text-white" style={{ background: color, ["--pc" as string]: `${color}80` }} aria-hidden>{lm ? (lm.state === "RUN" ? "▶" : lm.state === "STOP" ? "■" : "–") : "–"}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-xl font-extrabold text-primary">{name}</h3>{lm && <StateChip state={lm.state} stale={stale} />}{lm && <ReasonBadges m={lm} />}{lm && <BreakNow breaks={d.breaks ?? []} />}</div>
            {lm ? (
              <>
                <div className="text-3xl font-extrabold leading-tight text-ink sm:text-4xl"><Since since={lm.since} /></div>
                <div className="text-xs font-semibold text-ink-soft">
                  {isOffline(lm) ? <b className="text-[#d1000c]">ขาดการเชื่อมต่อ FiSMaC ตั้งแต่ {hhmm(lm.since)} · ตัวเลขเป็นค่าล่าสุดก่อนหลุด</b> : lm.src === "FISMAC" ? <>สถานะนี้เริ่ม {hhmm(lm.since)} · สดจาก FiSMaC</> : <>ตั้งแต่ {hhmm(lm.since)} · สถานะก่อนหน้า: {lm.lastName || stopOf(lm.lastCode).name}</>}
                </div>
                <UpdatedAt upAt={lm.upAt} />
              </>
            ) : (
              <div className="text-xs font-semibold text-ink-soft">สรุปผลการผลิตของกะที่เลือก</div>
            )}
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-start gap-4">
          <Ring v={k.a} color="#2563eb" label="A" />
          <Ring v={Math.min(1, k.p)} color="#8b5cf6" label="P" sub={k.p > 1 ? "CT ผิด?" : undefined} />
          <Ring v={k.q} color={SERIES.q} label="Q" />
          <Ring v={k.oee} color={pc(k.oee) >= 85 ? "#0ea5e9" : pc(k.oee) >= 60 ? "#f59e0b" : "#ef5b6b"} label="OEE" size={72} />
        </div>
      </div>
    </section>
  );
}

/** where the CT behind P comes from (MASTER = Machine Products of CHR-Nexus) */
const CtTag = ({ src }: { src?: CtSrc }) =>
  src ? (
    <span className={`ml-1 align-middle text-[9px] font-extrabold tracking-wide ${src === "NEXUS" ? "text-accent" : "text-ink-soft"}`} title={src === "NEXUS" ? "CT + ชิ้นต่อครั้ง จาก MASTER DATA › MACHINE PRODUCTS" : "ยังไม่มี CT ใน MACHINE PRODUCTS: ใช้ CT ของ FiSMaC"}>
      CT · {src === "NEXUS" ? "MASTER" : "FISMAC"}
    </span>
  ) : null;

const Kv = ({ k, v, c }: { k: string; v: React.ReactNode; c?: string }) => (
  <div className="rounded-xl bg-surface-2 px-3 py-2">
    <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{k}</div>
    <div className="text-base font-extrabold tabular-nums" style={c ? { color: c } : undefined}>{v}</div>
  </div>
);

const dmy = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : "-");
const tms = (iso: string | null | undefined) => (iso ? iso.slice(11, 19) : "-");
const Tag = ({ t }: { t: string | null | undefined }) => (t ? <span className="ml-1 rounded bg-surface px-1 py-px text-[9px] font-extrabold text-ink-soft">{t}</span> : null);

// WORK ORDER: what is being made now (FiSMaC screen "Job Order" block). wo = details (FiSMaC / ERP / OEE), job = live figures (current shift only)
const JobCard = memo(function JobCard({ wo, job, operator, past, shiftPcs }: { wo: MachineRes["wo"]; job: Job | null; operator: string | null; past: boolean; shiftPcs: number | null }) {
  const target = job?.target ?? wo?.target ?? null;
  const actual = job?.actual ?? wo?.actual ?? null;
  const known = target != null && actual != null;
  const diff = known ? actual - target : 0;
  const ct = job?.ct; // sec per stroke
  const cav = job?.cavity || 1;
  return (
    <Panel icon={IC} title="WORK ORDER" subtitle={wo ? wo.order : undefined}>
      {!wo ? (
        <div className="grid min-h-32 place-items-center text-sm font-semibold text-ink-soft">{past ? "ไม่มีงานในกะนี้" : "ไม่มีงานที่กำลังผลิต"}</div>
      ) : (
        <div className="grid gap-2">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-stretch">
            <PartImg url={wo.imageUrl ?? job?.imageUrl} name={wo.partName || wo.partNo} size={160} />
            <div className="grid min-w-0 flex-1 content-start gap-2 self-stretch max-sm:w-full">
              <div className="grid grid-cols-2 gap-2">
                <Kv k="WORK ORDER" v={<span className="text-sm">{wo.order}</span>} />
                <Kv k="PART NO." v={<span className="text-sm">{wo.partNo || wo.erpCode || "-"}</span>} />
              </div>
              <Kv k="PART NAME" v={<span className="text-sm">{wo.partName || "-"}</span>} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Kv k="START DATE" v={<span className="text-sm">{dmy(wo.start)}</span>} />
            <Kv k="START TIME" v={<span className="text-sm">{tms(wo.start)}</span>} />
            <Kv k="END" v={<span className="text-sm">{wo.end ? `${dmy(wo.end)} ${tms(wo.end).slice(0, 5)}` : past ? "-" : "กำลังผลิต"}</span>} c={wo.end ? undefined : "#0ea5e9"} />
          </div>
          <div className="grid grid-cols-2 gap-2"><Kv k="CYCLE TIME (SEC)" v={ct ? <>{ct}{cav > 1 && <span className="text-xs text-ink-soft"> / {cav} ชิ้นต่อครั้ง</span>}<CtTag src={job?.ctSrc} /></> : "-"} /><Kv k="OPERATOR" v={operator || "-"} /></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Kv k="TARGET" v={target != null ? <><Count value={target} /><Tag t={job?.target != null ? null : wo.targetBy} /></> : "-"} />
            <Kv k="ACTUAL" v={actual != null ? <Count value={actual} /> : "-"} />
            <Kv k="DIFF" v={known ? <Count value={diff} fmt="signed" /> : "-"} c={known ? (diff >= 0 ? "#0ea5e9" : "var(--danger)") : undefined} />
            <Kv k="FG NG" v={wo.ng != null ? <Count value={wo.ng} /> : "-"} c={wo.ng ? "var(--danger)" : undefined} />
          </div>
          {known && ct ? (
            <>
              <Bar v={target ? actual / target : 0} color={diff >= 0 ? "#0ea5e9" : "var(--accent)"} h={8} />
              <div className="text-xs font-bold text-ink-soft">REMAIN {actual >= target ? "0:00" : hm(((target - actual) * ct) / cav)} ชม:นาที</div>
            </>
          ) : null}
          <div className="text-[11px] font-semibold leading-relaxed text-ink-soft">
            {wo.startBy === "OEE" && "START = เวลาแรกที่ระบบเห็นงานนี้บนเครื่อง (FiSMaC ไม่ได้บันทึกเวลาเริ่มจริง) · "}
            {wo.targetBy === "ERP" && job?.target == null && "TARGET = จำนวนสั่งผลิตของ Work Order ใน ERP · "}
            {actual == null && <>ACTUAL สะสมทั้งงาน FiSMaC ไม่ได้บันทึกลงฐานข้อมูล{job?.counted != null && <> · ระบบนับได้ <b className="text-ink">{nf(job.counted)}</b> ชิ้น{job.countedFrom ? ` ตั้งแต่ ${dmy(job.countedFrom)}` : ""}</>}{shiftPcs != null && <> · กะนี้ <b className="text-ink">{nf(shiftPcs)}</b> ชิ้น</>}</>}
          </div>
        </div>
      )}
    </Panel>
  );
});

// CURRENT STOP: FiSMaC "Working Status" block live (port 7008 feed) - current stop timer, main / sub stop, technician, repair time
const StopPanel = memo(function StopPanel({ lm }: { lm: Machine }) {
  const f = lm.fis;
  const stopped = lm.state !== "RUN";
  const off = isOffline(lm);
  const c = off ? { color: "#ff0310", ink: "#fff", name: "DISCONNECT" } : stopped ? stopOf(f?.code ?? lm.reason?.code ?? 16) : null;
  const box = (k: string, v: React.ReactNode, color?: string) => <Kv key={k} k={k} v={v} c={color} />;
  return (
    <Panel icon={IC} title="CURRENT STOP" subtitle={off ? "ขาดการเชื่อมต่อกับ FiSMaC · ตัวเลขเป็นค่าล่าสุดก่อนหลุด" : f ? "สดจาก FiSMaC (อัพเดททุก 2 วินาที)" : "FiSMaC LIVE ไม่ตอบ · แสดงจากฐานข้อมูล (ไม่มีสาเหตุย่อย / ช่าง)"}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {box(off ? "ขาดการเชื่อมต่อ" : "CURRENT STOP", stopped ? <Since since={lm.since} /> : "-", stopped ? "var(--danger)" : undefined)}
        <div className="rounded-xl px-3 py-2" style={c ? { background: c.color, color: c.ink } : { background: "var(--surface-2)" }}>
          <div className="text-[10px] font-extrabold uppercase tracking-wide opacity-80">MAIN STOP</div>
          <div className="truncate text-base font-extrabold">{off ? "DISCONNECT" : stopped ? f?.mainStop || lm.reason?.name || c?.name || "-" : "RUN"}</div>
        </div>
        {box("SUB STOP DETAIL", <span className="text-sm">{(stopped && f?.subStop) || "-"}</span>)}
        {box("TECHNICAL", <span className="text-sm">{(stopped && f?.technician) || "-"}</span>)}
        {box("REPAIR TIME", stopped && f?.repairStart ? <Since since={f.repairStart} /> : "-", f?.repairStart && stopped ? "#f59e0b" : undefined)}
        {box("TOTAL STOP", f ? <>{hms(f.totalStopSec)} <span className="text-xs text-ink-soft">/ {nf(f.stopCount)} ครั้ง</span></> : "-")}
      </div>
    </Panel>
  );
});

// SHIFT OUTPUT: plan vs real output of the shift + how long / how often the machine stopped (FiSMaC "Total Stop", "Realtime Plan")
const OutputPanel = memo(function OutputPanel({ d, isCur, fis }: { d: MachineRes; isCur: boolean; fis: Fis | null }) {
  const srv = useServerNow();
  const hourly = d.hourly ?? [];
  const plan = hourly.reduce((a, h) => a + (h.plan || 0), 0);
  const planNow = isCur && srv ? hourly.filter((h) => Date.parse(h.end) - 3600000 < srv).reduce((a, h) => a + (h.plan || 0), 0) : plan;
  const diff = d.kpi.pcs - planNow;
  const stops = (d.timeline ?? []).filter((s) => s.code !== 0);
  // live: FiSMaC's own Total Stop (time / Q'ty); past shifts: from our timeline
  const stopSec = fis ? fis.totalStopSec : stops.reduce((a, s) => a + (Date.parse(s.to) - Date.parse(s.from)) / 1000, 0);
  const stopQty = fis ? fis.stopCount : stops.length;
  const tiles: [string, React.ReactNode, string?][] = [
    ["PLAN ทั้งกะ", <Count key="p" value={plan} />],
    [isCur ? "PLAN ถึงตอนนี้" : "PLAN", <Count key="pn" value={planNow} />],
    ["ACTUAL", <Count key="a" value={d.kpi.pcs} />, "#2563eb"],
    ["DIFF", <Count key="d" value={diff} fmt="signed" />, diff >= 0 ? "#0ea5e9" : "var(--danger)"],
    ["OK", <Count key="o" value={d.kpi.ok} />, SERIES.q],
    ["FG NG", <Count key="n" value={d.kpi.ng} />, d.kpi.ng ? "var(--danger)" : undefined],
    ["STOP TIME", hms(stopSec), "var(--danger)"],
    ["STOP (ครั้ง)", <Count key="s" value={stopQty} />],
    ...(fis ? ([["TODAY'S PLAN", <Count key="tp" value={fis.todayPlan} />], ["REALTIME PLAN", <Count key="rp" value={fis.realtimePlan} />, "#0ea5e9"]] as [string, React.ReactNode, string?][]) : []),
  ];
  return (
    <Panel icon={IC} title="SHIFT OUTPUT" subtitle={`ยอดผลิตจริงของกะ ${isCur ? "(ถึงตอนนี้)" : ""} · DIFF = ACTUAL - PLAN${isCur ? " ถึงชั่วโมงปัจจุบัน" : ""}`}>
      <div className={`grid grid-cols-2 gap-2 sm:grid-cols-4 ${fis ? "xl:grid-cols-10" : "xl:grid-cols-8"}`}>{tiles.map(([k, v, c]) => <Kv key={k} k={k} v={v} c={c} />)}</div>
    </Panel>
  );
});

const BRK = "#a78bfa";
const brkMin = (b: { from: string; to: string }) => Math.round((Date.parse(b.to) - Date.parse(b.from)) / 60000);

// "☕ พักเบรก ถึง 01:00" while the server clock is inside a scheduled break
function BreakNow({ breaks }: { breaks: NonNullable<MachineRes["breaks"]> }) {
  const srv = useServerNow();
  const b = srv ? breaks.find((x) => Date.parse(x.from) <= srv && srv < Date.parse(x.to)) : undefined;
  if (!b) return null;
  return <span className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white" style={{ background: BRK }}>☕ พักเบรก ถึง {hhmm(b.to)}</span>;
}

const HourlyPanel = memo(function HourlyPanel({ hourly, breaks, isCur }: { hourly: MachineRes["hourly"]; breaks: NonNullable<MachineRes["breaks"]>; isCur: boolean }) {
  const srv = useServerNow();
  const curIdx = isCur && srv ? Math.max(0, hourly.findIndex((h) => Date.parse(h.end) > srv)) : null;
  // same chart as FORECAST / ORDER (MonthChart): R.PLAN = line, ACTUAL = bars · hours not reached yet stay empty
  const points: MonthPoint[] = useMemo(
    () => hourly.map((h, i) => ({ label: `${hourLabel(h.end)}:00`, order: curIdx !== null && i > curIdx ? 0 : h.actual, delivery: 0, forecast: curIdx !== null && i > curIdx ? 0 : h.plan })),
    [hourly, curIdx],
  );
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-line/60 bg-surface shadow-sm">
      <MonthChart
        data={points}
        year={isCur && curIdx !== null ? `ตอนนี้ ${points[curIdx]?.label ?? ""}` : ""}
        header={{ icon: IC, title: "HOURLY PLAN VS ACTUAL", subtitle: isCur ? "เส้น = R.PLAN · แท่ง = ACTUAL · ชั่วโมงปัจจุบันขยับสด (FiSMaC)" : "เส้น = R.PLAN · แท่ง = ACTUAL" }}
        names={{ forecast: "R.PLAN", order: "ACTUAL", month: "HOUR", compare: "ACTUAL vs R.PLAN" }}
        hide={["delivery"]}
      />
      {breaks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-4 text-xs font-bold">
          <span className="font-extrabold uppercase text-ink-soft">☕ BREAK</span>
          {breaks.map((b) => {
            const now = isCur && srv != null && Date.parse(b.from) <= srv && srv < Date.parse(b.to);
            return (
              <span key={b.from} className="rounded-full border px-2 py-0.5 tabular-nums" style={now ? { background: BRK, borderColor: BRK, color: "#fff" } : { borderColor: `${BRK}80`, color: "#6d28d9" }}>
                {hhmm(b.from)}–{hhmm(b.to)} · {brkMin(b)} นาที{now ? " · กำลังพัก" : ""}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
});

// HOURLY + TIMELINE: same strip as the bottom of the FiSMaC Machine Result screen - R.PLAN / ACTUAL per hour (running hour counts up live) over the state timeline
const TimelinePanel = memo(function TimelinePanel({ segs, hourly, from, to, showNow }: { segs: MachineRes["timeline"]; hourly: MachineRes["hourly"]; from: number; to: number; showNow: boolean }) {
  const srv = useServerNow();
  const rows = segs.map((s) => [hhmm(s.from), hhmm(s.to), stopOf(s.code).name, hms((Date.parse(s.to) - Date.parse(s.from)) / 1000)]);
  return (
    <Panel icon={IC} title="HOURLY · SHIFT TIMELINE" subtitle={`R.PLAN / ACTUAL รายชั่วโมงแบบ FiSMaC${showNow ? " · ชั่วโมงปัจจุบันขยับสด" : ""} · แถบล่าง = สถานะเครื่องตลอดกะ · เส้นดำ = ตอนนี้`} bodyClass="grid gap-3 p-4" table={tbl(["FROM", "TO", "STATE", "TIME"], rows)}>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 xl:grid-cols-12">
        {hourly.map((h) => {
          const end = Date.parse(h.end), start = end - 3600000;
          const live = showNow && srv != null && srv >= start && srv < end;
          const future = showNow && srv != null && srv < start;
          const c = future ? "var(--ink-soft)" : live ? "#d97706" : h.actual >= h.plan ? SERIES.q : "var(--danger)";
          return (
            <div key={h.end} className={`rounded-xl px-2 py-1.5 text-center ${live ? "bg-amber-50 ring-2 ring-amber-400" : "bg-surface-2"} ${future ? "opacity-50" : ""}`}>
              <div className="text-[10px] font-extrabold tabular-nums text-ink-soft">{hourLabel(h.end)}:00-{h.end.slice(11, 13)}:00{live && <span className="ml-1 text-amber-600">● LIVE</span>}</div>
              <div className="text-[10px] font-bold text-ink-soft">R.PLAN <b className="text-sm tabular-nums text-[#0284c7]">{nf(h.plan)}</b></div>
              <div className="text-[10px] font-bold text-ink-soft">ACTUAL <b className="text-base tabular-nums" style={{ color: c }}>{nf(h.actual)}</b></div>
            </div>
          );
        })}
      </div>
      <Timeline segs={segs} from={from} to={to} showNow={showNow} />
      <StopLegend codes={segs.map((s) => s.code)} />
    </Panel>
  );
});

const StatePanel = memo(function StatePanel({ d }: { d: MachineRes }) {
  const st = d.states ?? [];
  return (
    <Panel icon={IC} title="TIME BY STATE" subtitle={`เวลาตามสถานะ · แผนการเดิน ${hm(d.kpi.plannedSec)} ชม:นาที`} table={tbl(["STATE", "TIME"], st.map((s) => [s.name || stopOf(s.code).name, hms(s.sec)]))}>
      <Donut title="TIME" fmt={hm} slices={st.map((s) => ({ key: String(s.code), label: s.name || stopOf(s.code).name, value: s.sec, color: stopOf(s.code).color }))} />
    </Panel>
  );
});

const NgPanel = memo(function NgPanel({ ng }: { ng: MachineRes["ng"] }) {
  return (
    <Panel icon={IC} title="NG IN THIS SHIFT" subtitle="ของเสียแยกสาเหตุ" table={tbl(["REASON", "PCS"], ng.map((x) => [x.name, x.qty]))}>
      <RankList max={6} items={[...ng].sort((a, b) => b.qty - a.qty).map((x) => ({ key: String(x.code), label: x.name, value: x.qty, color: BAD }))} empty="ไม่มี NG ในกะนี้" />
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
              <thead><tr>{["WORK ORDER", "PART", "CT", "TARGET", "ACTUAL", "NG", "START", "END"].map((h, i) => <th key={h} className={`${TH} ${i > 1 && i < 6 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
              <tbody>
                {jobs.map((j, i) => (
                  <tr key={`${j.order}-${i}`} className="border-b border-line/50 hover:bg-[#e8f0ff]">
                    <td className="px-3 py-2 font-bold">{j.order}</td><td className="px-3 py-2">{j.partNo}<div className="text-[11px] text-ink-soft">{j.partName}</div></td>
                    <td className="px-3 py-2 text-right">{j.ct}<CtTag src={j.ctSrc} /></td><td className="px-3 py-2 text-right"><FlashNum value={j.target} /></td><td className="px-3 py-2 text-right"><FlashNum value={j.actual} /></td><td className="px-3 py-2 text-right"><FlashNum value={j.ng} /></td>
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
                <div>TARGET {nf(j.target)} · ACTUAL {nf(j.actual)} · NG {nf(j.ng)} · CT {j.ct}<CtTag src={j.ctSrc} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
});

