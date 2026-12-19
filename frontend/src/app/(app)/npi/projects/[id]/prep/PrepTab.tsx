"use client";

import { useMemo, useState } from "react";
import { LiveReveal, Reveal } from "@/components/motion/Reveal";
import { mergeList } from "@/lib/liveRows";
import { MILESTONES } from "@/lib/npi";
import { NpiSymbol, SymbolLegend } from "../../../_kit/NpiSymbol";
import { useNpiData, useProjectInfo, type PrepData, type PrepItemRow, type PrepPart } from "../../../_kit/npiApi";
import ToolingPanel from "./ToolingPanel";

const fmt = (d: string | null) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "");
const LABEL: Record<string, string> = { DIE: "DIE", JIG: "JIG", CF: "C/F", LAYOUT: "LINE LAYOUT", MAT: "MATERIAL" };
const RANK = { DELAY: 3, AT_RISK: 2, ON_TIME: 1, COMPLETED: 1, NOT_STARTED: 0 } as const;

function Kpi({ label, value, sub, tone, children }: { label: string; value: React.ReactNode; sub?: string; tone?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="text-[12px] font-semibold uppercase tracking-[.04em] text-slate-500">{label}</div>
      <div className={`text-[28px] font-bold leading-tight tabular-nums ${tone ?? "text-slate-900"}`}>{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
      {children}
    </div>
  );
}

const mergePrep = (p: PrepData, n: PrepData) => mergeList(p, n, "parts", (r: PrepPart) => r.npiPartId);
const flashPrep = (p: PrepData, n: PrepData) => n.parts.filter((x) => { const o = p.parts.find((y) => y.npiPartId === x.npiPartId); return o && o !== x; }).map((x) => `p${x.npiPartId}`);

type Col = { m: string; key: string; label: string; group: string; color: string | null };

export default function PrepTab({ projectId }: { projectId: number }) {
  const info = useProjectInfo(projectId);
  const { data, err, reload } = useNpiData<PrepData>(`/npi/projects/${projectId}/prep`, undefined, { merge: mergePrep, flash: flashPrep });
  const [sel, setSel] = useState<{ part: number; m: string } | null>(null);
  const parts = data?.parts;

  // columns = headings of each milestone (taken from the first part that has them), grouped by GroupName -> Label
  const cols = useMemo(() => {
    const out: Col[] = [];
    for (const m of MILESTONES) {
      const items = (parts ?? []).map((p) => p.milestones.find((x) => x.milestone === m)?.items).find((i) => i?.length) ?? [];
      for (const i of [...items].sort((a, b) => a.sortNo - b.sortNo)) out.push({ m, key: i.itemKey, label: i.label ?? LABEL[i.itemKey] ?? i.itemKey, group: i.groupName ?? "", color: i.headColor ?? null });
    }
    return out;
  }, [parts]);
  const spans = (pick: (c: Col) => string) => cols.reduce<{ t: string; n: number; c: Col }[]>((a, c, i) => {
    const t = pick(c), last = a[a.length - 1];
    if (last && i > 0 && last.t === t && pick(cols[i - 1]) === t && cols[i - 1].m === c.m) last.n++; else a.push({ t, n: 1, c });
    return a;
  }, []);

  if (!parts) return err
    ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void reload()}>RETRY</button></div>
    : <div className="grid gap-3" aria-busy><div className="h-20 animate-pulse rounded-xl bg-slate-100" /><div className="h-56 animate-pulse rounded-xl bg-slate-100" /></div>;

  // per part: worst milestone symbol (COMPLETED counts as on-time)
  const worst = parts.map((p) => p.milestones.reduce<keyof typeof RANK>((w, m) => (RANK[m.symbol] > RANK[w] ? m.symbol : w), "NOT_STARTED"));
  const onTime = worst.filter((w) => w === "ON_TIME" || w === "COMPLETED").length;
  const atRisk = worst.filter((w) => w === "AT_RISK").length;
  const delay = worst.filter((w) => w === "DELAY").length;
  const pnDone = parts.filter((p) => p.ready).length;
  const target = info?.kpi.project.targetPrepPn ?? null;
  const pct = Math.min(100, Math.round((pnDone / (target || parts.length || 1)) * 100));
  const selPart = sel ? parts.find((p) => p.npiPartId === sel.part) : undefined;
  const open = (p: PrepPart, m: string) => setSel(sel?.part === p.npiPartId && sel.m === m ? null : { part: p.npiPartId, m });

  const symOf = (it: PrepItemRow | undefined) => {
    const hs = it?.symbols?.find((x) => x.code === it.symbol);
    return <NpiSymbol code={it?.symbol ?? "NOT_STARTED"} shape={hs?.shape} color={hs?.color} />;
  };
  const itemCell = (p: PrepPart, c: Col) => {
    const it = p.milestones.find((x) => x.milestone === c.m)?.items.find((x) => x.itemKey === c.key);
    const on = sel?.part === p.npiPartId && sel.m === c.m;
    return (
      <button onClick={() => open(p, c.m)} aria-expanded={on} aria-label={`${c.m} ${c.label} ${p.partNo}`}
        className={`mx-auto flex min-h-11 min-w-11 flex-col items-center justify-center rounded-lg hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-500 ${on ? "bg-indigo-50" : ""}`}>
        {symOf(it)}<span className="text-[11px] tabular-nums text-slate-500">{it?.result ? it.result.replace("_", " ") : it && it.symbol !== "NOT_STARTED" ? fmt(it.planFinish) : "-"}</span>
      </button>
    );
  };
  const msCell = (p: PrepPart, mn: string) => {
    const m = p.milestones.find((x) => x.milestone === mn);
    const on = sel?.part === p.npiPartId && sel.m === mn;
    return (
      <button onClick={() => open(p, mn)} aria-expanded={on} aria-label={`${mn} ${p.partNo} เปิดรายละเอียด`} className={`mx-auto flex min-h-11 min-w-11 flex-col items-center justify-center rounded-lg hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-500 ${on ? "bg-indigo-50" : ""}`}>
        <NpiSymbol code={m?.symbol ?? "NOT_STARTED"} />
      </button>
    );
  };

  return (
    <LiveReveal>
      <div className="grid gap-4">
        <Reveal i={0}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="PROJECT" value={<span className="block truncate text-lg">{info?.kpi.project.projectName ?? "-"}</span>} sub={info?.kpi.project.modelCode ?? undefined} />
            <div className="col-span-2 md:col-span-1 xl:col-span-2">
              <Kpi label="PRODUCTION PREPARATION" value={<>{pnDone}<span className="text-base font-medium text-slate-500"> / {target ?? parts.length} P/N · {pct}%</span></>}>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="PRODUCTION PREPARATION P/N"><div className="si-bar h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} /></div>
              </Kpi>
            </div>
            <Kpi label="ON-TIME" value={onTime} tone="text-emerald-700" />
            <Kpi label="AT RISK" value={atRisk} tone="text-amber-700" />
            <Kpi label="DELAY" value={delay} tone="text-rose-700" />
          </div>
          <div className="mt-2 text-right text-xs font-semibold text-slate-500">TARGET ≥ {target ?? "-"} P/N</div>
        </Reveal>
        {parts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">ยังไม่มีชิ้นงาน — เพิ่มที่แท็บ PARTS</p>
        ) : (
          <Reveal i={1}>
            <div className="hidden max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white md:block">
              <table className="border-collapse text-[13px]">
                <thead className="sticky top-0 z-10 text-xs uppercase tracking-wide">
                  <tr className="bg-slate-700 text-white">
                    <th rowSpan={3} className="sticky left-0 z-20 min-w-44 bg-slate-700 px-3 py-2 text-left">PART</th>
                    {MILESTONES.map((m) => { const n = cols.filter((c) => c.m === m).length; return n ? <th key={m} colSpan={n} className="border-l border-slate-500 px-2 py-1.5 text-center">{m}</th> : null; })}
                  </tr>
                  <tr className="bg-slate-600 text-white">{spans((c) => c.group).map((g, i) => <th key={i} colSpan={g.n} className="border-l border-slate-500 px-2 py-1 text-center text-[11px] font-semibold">{g.t || "·"}</th>)}</tr>
                  <tr>{cols.map((c) => <th key={c.m + c.key} className="min-w-16 border-l border-white/60 px-1.5 py-1.5 text-center text-[11px] font-bold text-slate-900" style={{ background: c.color ?? "#e2e8f0" }}>{c.label}</th>)}</tr>
                </thead>
                <tbody>
                  {parts.map((p) => (
                    <tr key={p.npiPartId} data-key={`p${p.npiPartId}`} className="border-t border-slate-100">
                      <td className="sticky left-0 z-[1] bg-white px-3 py-1.5"><div className="font-semibold">{p.partNo}</div><div className="text-xs text-slate-500">{p.partName}</div></td>
                      {cols.map((c) => <td key={c.m + c.key} className="px-0.5 py-1">{itemCell(p, c)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 md:hidden">
              {parts.map((p) => (
                <div key={p.npiPartId} data-key={`p${p.npiPartId}`} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-2 font-semibold">{p.partNo} <span className="text-xs font-normal text-slate-500">{p.partName}</span></div>
                  <div className="grid grid-cols-4 gap-1">{MILESTONES.map((m) => <div key={m} className="text-center"><div className="text-[11px] font-bold text-slate-600">{m}</div>{msCell(p, m)}</div>)}</div>
                </div>
              ))}
            </div>
          </Reveal>
        )}
        <SymbolLegend />
        {sel && selPart && <ToolingPanel key={`${sel.part}-${sel.m}`} projectId={projectId} part={selPart} milestone={sel.m} canEdit={!!info?.can.edit} canAdd={!!info?.can.add} onClose={() => setSel(null)} onChanged={() => void reload()} />}
      </div>
    </LiveReveal>
  );
}
