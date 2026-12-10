"use client";

import { useEffect, useState } from "react";
import { Loading } from "@/components/layout/Page";

// The API sends X-Frame-Options: DENY, so a PDF cannot be framed by URL; a blob: URL has no headers and can.
export function PdfFrame({ src, className = "h-[78vh]" }: { src: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let u: string | null = null, live = true;
    fetch(src, { credentials: "include" })
      .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
      .then((b) => { if (!live) return; u = URL.createObjectURL(b); setUrl(u); })
      .catch(() => live && setErr(true));
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [src]);
  if (err) return <p className="py-10 text-center text-sm text-muted">เปิดไฟล์ไม่ได้ ลองใหม่อีกครั้ง</p>;
  if (!url) return <Loading />;
  return <iframe title="PREVIEW" src={url} className={`w-full rounded-lg border border-line bg-white ${className}`} />;
}
