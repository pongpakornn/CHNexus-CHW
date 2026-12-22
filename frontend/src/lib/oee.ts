// OEE - Real Time: types + helpers for api/oee/* (contract: PLAN-oee-realtime.md "API contract")
import type { CSSProperties } from "react";
// Backend sends A / P / Q / OEE as fractions (0..1, P up to 1.5). If it ever sends percent, change PCT to 1.
export const PCT = 100;
export const TARGET = 85; // OEE target line (percent)

export type Hourly = { end: string; plan: number; actual: number; brk?: number }; // brk = break minutes in the hour (FiSMaC bk_data)
// target / actual null = FiSMaC keeps them only in its own memory (not in MySQL) · counted = pieces of the W/O we counted since countedFrom (only then)
/** where CT + pcs per stroke behind P come from: NEXUS = MASTER DATA › MACHINE PRODUCTS, FIS = FiSMaC (no master row) */
export type CtSrc = "NEXUS" | "FIS";
export type Job = { order: string; partNo: string; partName: string; ct: number; cavity?: number /* pcs per stroke */; ctSrc?: CtSrc; target: number | null; actual: number | null; start: string | null; counted?: number | null; countedFrom?: string | null; imageUrl?: string | null /* product picture, same-origin, may 404 */ };
export type Shift = { a: number; p: number; q: number; oee: number; runSec: number; plannedSec: number; pcs: number; ng: number };
export type MState = "RUN" | "STOP" | "IDLE";
export type Machine = {
  key: string; name: string; group: number; state: MState; lastCode: number /* PREVIOUS completed state, not the current one */; lastName: string; lastColor?: string; since: string;
  src?: "FISMAC" | "MYSQL" /* FISMAC = state / since / reason live from FiSMaC :7008, since = current state start */; fis?: Fis | null; offline?: boolean /* FiSMaC "Disconnect": state is STOP / IDLE, since = last contact, counts = last values */; upAt?: string | null /* last time FiSMaC heard this machine's box (cycle ~20-25 s) */;
  job: Job | null; operator: string | null; reason?: { code: number; name: string; color?: string } | null; noJob?: boolean; pcsAt?: string | null; shift: Shift; hourly: Hourly[]; timeline?: { from: string; to: string; code: number }[];
};
/** FiSMaC live screen values (port 7008 feed, current shift only) */
export type Fis = {
  code: number; mainStop: string | null; subStop: string | null; technician: string | null; repairStart: string | null;
  totalStopSec: number; stopCount: number; todayPlan: number; realtimePlan: number; planCount: number; shiftActual: number; cavity: number; jobActual: number; target: number; offline?: boolean;
};
export type LiveRes = { now: string; syncAt: string; lagSec: number; feedSec?: number | null /* s since the last good FiSMaC snapshot, null = feed not used */; groups: { id: number; name: string }[]; machines: Machine[]; reasons?: ReasonCount[] };
export type ReasonCount = { code: number; name: string; color?: string; count: number };
export type GroupRes = { reasons?: ReasonCount[]; group: number; from: string; to: string; machines: Machine[] };
export type MachineRes = {
  live?: Machine | null;
  machine: Partial<Machine> & { key: string; name: string };
  kpi: { a: number; p: number; q: number; oee: number; runSec: number; plannedSec: number; totalSec: number; pcs: number; ok: number; ng: number };
  states: { code: number; name: string; color: string; sec: number }[];
  timeline: { from: string; to: string; code: number }[];
  hourly: Hourly[];
  breaks?: { from: string; to: string }[]; // break schedule of this shift
  // W/O running at the end of the shift / now: FiSMaC first, missing fields from the ERP W/O (target, part name) and our first status row (start)
  wo?: { order: string; partNo: string | null; partName: string | null; erpCode: string | null; start: string | null; startBy: "FISMAC" | "OEE" | null; end: string | null; target: number | null; targetBy: "FISMAC" | "ERP" | null; actual?: number | null; ng: number | null; planEnd: string | null; erpStatus: string | null; erpClosed: string | null; imageUrl?: string | null } | null;
  jobs: { order: string; partNo: string; partName: string; ct: number; ctSrc?: CtSrc; target: number; actual: number; ng: number; start: string; end: string | null; pcs?: number; ngShift?: number }[];
  ng: { code: number; name: string; qty: number }[];
};
export type Improve = { level: "group" | "machine" | "job"; key: string; name: string; score: number; oee: number; topLoss: { code: number; name: string; sec: number } | null; ngPct: number; reason: string };
export type DashRes = {
  kpi: { a: number; p: number; q: number; oee: number; pcs: number; ok: number; ng: number; ngPct: number; runSec: number; plannedSec: number; lossSec: number; machines: number };
  trend: { day: string; a: number; p: number; q: number; oee: number; pcs: number; ok: number; ng: number }[];
  byGroup: { group: number; name: string; a: number; p: number; q: number; oee: number; pcs: number; ng: number }[];
  byMachine: { key: string; name: string; group: number; a: number; p: number; q: number; oee: number; pcs: number; ng: number; runSec: number; lossSec: number }[];
  loss: { code: number; name: string; color?: string; sec: number }[];
  byJob: { order: string; partNo: string; partName: string; machine: string; pcs: number; ok: number; ng: number; ngPct: number }[];
  ng: { byCode: { code: number; name: string; qty: number }[]; byMachine: { key: string; name: string; qty: number }[]; byJob: { order: string; partNo: string; qty: number }[]; trend: { day: string; qty: number }[] };
  ok: { byMachine: { key: string; name: string; qty: number }[]; byJob: { order: string; partNo: string; qty: number }[]; byPart: { partNo: string; partName: string; qty: number }[]; trend: { day: string; qty: number }[] };
  improve: Improve[];
  // per-shift view (backend contract 2026-12-17)
  range: { from: string; to: string; shift: ShiftSel; now: boolean };
  shifts: ShiftDef[];
  current: { date: string; shift: ShiftCode };
  byShift: ShiftStat[];
  trendShift: { day: string; shift: ShiftCode; oee: number | null; pcs: number; ng: number }[];
};
export type ShiftCode = "day" | "night";
export type ShiftSel = "all" | ShiftCode;
export type ShiftDef = { code: ShiftCode; name: string; start: string; end: string };
export type ShiftStat = { shift: ShiftCode; name: string; a: number | null; p: number | null; q: number | null; oee: number | null; pcs: number; ok: number; ng: number; ngPct: number; runSec: number; plannedSec: number; lossSec: number; machines: number };
export type DrillRow = { time: string; machine: string; job: string; partNo: string; code: number; name: string; qty: number; sec: number };
export type DrillRes = { rows: DrillRow[] };

