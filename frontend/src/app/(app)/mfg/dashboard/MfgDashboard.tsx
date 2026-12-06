"use client";

import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { Columns, Donut, Legend, NoData, Reveal } from "../../cims/stock-intel/IntelCharts";
import { KpiCard, Panel } from "../../cims/stock-intel/IntelPanel";
import { n0, PartImg } from "../kanban/shared";
import { deptOf, groupOf } from "../kanban/zoneKey";
import { aggregate, hh, keep, LOSS_KINDS, mergeFacts, mergeOrders, mergeProblems, MODE, tops, zoneStats, type DaySum, type Filter, type Mode, type MoveFact, type OeeRow, type OrderSum, type Problem, type TimeFact } from "./facts";
import { DetailTable, jumpTo, LossSection, NgSection, OeeSection, OrderSection, ProblemSection, Section, SECTIONS, StickyBar, SummarySection, TopSection, ZoneSection, type Pick } from "./Insights";
import { KanbanSection } from "./KanbanSection";
import "./mfgdash.css";

// 📊 PRODUCTION › DASHBOARD (PLAN-production-floor.md S9 + PLAN-1205 T1, read-only)
//   T1: one page of sections (OVERVIEW · OEE · ZONES · LOSS TIME · NG · PROBLEMS · TOP 5 · ORDERS · POINTS · DETAIL · KANBAN · SUMMARY last, PLAN-1207 D) + sticky nav; every chart / TOP card / order click = one Filter
//   applied to the facts (facts.ts) for every section and the DETAIL table · live = coalesced reload, merged so unchanged slices keep their objects
// · API api/mfg/dashboard (?zone=) + api/mfg/dashboard/point?code=
//   whole-floor KPI + charts · OVERVIEW / BY GROUP toggle + ZONE Select → point cards (only points with an operator logged in) · click = live read-only detail of that point + BACK
//   view state lives in the URL (?view=group&zone=…&point=…) and is read from useSearchParams, so BACK / Link only change the query
//   timers: server `since` + clock offset (serverNow), ticked in <Elapsed> so a card re-renders only itself; live answers keep unchanged point objects (mergeList) and flash the changed ones
type PCard = { kanbanCode: string; partA: string | null; name: string; no: number; total: number; perBox: number; fg: number; ng: number };
type PointRow = {
  code: string;
  name: string | null;
  zone: string;
  kind: string;
  operator: { userId: string; name: string };
  loginAt: string;
  mode: Mode | null;
  since: string | null;
  reason: string | null;
  card: PCard | null;
  fg: number;
  ng: number;
  run: number;
  total: number;
  eff: number;
};
type Overview = {
  date: string;
  today: boolean;
  serverNow: string;
  kpi: { pointsOnline: number; pointsTotal: number; cardsDone: number; fg: number; ng: number; yield: number | null; efficiency: number | null };
  zones: string[];
  byZone: { zone: string; eff: number; run: number; total: number }[];
  hours: number[];
  split: { run: number; brk: number; repair: number; changeover: number; idle: number };
  points: PointRow[];
  reasons: boolean;
  oee: { all: OeeRow; zones: OeeRow[]; points: OeeRow[] };
  orders: OrderSum[];
  facts: { time: TimeFact[]; moves: MoveFact[] };
  zoneOnline: Record<string, number>;
  summary: { day: DaySum; prev: DaySum };
  problems: Problem[];
};
type WCard = { cardId: number; no: number; total: number; kanbanCode: string; name: string; partId: number | null; partA: string | null; perBox: number; plannedStart: string | null; at: string | null; fg: number; ng: number; state: "WORK" | "WAIT" | "BUFFER" };
type Detail = {
  detail: {
    point: { code: string; zone: string; name: string | null; kind: string };
    cards: WCard[];
    state: { mode: Mode; since: string | null; reason: string | null; cardId: number | null; kind?: Mode }; // kind = logged kind (SETUP card RUN -> CHANGEOVER)
    serverNow: string;
    stats: { run: number; brk: number; repair: number; changeover: number; idle: number; fg: number; ng: number; boxes: number };
  };
  operator: { userId: string; name: string; position: string | null; since: string } | null;
  logs: { id: number; kind: Mode; seconds: number; reason: string | null; grp: string | null; start: string; at: string; kanbanCode: string; no: number | null; operatorName: string | null }[];
  worked: { cardId: number; kanbanCode: string; name: string; partA: string | null; partId: number | null; no: number; total: number; perBox: number; fg: number; ng: number; runSec: number; firstAt: string | null; lastAt: string | null }[];
  ng: { id: number; kanbanCode: string; partA: string | null; no: number; total: number; reason: string | null; grp: string | null; pcs: number; firstAt: string; lastAt: string; operatorName: string | null }[];
};

