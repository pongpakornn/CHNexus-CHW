"use client";

import { useState } from "react";
import "./bom.css";

// shared look of the BOM pages: DarkGray section head (like the table head) + product thumbnail

export function Panel({ title, actions, children, className = "" }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-2xl border border-line/60 bg-surface shadow-sm ${className}`}>
      <div className="bom-head flex min-h-[46px] flex-wrap items-center gap-2 px-4 py-2">
        <h3 className="text-xs font-extrabold uppercase tracking-[0.06em]">{title}</h3>
        {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** product picture; no picture / broken file = box icon */
export function Thumb({ src, size = 40 }: { src?: string | null; size?: number }) {
  const [bad, setBad] = useState<string | null>(null);
  const ok = !!src && bad !== src;
  return (
    <span className="bom-thumb grid shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-surface-2" style={{ width: size, height: size }}>
      {ok ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-contain" onError={() => setBad(src)} />
      ) : (
        <svg viewBox="0 0 24 24" className="text-ink-soft" style={{ width: size * 0.5, height: size * 0.5 }} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
          <path d="m3 8 9 5 9-5M12 13v8" />
        </svg>
      )}
    </span>
  );
}
