"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { ACCURACY_STAGES, MILESTONES, type Milestone, type ProjectDetail, type ProjectKpi } from "@/lib/npi";

export interface Bars {
  stages: { n: 1 | 2 | 3 | 4; pct: number }[];
  prep: { key: Milestone; pct: number | null }[]; // null = that fetch failed
  accuracy: { key: string; pct: number | null }[];
}
export interface ProjectData { kpi: ProjectKpi; bars: Bars }

// response shapes of GET projects/{id}/prep and /accuracy (NPI-API.md), only the fields used here
interface PrepRes { parts: { milestones: { milestone: Milestone; items: { progress: number }[] }[] }[] }
interface AccRes { parts: { checks: { stage: string; result: "PASS" | "NOT_PASS" | null }[] }[] }

const avg = (n: number[]) => (n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length) : 0);

function barsOf(kpi: ProjectKpi, prep: PrepRes | null, acc: AccRes | null): Bars {
  const items = (prep?.parts ?? []).flatMap(p => p.milestones);
  const checks = (acc?.parts ?? []).flatMap(p => p.checks);
  return {
    stages: kpi.stages.map(s => ({ n: s.stage, pct: s.pct })),
    prep: MILESTONES.map(key => ({ key, pct: !prep ? null : avg(items.filter(m => m.milestone === key).flatMap(m => m.items.map(i => i.progress))) })),
    accuracy: ACCURACY_STAGES.map(key => {
      const l = checks.filter(c => c.stage === key);
      return { key, pct: !acc ? null : l.length ? Math.round((l.filter(c => c.result === "PASS").length / l.length) * 100) : 0 };
    }),
  };
}

/** loads header + KPIs + bar data; useLive("npi") refetches and keeps the old object when nothing changed (no re-render, no replay) */
export function useProject(id: number) {
  const [data, setData] = useState<ProjectData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const rest = Promise.allSettled([api<PrepRes>(`/npi/projects/${id}/prep`), api<AccRes>(`/npi/projects/${id}/accuracy`)]);
      const d = await api<ProjectDetail>(`/npi/projects/${id}`);
      const [prep, acc] = await rest;
      if (my !== seq.current) return; // stale reply
      const next = { kpi: d.kpi, bars: barsOf(d.kpi, prep.status === "fulfilled" ? prep.value : null, acc.status === "fulfilled" ? acc.value : null) };
      setData(prev => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      setState("ready");
    } catch (e) {
      if (my !== seq.current) return;
      setState(s => (s === "ready" ? s : (e as { status?: number })?.status === 404 ? "missing" : "error")); // keep previous data on a failed refresh
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);
  useLive(["npi"], load);
  return { data, state, reload: load };
}
