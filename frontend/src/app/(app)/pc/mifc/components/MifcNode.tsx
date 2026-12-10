"use client";
import { memo, useEffect, useRef, useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { dashFor, isOpenShape, shapePath, SymbolArt } from "../lib/symbols";
import { useTools } from "./ToolsContext";
import type { MifcNode as MifcNodeType, MifcNodeData } from "../lib/types";
import { useRun } from "./RunContext";

const HANDLES: { id: string; pos: Position }[] = [
  { id: "t", pos: Position.Top },
  { id: "r", pos: Position.Right },
  { id: "b", pos: Position.Bottom },
  { id: "l", pos: Position.Left },
];

function tint(c: string, a = "1f") {
  return /^#[0-9a-f]{6}$/i.test(c) ? `${c}${a}` : c;
}

function Fields({ fields, color, compact }: { fields?: { key: string; value: string }[]; color: string; compact?: boolean }) {
  if (!fields?.length) return null;
  return (
    <table className={clsx("w-full border-collapse", compact ? "text-[9px]" : "text-[10.5px]")}>
      <tbody>
        {fields.map((f, i) => (
          <tr key={i} style={{ borderTop: `1px solid ${tint(color, "40")}` }}>
            <td className="px-1.5 py-[2px] font-semibold whitespace-nowrap text-gray-600">{f.key}</td>
            <td className="px-1.5 py-[2px] text-right font-bold whitespace-nowrap text-gray-900">{f.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function textStyle(d: MifcNodeData, fallbackColor: string): React.CSSProperties {
  return {
    color: d.textColor ?? fallbackColor,
    fontSize: d.fontSize ?? 13,
    fontWeight: d.bold === false ? 500 : 700,
    fontStyle: d.italic ? "italic" : undefined,
    textAlign: d.align ?? "center",
  };
}

/** Inline editor shown on double-click (edit mode). */
function InlineEditor({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <textarea
      ref={ref}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => onDone(v)}
      onKeyDown={(e) => {
        if (e.key === "Escape") onDone(null);
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          onDone(v);
        }
      }}
      className="nodrag nopan absolute inset-0 z-20 min-h-10 resize-none rounded-md border-2 border-accent bg-white/95 p-1.5 text-center text-[12px] font-bold text-gray-900 shadow-lg outline-none"
    />
  );
}

function MifcNodeComponent({ id, data, selected, width, height }: NodeProps<MifcNodeType>) {
  const run = useRun();
  const def = useTools().symbol(data.symbol);
  const color = data.color || def.color;
  const w = width ?? def.width;
  const h = height ?? def.height;
  const isSource = run.sourceNodeIds.has(id);
  const isTarget = run.targetNodeIds.has(id);
  const active = isSource || isTarget;
  const visited = run.visitedNodeIds.has(id);
  const picking = run.pickSourceId === id;
  const [editing, setEditing] = useState(false);
  const canEdit = run.editable && !!run.onEditLabel;
  // ขนาดตัวอักษร from the Inspector: label = fontSize, sub label / stations = 85 % (unset = original sizes)
  const fz = data.fontSize ? { fontSize: data.fontSize } : undefined;
  const fz2 = data.fontSize ? { fontSize: Math.round(data.fontSize * 8.5) / 10 } : undefined;
  const decorative = def.kind === "area" || def.kind === "shape" || def.kind === "text";

  let body: React.ReactNode;
  switch (def.kind) {
    case "process":
      body = (
        <div className="flex h-full w-full flex-col overflow-hidden rounded-lg border-2 bg-white shadow-[0_4px_14px_rgba(15,23,42,0.08)]" style={{ borderColor: color }}>
          <div className="px-2 py-1 text-center text-[12px] leading-tight font-bold text-white" style={{ background: `linear-gradient(135deg, ${color}, ${tint(color, "cc")})`, ...fz }}>
            <span className="line-clamp-2">{data.label}</span>
          </div>
          {data.subLabel && (
            <div className="px-2 py-0.5 text-center text-[10px] font-semibold" style={{ background: tint(color), color, ...fz2 }}>
              {data.subLabel}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-hidden">
            <Fields fields={data.fields} color={color} />
          </div>
        </div>
      );
      break;
    case "process-line": {
      const stations = data.stations?.length ? data.stations : ["Station 1", "Station 2", "Station 3"];
      body = (
        <div className="relative h-full w-full">
          {data.label && (
            <span className="absolute -top-5 left-1 text-[11px] font-bold whitespace-nowrap" style={{ color: data.textColor ?? "#dc2626", ...fz }}>
              {data.label}
            </span>
          )}
          <div className="flex h-full w-full overflow-hidden rounded-sm border-2 bg-white shadow-sm" style={{ borderColor: color }}>
            {stations.map((s, i) => (
              <div key={i} className="flex min-w-0 flex-1 items-center justify-center border-l-2 first:border-l-0" style={{ borderColor: color }}>
                <span className="rotate-180 text-[11px] font-bold whitespace-nowrap text-gray-900 [writing-mode:vertical-rl]" style={fz2}>{s}</span>
              </div>
            ))}
          </div>
          {data.subLabel && <p className="mt-0.5 text-center text-[10px] font-bold text-blue-700" style={fz2}>{data.subLabel}</p>}
        </div>
      );
      break;
    }
    case "area":
      body = (
        <div className="h-full w-full rounded-xl border-2 border-dashed p-1.5" style={{ borderColor: color, background: tint(color, "0d") }}>
          <span className="inline-block max-w-full truncate rounded px-1.5 py-0.5 text-[11px] font-bold" style={{ color, background: "rgba(255,255,255,.9)", ...fz }}>
            {data.label}
          </span>
          {data.subLabel && <p className="mt-1 px-1 text-[10px] text-gray-500" style={fz2}>{data.subLabel}</p>}
        </div>
      );
      break;
    case "text": {
      const sw = data.strokeWidth ?? 0;
      const hasBorder = !!data.stroke && sw > 0;
      body = (
        <div
          className={clsx("flex h-full w-full overflow-hidden leading-snug break-words whitespace-pre-wrap", data.align === "left" ? "items-start" : "items-center")}
          style={{
            ...textStyle(data, color),
            background: data.fill ?? "transparent",
            border: hasBorder ? `${sw}px ${data.strokeStyle ?? "solid"} ${data.stroke}` : undefined,
            padding: hasBorder || data.fill ? "6px 8px" : 0,
            justifyContent: data.align === "left" ? "flex-start" : data.align === "right" ? "flex-end" : "center",
          }}
        >
          <span className="w-full">{data.label}</span>
        </div>
      );
      break;
    }
    case "data":
      body = (
        <div className="flex h-full w-full flex-col overflow-hidden rounded-md border-2 border-dotted bg-white shadow-sm" style={{ borderColor: color }}>
          <div className="px-2 py-1 text-[11.5px] font-bold" style={{ color, ...fz }}>
            {data.label}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <Fields fields={data.fields} color={color} />
          </div>
        </div>
      );
      break;
    case "shape": {
      const sw = data.strokeWidth ?? 2;
      const open = isOpenShape(def.shape);
      const textTop = def.shape === "line" || def.shape === "double-arrow";
      body = (
        <div className="relative h-full w-full">
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 overflow-visible drop-shadow-[0_2px_4px_rgba(15,23,42,0.08)]">
            <path
              d={shapePath(def.shape!, w, h, sw)}
              fill={open ? "none" : data.fill ?? "#fff"}
              stroke={data.stroke ?? color}
              strokeWidth={sw}
              strokeDasharray={dashFor(data.strokeStyle, sw)}
              strokeLinecap={data.strokeStyle === "dotted" ? "round" : "butt"}
              strokeLinejoin="round"
            />
          </svg>
          {data.label && def.shape !== "vline" && (
            <div
              className={clsx(
                "absolute flex px-2 leading-tight break-words whitespace-pre-wrap",
                textTop ? "inset-x-0 -top-5 justify-center" : "inset-0 items-center justify-center",
              )}
              style={textStyle(data, "#111827")}
            >
              <span className="w-full">{data.label}</span>
            </div>
          )}
        </div>
      );
      break;
    }
    default:
      body = (
        <div className="flex h-full w-full flex-col items-center">
          <div className="relative min-h-0 w-full flex-1">
            <SymbolArt def={def} color={color} className="h-full w-full drop-shadow-[0_2px_3px_rgba(15,23,42,0.12)]" />
            {def.labelInside && (
              <span
                className="absolute inset-0 flex items-center justify-center px-1 text-center leading-tight font-extrabold"
                style={{ color: data.textColor ?? "#111827", fontSize: data.fontSize ?? Math.max(10, Math.min(16, h / 4.2)) }}
              >
                {data.label}
              </span>
            )}
          </div>
          {!def.labelInside && (data.label || data.subLabel) && (
            <div className="w-full px-0.5 text-center leading-tight">
              {data.label && (
                <p className="line-clamp-2 font-bold" style={{ color: data.textColor ?? "#111827", fontSize: data.fontSize ?? 11 }}>
                  {data.label}
                </p>
              )}
              {data.subLabel && <p className="truncate text-[10px] font-bold text-blue-700" style={fz2}>{data.subLabel}</p>}
            </div>
          )}
          {def.labelInside && data.subLabel && <p className="truncate text-[10px] font-bold text-blue-700" style={fz2}>{data.subLabel}</p>}
          {!!data.fields?.length && (
            <div className="mt-0.5 w-full rounded border bg-white/90" style={{ borderColor: tint(color, "55") }}>
              <Fields fields={data.fields} color={color} compact />
            </div>
          )}
        </div>
      );
  }

  return (
    <>
      <NodeResizer
        isVisible={selected && run.editable}
        minWidth={def.shape === "vline" ? 8 : 30}
        minHeight={def.shape === "line" || def.shape === "double-arrow" ? 8 : 24}
        color="#e53935"
        handleStyle={{ width: 9, height: 9, borderRadius: 3 }}
        lineStyle={{ borderWidth: 1 }}
      />
      <div
        onDoubleClick={(e) => {
          if (!canEdit || def.kind === "process-line") return;
          e.stopPropagation();
          setEditing(true);
        }}
        className={clsx(
          "mifc-node-shell relative h-full w-full transition-opacity duration-500",
          run.status !== "idle" && !active && !visited && !decorative && "opacity-45",
          picking && "rounded-lg outline-2 outline-offset-4 outline-dashed outline-sky-500",
        )}
      >
        {body}
        {editing && (
          <InlineEditor
            value={data.label}
            onDone={(v) => {
              setEditing(false);
              if (v !== null && v !== data.label) run.onEditLabel?.(id, v);
            }}
          />
        )}
        {/* run effects: depart pulse on point 1, arrival bounce on point 2 */}
        {isSource && <span key={`s${run.runKey}`} className="node-depart pointer-events-none absolute -inset-2 rounded-xl" />}
        {isTarget && (
          <span
            key={`t${run.runKey}`}
            className="node-arrive pointer-events-none absolute -inset-2 rounded-xl"
            style={{ animationDelay: `${Math.round(run.stepDurationMs * 0.86)}ms` }}
          />
        )}
        {visited && !active && !decorative && (
          <span className="pop-in absolute -top-2 -right-2 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-emerald-500 text-white shadow ring-2 ring-white">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        )}
      </div>
      {HANDLES.map((hd) => (
        <Handle key={hd.id} id={hd.id} type="source" position={hd.pos} className="mifc-handle" isConnectable={run.editable} />
      ))}
    </>
  );
}

export const MifcNode = memo(MifcNodeComponent);
