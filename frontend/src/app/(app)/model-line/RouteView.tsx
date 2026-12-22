"use client";

import { useEffect, useRef, useState } from "react";
import type { Machine } from "./catalog";
import { createEngine, type Engine, type Part } from "./engine";
import { I_RESET, Icon, PARTS } from "./hud";
import type { RouteMiss, RouteStop } from "./routeStops";
import type { EngineZone } from "./zoneModel";
import "./ModelLine.module.css"; // mln-* (chips), global names
import "./route-view.css";

// 🧭 ROUTE VIEW: a flow (Kanban / BOM) on the master Model Line · only the flow's zones framed (D1), line + arrows, round markers 1..N,
//   the status runs 1 -> 2 -> ... and loops: the marker pops, a dot travels to the next one · runs only while on screen and the tab is visible
//   stops / frame / machines come from the caller (routeStops + routeFrame + layoutMachines of useZoneModel): memoize them, a new array restarts the loop
export type RouteViewProps = {
  stops: RouteStop[];
  frame: EngineZone[]; // routeFrame(stops, zones)
  machines: Machine[] | null; // layoutMachines(layout.items) · null = the plant as built
  missing?: RouteMiss[]; // steps without a place: listed "ไม่มีตำแหน่งบนผัง"
  empty?: string; // message when nothing is placed (caller says why: no steps / no machine picked)
  title?: string;
  color?: string;
};

const PARTS_KEY = "chr-route-view-parts";
const HOLD = 1100; // ms a marker stays popped
const TRAVEL = 1300; // ms from one marker to the next
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const chip = "mln-chip shrink-0 h-8 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";

