"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api, upload } from "@/lib/api";
import "./wof.css";

type Days = Record<string, number>;
type DRow = { itemId: number; partNo: string; sheet: string; days: Days; total: number; current: Days; changed: boolean };
type Preview = { id: string; file: string; sheets: { name: string; matched: number; rows: number }[]; rows: DRow[]; unmatched: { sheet: string; partNo: string }[] };

// 📂 DELIVERY FILE: เลือกไฟล์ DELIVERY SCHEDULE ของฝ่ายขาย -> กรองลูกค้า (ชีท) / Part -> IMPORT ยอดแถว PLAN ลงช่อง Delivery ของแผน
export function DeliveryFile({ planId, month, seq, onClose, onDone }: { planId: number; month: string; seq: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pv, setPv] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheets, setSheets] = useState<Set<string>>(new Set());
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const [q, setQ] = useState("");
  const [showUn, setShowUn] = useState(false);

  useEffect(() => fileRef.current?.click(), []);

  async function read(f: File) {
    if (!/\.xlsx?m?$/i.test(f.name)) return toast.show("WARNING", "รองรับเฉพาะไฟล์ Excel (.xlsx)", "warn");
    setReading(true);
    try {
      const r = await upload<Preview>(`/pcwof/plans/${planId}/delivery/preview?month=${month}&seq=${seq}`, f);
      setPv(r);
      setSheets(new Set(r.sheets.filter((s) => s.matched > 0).map((s) => s.name)));
      setTicks(new Set(r.rows.filter((x) => x.changed).map((x) => x.itemId)));
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setReading(false);
    }
  }
  const shown = useMemo(() => (pv?.rows ?? []).filter((r) => sheets.has(r.sheet) && (!q.trim() || r.partNo.toLowerCase().includes(q.trim().toLowerCase()))), [pv, sheets, q]);
  const ids = shown.filter((r) => ticks.has(r.itemId)).map((r) => r.itemId);
  const flip = (id: number) => setTicks((s) => (s.delete(id) || s.add(id), new Set(s)));
  const flipSheet = (n: string) => setSheets((s) => (s.delete(n) || s.add(n), new Set(s)));
  const allOn = shown.length > 0 && ids.length === shown.length;

  async function doImport() {
    if (!pv || ids.length === 0) return;
    setBusy(true);
    try {
      const r = await api<{ message?: string }>(`/pcwof/plans/${planId}/delivery/import`, { method: "POST", body: { id: pv.id, itemIds: ids, sheets: [...sheets] } });
      toast.show("Saved", r?.message ?? `นำเข้ายอด Delivery ${ids.length} ชิ้นงานแล้ว`, "ok");
      onDone();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="📂 DELIVERY FILE"
      onClose={onClose}
      size="xl"
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={() => fileRef.current?.click()} disabled={reading || busy}>
            เลือกไฟล์ใหม่
          </button>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CLOSE
          </button>
          <button type="button" className="cta-btn is-purple" disabled={ids.length === 0 || busy} onClick={doImport}>
            {busy ? "IMPORTING…" : `IMPORT ${ids.length || ""}`}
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
        <small>เลือกไฟล์ DELIVERY SCHEDULE (.xlsx) ของฝ่ายขาย · ระบบจะอ่านแถว PLAN ของแต่ละ Part</small>
      ) : (
        <>
          <small>
            {pv.file} · {pv.sheets.length} ลูกค้า (ชีท) · {pv.rows.length} ชิ้นงานที่ตรงกับแผน
          </small>
          <div className="wof-df-chips" role="group" aria-label="ลูกค้า (ชีท)">
            {pv.sheets.map((s) => (
              <button key={s.name} type="button" className={sheets.has(s.name) ? "is-on" : ""} onClick={() => flipSheet(s.name)} title={`${s.rows} แถว · ตรงกับแผน ${s.matched}`}>
                {s.name} · {s.matched}/{s.rows}
              </button>
            ))}
          </div>
          <input className="wof-search" value={q} placeholder="ค้นหา Part No" onChange={(e) => setQ(e.target.value)} />
          {shown.length === 0 ? (
            <small>ไม่พบรายการที่ตรงกับแผนนี้ตามตัวกรอง</small>
          ) : (
            <div className="wof-df-tbl">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input type="checkbox" checked={allOn} aria-label="เลือกทั้งหมด" onChange={() => setTicks((s) => (allOn ? new Set([...s].filter((i) => !shown.some((r) => r.itemId === i))) : new Set([...s, ...shown.map((r) => r.itemId)])))} />
                    </th>
                    <th>PART NO</th>
                    <th>ลูกค้า</th>
                    <th>DELIVERY (ไฟล์ vs ปัจจุบัน)</th>
                    <th>TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const dd = Object.keys(r.days).sort((a, b) => Number(a) - Number(b));
                    return (
                      <tr key={r.itemId + r.sheet}>
                        <td>
                          <input type="checkbox" checked={ticks.has(r.itemId)} onChange={() => flip(r.itemId)} aria-label={`เลือก ${r.partNo}`} />
                        </td>
                        <td>
                          <b>{r.partNo}</b>
                          {r.changed && <i className="wof-chip is-wait"> เปลี่ยน</i>}
                        </td>
                        <td>{r.sheet}</td>
                        <td>
                          <div className="wof-df-days">
                            {dd.length === 0 && "-"}
                            {dd.map((k) => {
                              const chg = (r.current?.[k] ?? 0) !== r.days[k];
                              return (
                                <span key={k} className={chg ? "is-chg" : ""} title={`วันที่ ${k}: ปัจจุบัน ${r.current?.[k] ?? 0}`}>
                                  {k}: {chg && <s>{r.current?.[k] ?? 0}</s>} {r.days[k]}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td>{r.total.toLocaleString("en-US")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {pv.unmatched.length > 0 && (
            <div className="mt-2">
              <button type="button" className="text-xs font-bold underline" aria-expanded={showUn} onClick={() => setShowUn((v) => !v)}>
                {showUn ? "▾" : "▸"} ไม่ตรงกับแผน {pv.unmatched.length} รายการ
              </button>
              {showUn && (
                <ul className="mt-1 max-h-32 overflow-auto text-xs">
                  {pv.unmatched.map((u, i) => (
                    <li key={i}>
                      {u.sheet} · {u.partNo}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
