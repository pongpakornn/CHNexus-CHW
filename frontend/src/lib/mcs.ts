// MCS (Material & Costing System): types + helpers for api/mcs/* (contract: PLAN-mcs.md, slice 1)
export type McsFamily = { code: string; name: string; materials: number; uses: number };
export type McsSummary = { families: McsFamily[]; can: { edit: boolean; admin: boolean } };
export type McsMaterial = {
  id: number; family: string; partId: number | null; code: string; name: string; spec: string; unit: string;
  stockQty: number | null; stockName: string | null; priceThb: number | null; lotSize: number | null; boxQty: number | null; stockDays: number | null;
  supplier: string; category: string; origin: string; isActive: boolean; uses: number;
};
export type McsUse = { id: number; fgPartId: number; fgCode: string; fgName: string; qtyPerFg: number | null; blankKg: number | null; lengthMm: number | null; lifetimeQty: number | null };
export type McsDetail = Omit<McsMaterial, "uses"> & { uses: McsUse[] };
export type McsSettings = { stockDays: number; workDays: number; bufferDays: number; susRound: number; importVat: number; importFee: number; usdRate: number };

export const FAMILY_COLOR: Record<string, string> = { CPN: "#0369a1", COIL: "#2563eb", PIPE: "#0d9488", SUS: "#7c3aed", SUBCON: "#d97706", FSUP: "#4f46e5", GSUP: "#be185d" };

// which per-FG number a family keeps (GSUP has no rule yet -> qty per FG)
export type UseKey = "qtyPerFg" | "blankKg" | "lengthMm" | "lifetimeQty";
export const USE_COL = (family: string): { key: UseKey; label: string } =>
  family === "COIL" ? { key: "blankKg", label: "BLANK (KG/PC)" } : family === "PIPE" || family === "SUS" ? { key: "lengthMm", label: "LENGTH (MM)" } : family === "FSUP" ? { key: "lifetimeQty", label: "LIFETIME (PCS)" } : { key: "qtyPerFg", label: "QTY / FG" };

export const fmt = (v: number | null | undefined, d = 2) => (v == null ? "-" : v.toLocaleString(undefined, { maximumFractionDigits: d }));
