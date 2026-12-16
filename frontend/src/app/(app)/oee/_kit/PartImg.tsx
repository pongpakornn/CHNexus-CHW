"use client";

import { memo, useState } from "react";

/**
 * Product picture of the job being made (same-origin url from the API, may be null or 404).
 * Fixed square box (no layout shift); white, object-contain, lazy. No url / load error -> the place's own picture
 * (fallback="press") or a neutral "ไม่มีรูปสินค้า" placeholder. The error is remembered per url, so a new job retries.
 * A new url fades in (nx-fade: opacity only).
 */
export const PartImg = memo(function PartImg({ url, name, size, fallback = "none", grey, className = "" }: { url?: string | null; name?: string | null; size: number; fallback?: "press" | "none"; grey?: boolean; className?: string }) {
  const [bad, setBad] = useState<string | null>(null);
  const box = { width: size, height: size };
  if (url && bad !== url)
    return (
      <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line/60 bg-white ${grey ? "grayscale-[60%]" : ""} ${className}`} style={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={url} src={url} alt={name || "สินค้า"} loading="lazy" decoding="async" onError={() => setBad(url)} className="nx-fade size-full object-contain p-0.5" />
      </span>
    );
  if (fallback === "press")
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/images/oee/press.webp" alt="" width={200} height={205} loading="lazy" style={box} className={`shrink-0 object-contain drop-shadow-md ${grey ? "grayscale-[60%]" : ""} ${className}`} />;
  return (
    <span role="img" aria-label="ไม่มีรูปสินค้า" title="ไม่มีรูปสินค้า" className={`inline-grid shrink-0 place-items-center gap-0.5 overflow-hidden rounded-xl border border-dashed border-line bg-surface-2 text-ink-soft ${className}`} style={box}>
      <span className="grid place-items-center">
        <svg viewBox="0 0 24 24" className={size >= 80 ? "size-8" : "size-4"} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x={3} y={4} width={18} height={16} rx={2} /><circle cx={9} cy={10} r={1.6} /><path d="m21 16-5-5-8 9" /></svg>
        {size >= 100 && <span className="mt-1 text-[11px] font-extrabold">ไม่มีรูปสินค้า</span>}
      </span>
    </span>
  );
});
