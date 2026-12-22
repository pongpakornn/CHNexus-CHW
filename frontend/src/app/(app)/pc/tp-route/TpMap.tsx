"use client";

import { useEffect, useRef, useState } from "react";
import type { Machine } from "../../model-line/catalog";
import { createEngine, type Engine, type PickHit } from "../../model-line/engine";
import { I_RESET, Icon } from "../../model-line/hud";
import type { EngineZone } from "../../model-line/zoneModel";
import { posAt, vehicleOf, type TpStop, type Vehicle } from "./tpRoute";
import "../../model-line/ModelLine.module.css"; // mln-chip (global names)
import "../../model-line/route-view.css"; // rv-pin / rv-pill / rv-num

// 🗺 TP-MAN ROUTE map: the Model Line master + every route as a closed loop (the selected one in full colour, the rest faint dashed)
//   numbered pins = stops of the selected / edited route · picking = a tap on the plant adds a stop · PLAY = the vehicle GLB drives the loop
//   the play loop runs only while playing, on screen and the tab is visible (no idle animation) · lines / stops: memoize them, a new array redraws
export type MapLine = { key: string; color: string; stops: { x: number; z: number }[] };
type Props = {
  lines: MapLine[];
  selKey: string | null; // full colour line; the rest faint
  stops: TpStop[]; // pins
  color: string;
  focusKey: string; // changes = camera frames the current stops
  machines: Machine[] | null;
  zones: EngineZone[] | null;
  picking: boolean;
  onPick: (h: PickHit) => void;
  vehicle: Vehicle;
  playing: boolean;
  speedX: number;
  title: string;
  children?: React.ReactNode; // toolbar buttons (top right)
};

