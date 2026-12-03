"use client";

import { memo, useEffect, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { PdfFrame } from "@/components/files/PdfFrame";
import { api } from "@/lib/api";

type Doc = { docId: number; contentType: string; fileName: string; version: number };
type Slot = { docType: string; current: Doc | null };

const DOCS = [
  { value: "QPOINT", label: "Q-POINT" },
  { value: "WI_OP", label: "WI - การปฏิบัติงาน" },
  { value: "WI_ABN", label: "WI - สิ่งผิดปกติ" },
  { value: "SKILL", label: "OPERATOR SKILL" },
  { value: "PACKING", label: "PACKING STANDARD" },
];

/** KANBAN form: the chosen part's 5 Document Control files, loaded by itself · click = PREVIEW (read-only) */
export const PartDocs = memo(function PartDocs({ partId, partLabel }: { partId: number | null; partLabel: string }) {
  const [slots, setSlots] = useState<{ partId: number; rows: Slot[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<{ label: string; doc: Doc } | null>(null);
  useEffect(() => {
    if (!partId) return;
    let live = true;
    api<Slot[]>(`/mfg/workstation/docs/${partId}`)
      .then((rows) => live && (setSlots({ partId, rows }), setErr(null)))
      .catch((e) => live && setErr((e as Error).message));
    return () => { live = false; };
  }, [partId]);
  const rows = slots?.partId === partId ? slots.rows : null;
  const src = open ? `/api/mfg/workstation/docs/file/${open.doc.docId}` : "";

  return (
    <div className="grid gap-2 sm:col-span-2">
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">
        DOCUMENTS {partId ? `· ${partLabel}` : ""}
      </p>
      {!partId ? (
        <p className="text-xs font-bold text-ink-soft">เลือก PART แล้วแสดงเอกสารจาก Document Control ให้เอง</p>
      ) : err ? (
        <p className="text-xs font-bold text-danger">{err}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {DOCS.map((d) => {
            const doc = rows?.find((s) => s.docType === d.value)?.current ?? null;
            return (
              <li key={d.value}>
                <button
                  type="button"
                  disabled={!doc}
                  onClick={() => doc && setOpen({ label: d.label, doc })}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2 text-left transition-[transform,box-shadow,border-color] duration-200 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] enabled:hover:-translate-y-0.5 enabled:hover:border-info enabled:hover:shadow-md focus-visible:outline-2 focus-visible:outline-info disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none"
                  title={doc ? `PREVIEW ${d.label}` : "ยังไม่มีเอกสาร · เพิ่มได้ที่ Master Data › Document Control"}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-extrabold">{d.label}</span>
                    <span className="block truncate text-[11px] text-ink-soft">{!rows ? "กำลังโหลด…" : doc ? doc.fileName : "ยังไม่มีเอกสาร"}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${doc ? "bg-info/10 text-info" : "bg-line/60 text-ink-soft"}`}>
                    {doc ? `v${doc.version}` : "—"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!open} size="xl" title={open ? `${open.label} · ${partLabel} · v${open.doc.version}` : ""} onClose={() => setOpen(null)}>
        {open &&
          (open.doc.contentType === "application/pdf" ? (
            <PdfFrame key={open.doc.docId} src={src} className="h-[80vh]" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={open.doc.fileName} className="mx-auto h-[80vh] w-full object-contain" />
          ))}
      </Modal>
    </div>
  );
});
