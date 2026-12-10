"use client";

import { useState } from "react";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { PSync } from "./types";

// SYNC = refresh from the old CheckPallet DB (edit right only; the API enforces it too)
export function SyncButton({ onDone, canSync }: { onDone: () => void; canSync: boolean }) {
  const toast = useToast();
  const { me } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!canSync || !me?.can.palletControlEdit) return null;
  async function sync() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api<PSync>("/pallets/sync", { method: "POST", body: {} });
      toast.show("PALLET SYNC", `ซิงค์เสร็จ: เพิ่ม ${r.added} · อัพเดท ${r.updated} · เหมือนเดิม ${r.unchanged} (รวม ${r.total} พาเลท)`, "ok");
      onDone();
    } catch (e) {
      toast.show("ERROR", "ซิงค์พาเลทไม่สำเร็จ\n" + (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="pill-btn" disabled={busy} onClick={sync} title="ดึงข้อมูลล่าสุดจากฐานข้อมูล CheckPallet เดิม">
      {busy ? "SYNCING..." : "⟳ SYNC"}
    </button>
  );
}
