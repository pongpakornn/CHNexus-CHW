"use client";

import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";
import { NpiSymbol, SymbolLegend } from "../_kit/NpiSymbol";
import {
  SYMBOL_LABEL, TASK_STATUS_LABEL, isLate,
  type AccuracyCheck, type Milestone, type Part, type StatusSymbol, type Task,
} from "@/lib/npi";
import { TH } from "../../cims/stock-intel/IntelPanel";
import { NoData } from "../../cims/stock-intel/IntelCharts";
import { loadCardImage, partAccuracy, type Model, type PrepRow } from "./data";

export const Sym = ({ code, size = 18 }: { code: StatusSymbol; size?: number }) => <NpiSymbol code={code} size={size} />;
export { SymbolLegend };

const BLOBS = new Map<number, string>();
/** image from GET files/{id} fetched as a blob (the API sends X-Frame-Options DENY, cookie auth); cached for the session */
function BlobImg({ fileId, alt, className }: { fileId: number; alt: string; className: string }) {
  const [src, setSrc] = useState<string | null>(BLOBS.get(fileId) ?? null);
  useEffect(() => {
    if (BLOBS.has(fileId)) return;
    let on = true;
    fetch(`/api/npi/files/${fileId}`, { credentials: "same-origin" })
      .then(r => (r.ok ? r.blob() : Promise.reject()))
      .then(b => { const u = URL.createObjectURL(b); BLOBS.set(fileId, u); if (on) setSrc(u); })
      .catch(() => {});
    return () => { on = false; };
  }, [fileId]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} loading="lazy" draggable={false} className={className} /> : null;
}

/** loads the card image only once the card is near the screen */
function CardImage({ projectID }: { projectID: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [fid, setFid] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let on = true;
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      io.disconnect();
      void loadCardImage(projectID).then(f => on && setFid(f));
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => { on = false; io.disconnect(); };
  }, [projectID]);
  return (
    <div ref={box} className="absolute inset-0">
      {/* banner stays underneath until the part image arrives */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/npi/npi-banner.webp" alt="" loading="lazy" draggable={false} className="size-full object-cover" />
      {fid && <div className="absolute inset-0 bg-[#eef1f8]"><BlobImg fileId={fid} alt="" className="size-full object-contain transition-transform duration-500 group-hover:scale-105" /></div>}
    </div>
  );
}

const tone = (v: number, target: number) => (v >= target ? "#16a34a" : v >= target * 0.6 ? "#eab308" : "#ef4444");

/** model / project card in the strip: image, SPTT %, prep symbol, NG count */
export const ModelCard = memo(function ModelCard({ k, active, onPick }: { k: Model; active: boolean; onPick: (id: number) => void }) {
  const p = k.project;
  const sym = k.sym;
  const c = tone(p.spttPct, p.targetSpttPct);
  return (
    <button
      type="button"
      onClick={() => onPick(p.projectID)}
      aria-pressed={active}
      className={`group relative flex w-[232px] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] border bg-surface text-left transition-[translate,box-shadow,border-color] duration-300 hover:-translate-y-0.5 ${active ? "border-[#7c3aed] shadow-[0_0_0_1px_#7c3aed,0_20px_40px_-22px_#7c3aed]" : "border-[#e2e4f0] shadow-[0_12px_30px_-22px_rgb(40_45_110/0.4)]"}`}
    >
      <div className="relative h-24 overflow-hidden bg-[#eef1f8]">
        <CardImage projectID={p.projectID} />
        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#1f2350]">{p.modelCode ?? "-"}</span>
        <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white/90"><Sym code={sym} size={16} /></span>
      </div>
      <div className="grid gap-2 p-3">
        <div className="truncate text-[13px] font-extrabold text-[#1f2350]">{p.projectName}</div>
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">SPTT</div>
            <div className="text-2xl font-extrabold leading-none tabular-nums" style={{ color: c }}>{p.spttPct.toFixed(1)}<span className="text-sm">%</span></div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${k.accuracyNg > 0 ? "bg-[#fdecec] text-[#b91c1c]" : "bg-[#e8f8ee] text-[#166534]"}`}>NG {k.accuracyNg}</span>
        </div>
        <span className="relative h-1.5 overflow-hidden rounded-full bg-[#eef1f8]">
          <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, p.spttPct)}%`, background: c }} />
          <span className="absolute inset-y-0 w-0.5 bg-[#1f2350]" style={{ left: `${p.targetSpttPct}%` }} title={`TARGET ${p.targetSpttPct}%`} />
        </span>
      </div>
    </button>
  );
});

