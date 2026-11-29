"use client";

import { useMemo, useState } from "react";
import { FlowDiagram, type FlowColumn } from "@/components/flow/FlowDiagram";
import { Modal } from "@/components/modals/Modal";

// 👁 PREVIEW FLOW button for every signature / approval flow (same FlowDiagram + Modal as MASTER DATA › Zone)
//   columns: START -> each step (title + who may sign) -> FINISH
//   doc = the document's state: plays once up to the current step and holds there (ripple) · signed = green ✓ name + time · rejected = red
//   no doc (setup pages) = loops the whole flow
export type ApprStep = { key: string | number; title: string; users: string[]; signed?: { name: string; at?: string | null } | null; rejected?: boolean };
export type ApprDoc = { started: boolean; finished?: boolean; label?: string };

const C = { start: "#6750a4", wait: "#2563eb", done: "#15803d", bad: "#dc143c", end: "#15803d", none: "#94a3b8" };
const when = (s?: string | null) => (s ? new Date(s).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export function approvalColumns(steps: ApprStep[], doc?: ApprDoc): { cols: FlowColumn[]; hold?: number } {
  const cols: FlowColumn[] = [{ key: "start", label: "START", sub: "ส่งเอกสาร", nodes: [{ id: "start", title: doc?.label ?? "SEND FOR SIGN", color: C.start, icon: "📤" }] }];
  steps.forEach((s, i) => {
    const bad = !!s.rejected && !s.signed;
    cols.push({
      key: `s${s.key}`,
      label: `STEP ${i + 1}`,
      nodes: [
        {
          id: `s${s.key}`,
          title: s.title,
          sub: s.signed ? `✓ ${s.signed.name}` : s.users.join(" / ") || "ยังไม่กำหนดผู้เซ็น",
          meta: s.signed ? when(s.signed.at) : bad ? "REJECTED · ถูกส่งกลับ" : s.users.length > 1 ? "คนใดคนหนึ่งเซ็นได้" : undefined,
          color: s.signed ? C.done : bad ? C.bad : s.users.length ? C.wait : C.none,
          icon: s.signed ? "✅" : bad ? "↩" : "✍",
          muted: !s.users.length && !s.signed,
        },
      ],
    });
  });
  cols.push({ key: "end", label: "FINISH", sub: "อนุมัติครบ", nodes: [{ id: "end", title: "APPROVED", color: C.end, icon: "🏁" }] });
  if (!doc) return { cols };
  const open = steps.findIndex((s) => !s.signed); // first step still waiting (or rejected)
  const hold = !doc.started ? 0 : doc.finished || open < 0 ? cols.length - 1 : open + 1;
  return { cols, hold };
}

export function ApprovalFlowButton({ steps, doc, title, className = "cta-btn is-sm is-teal" }: { steps: ApprStep[]; doc?: ApprDoc; title: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { cols, hold } = useMemo(() => approvalColumns(steps, doc), [steps, doc]);
  return (
    <>
      <button type="button" className={`${className}`} onClick={() => setOpen(true)} title="ดูลำดับการอนุมัติแบบเคลื่อนไหว">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mr-1 inline-block align-[-2px]">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        PREVIEW FLOW
      </button>
      {open && (
        <Modal open size="xl" title={`👁 PREVIEW FLOW • ${title}`} onClose={() => setOpen(false)} footer={<button type="button" className="btn-ghost" onClick={() => setOpen(false)}>CLOSE</button>}>
          <FlowDiagram columns={cols} holdAt={hold} ariaLabel={`FLOW การอนุมัติ ${title}`} />
        </Modal>
      )}
    </>
  );
}
