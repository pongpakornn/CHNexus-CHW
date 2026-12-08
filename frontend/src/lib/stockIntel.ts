import { api } from "./api";

// CIMS › STOCK INTELLIGENCE: types = PLAN-stock-intel.md section 6 (API contract)
export type Status = "HEALTHY" | "LOW" | "CRITICAL" | "OVER" | "NO_CONFIG";
export type Move = "FAST" | "SLOW" | "NON" | "NO_DATA";
export type Coverage = "OK" | "NO_MINMAX" | "NO_OUT_SCANS" | "NO_SCANS";
export type Tab = "health" | "min" | "movement" | "optimization";

export type StockInfo = { stkId: number; code: string; name: string; hasMinMax: boolean; parts: number; scanSince: string | null; inScans: number; outScans: number; coverage: Coverage };
export type PartRow = {
  key: string; stkId: number; stockCode: string; partId: number; partCode: string; partA: string; partB: string | null; partNo: string; partName: string; customer: string | null; imageUrl: string | null;
  qty: number; min: number | null; max: number | null; box: number | null; status: Status;
  inQty: number; outQty: number; lastMoveAt: string | null; daysIdle: number | null; avgDailyOut: number; coverageDays: number | null; move: Move;
  minIncidents: number; minOpenDays: number | null; lastReason: string | null; lastReasonBase: string | null; minMaxDays: number | null; minRecovered: number;
  excessQty: number; reorderQty: number; suggestion: string | null;
};
export type MonthIO = { month: string; inQty: number; outQty: number };
export type IntelData = {
  time: string;
  range: { from: string; to: string; days: number };
  stocks: StockInfo[];
  customers: string[];
  dataSince: string | null;
  rows: PartRow[];
  min: { total: number; ge3Days: number; repeatedParts: number; recovered: number; open: number; avgRecoveryHours: number | null; monthly: { month: string; incidents: number; recovered: number }[]; daily: { day: string; incidents: number; recovered: number }[]; reasons: { reason: string; count: number }[] };
  movement: { monthly: MonthIO[]; daily: { day: string; inQty: number; outQty: number; scans: number }[]; heat: { dow: number; hour: number; n: number }[] };
  // scans of 100,000+ pcs (barcode typed into the qty box): left out of every IN / OUT figure, listed here; the DB is not changed
  suspect: { minQty: number; rows: { at: string; stockCode: string; partCode: string | null; partName: string | null; type: string; qty: number; by: string | null }[] };
};
export type PartDetail = {
  row: PartRow;
  moves: { at: string; type: string; qty: number; balance: number | null; by: string | null; suspect?: boolean }[];
  minHistory: { belowSince: string; resolvedAt: string | null; days: number | null; reason: string | null }[];
};
export type Filters = { from: string; to: string; stocks: number[]; customer: string };
export type Scope = { q: string; wh: number | null; reason: string | null };

const query = (f: Filters) => ({ from: f.from, to: f.to, stocks: f.stocks.join(","), customer: f.customer });
export const fetchIntel = (f: Filters) => api<IntelData>("/stock-intel/data", { query: query(f) });
export const fetchPart = (stkId: number, partId: number, from: string, to: string) => api<PartDetail>(`/stock-intel/part/${stkId}/${partId}`, { query: { from, to } });
// bucket values the API export understands; other tile filters (client-only) export the whole tab
const API_BUCKETS: Record<Tab, string[]> = { health: ["HEALTHY", "LOW", "CRITICAL", "OVER", "NO_CONFIG"], min: ["OPEN", "REPEATED", "GE3", "RECOVERED"], movement: ["IN", "OUT", "FAST", "SLOW", "NON", "NO_DATA"], optimization: ["OVER", "REORDER", "NO_CONFIG", "SUGGEST", "EXCESS"] };
// same rows as the table: search, warehouse chip (= that one stock) and reason chip travel with the export
export const exportQuery = (f: Filters, tab: Tab, bucket: string | null, s: Scope) => ({
  tab, bucket: bucket && API_BUCKETS[tab].includes(bucket) ? bucket : "", ...query(f), stocks: s.wh !== null ? String(s.wh) : f.stocks.join(","), q: s.q, reason: s.reason ?? "",
});

