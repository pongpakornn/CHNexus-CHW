"use client";

import { useEffect, useId, useRef, useState } from "react";
import { SlidingTabs, type SlidingTabItem } from "@/components/tabs/SlidingTabs";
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

/** segmented control with the sliding glider of the Capacity Dashboard department tabs (.md-seg, globals.css) */
export function GlideSeg<T extends string>({ label, value, opts, ro, onPick }: { label: string; value: string; opts: readonly { v: T; l: string }[]; ro: boolean; onPick: (v: T) => void }) {
  const n = opts.length;
  const at = opts.findIndex((o) => o.v === value);
  return (
    <div className="md-seg" role="group" aria-label={label} style={{ "--n": Math.max(at, 0), gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, minWidth: `min(${n * 96}px, 100%)`, width: "fit-content", maxWidth: "100%" } as React.CSSProperties}>
      <span className="md-seg-glider" aria-hidden style={{ width: `calc((100% - 8px) / ${n})`, opacity: at < 0 ? 0 : 1 }} />
      {opts.map((o) => (
        <button key={o.v} type="button" disabled={ro} aria-pressed={value === o.v} className={value === o.v ? "is-on" : ""} onClick={() => value !== o.v && onPick(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

/** STEP TYPE tab bar = the NPI SPTT stage tabs (SlidingTabs); `off` tabs are greyed and cannot be clicked (SlidingTabs has no disabled prop, so the buttons are flagged here) */
export function KindTabs({ items, value, off, ro, onPick }: { items: SlidingTabItem[]; value: string; off: ReadonlySet<string>; ro: boolean; onPick: (v: string) => void }) {
  const pre = useId();
  const box = useRef<HTMLDivElement>(null);
  const key = items.map((i) => i.value + (off.has(i.value) ? "0" : "1")).join();
  useEffect(() => {
    box.current?.querySelectorAll<HTMLButtonElement>(".st-item").forEach((b) => {
      const v = items.find((i) => b.id === `${pre}-${i.value}`)?.value ?? "";
      b.disabled = ro || off.has(v);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ro, pre]);
  return (
    <div ref={box} className="bom-kt">
      <SlidingTabs variant="folder-sm" mode="filter" ariaLabel="STEP TYPE" idPrefix={pre} items={items} value={value} onChange={(v) => !ro && !off.has(v) && onPick(v)} />
    </div>
  );
}
