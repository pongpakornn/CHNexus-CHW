"use client";

import { useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PillSwitch } from "@/components/charts/ChartHeader";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { LiveReveal } from "@/components/motion/Reveal";
import { sameData, useLive } from "@/lib/live";
import { PROBLEM_STATUS_LABEL, type Problem, TASK_STATUS_LABEL, isLate, type Task, type TaskStatus } from "@/lib/npi";
import { Columns, Donut, Gauge, Reveal, Rings } from "../../cims/stock-intel/IntelCharts";
import { KpiCard, Panel } from "../../cims/stock-intel/IntelPanel";
import { partAccuracy, loadBase, loadDrill, loadProblems, type Base, type Drill } from "./data";
import { AccBullets, DeptHeat, ModelCard, PartCards, PrepGrid, SymbolLegend, TaskList, TaskTable } from "./widgets";

const DEPTS = ["RD", "MKT", "PE", "DIE", "ENG", "PRESS", "QC", "QA", "PD", "ASSY", "PC", "MT"];
const ST_COLOR: Record<TaskStatus, string> = { NOT_STARTED: "#94a3b8", IN_PROGRESS: "#2563eb", SUBMITTED: "#eab308", ACCEPTED: "#16a34a", REJECTED: "#ef4444" };
const RING = ["#2563eb", "#8b5cf6", "#ec4899", "#0ea5e9"];
const SECTIONS = [{ v: "overview", l: "OVERVIEW" }, { v: "model", l: "MODEL" }, { v: "work", l: "WORKLOAD" }, { v: "plan", l: "SCHEDULE" }, { v: "issues", l: "ISSUES" }, { v: "tasks", l: "TASKS" }];

