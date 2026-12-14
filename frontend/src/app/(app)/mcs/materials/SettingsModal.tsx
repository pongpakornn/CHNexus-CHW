"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { Empty, Loading } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import type { McsSettings } from "@/lib/mcs";

const FIELDS: [keyof McsSettings, string][] = [
  ["stockDays", "STOCK DAYS"],
  ["workDays", "WORK DAYS"],
  ["bufferDays", "BUFFER DAYS"],
  ["susRound", "SUS ROUND"],
  ["importVat", "IMPORT VAT"],
  ["importFee", "IMPORT FEE"],
  ["usdRate", "USD RATE"],
];

// ⚙ MCS SETTINGS (admin): GET / PUT api/mcs/settings
export function SettingsModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<Record<string, string> | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    api<McsSettings>("/mcs/settings")
      .then((r) => alive && setV(Object.fromEntries(FIELDS.map(([k]) => [k, r[k] == null ? "" : String(r[k])]))))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, []);
  async function save() {
    if (!v) return;
    const body = Object.fromEntries(FIELDS.map(([k]) => [k, Number(v[k])]));
    if (Object.values(body).some((n) => !Number.isFinite(n))) return toast.show("MCS", "กรุณากรอกตัวเลขให้ครบทุกช่อง", "warn");
    setBusy(true);
    try {
      await api("/mcs/settings", { method: "PUT", body });
      toast.show("MCS", "บันทึกตั้งค่าแล้ว", "ok");
      onClose();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="MCS • SETTINGS" onClose={onClose}>
      {err ? (
        <Empty>โหลดข้อมูลไม่สำเร็จ: {err}</Empty>
      ) : !v ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FIELDS.map(([k, l]) => (
              <label key={k} className="flex flex-col gap-1 text-xs font-bold text-ink-soft">
                {l}
                <input className="field font-mono" inputMode="decimal" value={v[k]} onChange={(e) => setV((x) => ({ ...x!, [k]: e.target.value.replace(/[^\d.]/g, "").replace(/^([^.]*\.)(.*)$/, (_, a: string, b: string) => a + b.replace(/\./g, "")) }))} />
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button type="button" className="btn bg-success min-w-[160px]" disabled={busy} onClick={save}>
              {busy ? "…" : "💾 SAVE"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
