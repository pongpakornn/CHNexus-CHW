"use client";

import { useReducedMotion } from "framer-motion";
import { memo, useEffect, useState } from "react";
import { PillSwitch } from "@/components/charts/ChartHeader";
import { Empty } from "@/components/layout/Page";
import { fmtN } from "@/lib/stockIntel";
import { BarList, Columns, Donut, Gauge, Legend, Lollipop, NoData, PAL, Reveal, Rings, type BarItem } from "../../cims/stock-intel/IntelCharts";
import { Panel, Spark } from "../../cims/stock-intel/IntelPanel";
import { PartImg } from "../kanban/shared";
import { hh, LOSS_KINDS, MODE, type Agg, type Filter, type Mode, type OeeRow, type OrderSum, type PointAgg } from "./facts";

// 📊 PRODUCTION DASHBOARD sections (PLAN-1205 T1) · every section is React.memo and gets only its own slice (kept by reference when unchanged)
//   a click on any mark calls pick({...}) = toggles that filter; the page filters every section + the DETAIL table with the same predicate (facts.ts)

export type Pick = (f: Filter) => void;
/** memo that compares data props by value (live answers rebuild the slices; equal ones must not re-render) · function props are stable useCallbacks */
const deepEq = (a: object, b: object) => Object.keys(a).every((k) => {
  const x = (a as Record<string, unknown>)[k], y = (b as Record<string, unknown>)[k];
  return x === y || (typeof x !== "function" && JSON.stringify(x) === JSON.stringify(y));
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const dm = <P extends object>(c: (p: P) => any) => memo(c, deepEq);
const min = (s: number) => Math.round(s / 60);
const pctTxt = (v: number | null | undefined) => (v == null ? "-" : `${(v * 100).toFixed(1)}%`);
/** OEE groups of script 128 in their sheet order: colour follows the group, never its rank */
const GROUPS = ["M/C BREAK DOWN", "SET UP", "QUALITY DOWNTIME", "MATERIAL SHORTAGE", "TOOLING DOWNTIME", "METHOD DOWNTIME", "PLAN DOWNTIME", "NO INPUT"];
// fixed hues, none equal to a status / mode colour (green RUN, red REPAIR, amber BREAK, blue CHANGEOVER, pink NG)
const GROUP_COLOR = ["#7c3aed", "#0891b2", "#92400e", "#334155", "#0d9488", "#c026d3", "#4338ca", "#78716c"];
const groupColor = (g: string | null) => (g && GROUPS.includes(g) ? GROUP_COLOR[GROUPS.indexOf(g)] : "#94a3b8");

// ---------- section shell + sticky nav (same as CIMS › STOCK INTELLIGENCE)

export const SECTIONS = [
  { v: "kpi", l: "OVERVIEW" },
  { v: "oee", l: "OEE" },
  { v: "loss", l: "LOSS TIME" },
  { v: "ng", l: "NG" },
  { v: "top", l: "TOP 5" },
  { v: "orders", l: "ORDERS" },
  { v: "points", l: "POINTS" },
  { v: "detail", l: "DETAIL" },
];

export function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={`md-${id}`} data-sec={id} className="grid scroll-mt-28 gap-4 pt-2">
      <div className="flex items-center gap-3">
        <h2 className="shrink-0 text-[13px] font-extrabold uppercase tracking-[.16em] text-[#1f2350]">{title}</h2>
        {hint && <span className="hidden truncate text-xs font-semibold text-ink-soft md:inline">{hint}</span>}
        <span className="h-px flex-1 bg-gradient-to-r from-[#c7d2fe] to-transparent" />
      </div>
      {children}
    </section>
  );
}

