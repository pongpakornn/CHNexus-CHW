"use client";
import { createContext, useContext, useMemo } from "react";
import { getSymbol, SYMBOL_CATEGORIES, type SymbolCategory, type SymbolDef } from "../lib/symbols";
import { EDGE_KINDS, getEdgeKind, type EdgeKindDef } from "../lib/edges";
import { useMifcTools } from "../lib/tools";

// One useMifcTools() per canvas; nodes / edges / panels read the merged lists here
// (custom + overridden tools resolve by key, unknown keys fall back to the built-in lookup).
export interface ToolsApi {
  symbols: SymbolDef[];
  edgeKinds: EdgeKindDef[];
  categories: SymbolCategory[];
  symbol: (key: string) => SymbolDef;
  edge: (kind: string | undefined) => EdgeKindDef & { arrow?: boolean };
}

function build(symbols: SymbolDef[], edgeKinds: EdgeKindDef[]): ToolsApi {
  const sm = new Map(symbols.map((s) => [s.key, s]));
  const em = new Map(edgeKinds.map((e) => [e.kind as string, e]));
  const known = new Set(SYMBOL_CATEGORIES.map((c) => c.key));
  const extra = [...new Set(symbols.map((s) => s.category).filter((c) => !known.has(c)))].map((c) => ({ key: c, name: c, nameTh: c }));
  return {
    symbols,
    edgeKinds,
    categories: [...SYMBOL_CATEGORIES, ...extra],
    // hidden built-ins still render on old charts (getSymbol fallback)
    symbol: (key) => sm.get(key) ?? getSymbol(key),
    edge: (kind) => em.get(kind ?? "") ?? getEdgeKind(kind as EdgeKindDef["kind"]),
  };
}

const Ctx = createContext<ToolsApi>(build([], EDGE_KINDS));

export function ToolsProvider({ children }: { children: React.ReactNode }) {
  const { symbols, edgeKinds } = useMifcTools();
  const value = useMemo(() => build(symbols, edgeKinds), [symbols, edgeKinds]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTools = () => useContext(Ctx);
