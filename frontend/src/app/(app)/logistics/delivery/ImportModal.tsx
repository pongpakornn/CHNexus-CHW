"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { ImportReview } from "@/components/import/ImportReview";
import type { ImportPreview } from "@/components/import/types";
import { useToast } from "@/components/notifications/Toasts";
import { upload } from "@/lib/api";

// 📂 IMPORT DELIVERY SCHEDULE: pick the file -> ImportReview (NEW / CHANGED / SAME, new parts noted) -> IMPORT (month cells of each listed part are replaced)
//   the parent re-mounts this (key) on every click, so choosing a file again always works
export function ImportModal({ month, onClose, onDone }: { month: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pv, setPv] = useState<ImportPreview | null>(null);
  const [reading, setReading] = useState(false);

  useEffect(() => fileRef.current?.click(), []);

  async function read(f: File) {
    if (!/\.xlsx?m?$/i.test(f.name)) return toast.show("WARNING", "รองรับเฉพาะไฟล์ Excel (.xlsx)", "warn");
    setReading(true);
    try {
      setPv(await upload<ImportPreview>(`/logistics/delivery/preview?month=${month}`, f));
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setReading(false);
    }
  }

  return (
    <>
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
      {reading && (
        <Modal open title="📂 IMPORT DELIVERY SCHEDULE" onClose={onClose}>
          <div className="grid gap-2" aria-busy>
            <small>กำลังอ่านไฟล์…</small>
            <div className="nx-skel h-40 rounded-xl" />
          </div>
        </Modal>
      )}
      {pv && <ImportReview preview={pv} applyUrl="/logistics/delivery/import/apply" onClose={onClose} onDone={onDone} />}
    </>
  );
}