type Filter = { dept?: string; stage?: number; status?: TaskStatus; due?: "late" | "7" | "14" };
const dueOf = (t: Task) => t.reviseDate ?? t.finishDate;
const daysTo = (t: Task) => { const d = dueOf(t); if (!d) return null; const n = new Date(); return Math.round((new Date(d.slice(0, 10) + "T00:00:00").getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 86_400_000); };

function SectionNav() {
  const reduce = useReducedMotion();
  const [sec, setSec] = useState("overview");
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      const v = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const id = (v?.target as HTMLElement | undefined)?.dataset.sec;
      if (id) setSec(id);
    }, { rootMargin: "-15% 0px -70% 0px" });
    document.querySelectorAll("[data-sec]").forEach(e => io.observe(e));
    return () => io.disconnect();
  }, []);
  const jump = (id: string) => document.getElementById(`npi-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  return (
    <div className="sticky top-0 z-30 -mx-1 overflow-x-auto rounded-full px-1 py-1.5 [background:color-mix(in_srgb,var(--bg,#f3f5fb)_92%,transparent)]">
      <PillSwitch value={sec} onChange={jump} options={SECTIONS} label="NPI DASHBOARD SECTIONS" />
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={`npi-${id}`} data-sec={id} className="grid scroll-mt-16 gap-4 pt-2">
      <div className="flex items-center gap-3">
        <h2 className="shrink-0 text-[13px] font-extrabold uppercase tracking-[.16em] text-[#1f2350]">{title}</h2>
        {hint && <span className="hidden truncate text-xs font-semibold text-ink-soft md:inline">{hint}</span>}
        <span className="h-px flex-1 bg-gradient-to-r from-[#c7d2fe] to-transparent" />
      </div>
      {children}
    </section>
  );
}

export default function Page() {
  const [base, setBase] = useState<Base | null>(null);
  const [dr, setDr] = useState<{ id: number; d: Drill } | null>(null);
  const [err, setErr] = useState(false);
  const [cust, setCust] = useState<string | null>(null);
  const [selId, setSelId] = useState<number | null>(null);
  const [f, setF] = useState<Filter>({});
  const [win, setWin] = useState<"7" | "14">("7");

  const lastB = useRef("");
  const lastD = useRef("");
  // quiet reload: identical data = no setState, so nothing re-renders or replays
  const loadB = useCallback(async () => {
    try { const d = await loadBase(); setErr(false); if (!sameData(lastB, d)) setBase(d); } catch { setErr(true); }
  }, []);
  useEffect(() => {
    let on = true;
    loadBase().then(d => { if (on) { lastB.current = JSON.stringify(d); setBase(d); } }, () => on && setErr(true));
    return () => { on = false; };
  }, []);

  const custCode = cust ?? base?.customers[0]?.code ?? null;
  const models = useMemo(() => (base?.models ?? []).filter(m => m.project.customerCode === custCode), [base, custCode]);
  const sel0 = models.find(m => m.project.projectID === selId) ?? models[0] ?? null;
  const pid = sel0?.project.projectID ?? 0;
  const loadD = useCallback(async () => {
    if (!pid) return;
    try { const d = await loadDrill(pid); if (!sameData(lastD, [pid, d])) setDr({ id: pid, d }); } catch { /* next signal retries */ }
  }, [pid]);
  useEffect(() => {
    if (!pid) return;
    let on = true;
    loadDrill(pid).then(d => { if (on) { lastD.current = JSON.stringify([pid, d]); setDr({ id: pid, d }); } }, () => {});
    return () => { on = false; };
  }, [pid]);

  // TOP ISSUES: every project of the selected customer, cached per project, refreshed by useLive
  const [probs, setProbs] = useState<Record<number, Problem[]>>({});
  const lastP = useRef("");
  const ids = useMemo(() => models.map(m => m.project.projectID), [models]);
  const loadP = useCallback(async () => {
    const next: Record<number, Problem[]> = {};
    await Promise.all(ids.map(async i => { try { next[i] = await loadProblems(i); } catch { /* keep the cached rows */ } }));
    if (!sameData(lastP, next)) setProbs(o => ({ ...o, ...next }));
  }, [ids]);
  useEffect(() => {
    let on = true;
    void Promise.all(ids.map(i => loadProblems(i).then(r => [i, r] as const, () => null))).then(rs => {
      if (!on) return;
      const next: Record<number, Problem[]> = {};
      for (const r of rs) if (r) next[r[0]] = r[1];
      lastP.current = JSON.stringify(next);
      setProbs(o => ({ ...o, ...next }));
    });
    return () => { on = false; };
  }, [ids]);

  // live events burst: wait 800 ms, then one reload at a time (a signal during a reload = one more round after it)
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  const again = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useLive(["npi"], () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      if (busy.current) { again.current = true; return; }
      busy.current = true;
      try { do { again.current = false; await Promise.all([loadB(), loadD(), loadP()]); } while (again.current); } finally { busy.current = false; }
    }, 800);
  }, 60000);

  const drill = dr && dr.id === pid ? dr.d : null;
  const tasks = useMemo(() => drill?.tasks ?? [], [drill]);
  // on-time / not-started / accuracy counts of the selected model come from its tasks and parts
  const sel = useMemo(() => {
    if (!sel0 || !drill) return sel0;
    const acc = drill.parts.map(p => partAccuracy(drill.acc.filter(c => c.npiPartID === p.npiPartID)));
    return { ...sel0, stages: sel0.stages.map(st => ({ ...st, late: tasks.filter(t => t.stage === st.stage && isLate(t)).length })), notStarted: tasks.filter(t => t.status === "NOT_STARTED").length, onTime: tasks.filter(t => t.status !== "ACCEPTED" && t.status !== "NOT_STARTED" && !isLate(t)).length, accuracyOk: acc.filter(a => a === "PASS").length, accuracyWaiting: acc.filter(a => a === "WAITING").length };
  }, [sel0, drill, tasks]);

  const pickModel = useCallback((id: number) => { setSelId(id); setF({}); }, []);
  const toggle = useCallback((p: Partial<Filter>) => setF(o => (Object.entries(p).every(([k, v]) => o[k as keyof Filter] === v) ? {} : { ...p })), []);

  // KPI scope = every model of the customer
  const kpi = useMemo(() => {
    const n = models.length || 1;
    const sum = (g: (m: (typeof models)[number]) => number) => models.reduce((a, m) => a + g(m), 0);
    return { avg: Math.round(sum(m => m.project.spttPct) / n * 10) / 10, target: models[0]?.project.targetSpttPct ?? 95, prepDone: sum(m => m.prepPnDone), prepTotal: sum(m => m.prepPnTotal), ng: sum(m => m.accuracyNg), late: sum(m => m.late), parts: sum(m => m.prepPnTotal) };
  }, [models]);

  const deptsUsed = useMemo(() => (base?.depts ?? DEPTS).filter(d => tasks.some(t => (t.depts ?? "").split(",").includes(d))), [tasks, base]);
  const deptCols = useMemo(() => {
    const has = (t: Task, d: string) => (t.depts ?? "").split(",").includes(d);
    return [
      { name: "ACCEPTED", color: "#16a34a", values: deptsUsed.map(d => tasks.filter(t => has(t, d) && t.status === "ACCEPTED").length) },
      { name: "OPEN", color: "#2563eb", values: deptsUsed.map(d => tasks.filter(t => has(t, d) && t.status !== "ACCEPTED" && !isLate(t)).length) },
      { name: "LATE", color: "#ef4444", values: deptsUsed.map(d => tasks.filter(t => has(t, d) && isLate(t)).length) },
    ];
  }, [tasks, deptsUsed]);
  const statusSlices = useMemo(() => (Object.keys(ST_COLOR) as TaskStatus[]).map(k => ({ key: k, label: TASK_STATUS_LABEL[k].en, value: tasks.filter(t => t.status === k).length, color: ST_COLOR[k] })), [tasks]);

  const lateList = useMemo(() => tasks.filter(t => isLate(t)).sort((a, b) => (dueOf(a) ?? "").localeCompare(dueOf(b) ?? "")), [tasks]);
  const dueList = useMemo(() => tasks.filter(t => { const d = daysTo(t); return t.status !== "ACCEPTED" && d != null && d >= 0 && d <= Number(win); }).sort((a, b) => (dueOf(a) ?? "").localeCompare(dueOf(b) ?? "")), [tasks, win]);

  const issues = useMemo(() => ids.flatMap(i => probs[i] ?? []).filter(p => p.isTopIssue), [ids, probs]);

  const df = useDeferredValue(f);
  const table = useMemo(() => tasks.filter(t =>
    (!df.dept || (t.depts ?? "").split(",").includes(df.dept)) && (!df.stage || t.stage === df.stage) && (!df.status || t.status === df.status) &&
    (!df.due || (df.due === "late" ? isLate(t) : t.status !== "ACCEPTED" && (daysTo(t) ?? -1) >= 0 && (daysTo(t) ?? 99) <= Number(df.due))),
  ), [tasks, df]);

  if (err && !base) return <PageBody><Empty>โหลดข้อมูล NPI DASHBOARD ไม่สำเร็จ</Empty></PageBody>;
  if (!base) return <PageBody><Loading /></PageBody>;
  if (!base.customers.length) return <PageBody><Empty>ยังไม่มีโครงการ NPI</Empty></PageBody>;

  const link = (tab: string) => `/npi/projects/${pid}?tab=${tab}`;
  const chip = Object.entries(f).filter(([, v]) => v !== undefined);

  return (
    <LiveReveal>
      <PageBody>
        <PageHeader icon="/icons/DashboardChart.png" title="NPI • DASHBOARD" subtitle="ภาพรวมความพร้อมโครงการ · ลูกค้า → โมเดล → ชิ้นงาน → ปัญหา" />
        <SectionNav />

        <Section id="overview" title="OVERVIEW" hint="เลือกลูกค้า แล้วคลิกการ์ดโมเดลเพื่อดูรายละเอียด">
          <div className="overflow-x-auto pb-1">
            <PillSwitch value={custCode ?? ""} onChange={c => { setCust(c); setSelId(null); setF({}); }} label="CUSTOMER" options={base.customers.map(c => ({ v: c.code, l: `${c.code} · ${c.name}`, title: `${c.projects} โมเดล · AVG ${c.avgSpttPct}% · LATE ${c.late}` }))} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard i={0} label="SPTT % (AVG)" value={kpi.avg} text={`${kpi.avg}%`} tone={kpi.avg >= kpi.target ? "success" : kpi.avg >= kpi.target * 0.6 ? "yellow" : "danger"} hint={`TARGET ≥ ${kpi.target}%`} total={100} totalLabel={`% · TARGET ${kpi.target}`} />
            <KpiCard i={1} label="PREP P/N" value={kpi.prepDone} total={kpi.prepTotal} totalLabel="P/N" tone="info" hint="ชิ้นงานที่เตรียมผลิตครบทุกขั้น" />
            <KpiCard i={2} label="ACCURACY NG" value={kpi.ng} tone={kpi.ng === 0 ? "success" : "danger"} total={kpi.parts} totalLabel="P/N" hint="TARGET = 0 NG" />
            <KpiCard i={3} label="LATE TASKS" value={kpi.late} tone={kpi.late === 0 ? "success" : "warning"} hint="งานเลยกำหนด ยังไม่อนุมัติ" />
          </div>
          <Reveal>
            <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-3 pt-1" role="list" aria-label="MODELS">
              {models.map(k => <ModelCard key={k.project.projectID} k={k} active={k.project.projectID === pid} onPick={pickModel} />)}
            </div>
          </Reveal>
        </Section>

        {sel && drill && (
          <>
            <Section id="model" title={`MODEL • ${sel.project.projectName}`} hint={`${sel.project.modelCode ?? ""} · LEADER ${sel.project.leaderName}`}>
              <div className="grid gap-4 lg:grid-cols-12">
                <Reveal i={0} className="lg:col-span-7">
                  <Panel title="SPTT #1-4" subtitle="อนุมัติแล้ว / งานทั้งหมด ต่อขั้น" table={{ head: ["STAGE", "ACCEPTED", "TOTAL", "%", "LATE"], rows: sel.stages.map(s => [`SPTT#${s.stage}`, s.accepted, s.total, `${s.pct}%`, s.late]) }}
                    actions={<Link href={link("sptt")} className="rounded-full bg-[#eef3fd] px-3 py-1 text-[11px] font-extrabold text-[#1f2350] hover:bg-[#dfe8fb]">OPEN</Link>}>
                    <Rings rings={sel.stages.map((s, i) => ({ key: String(s.stage), label: `SPTT#${s.stage}`, value: s.accepted, total: s.total, color: RING[i], hint: `${s.accepted} / ${s.total} · LATE ${s.late}` }))} />
                  </Panel>
                </Reveal>
                <Reveal i={1} className="lg:col-span-5">
                  <Panel title="AVG SPTT" subtitle={`TARGET ≥ ${sel.project.targetSpttPct}%`} table={{ head: ["MODEL", "AVG %", "TARGET %"], rows: [[sel.project.projectName, sel.project.spttPct, sel.project.targetSpttPct]] }}>
                    <div className="my-auto"><Gauge value={sel.project.spttPct / 100} label="AVG SPTT" caption={sel.project.spttPct >= sel.project.targetSpttPct ? "ถึงเป้าหมาย" : `ต่ำกว่าเป้า ${(sel.project.targetSpttPct - sel.project.spttPct).toFixed(1)} จุด`} /></div>
                  </Panel>
                </Reveal>
                <Reveal i={0} className="lg:col-span-12">
                  <Panel title="PARTS" subtitle="ชิ้นงานของโมเดล · คลิกเพื่อเปิดแท็บ PARTS" table={{ head: ["PART NO", "NAME", "TYPE", "VOLUME/MO"], rows: drill.parts.map(p => [p.partNo, p.partName, p.partType, p.volumePerMonth]) }}>
                    <PartCards parts={drill.parts} acc={drill.acc} projectID={pid} imageOf={drill.imageOf} />
                  </Panel>
                </Reveal>
                <Reveal i={0} className="lg:col-span-7">
                  <Panel title="PRODUCTION PREPARATION" subtitle="สัญลักษณ์ต่อขั้น (ขั้นที่แย่ที่สุด)" actions={<Link href={link("prep")} className="rounded-full bg-[#eef3fd] px-3 py-1 text-[11px] font-extrabold text-[#1f2350] hover:bg-[#dfe8fb]">OPEN</Link>}
                    table={{ head: ["PART", "MILESTONE", "ITEM", "PLAN", "STATUS"], rows: drill.prep.map(i => [drill.parts.find(p => p.npiPartID === i.npiPartID)?.partNo, i.milestone, i.itemKey, i.planFinish, i.symbol]) }}>
                    <div className="grid gap-3"><PrepGrid parts={drill.parts} prep={drill.prep} /><SymbolLegend /></div>
                  </Panel>
                </Reveal>
                <Reveal i={1} className="lg:col-span-5">
                  <Panel title="PART ACCURACY" subtitle={`NG ${sel.accuracyNg} · OK ${sel.accuracyOk} · WAITING ${sel.accuracyWaiting} (TARGET 0 NG)`} actions={<Link href={link("accuracy")} className="rounded-full bg-[#eef3fd] px-3 py-1 text-[11px] font-extrabold text-[#1f2350] hover:bg-[#dfe8fb]">OPEN</Link>}
                    table={{ head: ["PART", "STAGE", "ACTUAL %", "TARGET %"], rows: drill.acc.map(c => [drill.parts.find(p => p.npiPartID === c.npiPartID)?.partNo, c.stage, c.actualPct, c.targetPct]) }}>
                    <AccBullets parts={drill.parts} acc={drill.acc} />
                  </Panel>
                </Reveal>
              </div>
            </Section>

            <Section id="work" title="WORKLOAD" hint="คลิกแท่ง / ช่อง / วงกลม เพื่อกรองตารางงานด้านล่าง">
              <div className="grid gap-4 lg:grid-cols-12">
                <Reveal i={0} className="lg:col-span-5">
                  <Panel title="TASKS BY DEPARTMENT" table={{ head: ["DEPT", "ACCEPTED", "OPEN", "LATE"], rows: deptsUsed.map((d, i) => [d, deptCols[0].values[i], deptCols[1].values[i], deptCols[2].values[i]]) }}>
                    <Columns labels={deptsUsed} series={deptCols} height={240} active={f.dept ? deptsUsed.indexOf(f.dept) : null} onPick={i => toggle({ dept: deptsUsed[i] })} />
                  </Panel>
                </Reveal>
                <Reveal i={1} className="lg:col-span-4">
                  <Panel title="DEPT × STAGE" subtitle="งานค้างต่อแผนกและขั้น SPTT" table={{ head: ["DEPT", "#1", "#2", "#3", "#4"], rows: deptsUsed.map(d => [d, ...[1, 2, 3, 4].map(s => tasks.filter(t => t.stage === s && t.status !== "ACCEPTED" && (t.depts ?? "").split(",").includes(d)).length)]) }}>
                    <DeptHeat tasks={tasks} depts={deptsUsed} active={f} onPick={(dept, stage) => toggle({ dept, stage })} />
                  </Panel>
                </Reveal>
                <Reveal i={2} className="lg:col-span-3">
                  <Panel title="STATUS" table={{ head: ["STATUS", "TASKS"], rows: statusSlices.map(s => [s.label, s.value]) }}>
                    <Donut slices={statusSlices} title="TASKS" active={f.status ?? null} onPick={k => toggle({ status: k as TaskStatus })} />
                  </Panel>
                </Reveal>
              </div>
            </Section>

            <Section id="plan" title="SCHEDULE" hint="งานที่ใกล้ครบกำหนดและงานที่ล่าช้า">
              <div className="grid gap-4 lg:grid-cols-2">
                <Reveal i={0}>
                  <Panel title={`DUE IN ${win} DAYS`} actions={<PillSwitch value={win} onChange={setWin} label="WINDOW" options={[{ v: "7", l: "7 DAYS" }, { v: "14", l: "14 DAYS" }]} />}
                    table={{ head: ["SPTT", "TASK", "DUE"], rows: dueList.map(t => [`#${t.stage}`, t.taskTitle, dueOf(t)]) }}>
                    <TaskList tasks={dueList} empty={`ไม่มีงานครบกำหนดใน ${win} วัน`} projectID={pid} />
                  </Panel>
                </Reveal>
                <Reveal i={1}>
                  <Panel title="LATE" subtitle={`${lateList.length} งานเลยกำหนด`} actions={lateList.length ? <button type="button" onClick={() => toggle({ due: "late" })} className="rounded-full bg-[#fdecec] px-3 py-1 text-[11px] font-extrabold text-[#b91c1c] hover:bg-[#fbd9d9]">FILTER TABLE</button> : undefined}
                    table={{ head: ["SPTT", "TASK", "DUE"], rows: lateList.map(t => [`#${t.stage}`, t.taskTitle, dueOf(t)]) }}>
                    <TaskList tasks={lateList} empty="ไม่มีงานล่าช้า" projectID={pid} />
                  </Panel>
                </Reveal>
              </div>
            </Section>
          </>
        )}

        <Section id="issues" title="TOP ISSUES" hint="ปัญหาสำคัญของโมเดลที่เลือก สำหรับรายงานลูกค้า">
          <Reveal>
            <Panel title="TOP ISSUES" subtitle={`${sel?.project.projectName ?? ""}`} table={{ head: ["MODEL", "AREA", "ISSUE", "OWNER", "DUE", "STATUS"], rows: issues.map(p => [models.find(m => m.project.projectID === p.projectID)?.project.projectName, p.area, p.title, p.ownerName, p.dueDate, p.status]) }}>
              {issues.length === 0 ? <Empty>ไม่มี Top issue</Empty> : (
                <ul className="grid gap-2">
                  {issues.map(p => (
                    <li key={p.problemID}>
                      <Link href={`/npi/projects/${p.projectID}?tab=issues`} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl border border-[#e2e4f0] px-3 py-2.5 transition-colors duration-200 hover:bg-[#f7f9ff]">
                        <span className="rounded-md bg-[#f1ebfe] px-2 py-0.5 text-[10px] font-extrabold text-[#4c1d95]">{p.area}</span>
                        <span className="min-w-0"><span className="block truncate text-sm font-extrabold text-ink">{p.title}</span><span className="block truncate text-[11px] font-semibold text-ink-soft">{models.find(m => m.project.projectID === p.projectID)?.project.projectName} · {p.ownerName ?? "-"} · DUE {p.dueDate ?? "-"}</span></span>
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${p.status === "COMPLETED" ? "bg-[#e8f8ee] text-[#166534]" : p.dueDate && p.dueDate < new Date().toISOString().slice(0, 10) ? "bg-[#fdecec] text-[#b91c1c]" : "bg-[#fef9db] text-[#713f12]"}`}>{PROBLEM_STATUS_LABEL[p.status].en}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </Reveal>
        </Section>

        {sel && (
          <Section id="tasks" title="TASKS" hint={`${sel.project.projectName} · ${table.length} / ${tasks.length}`}>
            {chip.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {chip.map(([k, v]) => <span key={k} className="rounded-full bg-[#eef3fd] px-3 py-1 text-[11px] font-extrabold uppercase text-[#1f2350]">{k}: {String(v)}</span>)}
                <button type="button" onClick={() => setF({})} className="rounded-full border border-[#dbe4f5] px-3 py-1 text-[11px] font-extrabold text-[#4b5b8f] hover:bg-[#f3f6fd]">CLEAR</button>
              </div>
            )}
            <Reveal>
              <Panel title="TASK LIST" bodyClass="p-3"><TaskTable tasks={table} projectID={pid} /></Panel>
            </Reveal>
          </Section>
        )}
      </PageBody>
    </LiveReveal>
  );
}
