import { dowOf } from "./pp";

// 🚚 DELIVERY SCHEDULE types + pure helpers (API: /logistics/*)
export type Days = Record<string, number>;
export type LgMeta = { ready: boolean; can: { view: boolean; add: boolean } };
export type LgRow = { customer: string; partNo: string; po: string; order: number | null; sortNo: number; plan: Days; actl: Days; bal: Days; stock: Days };
export type LgData = {
  month: string;
  customers: { name: string; parts: number }[];
  rows: LgRow[];
  lastFile: { fileName: string; importedBy: string; importedDate: string } | null;
};
export type LgPreview = { id: string; file: string; sheets: { name: string; parts: number; exists: boolean }[] };
export type LgHistory = { fileId: number; fileName: string; sheets: number; parts: number; cells: number; importedBy: string; importedDate: string };

export const KINDS = [
  { key: "plan", label: "PLAN" },
  { key: "actl", label: "ACTL" },
  { key: "bal", label: "BAL" },
  { key: "stock", label: "STOCK" },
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

export const fmt = (n: number | undefined) => (n === undefined || n === null ? "" : n.toLocaleString("en-US", { maximumFractionDigits: 1 }));

/** rows -> customers (sorted by name) with parts (sorted by sortNo); optional customer + part filter */
export function groupRows(rows: LgRow[], customer: string, q: string) {
  const s = q.trim().toLowerCase();
  const map = new Map<string, LgRow[]>();
  for (const r of rows) {
    if (customer && r.customer !== customer) continue;
    if (s && !r.partNo.toLowerCase().includes(s)) continue;
    (map.get(r.customer) ?? map.set(r.customer, []).get(r.customer)!).push(r);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, parts]) => ({ name, parts: parts.sort((a, b) => a.sortNo - b.sortNo) }));
}
