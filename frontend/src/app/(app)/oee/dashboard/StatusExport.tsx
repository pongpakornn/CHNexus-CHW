"use client";

import { useState } from "react";
import { ClockField } from "@/components/forms/ClockField";
import { DateField } from "@/components/forms/DateField";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { download } from "@/lib/api";

// STATUS DATA export = FiSMaC "Machine Status - Data" (Export to CSV) layout as Excel: start / end date + time, like FiSMaC's From / To
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDay = (s: string, n: number) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
/** production day (08:00 -> 08:00 next day) that holds now - FiSMaC "Today" */
const prodDay = () => { const n = new Date(); return n.getHours() < 8 ? addDay(ymd(n), -1) : ymd(n); };

export function StatusExport({ open, onClose, group, machine, scope }: { open: boolean; onClose: () => void; group: string; machine: string; scope: string }) {
  const toast = useToast();
  const [r, setR] = useState(() => { const d = prodDay(); return { fd: d, ft: "08:00", td: addDay(d, 1), tt: "08:00" }; });
  const [busy, setBusy] = useState(false);
  const from = `${r.fd}T${r.ft || "00:00"}`, to = `${r.td}T${r.tt || "00:00"}`;
  const bad = !r.fd || !r.td ? "เลือกวันที่ให้ครบ" : to <= from ? "เวลาสิ้นสุดต้องมากกว่าเวลาเริ่ม" : (Date.parse(to) - Date.parse(from)) / 86400000 > 31 ? "เลือกช่วงได้ไม่เกิน 31 วัน" : "";
  const today = () => { const d = prodDay(); setR({ fd: d, ft: "08:00", td: addDay(d, 1), tt: "08:00" }); };
  const go = async () => {
    setBusy(true);
    try {
      await download("/oee/status-export", { from, to, group, machine });
      toast.show("EXCEL", "สร้างไฟล์ STATUS DATA แล้ว", "ok");
      onClose();
    } catch (e) {
      toast.show("ERROR", (e as Error).message || "Export STATUS DATA ไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  };
  const btn = "rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition hover:-translate-y-0.5 active:scale-95 disabled:pointer-events-none disabled:opacity-50";
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="EXPORT STATUS DATA (FiSMaC)"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={`${btn} border border-line/60 bg-surface text-ink-soft`}>CANCEL</button>
          <button type="button" onClick={go} disabled={!!bad || busy} className={`${btn} bg-[#0284c7] text-white shadow-sm`}>{busy ? "EXPORTING…" : "EXPORT EXCEL"}</button>
        </div>
      }
    >
      <div className="grid gap-4">
        <p className="text-xs font-semibold leading-relaxed text-ink-soft">ทุกสถานะของเครื่องแบบหน้า Machine Status › Data ของ FiSMaC (Start / End / Break / Total / Main / Sub / User / Technical / Repair / Waiting) · เครื่อง: <b className="text-ink">{scope}</b> (ตามตัวกรองหน้า DASHBOARD)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2 rounded-xl bg-surface-2 p-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">FROM</div>
            <DateField label="DATE" value={r.fd} onChange={(v) => setR({ ...r, fd: v })} />
            <ClockField label="TIME" value={r.ft} onChange={(v) => setR({ ...r, ft: v })} clearable={false} />
          </div>
          <div className="grid gap-2 rounded-xl bg-surface-2 p-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">TO</div>
            <DateField label="DATE" value={r.td} onChange={(v) => setR({ ...r, td: v })} />
            <ClockField label="TIME" value={r.tt} onChange={(v) => setR({ ...r, tt: v })} clearable={false} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={today} className={`${btn} border border-line/60 bg-surface text-primary`}>TODAY 08:00 → 08:00</button>
          {bad && <span className="text-xs font-bold text-[var(--danger)]">{bad}</span>}
        </div>
      </div>
    </Modal>
  );
}
