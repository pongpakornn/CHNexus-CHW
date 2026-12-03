"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";

// 🏭 MANUFACTURING › PRODUCTION PLANNING SYSTEM - prepared screens (นนท์ 2026-11-30): no data yet, no mock-up rows, nothing saved to the database.
//   One in-memory store shared by DASHBOARD / WORK ORDER / MACHINE DOWNTIME / PLAN STATUS (empty except the default PLAN STATUS set),
//   so the flow plan -> work order -> Dashboard already works in the browser session. Real data later: replace this file with API calls, keep the types.
// shortcut: in-memory empty store, swap for /api/mfg/planning once the DB tables (PLAN-production-planning.md) are approved

export type PlanStatus = { id: number; name: string; color: string; system?: boolean };
export type Machine = { code: string; name: string; dept: string };
export type PartOpt = { partA: string; partNo: string; name: string; kanban: string; kanbanCode: string; secPerItem: number; boxQty: number; apd: number; spd: number; min: number; max: number; related?: string };
export type SetupOption = "NONE" | "SETUP" | "COLOR" | "TRIAL";
export type WorkOrder = {
  id: number;
  machine: string;
  planner: string;
  partA: string;
  relatedPartA?: string;
  qty: number;
  actualQty: number;
  batchNo: string;
  setup: SetupOption;
  setupStart?: string; // ISO local "2026-10-24T16:30"
  setupEnd?: string;
  start: string;
  end: string;
  statusId: number;
  createdBy: string;
  createdAt: string;
};
export type DowntimeType = (typeof DOWNTIME_TYPES)[number];
export type Downtime = { id: number; machine: string; types: DowntimeType[]; begin: string; end: string; createdBy: string; createdAt: string };

export const SETUP_MIN: Record<SetupOption, number> = { NONE: 0, SETUP: 30, COLOR: 50, TRIAL: 0 };
export const SETUP_LABEL: Record<SetupOption, string> = { NONE: "NONE", SETUP: "SETUP REQUIRED", COLOR: "CHANGE COLOR REQUIRED", TRIAL: "PRODUCTION TRIAL" };
export const DOWNTIME_TYPES = ["Machine Maintenance", "Robot Maintenance", "Machine Breakdown", "Tooling Breakdown", "ไม่มีพนักงานเข้าเครื่อง", "No Order", "ไม่มี Packing", "ไม่มี Component", "Production Trial", "New Model Trial"] as const;
/** break windows (production end skips them): 12:00-13:00 and 00:30-01:30 */
export const BREAKS: [number, number][] = [[12 * 60, 13 * 60], [30, 90]];
export const PLANNERS = ["Nonglak", "Nilawan", "Plan01"];

const STATUSES: PlanStatus[] = [
  { id: 1, name: "Product Efficiency 92-100 %", color: "#0b9e01", system: true },
  { id: 2, name: "Product Efficiency 70-91 %", color: "#fffb05", system: true },
  { id: 3, name: "Product Efficiency 0-69 %", color: "#ff0310", system: true },
  { id: 4, name: "Change Mold", color: "#00f2ff" },
  { id: 5, name: "Trial Production", color: "#0009ff" },
  { id: 6, name: "Preventive Maintenance", color: "#dae3dc" },
  { id: 7, name: "Plan Down", color: "#aaaaaa", system: true },
  { id: 8, name: "Mold Setup Waiting", color: "#c96d05" },
  { id: 9, name: "Planning (No Actual)", color: "#e100ff", system: true },
  { id: 10, name: "Draft", color: "#ffa500", system: true },
];

// ---------- time helpers (local time, minute precision)
const pad = (n: number) => String(n).padStart(2, "0");
export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fromIso = (s: string) => new Date(s.length === 16 ? `${s}:00` : s);
export const hm = (s: string) => s.slice(11, 16);
/** production end = start + qty x sec/item, skipping the break windows */
export function productionEnd(start: string, qty: number, secPerItem: number) {
  let left = Math.ceil((qty * secPerItem) / 60); // minutes of work
  const d = fromIso(start);
  let guard = 0;
  while (left > 0 && guard++ < 60 * 24 * 60) {
    const mod = d.getHours() * 60 + d.getMinutes();
    const inBreak = BREAKS.some(([a, b]) => mod >= a && mod < b);
    if (!inBreak) left--;
    d.setMinutes(d.getMinutes() + 1);
  }
  return toIso(d);
}
const overlaps = (a0: string, a1: string, b0: string, b1: string) => a0 < b1 && b0 < a1;
/** Thai message when [start, end) on the machine hits another work order / downtime (skip = the row being edited) */
export function clashOn(machine: string, start: string, end: string, skip?: { wo?: number; dt?: number }) {
  const s = snap();
  const wo = s.orders.find((o) => o.machine === machine && o.id !== skip?.wo && overlaps(start, end, o.setupStart ?? o.start, o.end));
  if (wo) return `ช่วงเวลานี้ทับกับแผนผลิต ${wo.partA} (${hm(wo.setupStart ?? wo.start)}-${hm(wo.end)}) ของเครื่อง ${machine} ไม่สามารถวางแผนทับได้`;
  const dt = s.downtimes.find((x) => x.machine === machine && x.id !== skip?.dt && overlaps(start, end, x.begin, x.end));
  if (dt) return `ช่วงเวลานี้ทับกับ Machine Downtime (${hm(dt.begin)}-${hm(dt.end)}) ของเครื่อง ${machine} ไม่สามารถวางแผนทับได้`;
  return null;
}
let batchSeq = 120100152;
export const nextBatch = () => `26WO0${batchSeq++}`;

