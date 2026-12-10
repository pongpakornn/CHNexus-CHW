import { dowOf } from "./pp";

// 🚚 DELIVERY SCHEDULE types + pure helpers (API: /logistics/*)
export type Days = Record<string, number>;
export type LgMeta = { ready: boolean; can: { view: boolean; add: boolean } };
export type LgLastFile = { fileName: string; importedBy: string; importedDate: string } | null;
export type LgCard = { customer: string; name: string; parts: number; plan: number; actl: number; updatedAt: string | null };
export type LgCards = { month: string; customers: LgCard[]; lastFile: LgLastFile };
/** one selected part of a customer (LG.DsItems) + this month's cells */
export type LgRow = {
  itemId: number;
  partId: number | null;
  partNo: string;
  partName: string;
  partCode: string;
  partA: string;
  partB: string;
  packSize: string | null;
  imageUrl: string | null;
  po: string;
  order: number | null;
  sortNo: number;
  matched: boolean;
  plan: Days;
  actl: Days;
  bal: Days;
  stock: Days;
};
export type LgCustomer = { month: string; customer: string; name: string; rows: LgRow[]; lastFile: LgLastFile };
export type LgPart = { partId: number; partCode: string; partA: string | null; partB: string | null; partNo: string; partName: string; packSize: string | number | null; imageUrl: string | null; customer?: string };
export type LgHistory = { fileId: number; fileName: string; sheets: string; parts: number; cells: number; importedBy: string; importedDate: string };

export const KINDS = [
  { key: "plan", label: "PLAN", api: "PLAN" },
  { key: "actl", label: "ACTL", api: "ACTL" },
  { key: "bal", label: "BAL", api: "BAL" },
  { key: "stock", label: "STOCK", api: "STOCK" },
] as const;
export type Kind = (typeof KINDS)[number]["key"];

export const daysOfMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => i + 1);
};
export const isWeekend = (month: string, day: number) => [0, 6].includes(dowOf(month, day));

/** TOTAL column: PLAN / ACTL = sum of days; BAL / STOCK are running balances = last filled day. */
export function totalOf(kind: Kind, d: Days): number {
  const ks = Object.keys(d).map(Number).sort((a, b) => a - b);
  if (ks.length === 0) return 0;
  return kind === "plan" || kind === "actl" ? ks.reduce((s, k) => s + (d[String(k)] || 0), 0) : d[String(ks[ks.length - 1])] || 0;
}

export const fmt = (n: number | undefined | null) => (n === undefined || n === null ? "" : n.toLocaleString("en-US", { maximumFractionDigits: 2 }));

/** Parse a typed cell: "" = null (clear), invalid = undefined (reject). PLAN / ACTL must be >= 0, BAL / STOCK may be negative. */
export function parseCell(kind: Kind, s: string): number | null | undefined {
  const t = s.trim().replace(/,/g, "");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || Math.abs(n) > 999_999_999) return undefined;
  return n < 0 && (kind === "plan" || kind === "actl") ? undefined : Math.round(n * 100) / 100;
}

/** landing search: word-split AND over customer code + name */
export function filterCards(cards: LgCard[], q: string): LgCard[] {
  const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return w.length === 0 ? cards : cards.filter((c) => w.every((x) => `${c.customer} ${c.name}`.toLowerCase().includes(x)));
}

/** customer page search: word-split AND over part no / name / codes */
export function filterRows(rows: LgRow[], q: string): LgRow[] {
  const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return w.length === 0 ? rows : rows.filter((r) => w.every((x) => `${r.partNo} ${r.partName} ${r.partCode} ${r.partA} ${r.partB}`.toLowerCase().includes(x)));
}

/** apply one typed cell to a row (null = cleared) without touching the other rows */
export function withCell(rows: LgRow[], itemId: number, kind: Kind, day: number, qty: number | null): LgRow[] {
  return rows.map((r) => {
    if (r.itemId !== itemId) return r;
    const d = { ...r[kind] };
    if (qty === null) delete d[String(day)];
    else d[String(day)] = qty;
    return { ...r, [kind]: d };
  });
}
