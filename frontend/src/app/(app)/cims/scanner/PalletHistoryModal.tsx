"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DateRange } from "@/components/forms/DateRange";
import { Select } from "@/components/dropdowns/Select";
import { Loading } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api, download } from "@/lib/api";
import { today } from "@/lib/format";
import { useLive } from "@/lib/live";
import { mergeByKey } from "@/lib/liveRows";
import { useDebounced } from "@/lib/useDebounced";
import { type Move, MoveTable } from "./PalletMoves";

// CHECK PALLET › HISTORY: date range + pallet code (+ action) filter; refreshes by itself while open (merge by moveId, no scroll jump)
export function PalletHistoryModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [code, setCode] = useState("");
  const [action, setAction] = useState("");
  const [res, setRes] = useState<{ qk: string; rows: Move[]; cut: boolean } | null>(null);
  const failRef = useRef(false);
  const c = useDebounced(code, 300);
  const qk = `${from}|${to}|${c}|${action}`;
  const q = useRef({ from, to, c, action, qk });
  useEffect(() => {
    q.current = { from, to, c, action, qk };
  }, [from, to, c, action, qk]);

  const load = useCallback(async () => {
    const { from: f, to: t, c: cc, action: a, qk: k } = q.current;
    try {
      const r = await api<{ rows: Move[]; truncated?: boolean }>("/pallets/moves/history", { query: { from: f, to: t, code: cc.trim(), action: a } });
      setRes((prev) => ({ qk: k, rows: prev && prev.qk === k ? mergeByKey(prev.rows, r.rows, (x) => String(x.moveId)) : r.rows, cut: !!r.truncated }));
      failRef.current = false;
    } catch (e) {
      setRes((p) => p ?? { qk: k, rows: [], cut: false });
      if (!failRef.current) toast.show("ERROR", "โหลดประวัติพาเลทไม่สำเร็จ\n" + (e as Error).message, "error");
      failRef.current = true;
    }
  }, [toast]);
  // a changed filter = a new list (shown as loading until it arrives), same filter = merge
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [from, to, c, action, load]);
  useLive(["pallets"], load);
  const rows = res?.qk === qk ? res.rows : null;
  const cut = res?.qk === qk && res.cut;

  async function exportExcel() {
    try {
      const name = await download("/pallets/moves/history/export", { from, to, code: code.trim(), action });
      toast.show("Export complete", `Export ประวัติพาเลท\n${name}`, "ok");
    } catch (e) {
      toast.show("ERROR", "Export ไม่สำเร็จ\n" + (e as Error).message, "error");
    }
  }

  return (
    <Modal open size="xl" title="🕘 PALLET HISTORY" onClose={onClose} footer={<><button className="btn bg-success" onClick={exportExcel}>📤 EXPORT EXCEL</button><button className="fill-btn ml-auto" onClick={onClose}>CLOSE</button></>}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} />
          <label className="grid gap-1">
            <span className="sc-label">PALLET CODE</span>
            <input className="field" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ค้นหารหัสพาเลท" autoComplete="off" />
          </label>
          <div className="grid w-44 gap-1">
            <span className="sc-label">ACTION</span>
            <Select ariaLabel="ACTION" value={action} onChange={setAction} options={[{ value: "", label: "ALL" }, { value: "IN", label: "IN" }, { value: "OUT", label: "OUT" }, { value: "REPAIR", label: "REPAIR" }]} />
          </div>
          <span className="sc-count ml-auto">{(rows?.length ?? 0).toLocaleString()} รายการ</span>
        </div>
        {cut && <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">แสดงเฉพาะรายการล่าสุดบางส่วน กรุณาแคบช่วงวันที่หรือระบุรหัสพาเลท</div>}
        <div className="max-h-[60dvh] overflow-auto rounded-2xl border border-line/60">
          {rows ? <MoveTable rows={rows} full empty={<div className="py-10 text-center text-sm font-bold text-ink-soft">ไม่พบรายการในช่วงที่เลือก</div>} /> : <Loading />}
        </div>
      </div>
    </Modal>
  );
}