export const jumpTo = (id: string, reduce: boolean | null) => requestAnimationFrame(() => document.getElementById(`md-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));

/** sticky nav + filter chips; owns its own "which section is on screen" state so scrolling never re-renders the dashboard */
export const StickyBar = memo(function StickyBar({ chips, onClear }: { chips: { label: string; clear: () => void }[]; onClear: () => void }) {
  const reduce = useReducedMotion();
  const [sec, setSec] = useState("kpi");
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        const v = es.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
        const id = (v?.target as HTMLElement | undefined)?.dataset.sec;
        if (id) setSec(id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    document.querySelectorAll("[data-sec]").forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <div className="sticky top-0 z-30 -mx-1 grid gap-1.5 rounded-[18px] px-1 py-1.5 [background:color-mix(in_srgb,var(--bg,#f3f5fb)_94%,transparent)]">
      <div className="overflow-x-auto">
        <PillSwitch value={sec} onChange={(id) => jumpTo(id, reduce)} options={SECTIONS} label="PRODUCTION DASHBOARD SECTIONS" />
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="ตัวกรองที่เลือก">
          <span className="text-[11px] font-extrabold tracking-wide text-ink-soft">FILTER</span>
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={c.clear} aria-label={`ล้างตัวกรอง ${c.label}`} className="md-chip">
              {c.label} <span aria-hidden>×</span>
            </button>
          ))}
          <button type="button" onClick={onClear} className="md-chip is-clear">
            CLEAR
          </button>
        </div>
      )}
    </div>
  );
});

// ---------- OEE

export const OeeSection = dm(function OeeSection({ scope, scopeLabel, zones, points, filter, pick, onZone }: { scope: OeeRow | null; scopeLabel: string; zones: OeeRow[]; points: OeeRow[]; filter: Filter; pick: Pick; onZone: (z: string) => void }) {
  const ringOf = (k: "a" | "p" | "q", label: string, hint: string, color: string) => ({ key: k, label, value: Math.round((scope?.[k] ?? 0) * 1000) / 10, total: 100, color, hint });
  const items: BarItem[] = points
    .filter((p) => p.oee != null)
    .sort((a, b) => (b.oee ?? 0) - (a.oee ?? 0))
    .slice(0, 12)
    .map((p) => ({ key: p.key, label: p.key, value: Math.round((p.oee ?? 0) * 1000) / 10, color: "#1b3fae", sub: p.zone ?? "" }));
  return (
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
      <Reveal>
        <Panel title="OEE" subtitle={`${scopeLabel} · ทั้งวัน · A × P × Q`}>
          {scope?.oee == null ? <NoData text="ยังไม่มีเวลา RUN และชิ้นงานพอคำนวณ OEE" /> : <Gauge value={scope.oee} label="OEE" caption={`RUN ${fmtN(min(scope.run))} / ${fmtN(min(scope.planned))} นาที (ไม่รวมพัก)`} />}
        </Panel>
      </Reveal>
      <Reveal i={1}>
        <Panel title="A · P · Q" subtitle="AVAILABILITY · PERFORMANCE · QUALITY">
          {!scope || (scope.a == null && scope.q == null) ? (
            <NoData text="ยังไม่มีข้อมูล" />
          ) : (
            <Rings
              rings={[
                ringOf("a", "AVAILABILITY", `RUN / เวลาวางแผน · ${pctTxt(scope.a)}`, "#2563eb"),
                ringOf("p", "PERFORMANCE", `เทียบชั่วโมงที่ดีที่สุด · ${pctTxt(scope.p)}`, "#8b5cf6"),
                ringOf("q", "QUALITY", `FG / (FG + NG) · ${pctTxt(scope.q)}`, "#ec4899"),
              ]}
            />
          )}
        </Panel>
      </Reveal>
      <Reveal i={2}>
        <Panel title="OEE BY ZONE" subtitle="% · กดแท่งเพื่อเลือก ZONE" table={{ head: ["ZONE", "A %", "P %", "Q %", "OEE %"], rows: zones.map((z) => [z.key, pctTxt(z.a), pctTxt(z.p), pctTxt(z.q), pctTxt(z.oee)]) }}>
          <Columns
            labels={zones.map((z) => z.key)}
            series={[
              { name: "AVAILABILITY %", color: "#2563eb", values: zones.map((z) => Math.round((z.a ?? 0) * 1000) / 10) },
              { name: "PERFORMANCE %", color: "#8b5cf6", values: zones.map((z) => Math.round((z.p ?? 0) * 1000) / 10) },
              { name: "QUALITY %", color: "#ec4899", values: zones.map((z) => Math.round((z.q ?? 0) * 1000) / 10) },
            ]}
            height={200}
            onPick={(i) => onZone(zones[i].key)}
            active={zones.findIndex((z) => z.key === filter.zone)}
            empty="ยังไม่มีเวลาที่บันทึก"
          />
          <div className="mt-2">
            <Legend items={[{ label: "AVAILABILITY", color: "#2563eb" }, { label: "PERFORMANCE", color: "#8b5cf6" }, { label: "QUALITY", color: "#ec4899" }]} />
          </div>
        </Panel>
      </Reveal>
      <Reveal i={3}>
        <Panel title="OEE BY POINT" subtitle="12 อันดับแรก · กดเพื่อเลือกจุดงาน" table={{ head: ["POINT", "ZONE", "A %", "P %", "Q %", "OEE %"], rows: points.map((p) => [p.key, p.zone, pctTxt(p.a), pctTxt(p.p), pctTxt(p.q), pctTxt(p.oee)]) }}>
          <BarList items={items} onPick={(k) => pick({ point: k })} active={filter.point ?? null} empty="ยังไม่มีจุดงานที่คำนวณ OEE ได้" />
        </Panel>
      </Reveal>
    </div>
  );
});

// ---------- LOSS TIME

/** loss minutes per point x clock hour (navy scale like SCAN ACTIVITY); click = point + hour filter */
function Heat({ rows, pick, filter }: { rows: PointAgg[]; pick: Pick; filter: Filter }) {
  const [hov, setHov] = useState<{ p: string; h: number; v: number } | null>(null);
  const max = Math.max(0, ...rows.flatMap((r) => r.lossH));
  if (!max) return <NoData text="ยังไม่มีเวลาเสีย" />;
  const color = "#1b3fae";
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[620px] grid-cols-[7.5rem_repeat(24,minmax(0,1fr))] gap-[3px] text-[10px] font-bold text-ink-soft" onPointerLeave={() => setHov(null)}>
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center">{h % 3 === 0 ? h : ""}</span>
          ))}
          {rows.map((r, ri) => (
            <div key={r.p} className="contents">
              <span className="truncate self-center pr-1 font-mono text-[10.5px] text-ink" title={r.p}>{r.p}</span>
              {r.lossH.map((v, h) => {
                const on = filter.point === r.p && filter.hour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    aria-label={`${r.p} ${hh(h)} เวลาเสีย ${min(v)} นาที`}
                    disabled={!v}
                    onPointerEnter={() => setHov({ p: r.p, h, v })}
                    onFocus={() => setHov({ p: r.p, h, v })}
                    onClick={() => pick({ point: r.p, hour: h })}
                    className={`si-pop aspect-square rounded-[5px] transition-[filter] hover:brightness-110 ${on ? "ring-2 ring-[#ec4899]" : ""}`}
                    style={{ "--d": `${Math.min(h * 14 + ri * 30, 520)}ms`, background: v ? `color-mix(in srgb, ${color} ${Math.round(14 + (v / max) * 86)}%, #eef1f8)` : "#f3f4fa" } as React.CSSProperties}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-ink-soft" aria-live="polite">
        <span>{hov ? `${hov.p} · ${hh(hov.h)} · เวลาเสีย ${min(hov.v)} นาที` : "ชี้ที่ช่องเพื่อดูเวลา · กดเพื่อกรองจุดงาน + ชั่วโมง"}</span>
        <span className="inline-flex items-center gap-1">LESS {[14, 40, 70, 100].map((p) => <span key={p} className="size-3 rounded-[3px]" style={{ background: `color-mix(in srgb, ${color} ${p}%, #eef1f8)` }} />)} MORE</span>
      </div>
    </div>
  );
}

export const LossSection = dm(function LossSection({ kinds, lossGroup, lossReason, reasonGroup, points, filter, pick }: { kinds: Record<Mode, number>; lossGroup: [string, number][]; lossReason: [string, number][]; reasonGroup: Record<string, string | null>; points: PointAgg[]; filter: Filter; pick: Pick }) {
  const groups: BarItem[] = lossGroup.map(([k, s]) => {
    const isKind = k.startsWith("k:");
    const name = k.slice(2);
    return { key: k, label: isKind ? `${name} · ไม่ระบุสาเหตุ` : name, value: min(s), color: isKind ? "#94a3b8" : groupColor(name) };
  });
  const reasons: BarItem[] = lossReason.slice(0, 10).map(([r, s]) => ({ key: r, label: r, value: min(s), color: groupColor(reasonGroup[r] ?? null), sub: reasonGroup[r] ?? "-" }));
  const heat = points.filter((p) => p.loss > 0).sort((a, b) => b.loss - a.loss).slice(0, 15);
  const activeGroup = filter.group ? `g:${filter.group}` : filter.kind && filter.kind !== "RUN" ? `k:${filter.kind}` : null;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Reveal>
        <Panel title="LOSS BY OEE GROUP" subtitle="นาที · Pareto · กดเพื่อกรอง" table={{ head: ["GROUP", "MIN"], rows: groups.map((g) => [g.label, g.value]) }}>
          <BarList items={groups} active={activeGroup} onPick={(k) => (k.startsWith("g:") ? pick({ group: k.slice(2) }) : pick({ kind: k.slice(2) as Mode }))} empty="ยังไม่มีเวลาเสีย" />
        </Panel>
      </Reveal>
      <Reveal i={1}>
        <Panel title="LOSS BY REASON" subtitle="นาที · 10 สาเหตุแรก" table={{ head: ["REASON", "GROUP", "MIN"], rows: lossReason.map(([r, s]) => [r, reasonGroup[r] ?? "-", min(s)]) }}>
          <Lollipop items={reasons} onPick={(k) => pick({ reason: k })} unit="MIN" empty="ยังไม่มีเวลาเสียที่ระบุสาเหตุ" />
        </Panel>
      </Reveal>
      <Reveal i={2}>
        <Panel title="LOSS BY KIND" subtitle="นาที · BREAK / REPAIR / CHANGEOVER / IDLE">
          <Donut title="LOSS" unit=" MIN" active={filter.kind ?? null} onPick={(k) => pick({ kind: k as Mode })} slices={LOSS_KINDS.map((k) => ({ key: k, label: `${k} · ${MODE[k].label}`, value: min(kinds[k]), color: MODE[k].color }))} />
        </Panel>
      </Reveal>
      <Reveal className="lg:col-span-3">
        <Panel title="LOSS HEATMAP" subtitle="เวลาเสีย (นาที) จุดงาน × ชั่วโมง · 15 จุดที่เสียมากที่สุด">
          <Heat rows={heat} pick={pick} filter={filter} />
        </Panel>
      </Reveal>
    </div>
  );
});

