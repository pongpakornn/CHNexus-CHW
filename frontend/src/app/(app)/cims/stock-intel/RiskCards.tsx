"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRef } from "react";
import { EASE } from "@/lib/motion";
import { STATUS_COLOR, STATUS_LABEL, fmtN, type PartRow, type Tab } from "@/lib/stockIntel";

// ⚠️ RISK WATCH: small product cards for the parts that need attention on this tab; click = part drawer.
//   Score is display-only ordering (no DB, no rule change): worst first.
type Reason = { w: number; text: string; tone: string };

export function riskReasons(r: PartRow): Reason[] {
  const out: Reason[] = [];
  const min = r.min ?? 0;
  if (r.status === "CRITICAL") out.push({ w: 100 + (min > 0 ? (1 - Math.max(0, r.qty) / min) * 50 : 50), text: `วิกฤต เหลือ ${fmtN(r.qty)} / MIN ${fmtN(min)}`, tone: "var(--danger)" });
  else if (r.status === "LOW") out.push({ w: 60, text: `ต่ำกว่า MIN (${fmtN(r.qty)} / ${fmtN(min)})`, tone: "var(--warning)" });
  if (r.minOpenDays !== null) out.push({ w: 20 + r.minOpenDays * 6, text: `ค้างต่ำกว่า MIN ${fmtN(r.minOpenDays, 1)} วัน`, tone: "var(--danger)" });
  if (r.minIncidents >= 2) out.push({ w: 15 + r.minIncidents * 5, text: `ต่ำกว่า MIN ซ้ำ ${r.minIncidents} ครั้ง`, tone: "var(--accent)" });
  if (r.coverageDays !== null && r.coverageDays < 7) out.push({ w: 40 - r.coverageDays * 3, text: `พอใช้อีก ${fmtN(r.coverageDays, 1)} วัน`, tone: "var(--warning)" });
  if (r.reorderQty > 0) out.push({ w: 10, text: `ควรสั่งเติม ${fmtN(r.reorderQty)}`, tone: "var(--info)" });
  if (r.status === "OVER" && r.excessQty > 0) out.push({ w: 8 + Math.min(20, r.max ? (r.excessQty / r.max) * 10 : 0), text: `เกิน MAX ${fmtN(r.excessQty)}`, tone: "var(--info)" });
  if (r.move === "NON" && r.qty > 0 && (r.daysIdle ?? 99) >= 30) out.push({ w: 6, text: `ไม่เคลื่อนไหว ${r.daysIdle ?? "-"} วัน`, tone: "#64748b" });
  return out.sort((a, b) => b.w - a.w);
}

// which parts belong on each tab's watch list
const TAB_TEST: Record<Tab, (r: PartRow) => boolean> = {
  health: (r) => r.status === "CRITICAL" || r.status === "LOW",
  min: (r) => r.minOpenDays !== null || r.minIncidents >= 2,
  movement: (r) => (r.coverageDays !== null && r.coverageDays < 7) || (r.move === "NON" && r.qty > 0 && (r.daysIdle ?? 99) >= 30),
  optimization: (r) => r.reorderQty > 0 || (r.status === "OVER" && r.excessQty > 0),
};
export function pickRisk(tab: Tab, rows: PartRow[], limit = 24) {
  const all = rows.filter(TAB_TEST[tab]).map((r) => ({ r, why: riskReasons(r) })).filter((x) => x.why.length);
  all.sort((a, b) => b.why.reduce((s, w) => s + w.w, 0) - a.why.reduce((s, w) => s + w.w, 0));
  return { total: all.length, top: all.slice(0, limit) };
}

