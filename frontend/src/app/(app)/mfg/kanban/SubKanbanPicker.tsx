"use client";

import { useMemo, useState } from "react";
import { Empty, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useDebounced } from "@/lib/useDebounced";
import { Seg } from "./TypeFields";
import { n0, PartImg, TypePill, type Kanban } from "./shared";

// KANBAN PICKER (SET FLOW of a MAIN kanban): choose the sub kanbans of ONE step
//   type filter · search (words AND) · same PART first, then same CUSTOMER, then the rest · multi-select
const TYPES = [
  { v: "ALL", l: "ทั้งหมด" },
  { v: "WITHDRAWAL", l: "สั่งเบิก" },
  { v: "SETUP", l: "สั่ง Setup" },
  { v: "PRODUCTION", l: "สั่งผลิต" },
] as const;
const SHOW = 80; // shortcut: render the first 80 matches, narrow with search / type for more

export function SubKanbanPicker({ main, subs, picked, step, onClose, onDone }: { main: Kanban; subs: Kanban[]; picked: number[]; step: number; onClose: () => void; onDone: (ids: number[]) => void }) {
  const [sel, setSel] = useState<number[]>(picked);
  const [type, setType] = useState<string>("ALL");
  const [key, setKey] = useState("");
  const q = useDebounced(key, 200);
  const rows = useMemo(() => {
    const words = q.trim().toUpperCase().split(/\s+/).filter(Boolean);
    const rank = (k: Kanban) => (main.partId && k.partId === main.partId ? 0 : main.customer && k.customer === main.customer ? 1 : 2);
    return subs
      .filter((k) => (type === "ALL" || k.kanbanType === type) && words.every((w) => [k.code, k.partA, k.partNo, k.name, k.customer, k.zone, k.machineCode, k.withdrawKind].some((v) => (v ?? "").toUpperCase().includes(w))))
      .sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code));
  }, [subs, main, type, q]);
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const only = (id: number) => onDone(sel.includes(id) ? sel : [...sel, id]); // double click / Enter on a row = pick it and close
  const tag = (k: Kanban) => (main.partId && k.partId === main.partId ? "PART เดียวกัน" : main.customer && k.customer === main.customer ? "ลูกค้าเดียวกัน" : null);

  return (
    <Modal
      open
      wide
      title={`＋ เลือก KANBAN ย่อย • จุดที่ ${step} • ${main.code}`}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-xs font-bold text-ink-soft">เลือกแล้ว {n0(sel.length)} ใบ</span>
          <button type="button" className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="btn bg-accent min-w-[140px]" onClick={() => onDone(sel)}>
            ✓ ตกลง
          </button>
        </>
      }
    >
      <div className="kb grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Seg label="KANBAN TYPE" value={type} ro={false} opts={TYPES} onPick={setType} />
          <SearchBox value={key} onChange={setKey} placeholder="ค้นหา CODE / PART / PART NO / PRODUCT / CUSTOMER (พิมพ์หลายคำได้)" className="md-search ml-auto w-[360px] max-w-full" />
        </div>
        {rows.length === 0 ? (
          <Empty>{subs.length ? "ไม่พบ KANBAN ย่อยที่ค้นหา" : "ยังไม่มี KANBAN ย่อย · สร้างที่แท็บ KANBAN ย่อยก่อน"}</Empty>
        ) : (
          <ul className="grid max-h-[55vh] gap-2 overflow-auto pr-1">
            {rows.slice(0, SHOW).map((k) => {
              const on = sel.includes(k.id);
              const t = tag(k);
              return (
                <li key={k.id}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k.id)} onDoubleClick={() => only(k.id)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); only(k.id); } }} className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors duration-200 ${on ? "border-primary bg-primary/5" : "border-line/70 bg-surface hover:bg-black/[.03]"}`}>
                    <span className={`grid size-5 shrink-0 place-items-center rounded-md border-2 text-[11px] font-black ${on ? "border-primary bg-primary text-white" : "border-line"}`} aria-hidden>
                      {on ? "✓" : ""}
                    </span>
                    <span className="size-11 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-white p-0.5">
                      <PartImg partId={k.partId} className="size-full !text-lg" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-mono">{k.code}</b>
                      <span className="block truncate text-xs font-semibold text-ink-soft">
                        {[k.name, k.customer, k.zone].filter(Boolean).join(" · ") || "-"}
                      </span>
                    </span>
                    {t && <span className="kb-pill is-ok hidden shrink-0 sm:inline-flex">{t}</span>}
                    <TypePill type={k.kanbanType} name={TYPES.find((x) => x.v === k.kanbanType)?.l} className="shrink-0" />
                  </button>
                </li>
              );
            })}
            {rows.length > SHOW && <li className="py-1 text-center text-xs font-bold text-ink-soft">แสดง {SHOW} จาก {n0(rows.length)} รายการ · พิมพ์ค้นหาเพื่อกรองเพิ่ม</li>}
          </ul>
        )}
      </div>
    </Modal>
  );
}
