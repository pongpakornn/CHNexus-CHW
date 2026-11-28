"use client";
import { useMemo, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { Checkbox } from "@/components/forms/Checkbox";
import type { Product } from "./types";

const num = (s: string) => Number(String(s ?? "").replace(/,/g, "")) || 0;

// 🏷 pick rows of this stock to re-print their PICK LIST label (lost labels)
export function PickListModal({ rows, onClose, onPrint }: { rows: Product[]; onClose: () => void; onPrint: (ids: number[]) => void }) {
  const [key, setKey] = useState("");
  const [onlyStock, setOnlyStock] = useState(true);
  const [sel, setSel] = useState<Set<number>>(new Set());

  const list = useMemo(() => {
    const k = key.trim().toLowerCase();
    return rows.filter(
      (p) => (!onlyStock || num(p.qty) > 0) && (!k || `${p.partCode} ${p.partName} ${p.partNo} ${p.partA} ${p.customer}`.toLowerCase().includes(k)),
    );
  }, [rows, key, onlyStock]);
  const allOn = list.length > 0 && list.every((p) => sel.has(p.partId));
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSel((s) => {
      const n = new Set(s);
      list.forEach((p) => (allOn ? n.delete(p.partId) : n.add(p.partId)));
      return n;
    });

  return (
    <Modal
      open
      wide
      title="PRINT PICK LIST"
      onClose={onClose}
      footer={
        <>
          <button className="fill-btn mr-auto" onClick={onClose}>
            CANCEL
          </button>
          <button className="fill-btn" disabled={sel.size === 0} onClick={() => onPrint([...sel])}>
            PRINT ({sel.size.toLocaleString()})
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="SEARCH CODE / NAME / PART NO"
          aria-label="Search"
          className="min-w-0 flex-1 basis-48 rounded-lg border border-line px-3 py-2 text-sm"
        />
        <Checkbox checked={onlyStock} onChange={setOnlyStock} label="เฉพาะที่มียอด" />
      </div>
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-soft">
        <Checkbox checked={allOn} onChange={toggleAll} label={`SELECT ALL (${list.length.toLocaleString()})`} disabled={list.length === 0} />
        <span>เลือกแล้ว {sel.size.toLocaleString()} รายการ</span>
      </div>
      <ul className="max-h-[55vh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {list.length === 0 && <li className="p-4 text-center text-sm text-ink-soft">ไม่พบรายการ</li>}
        {list.map((p) => (
          <li key={p.partId} className="flex items-center gap-3 px-3 py-2">
            <Checkbox checked={sel.has(p.partId)} onChange={() => toggle(p.partId)} />
            <button type="button" onClick={() => toggle(p.partId)} className="min-w-0 flex-1 text-left">
              <div className="truncate text-sm font-bold">{p.partCode}</div>
              <div className="truncate text-xs text-ink-soft">{p.partName}</div>
            </button>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{p.qty}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