/** today's modes of one point as one bar (first segment .. now), hour ticks under it */
function Timeline({ segs, now }: { segs: { key: string | number; start: number; end: number; kind: Mode; title: string }[]; now: number }) {
  if (!segs.length) return <NoData text="วันนี้จุดนี้ยังไม่มีช่วงเวลาที่บันทึก (ยังไม่ได้กด RUN / พัก / ซ่อม)" />;
  const t0 = Math.min(...segs.map((s) => s.start)), t1 = Math.max(now, ...segs.map((s) => s.end));
  const span = Math.max(1, t1 - t0);
  const at = (t: number) => `${((t - t0) / span) * 100}%`;
  const step = span > 8 * 3600e3 ? 2 : 1;
  const first = new Date(t0);
  first.setMinutes(0, 0, 0);
  const ticks: number[] = [];
  for (let h = first.getTime() + 3600e3; h < t1; h += step * 3600e3) ticks.push(h);
  return (
    <div className="grid gap-1.5">
      <div className="md-tl-bar" role="img" aria-label="ไทม์ไลน์สถานะวันนี้">
        {segs.map((s) => (
          <span key={s.key} title={s.title} style={{ left: at(s.start), width: `${((s.end - s.start) / span) * 100}%`, background: MODE[s.kind]?.color ?? "#94a3b8" }} />
        ))}
      </div>
      <div className="md-tl-ticks">
        {ticks.map((t) => (
          <span key={t} style={{ left: at(t) }}>
            {new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
          </span>
        ))}
      </div>
      <Legend items={(["RUN", ...LOSS_KINDS] as Mode[]).map((m) => ({ label: `${m} · ${MODE[m].label}`, color: MODE[m].color }))} />
    </div>
  );
}

const fmt = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
const localDay = () => new Date().toLocaleDateString("sv-SE"); // yyyy-MM-dd of this device
const effColor = (v: number) => (v >= 80 ? "#16a34a" : v >= 60 ? "#ca8a04" : "#dc2626");
const prevDay = (d: string) => {
  const x = new Date(`${d}T12:00:00`);
  x.setDate(x.getDate() - 1);
  return x.toLocaleDateString("sv-SE");
};
const hm = (s: string) => new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** seconds since `since` by the SERVER clock (offRef = serverNow - device clock) · ticks itself every second */
function Elapsed({ since, offRef }: { since: string | null; offRef: React.RefObject<number> }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!since) return;
    const t0 = Date.parse(since);
    const calc = () => setSec(Math.max(0, Math.floor((Date.now() + offRef.current - t0) / 1000)));
    const first = setTimeout(calc, 0);
    const id = setInterval(calc, 1000);
    return () => (clearTimeout(first), clearInterval(id));
  }, [since, offRef]);
  return <>{since ? fmt(sec) : "--:--:--"}</>;
}

