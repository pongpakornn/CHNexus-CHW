"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Empty } from "@/components/layout/Page";
import { Pager } from "@/components/tables/Pager";
import { MOVE_LABEL, STATUS_COLOR, STATUS_LABEL, fmtN, partLabel, type PartRow, type Tab } from "@/lib/stockIntel";

export type Col = { k: string; label: string; num?: boolean; val: (r: PartRow) => string | number | null; show?: (r: PartRow) => React.ReactNode };

const part: Col = { k: "part", label: "PART", val: (r) => `${r.partA} ${r.partName}`, show: (r) => (
  <span className="grid min-w-0"><span className="truncate font-extrabold text-ink">{partLabel(r)}</span><span className="truncate text-xs text-ink-soft">{r.partName}</span></span>
) };
const stock: Col = { k: "stock", label: "STOCK", val: (r) => r.stockCode };
const cust: Col = { k: "cust", label: "CUSTOMER", val: (r) => r.customer ?? "" , show: (r) => r.customer ?? "-" };
const qtyC: Col = { k: "qty", label: "QTY", num: true, val: (r) => r.qty, show: (r) => fmtN(r.qty) };
const minC: Col = { k: "min", label: "MIN", num: true, val: (r) => r.min, show: (r) => fmtN(r.min) };
const maxC: Col = { k: "max", label: "MAX", num: true, val: (r) => r.max, show: (r) => fmtN(r.max) };
const chip = (text: string, color: string) => (
  <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-extrabold" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
    <span className="size-1.5 rounded-full" style={{ background: color }} />
    {text}
  </span>
);

export const COLS: Record<Tab, Col[]> = {
  health: [part, stock, cust, qtyC, minC, maxC, { k: "status", label: "STATUS", val: (r) => STATUS_LABEL[r.status], show: (r) => chip(STATUS_LABEL[r.status], STATUS_COLOR[r.status]) }],
  min: [
    part, stock, qtyC, minC,
    { k: "inc", label: "INCIDENTS", num: true, val: (r) => r.minIncidents, show: (r) => fmtN(r.minIncidents) },
    { k: "open", label: "OPEN DAYS", num: true, val: (r) => r.minOpenDays, show: (r) => fmtN(r.minOpenDays, 1) },
    { k: "reason", label: "LAST REASON", val: (r) => r.lastReason ?? "", show: (r) => r.lastReason ?? "-" },
  ],
  movement: [
    part, stock,
    { k: "in", label: "IN QTY", num: true, val: (r) => r.inQty, show: (r) => fmtN(r.inQty) },
    { k: "out", label: "OUT QTY", num: true, val: (r) => r.outQty, show: (r) => fmtN(r.outQty) },
    { k: "avg", label: "AVG DAILY OUT", num: true, val: (r) => r.avgDailyOut, show: (r) => fmtN(r.avgDailyOut, 1) },
    { k: "idle", label: "วันที่ไม่เคลื่อนไหว", num: true, val: (r) => r.daysIdle, show: (r) => fmtN(r.daysIdle) },
    { k: "move", label: "MOVE", val: (r) => MOVE_LABEL[r.move] },
  ],
  optimization: [
    part, stock, qtyC, maxC,
    { k: "cov", label: "COVERAGE DAYS", num: true, val: (r) => r.coverageDays, show: (r) => fmtN(r.coverageDays, 1) },
    { k: "exc", label: "EXCESS QTY", num: true, val: (r) => r.excessQty, show: (r) => fmtN(r.excessQty) },
    { k: "reo", label: "REORDER QTY", num: true, val: (r) => r.reorderQty, show: (r) => fmtN(r.reorderQty) },
    { k: "sug", label: "SUGGESTION", val: (r) => r.suggestion ?? "", show: (r) => r.suggestion ?? "-" },
  ],
};
export const cellText = (c: Col, r: PartRow) => {
  const v = c.show ? c.show(r) : c.val(r);
  return typeof v === "string" || typeof v === "number" ? String(v) : String(c.val(r) ?? "-");
};

export const DEFAULT_SORT: Record<Tab, { k: string; dir: 1 | -1 }> = {
  health: { k: "status", dir: 1 }, min: { k: "inc", dir: -1 }, movement: { k: "out", dir: -1 }, optimization: { k: "exc", dir: -1 },
};
export function sortRows(rows: PartRow[], cols: Col[], s: { k: string; dir: 1 | -1 }) {
  const c = cols.find((x) => x.k === s.k);
  if (!c) return rows;
  return [...rows].sort((a, b) => {
    const x = c.val(a), y = c.val(b);
    if (x === null || x === "") return y === null || y === "" ? 0 : 1; // empty values always last
    if (y === null || y === "") return -1;
    return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "th")) * s.dir;
  });
}

const SIZE = 100; // same page size as CIMS Store (Max-Min)

function PartTableImpl({ tab, rows, sort, onSort, onOpen }: { tab: Tab; rows: PartRow[]; sort: { k: string; dir: 1 | -1 }; onSort: (k: string) => void; onOpen: (r: PartRow) => void }) {
  const [pg, setPg] = useState({ page: 0, sig: "" });
  const [swap, setSwap] = useState<"idle" | "in">("idle");
  const boxRef = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const sig = `${tab}|${rows.length}|${sort.k}${sort.dir}`;
  const page = pg.sig === sig ? Math.min(pg.page, Math.max(0, Math.ceil(rows.length / SIZE) - 1)) : 0; // new filter / sort = back to page 1
  const cols = COLS[tab];
  const sorted = useMemo(() => sortRows(rows, cols, sort), [rows, cols, sort]);
  if (!rows.length) return <Empty>ไม่พบรายการตามตัวกรอง</Empty>;
  const pages = Math.ceil(sorted.length / SIZE);
  // glide up to the table header first, then swap the page in (swap-in = same row cascade as Store)
  const goPage = (p: number, sg: string) => {
    timers.current.forEach(clearTimeout);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = boxRef.current;
    const far = box ? box.getBoundingClientRect().top < -8 : false;
    if (box && far) box.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    timers.current = [setTimeout(() => {
      setPg({ page: p, sig: sg });
      setSwap("in");
      timers.current.push(setTimeout(() => setSwap("idle"), 900));
    }, far && !still ? 320 : 0)];
  };
  return (
    <div ref={boxRef} className="scroll-mt-20">
      <div className={`swap-${swap} overflow-x-auto`}>
        <table className="data-table w-full">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.k} className={c.k === "part" ? "text-left" : "!text-center"} aria-sort={sort.k === c.k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => onSort(c.k)} className="inline-flex items-center justify-center gap-1 uppercase hover:opacity-80">
                    {c.label}
                    <span aria-hidden className="text-[10px]">{sort.k === c.k ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(page * SIZE, (page + 1) * SIZE).map((r) => (
              <tr key={r.key} data-key={r.key} tabIndex={0} onClick={() => onOpen(r)} onKeyDown={(e) => e.key === "Enter" && onOpen(r)} className="cursor-pointer">
                {cols.map((c) => (
                  <td key={c.k} className={c.k === "part" ? "text-left" : c.num ? "text-center tabular-nums" : "text-center"}>
                    {c.show ? c.show(r) : (c.val(r) ?? "-")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && <Pager page={page} pages={pages} total={sorted.length} size={SIZE} onPage={(p) => goPage(p, sig)} />}
    </div>
  );
}

// memo: 100 rows x cols must not re-render when only the charts above change
export const PartTable = memo(PartTableImpl);
