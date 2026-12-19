"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveReveal, Reveal } from "@/components/motion/Reveal";
import { useToast } from "@/components/notifications/Toasts";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { STAGES, stagePct, type Progress, type Task } from "@/lib/npi";
import { actTask, loadSptt, loadTasks, saveTask, type SpttData, type TaskPatch } from "./data";
import { deptList, groupSections, sendMissing } from "./helpers";
import { TaskEditor } from "./TaskEditor";
import { TaskRow } from "./TaskRow";
import "./sptt.css";

const chip = "h-8 rounded-full px-3.5 text-[11px] font-extrabold tracking-wide transition active:scale-95";

export default function SpttTab({ projectId }: { projectId: number }) {
  const { me } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<SpttData | null>(null);
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [dept, setDept] = useState("");
  const [openSec, setOpenSec] = useState<Record<string, boolean>>({});
  const [openId, setOpenId] = useState<number | null>(null);
  const ref = useRef<SpttData | null>(null);
  const seq = useRef(0);
  const busy = useRef(0);
  const dirty = useRef(false); // a live refresh dropped while a write was in flight
  const who = useMemo(() => ({ id: me?.userId ?? "", name: me?.userName ?? "" }), [me?.userId, me?.userName]);

  const load = useCallback(async (quiet: boolean) => {
    const n = ++seq.current;
    try {
      const prev0 = ref.current;
      const d = quiet && prev0 ? { ...prev0, tasks: await loadTasks(projectId) } : await loadSptt(projectId);
      if (n !== seq.current) return;
      if (busy.current > 0) { dirty.current = true; return; } // stale reply / a write is in flight
      const prev = ref.current;
      const tasks = prev ? mergeByKey(prev.tasks, d.tasks, (t) => t.taskID) : d.tasks;
      if (prev && quiet) flashKeys(changedKeys(prev.tasks, d.tasks, (t) => t.taskID));
      const next = { ...d, tasks };
      ref.current = next;
      setData(next);
    } catch (e) { if (!quiet) toast.show("โหลดข้อมูลไม่สำเร็จ", (e as Error).message, "error"); }
  }, [projectId, toast]);
  useEffect(() => { void load(false); }, [load]);
  useLive(["npi"], () => load(true));

  const apply = useCallback((n: Task) => {
    const d = ref.current;
    if (!d) return;
    const next = { ...d, tasks: d.tasks.map(x => (x.taskID === n.taskID ? n : x)) };
    ref.current = next;
    setData(next);
  }, []);

  // optimistic write: show now, revert on failure, 409 = someone else changed it first
  const run = useCallback(async (t: Task, opt: Partial<Task> | null, fn: () => Promise<Task>): Promise<boolean> => {
    busy.current++;
    if (opt) apply({ ...t, ...opt });
    try { apply(await fn()); return true; }
    catch (e) {
      apply(t);
      if (e instanceof ApiError && e.status === 409) toast.show("มีคนแก้ไขก่อนหน้า", "มีคนแก้ไขก่อนหน้า กด RELOAD", "warn", { onClick: () => void load(false) });
      else toast.show("บันทึกไม่สำเร็จ", (e as Error).message, "error");
      return false;
    } finally { if (--busy.current === 0 && dirty.current) { dirty.current = false; void load(true); } }
  }, [apply, load, toast]);

  const find = (id: number) => ref.current?.tasks.find(t => t.taskID === id);
  const onPatch = useCallback((t: Task, p: TaskPatch) => void run(t, p, () => saveTask(t, p)), [run]);
  const onAct = useCallback((t: Task, a: "send" | "accept" | "reject" | "reopen", remark?: string) => run(t, null, () => actTask(t, a, remark)), [run]);
  const onProgress = useCallback((id: number, p: Progress) => { const t = find(id); if (t) onPatch(t, { progress: p }); }, [onPatch]);
  const onSend = useCallback((id: number) => { const t = find(id); if (t && !sendMissing(t).length) void onAct(t, "send"); }, [onAct]);
  const onOpen = useCallback((id: number) => setOpenId(o => (o === id ? null : id)), []);

  const tasks = data?.tasks;
  const inStage = useMemo(() => (tasks ?? []).filter(t => t.stage === stage), [tasks, stage]);
  const depts = useMemo(() => [...new Set(inStage.flatMap(deptList))].sort(), [inStage]);
  const sections = useMemo(() => groupSections(dept ? inStage.filter(t => deptList(t).includes(dept)) : inStage), [inStage, dept]);

  if (!data) return <div className="py-16 text-center text-sm text-gray-400">กำลังโหลด...</div>;
  const canEdit = !!me?.can.npiEdit;
  const sectionOpen = (name: string, ix: number) => openSec[name] ?? ix === 0; // first section open by default

  return (
    <div className="npi-wrap space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STAGES.map(s => (
          <button key={s.n} type="button" onClick={() => { setStage(s.n); setDept(""); setOpenId(null); }} aria-pressed={stage === s.n} title={s.sub}
            className={`${chip} ${stage === s.n ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow" : "bg-white text-gray-600 ring-1 ring-violet-200 hover:bg-violet-50"}`}>
            {s.label} <span className="ml-1 opacity-70">{stagePct(data.tasks, s.n)}%</span>
          </button>
        ))}
        <button type="button" onClick={() => void load(false)} className={`${chip} ml-auto bg-white text-gray-600 ring-1 ring-gray-200`}>RELOAD</button>
      </div>
      {depts.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="DEPARTMENT">
          {["", ...depts].map(d => (
            <button key={d || "all"} type="button" onClick={() => setDept(d)} aria-pressed={dept === d}
              className={`${chip} h-7 px-3 ${dept === d ? "bg-violet-600 text-white" : "bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>{d || "ALL"}</button>
          ))}
        </div>
      )}

      <div className="npi-scroll">
        <div className="npi-inner">
          <div className="npi-head" aria-hidden="true">
            {["NO", "TASK", "START", "FINISH", "REVISE", "RESPONSE", "EVIDENCE", "STATUS", "PROGRESS", "EVA", "LAST CHANGED", "EXAM", ""].map((h, i) => <div key={i}>{h}</div>)}
          </div>
          <LiveReveal>
            {sections.map((s, si) => {
              const open = sectionOpen(s.name, si);
              return (
                <Reveal key={s.name} i={0} className="mt-3 overflow-hidden rounded-2xl border border-violet-100 bg-white">
                  <button type="button" aria-expanded={open} onClick={() => setOpenSec(o => ({ ...o, [s.name]: !open }))}
                    className="flex w-full items-center gap-3 bg-[#f7f5fb] px-4 py-3 text-left transition hover:bg-violet-50">
                    <span className={`text-violet-600 transition-transform duration-300 ${open ? "rotate-90" : ""}`}>▶</span>
                    <span className="min-w-0 flex-1 text-[13px] font-extrabold text-gray-800">{s.name}</span>
                    <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-gray-200 sm:block"><span className="block h-full origin-left bg-emerald-500" style={{ width: `${(s.done / s.tasks.length) * 100}%` }} /></span>
                    <span className="text-[11px] font-extrabold text-gray-500">{s.done}/{s.tasks.length}</span>
                  </button>
                  {open && (
                    <div className="npi-fold">
                      {s.tasks.map((t, i) => (
                        <div key={t.taskID}>
                          <TaskRow t={t} no={i + 1} i={i} open={openId === t.taskID} canEdit={canEdit} leaderName={data.project.leaderName} onOpen={onOpen} onProgress={onProgress} onSend={onSend} />
                          {openId === t.taskID && (
                            <TaskEditor t={t} leaderUserID={data.project.leaderUserID} leaderName={data.project.leaderName} users={data.users} parts={data.parts} me={who} canEdit={canEdit}
                              canApproveRight={!!me?.can.npiApprove} canAdmin={!!me?.can.npiAdmin} canDelete={!!me?.can.npiDelete} onPatch={onPatch} onAct={onAct} onTask={apply} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </Reveal>
              );
            })}
          </LiveReveal>
          {!sections.length && <div className="py-12 text-center text-sm text-gray-400">ไม่มีงานในขั้นตอนนี้</div>}
        </div>
      </div>
    </div>
  );
}
