"use client";
import { memo, useLayoutEffect, useRef } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from "@xyflow/react";
import clsx from "clsx";
import { zigzagPath } from "../lib/edges";
import { useTools } from "./ToolsContext";
import { resolveToken, SymbolToken, TokenArt } from "../lib/tokens";
import type { SymbolDef } from "../lib/symbols";
import type { MifcEdge as MifcEdgeType, StrokeStyle } from "../lib/types";
import { useRun } from "./RunContext";

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const POP = 0.14; // token pops up at point 1
const ARRIVE = 0.86; // token arrives at point 2

/**
 * One step of the flow: the token pops up at point 1, glides along the line (which is
 * drawn progressively behind it) and bounces when it reaches point 2.
 * Driven by requestAnimationFrame + refs (no React re-render per frame).
 */
function MovingToken({
  path,
  durationMs,
  color,
  width,
  token,
  tokenDef,
  size,
  paused,
}: {
  path: string;
  durationMs: number;
  color: string;
  width: number;
  token: ReturnType<typeof resolveToken>;
  tokenDef?: SymbolDef;
  size?: number;
  paused: boolean;
}) {
  const revealRef = useRef<SVGPathElement>(null);
  const moveRef = useRef<SVGGElement>(null);
  const scaleRef = useRef<SVGGElement>(null);
  const progress = useRef(0);

  useLayoutEffect(() => {
    const p = revealRef.current;
    const g = moveRef.current;
    const sc = scaleRef.current;
    if (!p || !g || !sc) return;
    let len = 0;
    try {
      len = p.getTotalLength();
    } catch {
      return;
    }
    p.style.strokeDasharray = `${len}`;

    const paint = (e: number) => {
      const m = e < POP ? 0 : e > ARRIVE ? 1 : easeInOut((e - POP) / (ARRIVE - POP));
      const pt = p.getPointAtLength(m * len);
      g.setAttribute("transform", `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})`);
      let s = 1;
      if (e < POP) s = Math.max(0.01, easeOutBack(e / POP));
      else if (e > ARRIVE) s = 1 + 0.28 * Math.sin(((e - ARRIVE) / (1 - ARRIVE)) * Math.PI);
      sc.setAttribute("transform", `scale(${s.toFixed(3)})`);
      p.style.strokeDashoffset = `${len * (1 - m)}`;
    };

    paint(progress.current);
    if (paused) return;

    let raf = 0;
    const startAt = performance.now() - progress.current * durationMs;
    const frame = (now: number) => {
      const e = Math.min(1, (now - startAt) / durationMs);
      progress.current = e;
      paint(e);
      if (e < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [path, durationMs, paused]);

  return (
    <g pointerEvents="none">
      <path ref={revealRef} d={path} fill="none" stroke="#e53935" strokeWidth={Math.max(3, width + 1)} strokeLinecap="round" opacity={0.9} />
      <g ref={moveRef}>
        <g ref={scaleRef}>
          {tokenDef ? <SymbolToken def={tokenDef} color={color} size={size} /> : <TokenArt token={token} color={color} size={size} />}
        </g>
      </g>
    </g>
  );
}

export function dashFor(kindDash: string | undefined, style: "auto" | StrokeStyle | undefined, width: number) {
  if (!style || style === "auto") return kindDash;
  if (style === "solid") return undefined;
  if (style === "dashed") return `${width * 2.6 + 4} ${width * 1.6 + 3}`;
  return `1 ${width * 2 + 3}`;
}

function MifcEdgeComponent(props: EdgeProps<MifcEdgeType>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, markerEnd, markerStart, selected } = props;
  const run = useRun();
  const tools = useTools();
  const def = tools.edge(data?.kind);
  const color = data?.color || def.color;
  const style = data?.pathStyle ?? def.path;
  const width = data?.width ?? def.width;
  const dash = dashFor(def.dash, data?.dash, width);

  let path: string;
  let labelX: number;
  let labelY: number;
  if (def.kind === "info-electronic" && style === "straight") {
    path = zigzagPath(sourceX, sourceY, targetX, targetY);
    labelX = (sourceX + targetX) / 2;
    labelY = (sourceY + targetY) / 2;
  } else if (style === "bezier") {
    [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  } else if (style === "straight") {
    [path, labelX, labelY] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  } else {
    [path, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 16 });
  }

  const active = run.activeEdgeIds.has(id);
  const visited = run.visitedEdgeIds.has(id);
  const running = run.status !== "idle";
  const order = typeof data?.order === "number" && data.order > 0 ? data.order : null;
  const dim = running && !active && !visited;
  const duration = Math.max(400, Number(data?.durationMs) || run.defaultDurationMs);
  const token = resolveToken(data?.token, data?.kind);

  return (
    <>
      {active && <path d={path} fill="none" stroke="#e53935" strokeOpacity={0.14} strokeWidth={width + 14} strokeLinecap="round" />}
      <g style={{ opacity: dim ? 0.28 : 1, transition: "opacity .5s ease" }}>
        <BaseEdge
          id={id}
          path={path}
          markerEnd={markerEnd}
          markerStart={markerStart}
          className="mifc-edge-path"
          interactionWidth={22}
          style={{
            stroke: color,
            strokeWidth: width,
            strokeDasharray: dash,
            strokeLinecap: dash && dash.startsWith("1 ") ? "round" : "butt",
            transition: "stroke .3s",
          }}
        />
        {run.ambient && !active && (
          <path
            d={path}
            fill="none"
            className="edge-ambient"
            stroke={width >= 4 ? "#ffffff" : color}
            strokeOpacity={width >= 4 ? 0.85 : 0.9}
            strokeWidth={width >= 4 ? Math.max(2, width * 0.45) : width + 2}
            strokeDasharray="0.1 18"
            strokeLinecap="round"
            pointerEvents="none"
          />
        )}
      </g>
      {active && (
        <MovingToken
          key={run.runKey}
          path={path}
          durationMs={duration}
          color={color}
          width={width}
          token={token}
          size={data?.tokenSize}
          tokenDef={data?.tokenSymbol ? tools.symbol(data.tokenSymbol) : tools.tokenImage(token)}
          paused={run.status === "paused"}
        />
      )}
      {(order || data?.label) && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-auto absolute flex items-center gap-1"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {order && (
              <span
                className={clsx(
                  "flex h-5.5 min-w-5.5 items-center justify-center rounded-full px-1 text-[11px] font-extrabold shadow-md ring-2 ring-white transition-all duration-300",
                  active ? "scale-125 bg-accent text-white" : visited ? "bg-emerald-500 text-white" : "bg-gray-800 text-white",
                  selected && "ring-accent",
                )}
              >
                {order}
              </span>
            )}
            {data?.label && (
              <span className="max-w-44 truncate rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700 shadow-sm ring-1 ring-gray-200">
                {data.label}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const MifcEdge = memo(MifcEdgeComponent);
