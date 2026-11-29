"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PillSwitch } from "@/components/charts/ChartHeader";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { DateRange } from "@/components/forms/DateRange";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox, Stat } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { ApiError, download } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { daysAgo, today } from "@/lib/format";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { DUR, EASE } from "@/lib/motion";
import {
  BUCKETS, COVERAGE_TIP, MOVE_LABEL, STATUS_COLOR, STATUS_LABEL, baseRows, exportQuery, fetchIntel, fmtDur, fmtN, matchSearch,
  type Coverage, type Filters, type IntelData, type PartRow, type Status, type Tab,
} from "@/lib/stockIntel";
import { AreaChart, BLUE, BarList, Bullets, Columns, CountUp, Donut, Gauge, Heatmap, Legend, Lollipop, Rings, Scatter, StackBars, Treemap } from "./IntelCharts";
import { RiskCards } from "./RiskCards";
import { PartDrawer } from "./PartDrawer";
import { COLS, DEFAULT_SORT, PartTable, sortRows } from "./PartTable";
import { exportPdf, PDF_MAX_ROWS } from "./pdf";

const TABS: { v: Tab; l: string }[] = [
  { v: "health", l: "HEALTH" },
  { v: "min", l: "MIN PERFORMANCE" },
  { v: "movement", l: "MOVEMENT" },
  { v: "optimization", l: "OPTIMIZATION" },
];
const STATUSES: Status[] = ["HEALTHY", "LOW", "CRITICAL", "OVER", "NO_CONFIG"];
const COV_COLOR: Record<Coverage, string> = { OK: "var(--success)", NO_MINMAX: "var(--warning)", NO_OUT_SCANS: "var(--warning)", NO_SCANS: "var(--danger)" };
const defFrom = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 2);
  return daysAgo(Math.round((Date.now() - d.getTime()) / 864e5));
};
type Tone = "primary" | "success" | "danger" | "warning" | "info" | "accent";
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayList = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00`), e = new Date(`${to}T00:00:00`); d <= e && out.length < 400; d.setDate(d.getDate() + 1)) out.push(ymd(d));
  return out;
};
const dd = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const SUGGEST_KIND: { key: string; label: string; test: (s: string) => boolean; color: string }[] = [
  { key: "SET", label: "SET MAX / MIN", test: (s) => s.startsWith("ตั้งค่า"), color: "#64748b" },
  { key: "LOWER", label: "LOWER MAX", test: (s) => s.startsWith("ลด MAX"), color: "var(--info)" },
  { key: "RAISE", label: "RAISE MIN", test: (s) => s.startsWith("เพิ่ม MIN"), color: "var(--accent)" },
  { key: "REORDER", label: "REORDER", test: (s) => s.startsWith("สั่งเติม"), color: "var(--danger)" },
  { key: "IDLE", label: "CHECK IDLE", test: (s) => s.startsWith("ไม่เคลื่อนไหว"), color: "var(--warning)" },
];
const bucketize = (vals: (number | null)[], edges: { l: string; t: (v: number | null) => boolean }[]) => edges.map((e) => vals.filter(e.t).length);
const IDLE_B = [
  { l: "0-7", t: (v: number | null) => v !== null && v <= 7 },
  { l: "8-30", t: (v: number | null) => v !== null && v > 7 && v <= 30 },
  { l: "31-60", t: (v: number | null) => v !== null && v > 30 && v <= 60 },
  { l: "61-90", t: (v: number | null) => v !== null && v > 60 && v <= 90 },
  { l: "90+", t: (v: number | null) => v !== null && v > 90 },
  { l: "NEVER", t: (v: number | null) => v === null },
];
const COVER_B = [
  { l: "< 7", t: (v: number | null) => v !== null && v < 7 },
  { l: "7-14", t: (v: number | null) => v !== null && v >= 7 && v < 15 },
  { l: "15-30", t: (v: number | null) => v !== null && v >= 15 && v <= 30 },
  { l: "31-60", t: (v: number | null) => v !== null && v > 30 && v <= 60 },
  { l: "60+", t: (v: number | null) => v !== null && v > 60 },
  { l: "NO DATA", t: (v: number | null) => v === null },
];
/** chart card that rises in, one after another */
function Rise({ i, className = "", children }: { i: number; className?: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={`min-w-0 ${className}`} initial={{ opacity: 0, y: reduce ? 0 : 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0.15 : 0.5, ease: EASE, delay: reduce ? 0 : Math.min(i * 0.08, 0.5) }}>
      {children}
    </motion.div>
  );
}
type Sort = { k: string; dir: 1 | -1 };

// 🧠 CIMS › STOCK INTELLIGENCE: HEALTH · MIN PERFORMANCE · MOVEMENT · OPTIMIZATION (read-only analytics over /api/stock-intel)
export default function StockIntelPage() {
  const { me, loading: authLoading } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const reduce = useReducedMotion();

  // filters live in the URL (read from useSearchParams, never copied into state)
  const tab = (TABS.find((t) => t.v === sp.get("tab"))?.v ?? "health") as Tab;
  const stocksQ = sp.get("stocks") ?? "";
  const filters: Filters = useMemo(
    () => ({ from: sp.get("from") || defFrom(), to: sp.get("to") || today(), stocks: stocksQ.split(",").filter(Boolean).map(Number).filter((n) => !Number.isNaN(n)), customer: sp.get("customer") ?? "" }),
    [sp, stocksQ],
  );
  const setQ = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) n.set(k, v);
      else n.delete(k);
    }
    router.replace(`${path}?${n}`, { scroll: false });
  };
  const fKey = `${filters.from}|${filters.to}|${filters.stocks.join(",")}|${filters.customer}`;

  const [data, setData] = useState<IntelData | null>(null);
  const [doneKey, setDoneKey] = useState("");
  const [denied, setDenied] = useState(false);
  const [allStocks, setAllStocks] = useState<IntelData["stocks"]>([]);
  const [allCust, setAllCust] = useState<string[]>([]);
  const [q, setQs] = useState("");
  const [bucket, setBucket] = useState<string | null>(null);
  const [wh, setWh] = useState<number | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT.health);
  const [open, setOpen] = useState<PartRow | null>(null);
  const [exporting, setExporting] = useState<"" | "xlsx" | "pdf">("");
  const seq = useRef(0);
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  });
  const busy = doneKey !== fKey; // loading until the response for the CURRENT filters has arrived

  const load = useCallback(
    async (quiet: boolean) => {
      const id = ++seq.current;
      const f = filtersRef.current;
      const key = `${f.from}|${f.to}|${f.stocks.join(",")}|${f.customer}`;
      try {
        const r = await fetchIntel(f);
        if (id !== seq.current) return;
        setData((prev) => {
          if (!prev) return r;
          const rows = mergeByKey(prev.rows, r.rows, (x) => x.key);
          if (quiet) flashKeys(changedKeys(prev.rows, r.rows, (x) => x.key));
          return { ...r, rows };
        });
        setAllStocks((p) => [...new Map([...p, ...r.stocks].map((s) => [s.stkId, s])).values()].sort((a, b) => a.code.localeCompare(b.code)));
        setAllCust((p) => [...new Set([...p, ...r.customers])].sort());
        setDenied(false);
      } catch (e) {
        if (id !== seq.current) return;
        if (e instanceof ApiError && e.status === 403) setDenied(true);
        else if (!quiet) toast.show("ERROR", (e as Error).message || "โหลดข้อมูล Stock Intelligence ไม่สำเร็จ", "error");
      } finally {
        if (id === seq.current) setDoneKey(key);
      }
    },
    [toast],
  );
  useEffect(() => {
    void load(false);
  }, [fKey, load]);
  // topics = the stock / min-report screens use (never the global "data"): quiet reload, rows merged, nothing replays
  useLive(["minreport", ...allStocks.map((s) => `store:${s.stkId}`)], () => load(true), 60000);

  const changeTab = (t: Tab) => {
    setBucket(null); setWh(null); setReason(null); setSort(DEFAULT_SORT[t]);
    setQ({ tab: t === "health" ? null : t });
  };
  const pick = (b: string | null, w: number | null = null, rs: string | null = null) => {
    setBucket(b); setWh(w); setReason(rs);
  };

  const rows = data?.rows;
  const scoped = useMemo(() => (rows ?? []).filter((r) => matchSearch(r, q)), [rows, q]);
  const shown = useMemo(() => {
    const t = bucket ? BUCKETS[tab][bucket]?.test : null;
    return baseRows(tab, scoped).filter((r) => (!t || t(r)) && (wh === null || r.stkId === wh) && (reason === null || r.lastReasonBase === reason));
  }, [scoped, tab, bucket, wh, reason]);
  const sortedShown = useMemo(() => sortRows(shown, COLS[tab], sort), [shown, tab, sort]);
  const onSort = (k: string) => setSort((s) => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: 1 }));

  const count = (f: (r: PartRow) => boolean) => scoped.filter(f).length;
  const sum = (f: (r: PartRow) => number) => scoped.reduce((a, r) => a + f(r), 0);
  const stockName = (id: number) => allStocks.find((s) => s.stkId === id)?.code ?? String(id);

  const filterText = `${filters.from} → ${filters.to}${filters.stocks.length ? ` · ${filters.stocks.map(stockName).join(", ")}` : ""}${filters.customer ? ` · ${filters.customer}` : ""}${q ? ` · "${q}"` : ""}${bucket ? ` · ${BUCKETS[tab][bucket]?.label}` : ""}`;
  const doExcel = async () => {
    setExporting("xlsx");
    try {
      await download("/stock-intel/export", exportQuery(filters, tab, bucket, { q, wh, reason }));
    } catch (e) {
      toast.show("ERROR", (e as Error).message || "Export Excel ไม่สำเร็จ", "error");
    } finally {
      setExporting("");
    }
  };
  const doPdf = async () => {
    setExporting("pdf");
    try {
      const r = await exportPdf(tab, `STOCK INTELLIGENCE • ${TABS.find((t) => t.v === tab)?.l}`, filterText, sortedShown);
      toast.show("PDF", r.cut ? `พิมพ์ ${r.rows} รายการแรกจาก ${sortedShown.length} (สูงสุด ${PDF_MAX_ROWS} รายการ) ใช้ EXCEL สำหรับทั้งหมด` : `สร้าง PDF แล้ว ${r.rows} รายการ`, r.cut ? "warn" : "ok");
    } catch (e) {
      toast.show("ERROR", (e as Error).message || "สร้าง PDF ไม่สำเร็จ", "error");
    } finally {
      setExporting("");
    }
  };

  if (!authLoading && ((me && !me.can.stockIntel) || denied)) return <PageBody><Empty>คุณไม่มีสิทธิ์ดู STOCK INTELLIGENCE (ติดต่อ Admin)</Empty></PageBody>;

  const tile = (b: string, label: string, value: React.ReactNode, tone: Tone, clickable = true) => (
    <Stat key={b} label={label} value={typeof value === "number" ? <CountUp value={value} /> : value} tone={tone} onClick={clickable ? () => pick(bucket === b ? null : b) : undefined} active={bucket === b} />
  );
  const min = data?.min;
  const tiles: React.ReactNode[] =
    tab === "health"
      ? [tile("HEALTHY", "HEALTHY", (count((r) => r.status === "HEALTHY")), "success"), tile("LOW", "LOW", (count((r) => r.status === "LOW")), "warning"), tile("CRITICAL", "CRITICAL", (count((r) => r.status === "CRITICAL")), "danger"), tile("OVER", "OVER", (count((r) => r.status === "OVER")), "info"), tile("NO_CONFIG", "NO CONFIG", (count((r) => r.status === "NO_CONFIG")), "primary")]
      : tab === "min"
        ? [tile("ALL", "TOTAL INCIDENTS", (min?.total ?? 0), "danger"), tile("GE3", "≥ 3 DAYS (PARTS)", (count((r) => BUCKETS.min.GE3.test(r))), "warning"), tile("REPEATED", "REPEATED PARTS", (count((r) => BUCKETS.min.REPEATED.test(r))), "accent"), tile("RECOVERED", "RECOVERED PARTS", (count((r) => BUCKETS.min.RECOVERED.test(r))), "success"), tile("OPEN", "OPEN PARTS", (count((r) => BUCKETS.min.OPEN.test(r))), "danger"), tile("-", "AVG RECOVERY", fmtDur(min?.avgRecoveryHours), "info", false)]
        : tab === "movement"
          ? [tile("IN", "IN QTY", (sum((r) => r.inQty)), "info"), tile("OUT", "OUT QTY", (sum((r) => r.outQty)), "accent"), tile("FAST", "FAST", (count((r) => r.move === "FAST")), "success"), tile("SLOW", "SLOW", (count((r) => r.move === "SLOW")), "warning"), tile("NON", "NON MOVING", (count((r) => r.move === "NON")), "danger"), tile("NO_DATA", "NO DATA", (count((r) => r.move === "NO_DATA")), "primary")]
          : [tile("OVER", "OVERSTOCK", (count((r) => r.status === "OVER")), "info"), tile("EXCESS", "EXCESS QTY", (sum((r) => r.excessQty)), "warning"), tile("REORDER", "REORDER", (count((r) => r.reorderQty > 0)), "danger"), tile("SUGGEST", "SUGGESTIONS", (count((r) => !!r.suggestion)), "accent"), tile("NO_CONFIG", "NO CONFIG", (count((r) => r.status === "NO_CONFIG")), "primary")];

  const byStock = allStocks.filter((s) => scoped.some((r) => r.stkId === s.stkId));
  const monthIO = data?.movement.monthly ?? [];
  const days = data ? dayList(data.range.from, data.range.to) : [];
  const byDay = <T extends { day: string }>(arr: T[] | undefined, f: (x: T) => number) => {
    const m = new Map((arr ?? []).map((x) => [x.day, f(x)]));
    return days.map((d) => m.get(d) ?? 0);
  };
  const openRow = (k: string) => setOpen(scoped.find((r) => r.key === k) ?? null);
  const partLabel = (r: PartRow) => `${r.partA || r.partCode} · ${r.stockCode}`;

  let charts: React.ReactNode = null;
  if (tab === "health") {
    const configured = scoped.filter((r) => r.status !== "NO_CONFIG").length;
    const healthy = count((r) => r.status === "HEALTHY");
    const cust = new Map<string, { n: number; risk: number }>();
    scoped.forEach((r) => {
      const k = r.customer?.trim() || "(NO CUSTOMER)";
      const c = cust.get(k) ?? { n: 0, risk: 0 };
      c.n++;
      if (r.status === "LOW" || r.status === "CRITICAL") c.risk++;
      cust.set(k, c);
    });
    const ranked = [...cust.entries()].sort((a, b) => b[1].n - a[1].n);
    const head = ranked.slice(0, 11);
    const rest = ranked.slice(11).reduce((a, [, v]) => ({ n: a.n + v.n, risk: a.risk + v.risk }), { n: 0, risk: 0 });
    const tree = [...head.map(([k, v]) => ({ key: k, label: k, value: v.n, risk: v.risk })), ...(rest.n ? [{ key: "_OTHERS", label: `OTHERS (${ranked.length - 11})`, value: rest.n, risk: rest.risk }] : [])].map((t, i) => ({ ...t, color: `color-mix(in srgb, ${BLUE.b} ${100 - i * 6}%, #8fb4ff)` }));
    charts = (
      <>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1.3fr_1.5fr]">
          <Rise i={0}>
            <Card title="HEALTH SCORE" bodyClass="grid place-items-center p-4">
              <Gauge value={configured ? healthy / configured : 0} label="HEALTHY" caption={`HEALTHY ${fmtN(healthy)} จาก ${fmtN(configured)} Part ที่ตั้ง MIN / MAX แล้ว`} />
            </Card>
          </Rise>
          <Rise i={1}>
            <Card title="STATUS DISTRIBUTION" bodyClass="p-4">
              <Donut title="PARTS" slices={STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], value: count((r) => r.status === s), color: STATUS_COLOR[s] }))} onPick={(k) => pick(bucket === k ? null : k)} active={bucket} />
            </Card>
          </Rise>
          <Rise i={2} className="md:col-span-2 xl:col-span-1">
            <Card title="PARTS BY CUSTOMER" bodyClass="grid gap-2 p-4">
              <Treemap items={tree} active={filters.customer || null} onPick={(k) => k !== "_OTHERS" && k !== "(NO CUSTOMER)" && setQ({ customer: filters.customer === k ? null : k })} height={230} />
              <p className="text-[11px] font-semibold text-ink-soft">ขนาด = จำนวน Part · ⚠ = LOW + CRITICAL · กดเพื่อกรองลูกค้า</p>
            </Card>
          </Rise>
        </div>
        <Rise i={3}>
          <Card title="STATUS BY WAREHOUSE" bodyClass="grid gap-3 p-4">
            <Legend items={STATUSES.map((s) => ({ label: STATUS_LABEL[s], color: STATUS_COLOR[s] }))} />
            <StackBars
              rows={byStock.map((s) => ({ key: String(s.stkId), label: s.code, segs: STATUSES.map((st) => ({ key: st, label: STATUS_LABEL[st], value: scoped.filter((r) => r.stkId === s.stkId && r.status === st).length, color: STATUS_COLOR[st] })) }))}
              onPick={(row, seg) => pick(seg, Number(row))}
              active={{ row: wh === null ? null : String(wh), seg: bucket }}
            />
          </Card>
        </Rise>
      </>
    );
  } else if (tab === "min") {
    const withInc = count((r) => r.minIncidents > 0);
    charts = (
      <>
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Rise i={0}>
            <Card title="DAILY INCIDENTS VS RECOVERED" bodyClass="p-4">
              <AreaChart labels={days} fmtLabel={dd} series={[{ name: "NEW INCIDENTS", color: "var(--danger)", values: byDay(min?.daily, (x) => x.incidents) }, { name: "RECOVERED", color: "var(--success)", values: byDay(min?.daily, (x) => x.recovered) }]} empty="ยังไม่มีเหตุการณ์ต่ำกว่า MIN ในช่วงนี้" />
            </Card>
          </Rise>
          <Rise i={1}>
            <Card title="PERFORMANCE RATES" bodyClass="grid place-items-center p-4">
              <Rings
                rings={[
                  { key: "rec", label: "RECOVERY RATE", value: min?.recovered ?? 0, total: min?.total ?? 0, color: "var(--success)", hint: `${fmtN(min?.recovered)} / ${fmtN(min?.total)} ครั้ง` },
                  { key: "ge3", label: "≥ 3 DAYS", value: min?.ge3Days ?? 0, total: min?.total ?? 0, color: "var(--warning)", hint: `${fmtN(min?.ge3Days)} / ${fmtN(min?.total)} ครั้ง` },
                  { key: "rep", label: "REPEATED PARTS", value: min?.repeatedParts ?? 0, total: withInc, color: "var(--accent)", hint: `${fmtN(min?.repeatedParts)} / ${fmtN(withInc)} Part` },
                ]}
              />
            </Card>
          </Rise>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Rise i={2}>
            <Card title="ROOT CAUSE" bodyClass="p-4">
              <BarList items={(min?.reasons ?? []).map((x) => ({ key: x.reason, label: x.reason, value: x.count, color: "var(--accent)", sub: "REPORTS" }))} active={reason} onPick={(k) => (reason === k ? pick(null) : pick(null, null, k))} empty="ยังไม่มีเหตุผลที่บันทึกในช่วงนี้" />
            </Card>
          </Rise>
          <Rise i={3}>
            <Card title="INCIDENTS × LONGEST DAYS (PER PART)" bodyClass="grid gap-2 p-4">
              <Scatter
                dots={scoped.filter((r) => r.minIncidents > 0).slice(0, 600).map((r) => ({ key: r.key, label: partLabel(r), sub: r.partName, x: r.minIncidents, y: r.minMaxDays ?? 0, color: STATUS_COLOR[r.status], r: r.minOpenDays !== null ? 7 : 5 }))}
                xLabel="INCIDENTS"
                yLabel="LONGEST DAYS"
                onPick={openRow}
                empty="ยังไม่มี Part ที่ต่ำกว่า MIN ในช่วงนี้"
              />
              <p className="text-[11px] font-semibold text-ink-soft">มุมขวาบน = ต่ำกว่า MIN บ่อยและนาน · จุดใหญ่ = ยังค้างอยู่ · กดจุดเพื่อดูรายละเอียด</p>
            </Card>
          </Rise>
        </div>
      </>
    );
  } else if (tab === "movement") {
    const top10 = [...scoped].filter((r) => r.outQty > 0).sort((a, b) => b.outQty - a.outQty).slice(0, 10);
    charts = (
      <>
        <Rise i={0}>
          <Card title="DAILY IN / OUT (QTY)" bodyClass="p-4">
            <AreaChart labels={days} fmtLabel={dd} height={260} series={[{ name: "IN QTY", color: "var(--info)", values: byDay(data?.movement.daily, (x) => x.inQty) }, { name: "OUT QTY", color: "var(--accent)", values: byDay(data?.movement.daily, (x) => x.outQty) }]} empty="ยังไม่มีการสแกนในช่วงนี้" />
          </Card>
        </Rise>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Rise i={1}>
            <Card title="MONTHLY IN / OUT" bodyClass="p-4">
              <Columns labels={monthIO.map((m) => m.month)} series={[{ name: "IN QTY", color: "var(--info)", values: monthIO.map((m) => m.inQty) }, { name: "OUT QTY", color: "var(--accent)", values: monthIO.map((m) => m.outQty) }]} />
            </Card>
          </Rise>
          <Rise i={2}>
            <Card title="MOVEMENT CLASS" bodyClass="p-4">
              <Donut title="PARTS" slices={([["FAST", "var(--success)"], ["SLOW", "var(--warning)"], ["NON", "var(--danger)"], ["NO_DATA", "#9ca3af"]] as const).map(([k, c]) => ({ key: k, label: MOVE_LABEL[k], value: count((r) => r.move === k), color: c }))} onPick={(k) => pick(bucket === k ? null : k)} active={bucket} />
            </Card>
          </Rise>
          <Rise i={3} className="md:col-span-2 xl:col-span-1">
            <Card title="DAYS SINCE LAST MOVE" bodyClass="p-4">
              <Columns labels={IDLE_B.map((b) => b.l)} series={[{ name: "PARTS", color: BLUE.b, values: bucketize(scoped.map((r) => r.daysIdle), IDLE_B) }]} />
            </Card>
          </Rise>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Rise i={4}>
            <Card title="SCAN ACTIVITY (DAY × HOUR)" bodyClass="p-4">
              <Heatmap cells={data?.movement.heat ?? []} />
            </Card>
          </Rise>
          <Rise i={5}>
            <Card title="TOP 10 OUT QTY" bodyClass="p-4">
              <Lollipop items={top10.map((r) => ({ key: r.key, label: partLabel(r), sub: r.partName, value: r.outQty, color: STATUS_COLOR[r.status] }))} onPick={openRow} empty="ยังไม่มีการจ่ายออกในช่วงนี้" />
            </Card>
          </Rise>
        </div>
      </>
    );
  } else {
    const reorder = [...scoped].filter((r) => r.reorderQty > 0 && (r.min ?? 0) > 0).sort((a, b) => a.qty / (a.min || 1) - b.qty / (b.min || 1)).slice(0, 10);
    const sugg = scoped.map((r) => r.suggestion).filter((x): x is string => !!x);
    charts = (
      <>
        <div className="grid gap-4 lg:grid-cols-2">
          <Rise i={0}>
            <Card title="REORDER PRIORITY (QTY VS MIN)" bodyClass="p-4">
              <Bullets rows={reorder.map((r) => ({ key: r.key, label: partLabel(r), sub: r.partName, qty: r.qty, min: r.min ?? 0, max: r.max ?? 0, color: STATUS_COLOR[r.status] }))} onPick={openRow} empty="ไม่มีรายการที่ต้องสั่งเติม" />
            </Card>
          </Rise>
          <Rise i={1}>
            <Card title="EXCESS QTY BY WAREHOUSE" bodyClass="p-4">
              <BarList items={byStock.map((s) => ({ key: String(s.stkId), label: s.code, value: scoped.filter((r) => r.stkId === s.stkId).reduce((a, r) => a + r.excessQty, 0), color: "var(--info)", sub: "EXCESS QTY" }))} active={wh === null ? null : String(wh)} onPick={(k) => (wh === Number(k) ? pick(null) : pick("EXCESS", Number(k)))} empty="ไม่มีสินค้าเกิน MAX" />
            </Card>
          </Rise>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Rise i={2}>
            <Card title="SUGGESTION TYPES" bodyClass="p-4">
              <Donut title="SUGGESTIONS" slices={SUGGEST_KIND.map((k) => ({ key: k.key, label: k.label, value: sugg.filter(k.test).length, color: k.color }))} />
            </Card>
          </Rise>
          <Rise i={3}>
            <Card title="COVERAGE DAYS (QTY ÷ AVG DAILY OUT)" bodyClass="p-4">
              <Columns labels={COVER_B.map((b) => b.l)} series={[{ name: "PARTS", color: BLUE.b, values: bucketize(scoped.map((r) => r.coverageDays), COVER_B) }]} />
            </Card>
          </Rise>
        </div>
      </>
    );
  }

  const chips: { label: string; clear: () => void }[] = [
    ...(bucket ? [{ label: BUCKETS[tab][bucket]?.label ?? bucket, clear: () => setBucket(null) }] : []),
    ...(wh !== null ? [{ label: stockName(wh), clear: () => setWh(null) }] : []),
    ...(reason ? [{ label: reason, clear: () => setReason(null) }] : []),
  ];
  const dis = !data || busy || exporting !== "";

  return (
    <PageBody>
      <PageHeader
        icon="/icons/DashboardChart.png"
        title="STOCK INTELLIGENCE"
        subtitle={data ? `ข้อมูลช่วง ${data.range.from} ถึง ${data.range.to} (${data.range.days} วัน) · อัพเดท ${data.time}` : "กำลังโหลด…"}
        actions={
          <>
            <button type="button" disabled={dis} onClick={doExcel} className="rounded-xl border border-line/60 bg-surface px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-primary shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-95 disabled:opacity-50">{exporting === "xlsx" ? "EXPORTING…" : "EXCEL"}</button>
            <button type="button" disabled={dis} onClick={doPdf} className="rounded-xl border border-line/60 bg-surface px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-primary shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-95 disabled:opacity-50">{exporting === "pdf" ? "EXPORTING…" : "PDF"}</button>
          </>
        }
      />

      <Card clip={false} bodyClass="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
        <DateRange from={filters.from} to={filters.to} onChange={(f, t) => setQ({ from: f, to: t })} />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="WAREHOUSE">
          <span className="text-[11px] font-extrabold uppercase text-ink-soft">WAREHOUSE</span>
          {allStocks.map((s) => {
            const on = filters.stocks.includes(s.stkId);
            const next = on ? filters.stocks.filter((x) => x !== s.stkId) : [...filters.stocks, s.stkId];
            return (
              <button key={s.stkId} type="button" aria-pressed={on} onClick={() => setQ({ stocks: next.join(",") || null })} title={s.name} className={`rounded-full border px-3 py-1 text-xs font-extrabold transition active:scale-95 ${on ? "border-accent bg-accent text-white" : "border-line/60 bg-surface text-ink-soft hover:text-ink"}`}>
                {s.code}
              </button>
            );
          })}
        </div>
        <div className="w-44">
          <ComboBox value={filters.customer} onChange={(v) => setQ({ customer: v || null })} ariaLabel="CUSTOMER" placeholder="CUSTOMER" options={[{ value: "", label: "ALL CUSTOMERS" }, ...allCust.map((c) => ({ value: c, label: c }))]} />
        </div>
        <SearchBox value={q} onChange={setQs} placeholder="ค้นหา Part (รหัส / ชื่อ / Part A / Part No)" className="min-w-48 flex-1" />
      </Card>

      {data && (
        <div className="flex flex-wrap items-center gap-2" aria-label="DATA COVERAGE">
          <span className="text-[11px] font-extrabold uppercase text-ink-soft">DATA COVERAGE</span>
          {data.stocks.map((s) => (
            <span key={s.stkId} title={`${COVERAGE_TIP[s.coverage]}${s.scanSince ? ` · สแกนตั้งแต่ ${s.scanSince}` : ""}`} className="inline-flex items-center gap-1.5 rounded-full border border-line/60 bg-surface px-2.5 py-1 text-[11px] font-extrabold text-ink">
              <span className="size-2 rounded-full" style={{ background: COV_COLOR[s.coverage] }} />
              {s.code} · {s.coverage.replace(/_/g, " ")}
            </span>
          ))}
          <span className="text-xs font-semibold text-ink-soft">ข้อมูลสแกนเริ่ม {data.dataSince ?? "-"}</span>
        </div>
      )}

      {data && data.suspect.rows.length > 0 && (
        <details className="group rounded-2xl border border-danger/30 bg-danger/5 px-4 py-2.5 text-xs">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 font-extrabold text-danger">
            <span aria-hidden>⚠</span> SUSPECT SCANS {data.suspect.rows.length} รายการ
            <span className="font-semibold text-ink-soft">สแกนครั้งละ {fmtN(data.suspect.minQty)} ชิ้นขึ้นไป (น่าจะสแกนบาร์โค้ดลงช่องจำนวน) ไม่นำมาคิดในยอด IN / OUT และกราฟ · ข้อมูลในระบบไม่ได้ถูกแก้ไข</span>
            <span className="ml-auto text-ink-soft transition-transform duration-300 group-open:rotate-180" aria-hidden>▾</span>
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left">
              <thead className="text-[11px] uppercase text-ink-soft"><tr><th className="p-1.5">DATE</th><th className="p-1.5">STOCK</th><th className="p-1.5">PART</th><th className="p-1.5">TYPE</th><th className="p-1.5 text-right">QTY</th><th className="p-1.5">BY</th></tr></thead>
              <tbody className="font-semibold text-ink">
                {data.suspect.rows.map((x, i) => (
                  <tr key={i} className="border-t border-danger/15"><td className="p-1.5 whitespace-nowrap">{x.at.replace("T", " ").slice(0, 16)}</td><td className="p-1.5">{x.stockCode}</td><td className="p-1.5">{x.partCode ?? "-"} <span className="text-ink-soft">{x.partName}</span></td><td className="p-1.5">{x.type}</td><td className="p-1.5 text-right tabular-nums text-danger">{fmtN(x.qty)}</td><td className="p-1.5">{x.by ?? "-"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <div className="overflow-x-auto">
        <PillSwitch value={tab} onChange={changeTab} options={TABS} label="STOCK INTELLIGENCE TABS" />
      </div>

      {!data ? (
        busy ? <Loading /> : <Empty>โหลดข้อมูลไม่สำเร็จ</Empty>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            className={`grid gap-4 transition-opacity duration-300 ${busy ? "opacity-60" : ""}`}
            initial={{ opacity: 0, y: reduce ? 0 : 12 }}
            animate={{ opacity: 1, y: 0, transition: { duration: reduce ? 0.15 : DUR.base + 0.1, ease: EASE } }}
            exit={{ opacity: 0, transition: { duration: reduce ? 0.1 : 0.15 } }}
          >
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{tiles}</div>
            <RiskCards tab={tab} rows={scoped} onOpen={setOpen} />
            {charts}
            <Card
              title={`${TABS.find((t) => t.v === tab)?.l} · ${fmtN(shown.length)} PARTS`}
              actions={chips.map((c) => (
                <button key={c.label} type="button" onClick={c.clear} aria-label={`ล้างตัวกรอง ${c.label}`} className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-extrabold text-white transition active:scale-95">
                  {c.label} <span aria-hidden>×</span>
                </button>
              ))}
            >
              {tab === "movement" && <p className="px-4 pt-3 text-xs font-semibold text-ink-soft">MOVE: {Object.values(MOVE_LABEL).join(" · ")} · วันที่ไม่เคลื่อนไหว = จำนวนวันนับจากการเคลื่อนไหวล่าสุด (ไม่ใช่อายุสต็อกแบบ FIFO)</p>}
              <PartTable tab={tab} rows={shown} sort={sort} onSort={onSort} onOpen={setOpen} />
            </Card>
          </motion.div>
        </AnimatePresence>
      )}
      <PartDrawer row={open} from={filters.from} to={filters.to} onClose={() => setOpen(null)} />
    </PageBody>
  );
}