// ---------- NG

export const NgSection = dm(function NgSection({ ngGroup, ngReason, reasonGroup, ngH, ngOrder, orderName, filter, pick }: { ngGroup: [string, number][]; ngReason: [string, number][]; reasonGroup: Record<string, string | null>; ngH: number[]; ngOrder: [number, number][]; orderName: Record<number, OrderSum>; filter: Filter; pick: Pick }) {
  const NONE = "ไม่ระบุสาเหตุ";
  const byOrder: BarItem[] = ngOrder.slice(0, 8).map(([o, n], i) => {
    const os = orderName[o];
    return { key: String(o), label: os ? `${os.kanbanCode} · ${os.partA || os.name}` : `ORDER #${o}`, value: n, color: PAL[(i + 2) % PAL.length] };
  });
  return (
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
      <Reveal>
        <Panel title="NG BY GROUP" subtitle="ชิ้น · กลุ่ม OEE ของสาเหตุ">
          <Donut title="NG" unit=" PCS" active={filter.group ?? null} onPick={(k) => k !== NONE && pick({ group: k })} slices={ngGroup.map(([g, n]) => ({ key: g, label: g, value: n, color: g === NONE ? "#94a3b8" : groupColor(g) }))} />
        </Panel>
      </Reveal>
      <Reveal i={1}>
        <Panel title="NG BY REASON" subtitle="ชิ้น · Pareto" table={{ head: ["REASON", "GROUP", "PCS"], rows: ngReason.map(([r, n]) => [r, reasonGroup[r] ?? "-", n]) }}>
          <Lollipop items={ngReason.slice(0, 10).map(([r, n]) => ({ key: r, label: r, value: n, color: groupColor(reasonGroup[r] ?? null), sub: reasonGroup[r] ?? "-" }))} onPick={(k) => pick({ reason: k })} unit="PCS" empty="ยังไม่มี NG ที่ระบุสาเหตุ" />
        </Panel>
      </Reveal>
      <Reveal i={2}>
        <Panel title="NG PER HOUR" subtitle="ชิ้น · กดแท่งเพื่อกรองชั่วโมง" table={{ head: ["HOUR", "NG"], rows: ngH.map((n, h) => [hh(h), n]) }}>
          <Columns labels={ngH.map((_, h) => String(h).padStart(2, "0"))} series={[{ name: "NG", color: "#ec4899", values: ngH }]} height={210} onPick={(h) => pick({ hour: h })} active={filter.hour ?? null} empty="ยังไม่มี NG" />
        </Panel>
      </Reveal>
      <Reveal i={3}>
        <Panel title="NG BY KANBAN" subtitle="ชิ้น · Kanban ที่เสียมากที่สุด" table={{ head: ["KANBAN", "PCS"], rows: byOrder.map((b) => [b.label, b.value]) }}>
          <BarList items={byOrder} active={filter.order != null ? String(filter.order) : null} onPick={(k) => pick({ order: Number(k) })} empty="ยังไม่มี NG" />
        </Panel>
      </Reveal>
    </div>
  );
});

