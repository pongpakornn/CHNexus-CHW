"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError, download } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { refreshNotifications } from "@/lib/support";
import { STAGES, TASK_STATUS_LABEL, type NpiFile, type ProjectDetail, type Task, type TaskHistory } from "@/lib/npi";
import { fileBlobUrl } from "@/app/(app)/npi/_kit/npiApi";
import { SignChip } from "@/app/(app)/npi/_kit/SignChip";
import { Modal } from "@/components/modals/Modal";
import { ApprovalFlowButton, type ApprStep } from "@/components/flow/ApprovalFlowPreview";
import { DocPop, type PopFile } from "@/components/files/DocPop";
import { useToast } from "@/components/notifications/Toasts";

// NPI sign modal: review one SUBMITTED task = header + flow + SIGN STATUS + current-revision files (image / PDF preview, others download) + history + APPROVE / REJECT
type Data = { task: Task; detail: ProjectDetail; files: NpiFile[]; history: TaskHistory[] };
const IMG = /\.(jpe?g|png|gif|webp|bmp)$/i;
const PDF = /\.pdf$/i;
const when = (s?: string | null) => (s ? new Date(s).toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-");

export function NpiSignModal({ taskId, onClose }: { taskId: number; onClose: () => void }) {
  const toast = useToast();
  const { me } = useAuth();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [pop, setPop] = useState<{ files: PopFile[]; start: number } | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [showHist, setShowHist] = useState(false);

  const load = useCallback(async () => {
    try {
      const task = await api<Task>(`/npi/tasks/${taskId}`);
      const [detail, files, history] = await Promise.all([api<ProjectDetail>(`/npi/projects/${task.projectID}`), api<NpiFile[]>(`/npi/projects/${task.projectID}/files`, { query: { taskId } }), api<TaskHistory[]>(`/npi/tasks/${taskId}/history`)]);
      setD({ task, detail, files, history });
      setErr(null);
      setConflict(false);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "โหลดเอกสารไม่สำเร็จ");
    }
  }, [taskId]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["npi"], load);

  const t = d?.task;
  const project = d?.detail.kpi.project;
  const cur = useMemo(() => (d && t ? d.files.filter((f) => (f.kind === "EVIDENCE" || f.kind === "EXAM") && f.revisionNo === t.revisionNo) : []), [d, t]);
  const lastDecision = d?.history.find((h) => h.action === "ACCEPT" || h.action === "REJECT") ?? null;
  const isMine = !!t && !!me && t.submittedBy === me.userId;
  const isHead = !!me && !!project && !!t && (me.userId === project.leaderUserID || me.userId === t.responseUserID);
  const canDecide = !!d && !!t && t.status === "SUBMITTED" && !isMine && d.detail.can.approve && (isHead || d.detail.can.admin);

  const steps: ApprStep[] = t && project ? [{ key: 1, title: "LEADER / RESPONSE HEAD", users: [project.leaderName, t.responseName].filter((x): x is string => !!x), signed: t.status === "ACCEPTED" && lastDecision ? { name: lastDecision.byName, at: lastDecision.at } : null, rejected: t.status === "REJECTED" }] : [];

  async function open(f: NpiFile) {
    const isImg = IMG.test(f.fileName);
    if (!isImg && !PDF.test(f.fileName)) return void download(`/npi/files/${f.fileID}`, { download: 1 }).catch((e) => toast.show("NPI", (e as Error).message, "error"));
    try {
      const list = cur.filter((x) => IMG.test(x.fileName) || PDF.test(x.fileName));
      const files = await Promise.all(list.map(async (x) => ({ key: x.fileID, src: await fileBlobUrl(x.fileID), isPdf: PDF.test(x.fileName), name: `${x.kind} · ${x.fileName}` })));
      setPop({ files, start: Math.max(0, list.findIndex((x) => x.fileID === f.fileID)) });
    } catch {
      toast.show("NPI", "เปิดไฟล์ไม่สำเร็จ", "error");
    }
  }

  async function decide(action: "accept" | "reject") {
    if (!t) return;
    if (action === "reject" && !remark.trim()) return;
    setBusy(true);
    try {
      await api(`/npi/tasks/${t.taskID}/${action}`, { method: "POST", body: { ver: t.ver, remark: action === "reject" ? remark.trim() : null } });
      toast.show(action === "accept" ? "✔ อนุมัติแล้ว" : "✖ ไม่อนุมัติ", t.taskTitle, action === "accept" ? "ok" : "warn");
      refreshNotifications();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setConflict(true);
      else toast.show("ERROR", e instanceof ApiError ? e.message : "ทำรายการไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  }

  const stage = t ? STAGES[t.stage - 1] : null;
  return (
    <>
      <Modal
        open
        size="xl"
        title={`✍ NPI SIGN${t ? ` • ${t.taskTitle}` : ""}`}
        onClose={onClose}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {conflict && (
              <span role="alert" className="mr-auto text-[12px] font-semibold text-[#9f1239]">
                มีผู้อื่นแก้ไขรายการนี้แล้ว — <button type="button" className="underline" onClick={() => void load()}>RELOAD</button>
              </span>
            )}
            <button type="button" className="btn-ghost" onClick={onClose}>CLOSE</button>
            {canDecide && !rejecting && (
              <>
                <button type="button" className="btn-ghost" disabled={busy || conflict} onClick={() => setRejecting(true)}>REJECT</button>
                <button type="button" className="cta-btn is-sm" disabled={busy || conflict} onClick={() => void decide("accept")}>{busy ? "กำลังบันทึก..." : "APPROVE"}</button>
              </>
            )}
            {canDecide && rejecting && (
              <>
                <button type="button" className="btn-ghost" disabled={busy} onClick={() => setRejecting(false)}>CANCEL</button>
                <button type="button" className="cta-btn is-sm" disabled={busy || conflict || !remark.trim()} onClick={() => void decide("reject")}>{busy ? "กำลังบันทึก..." : "CONFIRM REJECT"}</button>
              </>
            )}
          </div>
        }
      >
        {err && !d ? (
          <div role="alert" className="flex items-center gap-3 rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-4 text-[13px] text-[#9f1239]">
            {err}
            <button type="button" className="rounded-full bg-[#e11d48] px-3 py-1 text-[12px] font-bold text-white" onClick={() => void load()}>RETRY</button>
          </div>
        ) : !d || !t || !project ? (
          <div className="h-48 animate-pulse rounded-2xl bg-[#eef0fb]" aria-busy />
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 text-[13px] text-[#1f2350]">
                <div className="font-bold">{project.projectName} · {stage?.label} · REV {t.revisionNo}</div>
                <div className="text-[#6b7090]">{t.sectionName}</div>
                <div className="mt-1 text-[12px] text-[#6b7090]">ส่งโดย {t.lastStatusByName ?? t.submittedBy ?? "-"} · {when(t.lastStatusAt)} · {TASK_STATUS_LABEL[t.status].th}</div>
              </div>
              <ApprovalFlowButton steps={steps} doc={{ started: t.status !== "NOT_STARTED" && t.status !== "IN_PROGRESS", finished: t.status === "ACCEPTED", label: "SEND" }} title={t.taskTitle} />
            </div>
            <SignChip status={t.status} last={lastDecision} who={steps[0]?.users.join(" / ")} />
            {isMine && t.status === "SUBMITTED" && <p className="text-[12px] text-[#6b7090]">คุณเป็นผู้ส่งรายการนี้ — อนุมัติเองไม่ได้</p>}

            <section aria-label="FILES">
              <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-[#1f2350]">EVIDENCE / EXAM (REV {t.revisionNo})</h3>
              {cur.length === 0 ? (
                <p className="text-[13px] text-[#6b7090]">ไม่มีไฟล์แนบ</p>
              ) : (
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {cur.map((f) => (
                    <li key={f.fileID}>
                      <button type="button" onClick={() => void open(f)} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-[#e2e4f0] bg-surface px-3 py-2 text-left text-[13px] transition-colors hover:bg-[#f5f6fd] focus-visible:outline-2 focus-visible:outline-[#6366f1]">
                        <span className="rounded-full bg-[#eef0fb] px-2 py-0.5 text-[11px] font-bold text-[#3b3f8f]">{f.kind}</span>
                        <span className="min-w-0 flex-1 truncate" title={f.fileName}>{f.fileName}</span>
                        <span aria-hidden>{IMG.test(f.fileName) || PDF.test(f.fileName) ? "👁" : "⬇"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {rejecting && canDecide && (
              <label className="flex flex-col gap-1 text-[12px] font-semibold uppercase tracking-wide text-[#1f2350]">
                REJECT REMARK *
                <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={3} maxLength={1000} autoFocus placeholder="ระบุปัญหา / เหตุผลที่ไม่อนุมัติ" className="rounded-xl border border-[#e2e4f0] p-2 text-[13px] font-normal normal-case focus-visible:outline-2 focus-visible:outline-[#6366f1]" />
              </label>
            )}

            <section aria-label="HISTORY">
              <button type="button" aria-expanded={showHist} onClick={() => setShowHist((v) => !v)} className="text-[12px] font-semibold uppercase tracking-wide text-[#4f46e5]">
                {showHist ? "▾" : "▸"} HISTORY ({d.history.length})
              </button>
              <div className="grid transition-[grid-template-rows] duration-[450ms] ease-[cubic-bezier(.22,1,.36,1)]" style={{ gridTemplateRows: showHist ? "1fr" : "0fr" }}>
                <ul className="min-h-0 overflow-hidden">
                  {d.history.map((h) => (
                    <li key={h.historyID} className="mt-2 rounded-xl border border-[#e2e4f0] p-2.5 text-[12px] text-[#1f2350]">
                      <b>REV {h.revisionNo} · {h.action}</b> · {h.byName} · {when(h.at)}
                      {h.remark && <div className="mt-0.5 text-[#6b7090]">{h.remark}</div>}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        )}
      </Modal>
      <DocPop files={pop?.files ?? null} start={pop?.start ?? 0} title="NPI FILE" onClose={() => setPop(null)} />
    </>
  );
}
