"use client";

import { useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { ChoiceCard } from "@/components/buttons/ChoiceCard";

// quantity method shared by RETURN (STORE-OUTS) and READY OUT
export type ReadyQty = "BOXES" | "PACK" | "ALL" | "TYPE";
export type ReadyDest = { code: string; name: string };
export type ReadyPick = { qty: ReadyQty; dest: string };

export const QTY_MODES: ReadyQty[] = ["BOXES", "PACK", "ALL", "TYPE"];
export const QTY_LABEL: Record<ReadyQty, string> = { BOXES: "BOXES", PACK: "PACKING", ALL: "ALL", TYPE: "TYPE QTY" };
export const QTY_CARDS: { code: ReadyQty; icon: string; color: string; title: string; detail: string; ready: string }[] = [
  { code: "BOXES", icon: "🧮", color: "#7c3aed", title: "BOXES", detail: "กรอกจำนวนกล่องที่รับกลับ", ready: "กรอกจำนวนกล่อง" },
  { code: "PACK", icon: "📦", color: "#16a34a", title: "PACKING", detail: "สแกนทีละกล่อง 1 สแกน = 1 PACKING", ready: "สแกนทีละกล่อง 1 สแกน = 1 PACKING" },
  { code: "ALL", icon: "📥", color: "#0d9488", title: "ALL", detail: "สแกน 1 กล่อง = รับกลับทั้งหมดที่ส่งออกไป", ready: "สแกน 1 กล่อง = ทั้งหมดที่พร้อมใช้" },
  { code: "TYPE", icon: "⌨️", color: "#2563eb", title: "TYPE QTY", detail: "กรอกจำนวนชิ้นเองทุกครั้งที่สแกน", ready: "กรอกจำนวนชิ้นเองทุกครั้งที่สแกน" },
];

export const READY_KEY = "scan-ready-out";
// READY OUT goes to STORE-WIP or PRODUCTION only (STORE-FG removed)
export const FALLBACK_DESTS: ReadyDest[] = [
  { code: "STORE-WIP", name: "คลังงานระหว่างผลิต" },
  { code: "PRODUCTION", name: "ออกไปผลิต (ไม่เข้าคลัง)" },
];
const COLORS = ["#0d9488", "#2563eb"];

export function readReadyPick(): ReadyPick {
  try {
    const v = JSON.parse(localStorage.getItem(READY_KEY) ?? "null");
    if (v && QTY_MODES.includes(v.qty) && typeof v.dest === "string") return v;
  } catch {
    /* none saved */
  }
  return { qty: "PACK", dest: "" };
}

// READY OUT popup: 1. destination card -> 2. quantity method cards (click = confirm and start the mode)
export function ReadyOutModal({ open, pick, dests, onClose, onConfirm }: { open: boolean; pick: ReadyPick; dests?: ReadyDest[]; onClose: () => void; onConfirm: (p: ReadyPick) => void }) {
  const list = dests && dests.length > 0 ? dests : FALLBACK_DESTS;
  // a saved destination that is no longer offered (e.g. STORE-FG) = choose again
  const [dest, setDest] = useState(list.some((d) => d.code === pick.dest) ? pick.dest : "");
  return (
    <Modal open={open} title="READY OUT" onClose={onClose} footer={<button className="btn-ghost" onClick={onClose}>CANCEL</button>}>
      <p className="mb-2 text-sm font-semibold">1. เลือกปลายทาง</p>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="DESTINATION">
        {list.map((d, i) => (
          <ChoiceCard
            key={d.code}
            color={COLORS[i % COLORS.length]}
            icon={<span aria-hidden>{d.code === "PRODUCTION" ? "🏭" : "📦"}</span>}
            title={d.code}
            detail={d.name}
            on={dest === d.code}
            delay={i}
            onClick={() => setDest(d.code)}
          />
        ))}
      </div>
      {dest && (
        <>
          <p className="mb-2 mt-5 text-sm font-semibold">2. วิธีนับจำนวน (กดเพื่อเริ่มโหมด)</p>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="QUANTITY METHOD">
            {QTY_CARDS.map((c, i) => (
              <ChoiceCard key={c.code} color={c.color} icon={<span aria-hidden>{c.icon}</span>} title={c.title} detail={c.ready} on={pick.qty === c.code} delay={i} onClick={() => onConfirm({ qty: c.code, dest })} />
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
