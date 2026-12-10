"use client";

import { useMemo, useRef, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { SearchBox } from "@/components/layout/Page";
import { api, upload } from "@/lib/api";
import "./wof.css";

type Days = Record<string, number>;
type DRow = { itemId: number; partNo: string; sheet: string; days: Days; total: number; current: Days; changed: boolean };
type Preview = { id: string; file: string; sheets: { name: string; matched: number; rows: number }[]; rows: DRow[]; unmatched: { sheet: string; partNo: string }[] };

// 📂 DELIVERY FILE: เลือกไฟล์ DELIVERY SCHEDULE ของฝ่ายขาย -> กรองลูกค้า (ชีท) / Part -> IMPORT ยอดแถว PLAN ลงช่อง Delivery ของแผน
// Look & flow copy MASTER DATA › Forecast / Order › FORECAST FILE (ff-drop zone, ff-chips, ff-sum, ff-table); API calls unchanged
export function DeliveryFile({ planId, month, seq, onClose, onDone }: { planId: number; month: string; seq: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pv, setPv] = useState<Preview | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheets, setSheets] = useState<Set<string>>(new Set());
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const [q, setQ] = useState("");
  const [showUn, setShowUn] = useState(false);

  async function read(f: File) {
    if (!/\.xlsx?m?$/i.test(f.name)) return toast.show("WARNING", "รองรับเฉพาะไฟล์ Excel (.xlsx)", "warn");
    setReading(f.name);
    try {
      const r = await upload<Preview>(`/pcwof/plans/${planId}/delivery/preview?month=${month}&seq=${seq}`, f);
      setPv(r);
      setSheets(new Set(r.sheets.filter((s) => s.matched > 0).map((s) => s.name)));
      setTicks(new Set(r.rows.filter((x) => x.changed).map((x) => x.itemId)));
      toast.show("อ่านไฟล์แล้ว", `${r.file}\n${r.sheets.length} ลูกค้า (Sheet) • ${r.rows.length.toLocaleString()} ชิ้นงานที่ตรงกับแผน`, "ok");
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setReading(null);
    }
  }
  const shown = useMemo(() => (pv?.rows ?? []).filter((r) => sheets.has(r.sheet) && (!q.trim() || r.partNo.toLowerCase().includes(q.trim().toLowerCase()))), [pv, sheets, q]);
  const ids = shown.filter((r) => ticks.has(r.itemId)).map((r) => r.itemId);
  const flip = (id: number) => setTicks((s) => (s.delete(id) || s.add(id), new Set(s)));
  const flipSheet = (n: string) => setSheets((s) => (s.delete(n) || s.add(n), new Set(s)));
  const allOn = shown.length > 0 && ids.length === shown.length;
  const nChanged = shown.filter((r) => r.changed).length;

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
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CLOSE
          </button>
          <button type="button" className="cta-btn is-purple" disabled={ids.length === 0 || busy} onClick={doImport}>
            {busy ? "IMPORTING…" : `📥 IMPORT ${ids.length || ""}`}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        {/* 1️⃣ เลือกไฟล์ (ลากมาวางได้) */}
        <div
          className={`ff-drop ${drag ? "is-over" : ""} ${pv ? "is-loaded" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => !reading && fileRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileRef.current?.click())}
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f && !reading) void read(f);
          }}
        >
          <span className="ff-drop-ic" aria-hidden>
            {reading ? <i className="ff-spin" /> : "📂"}
          </span>
          <span className="min-w-0">
            <b>{reading ? `กำลังอ่านไฟล์ ${reading} …` : pv ? pv.file : "เลือกไฟล์ DELIVERY SCHEDULE (.xlsx)"}</b>
            <small>{reading ? "ไฟล์ใหญ่อาจใช้เวลาสักครู่ (อ่านที่ Server)" : pv ? "กดเพื่อเลือกไฟล์ใหม่ หรือลากไฟล์มาวาง" : "กดเพื่อเลือก หรือลากไฟล์มาวางที่นี่ · ระบบจะอ่านแถว PLAN ของแต่ละ Part"}</small>
          </span>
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
        </div>

        {pv && (
          <>
            {/* 2️⃣ ตัวกรอง */}
            <div className="grid gap-3">
              <div>
                <div className="ff-lab">
                  <span>
                    ลูกค้า (Sheet) • {sheets.size} จาก {pv.sheets.length}
                  </span>
                  <button type="button" className="ff-mini" onClick={() => setSheets(new Set(pv.sheets.filter((s) => s.matched > 0).map((s) => s.name)))}>
                    ตรงกับแผน
                  </button>
                  <button type="button" className="ff-mini" onClick={() => setSheets(new Set(pv.sheets.map((s) => s.name)))}>
                    ทุก Sheet
                  </button>
                  <button type="button" className="ff-mini" onClick={() => setSheets(new Set())}>
                    ไม่เลือก
                  </button>
                </div>
                <div className="ff-chips" role="group" aria-label="ลูกค้า (ชีท)">
                  {pv.sheets.map((s) => (
                    <button key={s.name} type="button" className={`ff-chip ${sheets.has(s.name) ? "is-on" : ""}`} aria-pressed={sheets.has(s.name)} onClick={() => flipSheet(s.name)} title={`${s.rows} แถว · ตรงกับแผน ${s.matched}`}>
                      {s.name}
                      <small>
                        {s.matched}/{s.rows}
                      </small>
                    </button>
                  ))}
                </div>
              </div>
              <SearchBox value={q} onChange={setQ} placeholder="ค้นหา Part No" className="min-w-[240px]" />
              <div className="ff-sum">
                <span>
                  <small>ชิ้นงาน</small>
                  <b>{shown.length.toLocaleString()}</b>
                </span>
                <span>
                  <small>เปลี่ยน</small>
                  <b>{nChanged.toLocaleString()}</b>
                </span>
                <span>
                  <small>เลือก IMPORT</small>
                  <b>{ids.length.toLocaleString()}</b>
                </span>
              </div>
            </div>

            {/* 3️⃣ ตารางตรวจก่อน IMPORT */}
            {shown.length === 0 ? (
              <p className="ff-ref">ไม่พบรายการที่ตรงกับแผนนี้ตามตัวกรอง</p>
            ) : (
              <div className="ff-table-wrap is-modal">
                <table className="ff-table">
                  <thead>
                    <tr>
                      <th>
                        <input type="checkbox" checked={allOn} aria-label="เลือกทั้งหมด" onChange={() => setTicks((s) => (allOn ? new Set([...s].filter((i) => !shown.some((r) => r.itemId === i))) : new Set([...s, ...shown.map((r) => r.itemId)])))} />
                      </th>
                      <th>PART NO</th>
                      <th>ลูกค้า</th>
                      <th>DELIVERY (ไฟล์ vs ปัจจุบัน)</th>
                      <th className="is-num">TOTAL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => {
                      const dd = Object.keys(r.days).sort((a, b) => Number(a) - Number(b));
                      return (
                        <tr key={r.itemId + r.sheet}>
                          <td data-label="เลือก">
                            <input type="checkbox" checked={ticks.has(r.itemId)} onChange={() => flip(r.itemId)} aria-label={`เลือก ${r.partNo}`} />
                          </td>
                          <td data-label="PART NO" className="is-pn">
                            <b>{r.partNo}</b>
                            {r.changed && <i className="wof-chip is-wait"> เปลี่ยน</i>}
                          </td>
                          <td data-label="ลูกค้า">{r.sheet}</td>
                          <td data-label="DELIVERY">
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
                          <td data-label="TOTAL" className="is-num">
                            {r.total.toLocaleString("en-US")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {pv.unmatched.length > 0 && (
              <div>
                <button type="button" className="ff-mini" aria-expanded={showUn} onClick={() => setShowUn((v) => !v)}>
                  {showUn ? "▾" : "▸"} ไม่ตรงกับแผน {pv.unmatched.length} รายการ
                </button>
                {showUn && (
                  <ul className="ff-ref mt-2 max-h-32 overflow-auto">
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
      </div>
    </Modal>
  );
}
