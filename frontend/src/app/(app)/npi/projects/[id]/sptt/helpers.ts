import type { Task } from "@/lib/npi";

/** R3: Thai list of what is still missing before SEND (empty = may send) */
export function sendMissing(t: Pick<Task, "startDate" | "finishDate" | "responseUserID" | "progress" | "evidenceCount" | "examCount">): string[] {
  const m: string[] = [];
  if (!t.startDate) m.push("วันที่เริ่ม (START)");
  if (!t.finishDate) m.push("วันที่เสร็จ (FINISH)");
  if (!t.responseUserID) m.push("ผู้รับผิดชอบ (RESPONSE)");
  if (t.progress !== 100) m.push("ความคืบหน้า 100%");
  if (t.evidenceCount < 1) m.push("ไฟล์หลักฐาน (EVIDENCE) อย่างน้อย 1 ไฟล์");
  if (t.examCount < 1) m.push("เอกสาร EXAM (PDF) 1 ไฟล์");
  return m;
}

/** R5: Leader or the task's Response head may accept / reject; never the person who sent this revision */
export function canApproveTask(userId: string, leaderUserID: string, t: Pick<Task, "responseUserID">, senderUserID: string | null): boolean {
  return (userId === leaderUserID || userId === t.responseUserID) && userId !== senderUserID;
}

export type Section = { name: string; tasks: Task[]; done: number };

/** sections in template order; inside a section REJECTED floats to the top, then SortNo */
export function groupSections(tasks: Task[]): Section[] {
  const m = new Map<string, Task[]>();
  for (const t of [...tasks].sort((a, b) => a.sortNo - b.sortNo)) m.set(t.sectionName, [...(m.get(t.sectionName) ?? []), t]);
  return [...m].map(([name, list]) => ({
    name,
    done: list.filter(t => t.status === "ACCEPTED").length,
    tasks: [...list].sort((a, b) => Number(b.status === "REJECTED") - Number(a.status === "REJECTED")),
  }));
}

export const deptList = (t: Pick<Task, "depts">) => (t.depts ?? "").split(",").map(s => s.trim()).filter(Boolean);

/** SUBMITTED chip: "Leader / Response", duplicates dropped */
export const approverNames = (leader: string, response: string | null) => [...new Set([leader, response].filter(Boolean))].join(" / ");
