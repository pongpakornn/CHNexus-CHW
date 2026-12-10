"use client";

import { useReducedMotion } from "framer-motion";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PillSwitch } from "@/components/charts/ChartHeader";
import { MonthChart, type MonthPoint } from "@/components/charts/Charts";
import { CustomerDonut } from "@/components/charts/CustomerDonut";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { DateRange } from "@/components/forms/DateRange";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { LiveReveal } from "@/components/motion/Reveal";
import { useToast } from "@/components/notifications/Toasts";
import { ApiError, download } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { daysAgo, today } from "@/lib/format";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import {
  BUCKETS, COVERAGE_TIP, MOVE_LABEL, STATUS_COLOR, STATUS_LABEL, baseRows, exportQuery, fetchIntel, fmtDur, fmtN, partLabel, matchSearch,
  type Coverage, type Filters, type IntelData, type PartRow, type Status, type Tab,
} from "@/lib/stockIntel";
import { AreaChart, BarList, Bullets, Columns, Donut, Gauge, Heatmap, Legend, Lollipop, PairBars, Reveal, Rings, StackBars, Treemap, pal } from "./IntelCharts";
import { KpiCard, Panel, type KpiTone, type PanelTable } from "./IntelPanel";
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
const TONE_ICON: Record<KpiTone, string> = {
  success: "/images/dashboard/ic-max.png",
  deep: "/images/dashboard/ic-max.png",
  yellow: "/images/dashboard/ic-min.png",
  danger: "/images/dashboard/ic-min.png",
  warning: "/images/dashboard/ic-min.png",
  info: "/images/dashboard/ic-product.png",
  accent: "/images/dashboard/chart.png",
  pink: "/images/dashboard/chart.png",
  primary: "/images/dashboard/ic-stock.png",
};
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const monLabel = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1] ?? ym} ${ym.slice(2, 4)}`;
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
  { key: "REORDER", label: "REORDER / AT MIN", test: (s) => s.startsWith("สั่งเติม") || s.startsWith("ถึง MIN"), color: "var(--danger)" },
  { key: "IDLE", label: "CHECK IDLE", test: (s) => s.startsWith("ไม่เคลื่อนไหว"), color: "var(--warning)" },
];
const bucketize = (vals: (number | null)[], edges: { l: string; t: (v: number | null) => boolean }[]) => edges.map((e) => vals.filter(e.t).length);
const LEVEL_B = [
  { l: "EMPTY", t: (v: number | null) => v !== null && v <= 0 },
  { l: "< 50%", t: (v: number | null) => v !== null && v > 0 && v < 0.5 },
  { l: "50-99%", t: (v: number | null) => v !== null && v >= 0.5 && v < 1 },
  { l: "1-2x", t: (v: number | null) => v !== null && v >= 1 && v < 2 },
  { l: "2-4x", t: (v: number | null) => v !== null && v >= 2 && v < 4 },
  { l: "4x+", t: (v: number | null) => v !== null && v >= 4 },
];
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
  // typing stays instant; the charts / tables re-filter at low priority (no stutter per keystroke)
  const qLate = useDeferredValue(q);
  const [bucket, setBucket] = useState<string | null>(null);
  const [wh, setWh] = useState<number | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT.health);
  // the part drawer keeps its own state (DrawerHost): opening / closing it never re-renders the dashboard charts
  const drawer = useRef<((r: PartRow | null) => void) | null>(null);
  const setOpen = useCallback((r: PartRow | null) => drawer.current?.(r), []);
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

  const tableRef = useRef<HTMLDivElement>(null);

  const changeTab = (t: Tab) => {
    setBucket(null); setWh(null); setReason(null); setSort(DEFAULT_SORT[t]);
    setQ({ tab: t === "health" ? null : t });
  };

  const rows = data?.rows;
  const scoped = useMemo(() => (rows ?? []).filter((r) => matchSearch(r, qLate)), [rows, qLate]);
  const shown = useMemo(() => {
    const t = bucket ? BUCKETS[tab][bucket]?.test : null;
    return baseRows(tab, scoped).filter((r) => (!t || t(r)) && (wh === null || r.stkId === wh) && (reason === null || r.lastReasonBase === reason));
  }, [scoped, tab, bucket, wh, reason]);
  const sortedShown = useMemo(() => sortRows(shown, COLS[tab], sort), [shown, tab, sort]);
  const onSort = useCallback((k: string) => setSort((s) => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: 1 })), []);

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

  // one page, four sections; a click on a KPI / chart filters the PARTS table at the bottom and glides down to it
  const focusTable = (t: Tab, b: string | null, w: number | null = null, rs: string | null = null) => {
    const same = t === tab && b === bucket && w === wh && rs === reason;
    if (t !== tab) {
      setSort(DEFAULT_SORT[t]);
      setQ({ tab: t === "health" ? null : t });
    }
    setBucket(same ? null : b); setWh(same ? null : w); setReason(same ? null : rs);
    if (!same) requestAnimationFrame(() => tableRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
  };
  const act = (t: Tab) => (t === tab ? bucket : null);

  const min = data?.min;
  const all = scoped.length;
  const monthIO = data?.movement.monthly ?? [];
  const days = data ? dayList(data.range.from, data.range.to) : [];
  const byDay = <T extends { day: string }>(arr: T[] | undefined, f: (x: T) => number) => {
    const m = new Map((arr ?? []).map((x) => [x.day, f(x)]));
    return days.map((d) => m.get(d) ?? 0);
  };
  const dailyInc = byDay(min?.daily, (x) => x.incidents);
  const dailyRec = byDay(min?.daily, (x) => x.recovered);
  const dailyIn = byDay(data?.movement.daily, (x) => x.inQty);
  const dailyOut = byDay(data?.movement.daily, (x) => x.outQty);
  const withInc = count((r) => r.minIncidents > 0);
  const byStock = allStocks.filter((s) => scoped.some((r) => r.stkId === s.stkId));
  const whColor = (id: number) => pal(Math.max(0, allStocks.findIndex((s) => s.stkId === id)));
  const openRow = (k: string) => setOpen(scoped.find((r) => r.key === k) ?? null);
  const partTag = (r: PartRow) => `${partLabel(r)} · ${r.stockCode}`;
  const perStock = (f: (r: PartRow) => number) => byStock.map((s) => ({ s, v: scoped.filter((r) => r.stkId === s.stkId).reduce((a, r) => a + f(r), 0) }));
  const tbl = (head: string[], rows: PanelTable["rows"]): PanelTable => ({ head, rows });
  const IN_C = "#2563eb", OUT_C = "#8b5cf6";

  type T = { b: string; label: string; value: number; tone: KpiTone; total?: number; text?: string; spark?: number[]; click?: boolean; hint?: string };
  const kpis = (t: Tab, spec: T[]) => (
    <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${spec.length === 5 ? "xl:grid-cols-5" : "xl:grid-cols-6"}`}>
      {spec.map((k, i) => (
        <KpiCard key={k.b} i={i} label={k.label} value={k.value} text={k.text} total={k.total} tone={k.tone} icon={TONE_ICON[k.tone]} spark={k.spark} hint={k.hint} active={act(t) === k.b} onClick={k.click === false ? undefined : () => focusTable(t, k.b)} />
      ))}
    </div>
  );

  // ---------- HEALTH
  const configured = scoped.filter((r) => r.status !== "NO_CONFIG").length;
  const healthy = count((r) => r.status === "HEALTHY" || r.status === "OVER");
  const cust = new Map<string, { n: number; risk: number }>();
  scoped.forEach((r) => {
    const k = r.customer?.trim() || "(NO CUSTOMER)";
    const c = cust.get(k) ?? { n: 0, risk: 0 };
    c.n++;
    if (r.status === "LOW" || r.status === "CRITICAL") c.risk++;
    cust.set(k, c);
  });
  const ranked = [...cust.entries()].sort((a, b) => b[1].n - a[1].n);
  const named = ranked.filter(([k]) => k !== "(NO CUSTOMER)");
  const noCust = cust.get("(NO CUSTOMER)");
  const tree = [...named.slice(0, 11).map(([k, v]) => ({ key: k, label: k, value: v.n, risk: v.risk })), ...(named.length > 11 ? [{ key: "_OTHERS", label: `OTHERS (${named.length - 11})`, value: named.slice(11).reduce((a, [, v]) => a + v.n, 0), risk: named.slice(11).reduce((a, [, v]) => a + v.risk, 0) }] : [])].map((t, i) => ({ ...t, color: pal(i) }));
  const statusSlices = STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], value: count((r) => r.status === s), color: STATUS_COLOR[s] }));
  const level = bucketize(scoped.map((r) => ((r.min ?? 0) > 0 ? r.qty / (r.min as number) : null)).filter((v): v is number => v !== null), LEVEL_B);
  const sumIn = sum((r) => r.inQty), sumOut = sum((r) => r.outQty);

  // ---------- MIN
  const incStock = perStock((r) => r.minIncidents).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const problem = [...scoped].filter((r) => r.minIncidents > 0).sort((a, b) => b.minIncidents * (b.minMaxDays ?? 0) + b.minIncidents - (a.minIncidents * (a.minMaxDays ?? 0) + a.minIncidents)).slice(0, 12);

  // ---------- MOVEMENT
  const top10 = [...scoped].filter((r) => r.outQty > 0).sort((a, b) => b.outQty - a.outQty).slice(0, 10);
  const top10in = [...scoped].filter((r) => r.inQty > 0).sort((a, b) => b.inQty - a.inQty).slice(0, 10);
  const moveSlices = ([["FAST", "#2563eb"], ["SLOW", "#0ea5e9"], ["NON", "#ec4899"], ["NO_DATA", "#94a3b8"]] as const).map(([k, c]) => ({ key: k, label: MOVE_LABEL[k], value: count((r) => r.move === k), color: c }));
  const idle = bucketize(scoped.map((r) => r.daysIdle), IDLE_B);
  const months: MonthPoint[] = monthIO.map((m) => ({ label: monLabel(m.month), order: m.inQty, delivery: m.outQty, forecast: 0 }));

  // ---------- OPTIMIZATION
  const reorder = [...scoped].filter((r) => r.reorderQty > 0 && (r.min ?? 0) > 0).sort((a, b) => a.qty / (a.min || 1) - b.qty / (b.min || 1)).slice(0, 10);
  const sugg = scoped.map((r) => r.suggestion).filter((x): x is string => !!x);
  const suggSlices = SUGGEST_KIND.map((k, i) => ({ key: k.key, label: k.label, value: sugg.filter(k.test).length, color: pal(i) }));
  const excess = perStock((r) => r.excessQty);
  const reQty = perStock((r) => r.reorderQty).filter((x) => x.v > 0);
  const cover = bucketize(scoped.map((r) => r.coverageDays), COVER_B);

  const chips: { label: string; clear: () => void }[] = [
    ...(bucket ? [{ label: BUCKETS[tab][bucket]?.label ?? bucket, clear: () => setBucket(null) }] : []),
    ...(wh !== null ? [{ label: stockName(wh), clear: () => setWh(null) }] : []),
    ...(reason ? [{ label: reason, clear: () => setReason(null) }] : []),
  ];
  const dis = !data || busy || exporting !== "";

  return (
    <LiveReveal>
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

      {!data ? (
        busy ? <Loading /> : <Empty>โหลดข้อมูลไม่สำเร็จ</Empty>
      ) : (
        <div className={`grid gap-4 transition-opacity duration-300 ${busy ? "opacity-60" : ""}`}>
          <SectionNav />

          <Section id="health" title="HEALTH" hint="สถานะสต็อกเทียบ MIN / MAX · เขียวเข้ม = เกิน MAX · เขียว = เกิน MIN · เหลือง = เท่ากับ MIN · แดง = ต่ำกว่า MIN">
            {kpis("health", [
              { b: "OVER", label: "OVER MAX", value: count((r) => r.status === "OVER"), tone: "deep", total: all, hint: "เกิน MAX (ปลอดภัยมาก)" },
              { b: "HEALTHY", label: "HEALTHY", value: count((r) => r.status === "HEALTHY"), tone: "success", total: all, hint: "มากกว่า MIN (ปลอดภัย)" },
              { b: "LOW", label: "AT MIN", value: count((r) => r.status === "LOW"), tone: "yellow", total: all, hint: "เท่ากับ MIN (เตรียมสั่งเติม)" },
              { b: "CRITICAL", label: "UNDER MIN", value: count((r) => r.status === "CRITICAL"), tone: "danger", total: all, hint: "ต่ำกว่า MIN (เสี่ยง)" },
              { b: "NO_CONFIG", label: "NO CONFIG", value: count((r) => r.status === "NO_CONFIG"), tone: "primary", total: all, hint: "ยังไม่ตั้ง MIN / MAX" },
            ])}
            <RiskCards tab="health" rows={scoped} onOpen={setOpen} />
            <div className="grid gap-4 lg:grid-cols-12">
              <Reveal i={0} className="lg:col-span-5">
                <Panel icon="/images/dashboard/ic-product.png" title="STATUS DISTRIBUTION" subtitle="กดชิ้นวงแหวนเพื่อกรองตาราง" table={tbl(["STATUS", "PARTS", "%"], statusSlices.map((s) => [s.label, s.value, all ? `${((s.value / all) * 100).toFixed(1)}%` : "-"]))}>
                  <Donut title="PARTS" slices={statusSlices} onPick={(k) => focusTable("health", k)} active={act("health")} />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-7">
                <Panel icon="/images/dashboard/ic-stock.png" title="STATUS BY WAREHOUSE" subtitle="กดแถบสีเพื่อกรองคลัง + สถานะ" bodyClass="grid gap-3 p-4" table={tbl(["WAREHOUSE", ...STATUSES.map((s) => STATUS_LABEL[s]), "TOTAL"], byStock.map((s) => { const v = STATUSES.map((st) => scoped.filter((r) => r.stkId === s.stkId && r.status === st).length); return [s.code, ...v, v.reduce((a, b) => a + b, 0)]; }))}>
                  <Legend items={STATUSES.map((s) => ({ label: STATUS_LABEL[s], color: STATUS_COLOR[s] }))} />
                  <StackBars
                    rows={byStock.map((s) => ({ key: String(s.stkId), label: s.code, segs: STATUSES.map((st) => ({ key: st, label: STATUS_LABEL[st], value: scoped.filter((r) => r.stkId === s.stkId && r.status === st).length, color: STATUS_COLOR[st] })) }))}
                    onPick={(row, seg) => focusTable("health", seg, Number(row))}
                    active={{ row: tab === "health" && wh !== null ? String(wh) : null, seg: act("health") }}
                  />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-4">
                <Panel icon="/images/dashboard/ic-stock.png" title="STOCK LEVEL VS MIN" subtitle="QTY ÷ MIN ของ Part ที่ตั้ง MIN แล้ว" table={tbl(["LEVEL", "PARTS"], LEVEL_B.map((b, i) => [b.l, level[i]]))}>
                  <Columns labels={LEVEL_B.map((b) => b.l)} series={[{ name: "PARTS", color: "#4f46e5", values: level }]} />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-8">
                <Panel icon="/images/dashboard/ic-min.png" title="RISK MAP BY CUSTOMER" subtitle={`ขนาด = จำนวน Part · ⚠ = AT MIN + UNDER MIN · กดเพื่อกรองลูกค้า${noCust ? ` · ไม่มีลูกค้า ${fmtN(noCust.n)} Part (ไม่แสดงในแผนผัง)` : ""}`} table={tbl(["CUSTOMER", "PARTS", "AT / UNDER MIN"], ranked.map(([k, v]) => [k, v.n, v.risk]))}>
                  <Treemap items={tree} riskLabel="AT / UNDER MIN" active={filters.customer || null} onPick={(k) => k !== "_OTHERS" && setQ({ customer: filters.customer === k ? null : k })} height={300} />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-12">
                <CustomerDonut title="PARTS BY CUSTOMER" icon="/images/dashboard/customers.png" metric="PARTS" subtitle="จำนวน Part แยกตามลูกค้า" period={`${fmtN(all)} PARTS`} rows={ranked.map(([k, v]) => ({ name: k, amount: v.n }))} empty="ไม่มีข้อมูลลูกค้า" />
              </Reveal>
            </div>
          </Section>

          <Section id="score" title="SCORE CARDS" hint="ภาพรวมเป็นเปอร์เซ็นต์">
            <Reveal>
              <Panel icon="/images/dashboard/chart.png" title="KEY RATES" subtitle="HEALTHY = เกิน MIN + เกิน MAX จาก Part ที่ตั้งค่าแล้ว">
                <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
                  <Gauge value={configured ? healthy / configured : 0} label="HEALTHY RATE" caption={`${fmtN(healthy)} / ${fmtN(configured)} Part`} />
                  <Gauge value={min?.total ? (min.recovered ?? 0) / min.total : 0} label="RECOVERY RATE" caption={`${fmtN(min?.recovered)} / ${fmtN(min?.total)} ครั้ง`} />
                  <Gauge value={all ? configured / all : 0} label="CONFIG COVERAGE" caption={`ตั้ง MIN / MAX แล้ว ${fmtN(configured)} / ${fmtN(all)} Part`} />
                  <Gauge value={sumIn ? Math.min(1, sumOut / sumIn) : 0} label="OUT / IN RATIO" caption={`OUT ${fmtN(sumOut)} / IN ${fmtN(sumIn)}`} />
                </div>
              </Panel>
            </Reveal>
          </Section>

          <Section id="min" title="MIN PERFORMANCE" hint="เหตุการณ์ต่ำกว่า MIN และการฟื้นตัว">
            {kpis("min", [
              { b: "ALL", label: "TOTAL INCIDENTS", value: min?.total ?? 0, tone: "pink", spark: dailyInc, hint: "จำนวนครั้งที่ต่ำกว่า MIN (เส้น = รายวัน)" },
              { b: "GE3", label: "≥ 3 DAYS (PARTS)", value: count((r) => BUCKETS.min.GE3.test(r)), tone: "warning", total: withInc },
              { b: "REPEATED", label: "REPEATED PARTS", value: count((r) => BUCKETS.min.REPEATED.test(r)), tone: "accent", total: withInc },
              { b: "RECOVERED", label: "RECOVERED PARTS", value: count((r) => BUCKETS.min.RECOVERED.test(r)), tone: "info", total: withInc, spark: dailyRec },
              { b: "OPEN", label: "OPEN PARTS", value: count((r) => BUCKETS.min.OPEN.test(r)), tone: "danger", total: withInc },
              { b: "-", label: "AVG RECOVERY", value: 0, text: fmtDur(min?.avgRecoveryHours), tone: "primary", click: false, hint: "เวลาเฉลี่ยตั้งแต่ต่ำกว่า MIN จนกลับมาเกิน MIN" },
            ])}
            <div className="grid items-start gap-4 lg:grid-cols-12">
              <Reveal i={0} className="lg:col-span-8">
                <Panel icon="/images/dashboard/ic-min.png" title="DAILY INCIDENTS VS RECOVERED" subtitle="ต่ำกว่า MIN ใหม่ เทียบกับ กลับมาเกิน MIN รายวัน" table={tbl(["DAY", "NEW INCIDENTS", "RECOVERED"], days.map((d, i) => [d, dailyInc[i], dailyRec[i]]).filter((r) => (r[1] as number) + (r[2] as number) > 0))}>
                  <AreaChart labels={days} fmtLabel={dd} series={[{ name: "NEW INCIDENTS", color: "#ec4899", values: dailyInc }, { name: "RECOVERED", color: "#2563eb", values: dailyRec }]} empty="ยังไม่มีเหตุการณ์ต่ำกว่า MIN ในช่วงนี้" />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-4">
                <Panel icon="/images/dashboard/chart.png" title="PERFORMANCE RATES" subtitle="ชี้ที่วงเพื่อดูแต่ละอัตรา" bodyClass="grid place-items-center p-4">
                  <Rings
                    rings={[
                      { key: "rec", label: "RECOVERY RATE", value: min?.recovered ?? 0, total: min?.total ?? 0, color: "#2563eb", hint: `${fmtN(min?.recovered)} / ${fmtN(min?.total)} ครั้ง` },
                      { key: "ge3", label: "≥ 3 DAYS", value: min?.ge3Days ?? 0, total: min?.total ?? 0, color: "#ec4899", hint: `${fmtN(min?.ge3Days)} / ${fmtN(min?.total)} ครั้ง` },
                      { key: "rep", label: "REPEATED PARTS", value: min?.repeatedParts ?? 0, total: withInc, color: "#8b5cf6", hint: `${fmtN(min?.repeatedParts)} / ${fmtN(withInc)} Part` },
                    ]}
                  />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-6">
                <Panel icon="/images/dashboard/chart.png" title="ROOT CAUSE" subtitle="เหตุผลที่บันทึกใน MIN REPORT · กดเพื่อกรอง" table={tbl(["REASON", "REPORTS"], (min?.reasons ?? []).map((x) => [x.reason, x.count]))}>
                  <BarList items={(min?.reasons ?? []).map((x, i) => ({ key: x.reason, label: x.reason, value: x.count, color: pal(i), sub: "REPORTS" }))} max={5} active={tab === "min" ? reason : null} onPick={(k) => focusTable("min", null, null, k)} empty="ยังไม่มีเหตุผลที่บันทึกในช่วงนี้" />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-6">
                <Panel icon="/images/dashboard/ic-stock.png" title="INCIDENTS BY WAREHOUSE" subtitle="จำนวนครั้งที่ต่ำกว่า MIN แยกคลัง · กดเพื่อกรอง" table={tbl(["WAREHOUSE", "INCIDENTS"], incStock.map((x) => [x.s.code, x.v]))}>
                  <BarList items={incStock.map((x) => ({ key: String(x.s.stkId), label: x.s.code, value: x.v, color: whColor(x.s.stkId), sub: "INCIDENTS" }))} max={5} active={tab === "min" && wh !== null ? String(wh) : null} onPick={(k) => focusTable("min", null, Number(k))} empty="ยังไม่มีเหตุการณ์ต่ำกว่า MIN ในช่วงนี้" />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-12">
                <Panel icon="/images/dashboard/ic-min.png" title="PROBLEM PARTS" subtitle="Part ที่ต่ำกว่า MIN บ่อยและนานที่สุด 12 อันดับ · OPEN = ยังค้างอยู่ · กดเพื่อดูรายละเอียด" table={tbl(["PART", "INCIDENTS", "LONGEST DAYS", "OPEN DAYS"], problem.map((r) => [partTag(r), r.minIncidents, r.minMaxDays, r.minOpenDays]))}>
                  <PairBars rows={problem.map((r) => ({ key: r.key, label: partTag(r), sub: r.partName, a: r.minIncidents, b: r.minMaxDays ?? 0, flag: r.minOpenDays !== null ? "OPEN" : undefined, color: STATUS_COLOR[r.status] }))} aLabel="INCIDENTS" bLabel="LONGEST DAYS" aColor="#2563eb" bColor="#ec4899" onPick={openRow} max={3} empty="ยังไม่มี Part ที่ต่ำกว่า MIN ในช่วงนี้" />
                </Panel>
              </Reveal>
            </div>
          </Section>

          <Section id="movement" title="MOVEMENT" hint="การรับเข้า / จ่ายออก (ไม่รวม SUSPECT SCANS)">
            {kpis("movement", [
              { b: "IN", label: "IN QTY", value: sumIn, tone: "info", spark: dailyIn },
              { b: "OUT", label: "OUT QTY", value: sumOut, tone: "accent", spark: dailyOut },
              { b: "FAST", label: "FAST", value: count((r) => r.move === "FAST"), tone: "success", total: all },
              { b: "SLOW", label: "SLOW", value: count((r) => r.move === "SLOW"), tone: "yellow", total: all },
              { b: "NON", label: "NON MOVING", value: count((r) => r.move === "NON"), tone: "danger", total: all },
              { b: "NO_DATA", label: "NO DATA", value: count((r) => r.move === "NO_DATA"), tone: "primary", total: all },
            ])}
            <div className="grid items-start gap-4 lg:grid-cols-12">
              <Reveal i={0} className="lg:col-span-12">
                <Panel icon="/images/dashboard/chart.png" title="DAILY IN / OUT (QTY)" subtitle="ยอดรับเข้า / จ่ายออกรายวัน" table={tbl(["DAY", "IN QTY", "OUT QTY"], days.map((d, i) => [d, dailyIn[i], dailyOut[i]]).filter((r) => (r[1] as number) + (r[2] as number) > 0))}>
                  <AreaChart labels={days} fmtLabel={dd} height={260} series={[{ name: "IN QTY", color: IN_C, values: dailyIn }, { name: "OUT QTY", color: OUT_C, values: dailyOut }]} empty="ยังไม่มีการสแกนในช่วงนี้" />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-7">
                <section className="flex h-full min-w-0 flex-col overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)]">
                  <MonthChart data={months} header={{ icon: "/images/dashboard/chart.png", title: "MONTHLY IN / OUT", subtitle: "ยอดรับเข้า / จ่ายออกรายเดือน" }} names={{ order: "IN QTY", delivery: "OUT QTY", month: "Month", compare: "OUT vs IN" }} hide={["forecast"]} />
                </section>
              </Reveal>
              <Reveal i={1} className="lg:col-span-5">
                <Panel icon="/images/dashboard/ic-product.png" title="MOVEMENT CLASS" subtitle="FAST / SLOW / NON · กดเพื่อกรอง" table={tbl(["CLASS", "PARTS"], moveSlices.map((s) => [s.label, s.value]))}>
                  <Donut title="PARTS" slices={moveSlices} onPick={(k) => focusTable("movement", k)} active={act("movement")} />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-7">
                <Panel icon="/images/dashboard/chart.png" title="SCAN ACTIVITY (DAY × HOUR)" subtitle="ช่วงเวลาที่มีการสแกนมาก (สีเข้ม = มาก)">
                  <Heatmap cells={data.movement.heat ?? []} />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-5">
                <Panel icon="/images/dashboard/ic-stock.png" title="DAYS SINCE LAST MOVE" subtitle="จำนวน Part ตามจำนวนวันที่ไม่เคลื่อนไหว" table={tbl(["DAYS", "PARTS"], IDLE_B.map((b, i) => [b.l, idle[i]]))}>
                  <Columns labels={IDLE_B.map((b) => b.l)} series={[{ name: "PARTS", color: "#8b5cf6", values: idle }]} />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-6">
                <Panel icon="/images/dashboard/ic-min.png" title="TOP 10 OUT QTY" subtitle="Part ที่จ่ายออกมากที่สุด · สีตามคลัง · กดเพื่อดูรายละเอียด" table={tbl(["PART", "OUT QTY"], top10.map((r) => [partTag(r), r.outQty]))}>
                  <Lollipop max={5} unit="OUT QTY" items={top10.map((r) => ({ key: r.key, label: partTag(r), sub: r.partName, value: r.outQty, color: whColor(r.stkId) }))} onPick={openRow} empty="ยังไม่มีการจ่ายออกในช่วงนี้" />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-6">
                <Panel icon="/images/dashboard/ic-max.png" title="TOP 10 IN QTY" subtitle="Part ที่รับเข้ามากที่สุด · สีตามคลัง · กดเพื่อดูรายละเอียด" table={tbl(["PART", "IN QTY"], top10in.map((r) => [partTag(r), r.inQty]))}>
                  <Lollipop max={5} unit="IN QTY" items={top10in.map((r) => ({ key: r.key, label: partTag(r), sub: r.partName, value: r.inQty, color: whColor(r.stkId) }))} onPick={openRow} empty="ยังไม่มีการรับเข้าในช่วงนี้" />
                </Panel>
              </Reveal>
            </div>
          </Section>

          <Section id="optimization" title="OPTIMIZATION" hint="สิ่งที่ควรทำต่อ: สั่งเติม / ลด MAX / ตั้งค่า">
            {kpis("optimization", [
              { b: "OVER", label: "OVERSTOCK", value: count((r) => r.status === "OVER"), tone: "deep", total: all },
              { b: "EXCESS", label: "EXCESS QTY", value: sum((r) => r.excessQty), tone: "accent" },
              { b: "REORDER", label: "REORDER", value: count((r) => r.reorderQty > 0), tone: "danger", total: all },
              { b: "SUGGEST", label: "SUGGESTIONS", value: count((r) => !!r.suggestion), tone: "info", total: all },
              { b: "NO_CONFIG", label: "NO CONFIG", value: count((r) => r.status === "NO_CONFIG"), tone: "primary", total: all },
            ])}
            <div className="grid items-start gap-4 lg:grid-cols-12">
              <Reveal i={0} className="lg:col-span-7">
                <Panel icon="/images/dashboard/ic-min.png" title="REORDER PRIORITY (QTY VS MIN)" subtitle="10 อันดับที่ใกล้หมดที่สุด · กดเพื่อดูรายละเอียด" table={tbl(["PART", "QTY", "MIN", "MAX"], reorder.map((r) => [partTag(r), r.qty, r.min, r.max]))}>
                  <Bullets max={5} rows={reorder.map((r) => ({ key: r.key, label: partTag(r), sub: r.partName, qty: r.qty, min: r.min ?? 0, max: r.max ?? 0, color: STATUS_COLOR[r.status] }))} onPick={openRow} empty="ไม่มีรายการที่ต้องสั่งเติม" />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-5">
                <Panel icon="/images/dashboard/ic-product.png" title="SUGGESTION TYPES" subtitle="ประเภทคำแนะนำของ Part ทั้งหมด" table={tbl(["TYPE", "PARTS"], suggSlices.map((s) => [s.label, s.value]))}>
                  <Donut compact title="SUGGESTIONS" slices={suggSlices} />
                </Panel>
              </Reveal>
              <Reveal i={0} className="lg:col-span-4">
                <Panel icon="/images/dashboard/ic-max.png" title="EXCESS QTY BY WAREHOUSE" subtitle="ยอดเกิน MAX แยกคลัง · กดเพื่อกรอง" table={tbl(["WAREHOUSE", "EXCESS QTY"], excess.map((x) => [x.s.code, x.v]))}>
                  <BarList items={excess.map((x) => ({ key: String(x.s.stkId), label: x.s.code, value: x.v, color: whColor(x.s.stkId), sub: "EXCESS QTY" }))} max={5} active={tab === "optimization" && bucket === "EXCESS" && wh !== null ? String(wh) : null} onPick={(k) => focusTable("optimization", "EXCESS", Number(k))} empty="ไม่มีสินค้าเกิน MAX" />
                </Panel>
              </Reveal>
              <Reveal i={1} className="lg:col-span-4">
                <Panel icon="/images/dashboard/ic-min.png" title="REORDER QTY BY WAREHOUSE" subtitle="ยอดที่ควรสั่งเติมแยกคลัง · กดเพื่อกรอง" table={tbl(["WAREHOUSE", "REORDER QTY"], reQty.map((x) => [x.s.code, x.v]))}>
                  <BarList items={reQty.map((x) => ({ key: String(x.s.stkId), label: x.s.code, value: x.v, color: whColor(x.s.stkId), sub: "REORDER QTY" }))} max={5} active={tab === "optimization" && bucket === "REORDER" && wh !== null ? String(wh) : null} onPick={(k) => focusTable("optimization", "REORDER", Number(k))} empty="ไม่มีรายการที่ต้องสั่งเติม" />
                </Panel>
              </Reveal>
              <Reveal i={2} className="lg:col-span-4">
                <Panel icon="/images/dashboard/ic-stock.png" title="COVERAGE DAYS" subtitle="QTY ÷ ยอดจ่ายเฉลี่ยต่อวัน" table={tbl(["DAYS", "PARTS"], COVER_B.map((b, i) => [b.l, cover[i]]))}>
                  <Columns labels={COVER_B.map((b) => b.l)} series={[{ name: "PARTS", color: "#0ea5e9", values: cover }]} />
                </Panel>
              </Reveal>
            </div>
          </Section>

          <Section id="parts" title="PARTS" hint="ตารางรายละเอียด · กด KPI หรือกราฟด้านบนเพื่อกรอง">
            <div ref={tableRef} className="grid scroll-mt-16 gap-3">
              <div className="overflow-x-auto">
                <PillSwitch value={tab} onChange={changeTab} options={TABS} label="TABLE VIEW" />
              </div>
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
            </div>
          </Section>
        </div>
      )}
      <DrawerHost bindRef={drawer} from={filters.from} to={filters.to} />
    </PageBody>
    </LiveReveal>
  );
}

