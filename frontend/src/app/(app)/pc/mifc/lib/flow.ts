import { MarkerType } from "@xyflow/react";
import { getEdgeKind, type EdgeKindDef } from "./edges";
import { getSymbol } from "./symbols";
import {
  DEFAULT_SETTINGS,
  type EdgeKind,
  type FlowDocument,
  type FlowSettings,
  type MifcEdge,
  type MifcNode,
} from "./types";

export function newId(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rnd}`;
}

/** def = merged tool (custom / overridden symbol from MIFC TOOLS); default = built-in */
export function createNode(symbolKey: string, position: { x: number; y: number }, patch: Partial<MifcNode["data"]> = {}, def = getSymbol(symbolKey)): MifcNode {
  const ltNode = def.kind === "process" || def.kind === "process-line" || def.key === "process-box";
  const defaults = structuredClone(def.defaults ?? {});
  return {
    id: newId("n"),
    type: "mifc",
    position: { x: Math.round(position.x), y: Math.round(position.y) },
    width: def.width,
    height: def.height,
    zIndex: def.kind === "area" ? -1 : 0,
    data: {
      symbol: def.key,
      label: def.defaultLabel,
      subLabel: def.defaultSubLabel,
      color: def.color,
      fields: def.defaultFields?.map((f) => ({ ...f })),
      leadTime: ltNode ? { shift: def.defaultSubLabel, infoLT: 0, processLT: 0, stockLT: 0 } : undefined,
      ...defaults,
      ...patch,
    },
  };
}

export function createEdge(
  source: string,
  target: string,
  kind: EdgeKind,
  order: number | null,
  sourceHandle?: string | null,
  targetHandle?: string | null,
  path = getEdgeKind(kind).path,
): MifcEdge {
  return {
    id: newId("e"),
    type: "mifc",
    source,
    target,
    sourceHandle: sourceHandle ?? undefined,
    targetHandle: targetHandle ?? undefined,
    data: { kind, order, pathStyle: path },
  };
}

/** Strips transient React Flow state before saving. */
export function serializeFlow(
  nodes: MifcNode[],
  edges: MifcEdge[],
  settings: FlowSettings,
  viewport?: { x: number; y: number; zoom: number },
): string {
  const doc: FlowDocument = {
    schema: 1,
    nodes: nodes.map((n) => ({
      id: n.id,
      type: "mifc",
      position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
      width: Math.round(n.width ?? n.measured?.width ?? getSymbol(n.data.symbol).width),
      height: Math.round(n.height ?? n.measured?.height ?? getSymbol(n.data.symbol).height),
      zIndex: n.zIndex,
      data: n.data,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      type: "mifc",
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
      data: e.data,
    })),
    meta: { settings, viewport, savedAt: new Date().toISOString() },
  };
  return JSON.stringify(doc);
}

export function emptyFlow(): FlowDocument {
  return { schema: 1, nodes: [], edges: [], meta: { settings: { ...DEFAULT_SETTINGS } } };
}

/** Parses saved JSON defensively (never throws). */
export function parseFlow(json: string | null | undefined): FlowDocument {
  if (!json) return emptyFlow();
  try {
    const raw = JSON.parse(json) as Partial<FlowDocument>;
    const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
    const edges = Array.isArray(raw.edges) ? raw.edges : [];
    const nodeIds = new Set<string>();
    const cleanNodes: MifcNode[] = [];
    for (const n of nodes) {
      if (!n || typeof n.id !== "string" || !n.data || typeof n.data.symbol !== "string") continue;
      nodeIds.add(n.id);
      cleanNodes.push({
        ...n,
        type: "mifc",
        position: {
          x: Number(n.position?.x) || 0,
          y: Number(n.position?.y) || 0,
        },
        data: { ...n.data, label: String(n.data.label ?? "") },
      });
    }
    const cleanEdges: MifcEdge[] = edges
      .filter((e) => e && typeof e.id === "string" && nodeIds.has(e.source) && nodeIds.has(e.target))
      .map((e) => ({ ...e, type: "mifc", data: { kind: "material-flow", ...(e.data ?? {}) } as MifcEdge["data"] }));
    return {
      schema: 1,
      nodes: cleanNodes,
      edges: cleanEdges,
      meta: {
        settings: { ...DEFAULT_SETTINGS, ...(raw.meta?.settings ?? {}) },
        viewport: raw.meta?.viewport,
        savedAt: raw.meta?.savedAt,
      },
    };
  } catch {
    return emptyFlow();
  }
}

/** Arrow heads for rendering (builder + FLOW SHOW): edge colour / arrows setting, custom lines may turn the head off */
export function withMarkers(edges: MifcEdge[], edgeOf: (kind: string | undefined) => EdgeKindDef & { arrow?: boolean }): MifcEdge[] {
  return edges.map((e) => {
    const def = edgeOf(e.data?.kind);
    const marker = { type: MarkerType.ArrowClosed, color: e.data?.color || def.color, width: 18, height: 18, markerUnits: "userSpaceOnUse" };
    const arrows = e.data?.arrows ?? (def.arrow === false ? "none" : "end");
    return { ...e, markerEnd: arrows === "none" ? undefined : marker, markerStart: arrows === "both" ? marker : undefined };
  });
}
