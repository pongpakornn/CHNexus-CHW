"use client";

import { useEffect, useState } from "react";

// image file as blob (the API sends X-Frame-Options DENY, so no direct <img src> to another origin; same-origin fetch is fine)
export function Thumb({ fileId, name }: { fileId: number; name: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let dead = false;
    fetch(`/api/npi/files/${fileId}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => { if (!dead) setSrc((url = URL.createObjectURL(b))); })
      .catch(() => {});
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [fileId]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={name} title={name} className="h-10 w-14 rounded-md border border-line/60 object-cover" /> : <span className="text-xs text-ink-soft">{name}</span>;
}
