"use client";

import { Fragment, memo, useMemo } from "react";
import { RowAction } from "@/components/button-action/RowAction";
import { GroupRow, useCollapsed } from "@/components/tables/GroupRow";

// 🖥 STATION ACCOUNTS table (PLAN-1207 S): grouped by ZONE, one row per point (zone workstation / FINAL) + its station account
//   shared by PRODUCTION › สร้างเครื่องหน้างาน (with actions) and USER MANAGEMENT's STATION ACCOUNTS switch (read-only)
export type StPoint = { code: string; zone: string; name: string | null; kind: string };
export type StAccount = { userId: string; name: string | null; isStation: boolean; isLocked: boolean; isOnline: boolean; lastLogin: string | null; point: string | null; zone: string | null };
export type StationData = { can: { add: boolean; edit: boolean; delete: boolean }; points: StPoint[]; accounts: StAccount[] };
export type StRow = { key: string; zone: string; point: StPoint | null; acc: StAccount | null };

export const UNLINKED = "ไม่ได้ผูกจุด (ปิดบัญชีแล้ว)";

/** zone groups: every point (with its account or empty) + accounts without a point under UNLINKED */
export function stationRows(d: StationData): StRow[] {
  const byPoint = new Map(d.accounts.filter((a) => a.point).map((a) => [a.point!.toUpperCase(), a]));
  const rows: StRow[] = d.points.map((p) => ({ key: `P:${p.code}`, zone: p.zone, point: p, acc: byPoint.get(p.code.toUpperCase()) ?? null }));
  const known = new Set(d.points.map((p) => p.code.toUpperCase()));
  for (const a of d.accounts) if (!a.point || !known.has(a.point.toUpperCase())) rows.push({ key: `A:${a.userId}`, zone: a.point ? (a.zone ?? UNLINKED) : UNLINKED, point: null, acc: a });
  return rows;
}

const fmt = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : "-");

function Status({ acc }: { acc: StAccount | null }) {
  const [text, cls] = !acc
    ? ["ยังไม่มีบัญชี", "bg-surface-2 text-ink-soft"]
    : !acc.isStation
      ? ["บัญชีส่วนตัว", "bg-[#fff8e1] text-warning"]
      : acc.isLocked
        ? ["LOCKED", "bg-[#ffebee] text-danger"]
        : acc.isOnline
          ? ["ONLINE", "bg-[#e8f5e9] text-success"]
          : ["ACTIVE", "bg-accent-soft text-accent"];
  return <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${cls}`}>{text}</span>;
}

export type StActions = {
  can: StationData["can"];
  onCreate: (p: StPoint) => void;
  onEdit: (a: StAccount) => void;
  onLock: (a: StAccount) => void;
  onClose: (a: StAccount) => void;
};

const Row = memo(function Row({ r, act }: { r: StRow; act?: StActions }) {
  const a = r.acc;
  return (
    <tr className={a?.isLocked ? "opacity-70" : ""}>
      <td>
        <b className="block font-mono text-[13px]">{r.point?.code ?? a?.point ?? "-"}</b>
        {r.point?.name && <span className="block text-[11px] font-semibold text-ink-soft">{r.point.name}</span>}
      </td>
      <td className="text-xs font-bold text-ink-soft">{r.point?.kind ?? "-"}</td>
      <td className="font-mono text-[13px] font-bold">{a?.userId ?? "-"}</td>
      <td className="font-semibold">{a?.name ?? "-"}</td>
      <td>
        <Status acc={a} />
      </td>
      <td className="whitespace-nowrap text-xs font-semibold text-ink-soft">{fmt(a?.lastLogin ?? null)}</td>
      {act && (
        <td>
          <div className="inline-flex flex-wrap items-center gap-1.5">
            {!a && r.point && act.can.add && (
              <button type="button" className="btn bg-success px-2 py-1 text-xs" onClick={() => act.onCreate(r.point!)}>
                + CREATE
              </button>
            )}
            {a?.isStation && act.can.edit && <RowAction kind="edit" title="EDIT STATION" onClick={() => act.onEdit(a)} />}
            {a?.isStation && act.can.edit && (
              <button type="button" className={`btn px-2 py-1 text-xs ${a.isLocked ? "bg-success" : "bg-warning"}`} onClick={() => act.onLock(a)}>
                {a.isLocked ? "UNLOCK" : "LOCK"}
              </button>
            )}
            {a?.isStation && a.point && act.can.delete && <RowAction kind="delete" title="CLOSE ACCOUNT" onClick={() => act.onClose(a)} />}
          </div>
        </td>
      )}
    </tr>
  );
});

export function StationTable({ data, query, zone, act }: { data: StationData; query: string; zone: string; act?: StActions }) {
  const [collapsed, toggle] = useCollapsed();
  const groups = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = stationRows(data).filter(
      (r) =>
        (!zone || r.zone === zone) &&
        words.every((w) => [r.zone, r.point?.code, r.point?.name, r.point?.kind, r.acc?.userId, r.acc?.name].filter(Boolean).join(" ").toLowerCase().includes(w)),
    );
    const m = new Map<string, StRow[]>();
    for (const r of rows) m.set(r.zone, [...(m.get(r.zone) ?? []), r]);
    return [...m].sort(([x], [y]) => (x === UNLINKED ? 1 : y === UNLINKED ? -1 : x.localeCompare(y)));
  }, [data, query, zone]);
  const cols = act ? 7 : 6;

  return (
    <table className="data-table w-full">
      <thead>
        <tr>
          {["POINT", "TYPE", "USER ID", "NAME", "STATUS", "LAST LOGIN", ...(act ? ["ACTION"] : [])].map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groups.length === 0 && (
          <tr>
            <td colSpan={cols} className="py-8 text-center text-ink-soft">
              ไม่พบจุดงาน / บัญชีเครื่องหน้างาน
            </td>
          </tr>
        )}
        {groups.map(([z, rows]) => (
          <Fragment key={z}>
            <GroupRow colSpan={cols} label="ZONE" value={z} count={rows.length} collapsed={collapsed.has(z)} onToggle={() => toggle(z)} />
            {!collapsed.has(z) && rows.map((r) => <Row key={r.key} r={r} act={act} />)}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