// ---------- store
type State = { machines: Machine[]; parts: PartOpt[]; statuses: PlanStatus[]; orders: WorkOrder[]; downtimes: Downtime[] };
let state: State = {
  machines: [], // filled from the database later (ProductionPlan.Machines)
  parts: [], // filled from the database later (ProductionPlan.MachineParts + Nexus.Parts + Kanban.Kanbans)
  statuses: STATUSES, // default PLAN STATUS set (pic 6), editable on the PLAN STATUS page
  orders: [],
  downtimes: [],
};
const subs = new Set<() => void>();
const snap = () => state;
const set = (fn: (s: State) => State) => {
  state = fn(state);
  subs.forEach((f) => f());
};
// machines = Machine Information, press machines only for now (GET /master/machines/plan, นนท์ 2026-12-05) · loaded once on first use
let machinesAsked = false;
const loadMachines = () => {
  if (machinesAsked || typeof window === "undefined") return;
  machinesAsked = true;
  api<{ code: string; group: string; zone: string | null }[]>("/master/machines/plan")
    .then((r) => set((s) => ({ ...s, machines: r.map((m) => ({ code: m.code, name: m.group, dept: m.zone ?? "" })) })))
    .catch(() => setTimeout(() => (machinesAsked = false), 30_000)); // failed: allow one retry after 30 s, never a request per render
};
const subscribe = (f: () => void) => {
  subs.add(f);
  loadMachines();
  return () => {
    subs.delete(f);
  };
};
/** read the whole sample store (re-renders on every change) */
export const usePlanning = () => useSyncExternalStore(subscribe, snap, snap);
const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;

export const planning = {
  part: (partA: string) => state.parts.find((p) => p.partA === partA),
  status: (id: number) => state.statuses.find((s) => s.id === id),
  saveOrder: (o: Omit<WorkOrder, "id" | "createdAt"> & { id?: number }) => {
    const id = o.id ?? nextId(state.orders);
    set((s) => ({ ...s, orders: [...s.orders.filter((x) => x.id !== id), { ...o, id, createdAt: s.orders.find((x) => x.id === id)?.createdAt ?? toIso(new Date()) }] }));
    return id;
  },
  removeOrder: (id: number) => set((s) => ({ ...s, orders: s.orders.filter((x) => x.id !== id) })),
  saveDowntime: (d: Omit<Downtime, "id" | "createdAt"> & { id?: number }) => {
    const id = d.id ?? nextId(state.downtimes);
    set((s) => ({ ...s, downtimes: [...s.downtimes.filter((x) => x.id !== id), { ...d, id, createdAt: s.downtimes.find((x) => x.id === id)?.createdAt ?? toIso(new Date()) }] }));
    return id;
  },
  removeDowntime: (id: number) => set((s) => ({ ...s, downtimes: s.downtimes.filter((x) => x.id !== id) })),
  saveStatus: (st: PlanStatus) => set((s) => ({ ...s, statuses: s.statuses.some((x) => x.id === st.id) ? s.statuses.map((x) => (x.id === st.id ? st : x)) : [...s.statuses, st] })),
  removeStatus: (id: number) => set((s) => ({ ...s, statuses: s.statuses.filter((x) => x.id !== id || x.system) })),
  nextStatusId: () => nextId(state.statuses),
};

// quick self-check of the time rules (runs once in dev; throws = rule broken)
if (process.env.NODE_ENV !== "production") {
  const e = productionEnd("2026-10-24T11:30", 120, 30); // 60 min of work over the 12:00-13:00 break
  if (e !== "2026-10-24T13:30") throw new Error(`productionEnd skips breaks: ${e}`);
}