const PART_PILL = { PASS: "bg-[#e8f8ee] text-[#166534]", NG: "bg-[#fdecec] text-[#b91c1c]", WAITING: "bg-[#f1f4f9] text-[#475569]" } as const;

export const PartCards = memo(function PartCards({ parts, acc, projectID, imageOf }: { parts: Part[]; acc: AccuracyCheck[]; projectID: number; imageOf: Record<number, number> }) {
  if (!parts.length) return <NoData text="ยังไม่มีชิ้นงาน" />;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
      {parts.map(p => {
        const r = partAccuracy(acc.filter(c => c.npiPartID === p.npiPartID));
        const fid = imageOf[p.npiPartID];
        return (
          <Link key={p.npiPartID} href={`/npi/projects/${projectID}?tab=parts`} className="group grid gap-2 rounded-2xl border border-[#e2e4f0] bg-surface p-2.5 transition-[translate,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-20px_rgb(37_99_235/0.5)]">
            <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-[#f3f6fd] text-[11px] font-extrabold uppercase tracking-wide text-[#8a94b8]">
              {fid ? <BlobImg fileId={fid} alt={p.partNo} className="size-full object-contain transition-transform duration-500 group-hover:scale-105" /> : p.partType}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-ink">{p.partNo}</div>
              <div className="truncate text-[11px] font-semibold text-ink-soft">{p.partName ?? "-"}</div>
            </div>
            <span className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-extrabold ${PART_PILL[r]}`}>{r === "WAITING" ? "WAITING" : r === "PASS" ? "ACCURACY OK" : "ACCURACY NG"}</span>
          </Link>
        );
      })}
    </div>
  );
});

/** DEPT x STAGE heat grid of open tasks; click a cell = filter the table */
export const DeptHeat = memo(function DeptHeat({ tasks, depts, active, onPick }: { tasks: Task[]; depts: string[]; active: { dept?: string; stage?: number }; onPick: (dept: string, stage: number) => void }) {
  const n = (d: string, s: number) => tasks.filter(t => t.stage === s && t.status !== "ACCEPTED" && (t.depts ?? "").split(",").includes(d)).length;
  const max = Math.max(1, ...depts.flatMap(d => [1, 2, 3, 4].map(s => n(d, s))));
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[320px] grid-cols-[3.2rem_repeat(4,minmax(0,1fr))] gap-1 text-[11px] font-bold text-ink-soft">
        <span />
        {[1, 2, 3, 4].map(s => <span key={s} className="text-center font-extrabold text-[#1f2350]">SPTT#{s}</span>)}
        {depts.map(d => (
          <div key={d} className="contents">
            <span className="self-center font-extrabold text-ink">{d}</span>
            {[1, 2, 3, 4].map(s => {
              const v = n(d, s);
              const on = active.dept === d && active.stage === s;
              return (
                <button key={s} type="button" disabled={!v} onClick={() => onPick(d, s)} aria-pressed={on} aria-label={`${d} SPTT#${s} ${v} open`}
                  className={`h-7 rounded-md text-xs font-extrabold tabular-nums transition-[filter,box-shadow] duration-200 enabled:hover:brightness-110 ${on ? "ring-2 ring-[#1f2350]" : ""}`}
                  style={{ background: v ? `color-mix(in srgb, #7c3aed ${Math.round(16 + (v / max) * 84)}%, #eef1f8)` : "#f6f7fb", color: v && v / max > 0.45 ? "#fff" : "#4b5b8f" }}>
                  {v || ""}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
});

const MILESTONES: Milestone[] = ["TOOLING", "CV", "SKK", "1A", "MPT", "QCS", "SOP"];

/** part x milestone symbols (worst item of the milestone); link into the project PREP tab */
export const PrepGrid = memo(function PrepGrid({ parts, prep }: { parts: Part[]; prep: PrepRow[] }) {
  if (!parts.length) return <NoData text="ยังไม่มีชิ้นงาน" />;
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[440px] gap-1 text-[11px] font-bold" style={{ gridTemplateColumns: `minmax(7rem,1.6fr) repeat(${MILESTONES.length},minmax(0,1fr))` }}>
        <span />
        {MILESTONES.map(m => <span key={m} className="text-center font-extrabold uppercase text-[#1f2350]">{m}</span>)}
        {parts.map(p => (
          <div key={p.npiPartID} className="contents">
            <span className="self-center truncate font-extrabold text-ink">{p.partNo}</span>
            {MILESTONES.map(m => {
              const it = prep.filter(i => i.npiPartID === p.npiPartID && i.milestone === m);
              const s: StatusSymbol = it.length ? worst(it.map(i => i.symbol)) : "NOT_STARTED";
              return (
                <Link key={m} href={`/npi/projects/${p.projectID}?tab=prep`} className="grid h-8 place-items-center rounded-lg bg-[#f6f7fb] transition-colors duration-200 hover:bg-[#eaf0fd]" title={`${m}: ${SYMBOL_LABEL[s].en}`}>
                  <Sym code={s} />
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
});
const WORST: StatusSymbol[] = ["DELAY", "AT_RISK", "NOT_STARTED", "ON_TIME", "COMPLETED"];
const worst = (l: StatusSymbol[]) => l.reduce((a, b) => (WORST.indexOf(b) < WORST.indexOf(a) ? b : a));

/** accuracy per part: actual bar vs target tick */
export const AccBullets = memo(function AccBullets({ parts, acc }: { parts: Part[]; acc: AccuracyCheck[] }) {
  const rows = parts.map(p => {
    const c = acc.filter(x => x.npiPartID === p.npiPartID && x.actualPct != null).at(-1);
    return { p, actual: c?.actualPct ?? null, target: c?.targetPct ?? 90, stage: c?.stage };
  });
  if (!rows.length) return <NoData text="ยังไม่มีชิ้นงาน" />;
  return (
    <ul className="grid gap-2.5">
      {rows.map(({ p, actual, target, stage }) => {
        const ok = actual != null && actual >= target;
        const col = actual == null ? "#94a3b8" : ok ? "#16a34a" : "#ef4444";
        return (
          <li key={p.npiPartID} className="grid grid-cols-[minmax(70px,30%)_1fr_auto] items-center gap-3 text-xs font-bold">
            <span className="truncate font-extrabold text-ink" title={p.partNo}>{p.partNo}</span>
            <span className="relative h-3.5 rounded-md bg-[#f3f4fa]">
              <span className="absolute inset-y-0 left-0 rounded-md transition-[width] duration-700" style={{ width: `${Math.min(100, actual ?? 0)}%`, background: col }} />
              <span className="absolute -inset-y-0.5 w-[3px] rounded bg-[#1f2350]" style={{ left: `${target}%` }} title={`TARGET ${target}%`} />
            </span>
            <span className="min-w-20 text-right tabular-nums text-ink">{actual == null ? "WAITING" : `${actual}%`} <span className="text-ink-soft">/ {target}%{stage ? ` ${stage}` : ""}</span></span>
          </li>
        );
      })}
    </ul>
  );
});

const fmtD = (d: string | null) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "-");
const dueOf = (t: Task) => t.reviseDate ?? t.finishDate;

/** compact clickable task list (DUE / LATE) */
export const TaskList = memo(function TaskList({ tasks, empty, projectID }: { tasks: Task[]; empty: string; projectID: number }) {
  if (!tasks.length) return <NoData text={empty} />;
  return (
    <ul className="grid max-h-[320px] gap-1.5 overflow-auto pr-1">
      {tasks.map(t => (
        <li key={t.taskID}>
          <Link href={`/npi/projects/${projectID}?tab=sptt&task=${t.taskID}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl px-2.5 py-2 text-xs transition-colors duration-200 hover:bg-[#f3f6fd]">
            <span className="rounded-md bg-[#eef1f8] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1f2350]">#{t.stage}</span>
            <span className="min-w-0"><span className="block truncate font-extrabold text-ink">{t.taskTitle}</span><span className="block truncate text-[11px] font-semibold text-ink-soft">{t.depts} · {t.responseName ?? "-"}</span></span>
            <span className={`text-right font-extrabold tabular-nums ${isLate(t) ? "text-[#dc2626]" : "text-ink"}`}>{fmtD(dueOf(t))}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
});

const ST_PILL: Record<Task["status"], string> = { NOT_STARTED: "bg-[#f1f4f9] text-[#475569]", IN_PROGRESS: "bg-[#e8f0fe] text-[#1e3a8a]", SUBMITTED: "bg-[#fef9db] text-[#713f12]", ACCEPTED: "bg-[#e8f8ee] text-[#166534]", REJECTED: "bg-[#fdecec] text-[#b91c1c]" };

/** filtered task table; phone = cards */
export const TaskTable = memo(function TaskTable({ tasks, projectID }: { tasks: Task[]; projectID: number }) {
  if (!tasks.length) return <NoData text="ไม่พบงานตามตัวกรอง" />;
  const shown = tasks.slice(0, 200);
  return (
    <>
      <div className="hidden max-h-[480px] overflow-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead><tr>{["SPTT", "TASK", "DEPT", "RESPONSE", "DUE", "STATUS", "%"].map(h => <th key={h} className={`${TH} text-left`}>{h}</th>)}</tr></thead>
          <tbody>
            {shown.map(t => (
              <tr key={t.taskID} className="border-b border-[#eef0f7] transition-colors hover:bg-[#f7f9ff]">
                <td className="px-3 py-2 font-extrabold text-[#1f2350]">#{t.stage}</td>
                <td className="max-w-[360px] px-3 py-2"><Link href={`/npi/projects/${projectID}?tab=sptt&task=${t.taskID}`} className="line-clamp-2 font-semibold text-ink hover:text-[#7c3aed]">{t.taskTitle}</Link></td>
                <td className="px-3 py-2 text-xs font-bold text-ink-soft">{t.depts}</td>
                <td className="px-3 py-2 text-xs font-semibold">{t.responseName ?? "-"}</td>
                <td className={`px-3 py-2 text-xs font-extrabold tabular-nums ${isLate(t) ? "text-[#dc2626]" : ""}`}>{fmtD(dueOf(t))}</td>
                <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ST_PILL[t.status]}`}>{TASK_STATUS_LABEL[t.status].en}</span></td>
                <td className="px-3 py-2 text-xs font-extrabold tabular-nums">{t.progress}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-2 md:hidden">
        {shown.map(t => (
          <li key={t.taskID} className="rounded-xl border border-[#e2e4f0] p-3">
            <Link href={`/npi/projects/${projectID}?tab=sptt&task=${t.taskID}`} className="block text-sm font-extrabold text-ink">{t.taskTitle}</Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-bold text-ink-soft">
              <span>#{t.stage}</span><span>{t.depts}</span><span className={isLate(t) ? "text-[#dc2626]" : ""}>DUE {fmtD(dueOf(t))}</span>
              <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ST_PILL[t.status]}`}>{TASK_STATUS_LABEL[t.status].en}</span>
            </div>
          </li>
        ))}
      </ul>
      {tasks.length > shown.length && <div className="pt-2 text-center text-xs font-semibold text-ink-soft">แสดง {shown.length} จาก {tasks.length} งาน - กรองเพิ่มเพื่อดูที่เหลือ</div>}
    </>
  );
});
