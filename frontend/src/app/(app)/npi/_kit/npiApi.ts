"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { getLookups } from "@/lib/npiApi";
import { sameData, useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import type { Lookups, ProblemArea, ProblemStatus, StatusSymbol, SymbolDef, SymbolShape } from "@/lib/npi";

// API shapes of NPI-API.md section "Prep / Accuracy / Parts / Problems" (differ from lib/npi.ts on purpose).
// GET parts returns raw Dapper rows: keys keep SQL casing (PascalCase), unlike every other NPI endpoint
export type PartRow = { NpiPartID: number; ProjectID: number; SortNo: number; PartNo: string; PartName: string | null; PartType: "PIPE" | "BKT" | "OTHER"; PartID: number | null; VolumePerMonth: number | null; ImageFileName: string | null; ModelFileName: string | null };
export type HeadSymbol = { code: StatusSymbol; shape: SymbolShape; color: string };
// label / groupName / hasResult / headColor / symbols arrive once backend-2 adds headings to GET prep (all optional until then)
export type PrepItemRow = { label?: string; groupName?: string; hasResult?: boolean; headColor?: string | null; symbols?: HeadSymbol[]; prepItemId: number; itemKey: string; sortNo: number; planStart: string | null; planFinish: string | null; actualFinish: string | null; progress: number; result: "PASS" | "NOT_PASS" | null; symbol: StatusSymbol };
export type PrepMilestone = { milestone: string; symbol: StatusSymbol; items: PrepItemRow[] };
export type PrepPart = { npiPartId: number; partNo: string; partName: string | null; ready: boolean; milestones: PrepMilestone[] };
export type PrepData = { atRiskDays: number; parts: PrepPart[] };
export type ProblemRow = { problemId: number; area: ProblemArea; npiPartId: number | null; partNo: string | null; taskId: number | null; prepItemId: number | null; title: string; action: string | null; ownerUserId: string | null; ownerName: string | null; dueDate: string | null; status: ProblemStatus; isTopIssue: boolean; isDelay: boolean };
export type FileRow = { fileID: number; npiPartID: number | null; checkID: number | null; kind: string; fileName: string };
export type ProjectInfo = { kpi: { project: { projectName?: string; modelCode?: string | null; targetPrepPn: number | null } }; can: { view: boolean; add: boolean; edit: boolean; approve: boolean; admin: boolean } };

type Query = Record<string, string | number | undefined>;
type Opt<T> = { merge?: (p: T, n: T) => T; flash?: (p: T, n: T) => (string | number)[] };
export const listOpt = <R,>(key: (r: R) => string | number): Opt<R[]> => ({ merge: (p, n) => mergeByKey(p, n, key), flash: (p, n) => changedKeys(p, n, key) });

/** GET + live refetch ("npi"): stale replies ignored, unchanged data keeps its identity, changed rows flash (data-key) */
export function useNpiData<T>(path: string, query?: Query, opt?: Opt<T>) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState(false);
  const cur = useRef<T | null>(null);
  const seq = useRef(0);
  const o = useRef(opt);
  useEffect(() => { o.current = opt; });
  const qk = JSON.stringify(query ?? {});
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const r = await api<T>(path, { query: JSON.parse(qk) });
      if (n !== seq.current) return;
      setErr(false);
      const p = cur.current;
      const next = p && o.current?.merge ? o.current.merge(p, r) : r;
      if (next === p) return;
      cur.current = next;
      setData(next);
      if (p && o.current?.flash) flashKeys(o.current.flash(p, next));
    } catch {
      if (n === seq.current) setErr(true);
    }
  }, [path, qk]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]); // deferred so the effect body sets no state
  useLive(["npi"], load);
  return { data, err, reload: load };
}

export const useProjectInfo = (projectId: number) => useNpiData<ProjectInfo>(`/npi/projects/${projectId}`).data;

export const msg = (e: unknown) => (e instanceof ApiError ? e.message : "ทำรายการไม่สำเร็จ");

export const problemBody = (p: ProblemRow, patch: Partial<ProblemRow> = {}) => {
  const m = { ...p, ...patch };
  return { area: m.area, npiPartId: m.npiPartId, taskId: m.taskId, prepItemId: m.prepItemId, title: m.title, action: m.action, ownerUserId: m.ownerUserId, dueDate: m.dueDate?.slice(0, 10) ?? null, status: m.status, isTopIssue: m.isTopIssue };
};

// file GET as blob (X-Frame-Options DENY), cached per fileID (files are immutable)
const blobs = new Map<number, Promise<string>>();
export function fileBlobUrl(id: number): Promise<string> {
  let p = blobs.get(id);
  if (!p) {
    p = fetch(`/api/npi/files/${id}`, { credentials: "same-origin" }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => URL.createObjectURL(b));
    p.catch(() => blobs.delete(id));
    blobs.set(id, p);
  }
  return p;
}
export function useBlobUrl(id: number | null | undefined) {
  const [s, setS] = useState<{ id: number; url: string } | null>(null);
  useEffect(() => {
    if (id == null) return;
    let dead = false;
    fileBlobUrl(id).then((url) => { if (!dead) setS({ id, url }); }).catch(() => undefined);
    return () => { dead = true; };
  }, [id]);
  return id != null && s?.id === id ? s.url : null;
}

// lookups (users, symbols, responders) via lib/npiApi getLookups (shared cache); a live "npi" event refetches (force) and swaps in place, old value stays meanwhile
export function useLookups(): Lookups | null {
  const [s, setS] = useState<Lookups | null>(null);
  const last = useRef("");
  const dead = useRef(false);
  const load = useCallback((force: boolean) => getLookups(force).then((x) => { if (!dead.current && !sameData(last, x)) setS(x); }).catch(() => undefined), []);
  useEffect(() => { dead.current = false; void load(false); return () => { dead.current = true; }; }, [load]);
  useLive(["npi"], () => load(true));
  return s;
}
export const useSymbols = (): SymbolDef[] | null => useLookups()?.symbols ?? null;
