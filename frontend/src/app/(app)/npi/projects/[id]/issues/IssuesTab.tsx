"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { LiveReveal, Reveal } from "@/components/motion/Reveal";
import { PROBLEM_STATUS_LABEL, type ProblemArea, type ProblemStatus } from "@/lib/npi";
import AddProblemForm from "../../../_kit/AddProblemForm";
import { listOpt, msg, problemBody, useNpiData, useProjectInfo, type ProblemRow } from "../../../_kit/npiApi";

const sel = "h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
const STATUSES = Object.keys(PROBLEM_STATUS_LABEL) as ProblemStatus[];
const AREAS: ProblemArea[] = ["SPTT", "PREP", "ACCURACY"];
const fmt = (d: string | null) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(2, 4) : "-");

function Chip({ p }: { p: ProblemRow }) {
  const cls = p.isDelay ? "bg-rose-100 text-rose-800" : p.status === "COMPLETED" ? "bg-emerald-100 text-emerald-800" : p.status === "IN_PROGRESS" ? "bg-blue-100 text-blue-800" : "bg-slate-200 text-slate-700";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{p.isDelay ? "DELAY" : PROBLEM_STATUS_LABEL[p.status].en}</span>;
}

export default function IssuesTab({ projectId }: { projectId: number }) {
  const info = useProjectInfo(projectId);
  const toast = useToast();
  const { data, err, reload } = useNpiData<ProblemRow[]>(`/npi/projects/${projectId}/problems`, undefined, listOpt((p: ProblemRow) => p.problemId));
  const [f, setF] = useState<"ALL" | "TOP" | "DELAY">("ALL");
  const [area, setArea] = useState<ProblemArea>("SPTT");
  const { me } = useAuth();
  const dlg = useDialogs();
  const can = info?.can as { edit: boolean; add: boolean; delete?: boolean } | undefined;
  const canEdit = !!me?.can.npiEdit && !!can?.edit, canAdd = !!me?.can.npiAdd && !!can?.add, canDelete = !!me?.can.npiDelete && can?.delete !== false;
  const rows = useMemo(() => (data ?? []).filter((p) => f === "ALL" || (f === "TOP" ? p.isTopIssue : p.isDelay)), [data, f]);

  const put = async (p: ProblemRow, patch: Partial<ProblemRow>) => {
    try { await api(`/npi/projects/${projectId}/problems/${p.problemId}`, { method: "PUT", body: problemBody(p, patch) }); void reload(); }
    catch (e) { toast.show("ISSUES", msg(e), "error"); }
  };
  const add = async (b: { title: string; action: string | null; ownerUserId: string | null; dueDate: string | null }) => {
    try { await api(`/npi/projects/${projectId}/problems`, { method: "POST", body: { area, ...b, status: "WAITING", isTopIssue: false } }); void reload(); }
    catch (e) { toast.show("ISSUES", msg(e), "error"); return false; }
  };
  const del = async (p: ProblemRow) => {
    if (!(await dlg.confirm({ title: "CONFIRM", danger: true, ok: "DELETE", message: `ลบปัญหา "${p.title}"?` }))) return;
    try { await api(`/npi/projects/${projectId}/problems/${p.problemId}`, { method: "DELETE" }); void reload(); }
    catch (e) { toast.show("ISSUES", msg(e), "error"); }
  };
  const delBtn = (p: ProblemRow) => canDelete && <button onClick={() => void del(p)} className="h-9 rounded-full bg-rose-50 px-3 text-xs font-bold text-rose-700 focus-visible:ring-2 focus-visible:ring-rose-500" aria-label={`ลบ ${p.title}`}>DELETE</button>;
  const top = (p: ProblemRow) => (
    <button disabled={!canEdit} onClick={() => void put(p, { isTopIssue: !p.isTopIssue })} aria-pressed={p.isTopIssue} aria-label="TOP ISSUE"
      className={`h-9 rounded-full px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-default ${p.isTopIssue ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-600"}`}>{p.isTopIssue ? "★ TOP" : "☆ TOP"}</button>
  );
  const status = (p: ProblemRow) => canEdit
    ? <select aria-label="สถานะ" className={sel} value={p.status} onChange={(e) => void put(p, { status: e.target.value as ProblemStatus })}>{STATUSES.map((s) => <option key={s} value={s}>{PROBLEM_STATUS_LABEL[s].en}</option>)}</select>
    : null;

  if (!data) return err
    ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void reload()}>RETRY</button></div>
    : <div className="h-56 animate-pulse rounded-xl bg-slate-100" aria-busy />;

  return (
    <LiveReveal>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5" role="group" aria-label="ตัวกรอง">
            {(["ALL", "TOP", "DELAY"] as const).map((k) => <button key={k} aria-pressed={f === k} onClick={() => setF(k)} className={`h-9 rounded-full px-4 text-xs font-bold focus-visible:ring-2 focus-visible:ring-indigo-500 ${f === k ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}>{k === "TOP" ? "TOP ISSUE" : k}</button>)}
          </div>
          {canAdd && (
            <div className="min-w-0 flex-1"><AddProblemForm onAdd={add} lead={<select aria-label="AREA" className={sel} value={area} onChange={(e) => setArea(e.target.value as ProblemArea)}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select>} /></div>
          )}
        </div>
        {rows.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{f === "ALL" ? "ไม่มีปัญหาที่รายงาน" : "ไม่พบปัญหาที่ตรงกับตัวกรอง"}</p> : (
          <Reveal i={0}>
            <div className="hidden overflow-auto rounded-xl border border-slate-200 bg-white md:block">
              <table className="w-full text-[13px]">
                <thead><tr className="bg-slate-700 text-left text-xs uppercase tracking-wide text-white"><th className="px-3 py-2">TOP</th><th className="px-3 py-2">AREA</th><th className="px-3 py-2">PART</th><th className="px-3 py-2">PROBLEM</th><th className="px-3 py-2">ACTION</th><th className="px-3 py-2">OWNER</th><th className="px-3 py-2">DUE</th><th className="px-3 py-2">STATUS</th></tr></thead>
                <tbody>{rows.map((p) => (
                  <tr key={p.problemId} data-key={p.problemId} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{top(p)}</td><td className="px-3">{p.area}</td><td className="px-3">{p.partNo ?? "-"}</td><td className="px-3 font-medium">{p.title}</td><td className="px-3">{p.action ?? "-"}</td><td className="px-3">{p.ownerName ?? "-"}</td><td className="px-3 tabular-nums">{fmt(p.dueDate)}</td>
                    <td className="px-3"><div className="flex items-center gap-2"><Chip p={p} />{status(p)}{delBtn(p)}</div></td>
                  </tr>))}</tbody>
              </table>
            </div>
            <div className="grid gap-3 md:hidden">
              {rows.map((p) => (
                <div key={p.problemId} data-key={p.problemId} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-1 flex items-start justify-between gap-2"><div className="font-semibold">{p.title}</div><Chip p={p} /></div>
                  <div className="mb-2 text-xs text-slate-500">{p.area} · {p.partNo ?? "-"} · {p.ownerName ?? "-"} · ครบกำหนด {fmt(p.dueDate)}</div>
                  <div className="flex items-center gap-2">{top(p)}{status(p)}{delBtn(p)}</div>
                </div>))}
            </div>
          </Reveal>
        )}
      </div>
    </LiveReveal>
  );
}
