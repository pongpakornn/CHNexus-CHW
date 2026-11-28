"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api, upload } from "@/lib/api";
import type { LgPreview } from "@/lib/logistics";
import "./delivery.css";

// 📂 IMPORT DELIVERY SCHEDULE: เลือกไฟล์ -> ตัวอย่าง (ชีท = ลูกค้า) -> ติ๊กชีทที่จะนำเข้า -> IMPORT (เดือนเดิม = แทนที่)
export function ImportModal({ month, onClose, onDone }: { month: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pv, setPv] = useState<LgPreview | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());

  useEffect(() => fileRef.current?.click(), []);

  async function read(f: File) {
    if (!/\.xlsx?m?$/i.test(f.name)) return toast.show("WARNING", "รองรับเฉพาะไฟล์ Excel (.xlsx)", "warn");
    setReading(true);
    try {
      const r = await upload<LgPreview>(`/logistics/delivery/preview?month=${month}`, f);
      setPv(r);
      setSel(new Set(r.sheets.map((s) => s.name)));
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setReading(false);
    }
  }
  const flip = (n: string) => setSel((s) => (s.delete(n) || s.add(n), new Set(s)));
  const parts = pv?.sheets.filter((s) => sel.has(s.name)).reduce((a, s) => a + s.parts, 0) ?? 0;

  async function doImport() {
    if (!pv || sel.size === 0 || busy) return;
    setBusy(true);
    try {
      const r = await api<{ message?: string }>("/logistics/delivery/import", { method: "POST", body: { id: pv.id, sheets: [...sel] } });
      toast.show("Saved", r?.message ?? `นำเข้า Delivery Schedule ${sel.size} ลูกค้าแล้ว`, "ok");
      onDone();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="📂 IMPORT DELIVERY SCHEDULE"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={() => fileRef.current?.click()} disabled={reading || busy}>
            เลือกไฟล์ใหม่
          </button>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CLOSE
          </button>
          <button type="button" className="cta-btn is-purple" disabled={sel.size === 0 || busy || reading} onClick={doImport}>
            {busy ? "IMPORTING…" : `IMPORT ${sel.size || ""}`}
          </button>
        </>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xlsm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void read(f);
        }}
      />
      {reading ? (
        <div className="grid gap-2" aria-busy>
          <small>กำลังอ่านไฟล์…</small>
          <div className="nx-skel h-40 rounded-xl" />
        </div>
      ) : !pv ? (
        <small>เลือกไฟล์ DELIVERY SCHEDULE (.xlsx) ของฝ่ายขาย · 1 ชีท = 1 ลูกค้า · ระบบจะอ่านแถว PLAN / ACTL / BAL / STOCK ของแต่ละ Part (เดือน {month})</small>
      ) : pv.sheets.length === 0 ? (
        <small>ไม่พบข้อมูลในไฟล์นี้ · ตรวจสอบรูปแบบไฟล์แล้วเลือกใหม่</small>
      ) : (
        <>
          <small>
            {pv.file} · {pv.sheets.length} ลูกค้า (ชีท) · เลือกแล้ว {sel.size} ลูกค้า / {parts.toLocaleString()} Part
          </small>
          <div className="lg-tools">
            <button type="button" onClick={() => setSel(new Set(pv.sheets.map((s) => s.name)))}>
              เลือกทั้งหมด
            </button>
            <button type="button" onClick={() => setSel(new Set())}>
              ไม่เลือกเลย
            </button>
          </div>
          <div className="lg-chips" role="group" aria-label="ลูกค้า (ชีท)">
            {pv.sheets.map((s) => (
              <button key={s.name} type="button" aria-pressed={sel.has(s.name)} className={sel.has(s.name) ? "is-on" : ""} onClick={() => flip(s.name)}>
                {s.name} · {s.parts}
                {s.exists && <em>มีข้อมูลแล้ว · จะแทนที่</em>}
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
