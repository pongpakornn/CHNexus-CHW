import type { TaskHistory, TaskStatus } from "@/lib/npi";

const when = (s?: string | null) => (s ? new Date(s).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

/** SIGN STATUS chip: icon + text (never colour alone). `last` = newest ACCEPT / REJECT history row, `who` = Leader / Response names */
export function SignChip({ status, last, who, className = "" }: { status: TaskStatus; last?: Pick<TaskHistory, "byName" | "at" | "remark"> | null; who?: string; className?: string }) {
  let s: { bg: string; fg: string; icon: string; text: string } | null = null;
  if (status === "SUBMITTED") s = { bg: "#e0e7ff", fg: "#3730a3", icon: "⏳", text: `รออนุมัติ${who ? ` · ${who}` : ""}` };
  else if (status === "ACCEPTED") s = { bg: "#d5f2ea", fg: "#0f5f4c", icon: "✔", text: `อนุมัติแล้ว${last ? ` · ${last.byName} · ${when(last.at)}` : ""}` };
  else if (status === "REJECTED") s = { bg: "#ffe4e6", fg: "#9f1239", icon: "✖", text: `ไม่อนุมัติ${last ? ` · ${last.byName} · ${when(last.at)}` : ""}${last?.remark ? ` · ${last.remark}` : ""}` };
  if (!s) return null;
  return (
    <span role="status" className={`inline-flex max-w-full items-start gap-1.5 rounded-2xl px-2.5 py-1 text-[12px] font-semibold ${className}`} style={{ background: s.bg, color: s.fg }}>
      <span aria-hidden>{s.icon}</span>
      <span className="min-w-0 break-words">{s.text}</span>
    </span>
  );
}
