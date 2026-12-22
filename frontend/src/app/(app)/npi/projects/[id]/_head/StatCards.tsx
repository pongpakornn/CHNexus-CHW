"use client";

import { useState } from "react";
import { CountUp, Reveal } from "@/components/motion/Reveal";
import { STAGES, type ProjectKpi } from "@/lib/npi";
import type { Bars } from "./useProject";

export type CardFilter = "done" | "ontime" | "late" | null;
type Group = "sptt" | "prep" | "accuracy";

const GROUPS: { k: Group; label: string }[] = [
  { k: "sptt", label: "SPTT" },
  { k: "prep", label: "PREP" },
  { k: "accuracy", label: "ACCURACY" },
];

const SNAP = "max-sm:w-[78%] max-sm:shrink-0 max-sm:snap-start";
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

function KpiCard({ title, value, total, tone, badge, active, onClick, i, icon, hint }: { title: string; value: number; total?: number; tone: string; badge: [string, string]; active: boolean; onClick: () => void; i: number; icon: React.ReactNode; hint: string }) {
  return (
    <Reveal i={i} className={SNAP}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        title={hint}
        className="group relative flex min-h-[132px] w-full flex-col overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface p-5 text-left shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] transition duration-300 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366f1]"
        style={active ? { borderColor: tint(tone, 70), boxShadow: `0 0 0 1px ${tint(tone, 55)}, 0 18px 40px -22px ${tone}`, background: `linear-gradient(120deg, ${tint(tone, 7)} 0%, var(--surface) 45%, ${tint(tone, 12)} 100%)` } : undefined}
      >
        <div className="flex items-start gap-3.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-[15px] text-white transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-6" style={{ background: `linear-gradient(145deg, ${badge[0]}, ${badge[1]})`, boxShadow: `0 8px 18px -8px ${badge[1]}, inset 0 1px 0 rgb(255 255 255 / .35)` }}>
            {icon}
          </span>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-extrabold uppercase tracking-wide text-[#1f2350]">{title}</div>
            <div className="mt-0.5 text-[34px] font-extrabold leading-tight tabular-nums" style={{ color: tone }}>
              <CountUp value={value} />
              {total != null && <span className="text-[18px] font-bold text-[#6b7090]"> / {total}</span>}
            </div>
          </div>
        </div>
        <div className="mt-auto pt-2 text-[12px] font-semibold" style={{ color: active ? tone : "#6b7090" }}>
          {active ? "FILTER ON - กดอีกครั้งเพื่อล้าง" : "กดเพื่อกรองรายการ"}
        </div>
      </button>
    </Reveal>
  );
}

const ic = { viewBox: "0 0 24 24", className: "size-6", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export function StatCards({ kpi, bars, filter, onFilter, onBar }: { kpi: ProjectKpi; bars: Bars; filter: CardFilter; onFilter: (f: CardFilter) => void; onBar: (g: Group, key: string) => void }) {
  const [group, setGroup] = useState<Group>("sptt");
  const toggle = (f: Exclude<CardFilter, null>) => onFilter(filter === f ? null : f);
  const list: Record<Group, { key: string; label: string; pct: number | null; sub?: string }[]> = {
    sptt: bars.stages.map(s => ({ key: String(s.n), label: `SPTT#${s.n}`, pct: s.pct, sub: STAGES[s.n - 1].sub })),
    prep: bars.prep.map(b => ({ key: b.key, label: b.key, pct: b.pct })),
    accuracy: bars.accuracy.map(b => ({ key: b.key, label: b.key, pct: b.pct })),
  };
  return (
    <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 xl:grid-cols-4">
      <KpiCard i={0} title="TASKS DONE" value={kpi.tasksAccepted} total={kpi.tasksTotal} tone="#2563eb" badge={["#38bdf8", "#2563eb"]} active={filter === "done"} onClick={() => toggle("done")} hint="งานที่หัวหน้าอนุมัติแล้ว / งานทั้งหมด"
        icon={<svg {...ic}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>} />
      <KpiCard i={1} title="ON TIME" value={kpi.onTime} tone="#15803d" badge={["#4ade80", "#15803d"]} active={filter === "ontime"} onClick={() => toggle("ontime")} hint="อนุมัติแล้วและไม่เกินกำหนด"
        icon={<svg {...ic}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2" /></svg>} />
      <KpiCard i={2} title="LATE / AT RISK" value={(kpi.late) + (kpi.atRisk ?? 0)} tone="#e11d48" badge={["#fb7185", "#e11d48"]} active={filter === "late"} onClick={() => toggle("late")} hint="งานที่เลยกำหนด + ใกล้ครบกำหนด และยังไม่อนุมัติ"
        icon={<svg {...ic}><path d="M12 4 3 19h18L12 4Z" /><path d="M12 10v4M12 16.5v.01" /></svg>} />
      <Reveal i={3} className={SNAP}>
        <section aria-label="PROGRESS" className="flex min-h-[132px] flex-col rounded-[22px] border border-[#e2e4f0] bg-surface p-4 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-[#1f2350]">PROGRESS</h2>
            <div role="group" aria-label="PROGRESS GROUP" className="flex gap-1">
              {GROUPS.map(g => (
                <button key={g.k} type="button" aria-pressed={group === g.k} onClick={() => setGroup(g.k)} className={`min-h-[28px] rounded-full px-2.5 text-[11px] font-bold tracking-wide transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366f1] ${group === g.k ? "bg-[#6366f1] text-white" : "bg-[#eef0fb] text-[#3b3f8f] hover:bg-[#e0e3f8]"}`}>
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          {/* all 3 lists stay mounted and stacked: switching only fades (opacity), bars keep their width */}
          <div className="mt-3 grid flex-1">
            {GROUPS.map(g => (
              <ul key={g.k} aria-hidden={group !== g.k} className={`col-start-1 row-start-1 flex flex-col justify-center gap-1.5 transition-opacity duration-300 ${group === g.k ? "opacity-100" : "pointer-events-none opacity-0"}`}>
                {list[g.k].map((b, n) => (
                  <li key={b.key}>
                    <button type="button" tabIndex={group === g.k ? 0 : -1} onClick={() => onBar(g.k, b.key)} title={b.sub ?? b.label} className="flex w-full items-center gap-2 rounded-md text-left focus-visible:outline-2 focus-visible:outline-[#6366f1]">
                      <span className="w-[52px] shrink-0 text-[11px] font-bold text-[#1f2350]">{b.label}</span>
                      <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[#eef0fb]">
                        <span className="si-bar si-w absolute inset-y-0 left-0 rounded-full bg-[#6366f1]" style={{ width: `${Math.min(100, b.pct ?? 0)}%`, "--d": `${n * 60}ms` } as React.CSSProperties} />
                      </span>
                      <span className="w-[42px] shrink-0 text-right text-[11px] font-bold tabular-nums text-[#1f2350]">{b.pct == null ? "-" : `${b.pct}%`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      </Reveal>
    </div>
  );
}
