"use client";

import { memo } from "react";
import { ACTION_TH, Signal, dtBoth, dtTime } from "../pallet/Signal";
import { sig } from "../pallet/types";

// CHECK PALLET shared bits: row type + movement table (daily table and HISTORY use the same memoized rows)
export type Move = { moveId: number | string; palletCode: string; palletType: string; customer: string; action: string; statusBefore: string; statusAfter: string; by: string; movedAt: string };
export type Summary = { in: number; out: number; repair: number };
export const ACTION_COLOR: Record<string, string> = { IN: "var(--success)", OUT: "var(--scanout)", REPAIR: "var(--warning)" };

const Pill = ({ a }: { a: string }) => (
  <span className="sc-pill" style={{ "--c": ACTION_COLOR[a] ?? "var(--primary)" } as React.CSSProperties}>
    <span className="sc-pill-dot" />
    {a} · {ACTION_TH[a] ?? a}
  </span>
);

const MoveRow = memo(function MoveRow({ r, full }: { r: Move; full: boolean }) {
  return (
    <tr className="sc-row" data-pm={String(r.moveId)}>
      <td className="font-extrabold text-primary">{r.palletCode}</td>
      <td className="font-bold">{r.palletType}</td>
      <td className="font-bold">{r.customer}</td>
      <td><Pill a={r.action} /></td>
      <td><Signal status={r.statusAfter} /></td>
      <td className="whitespace-nowrap text-xs font-bold text-ink-soft">{full ? dtBoth(r.movedAt) : dtTime(r.movedAt)}</td>
      <td className="text-xs font-bold">{r.by}</td>
    </tr>
  );
});

export function MoveTable({ rows, full = false, empty }: { rows: Move[]; full?: boolean; empty: React.ReactNode }) {
  return (
    <table className="data-table t-center w-full">
      <thead className="sticky top-0 z-[1]">
        <tr>
          <th>CODE</th>
          <th>TYPE</th>
          <th>CUSTOMER</th>
          <th>ACTION</th>
          <th>STATUS</th>
          <th>TIME</th>
          <th>BY</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => <MoveRow key={r.moveId} r={r} full={full} />)}
        {rows.length === 0 && <tr><td colSpan={7}>{empty}</td></tr>}
      </tbody>
    </table>
  );
}

export const statusColor = (s: string) => sig(s).color;
