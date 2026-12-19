"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export type SlidingTabItem = { value: string; label: string; badge?: string | number; title?: string };
type Props = { items: SlidingTabItem[]; value: string; onChange: (v: string) => void; variant?: "folder" | "folder-sm"; ariaLabel: string; idPrefix?: string; controls?: string; className?: string; mode?: "tabs" | "filter" }; // filter = plain toggle buttons (no tabpanel): role=group + aria-pressed

// One white indicator (with curved wings) glides to the active tab: translateX + width only. Styles: globals.css `.st`.
export const SlidingTabs = memo(function SlidingTabs({ items, value, onChange, variant = "folder", ariaLabel, idPrefix, controls, className = "", mode = "tabs" }: Props) {
  const isTab = mode === "tabs";
  const has = items.some(t => t.value === value);
  const bar = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);

  const sync = useCallback(() => {
    const b = bar.current?.querySelector<HTMLElement>('[data-on="true"]');
    if (!ind.current) return;
    ind.current.style.opacity = b ? "" : "0"; // value not in items: no indicator
    if (b) { ind.current.style.setProperty("--x", `${b.offsetLeft}px`); ind.current.style.setProperty("--w", `${b.offsetWidth}px`); }
  }, []);

  useLayoutEffect(sync, [sync, value, items]);
  useEffect(() => {
    const f = requestAnimationFrame(() => setReady(true)); // no glide on first paint
    const ro = new ResizeObserver(sync);
    if (bar.current) { ro.observe(bar.current); [...bar.current.children].forEach(c => ro.observe(c)); }
    void document.fonts?.ready.then(sync);
    return () => { cancelAnimationFrame(f); ro.disconnect(); };
  }, [sync, items]);
  useEffect(() => { // keep the chosen tab visible inside the scrolling bar (horizontal only, page never moves)
    const el = bar.current, b = el?.querySelector<HTMLElement>('[data-on="true"]');
    if (el && b) el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: ready ? "smooth" : "auto" });
  }, [value, ready]);

  const onKey = (e: KeyboardEvent) => {
    const i = items.findIndex(t => t.value === value);
    const n = e.key === "ArrowRight" ? (i + 1) % items.length : e.key === "ArrowLeft" ? (i - 1 + items.length) % items.length : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    onChange(items[n].value);
    (bar.current?.querySelectorAll<HTMLElement>(".st-item")[n])?.focus();
  };

  return (
    <div ref={bar} role={isTab ? "tablist" : "group"} aria-label={ariaLabel} onKeyDown={onKey} className={`st ${variant === "folder-sm" ? "st--sm" : ""} ${ready ? "is-ready" : ""} ${className}`}>
      <span ref={ind} className="st-ind" aria-hidden />
      {items.map((t, i) => (
        <button key={t.value} type="button" data-on={t.value === value} {...(isTab ? { role: "tab", "aria-controls": controls, "aria-selected": t.value === value } : { "aria-pressed": t.value === value })} id={idPrefix ? `${idPrefix}-${t.value}` : undefined} tabIndex={t.value === value || (!has && i === 0) ? 0 : -1} title={t.title} onClick={() => onChange(t.value)} className="st-item">
          {t.label}
          {t.badge !== undefined && <span className="st-badge">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
});
