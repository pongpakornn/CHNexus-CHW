"use client";
/* eslint-disable @next/next/no-img-element -- blob URL, next/image cannot optimise it */

import dynamic from "next/dynamic";
import { api } from "@/lib/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { DateField } from "@/components/forms/DateField";
import { MenuSelect } from "@/components/dropdowns/MenuSelect";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { useToast } from "@/components/notifications/Toasts";
import { PROGRESS_STEPS, type FileKind, type NpiFile, type Part, type Progress, type Task, type TaskHistory, type UserOpt } from "@/lib/npi";
import { loadFiles, loadHistory, openFile, removeFile, uploadFile, type TaskPatch, type Who } from "./data";
import { useLookups } from "../../../_kit/npiApi";
import { SignChip } from "../../../_kit/SignChip";
import { openNpiSign } from "@/lib/npiSign";
import { approverNames, canApproveTask, sendMissing } from "./helpers";
import { fmtTime, isLocked } from "./TaskRow";

const EVIDENCE_ACCEPT = ".doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.pdf,.csv,.txt,.png,.jpg,.jpeg,.zip";
const PartModelViewer = dynamic(() => import("@/app/(app)/master/product/model3d/PartModelViewer"), { ssr: false });
const lbl = "text-[10px] font-extrabold tracking-wider text-gray-500";
const pill = "h-9 rounded-full px-4 text-[11px] font-extrabold tracking-wide transition active:scale-95 disabled:opacity-30";

type Props = {
  t: Task;
  leaderUserID: string;
  leaderName: string;
  users: UserOpt[];
  parts: Part[];
  me: Who;
  canEdit: boolean;
  canApproveRight: boolean;
  canAdmin: boolean;
  canDelete: boolean;
  onPatch: (t: Task, p: TaskPatch) => void;
  onAct: (t: Task, act: "send" | "accept" | "reject" | "reopen", remark?: string) => Promise<boolean>;
  onTask: (t: Task) => void;
};

