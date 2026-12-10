"use client";

import { useEffect, useRef, useState } from "react";
import { Loading } from "@/components/layout/Page";

// Clean PDF view (no browser viewer toolbar / gray background): every page drawn as a white sheet that fits the box.
//   fit="width" = pages fill the width, scroll down for more · fit="page" = each page fits inside the box (whole sheet visible)
type Pdf = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => void };
type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void>; cancel: () => void };
};

export function PdfPages({ src, className = "", fit = "width" }: { src: string; className?: string; fit?: "width" | "page" }) {
  const box = useRef<HTMLDivElement>(null);
  // the loaded doc is tied to its src: a new src never draws with the old (already destroyed) doc
  //   (bug 22: "Cannot read properties of null (reading 'sendWithPromise')" = getPage on a destroyed doc)
  const [loaded, setLoaded] = useState<{ src: string; doc: Pdf } | null>(null);
  const pdf = loaded?.src === src ? loaded.doc : null;
  const [err, setErr] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // load (the API sends X-Frame-Options: DENY -> fetch with the session cookie, parse in a worker)
  useEffect(() => {
    let live = true, doc: Pdf | null = null;
    (async () => {
      const r = await fetch(src, { credentials: "include" });
      if (!r.ok) throw new Error(String(r.status));
      const data = new Uint8Array(await r.arrayBuffer());
      const lib = await import("pdfjs-dist");
      lib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      doc = (await lib.getDocument({ data }).promise) as unknown as Pdf;
      if (live) setLoaded({ src, doc }); else doc.destroy();
    })().catch(() => live && setErr(true));
    return () => { live = false; doc?.destroy(); };
  }, [src]);

  // box size (coalesced: re-draw only after the size settles)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let t = 0;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = window.setTimeout(() => setSize({ w: el.clientWidth, h: el.clientHeight }), 120);
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [pdf]);

  if (err) return <p className="py-10 text-center text-sm text-muted">เปิดไฟล์ไม่ได้ ลองใหม่อีกครั้ง</p>;
  return (
    <div ref={box} className={`overflow-auto ${className}`}>
      {!pdf ? <Loading /> : (
        <div className={`flex flex-col items-center gap-3 ${fit === "page" ? "min-h-full justify-center" : ""}`}>
          {Array.from({ length: pdf.numPages }, (_, i) => <Sheet key={i} pdf={pdf} n={i + 1} w={size.w} h={fit === "page" ? size.h : 0} />)}
        </div>
      )}
    </div>
  );
}

function Sheet({ pdf, n, w, h }: { pdf: Pdf; n: number; w: number; h: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (w <= 0) return;
    let task: { cancel: () => void } | null = null, live = true;
    // getPage throws synchronously once the doc is destroyed -> run it inside the promise chain and swallow (never crash the page)
    Promise.resolve().then(() => pdf.getPage(n)).then((p) => {
      if (!live || !cv.current) return;
      const base = p.getViewport({ scale: 1 });
      const css = h > 0 ? Math.min(w / base.width, h / base.height) : w / base.width;   // CSS px per PDF point
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const vp = p.getViewport({ scale: css * dpr });                                        // sharp on HiDPI / when zoomed
      const c = cv.current;
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.style.width = `${Math.floor(base.width * css)}px`; c.style.height = `${Math.floor(base.height * css)}px`;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const t = p.render({ canvasContext: ctx, viewport: vp });
      task = t;
      t.promise.catch(() => {});   // cancelled by a newer size
    }).catch(() => {});
    return () => { live = false; task?.cancel(); };
  }, [pdf, n, w, h]);
  return <canvas ref={cv} className="block max-w-full bg-white shadow-[0_2px_14px_rgba(0,0,0,.18)]" />;
}