// ---------- TOP 5

type TopItem = { key: string; label: string; sub: string; value: number; spark: number[] };
const TopCard = memo(function TopCard({ title, hint, items, fmt, color, active, onPick, i }: { title: string; hint: string; items: TopItem[]; fmt: (v: number) => string; color: string; active: string | null; onPick: (k: string) => void; i: number }) {
  return (
    <Reveal i={i}>
      <Panel title={title} subtitle={hint} bodyClass="p-3">
        {items.length === 0 ? (
          <NoData text="ยังไม่มีข้อมูลพอจัดอันดับ" />
        ) : (
          <ol className="grid gap-1.5">
            {items.map((it, n) => (
              <li key={it.key}>
                <button type="button" onClick={() => onPick(it.key)} aria-pressed={active === it.key} className={`md-top ${active === it.key ? "is-on" : ""}`} style={{ "--c": color } as React.CSSProperties}>
                  <span className="md-rank">{n + 1}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-mono text-[12.5px]">{it.label}</b>
                    <small className="block truncate text-[10.5px] font-semibold text-ink-soft">{it.sub}</small>
                  </span>
                  <span className="hidden w-16 sm:block">
                    <Spark values={it.spark} color={color} height={24} />
                  </span>
                  <b className="shrink-0 text-right text-[13px] tabular-nums">{fmt(it.value)}</b>
                </button>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </Reveal>
  );
});

export const TopSection = dm(function TopSection({ t, filter, pick }: { t: { rate: TopItem[]; eff: TopItem[]; ng: TopItem[]; down: TopItem[]; hours: TopItem[]; ops: TopItem[] }; filter: Filter; pick: Pick }) {
  const pt = (k: string) => pick({ point: k });
  return (
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      <TopCard i={0} title="BEST FG / HOUR" hint="จุดงานที่ผลิตได้เร็วที่สุด (ชิ้น / ชม. RUN)" items={t.rate} fmt={(v) => `${v.toFixed(1)} /H`} color="#16a34a" active={filter.point ?? null} onPick={pt} />
      <TopCard i={1} title="BEST EFFICIENCY" hint="% เวลา RUN สูงสุด" items={t.eff} fmt={(v) => `${v.toFixed(1)}%`} color="#2563eb" active={filter.point ?? null} onPick={pt} />
      <TopCard i={2} title="BEST TIME WINDOW" hint="ชั่วโมงที่ได้ FG มากที่สุด" items={t.hours} fmt={(v) => `${fmtN(v)} PCS`} color="#8b5cf6" active={filter.hour != null ? String(filter.hour) : null} onPick={(k) => pick({ hour: Number(k) })} />
      <TopCard i={3} title="BEST OPERATOR" hint="พนักงานที่ได้ FG มากที่สุด" items={t.ops} fmt={(v) => `${fmtN(v)} PCS`} color="#0ea5e9" active={filter.op ?? null} onPick={(k) => pick({ op: k })} />
      <TopCard i={4} title="MOST NG" hint="จุดงานที่มี NG มากที่สุด" items={t.ng} fmt={(v) => `${fmtN(v)} PCS`} color="#ec4899" active={filter.point ?? null} onPick={pt} />
      <TopCard i={5} title="MOST DOWNTIME" hint="จุดงานที่เสียเวลามากที่สุด (นาที)" items={t.down} fmt={(v) => `${fmtN(Math.round(v))} MIN`} color="#dc2626" active={filter.point ?? null} onPick={pt} />
    </div>
  );
});

// ---------- ORDER SUMMARY

const STATUS: Record<OrderSum["status"], { label: string; color: string }> = {
  DONE: { label: "ผลิตครบ", color: "#16a34a" },
  RUNNING: { label: "กำลังผลิต", color: "#2563eb" },
  WAIT: { label: "รอผลิต", color: "#71717a" },
};

const OrderCard = memo(function OrderCard({ o, on, onPick, i }: { o: OrderSum; on: boolean; onPick: (id: number) => void; i: number }) {
  const s = STATUS[o.status];
  const fgPct = o.ordered ? Math.min(100, (o.fg / o.ordered) * 100) : 0;
  const ngPct = o.ordered ? Math.min(100 - fgPct, (o.ng / o.ordered) * 100) : 0;
  return (
    <article
      role="button"
      tabIndex={0}
      data-ord={o.id}
      onClick={() => onPick(o.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick(o.id);
        }
      }}
      aria-pressed={on}
      className={`md-ord cursor-pointer ${on ? "is-on" : ""}`}
      style={{ "--c": s.color } as React.CSSProperties}
    >
      <div className="flex items-start gap-2.5">
        <span className="md-img">
          <PartImg partId={o.partId} className="size-full !text-lg" />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block truncate font-mono text-[13.5px]">{o.kanbanCode}</b>
          <small className="block truncate font-semibold text-ink-soft">{o.partA || o.name}</small>
        </div>
        <span className="md-pill">{s.label}</span>
      </div>
      <span className="md-prog" aria-label={`FG ${fgPct.toFixed(0)}% NG ${ngPct.toFixed(0)}%`}>
        <span className="si-w absolute inset-y-0 left-0 block" style={{ width: `${fgPct}%` }}>
          <span className="si-bar block size-full bg-[#16a34a]" style={{ "--d": `${200 + i * 60}ms` } as React.CSSProperties} />
        </span>
        <span className="si-w absolute inset-y-0 block" style={{ left: `${fgPct}%`, width: `${ngPct}%` }}>
          <span className="si-bar block size-full bg-[#ec4899]" style={{ "--d": `${320 + i * 60}ms` } as React.CSSProperties} />
        </span>
      </span>
      <div className="grid grid-cols-4 gap-1 text-center">
        {[
          ["ORDERED", o.ordered, undefined],
          ["FG", o.fg, "#16a34a"],
          ["NG", o.ng, o.ng ? "#db2777" : undefined],
          ["REMAIN", o.remaining, undefined],
        ].map(([l, v, c]) => (
          <span key={l as string} className="grid">
            <small className="text-[9.5px] font-extrabold tracking-wide text-ink-soft">{l}</small>
            <b className="text-[13px] tabular-nums" style={{ color: c as string | undefined }}>{fmtN(v as number)}</b>
          </span>
        ))}
      </div>
      <p className="md-why">
        <b>WHY</b> {o.why}
      </p>
      <small className="text-[10.5px] font-semibold text-ink-soft">
        การ์ด {o.cardsDone}/{o.cards} ใบ · {o.perBox} ชิ้น/กล่อง{o.plannedStart ? ` · แผนเริ่ม ${o.plannedStart.slice(5, 16).replace("T", " ")}` : ""}
        {o.firstAt ? ` · เริ่มจริง ${o.firstAt.slice(11, 16)}` : ""}
      </small>
    </article>
  );
});

export const OrderSection = dm(function OrderSection({ orders, filter, pick }: { orders: OrderSum[]; filter: Filter; pick: Pick }) {
  if (!orders.length) return <Empty>ยังไม่มี Kanban order ที่ทำงานในวันนี้</Empty>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {orders.map((o, i) => (
        <Reveal key={o.id} i={Math.min(i, 4)}>
          <OrderCard o={o} i={i} on={filter.order === o.id} onPick={(id) => pick({ order: id })} />
        </Reveal>
      ))}
    </div>
  );
});

// ---------- DETAIL table (point x hour, same filter)

type Row = Agg["rows"][number];
const DetailRow = memo(function DetailRow({ r, pick }: { r: Row; pick: Pick }) {
  const total = r.run + r.loss;
  return (
    <tr>
      <td className="font-mono">{hh(r.h)}</td>
      <td>{r.z}</td>
      <td>
        <button type="button" className="md-link font-mono" onClick={() => pick({ point: r.p })}>
          {r.p}
        </button>
      </td>
      <td className="text-right tabular-nums">{fmtN(r.fg)}</td>
      <td className="text-right tabular-nums" style={{ color: r.ng ? "#db2777" : undefined }}>{fmtN(r.ng)}</td>
      <td className="text-right tabular-nums">{fmtN(min(r.run))}</td>
      <td className="text-right tabular-nums">{fmtN(min(r.loss))}</td>
      <td className="text-right tabular-nums">{total ? `${((r.run / total) * 100).toFixed(1)}%` : "-"}</td>
      <td>{r.top ?? "-"}</td>
    </tr>
  );
});

const LIMIT = 300;
export const DetailTable = dm(function DetailTable({ rows, pick }: { rows: Row[]; pick: Pick }) {
  if (!rows.length) return <Empty>ไม่มีข้อมูลตามตัวกรอง</Empty>;
  return (
    <div className="overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface">
      <div className="max-h-[560px] overflow-auto">
        <table className="data-table md-detail" data-stack>
          <thead>
            <tr>
              <th>HOUR</th>
              <th>ZONE</th>
              <th>POINT</th>
              <th className="text-right">FG</th>
              <th className="text-right">NG</th>
              <th className="text-right">RUN MIN</th>
              <th className="text-right">LOSS MIN</th>
              <th className="text-right">EFF %</th>
              <th>TOP LOSS REASON</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, LIMIT).map((r) => (
              <DetailRow key={`${r.p}|${r.h}`} r={r} pick={pick} />
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > LIMIT && <p className="border-t border-line px-4 py-2 text-xs font-semibold text-ink-soft">แสดง {LIMIT} จาก {fmtN(rows.length)} แถว · เลือกตัวกรองเพื่อดูส่วนที่เหลือ</p>}
    </div>
  );
});
