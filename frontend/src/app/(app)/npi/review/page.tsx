"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { mergeByKey } from "@/lib/liveRows";
import { EASE } from "@/lib/motion";
import { SignChip } from "../_kit/SignChip";
import { approverNames } from "../projects/[id]/sptt/helpers";
import { openNpiSign } from "@/lib/npiSign";
import { STAGES } from "@/lib/npi";
import { decide, loadQueue, type QueueItem } from "./data";

// NPI > REVIEW QUEUE: SUBMITTED tasks where I am Leader / Response head. ACCEPT / REJECT inline, never my own submissions (server enforces too).
const fmt = (s: string) => s.slice(0, 16).replace("T", " ");

const Row = memo(function Row({ it, mine, onDone }: { it: QueueItem; mine: boolean; onDone: () => void }) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<null | "reject">(null);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const t = it.task;
  const stage = STAGES.find((s) => s.n === t.stage);

  const run = async (kind: "accept" | "reject") => {
    if (kind === "reject" && !remark.trim()) return toast.show("WARNING", "กรุณาระบุเหตุผลที่ส่งกลับ", "warn");
    if (kind === "accept" && !(await confirm({ title: "ACCEPT", message: `อนุมัติงาน "${t.taskTitle}" ใช่หรือไม่`, ok: "ACCEPT" }))) return;
    setBusy(true);
    try {
      await decide(it, kind, remark.trim());
      toast.show("SUCCESS", kind === "accept" ? "อนุมัติแล้ว" : "ส่งกลับแก้ไขแล้ว", "ok");
      onDone();
    } catch (e) {
      toast.show("ERROR", e instanceof Error ? e.message : "ดำเนินการไม่สำเร็จ", "error");
      setBusy(false);
    }
  };

  return (
    <div data-key={t.taskID} className="rounded-2xl border border-line/60 bg-surface p-3 shadow-sm md:p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <div className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">
            {it.customerName} / {it.projectName} / {stage?.label ?? `SPTT#${t.stage}`}
          </div>
          <div className="font-extrabold">{t.taskTitle}</div>
          <div className="text-xs text-ink-soft">
            {t.sectionName} · REV {t.revisionNo} · ส่งโดย {it.submittedByName} · {fmt(it.submittedAt)} · EVIDENCE {t.evidenceCount} · EXAM {t.examCount}
          </div>
          <SignChip className="mt-1" status={t.status} who={approverNames(it.leaderName, t.responseName)} />
        </div>
        <button className="btn-ghost" onClick={() => openNpiSign(t.taskID)}>PREVIEW</button>
        {mine ? (
          <span className="text-xs font-bold text-ink-soft">งานที่คุณส่งเอง อนุมัติเองไม่ได้</span>
        ) : (
          <div className="flex gap-2">
            <button className="btn-ghost text-danger" disabled={busy} onClick={() => setMode(mode ? null : "reject")}>REJECT</button>
            <button className="btn bg-accent" disabled={busy} onClick={() => run("accept")}>ACCEPT</button>
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {mode && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)", opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { clipPath: "inset(0 0 0% 0)", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)", opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input className="field flex-1" autoFocus maxLength={1000} placeholder="REMARK: ปัญหา / เหตุผลที่ส่งกลับ" value={remark} onChange={(e) => setRemark(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run("reject")} />
              <button className="btn bg-danger" disabled={busy} onClick={() => run("reject")}>CONFIRM REJECT</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export default function ReviewPage() {
  const me = useAuth().me;
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try {
      const d = await loadQueue();
      if (n !== seq.current) return;
      setFailed(false);
      setItems((p) => (p ? mergeByKey(p, d, (x) => x.task.taskID) : d));
    } catch {
      if (n === seq.current) setFailed(true);
    }
  }, []);
  useLive(["npi"], refresh);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);

  if (me && !(me.can.npiApprove || me.can.npiAdmin)) return <PageBody><Empty>คุณไม่มีสิทธิ์ตรวจอนุมัติงาน NPI</Empty></PageBody>;

  return (
    <PageBody>
      <PageHeader icon="/icons/ProductControl.png" title="NPI • REVIEW QUEUE" subtitle="งานที่ส่งตรวจรอการอนุมัติ" />
      {!items ? (
        failed ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void refresh()}>RETRY</button></div> : <Loading />
      ) : !items.length ? (
        <Empty>ไม่มีงานรอตรวจ</Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((it, i) => (
            <Reveal key={it.task.taskID} i={i}>
              <Row it={it} mine={!!me && it.task.submittedBy === me.userId} onDone={() => void refresh()} />
            </Reveal>
          ))}
        </div>
      )}
    </PageBody>
  );
}
