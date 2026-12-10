"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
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
      (list) => {
        const e = list[list.length - 1]; // a busy frame can batch several records: the newest wins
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

/** true while the element is on screen (80 px margin so cards are ready at the edge) - follows it both ways, waits for the splash */
export function useOnScreen<T extends Element>(): [(el: T | null) => void, boolean] {
  const [el, setEl] = useState<T | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!el) return;
    let raf = 0;
    let stop = () => {};
    const io = new IntersectionObserver(
      (list) => {
        const e = list[list.length - 1]; // a busy frame can batch several records: the newest wins
        cancelAnimationFrame(raf);
        stop();
        if (e.isIntersecting) stop = afterSplash(() => (raf = requestAnimationFrame(() => setOn(true))));
        else setOn(false);
      },
      { rootMargin: "80px 0px", threshold: 0 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      stop();
      cancelAnimationFrame(raf);
    };
  }, [el]);
  return [setEl, on];
}

/** card that rises in when it scrolls into view; i = stagger slot (70 ms each, max 280 ms)
 *  live = only while on screen: off screen the card fades back to blank and its content is unmounted (keeps its height, so the page never jumps);
 *  coming back mounts it again and replays the entrance. Lighter scrolling on long dashboards (STOCK INTELLIGENCE). */
/** wrap a page in <LiveReveal> to make every <Reveal> inside it live (STOCK INTELLIGENCE); other pages keep the once-only entrance */
const LiveCtx = createContext(false);
export function LiveReveal({ children }: { children: React.ReactNode }) {
  return <LiveCtx.Provider value>{children}</LiveCtx.Provider>;
}

export function Reveal({ i = 0, className = "", style, live: liveProp, children }: { i?: number; className?: string; style?: React.CSSProperties; live?: boolean; children: React.ReactNode }) {
  const live = useContext(LiveCtx) || liveProp === true;
  const [seenRef, seenOnce] = useSeen<HTMLDivElement>();
  const [liveRef, onScreen] = useOnScreen<HTMLDivElement>();
  const box = useRef<HTMLDivElement | null>(null);
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      box.current = el;
      (live ? liveRef : seenRef)(el);
    },
    [live, liveRef, seenRef],
  );
  const [mounted, setMounted] = useState(!live);
  const [shown, setShown] = useState(false);
  const [keepH, setKeepH] = useState<number | null>(null);
  useEffect(() => {
    if (!live) return;
    let r1 = 0;
    let r2 = 0;
    if (onScreen) {
      // mount first, paint the hidden state, then data-in -> the entrance always runs
      r1 = requestAnimationFrame(() => {
        setMounted(true);
        r2 = requestAnimationFrame(() => setShown(true));
      });
      return () => (cancelAnimationFrame(r1), cancelAnimationFrame(r2));
    }
    r1 = requestAnimationFrame(() => setShown(false));
    const t = setTimeout(() => {
      if (box.current) setKeepH(box.current.offsetHeight);
      setMounted(false);
    }, 700); // after the fade-out (0.65 s, no stagger delay on the way out)
    return () => (cancelAnimationFrame(r1), clearTimeout(t));
  }, [live, onScreen]);
  const seen = live ? shown : seenOnce;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const t = setTimeout(() => setDone(true), 2200);
    return () => (clearTimeout(t), setDone(false));
  }, [seen]);
  return (
    <div
      ref={setRef}
      className={`si-rise min-w-0 ${className}`}
      style={{ ...style, ...(live && !mounted ? { minHeight: keepH ?? 260 } : null), "--d": seen ? `${Math.min(i * 70, 280)}ms` : "0ms" } as React.CSSProperties}
      data-in={seen ? "" : undefined}
      data-done={done ? "" : undefined}
    >
      {mounted ? children : null}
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
