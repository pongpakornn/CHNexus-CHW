import { api } from "@/lib/api";
import type { Task } from "@/lib/npi";

export type QueueItem = { task: Task & { submittedBy: string | null }; projectName: string; leaderName: string; customerCode: string; customerName: string; submittedByName: string; submittedAt: string };
export const loadQueue = () => api<QueueItem[]>("/npi/review-queue");
export const decide = (it: QueueItem, kind: "accept" | "reject", remark: string) =>
  api(`/npi/tasks/${it.task.taskID}/${kind}`, { method: "POST", body: { remark, ver: it.task.ver } });
