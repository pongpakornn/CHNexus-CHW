"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { SYMBOLS, type SymbolDef } from "./symbols";
import { EDGE_KINDS, type EdgeKindDef } from "./edges";
import type { EdgeKind } from "./types";

// MIFC TOOLS = built-in symbols / line types + rows from GET /mifc/tools (override of a built-in by key · hidden · custom)
export type ToolKind = "SYMBOL" | "LINE";
export type LineStyle = "solid" | "dashed" | "dotted";

export interface ToolRow {
  id: number;
  kind: ToolKind;
  key: string;
  name: string;
  category: string;
  imageUrl: string | null;
  props: Record<string, unknown> | string | null;
  isBuiltIn: boolean;
  isActive: boolean;
  sortNo: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

/** line props saved in the row: { style, width, arrow, color, group } */
export interface LineProps {
  style?: LineStyle;
  width?: number;
  arrow?: boolean;
  color?: string;
  group?: "material" | "info";
}

export const DASH: Record<LineStyle, string | undefined> = { solid: undefined, dashed: "12 6", dotted: "2 5" };

export function parseProps(p: ToolRow["props"]): Record<string, unknown> {
  if (!p) return {};
  if (typeof p === "object") return p;
  try {
    const v = JSON.parse(p);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** edge definition + optional arrow head switch (custom / overridden lines) */
export type EdgeKindDefX = EdgeKindDef & { arrow?: boolean };

export function lineProps(row: ToolRow | undefined): LineProps {
  return row ? (parseProps(row.props) as LineProps) : {};
}

export function styleOfDash(d?: string): LineStyle {
  return !d ? "solid" : d.startsWith("2 ") ? "dotted" : "dashed";
}

export function applySymbol(base: SymbolDef, row: ToolRow | undefined): SymbolDef {
  if (!row) return base;
  return { ...base, name: row.name || base.name, nameTh: row.name || base.nameTh, category: row.category || base.category, imageUrl: row.imageUrl ?? base.imageUrl };
}

export function customSymbol(row: ToolRow): SymbolDef {
  return {
    key: row.key,
    name: row.name,
    nameTh: row.name,
    category: row.category || "shape",
    kind: "icon",
    width: 100,
    height: 100,
    color: "#2563eb",
    defaultLabel: row.name,
    imageUrl: row.imageUrl ?? undefined,
  };
}

export function applyLine(base: EdgeKindDefX, row: ToolRow | undefined): EdgeKindDefX {
  if (!row) return base;
  const p = lineProps(row);
  return {
    ...base,
    name: row.name || base.name,
    nameTh: row.name || base.nameTh,
    group: (p.group ?? (row.category === "info" || row.category === "material" ? row.category : base.group)) as EdgeKindDef["group"],
    color: p.color || base.color,
    width: p.width ?? base.width,
    dash: p.style ? DASH[p.style] : base.dash,
    arrow: p.arrow ?? base.arrow,
  };
}

export function customLine(row: ToolRow): EdgeKindDefX {
  return applyLine({ kind: row.key as EdgeKind, name: row.name, nameTh: row.name, color: "#111827", width: 3, path: "smoothstep", group: "material", arrow: true }, row);
}

const find = (rows: ToolRow[], kind: ToolKind, key: string) => rows.find((r) => r.kind === kind && r.key === key);

export function mergeTools(rows: ToolRow[]) {
  const symbols: SymbolDef[] = [];
  for (const b of SYMBOLS) {
    const r = find(rows, "SYMBOL", b.key);
    if (r && !r.isActive) continue;
    symbols.push(applySymbol(b, r));
  }
  const edgeKinds: EdgeKindDefX[] = [];
  for (const b of EDGE_KINDS) {
    const r = find(rows, "LINE", b.kind);
    if (r && !r.isActive) continue;
    edgeKinds.push(applyLine(b, r));
  }
  for (const r of [...rows].sort((a, b) => a.sortNo - b.sortNo || a.id - b.id)) {
    if (r.isBuiltIn || !r.isActive) continue;
    if (r.kind === "SYMBOL" && !SYMBOLS.some((s) => s.key === r.key)) symbols.push(customSymbol(r));
    if (r.kind === "LINE" && !EDGE_KINDS.some((e) => e.kind === r.key)) edgeKinds.push(customLine(r));
  }
  return { symbols, edgeKinds: edgeKinds as EdgeKindDef[] };
}

/** merged symbol / line lists (+ raw rows for the TOOLS page). API error = built-ins only. */
export function useMifcTools(): { symbols: SymbolDef[]; edgeKinds: EdgeKindDef[]; loading: boolean; reload: () => void; rows: ToolRow[] } {
  const [rows, setRows] = useState<ToolRow[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      setRows(await api<ToolRow[]>("/mifc/tools"));
    } catch {
      setRows([]); // fall back to built-ins
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);
  useLive(["mifc"], reload);
  const merged = useMemo(() => mergeTools(rows), [rows]);
  return { ...merged, loading, reload: () => void reload(), rows };
}