function DrawerHost({ bindRef, from, to }: { bindRef: React.RefObject<((r: PartRow | null) => void) | null>; from: string; to: string }) {
  const [row, setRow] = useState<PartRow | null>(null);
  useEffect(() => {
    bindRef.current = setRow;
    return () => {
      bindRef.current = null;
    };
  }, [bindRef]);
  return <PartDrawer row={row} from={from} to={to} onClose={() => setRow(null)} />;
}

/** sticky section nav: owns its own "which section is on screen" state, so scrolling never re-renders the whole dashboard */
function SectionNav() {
  const reduce = useReducedMotion();
  const [sec, setSec] = useState("health");
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        const v = es.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
        const id = (v?.target as HTMLElement | undefined)?.dataset.sec;
        if (id) setSec(id === "score" ? "health" : id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    document.querySelectorAll("[data-sec]").forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  const jump = (id: string) => document.getElementById(`si-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  return (
    <div className="sticky top-0 z-30 -mx-1 overflow-x-auto rounded-full px-1 py-1.5 [background:color-mix(in_srgb,var(--bg,#f3f5fb)_92%,transparent)]">
      <PillSwitch value={sec} onChange={jump} options={[...TABS, { v: "parts", l: "PARTS" }]} label="STOCK INTELLIGENCE SECTIONS" />
    </div>
  );
}

/** section title with a hairline (like the sample) + its content; observed by the sticky nav */
function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={`si-${id}`} data-sec={id} className="grid scroll-mt-16 gap-4 pt-2">
      <div className="flex items-center gap-3">
        <h2 className="shrink-0 text-[13px] font-extrabold uppercase tracking-[.16em] text-[#1f2350]">{title}</h2>
        {hint && <span className="hidden truncate text-xs font-semibold text-ink-soft md:inline">{hint}</span>}
        <span className="h-px flex-1 bg-gradient-to-r from-[#c7d2fe] to-transparent" />
      </div>
      {children}
    </section>
  );
}