// ---------- stop codes (one map; API COLOR_ON is ignored on purpose)
export type StopInfo = { name: string; color: string; ink: string; look?: "hatch" | "dash" };
const S = (name: string, color: string, ink = "#fff", look?: StopInfo["look"]): StopInfo => ({ name, color, ink, look });
// same colors as FiSMaC (stop_map COLOR_ON) so our status bar reads like the FiSMaC screen (นนท์ 2026-12-14)
export const STOP: Record<number, StopInfo> = {
  0: S("RUN", "#00e676", "#06301a"), 1: S("BREAK DOWN", "#ff0000"), 2: S("SET UP", "#ffff00", "#1a1c1e"), 3: S("QUALITY", "#0000ff"), 4: S("PM", "#0080c0"),
  5: S("MATERIAL", "#ff8040", "#1a1c1e"), 6: S("TOOLING", "#ff80ff", "#1a1c1e"), 7: S("METHOD", "#00ffff", "#06303a"),
  15: S("PLAN DOWNTIME", "#8000ff"), 16: S("NO INPUT", "#408080"), 17: S("BREAK TIME", "#bfbfbf", "#1a1c1e", "hatch"), 18: S("POWER OFF", "#e5e7eb", "#1a1c1e", "dash"),
};
export const stopOf = (code: number): StopInfo => STOP[code] ?? S(`CODE ${code}`, "#a1a1aa", "#fff", "dash");
export const stopBg = (code: number): CSSProperties => {
  const s = stopOf(code);
  if (s.look === "hatch") return { backgroundColor: s.color, backgroundImage: "repeating-linear-gradient(135deg, rgb(255 255 255 / .45) 0 3px, transparent 3px 7px)" };
  if (s.look === "dash") return { backgroundColor: s.color, backgroundImage: "repeating-linear-gradient(90deg, rgb(255 255 255 / .5) 0 4px, transparent 4px 8px)" };
  return { backgroundColor: s.color };
};
export const STATE_TH: Record<MState, string> = { RUN: "เดินเครื่อง", STOP: "หยุด", IDLE: "ไม่มีงาน" };
export const stateColor = (m: Pick<Machine, "state">) => (m.state === "RUN" ? STOP[0].color : m.state === "STOP" ? "#c62828" : "#94a3b8");