// Bucket = tile / chart-mark filter on the table. Row-level only: month marks cannot filter parts (rows carry no month).
export const BUCKETS: Record<Tab, Record<string, { label: string; test: (r: PartRow) => boolean }>> = {
  health: {
    HEALTHY: { label: "HEALTHY", test: (r) => r.status === "HEALTHY" },
    LOW: { label: "AT MIN", test: (r) => r.status === "LOW" },
    CRITICAL: { label: "UNDER MIN", test: (r) => r.status === "CRITICAL" },
    OVER: { label: "OVER", test: (r) => r.status === "OVER" },
    NO_CONFIG: { label: "NO CONFIG", test: (r) => r.status === "NO_CONFIG" },
  },
  min: {
    ALL: { label: "TOTAL INCIDENTS", test: (r) => r.minIncidents > 0 },
    GE3: { label: "≥ 3 DAYS (PARTS)", test: (r) => (r.minMaxDays ?? 0) >= 3 },
    REPEATED: { label: "REPEATED PARTS", test: (r) => r.minIncidents >= 2 },
    OPEN: { label: "OPEN PARTS", test: (r) => r.minOpenDays !== null },
    RECOVERED: { label: "RECOVERED PARTS", test: (r) => r.minRecovered > 0 },
  },
  movement: {
    IN: { label: "IN QTY", test: (r) => r.inQty > 0 },
    OUT: { label: "OUT QTY", test: (r) => r.outQty > 0 },
    FAST: { label: "FAST", test: (r) => r.move === "FAST" },
    SLOW: { label: "SLOW", test: (r) => r.move === "SLOW" },
    NON: { label: "NON MOVING", test: (r) => r.move === "NON" },
    NO_DATA: { label: "NO DATA", test: (r) => r.move === "NO_DATA" },
  },
  optimization: {
    OVER: { label: "OVERSTOCK", test: (r) => r.status === "OVER" },
    SUGGEST: { label: "SUGGESTIONS", test: (r) => !!r.suggestion },
    EXCESS: { label: "EXCESS QTY", test: (r) => r.excessQty > 0 },
    REORDER: { label: "REORDER", test: (r) => r.reorderQty > 0 },
    NO_CONFIG: { label: "NO CONFIG", test: (r) => r.status === "NO_CONFIG" },
  },
};
export const baseRows = (tab: Tab, rows: PartRow[]) => (tab === "min" ? rows.filter((r) => r.minIncidents > 0) : rows);

// client-side word-AND search over every visible text column
export function matchSearch(r: PartRow, q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${r.partCode} ${r.partA} ${r.partB ?? ""} ${r.partNo} ${r.partName} ${r.stockCode} ${r.customer ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

// นนท์ 2026-11-30: dark green = over MAX (very safe) · green = above MIN · yellow = at MIN · red = under MIN
export const STATUS_COLOR: Record<Status, string> = { HEALTHY: "#22c55e", LOW: "#eab308", CRITICAL: "#ef4444", OVER: "#166534", NO_CONFIG: "#94a3b8" };
export const STATUS_LABEL: Record<Status, string> = { HEALTHY: "HEALTHY", LOW: "AT MIN", CRITICAL: "UNDER MIN", OVER: "OVER MAX", NO_CONFIG: "NO CONFIG" };
export const MOVE_LABEL: Record<Move, string> = { FAST: "FAST", SLOW: "SLOW", NON: "NON MOVING", NO_DATA: "NO DATA" };
export const COVERAGE_TIP: Record<Coverage, string> = {
  OK: "ข้อมูลครบ: มี Min/Max และสแกนเข้า-ออก",
  NO_MINMAX: "คลังนี้ยังไม่ได้ตั้ง Min/Max จึงประเมินสถานะไม่ได้",
  NO_OUT_SCANS: "ยังไม่มีการสแกนออก (OUT) ในช่วงนี้ ข้อมูลการเคลื่อนไหวยังไม่พอ",
  NO_SCANS: "ยังไม่มีการสแกนเลย ข้อมูลการเคลื่อนไหวไม่มี",
};

export const fmtN = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? "-" : v.toLocaleString("en-US", { maximumFractionDigits: d }));
export const fmtDur = (h: number | null | undefined) => {
  if (h === null || h === undefined) return "-";
  const m = Math.round(h * 60);
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h ${m % 60}m`;
};

// part label on cards / table / drawer: WIP parts keep PRODUCT CODE "-" -> show PART B (same rule as store codeOf)
export const partLabel = (r: Pick<PartRow, "partA" | "partB" | "partCode" | "partNo">) => {
  const c = (r.partCode ?? "").trim();
  return r.partA || (!/[A-Za-z0-9]/.test(c) && r.partB ? r.partB : r.partCode) || r.partNo; // "-", "-." ...
};
