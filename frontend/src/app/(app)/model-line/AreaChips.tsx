"use client";

import { useEffect, useState, type RefObject } from "react";
import { BAYS } from "./catalog";
import { bayOf, type Engine } from "./engine";
import { I_X, Icon } from "./hud";
import { zoneColor, zoneKey, type ModelZone } from "./zoneModel";
import { isPlaced, zoneRefById } from "./zones/zoneRules";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const chip = "mln-chip h-8 shrink-0 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";
const look = (on: boolean) => (on ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] text-ink hover:bg-surface-2");

/** 🏭 chips of every page with the 3D plant: a press (chip or floor) shows only that ZONE of the master · switch = by FACTORY */
export function AreaChips({ engine, tryN, zones, bay, go, className }: { engine: RefObject<Engine | null>; tryN: number; zones: ModelZone[]; bay: string | null; go: (id: string | null) => void; className?: string }) {
  const [factory, setFactory] = useState(false);
  const placed = zones.filter((z) => z.active && isPlaced(z));
  const byZone = !factory && placed.length > 0;
  // tryN: a new engine starts by factory
  useEffect(() => engine.current?.setTapZones(byZone), [engine, byZone, tryN]);
  const list: { id: string; name: string; color?: string }[] = byZone ? placed.map((z) => ({ id: zoneKey(z), name: z.code, color: zoneColor(z) })) : BAYS;
  const other = bay && !list.some((a) => a.id === bay) ? (zoneRefById(zones, bay)?.name ?? bayOf(bay)?.name ?? bay) : null; // taken from the plant or the search
  return (
    <div className={cx("pointer-events-auto flex gap-1.5", className)} role="toolbar" aria-label="เลือกพื้นที่">
      {placed.length > 0 && (
        <div className="flex h-8 shrink-0 rounded-full border border-line bg-white/[0.92] p-0.5" role="radiogroup" aria-label="แสดงตาม">
          {[true, false].map((v) => (
            <button key={String(v)} type="button" role="radio" aria-checked={byZone === v} title={v ? "กดแล้วแสดงเฉพาะโซนที่กำหนด" : "กดแล้วแสดงเฉพาะโรงงาน"} onClick={() => setFactory(!v)} className={cx("mln-chip rounded-full px-2.5 text-[11px] font-extrabold uppercase", byZone === v ? "bg-[#26282b] text-white" : "text-ink-soft hover:text-accent")}>
              {v ? "ZONE" : "FACTORY"}
            </button>
          ))}
        </div>
      )}
      {/* only the areas scroll: the switch stays in sight */}
      <div className="mln-scroll flex min-w-0 gap-1.5 overflow-x-auto pb-1">
        {other && (
          <button type="button" onClick={() => go(null)} title="กลับมาแสดงทั้งหมด" aria-label={`${other} · แสดงทั้งหมด`} className={cx(chip, look(true), "flex items-center gap-1.5")}>
            {other}
            <Icon d={I_X} className="size-3.5" />
          </button>
        )}
        <button type="button" onClick={() => go(null)} aria-pressed={bay === null} className={cx(chip, look(bay === null))}>
          ALL
        </button>
        {list.map((a) => (
          <button key={a.id} type="button" onClick={() => go(a.id)} aria-pressed={bay === a.id} className={cx(chip, look(bay === a.id), "flex items-center gap-1.5")}>
            {a.color && <i className="size-2.5 rounded-full ring-1 ring-white" style={{ background: a.color }} />}
            {a.name}
          </button>
        ))}
      </div>
    </div>
  );
}
