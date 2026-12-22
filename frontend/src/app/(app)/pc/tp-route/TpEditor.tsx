"use client";

import { Reorder, useDragControls } from "motion/react";
import { FLOW_COLORS } from "../../model-line/zoneModel";
import { LIMITS, VEHICLES, type TpStop, type Vehicle } from "./tpRoute";

// ✏ TP-MAN ROUTE editor: vehicle (3 tiles) · name / colour / cycle / note · stops (drag to reorder, rename, dwell, delete) · UNDO · SAVE / CANCEL
//   stops are added by a tap on the map (page) · seq = list order (set on save)
export type DStop = Omit<TpStop, "seq"> & { k: number };
export type Draft = { routeId: number | null; routeCode: string | null; routeName: string; vehicle: Vehicle; color: string; cycleMin: number | null; note: string; stops: DStop[] };

const lbl = "block text-[11px] font-extrabold uppercase tracking-wide text-ink-soft";
const VG: Record<Vehicle, string> = {
  FORKLIFT: "M3 17h10v-6H8l-2-4H3zM13 17V5M13 9h3M16 17h5M6 19a1.5 1.5 0 1 0 0-.01M11 19a1.5 1.5 0 1 0 0-.01",
  TUGGER1: "M2 16h6v-5H4l-2 3zM8 14h3M11 11h9v5h-9zM5 18.5a1 1 0 1 0 0-.01M13 18.5a1 1 0 1 0 0-.01M18 18.5a1 1 0 1 0 0-.01",
  TUGGER2: "M1 16h5v-5H3l-2 3zM6 14h1.5M7.5 11h6.5v5H7.5zM14 14h1.5M15.5 11h7v5h-7zM3.5 18.5a1 1 0 1 0 0-.01M9 18.5a1 1 0 1 0 0-.01M17 18.5a1 1 0 1 0 0-.01",
};
export const VehicleGlyph = ({ v, className = "size-5" }: { v: Vehicle; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={VG[v]} />
  </svg>
);

type Props = {
  draft: Draft;
  busy: boolean;
  canUndo: boolean;
  onChange: (p: Partial<Draft>) => void;
  onStops: (next: DStop[], undo?: boolean) => void;
  onUndoMark: () => void; // drag began: remember the order before it
  onUndo: () => void;
  onSave: () => void;
  onCancel: () => void;
};

export function TpEditor({ draft, busy, canUndo, onChange, onStops, onUndoMark, onUndo, onSave, onCancel }: Props) {
  const num = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));
  return (
    <div className="tpr-panel flex min-h-0 flex-col gap-3">
      <div className="tpr-in flex items-center gap-2" style={{ "--i": 0 } as React.CSSProperties}>
        <b className="text-sm font-extrabold uppercase text-primary">{draft.routeId ? `EDIT ROUTE • ${draft.routeCode}` : "NEW ROUTE"}</b>
        <button type="button" className="btn-ghost ml-auto !px-3" disabled={!canUndo || busy} onClick={onUndo} title="ย้อนการแก้ไขจุดจอดล่าสุด">
          UNDO
        </button>
      </div>

      <fieldset className="tpr-in" style={{ "--i": 1 } as React.CSSProperties}>
        <legend className={lbl}>VEHICLE</legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {VEHICLES.map((v) => {
            const on = draft.vehicle === v.key;
            return (
              <button
                key={v.key}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ vehicle: v.key })}
                className={`tpr-tile grid place-items-center gap-1 rounded-xl border-2 px-1 py-2 text-center ${on ? "border-[var(--c)] bg-[color-mix(in_srgb,var(--c)_10%,white)] text-ink" : "border-line bg-surface text-ink-soft"}`}
                title={v.th}
              >
                <VehicleGlyph v={v.key} className="size-8" />
                <span className="text-[11px] font-extrabold uppercase leading-tight">{v.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="tpr-in grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px]" style={{ "--i": 2 } as React.CSSProperties}>
        <label>
          <span className={lbl}>ROUTE NAME</span>
          <input className="field" value={draft.routeName} maxLength={LIMITS.name} onChange={(e) => onChange({ routeName: e.target.value })} placeholder="เช่น MILK RUN PRESS LINE" />
        </label>
        <label>
          <span className={lbl}>CYCLE (MIN)</span>
          <input className="field text-right font-bold" type="number" inputMode="numeric" min={LIMITS.cycleMin} max={LIMITS.cycleMax} value={draft.cycleMin ?? ""} onChange={(e) => onChange({ cycleMin: num(e.target.value) })} />
        </label>
      </div>

      <div className="tpr-in" style={{ "--i": 3 } as React.CSSProperties}>
        <span className={lbl}>COLOR</span>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {FLOW_COLORS.map((c) => (
            <button key={c} type="button" aria-label={`สี ${c}`} aria-pressed={draft.color === c} onClick={() => onChange({ color: c })} className={`size-7 rounded-full border-2 ${draft.color === c ? "border-ink" : "border-white shadow-sm"}`} style={{ background: c }} />
          ))}
          <input type="color" aria-label="เลือกสีเอง" value={draft.color} onChange={(e) => onChange({ color: e.target.value })} className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0" />
        </div>
      </div>

      <label className="tpr-in" style={{ "--i": 4 } as React.CSSProperties}>
        <span className={lbl}>NOTE</span>
        <textarea className="field min-h-[56px]" maxLength={LIMITS.note} value={draft.note} onChange={(e) => onChange({ note: e.target.value })} />
      </label>

      <div className="tpr-in min-h-0" style={{ "--i": 5 } as React.CSSProperties}>
        <span className={lbl}>
          STOPS ({draft.stops.length}) <span className="normal-case">· คลิกบนผังเพื่อเพิ่ม · ลาก ⠿ เพื่อเรียงลำดับ</span>
        </span>
        {draft.stops.length ? (
          <Reorder.Group axis="y" values={draft.stops} onReorder={(s) => onStops(s, false)} className="mt-1 space-y-1">
            {draft.stops.map((s, i) => (
              <StopRow key={s.k} s={s} n={i + 1} onMark={onUndoMark} onSet={(p) => onStops(draft.stops.map((x) => (x.k === s.k ? { ...x, ...p } : x)), false)} onDel={() => onStops(draft.stops.filter((x) => x.k !== s.k))} />
            ))}
          </Reorder.Group>
        ) : (
          <p className="mt-1 rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs font-bold text-ink-soft">ยังไม่มีจุดจอด · คลิกบนผังเพื่อเพิ่มจุดแรก</p>
        )}
      </div>

      <div className="tpr-in sticky bottom-0 flex gap-2 bg-surface pt-1" style={{ "--i": 6 } as React.CSSProperties}>
        <button type="button" className="btn-ghost flex-1" onClick={onCancel} disabled={busy}>
          CANCEL
        </button>
        <button type="button" className="btn bg-accent flex-1" onClick={onSave} disabled={busy}>
          {busy ? "SAVING…" : "SAVE"}
        </button>
      </div>
    </div>
  );
}

function StopRow({ s, n, onMark, onSet, onDel }: { s: DStop; n: number; onMark: () => void; onSet: (p: Partial<DStop>) => void; onDel: () => void }) {
  const drag = useDragControls();
  return (
    <Reorder.Item value={s} dragListener={false} dragControls={drag} className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-1.5 py-1">
      <button
        type="button"
        aria-label={`ลากเพื่อย้ายจุดที่ ${n}`}
        className="cursor-grab touch-none px-1 text-ink-soft active:cursor-grabbing"
        onPointerDown={(e) => {
          onMark();
          drag.start(e);
        }}
      >
        ⠿
      </button>
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--c)] text-[12px] font-extrabold text-white">{n}</span>
      <span className="min-w-0 flex-1">
        <input className="input w-full px-2 py-1 text-xs font-bold uppercase" aria-label={`ชื่อจุดที่ ${n}`} maxLength={LIMITS.stopName} value={s.stopName} onChange={(e) => onSet({ stopName: e.target.value })} />
        {s.mapPoint && <span className="block truncate px-2 text-[10px] font-bold uppercase text-ink-soft">{s.mapPoint}</span>}
      </span>
      <input
        className="input w-14 px-1 py-1 text-right text-xs"
        type="number"
        inputMode="numeric"
        min={0}
        max={LIMITS.dwellMax}
        aria-label={`เวลาจอดจุดที่ ${n} (วินาที)`}
        title="เวลาจอด (วินาที)"
        value={s.dwellSec ?? ""}
        onChange={(e) => onSet({ dwellSec: e.target.value.trim() === "" ? null : Math.round(Number(e.target.value)) })}
      />
      <span className="text-[10px] font-bold text-ink-soft">SEC</span>
      <button type="button" aria-label={`ลบจุดที่ ${n}`} className="grid size-7 place-items-center rounded-md text-danger hover:bg-danger/10" onClick={onDel}>
        ✕
      </button>
    </Reorder.Item>
  );
}
