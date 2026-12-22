"use client";

import { memo } from "react";
import { PROGRESS_STEPS, TASK_STATUS_LABEL, evaOf, isLate, type Progress, type Task, type TaskStatus } from "@/lib/npi";
import { SignChip } from "../../../_kit/SignChip";
import { openNpiSign } from "@/lib/npiSign";
import { approverNames, sendMissing } from "./helpers";

export const fmtDate = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "-");
export const fmtTime = (d: string | null) => (d ? `${fmtDate(d)} ${d.slice(11, 16)}` : "-");

export const STATUS_TONE: Record<TaskStatus, string> = {
  NOT_STARTED: "bg-gray-100 text-gray-600",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  SUBMITTED: "bg-amber-50 text-amber-700",
  ACCEPTED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-red-50 text-red-700",
};
/** SUBMITTED / ACCEPTED rows are read-only for members (R8) */
export const isLocked = (s: TaskStatus) => s === "SUBMITTED" || s === "ACCEPTED";

type Props = {
  t: Task;
  no: number;
  i: number;
  open: boolean;
  canEdit: boolean;
  leaderName: string;
  onOpen: (id: number) => void;
  onProgress: (id: number, p: Progress) => void;
  onSend: (id: number) => void;
};

export const TaskRow = memo(function TaskRow({ t, no, i, open, canEdit, leaderName, onOpen, onProgress, onSend }: Props) {
  const locked = isLocked(t.status);
  const missing = sendMissing(t);
  const sendable = canEdit && (t.status === "IN_PROGRESS" || t.status === "REJECTED");
  const eva = evaOf(t.status);
  const late = isLate(t);
  const lbl = (s: string) => <span className="npi-lbl">{s}</span>;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div
      data-key={t.taskID}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onClick={() => onOpen(t.taskID)}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(t.taskID); } }}
      className={`npi-row ${open ? "is-open" : ""} ${t.status === "REJECTED" ? "is-rej" : ""}`}
      style={{ "--d": `${Math.min(i, 8) * 40}ms` } as React.CSSProperties}
    >
      <div className="hidden font-bold text-gray-400 lg:block">{no}</div>
      <div className="npi-c-task min-w-0 text-gray-800">
        <span className="break-words">{t.taskTitle}</span>
        {t.revisionNo > 0 && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700" title="จำนวนครั้งที่ถูกส่งกลับแก้ไข">REV {t.revisionNo}</span>}
        {late && <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-700">LATE</span>}
        {t.status !== "NOT_STARTED" && t.status !== "IN_PROGRESS" && (
          <div className="mt-1"><SignChip status={t.status} who={approverNames(leaderName, t.responseName)} last={t.lastStatusAt ? { byName: t.lastStatusByName ?? "", at: t.lastStatusAt, remark: t.lastRemark ?? null } : null} /></div>
        )}
      </div>
      <div>{lbl("START")}{fmtDate(t.startDate)}</div>
      <div>{lbl("FINISH")}{fmtDate(t.finishDate)}</div>
      <div>{lbl("REVISE")}{fmtDate(t.reviseDate)}</div>
      <div className="min-w-0 truncate">{lbl("RESPONSE")}{t.responseName ?? "-"}</div>
      <div>{lbl("EVIDENCE")}<span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700">{t.evidenceCount} ไฟล์</span></div>
      <div>{lbl("STATUS")}<span className={`inline-block rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-wide ${STATUS_TONE[t.status]}`}>{TASK_STATUS_LABEL[t.status].en}</span></div>
      <div className="npi-c-wide" onClick={stop} onKeyDown={stop}>
        {lbl("PROGRESS")}
        <div className="flex gap-1" role="group" aria-label="PROGRESS">
          {PROGRESS_STEPS.map((p) => (
            <button key={p} type="button" disabled={!canEdit || locked} onClick={() => onProgress(t.taskID, p)} aria-pressed={t.progress === p}
              className={`h-7 min-w-8 rounded-full px-1.5 text-[10px] font-extrabold transition active:scale-95 disabled:cursor-not-allowed ${(p === 0 ? t.progress === 0 : t.progress >= p) ? "bg-violet-600 text-white" : "bg-gray-100 text-gray-500 hover:bg-violet-100"} ${locked ? "opacity-60" : ""}`}>
              {p}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 lg:block">{lbl("EVA")}<span title={eva === "GREEN" ? "อนุมัติแล้ว" : eva === "RED" ? "ส่งกลับแก้ไข" : "-"} className={`inline-block size-3.5 rounded-full ${eva === "GREEN" ? "bg-emerald-500" : eva === "RED" ? "bg-red-500" : "border border-gray-300"}`} /></div>
      <div className="text-[11px] leading-tight text-gray-500">{lbl("LAST CHANGED")}{fmtTime(t.lastStatusAt)}{t.lastStatusByName && <div className="truncate">{t.lastStatusByName}</div>}</div>
      <div>{lbl("EXAM")}<span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${t.examCount ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-400"}`}>{t.examCount ? "PDF" : "-"}</span></div>
      <div className="npi-c-wide flex items-center gap-1.5" onClick={stop} onKeyDown={stop}>
        {(t.status === "SUBMITTED" || t.status === "ACCEPTED") && <button type="button" onClick={() => openNpiSign(t.taskID)} className="h-8 rounded-full bg-violet-100 px-3 text-[11px] font-extrabold tracking-wide text-violet-700 transition active:scale-95">PREVIEW</button>}
        <button type="button" disabled={!sendable || missing.length > 0} onClick={() => onSend(t.taskID)}
          title={!sendable ? undefined : missing.length ? `ยังส่งไม่ได้ ขาด:\n- ${missing.join("\n- ")}` : "ส่งตรวจ"}
          className="h-8 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-[11px] font-extrabold tracking-wide text-white transition active:scale-95 disabled:opacity-30">
          SEND
        </button>
      </div>
    </div>
  );
});
