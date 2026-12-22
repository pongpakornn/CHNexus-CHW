"use client";

import { useEffect, useState } from "react";
import type { ShapeMode } from "../../model-line/handles";
import { I_RESET, Icon } from "../../model-line/hud";
import type { Shape } from "../../model-line/shape";
import { NO_SHAPE, sizeText } from "./subZones";

// quick tools of the selected area / sub zone, over the plant (same look and place as the LAYOUT bar)
const MODES: ShapeMode[] = ["SIZE", "SLANT", "CURVE"];
const MODE: Record<ShapeMode, { th: string; d: string }> = {
  SIZE: { th: "ปรับขนาด", d: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" },
  SLANT: { th: "ลากมุมให้เฉียง", d: "M8 5h13l-5 14H3z" },
  CURVE: { th: "ดึงขอบให้โค้ง", d: "M4 19V9a8 6 0 0 1 16 0v10z" },
};
const I_TURN_R = "M21 12a9 9 0 1 1-3-6.7M21 4v5h-5";
const I_PLAIN = "M4 6h16v12H4z";
const I_DEL = "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5";

type Props = {
  name: string; shape: Shape; shaped: boolean; canShape: boolean; compact: boolean; mode: ShapeMode; setMode: (m: ShapeMode) => void;
  liveRef: React.RefObject<((s: Shape | null) => void) | null>; // the shape while it is dragged: only this bar follows it, the page waits for the drop
  onTurn: (deg: number) => void; onReset: () => void; onDelete: () => void; onDone: () => void;
};
export function AreaBar({ name, shape, shaped, canShape, compact, mode, setMode, liveRef, onTurn, onReset, onDelete, onDone }: Props) {
  const [now, setNow] = useState<Shape | null>(null);
  useEffect(() => {
    liveRef.current = setNow;
    return () => {
      liveRef.current = null;
    };
  }, [liveRef]);
  const tool = (label: string, d: string, fn: () => void, off = false, text?: string) => (
    <button type="button" aria-label={label} title={off && !canShape ? NO_SHAPE : label} disabled={off} onClick={fn}>
      <Icon d={d} />
      {text}
    </button>
  );
  return (
    <div className={compact ? "mlm-tool is-area is-compact pointer-events-auto" : "mlm-tool is-area pointer-events-auto"} role="toolbar" aria-label={`ปรับพื้นที่ ${name}`}>
      <span className="min-w-0 flex-1 truncate" title="ลากในกรอบเพื่อย้าย ลากจุดจับเพื่อปรับ">
        {name} <span className="font-semibold tabular-nums opacity-70">· {sizeText(now ?? shape)}</span>
      </span>
      <div className="mlm-tools">
        <div className="mlm-modes" role="group" aria-label="MODE">
          {MODES.map((m) => {
            const off = m !== "SIZE" && !canShape;
            return (
              <button key={m} type="button" aria-label={m} aria-pressed={mode === m} title={off ? NO_SHAPE : MODE[m].th} disabled={off} onClick={() => setMode(m)}>
                <Icon d={MODE[m].d} />
                {!compact && m}
              </button>
            );
          })}
        </div>
        {tool("หมุนซ้าย 90°", I_RESET, () => onTurn(-90), !canShape, compact ? undefined : "90°")}
        {tool("หมุนขวา 90°", I_TURN_R, () => onTurn(90), !canShape, compact ? undefined : "90°")}
        {tool("RESET · กลับเป็นสี่เหลี่ยม", I_PLAIN, onReset, !shaped, compact ? undefined : "RESET")}
        {tool("ลบพื้นที่นี้", I_DEL, onDelete)}
      </div>
      <button type="button" className="is-main" onClick={onDone}>
        DONE
      </button>
    </div>
  );
}