const chip = "mln-chip shrink-0 h-8 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";
const faint = (hex: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.35 + 255 * 0.65).toString(16).padStart(2, "0")).join("")}`;
const loop = (s: { x: number; z: number }[]) => [...s.map(({ x, z }) => ({ x, z })), { x: s[0].x, z: s[0].z }];

export default function TpMap({ lines, selKey, stops, color, focusKey, machines, zones, picking, onPick, vehicle, playing, speedX, title, children }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const engRef = useRef<Engine | null>(null);
  const pickRef = useRef(onPick);
  const stopsRef = useRef(stops);
  const tRef = useRef(0); // seconds into the loop: PAUSE keeps the place
  const [noGl, setNoGl] = useState(false);
  useEffect(() => {
    pickRef.current = onPick;
    stopsRef.current = stops;
  });

  useEffect(() => {
    const eng = canvasRef.current && createEngine(canvasRef.current);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    const off = eng.on("zone", (id, sub) => eng.focusBay(sub ?? id, false));
    return () => {
      off();
      eng.dispose();
      engRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (machines) engRef.current?.setMachines(machines); // before the zones: they frame their machines
  }, [machines]);
  useEffect(() => engRef.current?.setZones(zones?.length ? zones : null), [zones]);

  // routes: selected = its colour, solid · others faint, dashed · editing = no draw-in replay on every added stop
  useEffect(() => {
    engRef.current?.setFlows(
      lines.filter((l) => l.stops.length > 1).map((l) => ({ points: loop(l.stops), style: l.key === selKey ? "SOLID" : "DASH", color: l.key === selKey ? l.color : faint(l.color) })),
      !picking,
    );
  }, [lines, selKey, picking]);

  // pins (same order as rendered)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const els = host.querySelectorAll<HTMLElement>(".rv-pin");
    engRef.current?.setPins(host, stops.map((s, i) => ({ x: s.x, y: 0, z: s.z, el: els[i], pill: els[i].querySelector<HTMLElement>(".rv-pill")! })));
  }, [stops]);

  // camera on the route when another route is chosen (not on every edit)
  useEffect(() => {
    const eng = engRef.current;
    const s = stopsRef.current;
    tRef.current = 0;
    if (!eng || !s.length) return;
    if (s.length === 1) return eng.focusSpot(s[0].x, s[0].z);
    const xs = s.map((p) => p.x);
    const zs = s.map((p) => p.z);
    eng.focusBox({ x0: Math.min(...xs) - 8, x1: Math.max(...xs) + 8, z0: Math.min(...zs) - 8, z1: Math.max(...zs) + 8 });
  }, [focusKey]);

  useEffect(() => {
    const eng = engRef.current;
    if (!eng) return;
    if (picking) eng.setPick("point", (h) => pickRef.current(h));
    else eng.setPick(null);
  }, [picking]);

  // PLAY: the vehicle drives the loop at walking speed x speedX, waits DwellSec at each stop (its pin pops)
  useEffect(() => {
    const eng = engRef.current;
    const host = hostRef.current;
    const wrap = wrapRef.current;
    if (!eng || !host || !wrap) return;
    const light = (k: number) => host.querySelectorAll<HTMLElement>(".rv-pin").forEach((el, j) => el.toggleAttribute("data-on", j === k));
    if (!playing || stops.length < 2) {
      eng.setVehicle(null);
      light(-1);
      return;
    }
    const v = vehicleOf(vehicle);
    eng.setVehicle(v.file);
    let raf = 0;
    let last = 0;
    let lit = -2;
    let seen = false;
    let alive = false;
    const step = (now: number) => {
      if (last) tRef.current += ((now - last) / 1000) * speedX;
      last = now;
      const p = posAt(stops, v.speed, tRef.current);
      eng.moveVehicle(p.x, p.z, p.yaw);
      if (p.at !== lit) light((lit = p.at));
      raf = requestAnimationFrame(step);
    };
    const sync = () => {
      const on = seen && !document.hidden;
      if (on === alive) return;
      alive = on;
      cancelAnimationFrame(raf);
      last = 0;
      if (on) raf = requestAnimationFrame(step);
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
      cancelAnimationFrame(raf);
    };
  }, [playing, stops, vehicle, speedX]);

  return (
    <div ref={wrapRef} className="relative h-full overflow-hidden bg-[#e9ecf1]" style={{ "--c": color } as React.CSSProperties}>
      <canvas ref={canvasRef} tabIndex={0} role="application" aria-label="แผนผังโรงงาน 3 มิติ ลากเพื่อหมุน ล้อเมาส์เพื่อซูม" className="absolute inset-0 block h-full w-full touch-none outline-none" />
      {noGl && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-bold">เบราว์เซอร์หรือการ์ดจอนี้แสดงผล 3D ไม่ได้ ลองเปิดด้วย Chrome / Edge รุ่นล่าสุด</p>}
      <div ref={hostRef} className="rv-layer" aria-hidden>
        {stops.map((s, i) => (
          <div key={s.seq} className="rv-pin">
            <div className="rv-drop" style={{ "--i": i } as React.CSSProperties}>
              <div className="rv-bub">
                <span className="rv-pill">
                  <span className="rv-num">{s.seq}</span>
                  <span className="rv-tx">
                    <b>{s.stopName || `STOP ${s.seq}`}</b>
                    {!!s.dwellSec && <span>{s.dwellSec} SEC</span>}
                  </span>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
        <button type="button" aria-label="RESET VIEW" title="กลับมุมมองเริ่มต้น" onClick={() => engRef.current?.resetView()} className={`${chip} border-line bg-white/[0.92]`}>
          <Icon d={I_RESET} />
        </button>
        <span className={`${chip} inline-flex min-w-0 max-w-[50%] items-center truncate border-line bg-white/[0.92] text-ink`}>{title}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">{children}</div>
      </div>
      {picking && (
        <p className="tpr-hint pointer-events-none absolute bottom-3 left-3 right-3 z-10 rounded-lg bg-white/[0.94] px-3 py-2 text-xs font-bold text-ink shadow-sm sm:right-auto" role="status">
          คลิกบนผังเพื่อเพิ่มจุดจอด · คลิกใกล้จุดใน MODEL LINE จะดูดเข้าจุดนั้น · ลากเพื่อหมุนมุมมอง
        </p>
      )}
    </div>
  );
}