export function TaskEditor({ t, leaderUserID, leaderName, parts, me, canEdit, canApproveRight, canAdmin, canDelete, onPatch, onAct, onTask }: Props) {
  const toast = useToast();
  const [hist, setHist] = useState<TaskHistory[]>([]);
  const [files, setFiles] = useState<NpiFile[]>([]);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const [model, setModel] = useState(false);
  const [thumbRaw, setThumb] = useState<{ pid: number; url: string } | null>(null);

  const reload = useCallback(() => {
    const n = ++seq.current;
    void Promise.all([loadHistory(t.taskID), loadFiles(t)]).then(([h, f]) => { if (n === seq.current) { setHist(h); setFiles(f); } }).catch(() => {});
  }, [t]);
  // history / files re-read when the status or counts change, not on every keystroke
  useEffect(reload, [t.taskID, t.status, t.revisionNo, t.evidenceCount, t.examCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const partId = t.npiPartID, hasImg = !!parts.find(p => p.npiPartID === partId)?.imageFileName;
  // part picture = blob of its newest IMAGE file
  useEffect(() => {
    let url: string | null = null, dead = false;
    if (partId && hasImg)
      void (async () => {
        const fl = await api<NpiFile[]>(`/npi/projects/${t.projectID}/files`, { query: { npiPartId: partId } });
        const f = fl.find(x => x.kind === "IMAGE");
        if (!f) return;
        const r = await fetch(`/api/npi/files/${f.fileID}`, { credentials: "same-origin" });
        if (r.ok && !dead) { url = URL.createObjectURL(await r.blob()); setThumb({ pid: partId, url }); }
      })().catch(() => {});
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [partId, hasImg, t.projectID]);

  const thumb = thumbRaw && thumbRaw.pid === partId ? thumbRaw.url : null;
  const lastDecision = hist.find(h => h.action === "ACCEPT" || h.action === "REJECT") ?? null;
  const locked = isLocked(t.status);
  const edit = canEdit && !locked;
  const sender = t.submittedBy;
  const isApprover = canApproveRight && (canApproveTask(me.id, leaderUserID, t, sender) || (canAdmin && me.id !== sender));
  const missing = sendMissing(t);
  const part = parts.find(p => p.npiPartID === t.npiPartID) ?? null;
  // pool-filtered list; a saved user outside the pool still shows (old data)
  const resp = useLookups()?.responders; // pool from SETUP; undefined while loading = show only the current value, never all users
  const pool = resp ?? [];
  const respOpts = [{ value: "", label: "- เลือกผู้รับผิดชอบ -" }, ...pool.map(u => ({ value: u.userID, label: [u.fullName, u.position, u.section ?? u.department].filter(Boolean).join(" · ") })),
    ...(t.responseUserID && !pool.some(u => u.userID === t.responseUserID) ? [{ value: t.responseUserID, label: `${t.responseName ?? t.responseUserID}${resp ? " (นอกกลุ่ม)" : ""}` }] : [])];

  const up = async (kind: FileKind, list: FileList | null) => {
    const f = list?.[0];
    if (!f) return;
    if (kind === "EXAM" && !/\.pdf$/i.test(f.name)) return toast.show("EXAM", "เอกสาร EXAM ต้องเป็นไฟล์ PDF เท่านั้น", "warn");
    if (f.size > 25 * 1024 * 1024) return toast.show("ไฟล์ใหญ่เกินไป", "ขนาดไฟล์สูงสุด 25 MB", "warn");
    setBusy(true);
    try {
      onTask(await uploadFile(t, kind, f));
      reload();
    } catch (e) { toast.show("อัปโหลดไม่สำเร็จ", (e as Error).message, "error"); }
    finally { setBusy(false); }
  };
  const del = async (f: NpiFile) => {
    try { onTask(await removeFile(t, f)); reload(); } catch (e) { toast.show("ลบไฟล์ไม่สำเร็จ", (e as Error).message, "error"); }
  };
  const act = async (a: "accept" | "reject" | "reopen") => {
    if ((a === "reject" || a === "reopen") && !remark.trim()) return toast.show("ต้องระบุเหตุผล", a === "reject" ? "ระบุปัญหาที่พบก่อนส่งกลับแก้ไข" : "ระบุเหตุผลที่เปิดงานใหม่", "warn");
    setBusy(true);
    if (await onAct(t, a, remark.trim() || undefined)) setRemark("");
    setBusy(false);
  };

  const fileChips = (kind: FileKind) => files.filter(f => f.kind === kind).map(f => (
    <span key={f.fileID} className="inline-flex max-w-full items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-violet-700 ring-1 ring-violet-200">
      <button type="button" className="truncate hover:underline" onClick={() => void openFile(f).catch(e => toast.show("เปิดไฟล์ไม่สำเร็จ", (e as Error).message, "error"))}>{f.fileName}</button>
      <span className="text-[9px] text-gray-400">R{f.revisionNo}</span>
      {edit && canDelete && <button type="button" aria-label="ลบไฟล์" className="text-gray-400 hover:text-red-600" onClick={() => void del(f)}>✕</button>}
    </span>
  ));
  const uploader = (kind: FileKind, accept: string, text: string) => (
    <label className={`${pill} inline-flex cursor-pointer items-center bg-violet-100 text-violet-700 hover:bg-violet-200 ${!edit || busy ? "pointer-events-none opacity-30" : ""}`}>
      {text}
      <input type="file" accept={accept} className="sr-only" disabled={!edit || busy} onChange={(e) => { void up(kind, e.target.files); e.target.value = ""; }} />
    </label>
  );

  // revisions newest first: current stays open, older collapsed
  const revs = [...new Set(hist.map(h => h.revisionNo))].sort((a, b) => b - a);

  return (
    <div className="npi-editor border-t border-violet-200 bg-[#f4f0fc] px-3 py-4 sm:px-5" onClick={(e) => e.stopPropagation()}>
      <div className="grid gap-4 md:grid-cols-3" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div className="space-y-3">
          <div className={lbl}>DATES</div>
          <div className={edit ? "" : "pointer-events-none opacity-60"}>
            <DateField label="START" value={t.startDate?.slice(0, 10) ?? ""} onChange={(v) => onPatch(t, { startDate: v || null })} />
            <div className="h-2" />
            <DateField label="FINISH" value={t.finishDate?.slice(0, 10) ?? ""} onChange={(v) => onPatch(t, { finishDate: v || null })} />
            <div className="h-2" />
            <DateField label="REVISE" value={t.reviseDate?.slice(0, 10) ?? ""} onChange={(v) => onPatch(t, { reviseDate: v || null })} />
          </div>
        </div>
        <div className="space-y-3">
          <div className={lbl}>RESPONSE</div>
          <ComboBox ariaLabel="RESPONSE" disabled={!edit} value={t.responseUserID ?? ""} onChange={(v) => onPatch(t, { responseUserID: v || null })} options={respOpts} placeholder="พิมพ์ชื่อเพื่อค้นหาผู้รับผิดชอบ" />
          <div className={lbl}>PROGRESS</div>
          <div className="flex gap-1.5">
            {PROGRESS_STEPS.map((p: Progress) => (
              <button key={p} type="button" disabled={!edit} onClick={() => onPatch(t, { progress: p })} className={`${pill} h-8 ${(p === 0 ? t.progress === 0 : t.progress >= p) ? "bg-violet-600 text-white" : "bg-white text-gray-500 ring-1 ring-gray-200"}`}>{p}%</button>
            ))}
          </div>
          <div className={lbl}>PART LINK (OPTIONAL)</div>
          <MenuSelect compact label="PART" disabled={!edit} value={String(t.npiPartID ?? "")} onChange={(v) => onPatch(t, { npiPartID: v ? Number(v) : null })}
            options={[{ value: "", label: "- ไม่ผูกชิ้นงาน -" }, ...parts.map(p => ({ value: String(p.npiPartID), label: `${p.partNo}${p.partName ? ` - ${p.partName}` : ""}` }))]} />
          {part && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-600">
              {thumb ? <img src={thumb} alt={part.imageFileName ?? ""} className="h-16 w-24 rounded-lg bg-white object-contain ring-1 ring-gray-200" /> : part.imageFileName && <span className="rounded-full bg-white px-2.5 py-1 font-bold ring-1 ring-gray-200">IMAGE: {part.imageFileName}</span>}
              <button type="button" onClick={() => setModel(true)} className={`${pill} h-7 bg-indigo-600 text-white`}>3D MODEL</button>
            </div>
          )}
        </div>
        <div className="space-y-3">
          <div className={lbl}>EVIDENCE (ไฟล์ Office / PDF / รูป)</div>
          <div className="flex flex-wrap gap-1.5">{fileChips("EVIDENCE")}{uploader("EVIDENCE", EVIDENCE_ACCEPT, "+ UPLOAD EVIDENCE")}</div>
          <div className={lbl}>EXAM (PDF เอกสารทางการ)</div>
          <div className="flex flex-wrap gap-1.5">{fileChips("EXAM")}{uploader("EXAM", ".pdf,application/pdf", "+ UPLOAD EXAM PDF")}</div>
          {(t.status === "IN_PROGRESS" || t.status === "REJECTED") && missing.length > 0 && (
            <div className="rounded-xl bg-amber-50 p-3 text-[11px] text-amber-800">ยังส่งตรวจไม่ได้ ขาด:<ul className="ml-4 list-disc">{missing.map(m => <li key={m}>{m}</li>)}</ul></div>
          )}
        </div>
      </div>

      {t.status !== "NOT_STARTED" && t.status !== "IN_PROGRESS" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <SignChip status={t.status} who={approverNames(leaderName, t.responseName)} last={lastDecision} />
          {(t.status === "SUBMITTED" || t.status === "ACCEPTED") && <button type="button" onClick={() => openNpiSign(t.taskID)} className={`${pill} h-8 bg-violet-600 text-white`}>PREVIEW</button>}
        </div>
      )}

      {((isApprover && t.status === "SUBMITTED") || (t.status === "ACCEPTED" && canApproveRight && (isApprover || sender === me.id))) && (
        <div className="mt-4 space-y-2" style={{ "--d": "60ms" } as React.CSSProperties}>
          <div className={lbl}>{t.status === "SUBMITTED" ? "ACCEPT / REJECT" : "REOPEN"} (REJECT / REOPEN ต้องระบุเหตุผล)</div>
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={2} maxLength={1000} placeholder="ปัญหาที่พบ / เหตุผล..." className="w-full rounded-xl border border-violet-200 bg-white p-2.5 text-xs outline-none focus:border-violet-500" />
          <div className="flex flex-wrap gap-2">
            {t.status === "SUBMITTED" ? (<>
              <button type="button" disabled={busy} onClick={() => void act("accept")} className={`${pill} bg-emerald-600 text-white`}>ACCEPT</button>
              <button type="button" disabled={busy} onClick={() => void act("reject")} className={`${pill} bg-red-600 text-white`}>REJECT</button>
            </>) : <button type="button" disabled={busy} onClick={() => void act("reopen")} className={`${pill} bg-gray-700 text-white`}>REOPEN</button>}
          </div>
        </div>
      )}
      {t.status === "SUBMITTED" && !isApprover && canApproveRight && sender === me.id && <p className="mt-3 text-[11px] text-gray-500">คุณเป็นผู้ส่งงานนี้ ไม่สามารถอนุมัติเองได้</p>}

      <div className="mt-4" style={{ "--d": "120ms" } as React.CSSProperties}>
        <div className={lbl}>REVISION HISTORY</div>
        {!revs.length && <p className="mt-1 text-[11px] text-gray-400">ยังไม่มีประวัติ</p>}
        {revs.map((r, ix) => (
          <details key={r} open={ix === 0} className="mt-1.5 rounded-xl bg-white px-3 py-2 ring-1 ring-violet-100">
            <summary className="cursor-pointer text-[11px] font-extrabold text-violet-700">REVISION {r}{ix === 0 ? " (ล่าสุด)" : ""}</summary>
            <ul className="mt-1.5 space-y-1">
              {hist.filter(h => h.revisionNo === r).map(h => (
                <li key={h.historyID} className="text-[11px] text-gray-600">
                  <b className={h.action === "REJECT" ? "text-red-600" : h.action === "ACCEPT" ? "text-emerald-600" : "text-gray-800"}>{h.action}</b> · {h.byName} · {fmtTime(h.at)} · {h.progress}%
                  {h.remark && <div className="ml-3 text-gray-800">{h.remark}</div>}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      {model && part && <PartModelViewer ptId={part.npiPartID} partName={part.partNo} imageUrl={thumb} canEdit={canEdit} glbOnly noSpecs base={`/npi/parts/${part.npiPartID}/model`} onClose={() => setModel(false)} />}
    </div>
  );
}
