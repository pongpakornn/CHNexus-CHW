"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modals/Modal";
import { Loading } from "@/components/layout/Page";
import { FlowDiagram, type FlowColumn } from "@/components/flow/FlowDiagram";
import { api } from "@/lib/api";
import type { Product } from "./types";

// 🔀 coating flow (นนท์ 2026-12-03): 1) scan IN at STORE-COAT = stock + "รอส่งชุบ" · 2) scan OUT = "ส่งชุบ" (sent accumulates)
//    3) scan IN at STORE-ZINC = sent goes down, ZINC stock up, "พร้อมใช้งาน" · chips next to PD CODE + FLOW button (Flow preview)
//    one-stock flow (script 131, STORE-OUTS "Store Out Source"): IN = รอส่ง · OUT = ส่งออก (ผู้รับจ้าง) · RETURN at the same stock = พร้อมใช้งาน
const nz = (n?: number | null) => Number(n ?? 0);
const words = (self?: boolean) => (self ? { wait: "รอส่ง", sent: "ส่งออก" } : { wait: "รอส่งชุบ", sent: "ส่งชุบ" });

export function FlowChips({ p, code, self }: { p: Product; code: string; self?: boolean }) {
  const st = p.flowStage;
  if (!st) return null;
  const w = words(self);
  const chip = "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none";
  return (
    <>
      {st === 3 ? (
        <span className={`${chip} bg-[#e8f5e9] text-[#2e7d32]`}>✓ พร้อมใช้งาน</span>
      ) : st === 2 ? (
        <span className={`${chip} bg-[#fff3e0] text-[#b45309]`}>🚚 {w.sent} {nz(p.flowSent).toLocaleString()}</span>
      ) : (
        <>
          <span className={`${chip} bg-[#e8eaf6] text-[#3949ab]`} title={`อยู่ที่ ${code}`}>⏳ {w.wait}</span>
          {nz(p.flowSent) > 0 && <span className={`${chip} bg-[#fff3e0] text-[#b45309]`}>🚚 {w.sent} {nz(p.flowSent).toLocaleString()}</span>}
        </>
      )}
    </>
  );
}

export type FlowView = "WAIT" | "SENT" | "READY";

