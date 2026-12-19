"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/notifications/Toasts";
import AddProblemForm from "../../../_kit/AddProblemForm";
import { NpiSymbol } from "../../../_kit/NpiSymbol";
import { listOpt, msg, problemBody, useNpiData, type PrepItemRow, type PrepPart, type ProblemRow } from "../../../_kit/npiApi";
import { PROBLEM_STATUS_LABEL, PROGRESS_STEPS, type ProblemStatus } from "@/lib/npi";

const fmt = (d: string | null) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(2, 4) : "-");
const inp = "h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
const LABEL: Record<string, string> = { DIE: "DIE", JIG: "JIG", CF: "C/F", LAYOUT: "LINE LAYOUT", MAT: "MATERIAL" };
const RES = ["", "PASS", "NOT_PASS"] as const;

// Slide-down detail of one milestone (TOOLING: DIE JIG C/F LINE LAYOUT MATERIAL; others: their steps) + problem list.
export default function ToolingPanel({ projectId, part, milestone, canEdit, canAdd, onClose, onChanged }: { projectId: number; part: PrepPart; milestone: string; canEdit: boolean; canAdd: boolean; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setOpen(true)); return () => cancelAnimationFrame(r); }, []);
  const items = part.milestones.find((m) => m.milestone === milestone)?.items ?? [];
  const probs = useNpiData<ProblemRow[]>(`/npi/projects/${projectId}/problems`, { area: "PREP" }, listOpt((p: ProblemRow) => p.problemId));
  const problems = (probs.data ?? []).filter((p) => p.npiPartId === part.npiPartId);

  const patch = async (it: PrepItemRow, v: Partial<PrepItemRow>) => {
    const m = { ...it, ...v };
    try {
      await api(`/npi/projects/${projectId}/prep/${it.prepItemId}`, { method: "PUT", body: { planStart: m.planStart?.slice(0, 10) ?? null, planFinish: m.planFinish?.slice(0, 10) ?? null, actualFinish: m.actualFinish?.slice(0, 10) ?? null, progress: m.progress, result: m.result } });
      onChanged();
    } catch (e) { toast.show(milestone, msg(e), "error"); }
  };
  const addProblem = async (b: { title: string; action: string | null; ownerUserId: string | null; dueDate: string | null }) => {
    try {
      await api(`/npi/projects/${projectId}/problems`, { method: "POST", body: { area: "PREP", npiPartId: part.npiPartId, ...b, status: "WAITING", isTopIssue: false } });
      void probs.reload();
    } catch (e) { toast.show("PROBLEMS", msg(e), "error"); return false; }
  };
  const setStatus = async (p: ProblemRow, status: ProblemStatus) => {
    try { await api(`/npi/projects/${projectId}/problems/${p.problemId}`, { method: "PUT", body: problemBody(p, { status }) }); void probs.reload(); }
    catch (e) { toast.show("PROBLEMS", msg(e), "error"); }
  };

  return (
    <div className={`grid transition-[grid-template-rows,opacity] duration-[450ms] [transition-timing-function:var(--ease-drop)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
      <div className="min-h-0 overflow-hidden">
        <section data-in className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={`${milestone} ${part.partNo}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[.04em] text-slate-800">{milestone} · {part.partNo} <span className="font-normal normal-case text-slate-500">{part.partName}</span></h3>
            <button onClick={onClose} className="h-9 rounded-full px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500" aria-label={`ปิดรายละเอียด ${milestone}`}>CLOSE</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {items.map((it, n) => {
              const l = it.label ?? LABEL[it.itemKey] ?? it.itemKey;
              const hs = it.symbols?.find((x) => x.code === it.symbol);
              return (
                <div key={it.prepItemId} data-key={`i${it.prepItemId}`} className="rounded-xl border border-slate-200 p-3" style={it.headColor ? { borderTopColor: it.headColor, borderTopWidth: 4 } : undefined}>
                  {(n === 0 || items[n - 1].groupName !== it.groupName) && it.groupName && <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">{it.groupName}</div>}
                  <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold tracking-wide text-slate-700">{l}</span><NpiSymbol code={it.symbol} withLabel shape={hs?.shape} color={hs?.color} /></div>
                  <div className="mb-1 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={it.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${l} ความคืบหน้า`}>
                    <div className="si-bar h-full rounded-full bg-indigo-500" style={{ width: `${it.progress}%`, ["--d" as string]: `${n * 60}ms` }} />
                  </div>
                  <div className="mb-2 text-[12px] tabular-nums text-slate-600">{it.progress}% · {fmt(it.planStart)} – {fmt(it.planFinish)}{it.hasResult && <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${it.result === "PASS" ? "bg-emerald-100 text-emerald-800" : it.result === "NOT_PASS" ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-600"}`}>{it.result === "NOT_PASS" ? "NOT PASS" : it.result ?? "WAITING"}</span>}</div>
                  {canEdit && (
                    <div className="grid gap-1.5">
                      <div className="flex gap-1" role="group" aria-label="ความคืบหน้า">
                        {PROGRESS_STEPS.map((p) => (
                          <button key={p} onClick={() => void patch(it, { progress: p, actualFinish: p === 100 ? new Date().toISOString().slice(0, 10) : null })} aria-pressed={it.progress === p}
                            className={`h-9 flex-1 rounded-lg text-xs font-bold focus-visible:ring-2 focus-visible:ring-indigo-500 ${it.progress === p ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{p}</button>
                        ))}
                      </div>
                      <input type="date" className={inp} value={it.planStart?.slice(0, 10) ?? ""} onChange={(e) => void patch(it, { planStart: e.target.value || null })} aria-label={`${l} START`} />
                      {it.hasResult && <select aria-label={`${l} RESULT`} className={inp} value={it.result ?? ""} onChange={(e) => void patch(it, { result: (e.target.value || null) as PrepItemRow["result"] })}>{RES.map((r) => <option key={r} value={r}>{r ? r.replace("_", " ") : "RESULT"}</option>)}</select>}
                      <input type="date" className={inp} value={it.planFinish?.slice(0, 10) ?? ""} onChange={(e) => void patch(it, { planFinish: e.target.value || null })} aria-label={`${l} FINISH`} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <h4 className="mb-2 mt-4 text-[13px] font-semibold uppercase tracking-[.04em] text-slate-800">PROBLEMS</h4>
          {probs.err && !probs.data ? <p role="alert" className="text-sm text-rose-600">โหลดข้อมูลไม่สำเร็จ <button className="font-bold underline" onClick={() => void probs.reload()}>RETRY</button></p>
            : problems.length === 0 ? <p className="text-sm text-slate-500">ไม่มีปัญหาที่รายงาน</p> : (
            <ul className="grid gap-1.5">
              {problems.map((p) => (
                <li key={p.problemId} data-key={p.problemId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">{p.title}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.isDelay ? "bg-rose-100 text-rose-800" : p.status === "COMPLETED" ? "bg-emerald-100 text-emerald-800" : "bg-blue-100 text-blue-800"}`}>{p.isDelay ? "DELAY" : PROBLEM_STATUS_LABEL[p.status].en}</span>
                  {canEdit && (
                    <select aria-label="สถานะปัญหา" className={inp} value={p.status} onChange={(e) => void setStatus(p, e.target.value as ProblemStatus)}>
                      {(Object.keys(PROBLEM_STATUS_LABEL) as ProblemStatus[]).map((s) => <option key={s} value={s}>{PROBLEM_STATUS_LABEL[s].en}</option>)}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canAdd && (
            <div className="mt-2"><AddProblemForm onAdd={addProblem} placeholder="ปัญหาใหม่ (ชิ้นงานนี้)" /></div>
          )}
        </section>
      </div>
    </div>
  );
}
