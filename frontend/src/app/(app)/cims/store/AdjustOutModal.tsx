"use client";

import { useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { ChoiceCard, Glyph } from "@/components/buttons/ChoiceCard";
import { api } from "@/lib/api";
import { parseNum, qty } from "@/lib/format";
import { codeOf, type Product, type Stock } from "./types";

// MANAGE STOCK > ADJUST of a general stock: cut ONE product at a time (PCS = loose pieces only · BOX = whole boxes x packing)
type Mode = "PCS" | "BOX";

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#ebe7f4] bg-[#faf9fd] px-3 py-2">
      <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{label}</div>
      <div className="truncate text-sm font-extrabold tabular-nums">{value || "-"}</div>
    </div>
  );
}

export function AdjustOutModal({ stock, product: p, onClose, onDone }: { stock: Stock; product: Product; onClose: () => void; onDone: (msg: string) => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("PCS");
  const [val, setVal] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  const pack = parseNum(p.packSize);
  const box = parseNum(p.stockBox), all = parseNum(p.stockPcs);
  // PCS = loose pieces only (outside full boxes), the API refuses more
  const loose = all !== null && box !== null && pack !== null && Number.isFinite(all) && Number.isFinite(box) && Number.isFinite(pack) && pack > 0 ? Math.max(0, all - box * pack) : all;
  const have = mode === "BOX" ? box : loose;
  const n = parseNum(val);
  const pcs = mode === "BOX" && n !== null && Number.isFinite(n) && pack !== null && Number.isFinite(pack) ? n * pack : null;

  async function save() {
    if (busy) return;
    if (n === null || Number.isNaN(n) || n <= 0) return toast.show("WARNING", "กรุณากรอกจำนวนที่มากกว่า 0", "warn");
    if (!stock.allowDecimal && !Number.isInteger(n)) return toast.show("WARNING", "จำนวนต้องเป็นจำนวนเต็ม", "warn");
    if (have !== null && Number.isFinite(have) && n > have) return toast.show("WARNING", `จำนวนเกินยอดคงเหลือ (${qty(have)} ${mode === "BOX" ? "กล่อง" : "ชิ้น"})`, "warn");
    setBusy(true);
    try {
      const r = await api<{ message: string }>(`/store/${stock.stkId}/products/${p.partId}/adjust-out`, { method: "POST", body: { mode, qty: n, remark: remark.trim() || undefined } });
      onDone(r.message);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="⚖ ADJUST STOCK"
      onClose={onClose}
      footer={
        <>
          <button className="fill-btn" onClick={onClose}>
            CANCEL
          </button>
          <button className="cta-btn is-orange" onClick={save} disabled={busy || !val.trim()}>
            {busy ? "⏳ SAVING..." : "✔ CONFIRM"}
          </button>
        </>
      }
    >
      <div className="mng-head items-center">
        <span className="sc-tag">{stock.code}</span>
        {p.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl} alt="" className="size-12 shrink-0 rounded-lg object-contain" />
        )}
        <div className="min-w-0">
          <b className="break-all">
            {stock.isLiveView && p.partA && p.partA !== "-" ? `${p.partA} • ` : ""}
            {codeOf(p)}
          </b>
          <div className="text-xs font-semibold text-ink-soft">{p.partName}</div>
        </div>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Tile label="STOCK (BOX)" value={p.stockBox} />
        <Tile label="STOCK (PCS)" value={p.stockPcs} />
        <Tile label="PACKING" value={p.packSize} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceCard color="#ea580c" on={mode === "PCS"} onClick={() => setMode("PCS")} icon={<Glyph d="M12 4v16M7 20h10M5 7h14" />} title="PCS (เศษ)" detail="ตัดเฉพาะ STOCK (PCS) ตามจำนวนชิ้น" />
        <ChoiceCard color="#2563eb" on={mode === "BOX"} onClick={() => setMode("BOX")} delay={1} icon={<Glyph d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" />} title="PACKING (กล่อง)" detail="ตัดเป็นจำนวนกล่อง x จำนวนชิ้นต่อกล่อง" />
      </div>
      <label className="mt-4 block">
        <span className="mb-1 block text-xs font-extrabold uppercase text-ink-soft">{mode === "BOX" ? "จำนวนกล่อง (BOX) *" : "จำนวนชิ้น (PCS) *"}</span>
        <input className="field" inputMode="decimal" autoFocus value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="0" />
        {pcs !== null && <span className="mt-1 block text-[11px] font-bold text-ink-soft">= {qty(pcs)} PCS ({val.trim()} x {qty(pack)})</span>}
      </label>
      <label className="mt-3 block">
        <span className="mb-1 block text-xs font-extrabold uppercase text-ink-soft">REMARK</span>
        <textarea className="field min-h-[64px]" maxLength={500} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="เหตุผล (ถ้ามี)" />
      </label>
    </Modal>
  );
}
