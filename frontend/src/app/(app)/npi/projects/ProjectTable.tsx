"use client";

import { Fragment, memo } from "react";
import { Empty } from "@/components/layout/Page";
import { RowAction } from "@/components/button-action/RowAction";
import { GroupRow } from "@/components/tables/GroupRow";
import { groupByCustomer, PROJECT_STATUS_LABEL, PROJECT_TYPE_LABEL, type Project, type ProjectStatus } from "@/lib/npi";

const STATUS_CLS: Record<ProjectStatus, string> = {
  PLANNING: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-blue-50 text-blue-800",
  COMPLETED: "bg-emerald-50 text-emerald-800",
};
const fmtDate = (d: string | null) => (d ? d.slice(0, 10) : "-");

const Avatars = ({ names }: { names: string[] }) => (
  <span className="inline-flex items-center" title={names.join(", ")}>
    {names.slice(0, 3).map((n) => (
      <span key={n} className="-ml-1.5 grid size-7 place-items-center rounded-full border-2 border-white bg-accent-soft text-[11px] font-extrabold text-accent first:ml-0" aria-hidden>
        {n.trim().charAt(0)}
      </span>
    ))}
    {names.length > 3 && <span className="-ml-1.5 grid size-7 place-items-center rounded-full border-2 border-white bg-surface-2 text-[10px] font-extrabold text-ink-soft">+{names.length - 3}</span>}
    <span className="sr-only">{names.length} คน</span>
  </span>
);

const Row = memo(function Row({ p, onOpen, onDelete }: { p: Project; onOpen: (id: number) => void; onDelete?: (p: Project) => void }) {
  return (
    <tr data-key={p.projectID} tabIndex={0} className="cursor-pointer" onClick={() => onOpen(p.projectID)} onKeyDown={(e) => e.key === "Enter" && onOpen(p.projectID)}>
      <td className="!text-left md:max-lg:sticky md:max-lg:left-0 md:max-lg:bg-surface">
        <div className="font-bold text-primary">{p.projectName}</div>
        {p.description && <div className="max-w-[320px] truncate text-xs font-semibold text-ink-soft">{p.description}</div>}
      </td>
      <td>
        <span className="whitespace-nowrap rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-extrabold text-accent">{PROJECT_TYPE_LABEL[p.projectType]}</span>
      </td>
      <td className="whitespace-nowrap">{p.leaderName}</td>
      <td>
        <Avatars names={p.memberNames} />
      </td>
      <td className="whitespace-nowrap font-mono text-xs">
        {fmtDate(p.startDate)} – {fmtDate(p.endDate)}
      </td>
      <td>
        <div className="flex min-w-[110px] items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(p.spttPct)} aria-valuemin={0} aria-valuemax={100} aria-label="SPTT PROGRESS">
            <div className="h-full rounded-full bg-[#6366f1] transition-[width] duration-500" style={{ width: `${Math.min(100, p.spttPct)}%` }} />
          </div>
          <span className="w-12 text-right font-mono text-xs font-bold tabular-nums">{p.spttPct.toFixed(1)}%</span>
        </div>
      </td>
      <td>
        <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${STATUS_CLS[p.status]}`}>{PROJECT_STATUS_LABEL[p.status].en}</span>
      </td>
      <td className="whitespace-nowrap font-mono text-xs">{fmtDate(p.updatedAt)}</td>
      {onDelete && (
        <td onClick={(e) => e.stopPropagation()}>
          <RowAction kind="delete" title="DELETE PROJECT" onClick={() => onDelete(p)} />
        </td>
      )}
    </tr>
  );
});

const COLS = ["PROJECT NAME", "TYPE", "LEADER", "MEMBERS", "START – END", "PROGRESS", "STATUS", "UPDATED"];
const COLS_DEL = [...COLS, "ACTIONS"]; // ACTIONS only with the NpiProject DELETE right

// 📋 grouped by customer (GroupRow like STORE-FG) · phones: .data-table stacks every row into a card (FitTables)
export function ProjectTable({ rows, collapsed, onToggle, onOpen, filtered, onClear, onDelete }: { rows: Project[]; collapsed: Set<string>; onToggle: (k: string) => void; onOpen: (id: number) => void; filtered: boolean; onClear: () => void; onDelete?: (p: Project) => void }) {
  const cols = onDelete ? COLS_DEL : COLS;
  if (!rows.length)
    return (
      <Empty>
        {filtered ? (
          <span>
            ไม่พบโครงการที่ตรงกับตัวกรอง{" "}
            <button type="button" className="btn-ghost ml-2" onClick={onClear}>
              CLEAR
            </button>
          </span>
        ) : (
          "ยังไม่มีโครงการ — กด NEW PROJECT เพื่อเริ่ม"
        )}
      </Empty>
    );
  return (
    <table data-stack className="data-table t-center w-full">
      <thead className="sticky top-0 z-10">
        <tr>
          {cols.map((h) => (
            <th key={h} className={h === "PROJECT NAME" ? "!text-left md:max-lg:sticky md:max-lg:left-0 md:max-lg:z-20" : undefined}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groupByCustomer(rows).map((g) => (
          <Fragment key={g.code}>
            <GroupRow colSpan={cols.length} label="CUSTOMER" value={`${g.code} - ${g.name}`} count={g.rows.length} collapsed={collapsed.has(g.code)} onToggle={() => onToggle(g.code)} />
            {!collapsed.has(g.code) && g.rows.map((p) => <Row key={p.projectID} p={p} onOpen={onOpen} onDelete={onDelete} />)}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
