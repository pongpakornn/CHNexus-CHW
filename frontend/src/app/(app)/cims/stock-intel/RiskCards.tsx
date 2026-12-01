"use client";

import { useReducedMotion } from "framer-motion";
import { memo, useMemo, useRef } from "react";
import { STATUS_COLOR, STATUS_LABEL, fmtN, type PartRow, type Tab } from "@/lib/stockIntel";
import { Reveal } from "./IntelCharts";

// ⚠️ RISK WATCH: small product cards for the parts that need attention on this tab; click = part drawer.
//   Score is display-only ordering (no DB, no rule change): worst first, taking turns between warehouses.
//   Carousel like a product banner: ‹ › arrows sit on the middle of the cards; every risky part is listed
//   (cards off screen are skipped by the browser: content-visibility + lazy images, so 800+ cards stay smooth).
type Reason = { w: number; text: string; tone: string };

export function riskReasons(r: PartRow): Reason[] {
  const out: Reason[] = [];
  const min = r.min ?? 0;
  if (r.status === "CRITICAL") out.push({ w: 100 + (min > 0 ? (1 - Math.max(0, r.qty) / min) * 50 : 50), text: `ต่ำกว่า MIN เหลือ ${fmtN(r.qty)} / MIN ${fmtN(min)}`, tone: "#ef4444" });
  else if (r.status === "LOW") out.push({ w: 45, text: `เท่ากับ MIN (${fmtN(r.qty)}) เตรียมสั่งเติม`, tone: "#eab308" });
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
type Pick = { r: PartRow; why: Reason[]; score: number };
export function pickRisk(tab: Tab, rows: PartRow[]) {
  const all: Pick[] = rows
    .filter(TAB_TEST[tab])
    .map((r) => {
      const why = riskReasons(r);
      return { r, why, score: why.reduce((s, w) => s + w.w, 0) };
    })
    .filter((x) => x.why.length)
    .sort((a, b) => b.score - a.score);
  // worst first inside each warehouse, then the warehouses take turns, so every stock shows up early
  // (before: one global top 24 = only STORE-FG, whose parts carry the most open MIN-report days)
  const lanes = new Map<string, Pick[]>();
  all.forEach((x) => (lanes.get(x.r.stockCode) ?? lanes.set(x.r.stockCode, []).get(x.r.stockCode)!).push(x));
  const ls = [...lanes.values()];
  const top: Pick[] = [];
  for (let i = 0; top.length < all.length; i++) ls.forEach((l) => l[i] && top.push(l[i]));
  return { total: all.length, top, stocks: ls.length };
}

function RiskCardsImpl({ tab, rows, onOpen }: { tab: Tab; rows: PartRow[]; onOpen: (r: PartRow) => void }) {
  const reduce = useReducedMotion();
  const strip = useRef<HTMLDivElement>(null);
  const { total, top, stocks } = useMemo(() => pickRisk(tab, rows), [tab, rows]);
  const scroll = (dir: 1 | -1) => strip.current?.scrollBy({ left: dir * strip.current.clientWidth * 0.85, behavior: reduce ? "auto" : "smooth" });
  const arrow = (d: 1 | -1) => (
    <button
      type="button"
      onClick={() => scroll(d)}
      aria-label={d < 0 ? "เลื่อนซ้าย" : "เลื่อนขวา"}
      className={`absolute top-[calc(50%-4px)] z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-[#e2e4f0] bg-surface/95 text-2xl font-extrabold leading-none text-[#1f2350] shadow-[0_10px_24px_-10px_rgb(40_45_110/0.55)] backdrop-blur transition-[scale,background-color,color] duration-300 hover:scale-110 hover:bg-[#2563eb] hover:text-white active:scale-95 sm:grid ${d < 0 ? "left-2" : "right-2"}`}
    >
      {d < 0 ? "‹" : "›"}
    </button>
  );
  return (
    <section className="grid gap-2" aria-label="RISK WATCH">
      <div className="flex flex-wrap items-center gap-2">
        <span className="relative flex size-2.5">
          {total > 0 && !reduce && <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />}
          <span className={`relative inline-flex size-2.5 rounded-full ${total ? "bg-danger" : "bg-success"}`} />
        </span>
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-primary">RISK WATCH</h3>
        <span className="text-xs font-semibold text-ink-soft">
          {total ? `${fmtN(total)} รายการที่ต้องติดตาม จาก ${stocks} คลัง · เรียงสลับคลัง (เสี่ยงมากก่อน) · กดการ์ดเพื่อดูรายละเอียด` : "ไม่มีรายการเสี่ยงในตัวกรองนี้"}
        </span>
      </div>
      {top.length > 0 && (
        <Reveal className="relative">
          {top.length > 3 && arrow(-1)}
          <div ref={strip} className={`-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 ${reduce ? "" : "scroll-smooth"} pb-2 [scrollbar-width:thin]`}>
            {top.map(({ r, why }, i) => {
              const c = STATUS_COLOR[r.status];
              const scale = Math.max(1, r.max ?? 0, r.min ?? 0, r.qty) * 1.1;
              const d = Math.min(i, 8) * 60;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => onOpen(r)}
                  aria-label={`${r.partA || r.partCode} ${r.partName} ${why.map((w) => w.text).join(", ")}`}
                  className="si-pop group relative grid w-64 shrink-0 snap-start content-start gap-2 overflow-hidden rounded-2xl border border-line/60 bg-surface p-3 text-left shadow-sm [contain-intrinsic-size:256px_212px] [content-visibility:auto] hover:shadow-lg"
                  style={{ "--d": `${d}ms` } as React.CSSProperties}
                >
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: c }} />
                  <span className="flex items-start gap-3">
                    <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-line/60 bg-surface-2">
                      {r.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.imageUrl} alt="" loading="lazy" decoding="async" className="size-full object-contain transition-transform duration-300 group-hover:scale-110" />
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
                        <span className="absolute inset-y-0 rounded-full" style={{ left: `${((r.min ?? 0) / scale) * 100}%`, width: `${(Math.max(0, (r.max ?? 0) - (r.min ?? 0)) / scale) * 100}%`, background: "color-mix(in srgb, #22c55e 25%, transparent)" }} />
                        <span className="absolute inset-y-0 left-0 block" style={{ width: `${(Math.max(0, r.qty) / scale) * 100}%` }}>
                          <span className="si-bar block size-full rounded-full" style={{ background: c, "--d": `${200 + d}ms` } as React.CSSProperties} />
                        </span>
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
                </button>
              );
            })}
          </div>
          {top.length > 3 && arrow(1)}
        </Reveal>
      )}
    </section>
  );
}

// memo: the page re-renders on every filter / search keystroke; cards only change when rows change
export const RiskCards = memo(RiskCardsImpl);
