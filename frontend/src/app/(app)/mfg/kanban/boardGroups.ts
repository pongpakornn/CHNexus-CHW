import { deptOf } from "./zoneKey";

// pure helpers of the KANBAN BOARD grouping (BY PRODUCTION PLAN) and the WEEK view (unit tested in boardGroups.test.ts)

/** PRODUCTION PLAN capacity departments, in order (same set as PP_DEPTS in lib/menu.ts) · zone = ZoneCode in Master.ProductionZones */
export const PP_ZONES = [
  { zone: "PRESS1", name: "PRESS 1" },
  { zone: "PRESS2", name: "PRESS 2" },
  { zone: "ASSEMBLY", name: "ASSEMBLY" },
  { zone: "PIPEPART", name: "PIPE PART" },
  { zone: "PIPEASSY", name: "PIPE ASSY" },
  { zone: "PAINTPART", name: "PAINT PART" },
  { zone: "QC", name: "QC" },
] as const;
export const PP_OTHER = "OTHER";

const norm = (s: string) => s.replace(/[-\s]/g, "").toUpperCase();
/** index in PP_ZONES of the department of a zone code (DEPT-GROUP: DEPT compared without dashes / spaces, upper-case; the whole code is tried too) · -1 = OTHER */
export function ppIndex(zone: string): number {
  const d = norm(deptOf(zone));
  const i = PP_ZONES.findIndex((p) => p.zone === d);
  return i >= 0 ? i : PP_ZONES.findIndex((p) => p.zone === norm(zone));
}
export const ppName = (zone: string) => PP_ZONES[ppIndex(zone)]?.name ?? PP_OTHER;

/** rows (lanes) of a zone block: QUEUE (no machine yet), BUFFER points that are not workstations, then the zone's points (FINAL last) */
export const QUEUE = "";
export type Row<T> = { key: string; label: string; tag?: string; cards: T[] };
export function buildRows<T extends { point: string | null }>(z: { points: { code: string; kind: string }[] }, cards: T[]): Row<T>[] {
  const by = new Map<string, T[]>();
  for (const c of cards) by.set(c.point ?? QUEUE, [...(by.get(c.point ?? QUEUE) ?? []), c]);
  const known = new Set(z.points.map((p) => p.code));
  const out: Row<T>[] = [];
  if (by.has(QUEUE)) out.push({ key: QUEUE, label: "QUEUE", tag: "รอเครื่อง", cards: by.get(QUEUE)! });
  for (const k of [...by.keys()].filter((k) => k !== QUEUE && !known.has(k)).sort()) out.push({ key: k, label: k, tag: "BUFFER", cards: by.get(k)! });
  for (const p of [...z.points].sort((a, b) => Number(a.kind === "FINAL") - Number(b.kind === "FINAL") || a.code.localeCompare(b.code)))
    out.push({ key: p.code, label: p.code, tag: p.kind === "FINAL" ? "FINAL" : undefined, cards: by.get(p.code) ?? [] });
  return out;
}

// ---- WEEK (Monday - Sunday), days are yyyy-MM-dd strings (no time zone maths: local noon avoids DST edges)
const at = (day: string) => new Date(`${day}T12:00:00`);
const fmt = (d: Date) => d.toLocaleDateString("sv-SE");
export const addDays = (day: string, n: number) => {
  const d = at(day);
  d.setDate(d.getDate() + n);
  return fmt(d);
};
/** Monday of the week that contains `day` */
export const weekStart = (day: string) => addDays(day, -((at(day).getDay() + 6) % 7));
export const weekDays = (day: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i));

/** day column of a card in the week view: its planned day (none = first day, outside the week = nearest edge) · an open card of an earlier day sits in TODAY (carry-over, like the DAY board) */
export function weekCol(c: { plannedStart: string | null; status: string }, days: string[], today: string): string {
  let d = c.plannedStart?.slice(0, 10) ?? days[0];
  if (c.status !== "DONE" && d < today && days.includes(today)) d = today;
  return d < days[0] ? days[0] : d > days[6] ? days[6] : d;
}

/** SETUP BOARD order inside a cell: estimated finish, then planned start, then card id (earliest first, a missing time goes last) */
type Sortable = { estFinish?: string | null; plannedStart?: string | null; cardId: number };
const tm = (s?: string | null) => (s ? new Date(s).getTime() : Infinity);
export const setupOrder = (a: Sortable, b: Sortable) => (tm(a.estFinish) === tm(b.estFinish) ? 0 : tm(a.estFinish) < tm(b.estFinish) ? -1 : 1) || (tm(a.plannedStart) === tm(b.plannedStart) ? 0 : tm(a.plannedStart) < tm(b.plannedStart) ? -1 : 1) || a.cardId - b.cardId;
