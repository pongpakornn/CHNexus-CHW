"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { BAYS } from "../model-line/catalog";
import { createEngine, type Engine } from "../model-line/engine";
import { I_RESET, Icon } from "../model-line/hud";
import { layoutMachines } from "../model-line/plantLayout";
import { useZoneModel } from "../model-line/useZoneModel";
import { toEngineZones } from "../model-line/zoneModel";
import "../model-line/ModelLine.module.css"; // mln-* (chips), global names
import "./MachinePlant.css"; // mp-* (machine number pins)

// 🏭 MACHINE INFORMATION › PREVIEW: the plant of MODEL LINE itself (same engine, zones, layout, uploaded models · live), with the data of this page on the picked machine
export type PlantMachine = { id: number; code: string; name: string | null; type?: string; zone: string | null; status: string; speed?: number | null };
const chip = "mln-chip shrink-0 h-8 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";

export default function MachinePlant({ code, rows, canEdit, onOpen, onModel, onClose }: { code: string | null; rows: PlantMachine[]; canEdit: boolean; onOpen: (id: number, mode: "view" | "edit") => void; onModel: (m: PlantMachine) => void; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [bay, setBay] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [nos, setNos] = useState(true);
  const hostRef = useRef<HTMLDivElement>(null);
  const { data, layout, error } = useZoneModel();
  const zones = useMemo(() => toEngineZones(data?.zones ?? []), [data]);
  const machines = useMemo(() => layout && layoutMachines(layout.items), [layout]);
  const missing = !!code && !!machines && !machines.some((m) => m.id === code);

  useEffect(() => {
    const eng = canvasRef.current && createEngine(canvasRef.current);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    if (window.innerWidth < 640) eng.setInset(0, 230); // phone: the card covers the bottom, keep the machine above it
    const off = [eng.on("select", (s) => setSel(s?.id ?? null)), eng.on("bay", setBay)];
    return () => {
      off.forEach((f) => f());
      eng.dispose();
      engRef.current = null;
    };
  }, []);
  const went = useRef(false);
  useEffect(() => {
    if (!machines) return;
    engRef.current?.setMachines(machines);
    if (!went.current && code) engRef.current?.focusMachine(code); // once: a live change must not take the camera back
    went.current = true;
  }, [machines, code]);
  useEffect(() => engRef.current?.setZones(zones.length ? zones : null), [zones]);
  // machine number above every machine: React owns the elements, the engine only moves them (no per-frame render)
  const pins = useMemo(() => {
    const real = new Set(rows.map((r) => r.code)); // feeders / robots on the layout are not machines of this list
    return nos && machines ? machines.filter((x) => real.has(x.id)) : [];
  }, [nos, machines, rows]);
  useEffect(() => {
    const host = hostRef.current;
    if (host) engRef.current?.setPins(host, pins.map((p, i) => ({ x: p.x, y: p.y + p.h, z: p.z, el: host.children[i] as HTMLElement, pill: host.children[i].firstElementChild as HTMLElement })));
  }, [pins]);

  const m = sel ? rows.find((r) => r.code === sel) : undefined;
  const at = sel ? machines?.find((x) => x.id === sel) : undefined;
  const fact = (k: string, v: React.ReactNode) => (
    <div className="min-w-0">
      <dt className="text-[10px] font-extrabold uppercase text-ink-soft">{k}</dt>
      <dd className="truncate text-[12.5px] font-bold">{v || "-"}</dd>
    </div>
  );

  return (
    <Modal open title="MACHINE PREVIEW • MODEL LINE" onClose={onClose} size="xl" flush>
      <div className="relative w-full h-[min(78dvh,900px)] min-h-[360px] overflow-hidden bg-[#e9ecf1]">
        <canvas ref={canvasRef} tabIndex={0} role="application" aria-label="แผนผังโรงงาน 3 มิติ ลากเพื่อหมุน ล้อเมาส์เพื่อซูม" className="absolute inset-0 block h-full w-full touch-none outline-none" />
        <div ref={hostRef} className="mp-layer" aria-hidden="true">
          {pins.map((p) => (
            <div key={p.id} className={`mp-pin ${p.id === (sel ?? code) ? "is-sel" : ""}`}>
              <span className="mp-pill">{p.id}</span>
            </div>
          ))}
        </div>
        {noGl && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-bold">เบราว์เซอร์หรือการ์ดจอนี้แสดงผล 3D ไม่ได้ ลองเปิดด้วย Chrome / Edge รุ่นล่าสุด</p>}
        <div className="mln-scroll absolute inset-x-3 top-3 z-10 flex gap-1.5 overflow-x-auto pb-1" role="toolbar" aria-label="เลือกอาคาร">
          <button type="button" aria-label="RESET VIEW" title="กลับมุมมองเริ่มต้น" onClick={() => engRef.current?.resetView()} className={`${chip} border-line bg-white/[0.92]`}>
            <Icon d={I_RESET} />
          </button>
          <button type="button" aria-pressed={nos} onClick={() => setNos((v) => !v)} className={`${chip} ${nos ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] text-ink hover:bg-surface-2"}`}>
            MACHINE NO.
          </button>
          {[{ id: null as string | null, name: "ALL" }, ...BAYS].map((b) => (
            <button key={b.name} type="button" aria-pressed={bay === b.id} onClick={() => engRef.current?.focusBay(b.id)} className={`${chip} ${bay === b.id ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] text-ink hover:bg-surface-2"}`}>
              {b.name}
            </button>
          ))}
        </div>
        {!sel && !noGl && (
          <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-white/[0.9] px-3 py-1.5 text-xs font-bold text-ink-soft" role="status">
            {missing ? `${code} ยังไม่อยู่บนผัง · วางได้ที่ Model Line › LAYOUT` : error ? `โหลดผังล่าสุดไม่สำเร็จ · ${error}` : "กดที่เครื่องจักรเพื่อดูข้อมูล"}
          </p>
        )}
        {sel && (
          <section key={sel} aria-label={sel} className="menu-pop absolute inset-x-3 bottom-3 z-10 rounded-2xl border border-line/60 bg-white p-3.5 shadow-lg sm:left-auto sm:w-[340px]">
            <header className="flex items-center gap-2">
              <b className="min-w-0 flex-1 truncate font-mono text-base font-extrabold">{at?.name ?? sel}</b>
              {m && <span className={`md-status ${m.status === "ACTIVE" ? "is-on" : ""}`}>{m.status}</span>}
              <button type="button" className="btn-ghost !px-2.5 !py-1" aria-label="ปิดข้อมูลเครื่อง" onClick={() => engRef.current?.select(null)}>
                ✕
              </button>
            </header>
            {m ? (
              <>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="col-span-2">{fact("MACHINE NAME", m.name)}</div>
                  {fact("MACHINE TYPE", m.type)}
                  {fact("ZONE", m.zone)}
                  {fact("SPEED (STROKE/HR)", m.speed?.toLocaleString())}
                  {fact("FACTORY", BAYS.find((b) => b.id === at?.bay)?.name)}
                </dl>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button type="button" className="btn-ghost !px-3" onClick={() => onModel(m)}>
                    3D MODEL
                  </button>
                  <button type="button" className={canEdit ? "btn-ghost !px-3" : "btn bg-accent"} onClick={() => onOpen(m.id, "view")}>
                    VIEW
                  </button>
                  {canEdit && (
                    <button type="button" className="btn bg-accent" onClick={() => onOpen(m.id, "edit")}>
                      EDIT
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-2 text-xs font-semibold text-ink-soft">ยังไม่มีหมายเลขนี้ใน MACHINE INFORMATION</p>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