const PointTile = memo(function PointTile({ p, href, offRef }: { p: PointRow; href: string; offRef: React.RefObject<number> }) {
  const m = MODE[p.mode ?? "IDLE"];
  const pct = p.card && p.card.perBox ? Math.min(100, Math.round((p.card.fg / p.card.perBox) * 100)) : 0;
  return (
    <Link href={href} data-pt={p.code} className="md-pt" style={{ "--c": m.color } as React.CSSProperties} aria-label={`ดูจุดงาน ${p.code}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <b className="block truncate font-mono text-[14px]">{p.code}</b>
          <small className="block truncate text-ink-soft">{p.name ?? p.zone}</small>
        </div>
        <span className="md-mode">
          {m.label}
          {p.since && (
            <b className="font-mono">
              <Elapsed since={p.since} offRef={offRef} />
            </b>
          )}
        </span>
      </div>
      <p className="md-op">👤 {p.operator.name}</p>
      {p.card ? (
        <div className="md-job">
          <b className="font-mono">{p.card.kanbanCode}</b>
          <small className="truncate">{p.card.partA || p.card.name}</small>
          <span className="kb-track">
            <span className={`kb-fill block ${pct >= 100 ? "is-ok" : ""}`} style={{ width: `${pct}%` }} />
          </span>
          <small className="font-mono font-extrabold">
            {n0(p.card.fg)}/{n0(p.card.perBox)} PCS · ใบ {p.card.no}/{p.card.total}
          </small>
        </div>
      ) : (
        <p className="md-job text-[12px] font-semibold text-ink-soft">ตอนนี้ไม่มีการ์ดที่กำลังทำ</p>
      )}
      <div className="md-eff">
        <span>EFFICIENCY</span>
        <b style={{ color: p.total ? effColor(p.eff) : undefined }}>{p.total ? `${p.eff.toFixed(1)}%` : "-"}</b>
      </div>
    </Link>
  );
});

function Back({ href }: { href: string }) {
  return (
    <Link href={href} className="md-back" aria-label="BACK" title="BACK">
      <svg viewBox="0 0 24 24" className="md-back-ic" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m14 6-6 6 6 6" />
      </svg>
      <span>BACK</span>
    </Link>
  );
}

const Stat = ({ label, value, color }: { label: string; value: React.ReactNode; color?: string }) => (
  <div className="md-stat">
    <span>{label}</span>
    <b style={{ color }}>{value}</b>
  </div>
);

/** read-only live view of one point: same facts as the หน้างาน right panel + current card + today's logs */
function PointDetail({ code, back }: { code: string; back: string }) {
  const [v, setV] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const offRef = useRef(0);
  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const r = await api<Detail>("/mfg/dashboard/point", { query: { code } });
      if (id !== reqId.current) return;
      offRef.current = Date.parse(r.detail.serverNow) - Date.now();
      setV((prev) => (JSON.stringify(prev) === JSON.stringify(r) ? prev : r));
      setErr(null);
    } catch (e) {
      if (id === reqId.current) setErr((e as Error).message);
    }
  }, [code]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  const burst = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (burst.current && clearTimeout(burst.current)), []);
  useLive(["kanban"], () => {
    if (burst.current) return;
    burst.current = setTimeout(() => {
      burst.current = null;
      void load();
    }, 1500);
  });

  const d = v?.detail;
  const cur = d?.cards.find((c) => c.cardId === d.state.cardId) ?? null;
  const st = d?.stats;
  const total = st ? st.run + st.brk + st.repair + st.changeover + st.idle : 0;
  const eff = st && total ? Math.round((st.run / total) * 1000) / 10 : null;
  const mode = d?.state.mode ?? "IDLE";
  const pct = cur && cur.perBox ? Math.min(100, Math.round((cur.fg / cur.perBox) * 100)) : 0;
  const worked = v?.worked ?? [];
  const ngs = v?.ng ?? [];
  const segs = useMemo(() => {
    if (!v) return [];
    const r: { key: string | number; start: number; end: number; kind: Mode; title: string }[] = v.logs.map((l) => ({
      key: l.id,
      start: Date.parse(l.start),
      end: Date.parse(l.at),
      kind: l.kind,
      title: `${hm(l.start)}–${hm(l.at)} ${l.kind}${l.reason ? ` · ${l.reason}` : ""} · ${l.kanbanCode}${l.no ? ` #${l.no}` : ""}`,
    }));
    const st = v.detail.state;
    if (st.since && st.mode !== "IDLE") r.push({ key: "now", start: Date.parse(st.since), end: Date.parse(v.detail.serverNow), kind: st.kind ?? st.mode, title: `${hm(st.since)}–ตอนนี้ ${st.kind ?? st.mode}${st.reason ? ` · ${st.reason}` : ""}` });
    return r;
  }, [v]);
  const slices = st
    ? [
        { key: "run", label: "RUN · ผลิต", value: Math.round(st.run / 60), color: MODE.RUN.color },
        { key: "brk", label: "BREAK · พัก", value: Math.round(st.brk / 60), color: MODE.BREAK.color },
        { key: "repair", label: "REPAIR · ซ่อม", value: Math.round(st.repair / 60), color: MODE.REPAIR.color },
        { key: "co", label: "CHANGEOVER · เปลี่ยนรุ่น", value: Math.round(st.changeover / 60), color: MODE.CHANGEOVER.color },
        { key: "idle", label: "IDLE · ว่าง", value: Math.round(st.idle / 60), color: MODE.IDLE.color },
      ]
    : [];

  return (
    <PageBody className="md-gray md-partner kb">
      <div className="flex flex-wrap items-center gap-3">
        <Back href={back} />
        <PageHeader icon="/icons/Dashboard.png" title={`POINT ${code}`} subtitle={d ? `ZONE ${d.point.zone}${d.point.name ? ` · ${d.point.name}` : ""} · สรุปงานของจุดนี้วันนี้ · ดูอย่างเดียว · อัพเดทสด` : "กำลังโหลด…"} />
      </div>
      {!d || !st ? (
        err ? <Empty>
          โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่
          <br />
          <button type="button" className="fill-btn is-sm mt-3" onClick={() => void load()}>
            RETRY
          </button>
        </Empty> : <Loading />
      ) : (
        <div className="flex flex-col gap-4">
          {err && <p className="kbb-warn" role="status">ข้อมูลอาจไม่ล่าสุด · เชื่อมต่อไม่ได้ ลองใหม่อัตโนมัติเมื่อมีการอัพเดท</p>}
          <p className="md-help">
            หน้านี้บอกว่าจุดงาน {code} วันนี้ <b>ใครทำ · ทำการ์ด / Kanban ไหน · ได้ FG / NG เท่าไร · NG เพราะอะไร · เสียเวลาช่วงไหน</b> (ข้อมูลจริงจากการกดที่หน้างาน)
          </p>
          <div className="grid gap-4 lg:grid-cols-3">
            <Reveal>
              <div className="md-box" style={{ "--c": MODE[mode].color } as React.CSSProperties}>
                <span className="md-cap">สถานะ</span>
                <p className="md-big">{MODE[mode].label}</p>
                <p className="md-timer font-mono">
                  <Elapsed since={d.state.since} offRef={offRef} />
                </p>
                {d.state.reason && <p className="text-[12.5px] font-bold text-danger">{d.state.reason}</p>}
              </div>
            </Reveal>
            <Reveal i={1}>
              <div className="md-box">
                <span className="md-cap">พนักงานที่ล็อกอิน</span>
                {v?.operator ? (
                  <>
                    <p className="md-big">{v.operator.name}</p>
                    <p className="text-[12.5px] font-semibold text-ink-soft">
                      {v.operator.userId}
                      {v.operator.position ? ` · ${v.operator.position}` : ""} · ตั้งแต่ {hm(v.operator.since)}
                    </p>
                  </>
                ) : (
                  <p className="text-[13px] font-semibold text-ink-soft">ไม่มีพนักงานล็อกอิน</p>
                )}
              </div>
            </Reveal>
            <Reveal i={2}>
              <div className="md-box">
                <span className="md-cap">การ์ดปัจจุบัน</span>
                {cur ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="md-img">
                        <PartImg partId={cur.partId} className="size-full !text-lg" />
                      </span>
                      <div className="min-w-0">
                        <b className="block truncate font-mono">{cur.kanbanCode}</b>
                        <small className="block truncate text-ink-soft">
                          {cur.partA || cur.name} · ใบ {cur.no}/{cur.total}
                        </small>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="kb-track flex-1">
                        <span className={`kb-fill block ${pct >= 100 ? "is-ok" : ""}`} style={{ width: `${pct}%` }} />
                      </span>
                      <b className="font-mono text-[12px]">
                        {n0(cur.fg)}/{n0(cur.perBox)} PCS
                      </b>
                    </div>
                    {cur.ng > 0 && <p className="text-[12px] font-bold text-danger">NG {n0(cur.ng)} ชิ้น</p>}
                  </>
                ) : (
                  <p className="text-[13px] font-semibold text-ink-soft">
                    ตอนนี้ไม่มีการ์ดที่กำลังทำ (พนักงานยังไม่ได้สแกนเริ่มการ์ดใบถัดไป)
                    {v?.worked[0] ? (
                      <span className="mt-1 block">
                        การ์ดล่าสุด: <b className="font-mono">{v.worked[0].kanbanCode}</b> ใบ {v.worked[0].no}/{v.worked[0].total}
                      </span>
                    ) : null}
                  </p>
                )}
              </div>
            </Reveal>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="FG วันนี้" value={`${n0(st.fg)} PCS`} color="#16a34a" />
            <Stat label="NG วันนี้" value={`${n0(st.ng)} PCS`} color={st.ng ? "#dc2626" : undefined} />
            <Stat label="กล่องครบ" value={`${n0(st.boxes)} กล่อง`} />
            <Stat label="EFFICIENCY" value={eff === null ? "-" : `${eff.toFixed(1)}%`} color={eff === null ? undefined : effColor(eff)} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Reveal>
              <Panel
                title="การ์ดที่ทำวันนี้"
                subtitle="Kanban / ชิ้นส่วน / FG / NG ของแต่ละใบที่จุดนี้ · ล่าสุดอยู่บน"
                table={{ head: ["KANBAN", "PART A", "ใบ", "FG", "NG", "RUN MIN"], rows: worked.map((w) => [w.kanbanCode, w.partA ?? "-", `${w.no}/${w.total}`, w.fg, w.ng, Math.round(w.runSec / 60)]) }}
              >
                {worked.length === 0 ? (
                  <Empty>วันนี้จุดนี้ยังไม่ได้ทำการ์ดใด · จะขึ้นเมื่อพนักงานสแกนการ์ดแล้วกด RUN / FG / NG</Empty>
                ) : (
                  <ul className="grid max-h-[380px] gap-2 overflow-auto">
                    {worked.map((w) => (
                      <li key={w.cardId} className={`md-li ${w.cardId === d.state.cardId ? "is-cur" : ""}`}>
                        <span className="md-img">
                          <PartImg partId={w.partId} className="size-full !text-lg" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate font-mono">
                            {w.kanbanCode} · ใบ {w.no}/{w.total}
                          </b>
                          <small className="block truncate text-ink-soft">{[w.partA ? `PART A ${w.partA}` : null, w.name].filter(Boolean).join(" · ")}</small>
                          <small className="block text-ink-soft">
                            {w.firstAt ? hm(w.firstAt) : "-"}–{w.lastAt ? hm(w.lastAt) : "-"} · RUN {n0(Math.round(w.runSec / 60))} นาที
                          </small>
                        </span>
                        <span className="ml-auto text-right font-mono text-[12px] font-extrabold">
                          <span className="block text-[#16a34a]">FG {n0(w.fg)}</span>
                          <span className="block" style={{ color: w.ng ? "#db2777" : undefined }}>
                            NG {n0(w.ng)}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </Reveal>
            <Reveal i={1}>
              <Panel
                title="NG วันนี้"
                subtitle="ชิ้นเสียแยกตามการ์ด / สาเหตุ / พนักงาน"
                table={{ head: ["เวลา", "KANBAN", "ใบ", "สาเหตุ", "PCS", "พนักงาน"], rows: ngs.map((x) => [hm(x.lastAt), x.kanbanCode, `${x.no}/${x.total}`, x.reason ?? "ไม่ระบุสาเหตุ", x.pcs, x.operatorName ?? "-"]) }}
              >
                {ngs.length === 0 ? (
                  <Empty>วันนี้จุดนี้ยังไม่มี NG</Empty>
                ) : (
                  <ul className="grid max-h-[380px] gap-2 overflow-auto">
                    {ngs.map((x) => (
                      <li key={x.id} className="md-li">
                        <span className="min-w-0 flex-1">
                          <b className="block truncate">
                            {x.reason ?? "ไม่ระบุสาเหตุ"}
                            {x.grp ? <small className="ml-1 text-ink-soft">{x.grp}</small> : null}
                          </b>
                          <small className="block truncate text-ink-soft">
                            <span className="font-mono">{x.kanbanCode}</span> ใบ {x.no}/{x.total}
                            {x.partA ? ` · ${x.partA}` : ""} · {hm(x.firstAt)}
                            {x.lastAt !== x.firstAt ? `–${hm(x.lastAt)}` : ""}
                            {x.operatorName ? ` · ${x.operatorName}` : ""}
                          </small>
                        </span>
                        <b className="ml-auto font-mono text-[13px] text-[#db2777]">{n0(x.pcs)} PCS</b>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </Reveal>
          </div>

          <Reveal>
            <Panel title="TIMELINE วันนี้" subtitle="สถานะของจุดนี้ตามเวลา · ชี้ที่แถบเพื่อดูรายละเอียด">
              <Timeline segs={segs} now={Date.parse(d.serverNow)} />
            </Panel>
          </Reveal>

          <div className="grid gap-4 lg:grid-cols-2">
            <Reveal>
              <Panel title="สัดส่วนเวลาวันนี้" subtitle="นาที · RUN / BREAK / REPAIR / CHANGEOVER / IDLE">
                <Donut slices={slices} title="TOTAL" unit="MIN" />
              </Panel>
            </Reveal>
            <Reveal i={1}>
              <Panel
                title="การ์ดที่รอที่จุดนี้"
                subtitle="คิวงานตอนนี้: รอผลิต / กำลังผลิต / รอสั่งผลิต"
                table={{ head: ["KANBAN", "ใบ", "PCS", "สถานะ"], rows: d.cards.map((c) => [c.kanbanCode, `${c.no}/${c.total}`, `${c.fg}/${c.perBox}`, c.state === "WORK" ? (c.fg > 0 ? "กำลังผลิต" : "รอผลิต") : "รอสั่งผลิต"]) }}
              >
                {d.cards.length === 0 ? (
                  <Empty>ตอนนี้ไม่มีการ์ดรอที่จุดนี้</Empty>
                ) : (
                  <ul className="grid gap-2">
                    {d.cards.map((c) => (
                      <li key={c.cardId} className={`md-li ${c.cardId === d.state.cardId ? "is-cur" : ""}`}>
                        <b className="font-mono">{c.kanbanCode}</b>
                        <span className="truncate text-ink-soft">{c.partA || c.name}</span>
                        <span className="ml-auto font-mono text-[12px] font-extrabold">
                          {c.no}/{c.total} · {n0(c.fg)}/{n0(c.perBox)}
                        </span>
                        <em>{c.state === "WORK" ? (c.fg > 0 ? "กำลังผลิต" : "รอผลิต") : "รอสั่งผลิต"}</em>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </Reveal>
          </div>

          <Reveal>
            <Panel
              title="LOG วันนี้"
              subtitle="ทุกช่วงสถานะวันนี้ · ล่าสุดอยู่บน"
              bodyClass="p-0"
              table={{ head: ["เวลา", "สถานะ", "วินาที", "KANBAN", "พนักงาน"], rows: (v?.logs ?? []).map((l) => [hm(l.at), l.kind, l.seconds, l.kanbanCode, l.operatorName ?? "-"]) }}
            >
              {(v?.logs ?? []).length === 0 ? (
                <Empty>ยังไม่มี LOG วันนี้</Empty>
              ) : (
                <div className="max-h-[360px] overflow-auto">
                  <table className="md-log">
                    <thead>
                      <tr>
                        <th>เวลา</th>
                        <th>สถานะ</th>
                        <th>ระยะเวลา</th>
                        <th>KANBAN</th>
                        <th>พนักงาน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(v?.logs ?? []).map((l) => (
                        <tr key={l.id}>
                          <td className="font-mono">{hm(l.at)}</td>
                          <td>
                            <span className="md-dot" style={{ background: MODE[l.kind]?.color }} />
                            {MODE[l.kind]?.label ?? l.kind}
                            {l.reason ? ` · ${l.reason}` : ""}
                            {l.grp ? ` (${l.grp})` : ""}
                          </td>
                          <td className="font-mono">{fmt(l.seconds)}</td>
                          <td className="font-mono">
                            {l.kanbanCode}
                            {l.no ? ` #${l.no}` : ""}
                          </td>
                          <td>{l.operatorName ?? "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </Reveal>
        </div>
      )}
    </PageBody>
  );
}

function mergeOverview(prev: Overview | null, r: Overview): Overview {
  if (!prev) return r;
  const next: Overview = {
    ...r,
    points: mergeByKey(prev.points, r.points, (p) => p.code),
    facts: mergeFacts(prev.facts, r.facts),
    orders: mergeOrders(prev.orders, r.orders),
    oee: keep(prev.oee, r.oee),
    kpi: keep(prev.kpi, r.kpi),
    byZone: keep(prev.byZone, r.byZone),
    hours: keep(prev.hours, r.hours),
    split: keep(prev.split, r.split),
    zones: keep(prev.zones, r.zones),
    zoneOnline: keep(prev.zoneOnline, r.zoneOnline),
    summary: keep(prev.summary, r.summary),
    problems: mergeProblems(prev.problems, r.problems),
  };
  return (Object.keys(next) as (keyof Overview)[]).every((k) => k === "serverNow" || next[k] === prev[k]) ? prev : next;
}

const NO_ORDERS: Record<number, OrderSum> = {};

export default function MfgDashboard() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const reduce = useReducedMotion();
  // KANBAN section (was /mfg/kanban) reads api/kanban: same rights as that API (MFG_KANBAN / MASTER DATA / MFG_KANBAN_ACC)
  const can = useAuth().me?.can;
  const canKanban = !!(can?.mfgKanban || can?.masterData || can?.mfgKanbanAcc);
  const navSections = useMemo(() => (canKanban ? SECTIONS : SECTIONS.filter((x) => x.v !== "kanban")), [canKanban]);
  const view = params.get("view") === "group" ? "group" : "overview";
  const zone = params.get("zone") || "ALL";
  const point = params.get("point");
  const date = params.get("date") ?? ""; // "" = today (live) · yyyy-MM-dd = history

  const href = useCallback(
    (o: { view?: string; zone?: string; point?: string; date?: string }) => {
      const m = { view: view === "group" ? "group" : "", zone: zone === "ALL" ? "" : zone, point: point ?? "", date, ...o };
      const p = new URLSearchParams();
      for (const [k, x] of Object.entries(m)) if (x && x !== "ALL" && x !== "overview") p.set(k, x);
      const s = p.toString();
      return `${pathname}${s ? `?${s}` : ""}`;
    },
    [pathname, view, zone, point, date],
  );

  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const offRef = useRef(0);
  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const r = await api<Overview>("/mfg/dashboard", { query: { ...(zone === "ALL" ? {} : { zone }), ...(date ? { date } : {}) } });
      if (id !== reqId.current) return;
      offRef.current = Date.parse(r.serverNow) - Date.now();
      setData((prev) => {
        if (prev) {
          flashKeys(changedKeys(prev.points, r.points, (x) => x.code), "data-pt");
          flashKeys(changedKeys(prev.orders, r.orders, (x) => x.id), "data-ord");
        }
        return mergeOverview(prev, r);
      });
      setErr(null);
    } catch (e) {
      if (id === reqId.current) setErr((e as Error).message);
    }
  }, [zone, date]);
  useEffect(() => {
    if (point) return;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load, point]);
  // every FG / NG press sends "kanban": coalesce a burst into one reload (at most one per 1.5 s); history days do not change
  const burst = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (burst.current && clearTimeout(burst.current)), []);
  useLive(["kanban"], () => {
    if (point || date || burst.current) return;
    burst.current = setTimeout(() => {
      burst.current = null;
      void load();
    }, 1500);
  });

  // ---------- cross-filter: zone lives in the URL (also filters the point cards), the rest is local; a click on the same mark again clears it
  const [fx, setFx] = useState<Filter>({});
  const filter = useMemo<Filter>(() => ({ ...fx, zone: zone === "ALL" ? undefined : zone }), [fx, zone]);
  const setZone = useCallback((z: string) => router.replace(href({ zone: z === zone ? "" : z }), { scroll: false }), [router, href, zone]);
  const pick = useCallback<Pick>(
    (f) => {
      if (f.zone !== undefined) return setZone(f.zone);
      setFx((prev) => {
        const keys = Object.keys(f) as (keyof Filter)[];
        const same = keys.every((k) => prev[k] === f[k]);
        const next = { ...prev };
        for (const k of keys) {
          if (same) delete next[k];
          else (next as Record<string, unknown>)[k] = f[k];
        }
        return next;
      });
    },
    [setZone],
  );
  const clearAll = useCallback(() => {
    setFx({});
    if (zone !== "ALL") setZone(zone);
  }, [zone, setZone]);

  const facts = data?.facts;
  const dfx = useDeferredValue(filter);
  const agg = useMemo(() => (facts ? aggregate(facts.time, facts.moves, dfx) : null), [facts, dfx]);
  const top = useMemo(() => (agg ? tops(agg) : null), [agg]);
  const orderOf = useMemo(() => (data ? Object.fromEntries(data.orders.map((o) => [o.id, o])) : NO_ORDERS), [data]);
  const anyFilter = Object.values(filter).some((v) => v !== undefined);
  const orders = useMemo(() => (!data || !agg ? [] : anyFilter ? data.orders.filter((o) => agg.orders.has(o.id)) : data.orders), [data, agg, anyFilter]);
  const oeeScope = useMemo(() => {
    if (!data) return { row: null, label: "" };
    if (filter.point) return { row: data.oee.points.find((p) => p.key === filter.point) ?? null, label: `POINT ${filter.point}` };
    if (filter.zone) return { row: data.oee.zones.find((z) => z.key === filter.zone) ?? null, label: `ZONE ${filter.zone}` };
    return { row: data.oee.all, label: "ทั้งโรงงาน" };
  }, [data, filter.point, filter.zone]);
  const allPts = useMemo(() => (facts ? aggregate(facts.time, facts.moves, {}).points : []), [facts]);
  const zstats = useMemo(() => (data ? zoneStats(allPts, data.oee.zones, data.oee.points, data.zoneOnline) : []), [data, allPts]);
  const oeePoints = useMemo(() => (data ? data.oee.points.filter((p) => !filter.zone || p.zone === filter.zone) : []), [data, filter.zone]);

  const chips = useMemo(() => {
    const c: { label: string; clear: () => void }[] = [];
    const un = (k: keyof Filter) => () => setFx((p) => ({ ...p, [k]: undefined }));
    if (filter.zone) c.push({ label: `ZONE ${filter.zone}`, clear: () => setZone(filter.zone!) });
    if (filter.point) c.push({ label: `POINT ${filter.point}`, clear: un("point") });
    if (filter.hour != null) c.push({ label: `HOUR ${hh(filter.hour)}`, clear: un("hour") });
    if (filter.kind) c.push({ label: filter.kind, clear: un("kind") });
    if (filter.group) c.push({ label: filter.group, clear: un("group") });
    if (filter.reason) c.push({ label: filter.reason, clear: un("reason") });
    if (filter.order != null) c.push({ label: orderOf[filter.order]?.kanbanCode ?? `ORDER #${filter.order}`, clear: un("order") });
    if (filter.op) c.push({ label: `👤 ${filter.op}`, clear: un("op") });
    return c;
  }, [filter, orderOf, setZone]);

  const zoneOpts = useMemo(() => [{ value: "ALL", label: "ALL ZONES" }, ...(data?.zones ?? []).map((z) => ({ value: z, label: z }))], [data]);
  const sections = useMemo(() => {
    const m = new Map<string, PointRow[]>();
    for (const p of data?.points ?? []) {
      const k = view === "group" ? groupOf(p.zone) : p.zone;
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data, view]);

  // /mfg/kanban redirects to #kanban: the section exists only after the first load, so glide there once
  const ready = !!data;
  useEffect(() => {
    if (ready && !point && window.location.hash === "#kanban") jumpTo("kanban", reduce);
  }, [ready, point, reduce]);

  if (point) return <PointDetail code={point} back={href({ point: "" })} />;

  const k = data?.kpi;
  const a = agg;
  const cov = a?.coverage;
  return (
    <PageBody className="md-gray md-partner kb">
      <PageHeader icon="/icons/Dashboard.png" title="PRODUCTION DASHBOARD" subtitle={date ? `ย้อนหลังวันที่ ${date} · ดูอย่างเดียว` : "ภาพรวมโรงงานวันนี้ · อัพเดทสด · กดกราฟ / การ์ดเพื่อกรองทุกส่วน (ดูอย่างเดียว)"} />
      {!data || !k || !a || !top ? (
        err ? <Empty>
          โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่
          <br />
          <button type="button" className="fill-btn is-sm mt-3" onClick={() => void load()}>
            RETRY
          </button>
        </Empty> : <Loading />
      ) : (
        <div className="flex flex-col gap-5">
          {err && <p className="kbb-warn" role="status">ข้อมูลอาจไม่ล่าสุด · เชื่อมต่อไม่ได้ ลองใหม่อัตโนมัติเมื่อมีการอัพเดท</p>}
          <StickyBar chips={chips} onClear={clearAll} sections={navSections} />

          <Section id="kpi" title="OVERVIEW" hint={anyFilter ? "ตัวเลขตามตัวกรองที่เลือก" : "ทั้งโรงงาน"}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
              <KpiCard i={0} label="POINTS ONLINE" value={k.pointsOnline} total={k.pointsTotal} totalLabel="POINTS" tone="success" hint="จุดงานที่มีพนักงานสแกนบัตรอยู่" onClick={() => jumpTo("points", reduce)} />
              <KpiCard i={1} label="CARDS DONE" value={k.cardsDone} tone="info" hint="การ์ดที่ผลิตครบทุกจุดวันนี้ (ทั้งโรงงาน)" onClick={() => jumpTo("orders", reduce)} />
              <KpiCard i={2} label="FG PCS" value={a.fg} spark={a.fgH} tone="deep" hint="ชิ้นงานดี (FG) ตามตัวกรอง" onClick={() => jumpTo("detail", reduce)} />
              <KpiCard i={3} label="NG PCS" value={a.ng} spark={a.ngH} tone="danger" hint="ชิ้นงานเสีย (NG) ตามตัวกรอง" onClick={() => jumpTo("ng", reduce)} />
              <KpiCard i={4} label="YIELD %" value={a.yield == null ? 0 : Math.round(a.yield)} text={a.yield == null ? "-" : undefined} tone="accent" hint={a.yield == null ? "FG / (FG + NG)" : `FG / (FG + NG) = ${a.yield.toFixed(1)}%`} onClick={() => jumpTo("ng", reduce)} />
              <KpiCard i={5} label="AVG EFFICIENCY %" value={a.eff == null ? 0 : Math.round(a.eff)} text={a.eff == null ? "-" : undefined} tone="warning" hint={a.eff == null ? "เวลา RUN / เวลาทั้งหมดที่บันทึก" : `เวลา RUN / เวลาทั้งหมดที่บันทึก = ${a.eff.toFixed(1)}%`} onClick={() => jumpTo("oee", reduce)} />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <Reveal>
                <Panel title="EFFICIENCY BY ZONE" subtitle="% เวลา RUN · กดแท่งเพื่อเลือก ZONE" table={{ head: ["ZONE", "EFF %"], rows: a.zones.map((z) => [z.zone, z.eff]) }}>
                  <Columns labels={a.zones.map((z) => z.zone)} series={[{ name: "EFFICIENCY %", color: "#2563eb", values: a.zones.map((z) => z.eff) }]} height={220} onPick={(i) => setZone(a.zones[i].zone)} active={a.zones.findIndex((z) => z.zone === zone)} empty="ยังไม่มีเวลาที่บันทึก" />
                </Panel>
              </Reveal>
              <Reveal i={1}>
                <Panel title="FG PER HOUR" subtitle="ชิ้นงานดีต่อชั่วโมง · กดแท่งเพื่อกรองชั่วโมง" table={{ head: ["HOUR", "FG"], rows: a.fgH.map((n, h) => [hh(h), n]) }}>
                  <Columns labels={a.fgH.map((_, h) => String(h).padStart(2, "0"))} series={[{ name: "FG", color: "#8b5cf6", values: a.fgH }]} height={220} onPick={(h) => pick({ hour: h })} active={filter.hour ?? null} empty="ยังไม่มีการนับ" />
                </Panel>
              </Reveal>
              <Reveal i={2}>
                <Panel title="TIME SPLIT" subtitle="นาที · กดเพื่อกรองสถานะ">
                  <Donut title="TOTAL" unit=" MIN" active={filter.kind ?? null} onPick={(m) => pick({ kind: m as Mode })} slices={(["RUN", ...LOSS_KINDS] as Mode[]).map((m) => ({ key: m, label: `${m} · ${MODE[m].label}`, value: Math.round(a.kinds[m] / 60), color: MODE[m].color }))} />
                </Panel>
              </Reveal>
            </div>
          </Section>

          <Section id="oee" title="OEE" hint="AVAILABILITY × PERFORMANCE × QUALITY · ทั้งวัน (ตัวกรองชั่วโมง / สาเหตุไม่มีผลกับส่วนนี้)">
            <OeeSection scope={oeeScope.row} scopeLabel={oeeScope.label} zones={data.oee.zones} points={oeePoints} filter={filter} pick={pick} onZone={setZone} />
          </Section>

          <Section id="zones" title="ZONE EFFICIENCY" hint="ประสิทธิภาพแต่ละ ZONE ทั้งวัน · กดการ์ดเพื่อกรองทั้งหน้าด้วย ZONE นั้น">
            <ZoneSection zones={zstats} active={filter.zone ?? null} onZone={setZone} />
          </Section>

          <Section id="loss" title="LOSS TIME" hint="เวลาที่ไม่ได้ผลิต แยกตามกลุ่ม OEE / สาเหตุ / จุดงาน × ชั่วโมง">
            <LossSection kinds={a.kinds} lossGroup={a.lossGroup} lossReason={a.lossReason} reasonGroup={a.reasonGroup} points={a.points} filter={filter} pick={pick} />
          </Section>

          <Section id="ng" title="NG" hint="ชิ้นงานเสียตามสาเหตุ / ชั่วโมง / Kanban">
            <NgSection ngGroup={a.ngGroup} ngReason={a.ngReason} reasonGroup={a.reasonGroup} ngH={a.ngH} ngOrder={a.ngOrder} orderName={orderOf} filter={filter} pick={pick} />
          </Section>

          <Section id="problems" title="PROBLEMS" hint="รายการปัญหาทีละครั้ง: จุดงาน เวลา Kanban การ์ด สาเหตุ ระยะเวลา / จำนวน NG · ตามตัวกรองเดียวกับกราฟ">
            <ProblemSection items={data.problems} filter={filter} pick={pick} />
          </Section>

          <Section id="top" title="TOP 5" hint="ดีที่สุด / แย่ที่สุด · กดเพื่อกรอง">
            <TopSection t={top} filter={filter} pick={pick} />
          </Section>

          <Section id="orders" title="ORDER SUMMARY" hint="สั่งผลิต (การ์ด × ชิ้น/กล่อง) เทียบ FG ที่จุดสุดท้าย / NG / คงเหลือ + สาเหตุจากข้อมูลจริง">
            <OrderSection orders={orders} filter={filter} pick={pick} />
          </Section>

          <Section id="points" title="POINTS" hint={date ? "จุดงานที่มีพนักงานล็อกอินวันนั้น" : "จุดงานที่มีพนักงานล็อกอิน · กดเพื่อดูสด"}>
            <div className="md-tools">
              <div className="flex gap-2" role="group" aria-label="มุมมอง">
                {(["overview", "group"] as const).map((v) => (
                  <Link key={v} href={href({ view: v })} replace scroll={false} className={`fill-btn is-sm ${view === v ? "is-on" : ""}`} aria-current={view === v ? "true" : undefined}>
                    {v === "overview" ? "OVERVIEW" : "BY GROUP"}
                  </Link>
                ))}
              </div>
              <div className="md-sel">
                <Select value={zone} onChange={(z) => router.replace(href({ zone: z }), { scroll: false })} ariaLabel="ZONE" options={zoneOpts} />
              </div>
              <label className="md-date">
                <span>DATE</span>
                <input type="date" value={date || localDay()} max={localDay()} onChange={(e) => router.replace(href({ date: !e.target.value || e.target.value >= localDay() ? "" : e.target.value }), { scroll: false })} />
              </label>
              {date && (
                <Link href={href({ date: "" })} replace scroll={false} className="fill-btn is-sm">
                  ● TODAY
                </Link>
              )}
              <span className="ml-auto text-[12px] font-extrabold text-ink-soft">
                {n0(data.points.length)} {date ? "จุดงานที่ทำงานวันนั้น" : "จุดงานออนไลน์"}
              </span>
            </div>
            {sections.length === 0 ? (
              <Empty>{zone === "ALL" ? "ยังไม่มีจุดงานที่มีพนักงานล็อกอิน" : `ZONE ${zone} ไม่มีจุดงานที่มีพนักงานล็อกอิน`}</Empty>
            ) : (
              sections.map(([title, rows], i) => (
                <Reveal key={title} i={Math.min(i, 4)}>
                  <section className="md-sec">
                    <h3>
                      {view === "group" ? "GROUP" : "ZONE"} <span>{title}</span>
                      <i>{view === "group" ? [...new Set(rows.map((r) => deptOf(r.zone)))].join(" · ") : `${rows.length} จุด`}</i>
                    </h3>
                    <div className="md-grid">
                      {rows.map((p) => (
                        <PointTile key={p.code} p={p} href={href({ point: p.code })} offRef={offRef} />
                      ))}
                    </div>
                  </section>
                </Reveal>
              ))
            )}
          </Section>

          <Section id="detail" title="DETAIL" hint="จุดงาน × ชั่วโมง ตามตัวกรองเดียวกับกราฟด้านบน">
            <DetailTable rows={a.rows} pick={pick} />
            <p className="md-cov">
              <b>DATA COVERAGE</b> ข้อมูลจริงจาก LOG หน้างาน (WorkLogs / CardMoves) ของวันนั้น · เวลาแบ่งตามชั่วโมงนาฬิกาที่เกิดจริง · PERFORMANCE เทียบกับชั่วโมงที่ดีที่สุดของจุดนั้นเอง (ยังไม่มี Cycle time มาตรฐาน) · BREAK = หยุดตามแผน ไม่นับใน AVAILABILITY
              {cov && cov.lossAll > 0 ? ` · เวลาเสียที่ไม่ระบุสาเหตุ ${Math.round((cov.lossNoReason / cov.lossAll) * 100)}%` : ""}
              {cov && cov.ngNoReason > 0 ? ` · NG ไม่ระบุสาเหตุ ${n0(cov.ngNoReason)} ชิ้น` : ""}
              {!data.reasons ? " · ยังไม่ได้รันสคริปต์ 128 (สาเหตุ OEE) จึงแยกตามสาเหตุไม่ได้" : ""}
            </p>
          </Section>

          {canKanban && (
            <Section id="kanban" title="KANBAN" hint={`สถานะ Kanban / การ์ด ณ ตอนนี้${date ? " (ไม่ขึ้นกับวันที่ที่เลือก)" : ""} · ตาม ZONE ที่เลือก`}>
              <KanbanSection zone={filter.zone} onZone={setZone} />
            </Section>
          )}

          <Section id="summary" title={date ? "DAY SUMMARY" : "TODAY SUMMARY"} hint="ตัวเลขสรุปสำหรับผู้บริหาร · ทั้งโรงงาน เทียบกับวันก่อนหน้า (ไม่ขึ้นกับตัวกรอง)">
            <SummarySection day={data.summary.day} prev={data.summary.prev} dayLabel={date ? date : "TODAY"} prevLabel={date ? prevDay(date) : "YESTERDAY"} />
          </Section>
        </div>
      )}
    </PageBody>
  );
}