export function RiskCards({ tab, rows, onOpen }: { tab: Tab; rows: PartRow[]; onOpen: (r: PartRow) => void }) {
  const reduce = useReducedMotion();
  const strip = useRef<HTMLDivElement>(null);
  const { total, top } = pickRisk(tab, rows);
  const scroll = (dir: 1 | -1) => strip.current?.scrollBy({ left: dir * strip.current.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" });
  return (
    <section className="grid gap-2" aria-label="RISK WATCH">
      <div className="flex flex-wrap items-center gap-2">
        <span className="relative flex size-2.5">
          {total > 0 && !reduce && <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />}
          <span className={`relative inline-flex size-2.5 rounded-full ${total ? "bg-danger" : "bg-success"}`} />
        </span>
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-primary">RISK WATCH</h3>
        <span className="text-xs font-semibold text-ink-soft">{total ? `${fmtN(total)} รายการที่ต้องติดตาม${total > top.length ? ` (แสดง ${top.length} อันดับแรก ดูทั้งหมดในตารางด้านล่าง)` : ""} · กดการ์ดเพื่อดูรายละเอียด` : "ไม่มีรายการเสี่ยงในตัวกรองนี้"}</span>
        {top.length > 3 && (
          <span className="ml-auto hidden gap-1 md:flex">
            {([-1, 1] as const).map((d) => (
              <button key={d} type="button" onClick={() => scroll(d)} aria-label={d < 0 ? "เลื่อนซ้าย" : "เลื่อนขวา"} className="grid size-8 place-items-center rounded-full border border-line/60 bg-surface text-sm font-extrabold text-ink-soft shadow-sm transition hover:-translate-y-0.5 hover:text-ink active:scale-90">
                {d < 0 ? "‹" : "›"}
              </button>
            ))}
          </span>
        )}
      </div>
      {top.length > 0 && (
        <div ref={strip} className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-1 pb-2 [scrollbar-width:thin]">
          {top.map(({ r, why }, i) => {
            const c = STATUS_COLOR[r.status];
            const scale = Math.max(1, r.max ?? 0, r.min ?? 0, r.qty) * 1.1;
            return (
              <motion.button
                key={r.key}
                type="button"
                onClick={() => onOpen(r)}
                initial={{ opacity: 0, y: reduce ? 0 : 16, scale: reduce ? 1 : 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: reduce ? 0.15 : 0.45, ease: EASE, delay: reduce ? 0 : Math.min(i * 0.05, 0.6) }}
                whileHover={reduce ? undefined : { y: -4 }}
                whileTap={{ scale: 0.97 }}
                aria-label={`${r.partA || r.partCode} ${r.partName} ${why.map((w) => w.text).join(", ")}`}
                className="group relative grid w-64 shrink-0 snap-start gap-2 overflow-hidden rounded-2xl border border-line/60 bg-surface p-3 text-left shadow-sm transition-shadow hover:shadow-lg"
              >
                <span className="absolute inset-y-0 left-0 w-1" style={{ background: c }} />
                <span className="flex items-start gap-3">
                  <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-line/60 bg-surface-2">
                    {r.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.imageUrl} alt="" loading="lazy" className="size-full object-contain transition-transform duration-300 group-hover:scale-110" />
                    ) : (
                      <span className="text-[9px] font-bold text-ink-soft">NO IMAGE</span>
                    )}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate text-sm font-extrabold text-ink">{r.partA || r.partCode || r.partNo}</span>
                    <span className="line-clamp-2 text-[11px] font-semibold leading-snug text-ink-soft">{r.partName}</span>
                    <span className="flex flex-wrap gap-1 pt-0.5">
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white" style={{ background: c }}>{STATUS_LABEL[r.status]}</span>
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-extrabold text-ink-soft">{r.stockCode}</span>
                    </span>
                  </span>
                </span>
                {(r.min ?? 0) > 0 && (
                  <span className="grid gap-1">
                    <span className="relative h-2 rounded-full bg-surface-2">
                      <span className="absolute inset-y-0 rounded-full" style={{ left: `${((r.min ?? 0) / scale) * 100}%`, width: `${(Math.max(0, (r.max ?? 0) - (r.min ?? 0)) / scale) * 100}%`, background: "color-mix(in srgb, var(--success) 25%, transparent)" }} />
                      <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0, r.qty) / scale }} transition={{ duration: reduce ? 0 : 0.8, ease: EASE, delay: reduce ? 0 : 0.2 + Math.min(i * 0.05, 0.6) }} className="absolute inset-0 origin-left rounded-full" style={{ background: c }} />
                      <span className="absolute -inset-y-0.5 w-0.5 rounded bg-ink" style={{ left: `${((r.min ?? 0) / scale) * 100}%` }} />
                    </span>
                    <span className="flex justify-between text-[10px] font-bold tabular-nums text-ink-soft">
                      <span>QTY {fmtN(r.qty)}</span>
                      <span>MIN {fmtN(r.min)} · MAX {fmtN(r.max)}</span>
                    </span>
                  </span>
                )}
                <span className="grid gap-1">
                  {why.slice(0, 2).map((w) => (
                    <span key={w.text} className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                      <span className="size-1.5 shrink-0 rounded-full" style={{ background: w.tone }} />
                      <span className="truncate">{w.text}</span>
                    </span>
                  ))}
                </span>
                <span className="text-[11px] font-extrabold text-accent opacity-70 transition-opacity group-hover:opacity-100">ดูรายละเอียด →</span>
              </motion.button>
            );
          })}
        </div>
      )}
    </section>
  );
}
