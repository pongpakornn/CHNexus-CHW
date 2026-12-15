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

// ---- slice 2 v2: reports + dashboard (contract: PLAN-mcs.md "Slice 2 v2") ----
export type McsStatus = "SHORT" | "ORDER" | "OK" | "NODATA";
export type McsCell = { month: string; need: number | null; receive: number | null; remain: number | null; order: number | null; value: number | null };
export type McsFg = { fgPartId: number | null; fgCode: string | null; fgName: string | null; factor: number | null; qty: (number | null)[] };
export type McsReportRow = {
  id: number; code: string; name: string; spec: string; unit: string; priceThb: number | null; priceUsd: number | null; priceSource: "MANUAL" | "PO" | "STD" | null;
  stock: number | null; lot: number | null; openPo: number | null; status: McsStatus; orderBy: string | null; note: string; cells: McsCell[]; fgs: McsFg[];
};
export type McsReport = {
  family: string; from: string; months: string[]; asOf: string; stockSource: "ERP" | "NEXUS"; rows: McsReportRow[];
  totals: { month: string; needValue: number | null; receiveValue: number | null; orderValue: number | null }[]; coverage: string[];
};
export type McsRecommend = { family: string; id: number; code: string; name: string; unit: string; stock: number | null; remain: number; orderQty: number; orderValue: number | null; orderBy: string | null; status: McsStatus; reason: string };
export type McsDashboard = {
  asOf: string; lastSync: string | null;
  kpis: { materials: number; short: number; toOrder: number; orderValue: number; openPoValue: number };
  families: { family: string; materials: number; short: number; toOrder: number; needValue: number; orderValue: number }[];
  byMonth: { month: string; family: string; needValue: number; receiveValue: number; orderValue: number }[];
  recommend: McsRecommend[]; coverage: string[];
};

// route slug = lower-case family code
export const FAMILY_PAGES: Record<string, { code: string; title: string; sub: string; icon: string }> = {
  cpn: { code: "CPN", title: "COMPONENT PART", sub: "ชิ้นส่วนสั่งซื้อ", icon: "/icons/spareparts.png" },
  coil: { code: "COIL", title: "STEEL COIL / SHEET", sub: "เหล็กคอยล์ / แผ่น", icon: "/icons/Capacity.png" },
  pipe: { code: "PIPE", title: "STEEL PIPE", sub: "ท่อเหล็ก", icon: "/icons/PalletStack.png" },
  sus: { code: "SUS", title: "STAINLESS", sub: "สแตนเลส", icon: "/icons/PalletControl.png" },
  subcon: { code: "SUBCON", title: "SUBCONTRACT", sub: "งานจ้างทำ", icon: "/icons/Supplier.png" },
  fsup: { code: "FSUP", title: "FACTORY SUPPLIES (A3)", sub: "วัสดุสิ้นเปลืองโรงงาน", icon: "/icons/InventoryRegistration.png" },
  gsup: { code: "GSUP", title: "GENERAL SUPPLIES (A4)", sub: "วัสดุสิ้นเปลืองทั่วไป", icon: "/icons/StoreWarehouse.png" },
};
export const NO_REPORT = "ยังไม่มีข้อมูลรายงาน";
// 404 from the (new) report endpoints = not built / no data yet
export const mcsErr = (e: unknown) => ((e as { status?: number }).status === 404 ? NO_REPORT : (e as Error).message);
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const mLabel = (m: string) => `${MON[Number(m.slice(5, 7)) - 1] ?? m} ${m.slice(2, 4)}`;
export const STATUS_TONE: Record<McsStatus, { c: string; bg: string; l: string }> = {
  SHORT: { c: "#b91c1c", bg: "#fee2e2", l: "SHORT" },
  ORDER: { c: "#b45309", bg: "#fef3c7", l: "ORDER" },
  OK: { c: "#047857", bg: "#d1fae5", l: "OK" },
  NODATA: { c: "#52525b", bg: "#f4f4f5", l: "NO DATA" },
};
export type McsErpStatus = { lastRun: string | null; lastAttempt: string | null; lastError: string | null; running: boolean };
