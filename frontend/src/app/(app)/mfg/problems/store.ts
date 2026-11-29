"use client";

import { useSyncExternalStore } from "react";

// 🏭 MANUFACTURING › PROBLEM CHECKLIST - prepared screen (นนท์ 2026-11-30): starts empty, no mock-up rows, nothing saved to the database.
// shortcut: in-memory, swap for an API when the DB table is approved

export type Problem = { id: number; type: string; name: string; active: boolean; updatedAt: string; updatedBy: string };

const pad = (n: number) => String(n).padStart(2, "0");
/** ISO local "YYYY-MM-DDTHH:mm" */
const nowIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** "2026-11-30T14:05" -> "30/11/2026 14:05" */
export const fmtUpdated = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}`;

let rows: Problem[] = [];
const subs = new Set<() => void>();
const snap = () => rows;
const set = (next: Problem[]) => {
  rows = next;
  subs.forEach((f) => f());
};
export const useProblems = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), snap, snap);

/** true when another row of the same type already has this name (case-insensitive) */
export const isDuplicate = (type: string, name: string, skipId?: number) => rows.some((r) => r.id !== skipId && r.type.trim().toLowerCase() === type.trim().toLowerCase() && r.name.trim().toLowerCase() === name.trim().toLowerCase());

export const problems = {
  /** create (no id) or update; UPDATE DATE is always now */
  save: (p: { id?: number; type: string; name: string; active: boolean; updatedBy: string }) => {
    const id = p.id ?? rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const row: Problem = { id, type: p.type.trim(), name: p.name.trim(), active: p.active, updatedAt: nowIso(), updatedBy: p.updatedBy };
    set(rows.some((r) => r.id === id) ? rows.map((r) => (r.id === id ? row : r)) : [...rows, row]);
  },
  remove: (id: number) => set(rows.filter((r) => r.id !== id)),
  toggle: (id: number, updatedBy: string) => set(rows.map((r) => (r.id === id ? { ...r, active: !r.active, updatedAt: nowIso(), updatedBy } : r))),
};