// top-right switch of a flow-first stock (COAT): รอส่งชุบ <-> ส่งชุบแล้ว (the table flips)
export function FlowViewSwitch({ value, onChange, self, counts }: { value: FlowView; onChange: (v: FlowView) => void; self?: boolean; counts?: Record<FlowView, number> }) {
  const opt = (v: FlowView, icon: string, label: string, th: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={value === v}
      title={th}
      onClick={() => value !== v && onChange(v)}
      className={`flex items-center gap-1.5 min-h-11 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold tracking-wider transition duration-300 [transition-timing-function:var(--ease-drop)] active:scale-95 ${
        value === v ? (v === "SENT" ? "bg-[#b45309] text-white shadow-[0_4px_14px_-4px_rgb(245_158_11/0.7)]" : v === "READY" ? "bg-[#15803d] text-white shadow-[0_4px_14px_-4px_rgb(34_165_89/0.7)]" : "bg-[#6366f1] text-white shadow-[0_4px_14px_-4px_rgb(99_102_241/0.7)]") : "text-ink-soft hover:bg-surface-2"
      }`}
    >
      <span aria-hidden>{icon}</span>
      {label}
      {counts && (
        <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center tabular-nums ${value === v ? "bg-white/25" : "bg-surface-2"}`} aria-label={`${counts[v]} รายการ`}>
          {counts[v]}
        </span>
      )}
    </button>
  );
  return (
    <div role="tablist" aria-label="มุมมอง FLOW" className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-sm">
      {self ? opt("WAIT", "⏳", "WAIT TO SEND", "สินค้ารอส่ง (ยังอยู่ในคลังนี้)") : opt("WAIT", "⏳", "WAIT COATING", "สินค้ารอส่งชุบ (ยังอยู่ในคลังนี้)")}
      {self ? opt("SENT", "🚚", "SENT OUT", "ยอดที่ส่งออกแล้ว รอรับกลับ (RETURN)") : opt("SENT", "🚚", "SENT TO COATING", "ยอดที่ส่งชุบแล้ว รอรับเข้าคลังถัดไป")}
      {self && opt("READY", "✓", "READY", "ยอดที่รับกลับแล้ว พร้อมใช้งาน (RETURN)")}
    </div>
  );
}

export function FlowButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="ดู FLOW ของสินค้านี้"
      className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-accent transition hover:bg-surface-2 active:scale-95"
    >
      <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="3" cy="8" r="1.6" />
        <circle cx="13" cy="8" r="1.6" />
        <path d="M4.8 8h6.4M9 5.8L11.2 8 9 10.2" />
      </svg>
      FLOW
    </button>
  );
}

type FlowData = {
  first: { code: string; name: string };
  next: { code: string; name: string };
  part: { partId: number; partCode: string; partB: string; partName: string };
  atFirst: number;
  sent: number;
  done: number;
  stage: number;
  lastIn: string | null;
  lastOut: string | null;
  lastDone: string | null;
};

const when = (d: string | null) => (d ? new Date(d).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) : "-");

export function FlowModal({ stkId, part, onClose }: { stkId: string | number; part: Product; onClose: () => void }) {
  const [d, setD] = useState<FlowData | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    api<FlowData>(`/store/${stkId}/flow/${part.partId}`)
      .then((r) => live && setD(r))
      .catch((e) => live && setErr((e as Error).message || "โหลดไม่สำเร็จ"));
    return () => {
      live = false;
    };
  }, [stkId, part.partId]);

  const cols = useMemo<FlowColumn[]>(() => {
    if (!d) return [];
    const self = d.first.code === d.next.code;   // one-stock flow: RETURN at the same stock = ready
    const w = words(self);
    const node = (id: string, title: string, sub: string, at: string | null, color: string, icon: string) => ({
      id,
      title,
      sub,
      meta: <>{when(at)}</>,
      color,
      icon,
    });
    return [
      { key: "a", label: "①", nodes: [node("a", d.first.code, `${w.wait} ${nz(d.atFirst).toLocaleString()}`, d.lastIn, "#6366f1", "⏳")] },
      { key: "b", label: "②", nodes: [node("b", w.sent, `${nz(d.sent).toLocaleString()} · ${self ? "รอรับกลับ (RETURN)" : `รอรับเข้า ${d.next.code}`}`, d.lastOut, "#f59e0b", "🚚")] },
      { key: "c", label: "③", nodes: [node("c", self ? "RETURN" : d.next.code, `พร้อมใช้งาน · ${self ? "รับกลับแล้ว" : "รับเข้าแล้ว"} ${nz(d.done).toLocaleString()}`, d.lastDone, "#22a559", "✓")] },
    ];
  }, [d]);

  // WIP parts have PartCode "-" -> show PART B / name instead
  const label = [part.partCode, part.partB, part.partName].find((x) => x && x.trim() && x.trim() !== "-") ?? "";
  // portal: the store page has transformed parents that trap position:fixed (the header stayed above the backdrop)
  return createPortal(
    <Modal open wide title={`FLOW • ${label}`} onClose={onClose}>
      {err ? (
        <p className="py-6 text-center font-bold text-[#dc143c]">โหลดข้อมูล FLOW ไม่สำเร็จ: {err}</p>
      ) : !d ? (
        <Loading />
      ) : (
        <div className="fd-center">
          <FlowDiagram columns={cols} holdAt={Math.min(Math.max(d.stage, 1), 3) - 1} ariaLabel={`FLOW ของ ${label}: ${d.first.code} → ${words(d.first.code === d.next.code).sent} → ${d.first.code === d.next.code ? "RETURN" : d.next.code}`} />
        </div>
      )}
    </Modal>,
    document.body,
  );
}
