"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { memo, useMemo, useRef, useState } from "react";
import { Panel, TH, type KpiTone, type PanelTable } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { DateRange } from "@/components/forms/DateRange";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { Card, Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { LiveReveal, Reveal } from "@/components/motion/Reveal";
import { download } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/components/notifications/Toasts";
import { today } from "@/lib/format";
import { EASE } from "@/lib/motion";
import { dashFilter, hm, nf, pc, pct1, shiftText, stopOf, TARGET, toneOf, type DashRes, type Improve, type ShiftCode, type ShiftDef, type ShiftSel } from "@/lib/oee";
import { AreaChart, BAD, Columns, Donut, FlashNum, GOOD, KpiTile, RankList, SERIES, Tree, ramp, toneColor } from "../_kit/charts";
import { useOee } from "../_kit/useOee";
import { AlertSettingsButton } from "../_kit/AlertSettings";
import { Denied, ErrorCard, FilterChip, LagBadgeLive, LiveProvider, OeeValue, RingGrid, PageSkeleton, StaleGate, Tabs, TargetBars, useLiveData } from "../_kit/ui";
import { HourlyAttain, LiveNow } from "./LiveNow";
import { DrillHost, type DrillApi, type DrillTarget } from "./DrillDrawer";
import { ShiftCompare } from "./ShiftCompare";
import { StatusExport } from "./StatusExport";

type View = "overview" | "improve" | "ng" | "ok";
const VIEWS: { v: View; l: string }[] = [{ v: "overview", l: "OVERVIEW" }, { v: "improve", l: "IMPROVE" }, { v: "ng", l: "NG (ของเสีย)" }, { v: "ok", l: "OK (ของดี)" }];
const TONE_KPI = { success: "success", warning: "warning", danger: "danger" } as const;
const IC = "/images/dashboard/chart.png";
const dd = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayList = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00`), e = new Date(`${to}T00:00:00`); d <= e && out.length < 400; d.setDate(d.getDate() + 1)) out.push(ymd(d));
  return out;
};
const yesterday = () => { const d = new Date(`${today()}T00:00:00`); d.setDate(d.getDate() - 1); return ymd(d); };
const tbl = (head: string[], rows: PanelTable["rows"]): PanelTable => ({ head, rows });
const LEVELS: { v: Improve["level"]; l: string }[] = [{ v: "machine", l: "MACHINE" }, { v: "group", l: "GROUP" }, { v: "job", l: "JOB" }];

// 📊 OEE › DASHBOARD: OVERVIEW · IMPROVE · NG · OK (read-only analytics over /api/oee/dashboard, drill drawer on every mark)
export default function DashboardPage() {
  const { me, loading: authLoading } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const reduce = useReducedMotion();
  const drill = useRef<DrillApi>(null);
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  // no from / to / shift in the URL = NOW: the server picks the current production day + shift on every refetch (so it moves on at 08:00 / 20:00 by itself)
  const f = dashFilter({ from: sp.get("from"), to: sp.get("to"), shift: sp.get("shift") }, today());
  const group = sp.get("group") ?? "";
  const machine = sp.get("machine") ?? "";
  const view = (VIEWS.find((x) => x.v === sp.get("view"))?.v ?? "overview") as View;
  const setQ = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) n.set(k, v);
      else n.delete(k);
    }
    router.replace(`${path}?${n}`, { scroll: false });
  };

  const dash = useOee<DashRes>("/oee/dashboard", { ...f.query, group, machine });
  const d = dash.data;
  // what the numbers on screen really are (the previous answer stays up, dimmed, while new filters load): labels, drill and export follow it
  const eff = d?.range ?? { from: f.from, to: f.to, shift: f.now ? "now" : f.shift, now: f.now };
  const from = eff.from, to = eff.to;
  const shifts = d?.shifts;

  const open = (kind: DrillTarget["kind"], key: string, title: string, df = from, dt = to) => drill.current?.open({ kind, key, title, from: df, to: dt, shift: eff.shift });
  const go = (v: View, id: string) => {
    setQ({ view: v === "overview" ? null : v });
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })));
  };

  const days = useMemo(() => dayList(from, to), [from, to]);
  const byDay = <T extends { day: string }>(arr: T[] | undefined, f: (x: T) => number) => {
    const m = new Map((arr ?? []).map((x) => [x.day.slice(0, 10), f(x)]));
    return days.map((x) => m.get(x) ?? 0);
  };

  if (!authLoading && ((me && !me.can.oee) || dash.denied)) return <Denied />;

  const empty = !!d && !d.range.now && !d.kpi?.pcs && !(d.byMachine ?? []).length && !(d.trend ?? []).length;
  const doExport = async () => {
    setExporting(true);
    try {
      await download("/oee/export", { from, to, shift: eff.shift, group, machine });
      toast.show("EXCEL", "สร้างรายงาน OEE แล้ว", "ok");
    } catch (e) {
      toast.show("ERROR", (e as Error).message || "Export Excel ไม่สำเร็จ", "error");
    } finally {
      setExporting(false);
    }
  };
  const ppMonth = (to || from).slice(0, 7);
  const doPpActual = async () => {
    setExporting(true);
    try {
      await download("/oee/pp-actual", { month: ppMonth });
      toast.show("EXCEL", `สร้างไฟล์ ACTUAL ${ppMonth} สำหรับ CAPACITY แล้ว · นำไป IMPORT ACTUAL ที่หน้า PRODUCTION PLAN › CAPACITY`, "ok");
    } catch (e) {
      toast.show("ERROR", (e as Error).message || "Export ACTUAL ไม่สำเร็จ", "error");
    } finally {
      setExporting(false);
    }
  };
  const clear = () => setQ({ from: null, to: null, shift: null, group: null, machine: null });
  const pickShift = (s: ShiftSel) => {
    const day = d?.current.date ?? today(); // from NOW: the running production day
    setQ(f.now ? { from: day, to: day, shift: s } : { shift: s });
  };
  const subtitle = eff.now ? `กะปัจจุบัน · ${from.slice(8, 10)}/${from.slice(5, 7)}/${from.slice(0, 4)} · ${shiftText(d?.current.shift ?? "", shifts)}` : `ช่วง ${from} ถึง ${to} · ${shiftText(eff.shift, shifts)}`;

  return (
    <LiveProvider>
      <LiveReveal>
        <PageBody>
          <PageHeader
            icon="/icons/DashboardChart.png"
            title="OEE • DASHBOARD"
            subtitle={<span className="flex flex-wrap items-center gap-x-3">{subtitle}<LagBadgeLive /></span>}
            actions={
              <div className="flex flex-wrap items-center gap-2">
              <AlertSettingsButton />
              <ActionMenu
                caption={["EXCEL", "REPORT · STATUS DATA · CAPACITY ACTUAL"]}
                actions={[
                  { key: "report", title: exporting ? "EXPORTING…" : "EXPORT OEE REPORT", detail: `รายงาน OEE ช่วง ${from} ถึง ${to} · ${shiftText(eff.shift, shifts)} (SUMMARY · MACHINES · LOSS · JOBS · NG)`, color: "#0284c7", icon: "export" as const, busy: exporting, onClick: doExport },
                  { key: "status", title: "EXPORT STATUS DATA", detail: "ทุกสถานะเครื่องแบบ FiSMaC Machine Status › Data · เลือกวันที่ + เวลาเริ่ม / สิ้นสุด", color: "#0f766e", icon: "export" as const, busy: exporting, onClick: () => setStatusOpen(true) },
                  { key: "pp", title: `ACTUAL → CAPACITY (${ppMonth})`, detail: "ไฟล์พร้อม IMPORT ACTUAL หน้า PRODUCTION PLAN › CAPACITY · WORKING HOUR / STROKE / MAN รายวันจาก OEE (PRESS 1 / PRESS 2)", color: "#7c3aed", icon: "template" as const, busy: exporting, onClick: doPpActual },
                ]}
              />
              </div>
            }
          />
          <FilterBar f={f.now ? { ...f, from, to } : f} shifts={shifts} group={group} machine={machine} setQ={setQ} pickShift={pickShift} />
          <StatusExport open={statusOpen} onClose={() => setStatusOpen(false)} group={group} machine={machine} scope={machine ? d?.byMachine?.find((x) => x.key === machine)?.name ?? machine : group ? `GROUP ${group}` : "ทุกเครื่อง"} />

          <StaleGate error={!!dash.error && !!d} />
          {dash.error && !d && <ErrorCard message={dash.error} onRetry={dash.retry} busy={dash.busy} />}

          {!d ? (
            !dash.error && <PageSkeleton />
          ) : empty ? (
            <Card bodyClass="grid justify-items-center gap-3 p-8">
              <Empty>ไม่พบข้อมูลในช่วงที่เลือก</Empty>
              <button type="button" onClick={clear} className="rounded-xl border border-line/60 bg-surface px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-primary transition hover:-translate-y-0.5 active:scale-95">ล้างตัวกรอง</button>
            </Card>
          ) : (
            <div className={`grid gap-4 transition-opacity duration-300 ${dash.busy ? "opacity-60" : ""}`}>
              <Tabs value={view} onChange={(v) => setQ({ view: v === "overview" ? null : v })} options={VIEWS} label="VIEW" />
              <motion.div key={view} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }} className="grid gap-4">
                {view === "overview" && <Overview d={d} days={days} byDay={byDay} open={open} go={go} group={group} machine={machine} pickShift={pickShift} />}
                {view === "improve" && <ImproveView d={d} open={open} />}
                {view === "ng" && <NgView d={d} days={days} byDay={byDay} open={open} />}
                {view === "ok" && <OkView d={d} days={days} byDay={byDay} open={open} />}
              </motion.div>
            </div>
          )}
          <DrillHost ref={drill} />
        </PageBody>
      </LiveReveal>
    </LiveProvider>
  );
}

const SHIFT_SEL: ShiftSel[] = ["all", "day", "night"];
const DEFAULT_SHIFTS: ShiftDef[] = [{ code: "day", name: "DAY", start: "08:00", end: "20:00" }, { code: "night", name: "NIGHT", start: "20:00", end: "08:00" }];
function FilterBar({ f, shifts = DEFAULT_SHIFTS, group, machine, setQ, pickShift }: { f: ReturnType<typeof dashFilter>; shifts?: ShiftDef[]; group: string; machine: string; setQ: (p: Record<string, string | null>) => void; pickShift: (s: ShiftSel) => void }) {
  const data = useLiveData();
  const machines = data.machines.filter((m) => !group || String(m.group) === group);
  return (
    <Card clip={false} className="relative z-30" bodyClass="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
      <DateRange from={f.from} to={f.to} onChange={(a, b) => setQ(f.now ? { from: a, to: b, shift: "all" } : { from: a, to: b })} />
      <FilterChip on={!f.now && f.from === yesterday() && f.to === today()} onClick={() => setQ({ from: yesterday(), to: today(), shift: "all" })}>YESTERDAY + TODAY</FilterChip>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="SHIFT">
        <span className="text-[11px] font-extrabold uppercase text-ink-soft">SHIFT</span>
        <FilterChip on={f.now} onClick={() => setQ({ from: null, to: null, shift: null })}>NOW (กะปัจจุบัน)</FilterChip>
        {SHIFT_SEL.map((s) => <FilterChip key={s} on={!f.now && f.shift === s} onClick={() => pickShift(s)}>{shiftText(s, shifts)}</FilterChip>)}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="GROUP">
        <span className="text-[11px] font-extrabold uppercase text-ink-soft">GROUP</span>
        <FilterChip on={!group} onClick={() => setQ({ group: null, machine: null })}>ALL</FilterChip>
        {data.groups.map((g) => (
          <FilterChip key={g.id} on={group === String(g.id)} onClick={() => setQ({ group: String(g.id), machine: null })}>{g.name}</FilterChip>
        ))}
      </div>
      <div className="w-52">
        <ComboBox value={machine} onChange={(v) => setQ({ machine: v || null })} ariaLabel="MACHINE" placeholder="MACHINE" options={[{ value: "", label: "ALL MACHINES" }, ...machines.map((m) => ({ value: m.key, label: m.name, sub: String(m.group) }))]} />
      </div>
    </Card>
  );
}

type Open = (kind: DrillTarget["kind"], key: string, title: string, f?: string, t?: string) => void;
type ByDay = <T extends { day: string }>(arr: T[] | undefined, f: (x: T) => number) => number[];
type VP = { d: DashRes; days: string[]; byDay: ByDay; open: Open };

const kpiGrid = (n: number) => `grid grid-cols-2 gap-3 md:grid-cols-3 ${n === 5 ? "xl:grid-cols-5" : "xl:grid-cols-6"}`;

const na = (v: number | null) => (v == null ? "-" : undefined); // no figure yet is not 0 %

function Overview({ d, days, byDay, open, go, group, machine, pickShift }: VP & { go: (v: View, id: string) => void; group: string; machine: string; pickShift: (s: ShiftSel) => void }) {
  const k = d.kpi;
  const single = days.length === 1;
  // live hourly view: the range is the current production day (at 02:00 that is yesterday) and the picked shift includes the running one
  const isToday = single && days[0] === d.current.date && (d.range.shift === "all" || d.range.shift === d.current.shift);
  const tone: KpiTone = k.oee == null ? "info" : TONE_KPI[toneOf(k.oee)];
  const trend = (f: (x: DashRes["trend"][number]) => number) => byDay(d.trend, f);
  const oeeS = trend((x) => pc(x.oee)), aS = trend((x) => pc(x.a)), pS = trend((x) => pc(x.p)), qS = trend((x) => pc(x.q));
  // days with data only: today's production day (08:00 -> 08:00) may not have started yet, a 0 there is not a real drop
  const has = days.map((_, i) => i).filter((i) => oeeS[i] + aS[i] > 0);
  const on = (v: number[]) => has.map((i) => v[i]);
  const loss = [...(d.loss ?? [])].filter((l) => l.sec > 0).sort((a, b) => b.sec - a.sec);
  const worst = [...(d.byMachine ?? [])].sort((a, b) => (a.oee ?? 9) - (b.oee ?? 9));
  const lossSlices = loss.map((l) => ({ key: String(l.code), label: l.name || stopOf(l.code).name, value: l.sec, color: stopOf(l.code).color }));
  return (
    <>
      <LiveNow group={group} machine={machine} />
      <div className={kpiGrid(6)}>
        <KpiTile i={0} label="OEE" value={pc(k.oee)} text={na(k.oee)} fmt="pct" tone={tone} icon={IC} spark={on(oeeS)} hint={k.oee == null && d.range.now ? "รอยอดผลิตชั่วโมงแรกของกะ" : `เป้าหมาย ${TARGET}%`} onClick={() => go("overview", "oee-trend")} />
        <KpiTile i={1} label="AVAILABILITY" value={pc(k.a)} text={na(k.a)} fmt="pct" tone="info" icon={IC} spark={on(aS)} onClick={() => go("overview", "oee-trend")} />
        <KpiTile i={2} label="PERFORMANCE" value={pc(k.p)} text={na(k.p)} fmt="pct" tone="accent" icon={IC} spark={on(pS)} hint={k.p > 1 ? "CT ผิด? (Performance เกิน 100%)" : undefined} onClick={() => go("overview", "oee-trend")} />
        <KpiTile i={3} label="QUALITY" value={pc(k.q)} text={na(k.q)} fmt="pct" tone="primary" icon={IC} spark={on(qS)} onClick={() => go("ng", "oee-ng")} />
        <KpiTile i={4} label="OK / NG PCS" value={k.ok} total={k.pcs} tone="success" icon={IC} hint={`NG ${nf(k.ng)} · ${pct1(k.ngPct)}`} onClick={() => go("ng", "oee-ng")} />
        <KpiTile i={5} label="LOSS TIME" value={k.lossSec} fmt="hm" tone="danger" icon={IC} hint="เวลาสูญเสียรวม (ชม:นาที)" onClick={() => go("overview", "oee-loss")} />
      </div>
      <Reveal i={0} className="oee-up"><ShiftCompare d={d} days={days} sel={d.range.shift} onPick={(s: ShiftCode) => pickShift(s)} /></Reveal>
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <Reveal i={0} className="oee-up lg:col-span-5">
          <Panel icon={IC} title="A · P · Q" subtitle="Availability × Performance × Quality = OEE">
            <RingGrid a={k.a} p={k.p} q={k.q} oee={k.oee} size={120} hints={{ a: `RUN ${hm(k.runSec)} / PLAN ${hm(k.plannedSec)}`, p: k.p > 1 ? `${pct1(k.p)} · CT ผิด?` : undefined, q: `NG ${nf(k.ng)} / ${nf(k.pcs)} PCS` }} />
          </Panel>
        </Reveal>
        <Reveal i={1} className="oee-up lg:col-span-7">
          <div id="oee-trend" className="scroll-mt-16 h-full">
            <Panel icon={IC} title={single ? (isToday ? "HOURLY TREND (LIVE SHIFT)" : "OEE OF THE DAY") : "OEE TREND"} subtitle={single ? (isToday ? "ทำได้เทียบแผนรายชั่วโมง (%)" : "OEE / A / P / Q ของวันที่เลือก (%)") : "รายวัน · OEE / A / P / Q (%)"} table={tbl(["DAY", "OEE", "A", "P", "Q"], days.map((x, i) => [x, oeeS[i].toFixed(1), aS[i].toFixed(1), pS[i].toFixed(1), qS[i].toFixed(1)]).filter((r) => Number(r[1]) + Number(r[2]) > 0))}>
              {single || has.length < 2 ? (
                single && isToday ? <HourlyAttain group={group} machine={machine} /> : <Columns labels={["OEE", "A", "P", "Q"]} height={220} showValues fmt={(v) => `${v.toFixed(1)}%`} series={[{ name: "%", color: SERIES.oee, values: [pc(k.oee), pc(k.a), pc(Math.min(k.p, 1)), pc(k.q)], colors: [toneColor(k.oee), toneColor(k.a), toneColor(k.p), toneColor(k.q)] }]} />
              ) : (
                <AreaChart labels={has.map((i) => days[i])} fmtLabel={dd} fmt={(v) => `${v.toFixed(0)}%`} target={TARGET} series={[{ name: "OEE", color: SERIES.oee, values: on(oeeS) }, { name: "A", color: SERIES.a, values: on(aS) }, { name: "P", color: SERIES.p, values: on(pS) }, { name: "Q", color: SERIES.q, values: on(qS) }]} empty="ยังไม่มีข้อมูลในช่วงนี้" />
              )}
            </Panel>
          </div>
        </Reveal>
        <Reveal i={0} className="oee-up lg:col-span-4">
          <div id="oee-loss" className="scroll-mt-16 h-full">
            <Panel icon={IC} title="LOSS TIME BY CAUSE" subtitle="วินาทีที่สูญเสียแยกสาเหตุ · กดดูรายการ" table={tbl(["CAUSE", "TIME"], loss.map((l) => [l.name || stopOf(l.code).name, hm(l.sec)]))}>
              <Donut title="LOSS TIME" fmt={hm} slices={lossSlices} onPick={(c) => open("loss", c, `LOSS - ${lossSlices.find((s) => s.key === c)?.label ?? c}`)} />
            </Panel>
          </div>
        </Reveal>
        <Reveal i={1} className="oee-up lg:col-span-8">
          <Panel icon={IC} title="OEE BY MACHINE VS TARGET" subtitle={`แย่สุดก่อน · เส้นตั้ง = เป้าหมาย ${TARGET}% · กดไปหน้า MACHINE RESULT`} table={tbl(["MACHINE", "OEE %", "A %", "P %", "Q %"], worst.map((m) => [m.name, pc(m.oee).toFixed(1), pc(m.a).toFixed(1), pc(m.p).toFixed(1), pc(m.q).toFixed(1)]))}>
            <LinkRows rows={worst.filter((m) => m.oee != null).map((m) => ({ key: m.key, label: m.name, sub: String(m.group), v: pc(m.oee) }))} />
          </Panel>
        </Reveal>
      </div>
    </>
  );
}

/** TargetBars whose rows open /oee/machine?m= */
function LinkRows({ rows }: { rows: { key: string; label: string; sub?: string; v: number }[] }) {
  const router = useRouter();
  return <TargetBars rows={rows} onPick={(k) => router.push(`/oee/machine?m=${encodeURIComponent(k)}`)} empty="ยังไม่มีข้อมูลเครื่องจักรในช่วงนี้" />;
}

function ImproveView({ d, open }: Pick<VP, "d" | "open">) {
  const [lvl, setLvl] = useLevel();
  const list = (d.improve ?? []).filter((x) => x.level === lvl);
  const loss = [...(d.loss ?? [])].filter((l) => l.sec > 0).sort((a, b) => b.sec - a.sec);
  const tot = loss.reduce((a, l) => a + l.sec, 0);
  const cums = loss.reduce<number[]>((a, l) => [...a, (a.at(-1) ?? 0) + l.sec], []);
  const pareto = loss.map((l, i) => ({ key: String(l.code), label: l.name || stopOf(l.code).name, sub: `สะสม ${tot ? ((cums[i] / tot) * 100).toFixed(0) : 0}%`, text: hm(l.sec), value: l.sec, color: stopOf(l.code).color }));
  const machines = [...(d.byMachine ?? [])].sort((a, b) => (a.oee ?? 9) - (b.oee ?? 9));
  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      <Reveal i={0} className="oee-up lg:col-span-7">
        <Panel icon={IC} title="WHAT TO IMPROVE" subtitle="เรียงจากควรปรับปรุงที่สุด · พร้อมเหตุผล" actions={<Tabs value={lvl} onChange={setLvl} options={LEVELS} label="LEVEL" />}>
          <ImproveList items={list} />
        </Panel>
      </Reveal>
      <Reveal i={1} className="oee-up lg:col-span-5">
        <Panel icon={IC} title="LOSS PARETO" subtitle="สาเหตุเรียงตามเวลาสูญเสีย · กดดูรายการ" table={tbl(["CAUSE", "SEC", "CUM %"], loss.map((l, i) => [l.name || stopOf(l.code).name, l.sec, `${tot ? ((cums[i] / tot) * 100).toFixed(0) : 0}%`]))}>
          <RankList max={6} items={pareto} onPick={(c) => open("loss", c, `LOSS - ${pareto.find((p) => p.key === c)?.label ?? c}`)} empty="ไม่มีเวลาสูญเสียในช่วงนี้" />
        </Panel>
      </Reveal>
      <Reveal i={0} className="oee-up lg:col-span-5">
        <Panel icon={IC} title="OEE BY GROUP" subtitle="เทียบเป้าหมาย" table={tbl(["GROUP", "OEE %"], (d.byGroup ?? []).map((g) => [g.name, pc(g.oee).toFixed(1)]))}>
          <TargetBars rows={(d.byGroup ?? []).map((g) => ({ key: String(g.group), label: g.name, v: pc(g.oee) }))} empty="ไม่มีข้อมูลกลุ่ม" />
        </Panel>
      </Reveal>
      <Reveal i={1} className="oee-up lg:col-span-7">
        <Panel icon={IC} title="ALL MACHINES" subtitle="OEE ต่ำสุดก่อน · กดแถวเพื่อดูผลเครื่อง" bodyClass="p-0">
          <MachineTable rows={machines} />
        </Panel>
      </Reveal>
    </div>
  );
}
const useLevel = () => useState<Improve["level"]>("machine");

const ImproveList = memo(function ImproveList({ items }: { items: Improve[] }) {
  if (!items.length) return <div className="grid min-h-32 place-items-center text-sm font-semibold text-ink-soft">ไม่มีรายการที่ต้องปรับปรุง</div>;
  return (
    <ol className="grid max-h-[420px] gap-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
      {items.map((x, i) => {
        const s = x.topLoss ? stopOf(x.topLoss.code) : null;
        const body = (
          <>
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#1f2350] text-[11px] font-extrabold text-white">{i + 1}</span>
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <b className="truncate text-sm text-ink">{x.name}</b>
                <OeeValue v={x.oee} className="text-xs font-extrabold" />
                {s && x.topLoss && <span className="rounded-full px-2 py-0.5 text-[10px] font-extrabold" style={{ background: s.color, color: s.ink }}>{x.topLoss.name || s.name} · {hm(x.topLoss.sec)}</span>}
                {x.ngPct > 0 && <span className="text-[11px] font-bold text-ink-soft">NG {pct1(x.ngPct)}</span>}
              </span>
              <span className="text-xs font-semibold text-ink-soft">{x.reason}</span>
            </span>
          </>
        );
        return (
          <li key={`${x.level}-${x.key}`}>
            {x.level === "machine" ? (
              <Link href={`/oee/machine?m=${encodeURIComponent(x.key)}`} className="flex items-start gap-3 rounded-xl border border-line/60 p-3 transition hover:bg-[#f3f6fd] focus-visible:outline-2 focus-visible:outline-accent">{body}</Link>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-line/60 p-3">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
});

function MachineTable({ rows }: { rows: DashRes["byMachine"] }) {
  if (!rows.length) return <div className="grid min-h-32 place-items-center text-sm font-semibold text-ink-soft">ไม่มีข้อมูล</div>;
  return (
    <>
      <div className="hidden max-h-[420px] overflow-auto md:block">
        <table className="w-full min-w-[520px] border-collapse text-sm tabular-nums">
          <thead><tr>{["MACHINE", "OEE", "A", "P", "Q", "PCS", "NG %", "LOSS"].map((h, i) => <th key={h} className={`${TH} ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.key} className="border-b border-line/50 transition-colors hover:bg-[#e8f0ff]">
                <td className="px-3 py-2 font-bold"><Link href={`/oee/machine?m=${encodeURIComponent(m.key)}`} className="underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent">{m.name}</Link></td>
                <td className="px-3 py-2 text-right font-extrabold"><OeeValue v={m.oee} /></td>
                <td className="px-3 py-2 text-right"><FlashNum value={m.a == null ? null : pc(m.a)} fmt="pct" /></td><td className="px-3 py-2 text-right"><FlashNum value={m.p == null ? null : pc(m.p)} fmt="pct" /></td><td className="px-3 py-2 text-right"><FlashNum value={m.q == null ? null : pc(m.q)} fmt="pct" /></td>
                <td className="px-3 py-2 text-right"><FlashNum value={m.pcs} /></td><td className="px-3 py-2 text-right"><FlashNum value={m.pcs ? (m.ng / m.pcs) * 100 : null} fmt="pct" /></td><td className="px-3 py-2 text-right"><FlashNum value={m.lossSec} fmt="hm" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-2 p-3 md:hidden">
        {rows.map((m) => (
          <li key={m.key}>
            <Link href={`/oee/machine?m=${encodeURIComponent(m.key)}`} className="grid gap-1 rounded-xl border border-line/60 p-3 text-xs font-semibold">
              <span className="flex items-center justify-between"><b className="text-sm text-ink">{m.name}</b><OeeValue v={m.oee} className="font-extrabold" /></span>
              <span className="text-ink-soft">A {pct1(m.a)} · P {pct1(m.p)} · Q {pct1(m.q)}</span>
              <span className="text-ink-soft">PCS {nf(m.pcs)} · NG {nf(m.ng)} · LOSS {hm(m.lossSec)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function NgView({ d, days, byDay, open }: VP) {
  const k = d.kpi, ng = d.ng;
  const byCode = [...(ng?.byCode ?? [])].sort((a, b) => b.qty - a.qty);
  const byMachine = [...(ng?.byMachine ?? [])].sort((a, b) => b.qty - a.qty);
  const byJob = [...(ng?.byJob ?? [])].sort((a, b) => b.qty - a.qty);
  const vals = byDay(ng?.trend, (x) => x.qty);
  const tone: KpiTone = k.ngPct > 0.05 ? "danger" : k.ngPct > 0.02 ? "warning" : "success";
  return (
    <>
      <div className={kpiGrid(5)} id="oee-ng">
        <KpiTile i={0} label="NG PCS" value={k.ng} tone="danger" icon={IC} total={k.pcs} totalLabel="PCS" />
        <KpiTile i={1} label="NG %" value={pc(k.ngPct)} fmt="pct" tone={tone} icon={IC} spark={byDay(d.trend, (x) => (x.pcs ? (x.ng / x.pcs) * 100 : 0))} />
        <KpiTile i={2} label="TOP REASON" value={0} text={byCode[0]?.name ?? "-"} tone="danger" icon={IC} hint={byCode[0] ? `${nf(byCode[0].qty)} PCS` : undefined} onClick={byCode[0] ? () => open("ng", String(byCode[0].code), `NG - ${byCode[0].name}`) : undefined} />
        <KpiTile i={3} label="TOP MACHINE" value={0} text={byMachine[0]?.name ?? "-"} tone="warning" icon={IC} hint={byMachine[0] ? `${nf(byMachine[0].qty)} PCS` : undefined} onClick={byMachine[0] ? () => open("ng", byMachine[0].key, `NG - ${byMachine[0].name}`) : undefined} />
        <KpiTile i={4} label="TOP JOB" value={0} text={byJob[0]?.order ?? "-"} tone="accent" icon={IC} hint={byJob[0] ? `${byJob[0].partNo} · ${nf(byJob[0].qty)} PCS` : undefined} onClick={byJob[0] ? () => open("ng", byJob[0].order, `NG - W/O ${byJob[0].order}`) : undefined} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <Reveal i={0} className="oee-up lg:col-span-8">
          <Panel icon={IC} title="NG BY DAY" subtitle="กดแท่งเพื่อดูรายการของวันนั้น" table={tbl(["DAY", "NG PCS"], days.map((x, i) => [x, vals[i]]).filter((r) => (r[1] as number) > 0))}>
            <Columns showValues labels={days.map(dd)} series={[{ name: "NG", color: BAD, values: vals }]} onPick={(i) => vals[i] > 0 && open("ng", "", `NG - ${days[i]}`, days[i], days[i])} empty="ไม่มี NG ในช่วงนี้" />
          </Panel>
        </Reveal>
        <Reveal i={1} className="oee-up lg:col-span-4">
          <Panel icon={IC} title="NG BY REASON" subtitle="สาเหตุของเสีย · กดดูรายการ" table={tbl(["REASON", "PCS"], byCode.map((x) => [x.name, x.qty]))}>
            <Donut title="NG PCS" slices={byCode.map((x, i) => ({ key: String(x.code), label: x.name, value: x.qty, color: ramp(BAD, byCode.length)[i] }))} onPick={(c) => open("ng", c, `NG - ${byCode.find((x) => String(x.code) === c)?.name ?? c}`)} />
          </Panel>
        </Reveal>
        <Reveal i={0} className="oee-up lg:col-span-6">
          <Panel icon={IC} title="NG BY MACHINE" subtitle="กดดูรายการ" table={tbl(["MACHINE", "PCS"], byMachine.map((x) => [x.name, x.qty]))}>
            <RankList max={6} items={byMachine.map((x) => ({ key: x.key, label: x.name, value: x.qty, color: BAD }))} onPick={(k2) => open("ng", k2, `NG - ${byMachine.find((x) => x.key === k2)?.name ?? k2}`)} empty="ไม่มี NG ในช่วงนี้" />
          </Panel>
        </Reveal>
        <Reveal i={1} className="oee-up lg:col-span-6">
          <Panel icon={IC} title="NG BY JOB (W/O)" subtitle="กดดูรายการ" table={tbl(["W/O", "PART", "PCS"], byJob.map((x) => [x.order, x.partNo, x.qty]))}>
            <RankList max={6} items={byJob.map((x) => ({ key: x.order, label: `${x.order} · ${x.partNo}`, value: x.qty, color: BAD }))} onPick={(k2) => open("ng", k2, `NG - W/O ${k2}`)} empty="ไม่มี NG ในช่วงนี้" />
          </Panel>
        </Reveal>
      </div>
    </>
  );
}

function OkView({ d, days, byDay, open }: VP) {
  const k = d.kpi, ok = d.ok;
  const vals = byDay(ok?.trend, (x) => x.qty);
  const mach = [...(ok?.byMachine ?? [])].sort((a, b) => b.qty - a.qty);
  const top = mach.slice(0, 6);
  const rest = mach.slice(6).reduce((a, x) => a + x.qty, 0);
  const slices = [...top.map((x, i) => ({ key: x.key, label: x.name, value: x.qty, color: ramp(GOOD, top.length)[i] })), ...(rest > 0 ? [{ key: "_OTHERS", label: `OTHERS (${mach.length - 6})`, value: rest, color: "#94a3b8" }] : [])];
  const byJob = [...(ok?.byJob ?? [])].sort((a, b) => b.qty - a.qty);
  const byPart = [...(ok?.byPart ?? [])].sort((a, b) => b.qty - a.qty);
  return (
    <>
      <div className={kpiGrid(5)}>
        <KpiTile i={0} label="OK PCS" value={k.ok} tone="success" icon={IC} total={k.pcs} totalLabel="PCS" spark={byDay(d.trend, (x) => x.ok)} />
        <KpiTile i={1} label="QUALITY" value={pc(k.q)} text={na(k.q)} fmt="pct" tone="info" icon={IC} />
        <KpiTile i={2} label="TOP MACHINE" value={0} text={mach[0]?.name ?? "-"} tone="accent" icon={IC} hint={mach[0] ? `${nf(mach[0].qty)} PCS` : undefined} onClick={mach[0] ? () => open("ok", mach[0].key, `OK - ${mach[0].name}`) : undefined} />
        <KpiTile i={3} label="TOP JOB" value={0} text={byJob[0]?.order ?? "-"} tone="info" icon={IC} hint={byJob[0] ? `${byJob[0].partNo} · ${nf(byJob[0].qty)} PCS` : undefined} onClick={byJob[0] ? () => open("ok", byJob[0].order, `OK - W/O ${byJob[0].order}`) : undefined} />
        <KpiTile i={4} label="TOP PART" value={0} text={byPart[0]?.partNo ?? "-"} tone="warning" icon={IC} hint={byPart[0]?.partName} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <Reveal i={0} className="oee-up lg:col-span-8">
          <Panel icon={IC} title="OK BY DAY" subtitle="กดแท่งเพื่อดูรายการของวันนั้น" table={tbl(["DAY", "OK PCS"], days.map((x, i) => [x, vals[i]]).filter((r) => (r[1] as number) > 0))}>
            <Columns showValues labels={days.map(dd)} series={[{ name: "OK", color: "#38bdf8", values: vals }]} onPick={(i) => vals[i] > 0 && open("ok", "", `OK - ${days[i]}`, days[i], days[i])} empty="ไม่มียอดของดีในช่วงนี้" />
          </Panel>
        </Reveal>
        <Reveal i={1} className="oee-up lg:col-span-4">
          <Panel icon={IC} title="OK BY MACHINE" subtitle="6 อันดับแรก + อื่น ๆ" table={tbl(["MACHINE", "PCS"], mach.map((x) => [x.name, x.qty]))}>
            <Donut title="OK PCS" slices={slices} onPick={(c) => c !== "_OTHERS" && open("ok", c, `OK - ${mach.find((x) => x.key === c)?.name ?? c}`)} />
          </Panel>
        </Reveal>
        <Reveal i={0} className="oee-up lg:col-span-6">
          <Panel icon={IC} title="OK BY JOB (W/O)" subtitle="กดดูรายการ" table={tbl(["W/O", "PART", "PCS"], byJob.map((x) => [x.order, x.partNo, x.qty]))}>
            <RankList max={6} items={byJob.map((x) => ({ key: x.order, label: `${x.order} · ${x.partNo}`, value: x.qty, color: GOOD }))} onPick={(k2) => open("ok", k2, `OK - W/O ${k2}`)} empty="ยังไม่มียอดของดี" />
          </Panel>
        </Reveal>
        <Reveal i={1} className="oee-up lg:col-span-6">
          <Panel icon={IC} title="OK BY PART" subtitle="สัดส่วนผลผลิตแยกชิ้นงาน" table={tbl(["PART", "NAME", "PCS"], byPart.map((x) => [x.partNo, x.partName, x.qty]))}>
            <RankList max={6} items={byPart.map((x) => ({ key: x.partNo, label: x.partNo, value: x.qty, color: GOOD, sub: x.partName }))} empty="ยังไม่มียอดของดี" />
          </Panel>
        </Reveal>
        <Reveal i={0} className="oee-up lg:col-span-12">
          <Panel icon={IC} title="OUTPUT SHARE BY PART" subtitle="ขนาด = สัดส่วนจำนวนของดี">
            <Tree height={280} items={byPart.slice(0, 16).map((x, i) => ({ key: x.partNo, label: x.partNo, value: x.qty, color: ramp(GOOD, 16)[i] }))} />
          </Panel>
        </Reveal>
      </div>
    </>
  );
}
