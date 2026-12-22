"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sharedGet } from "@/lib/sharedGet";
import { useLive } from "@/lib/live";
import { useAuth } from "@/lib/auth";
import { NPI_SIGN_EVENT, openNpiSign } from "@/lib/npiSign";
import { refreshNotifications } from "@/lib/support";
import { useToast } from "@/components/notifications/Toasts";
import { NpiSignModal } from "@/components/notifications/NpiSignModal";
import type { ReviewItem } from "@/lib/npi";

// NPI sign host (copy of MinSignHost): modal for one task + watcher: new review item / new decision = Toast (click = open). First poll only remembers.
type Result = { taskId: number; projectName: string; stage: number; taskTitle: string; action: "ACCEPT" | "REJECT"; remark: string | null; byName: string; at: string };

export function NpiSignHost() {
  const toast = useToast();
  const { me } = useAuth();
  const [taskId, setTaskId] = useState(0);
  const seenQ = useRef<Set<number> | null>(null);
  const seenR = useRef<Set<string> | null>(null);

  useEffect(() => {
    const h = (e: Event) => setTaskId((e as CustomEvent<number>).detail);
    window.addEventListener(NPI_SIGN_EVENT, h);
    return () => window.removeEventListener(NPI_SIGN_EVENT, h);
  }, []);

  const poll = useCallback(async () => {
    if (!me?.can.npi) return; // no NPI view right = no NPI calls at all
    const wantQ = !!(me.can.npiApprove || me.can.npiAdmin);
    // a failed fetch = null: that list keeps its remembered state and raises no toast until a poll succeeds
    const [q, r] = await Promise.all([
      wantQ ? sharedGet<ReviewItem[]>("/npi/review-queue").catch(() => null) : Promise.resolve([] as ReviewItem[]),
      sharedGet<Result[]>("/npi/sign/results?days=3").catch(() => null),
    ]);
    let notify = false;
    if (q) {
      const first = seenQ.current === null;
      const prev = seenQ.current ?? new Set<number>();
      const fresh = q.filter((x) => !prev.has(x.task.taskID));
      seenQ.current = new Set(q.map((x) => x.task.taskID));
      if (!first) {
        fresh.slice(0, 3).forEach((x) =>
          toast.show("✍ NPI รออนุมัติ", `${x.projectName} · SPTT#${x.task.stage} · ${x.task.taskTitle}\nจาก ${x.submittedByName} · กดเพื่อเปิดเอกสาร`, "warn", { onClick: () => openNpiSign(x.task.taskID), ms: 12000 }),
        );
        notify ||= fresh.length > 0;
      }
    }
    if (r) {
      const keyR = (x: Result) => `${x.taskId}:${x.action}:${x.at}`;
      const first = seenR.current === null;
      const prev = seenR.current ?? new Set<string>();
      const fresh = r.filter((x) => !prev.has(keyR(x)));
      seenR.current = new Set(r.map(keyR));
      if (!first) {
        fresh.slice(0, 3).forEach((x) =>
          toast.show(x.action === "ACCEPT" ? "✔ NPI อนุมัติแล้ว" : "✖ NPI ไม่อนุมัติ", `${x.projectName} · ${x.taskTitle}\n${x.byName}${x.remark ? ` · ${x.remark}` : ""}`, x.action === "ACCEPT" ? "ok" : "error", { onClick: () => openNpiSign(x.taskId), ms: 12000 }),
        );
        notify ||= fresh.length > 0;
      }
    }
    if (notify) refreshNotifications();
  }, [toast, me]);

  useEffect(() => {
    if (!me?.can.npi) return;
    const t0 = setTimeout(poll, 3000);
    const t = setInterval(() => document.visibilityState === "visible" && poll(), 300_000);
    return () => (clearTimeout(t0), clearInterval(t));
  }, [poll, me]);
  // debounce live bursts ~2 s (useLive itself keeps one run in flight)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(poll, 2000);
  }, [poll]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useLive(me?.can.npi ? ["npi"] : [], soon);

  return taskId ? <NpiSignModal taskId={taskId} onClose={() => setTaskId(0)} /> : null;
}
