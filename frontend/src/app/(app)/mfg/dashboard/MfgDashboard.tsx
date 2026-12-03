"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeList } from "@/lib/liveRows";
import { AreaChart, Columns, Donut, Reveal } from "../../cims/stock-intel/IntelCharts";
import { KpiCard, Panel } from "../../cims/stock-intel/IntelPanel";
import { n0, PartImg } from "../kanban/shared";
import { deptOf, groupOf } from "../kanban/zoneKey";
import "./mfgdash.css";

// 📊 PRODUCTION › DASHBOARD (PLAN-production-floor.md S9, read-only) · API api/mfg/dashboard (?zone=) + api/mfg/dashboard/point?code=
//   whole-floor KPI + charts · OVERVIEW / BY GROUP toggle + ZONE Select → point cards (only points with an operator logged in) · click = live read-only detail of that point + BACK
//   view state lives in the URL (?view=group&zone=…&point=…) and is read from useSearchParams, so BACK / Link only change the query
//   timers: server `since` + clock offset (serverNow), ticked in <Elapsed> so a card re-renders only itself; live answers keep unchanged point objects (mergeList) and flash the changed ones
type Mode = "IDLE" | "RUN" | "BREAK" | "REPAIR" | "CHANGEOVER";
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
};
type WCard = { cardId: number; no: number; total: number; kanbanCode: string; name: string; partId: number | null; partA: string | null; perBox: number; plannedStart: string | null; at: string | null; fg: number; ng: number; state: "WORK" | "WAIT" | "BUFFER" };
type Detail = {
  detail: {
    point: { code: string; zone: string; name: string | null; kind: string };
    cards: WCard[];
    state: { mode: Mode; since: string | null; reason: string | null; cardId: number | null };
    serverNow: string;
    stats: { run: number; brk: number; repair: number; changeover: number; idle: number; fg: number; ng: number; boxes: number };
  };
  operator: { userId: string; name: string; position: string | null; since: string } | null;
  logs: { id: number; kind: Mode; seconds: number; reason: string | null; at: string; kanbanCode: string; no: number | null; operatorName: string | null }[];
};

