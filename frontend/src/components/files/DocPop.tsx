"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { isTopOverlay, pushOverlay } from "@/lib/overlayStack";
import { PdfPages } from "./PdfPages";

// 🔍 PREVIEW of documents: only the white sheet in the middle of the screen (no window frame), dark blurred backdrop.
//    Portal to <body>: a parent with transform / filter (cards, page motion) would otherwise trap position:fixed inside it.
//    Several files = ‹ › buttons, ← → keys and "1 / 3" dots · click outside / Esc / × closes.
export type PopFile = { key: string | number; src: string; isPdf: boolean; name: string };

export function DocPop({ files, start = 0, title, onClose }: { files: PopFile[] | null; start?: number; title: string; onClose: () => void }) {
  const open = !!files && files.length > 0;
  const [i, setI] = useState(start);
  const [seen, setSeen] = useState<PopFile[] | null>(null);
  if (files !== seen) { setSeen(files); setI(start); }   // new open -> start at the chosen file
  const n = files?.length ?? 0;
  const go = (d: number) => setI((x) => (x + d + n) % n);

  useEffect(() => {
    if (!open) return;
    const o = pushOverlay();
    const k = (e: KeyboardEvent) => {
      if (!isTopOverlay(o.id)) return;
      if (e.key === "Escape") onClose();
      else if (n > 1 && e.key === "ArrowRight") setI((x) => (x + 1) % n);
      else if (n > 1 && e.key === "ArrowLeft") setI((x) => (x - 1 + n) % n);
    };
    window.addEventListener("keydown", k);
    return () => { o.pop(); window.removeEventListener("keydown", k); };
  }, [open, n, onClose]);

  if (typeof document === "undefined") return null;
  const f = open ? files[Math.min(i, n - 1)] : null;
  return createPortal(
    <AnimatePresence>
      {f && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            className="relative rounded-xl bg-white p-2 shadow-2xl sm:p-4"
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            {f.isPdf ? (
              <PdfPages key={f.key} src={f.src} fit="page" className="h-[84dvh] w-[92vw] max-w-[1500px]" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={f.key} src={f.src} alt={f.name} className="block max-h-[84dvh] max-w-[92vw] object-contain" />
            )}
            <button
              type="button"
              aria-label="ปิด"
              title="ปิด (Esc)"
              onClick={onClose}
              className="absolute -right-3 -top-3 grid size-10 place-items-center rounded-full bg-white text-xl font-bold text-ink shadow-lg ring-1 ring-black/10 transition hover:scale-110 active:scale-95"
            >
              ×
            </button>
            {n > 1 && (
              <>
                {([[-1, "‹", "left-1 sm:-left-5", "ก่อนหน้า (←)"], [1, "›", "right-1 sm:-right-5", "ถัดไป (→)"]] as const).map(([d, t, pos, tip]) => (
                  <button key={d} type="button" aria-label={tip} title={tip} onClick={() => go(d)}
                    className={`absolute top-1/2 ${pos} grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white text-3xl font-bold leading-none text-ink shadow-lg ring-1 ring-black/10 transition hover:scale-110 active:scale-95`}>
                    {t}
                  </button>
                ))}
                <div className="absolute -bottom-11 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-extrabold text-ink shadow-lg">
                  {files?.map((x, k) => (
                    <button key={x.key} type="button" aria-label={`ไฟล์ที่ ${k + 1}`} title={x.name} onClick={() => setI(k)}
                      className={`h-2 rounded-full transition-all ${k === i ? "w-5 bg-[#2563eb]" : "w-2 bg-gray-300 hover:bg-gray-400"}`} />
                  ))}
                  <span className="ml-1">{i + 1} / {n}</span>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
