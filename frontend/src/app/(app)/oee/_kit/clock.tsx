"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hms } from "@/lib/oee";

// One shared 1 s ticker for every "since" timer on the page. Runs only while someone listens, and stops while the tab is hidden.
let nowMs = 0;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function start() {
  if (timer || !subs.size || document.hidden) return;
  nowMs = Date.now();
  timer = setInterval(() => {
    nowMs = Date.now();
    subs.forEach((f) => f());
  }, 1000);
}
function stop() {
  clearInterval(timer);
  timer = undefined;
}
if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return stop();
    start();
    subs.forEach((f) => f()); // catch up right away
  });
function subscribe(cb: () => void) {
  subs.add(cb);
  start();
  return () => {
    subs.delete(cb);
    if (!subs.size) stop();
  };
}
const snap = () => nowMs || (nowMs = Date.now());
const peek = () => nowMs || Date.now(); // for components that only read the last tick
export const useTick = () => useSyncExternalStore(subscribe, snap, () => 0);

/** server clock skew (server now - client now, ms) + freeze (stale = timers stop at the last sync) */
export const ClockCtx = createContext<{ skew: number; frozenAt: number | null }>({ skew: 0, frozenAt: null });

const Live = ({ since }: { since: number }) => {
  const { skew, frozenAt } = useContext(ClockCtx);
  const t = useTick();
  const now = frozenAt ?? t + skew;
  return <>{hms((now - since) / 1000)}</>;
};

/** h:mm:ss since an ISO time. Ticks only while on screen (IntersectionObserver); otherwise shows the value it had */
export function Since({ since, className = "" }: { since: string | null | undefined; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [vis, setVis] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const ms = since ? Date.parse(since) : NaN;
  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {Number.isNaN(ms) ? "-" : vis ? <Live since={ms} /> : <FrozenOff since={ms} />}
    </span>
  );
}
const FrozenOff = ({ since }: { since: number }) => {
  const { skew, frozenAt } = useContext(ClockCtx);
  return <>{hms(((frozenAt ?? peek() + skew) - since) / 1000)}</>;
};

/** seconds since the last fetch (for the "updated N s ago" badge), ticks once per second */
export function useAgo(lagSec: number | undefined, at: number) {
  const t = useTick();
  return Math.max(0, (lagSec ?? 0) + (at && t ? (t - at) / 1000 : 0));
}
