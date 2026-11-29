"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect, useState } from "react";
import { EASE } from "@/lib/motion";
import "./reveal.css";

// 🌊 House opening motion for every dashboard (same as CIMS › STOCK INTELLIGENCE):
//   <Reveal i={n}> = card rises in when it scrolls into view (stagger slot n); every .si-* mark inside glides to its value (reveal.css)
//   <CountUp value> = number runs from 0 (or the old value) once it is on screen
//   <InView> render-prop = tells a JS-driven chart (MonthChart, CustomerDonut...) when to start its intro
//   CSS / compositor only, nothing replays on live refresh, prefers-reduced-motion = instant.

const fmt = (v: number, d: number) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** runs fn once the opening splash (#chr-splash.cs-hold) has let go; returns a cancel */
function afterSplash(fn: () => void) {
  const sp = document.getElementById("chr-splash");
  if (!sp || !sp.classList.contains("cs-hold")) {
    fn();
    return () => {};
  }
  const mo = new MutationObserver(() => {
    if (sp.classList.contains("cs-hold")) return;
    mo.disconnect();
    fn();
  });
  mo.observe(sp, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

/** true once the element has been on screen (stays true) - waits for the opening splash like the rest of the page */
export function useSeen<T extends Element>(): [(el: T | null) => void, boolean] {
  const [el, setEl] = useState<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!el || seen) return;
    let raf = 0;
    let stop = () => {};
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        stop = afterSplash(() => (raf = requestAnimationFrame(() => setSeen(true)))); // next frame: the hidden state is painted first, so the transition always runs
      },
      { threshold: 0.01 } // any visible pixel (a negative margin left cards at the bottom of a short page hidden),
    );
    io.observe(el);
    return () => {
      io.disconnect();
      stop();
      cancelAnimationFrame(raf);
    };
  }, [el, seen]);
  return [setEl, seen];
}

/** card that rises in when it scrolls into view; i = stagger slot (70 ms each, max 280 ms) */
export function Reveal({ i = 0, className = "", style, children }: { i?: number; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const t = setTimeout(() => setDone(true), 2200);
    return () => clearTimeout(t);
  }, [seen]);
  return (
    <div ref={ref} className={`si-rise min-w-0 ${className}`} style={{ ...style, "--d": `${Math.min(i * 70, 280)}ms` } as React.CSSProperties} data-in={seen ? "" : undefined} data-done={done ? "" : undefined}>
      {children}
    </div>
  );
}

/** number that counts to its value once it is on screen (from the old value on refresh) */
export function CountUp({ value, d = 0, format }: { value: number; d?: number; format?: (v: number) => string }) {
  const reduce = useReducedMotion();
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => (format ? format(v) : fmt(v, d)));
  useEffect(() => {
    if (!seen) return;
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration: 1.2, ease: EASE });
    return () => c.stop();
  }, [value, reduce, mv, seen]);
  return <motion.span ref={ref} className="tabular-nums">{text}</motion.span>;
}

/** render-prop for JS-driven charts: children(seen) - start the chart intro only when seen is true */
export function InView({ className = "", children }: { className?: string; children: (seen: boolean) => React.ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    <div ref={ref} className={className}>
      {children(seen)}
    </div>
  );
}
