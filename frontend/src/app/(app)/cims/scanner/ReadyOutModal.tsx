"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Modal } from "@/components/modals/Modal";
import { ChoiceCard } from "@/components/buttons/ChoiceCard";
import "../../pp/pp.css"; // .pp-depts pill switch (same as the Capacity department filter)

export type ReadyQty = "PACK" | "TYPE";
export type ReadyDest = { code: string; name: string };
export type ReadyPick = { qty: ReadyQty; dest: string };

export const READY_KEY = "scan-ready-out";
export const FALLBACK_DESTS: ReadyDest[] = [
  { code: "STORE-FG", name: "คลังสินค้าสำเร็จรูป" },
  { code: "STORE-WIP", name: "คลังงานระหว่างผลิต" },
  { code: "PRODUCTION", name: "ออกไปผลิต (ไม่เข้าคลัง)" },
];
const COLORS = ["#16a34a", "#0d9488", "#2563eb", "#7c3aed"];

export function readReadyPick(): ReadyPick {
  try {
    const v = JSON.parse(localStorage.getItem(READY_KEY) ?? "null");
    if (v && (v.qty === "PACK" || v.qty === "TYPE") && typeof v.dest === "string") return v;
  } catch {
    /* none saved */
  }
  return { qty: "PACK", dest: "" };
}

// READY OUT popup: step 1 = quantity method (pill switch), step 2 = destination card (click = confirm)
export function ReadyOutModal({ open, pick, dests, onClose, onConfirm }: { open: boolean; pick: ReadyPick; dests?: ReadyDest[]; onClose: () => void; onConfirm: (p: ReadyPick) => void }) {
  const list = dests && dests.length > 0 ? dests : FALLBACK_DESTS;
  const [qty, setQty] = useState<ReadyQty>(pick.qty);
  const dest = pick.dest;
  const tabs: { code: ReadyQty; name: string; th: string }[] = [
    { code: "PACK", name: "PACKING", th: "สแกนต่อเนื่อง 1 สแกน = 1 PACKING" },
    { code: "TYPE", name: "TYPE QTY", th: "กรอกจำนวนเองทุกครั้งที่สแกน" },
  ];
  return (
    <Modal open={open} title="READY OUT" onClose={onClose} footer={<button className="btn-ghost" onClick={onClose}>CANCEL</button>}>
      <p className="mb-2 text-sm font-semibold">1. วิธีนับจำนวน</p>
      <div className="pp-depts" role="tablist" aria-label="QUANTITY METHOD">
        {tabs.map((t) => (
          <button key={t.code} type="button" role="tab" aria-selected={qty === t.code} className={qty === t.code ? "is-on" : ""} onClick={() => setQty(t.code)} title={t.th}>
            {qty === t.code && <motion.span layoutId="ready-qty-on" className="pp-dept-on" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
            <span className="relative">{t.name}</span>
          </button>
        ))}
      </div>
      <p className="mb-2 mt-5 text-sm font-semibold">2. เลือกปลายทาง (กดเพื่อเริ่มโหมด)</p>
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
            onClick={() => onConfirm({ qty, dest: d.code })}
          />
        ))}
      </div>
    </Modal>
  );
}
