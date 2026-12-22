"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { WofBack } from "../../../../pc/wof/WofBack";
import { PROJECT_STATUS_LABEL, PROJECT_TYPE_LABEL, type Project, type ProjectStatus } from "@/lib/npi";

const STATUS_STYLE: Record<ProjectStatus, { bg: string; fg: string; icon: string }> = {
  PLANNING: { bg: "#e2e8f0", fg: "#334155", icon: "○" },
  IN_PROGRESS: { bg: "#dbeafe", fg: "#1e40af", icon: "◐" },
  COMPLETED: { bg: "#d5f2ea", fg: "#0f5f4c", icon: "●" },
};

const dmy = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "-");

/** phone: one line (name · status · SPTT %) + a chevron that unfolds the details and the KPI cards (children); sm+: everything always shown */
export function ProjectHeader({ p, children }: { p: Project; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [closedLook, setClosedLook] = useState(true);
  const [gone, setGone] = useState(true); // collapsed on phone and the close wipe has finished: out of layout
  const phone = useSyncExternalStore(
    useCallback((cb: () => void) => { const m = window.matchMedia("(max-width: 639px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); }, []),
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false,
  );
  // one mounted node: open = un-hide, then (next frames) clip-path + opacity wipe in; close = wipe out, then hide on transitionend
  useEffect(() => {
    if (!open) return;
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setClosedLook(false)));
    return () => cancelAnimationFrame(r);
  }, [open]);
  const toggle = () => {
    if (open) { setOpen(false); setClosedLook(true); }
    else { setGone(false); setOpen(true); }
  };
  const st = STATUS_STYLE[p.status];
  const shown = p.memberNames.slice(0, 4);
  const more = p.memberNames.length - shown.length;
  return (
    <header className="flex flex-col gap-3">
      <WofBack href="/npi/projects" className="self-start" />
      <button type="button" aria-expanded={open} aria-controls="npi-head-more" onClick={toggle} className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-[#e2e4f0] bg-surface px-3 text-left sm:hidden">
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#1f2350]">{p.projectName}</span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase" style={{ background: st.bg, color: st.fg }}><span aria-hidden>{st.icon}</span>{PROJECT_STATUS_LABEL[p.status].en}</span>
        <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-[#4f46e5]">{p.spttPct.toFixed(1)}%</span>
        <span aria-hidden className={`shrink-0 text-[12px] text-[#6b7090] transition-transform duration-300 ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      <div id="npi-head-more" inert={phone && closedLook} aria-hidden={phone && closedLook} onTransitionEnd={e => { if (e.target === e.currentTarget && closedLook) setGone(true); }} className={`flex flex-col gap-4 transition-[clip-path,opacity] duration-[450ms] ease-[cubic-bezier(.22,1,.36,1)] ${closedLook ? "max-sm:opacity-0 max-sm:[clip-path:inset(0_0_100%_0_round_14px)]" : "[clip-path:inset(0_0_0_0_round_14px)]"} ${gone && closedLook ? "max-sm:hidden" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="truncate max-sm:hidden text-[20px] font-bold text-[#1f2350]" title={p.projectName}>
            {p.projectName}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-wide">
            <span className="rounded-full bg-[#eef0fb] px-2.5 py-1 text-[#3b3f8f]">{p.customerCode} - {p.customerName}</span>
            {p.modelCode && <span className="rounded-full bg-[#eef0fb] px-2.5 py-1 text-[#3b3f8f]">MODEL {p.modelCode}</span>}
            <span className="rounded-full bg-[#f1f5f9] px-2.5 py-1 text-[#334155]">{PROJECT_TYPE_LABEL[p.projectType]}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1" style={{ background: st.bg, color: st.fg }} title={PROJECT_STATUS_LABEL[p.status].th}>
              <span aria-hidden>{st.icon}</span>
              {PROJECT_STATUS_LABEL[p.status].en}
            </span>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12px] sm:grid-cols-3">
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#6b7090]">LEADER</dt>
            <dd className="truncate text-[13px] font-semibold text-[#1f2350]">{p.leaderName}</dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#6b7090]">START - END</dt>
            <dd className="text-[13px] font-semibold tabular-nums text-[#1f2350]">
              {dmy(p.startDate)} - {dmy(p.endDate)}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="font-semibold uppercase tracking-wide text-[#6b7090]">MEMBERS</dt>
            <dd className="flex items-center">
              {shown.map((n, i) => (
                <span key={n + i} title={n} className="-ml-1.5 grid size-7 place-items-center rounded-full border-2 border-white bg-[#6366f1] text-[11px] font-bold text-white first:ml-0">
                  {n.trim().charAt(0)}
                </span>
              ))}
              {more > 0 && <span className="-ml-1.5 grid size-7 place-items-center rounded-full border-2 border-white bg-[#e2e8f0] text-[11px] font-bold text-[#334155]">+{more}</span>}
              {!p.memberNames.length && <span className="text-[13px] text-[#6b7090]">-</span>}
            </dd>
          </div>
        </dl>
      </div>
      {children}
      </div>
    </header>
  );
}