// ---------- formatting
const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
export const pc = (v: number | null | undefined) => (ok(v) ? v * PCT : 0); // fraction -> percent number
export const pct1 = (v: number | null | undefined) => (ok(v) ? `${(v * PCT).toFixed(1)}%` : "-");
export const nf = (v: number | null | undefined) => (ok(v) ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "-");
const z = (n: number) => String(n).padStart(2, "0");
export const hms = (sec: number | null | undefined) => {
  if (!ok(sec)) return "-";
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 3600)}:${z(Math.floor((s % 3600) / 60))}:${z(s % 60)}`;
};
export const hm = (sec: number | null | undefined) => {
  if (!ok(sec)) return "-";
  const s = Math.max(0, Math.round(sec / 60));
  return `${Math.floor(s / 60)}:${z(s % 60)}`;
};
/** "2026-12-13T08:05:10" -> "08:05" / "08:05:10" (string slice: no time-zone shift) */
export const hhmm = (iso: string | null | undefined) => (iso ? iso.replace("T", " ").slice(11, 16) : "-");
export const hhmmss = (iso: string | null | undefined) => (iso ? iso.replace("T", " ").slice(11, 19) : "-");
export type Tone = "success" | "warning" | "danger";
export const toneOf = (oee: number | null | undefined): Tone => { const v = pc(oee); return v >= 92 ? "success" : v >= 70 ? "warning" : "danger"; };
/** traffic-light colors of MANUFACTURING › PLAN STATUS (Product Efficiency 92-100 / 70-91 / 0-69 %) · fill = lamp, ink = readable text on white */
export const LAMP = { success: { fill: "#0b9e01", ink: "#0b7a01" }, warning: { fill: "#fffb05", ink: "#a16207" }, danger: { fill: "#ff0310", ink: "#d1000c" } } as const;
export const lampOf = (oee: number | null | undefined) => LAMP[toneOf(oee)];
export const TONE_COLOR: Record<Tone, string> = { success: "#0b7a01", warning: "#a16207", danger: "#d1000c" }; // text ink of the PLAN STATUS lamps (LAMP)
export const TONE_MARK: Record<Tone, string> = { success: "▲", warning: "◆", danger: "▼" }; // shape as well as color (✕ read like "times")

// ---------- shift helpers (DAY 08-20 = 1, NIGHT 20-08 = 2)
const ymd = (d: Date) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export function currentShift(now = new Date()): { date: string; shift: 1 | 2 } {
  const h = now.getHours();
  if (h >= 8 && h < 20) return { date: ymd(now), shift: 1 };
  const d = new Date(now);
  if (h < 8) d.setDate(d.getDate() - 1);
  return { date: ymd(d), shift: 2 };
}
export const shiftWindow = (date: string, shift: 1 | 2) => {
  const from = new Date(`${date}T${shift === 1 ? "08" : "20"}:00:00`).getTime();
  return { from, to: from + 12 * 3600_000 };
};

/** structural sharing: returns prev (same reference) for every subtree whose content did not change, so memo rows skip render */
export function stable<T>(prev: T, next: T): T {
  if (prev === next) return prev;
  if (Array.isArray(prev) && Array.isArray(next)) {
    const out = next.map((n, i) => (i < prev.length ? stable(prev[i], n) : n));
    return (out.length === prev.length && out.every((v, i) => v === prev[i]) ? prev : out) as T;
  }
  if (prev && next && typeof prev === "object" && typeof next === "object") {
    const a = prev as Record<string, unknown>, b = next as Record<string, unknown>;
    const ks = Object.keys(b);
    const out: Record<string, unknown> = {};
    for (const k of ks) out[k] = k in a ? stable(a[k], b[k]) : b[k];
    return (ks.length === Object.keys(a).length && ks.every((k) => out[k] === a[k]) ? prev : out) as T;
  }
  return next;
}

// ---------- why a machine is not producing (badge text + stop-code color)
export type Badge = { label: string; color: string; ink: string };
export type RM = Pick<Machine, "state" | "reason" | "noJob" | "offline"> & { fis?: Fis | null };
/** machine box cut off from FiSMaC: its state / counts are the last ones FiSMaC had */
export const isOffline = (m: { offline?: boolean; fis?: { offline?: boolean } | null }) => !!(m.offline || m.fis?.offline);
export const reasonKey = (m: RM) => (m.state === "RUN" ? "" : isOffline(m) ? "offline" : m.reason ? String(m.reason.code) : m.noJob ? "nojob" : "unknown");
export function reasonBadges(m: RM): Badge[] {
  if (m.state === "RUN") return [];
  if (isOffline(m)) return [{ label: "DISCONNECT", color: "#ff0310", ink: "#fff" }];
  const out: Badge[] = [];
  if (m.reason) {
    const s = stopOf(m.reason.code);
    out.push({ label: m.reason.code === 16 && !m.fis?.subStop ? "NO INPUT · รอระบุสาเหตุ" : m.reason.name || s.name, color: s.color, ink: s.ink });
    if (m.fis?.subStop) out.push({ label: m.fis.subStop, color: "#334155", ink: "#fff" });   // FiSMaC Sub Stop Detail (live)
  }
  if (m.noJob) out.push({ label: "ไม่มีงาน (NO W/O)", color: "#64748b", ink: "#fff" });
  if (!out.length) out.push({ label: "ไม่ทราบสาเหตุ", color: "#94a3b8", ink: "#fff" });
  return out;
}
export const reasonLabel = (m: RM) => reasonBadges(m)[0]?.label ?? "";
/** non-RUN machines counted by primary reason (chips) */
export function countReasons(ms: RM[]) {
  const map = new Map<string, Badge & { key: string; count: number }>();
  for (const m of ms) {
    const k = reasonKey(m);
    if (!k) continue;
    const b = reasonBadges(m)[0];
    const c = map.get(k) ?? { ...b, key: k, count: 0 };
    c.count++;
    map.set(k, c);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

// ---------- dashboard shift filter (URL -> API query)
/** no from / to / shift in the URL = NOW (server picks the current production day + shift); dates alone = all shifts */
export function dashFilter(p: { from?: string | null; to?: string | null; shift?: string | null }, todayStr: string) {
  const sh = p.shift === "all" || p.shift === "day" || p.shift === "night" ? p.shift : null;
  if (!p.from && !p.to && !sh) return { now: true as const, shift: "all" as ShiftSel, from: todayStr, to: todayStr, query: { shift: "now" } as Record<string, string> };
  const from = p.from || p.to || todayStr, to = p.to || from, shift: ShiftSel = sh ?? "all";
  return { now: false as const, shift, from, to, query: { from, to, shift } as Record<string, string> };
}
/** "DAY 08:00-20:00" (all shifts = "ALL SHIFTS") */
export const shiftText = (shift: string, shifts: ShiftDef[] | undefined) => {
  const s = shifts?.find((x) => x.code === shift);
  return shift === "all" ? "ALL SHIFTS" : s ? `${shift.toUpperCase()} ${s.start}-${s.end}` : shift.toUpperCase();
};
