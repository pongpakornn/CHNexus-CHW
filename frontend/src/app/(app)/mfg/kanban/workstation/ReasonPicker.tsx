"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/modals/Modal";

// problem reasons (script 128, OEE "DOWN TIME" sheet): NG (required) · REPAIR (required) · BREAK / CHANGEOVER (optional, can skip)
// kind (script 136, PROBLEM CHECK LIST): which action shows the reason · null / "ALL" = every picker
export type Reason = { id: number; group: string; reason: string; kind?: string | null };
export type Ask = "NG" | "REPAIR" | "BREAK" | "CHANGEOVER";
export const fits = (r: Reason, ask: Ask) => !r.kind || r.kind === "ALL" || r.kind === ask;

const GROUP_TH: Record<string, string> = {
  "M/C BREAK DOWN": "เครื่องจักรเสีย",
  "SET UP": "ตั้งเครื่อง",
  "QUALITY DOWNTIME": "ปัญหาคุณภาพ",
  "MATERIAL SHORTAGE": "วัตถุดิบขาด",
  "TOOLING DOWNTIME": "แม่พิมพ์ / Tooling",
  "METHOD DOWNTIME": "วิธีการทำงาน",
  "PLAN DOWNTIME": "แผน / กิจกรรม",
  "NO INPUT": "ไม่มีงานป้อน",
};
const START: Record<Ask, string> = { NG: "QUALITY DOWNTIME", REPAIR: "M/C BREAK DOWN", BREAK: "PLAN DOWNTIME", CHANGEOVER: "SET UP" };
const TITLE: Record<Ask, string> = {
  NG: "UPDATE NG · เลือกสาเหตุงานเสีย",
  REPAIR: "แจ้งซ่อม · เลือกสาเหตุเครื่องเสีย",
  BREAK: "BREAK · สาเหตุที่หยุด (ไม่บังคับ)",
  CHANGEOVER: "เปลี่ยนรุ่น · สาเหตุ (ไม่บังคับ)",
};
const OK: Record<Ask, string> = { NG: "บันทึก NG +1", REPAIR: "แจ้งซ่อม", BREAK: "เริ่มพัก", CHANGEOVER: "เริ่มเปลี่ยนรุ่น" };
const css = (c: string) => ({ "--c": c }) as React.CSSProperties;

export function ReasonPicker({ open, ask, reasons, sub, color, busy, onDone, onClose }: {
  open: boolean;
  ask: Ask;
  reasons: Reason[] | null;
  sub: string;
  color: string;
  busy: boolean;
  onDone: (r: Reason | null) => void;
  onClose: () => void;
}) {
  const [groupPick, setGroup] = useState(START[ask]);
  const [pick, setPick] = useState<Reason | null>(null);
  const [q, setQ] = useState("");
  const optional = ask === "BREAK" || ask === "CHANGEOVER";

  const mine = useMemo(() => (reasons ?? []).filter((r) => fits(r, ask)), [reasons, ask]);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of mine) m.set(r.group, (m.get(r.group) ?? 0) + 1);
    return [...m];
  }, [mine]);
  // the start group may have no reason for this action -> first group that has one
  const group = groups.some(([g]) => g === groupPick) ? groupPick : (groups[0]?.[0] ?? groupPick);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = mine.filter((r) => (words.length ? words.every((w) => `${r.group} ${r.reason}`.toLowerCase().includes(w)) : r.group === group));

  return (
    <Modal
      open={open}
      wide
      title={TITLE[ask]}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ws-btn" style={css("var(--ink-soft)")} onClick={onClose}>ยกเลิก</button>
          {optional && <button type="button" className="ws-btn" style={css(color)} disabled={busy} onClick={() => onDone(null)}>ข้าม · ไม่ระบุสาเหตุ</button>}
          <button type="button" className="ws-btn is-solid" style={css(color)} disabled={busy || !pick} onClick={() => pick && onDone(pick)}>{OK[ask]}</button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-ink-soft">{sub}</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาสาเหตุ..." maxLength={60} aria-label="SEARCH" className="h-11 w-full rounded-xl border border-line px-3 text-sm sm:w-64" />
      </div>
      {!reasons ? (
        <p className="py-8 text-center text-sm text-ink-soft">กำลังโหลดรายการสาเหตุ...</p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="GROUP">
            {groups.map(([g, n]) => (
              <button key={g} type="button" role="tab" aria-selected={!words.length && g === group} className={`ws-btn flex flex-col items-start text-left ${!words.length && g === group ? "is-solid" : ""}`} style={css(color)}
                onClick={() => { setGroup(g); setQ(""); }}>
                <span className="text-[13px] leading-tight">{g} <span className="font-mono text-[11px] opacity-70">{n}</span></span>
                <span className="text-[11px] font-bold opacity-80">{GROUP_TH[g] ?? ""}</span>
              </button>
            ))}
          </div>
          <div className="grid max-h-[44dvh] grid-cols-1 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((r) => (
              <button key={r.id} type="button" aria-pressed={pick?.id === r.id} className={`ws-btn text-left ${pick?.id === r.id ? "is-solid" : ""}`} style={css(pick?.id === r.id ? color : "var(--ink)")}
                onClick={() => setPick(r)}>
                {words.length > 0 && <span className="block text-[10px] font-bold uppercase opacity-70">{r.group}</span>}
                {r.reason}
              </button>
            ))}
            {list.length === 0 && <p className="col-span-full py-6 text-center text-sm text-ink-soft">ไม่พบสาเหตุที่ค้นหา</p>}
          </div>
          {pick && <p className="mt-3 text-sm font-bold" style={{ color }}>เลือก: {pick.group} › {pick.reason}</p>}
        </>
      )}
    </Modal>
  );
}