export default function RouteView({ stops, frame, machines, missing = [], title = "MODEL LINE", color = "#2563eb", empty = "ยังไม่มีจุดใน FLOW ที่อยู่บนผัง" }: RouteViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<HTMLSpanElement>(null);
  const engRef = useRef<Engine | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [active, setActive] = useState(0);
  // walls / columns / buildings / cranes / canopy can be hidden like on MODEL LINE (นนท์ 2026-12-21: BOM + Kanban preview)
  // remembered on this browser (นนท์ 2026-12-21) · the preview opens on a click only, so no server HTML to mismatch
  const [parts, setParts] = useState<Record<Part, boolean>>(() => {
    const all = { walls: true, columns: true, buildings: true, cranes: true, canopy: true };
    try {
      const saved = JSON.parse(window.localStorage.getItem(PARTS_KEY) ?? "{}") as Partial<Record<Part, unknown>>;
      for (const { part } of PARTS) if (typeof saved[part] === "boolean") all[part] = saved[part];
    } catch {} // broken / blocked storage = everything shown
    return all;
  });

  useEffect(() => {
    const eng = canvasRef.current && createEngine(canvasRef.current);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) eng.setPlaying(true, []); // always at work: the preview shows production running (นนท์ 2026-12-21)
    const off = eng.on("zone", (id, sub) => eng.focusBay(sub ?? id, false)); // a label flies there, the rest of the plant stays
    return () => {
      off();
      eng.dispose();
      engRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (machines) engRef.current?.setMachines(machines); // before the zones: they frame their machines
  }, [machines]);
  useEffect(() => engRef.current?.setZones(frame.length ? frame : null), [frame]);
  useEffect(() => {
    for (const p of PARTS) engRef.current?.setShow(p.part, parts[p.part]);
    try {
      window.localStorage.setItem(PARTS_KEY, JSON.stringify(parts));
    } catch {}
  }, [parts]);

  // line + arrows, pins (same order as rendered), camera on the whole route
  useEffect(() => {
    const eng = engRef.current;
    const host = hostRef.current;
    if (!eng || !host) return;
    eng.setFlows(stops.length > 1 ? [{ points: stops.map(({ x, z }) => ({ x, z })), style: "SOLID", color }] : []);
    const els = host.querySelectorAll<HTMLElement>(".rv-pin");
    eng.setPins(host, stops.map((s, i) => ({ x: s.x, y: 0, z: s.z, el: els[i], pill: els[i].querySelector<HTMLElement>(".rv-pill")! })));
    if (stops.length === 1) eng.focusSpot(stops[0].x, stops[0].z);
    else if (stops.length) {
      const xs = stops.map((s) => s.x);
      const zs = stops.map((s) => s.z);
      eng.focusBox({ x0: Math.min(...xs) - 8, x1: Math.max(...xs) + 8, z0: Math.min(...zs) - 8, z1: Math.max(...zs) + 8 });
    }
  }, [stops, color]);

  // status loop · pop = data-on (CSS scale + glow), runner = transform only · reduced motion: stop 1 stays lit, nothing moves
  useEffect(() => {
    const host = hostRef.current;
    const run = runRef.current;
    const wrap = wrapRef.current;
    const n = stops.length;
    if (!host || !run || !wrap || !n) return;
    const pins = () => host.querySelectorAll<HTMLElement>(".rv-pin");
    const light = (k: number) => pins().forEach((el, j) => el.toggleAttribute("data-on", j === k));
    let i = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let raf = 0;
    if (n < 2 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      light(0);
      timer = setTimeout(() => setActive(0), 0);
      return () => clearTimeout(timer);
    }
    let seen = false;
    let alive = false;
    const pop = (k: number) => {
      i = k;
      light(k);
      setActive(k);
      run.style.opacity = "0";
      timer = setTimeout(() => (k === n - 1 ? pop(0) : travel(k, k + 1)), k === n - 1 ? HOLD * 1.6 : HOLD);
    };
    const travel = (a: number, b: number) => {
      light(-1); // a settles back while the dot leaves it
      const t0 = performance.now();
      const step = (now: number) => {
        const f = Math.min(1, (now - t0) / TRAVEL);
        const e = ease(f);
        const all = pins();
        const h = host.getBoundingClientRect();
        const pa = all[a]?.getBoundingClientRect();
        const pb = all[b]?.getBoundingClientRect();
        const on = !!pa && !!pb && all[a].style.visibility === "visible" && all[b].style.visibility === "visible";
        if (on) run.style.transform = `translate3d(${pa.left - h.left + (pb.left - pa.left) * e}px,${pa.top - h.top + (pb.top - pa.top) * e}px,0)`;
        run.style.opacity = on ? "1" : "0";
        if (f < 1) raf = requestAnimationFrame(step);
        else pop(b);
      };
      raf = requestAnimationFrame(step);
    };
    const sync = () => {
      const on = seen && !document.hidden;
      if (on === alive) return;
      alive = on;
      if (on) return pop(i);
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      run.style.opacity = "0";
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      sync();
    });
    io.observe(wrap);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [stops]);

  const now = active < stops.length ? active : 0;
  return (
    <div className="relative flex h-full flex-col" style={{ "--c": color } as React.CSSProperties}>
      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden bg-[#e9ecf1]">
        <canvas ref={canvasRef} tabIndex={0} role="application" aria-label="แผนผังโรงงาน 3 มิติ ลากเพื่อหมุน ล้อเมาส์เพื่อซูม" className="absolute inset-0 block h-full w-full touch-none outline-none" />
        {noGl && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-bold">เบราว์เซอร์หรือการ์ดจอนี้แสดงผล 3D ไม่ได้ ลองเปิดด้วย Chrome / Edge รุ่นล่าสุด</p>}
        <div ref={hostRef} className="rv-layer" aria-hidden>
          {stops.map((s, i) => (
            <div key={`${s.n}`} className="rv-pin">
              <div className="rv-drop" style={{ "--i": i } as React.CSSProperties}>
                <div className="rv-bub">
                  <span className="rv-pill">
                    <span className="rv-num">{s.n}</span>
                    <span className="rv-tx">
                      <b>{s.label}</b>
                      {s.sub && <span>{s.sub}</span>}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          ))}
          <span ref={runRef} className="rv-runner" />
        </div>
        <div className="absolute inset-x-3 top-3 z-10 flex items-center gap-1.5">
          <button type="button" aria-label="RESET VIEW" title="กลับมุมมองเริ่มต้น" onClick={() => engRef.current?.resetView()} className={`${chip} border-line bg-white/[0.92]`}>
            <Icon d={I_RESET} />
          </button>
          {PARTS.map(({ part, th, d }) => (
            <button key={part} type="button" aria-pressed={parts[part]} aria-label={part.toUpperCase()} title={`${part.toUpperCase()} · ${parts[part] ? "ซ่อน" : "แสดง"}${th}`} onClick={() => setParts((p) => ({ ...p, [part]: !p[part] }))} className={`${chip} border-line bg-white/[0.92] px-2 ${parts[part] ? "text-accent" : "text-ink-soft opacity-70"}`}>
              <Icon d={d} />
            </button>
          ))}
          {/* not `chip`: its shrink-0 would push the title out on a phone next to the 6 buttons */}
          <span className="mln-chip inline-flex h-8 min-w-0 items-center rounded-full border border-line bg-white/[0.92] px-3 text-[12px] font-extrabold uppercase tracking-wide text-ink">
            <span className="truncate">{title}</span>
          </span>
        </div>
        {!stops.length && !noGl && (
          <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-white/[0.9] px-3 py-1.5 text-xs font-bold text-ink-soft" role="status">
            {empty}
          </p>
        )}
      </div>
      {(stops.length > 0 || missing.length > 0) && (
      <aside className="rv-legend max-h-[30dvh] min-w-0 shrink-0 space-y-3 overflow-y-auto p-3 md:absolute md:bottom-3 md:right-3 md:top-3 md:z-10 md:max-h-none md:w-[240px] md:rounded-xl md:border md:border-line md:bg-white/[0.94] md:shadow-sm" aria-label="ลำดับจุดใน FLOW">
        <ol className="space-y-1">
          {stops.map((s, i) => (
            <li key={s.n} aria-current={i === now ? "step" : undefined} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${i === now ? "bg-surface-2" : ""}`}>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--c)] text-[12px] font-extrabold text-white">{s.n}</span>
              <span className="min-w-0">
                <b className="block truncate text-[12.5px] font-extrabold uppercase">{s.label}</b>
                {s.sub && <span className="block truncate text-[10.5px] font-bold uppercase text-ink-soft">{s.sub}</span>}
              </span>
            </li>
          ))}
        </ol>
        {missing.length > 0 && (
          <div>
            <p className="text-[11px] font-extrabold text-ink-soft">ไม่มีตำแหน่งบนผัง</p>
            <ul className="mt-1 space-y-1">
              {missing.map((m) => (
                <li key={m.n} className="flex items-center gap-2 px-2 py-1 text-[12px] font-bold uppercase text-ink-soft">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line text-[12px] font-extrabold">{m.n}</span>
                  <span className="truncate">{m.label}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
      )}
    </div>
  );
}