const MODE: Record<Mode, { label: string; color: string }> = {
  RUN: { label: "กำลังผลิต", color: "#16a34a" },
  BREAK: { label: "พัก", color: "#d97706" },
  REPAIR: { label: "ซ่อม", color: "#dc2626" },
  CHANGEOVER: { label: "เปลี่ยนรุ่น", color: "#2563eb" },
  IDLE: { label: "ว่าง", color: "#71717a" },
};
const fmt = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
const localDay = () => new Date().toLocaleDateString("sv-SE"); // yyyy-MM-dd of this device
const effColor = (v: number) => (v >= 80 ? "#16a34a" : v >= 60 ? "#ca8a04" : "#dc2626");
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
        <p className="md-job text-[12px] font-semibold text-ink-soft">ยังไม่ได้เริ่มการ์ดใด</p>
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
  useLive(["kanban"], load);

  const d = v?.detail;
  const cur = d?.cards.find((c) => c.cardId === d.state.cardId) ?? null;
  const st = d?.stats;
  const total = st ? st.run + st.brk + st.repair + st.changeover + st.idle : 0;
  const eff = st && total ? Math.round((st.run / total) * 1000) / 10 : null;
  const mode = d?.state.mode ?? "IDLE";
  const pct = cur && cur.perBox ? Math.min(100, Math.round((cur.fg / cur.perBox) * 100)) : 0;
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
        <PageHeader icon="/icons/Dashboard.png" title={code} subtitle={d ? `ZONE ${d.point.zone}${d.point.name ? ` · ${d.point.name}` : ""} · ดูอย่างเดียว · อัพเดทสด` : "กำลังโหลด…"} />
      </div>
      {!d || !st ? (
        err ? <Empty>{err}</Empty> : <Loading />
      ) : (
        <div className="flex flex-col gap-4">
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
                  <p className="text-[13px] font-semibold text-ink-soft">ยังไม่ได้เริ่มการ์ดใด</p>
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
              <Panel title="สัดส่วนเวลาวันนี้" subtitle="นาที · RUN / BREAK / REPAIR / CHANGEOVER / IDLE">
                <Donut slices={slices} title="TOTAL" unit="MIN" />
              </Panel>
            </Reveal>
            <Reveal i={1}>
              <Panel
                title="การ์ดของจุดนี้"
                subtitle="รอผลิต / กำลังผลิต / รอสั่งผลิต"
                table={{ head: ["KANBAN", "ใบ", "PCS", "สถานะ"], rows: d.cards.map((c) => [c.kanbanCode, `${c.no}/${c.total}`, `${c.fg}/${c.perBox}`, c.state === "WORK" ? (c.fg > 0 ? "กำลังผลิต" : "รอผลิต") : "รอสั่งผลิต"]) }}
              >
                {d.cards.length === 0 ? (
                  <Empty>ไม่มีการ์ดที่จุดนี้</Empty>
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
              subtitle="40 รายการล่าสุด · ล่าสุดอยู่บน"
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

export default function MfgDashboard() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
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
        if (prev) flashKeys(changedKeys(prev.points, r.points, (x) => x.code), "data-pt");
        return mergeList(prev, r, "points", (x) => x.code, ["serverNow"]);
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
  useLive(["kanban"], () => (point || date ? undefined : load())); // history days do not change

  const zoneOpts = useMemo(() => [{ value: "ALL", label: "ALL ZONES" }, ...(data?.zones ?? []).map((z) => ({ value: z, label: z }))], [data]);
  const sections = useMemo(() => {
    const m = new Map<string, PointRow[]>();
    for (const p of data?.points ?? []) {
      const k = view === "group" ? groupOf(p.zone) : p.zone;
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data, view]);

  if (point) return <PointDetail code={point} back={href({ point: "" })} />;

  const k = data?.kpi;
  const byZone = data?.byZone ?? [];
  return (
    <PageBody className="md-gray md-partner kb">
      <PageHeader icon="/icons/Dashboard.png" title="PRODUCTION DASHBOARD" subtitle={date ? `ย้อนหลังวันที่ ${date} · จุดงานที่มีพนักงานล็อกอินวันนั้น (ดูอย่างเดียว)` : "ภาพรวมโรงงานวันนี้ · จุดงานที่มีพนักงานล็อกอิน · กดที่จุดงานเพื่อดูสด (ดูอย่างเดียว)"} />
      {!data || !k ? (
        err ? <Empty>{err}</Empty> : <Loading />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
            <KpiCard i={0} label="POINTS ONLINE" value={k.pointsOnline} total={k.pointsTotal} totalLabel="POINTS" tone="success" hint="จุดงานที่มีพนักงานสแกนบัตรอยู่" />
            <KpiCard i={1} label="CARDS DONE" value={k.cardsDone} tone="info" hint="การ์ดที่ผลิตครบทุกจุดวันนี้" />
            <KpiCard i={2} label="FG PCS" value={k.fg} tone="deep" hint="ชิ้นงานดี (FG) ที่นับวันนี้" />
            <KpiCard i={3} label="NG PCS" value={k.ng} tone="danger" hint="ชิ้นงานเสีย (NG) วันนี้" />
            <KpiCard i={4} label="YIELD" value={k.yield ?? 0} text={k.yield === null ? "-" : `${k.yield.toFixed(1)}%`} tone="accent" hint="FG / (FG + NG)" />
            <KpiCard i={5} label="AVG EFFICIENCY" value={k.efficiency ?? 0} text={k.efficiency === null ? "-" : `${k.efficiency.toFixed(1)}%`} tone="warning" hint="เวลา RUN / เวลาทั้งหมดที่บันทึก (ทุกจุด)" />
          </div>

          {view === "overview" && (
            <div className="grid gap-4 lg:grid-cols-3">
              <Reveal>
                <Panel title="EFFICIENCY BY ZONE" subtitle="% เวลา RUN · กดแท่งเพื่อเลือก ZONE" table={{ head: ["ZONE", "EFF %"], rows: byZone.map((z) => [z.zone, z.eff]) }}>
                  <Columns labels={byZone.map((z) => z.zone)} series={[{ name: "EFFICIENCY %", color: "#2563eb", values: byZone.map((z) => z.eff) }]} height={220} onPick={(i) => router.replace(href({ zone: byZone[i].zone }), { scroll: false })} active={byZone.findIndex((z) => z.zone === zone)} empty="ยังไม่มีเวลาที่บันทึกวันนี้" />
                </Panel>
              </Reveal>
              <Reveal i={1}>
                <Panel title="FG PER HOUR" subtitle="ชิ้นงานดีต่อชั่วโมง · วันนี้" table={{ head: ["HOUR", "FG"], rows: data.hours.map((n, h) => [`${String(h).padStart(2, "0")}:00`, n]) }}>
                  <AreaChart labels={data.hours.map((_, h) => String(h).padStart(2, "0"))} series={[{ name: "FG", color: "#8b5cf6", values: data.hours }]} height={220} empty="ยังไม่มีการนับวันนี้" />
                </Panel>
              </Reveal>
              <Reveal i={2}>
                <Panel title="TIME SPLIT" subtitle="นาที · ทุกจุดงานวันนี้">
                  <Donut
                    title="TOTAL"
                    unit="MIN"
                    slices={[
                      { key: "run", label: "RUN · ผลิต", value: Math.round(data.split.run / 60), color: MODE.RUN.color },
                      { key: "brk", label: "BREAK · พัก", value: Math.round(data.split.brk / 60), color: MODE.BREAK.color },
                      { key: "repair", label: "REPAIR · ซ่อม", value: Math.round(data.split.repair / 60), color: MODE.REPAIR.color },
                      { key: "co", label: "CHANGEOVER · เปลี่ยนรุ่น", value: Math.round(data.split.changeover / 60), color: MODE.CHANGEOVER.color },
                      { key: "idle", label: "IDLE · ว่าง", value: Math.round(data.split.idle / 60), color: MODE.IDLE.color },
                    ]}
                  />
                </Panel>
              </Reveal>
            </div>
          )}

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
            <span className="ml-auto text-[12px] font-extrabold text-ink-soft">{n0(data.points.length)} {date ? "จุดงานที่ทำงานวันนั้น" : "จุดงานออนไลน์"}</span>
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
        </div>
      )}
    </PageBody>
  );
}
