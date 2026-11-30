import type { ChartStatus, ChartType } from "../lib/types";

const TYPE_STYLE: Record<ChartType, string> = {
  Initial: "bg-sky-50 text-sky-700 ring-sky-200",
  Before: "bg-amber-50 text-amber-700 ring-amber-200",
  After: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Future: "bg-violet-50 text-violet-700 ring-violet-200",
};

export function TypeBadge({ type }: { type: ChartType }) {
  return <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ring-1 ${TYPE_STYLE[type] ?? TYPE_STYLE.Initial}`}>{type}</span>;
}

// house status pill (md-status): ACTIVE = green, DRAFT = grey
export function StatusBadge({ status }: { status: ChartStatus }) {
  return <span className={`md-status ${status === "Active" ? "is-on" : ""}`}>{status === "Active" ? "ACTIVE" : "DRAFT"}</span>;
}
