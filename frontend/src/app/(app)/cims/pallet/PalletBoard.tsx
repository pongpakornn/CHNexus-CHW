"use client";

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { useToast } from "@/components/notifications/Toasts";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { ActionMenu, type MenuAction } from "@/components/menus/ActionMenu";
import { GroupRow, useCollapsed } from "@/components/tables/GroupRow";
import { Modal } from "@/components/modals/Modal";
import { Select } from "@/components/dropdowns/Select";
import { DateField } from "@/components/forms/DateField";
import { MonthField } from "@/components/forms/MonthField";
import { api, download } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { useMobile } from "../store/MobileCards";
import { CategoryPicker, Pager, SearchField } from "../store/Toolbar";
import { syncedText } from "./PalletCards";
import { PalletCharts } from "./PalletCharts";
import { Lamp, Signal, dtBoth } from "./Signal";
import { SyncButton } from "./SyncButton";
import { STATUS_ORDER, bKey, sig, type PBoard, type PBoardRow, type PStatus } from "./types";

const PAGE = 100;
type Period = "day" | "month" | "year";

const Row = memo(function Row({ r, no }: { r: PBoardRow; no: number }) {
  return (
    <tr data-pc={bKey(r)}>
      <td className="text-center tabular-nums">{no}</td>
      <td className="text-center font-extrabold">{r.palletCode}</td>
      <td className="text-center font-bold">{r.palletType}</td>
      <td className="text-center tabular-nums font-bold">{r.inFreq}</td>
      <td className="text-center tabular-nums font-bold">{r.outFreq}</td>
      <td className="text-center tabular-nums font-bold">{r.repairFreq}</td>
      <td className="whitespace-nowrap text-center tabular-nums">{dtBoth(r.lastMoveAt)}</td>
      <td className="text-center"><Signal status={r.status} /></td>
    </tr>
  );
});

const PCard = memo(function PCard({ r, no }: { r: PBoardRow; no: number }) {
  return (
    <div className="mc-card" data-pc={bKey(r)} style={{ "--tone": sig(r.status).color } as React.CSSProperties}>
      <div className="flex items-center gap-2">
        <span className="text-xs font-extrabold tabular-nums text-ink-soft">#{no}</span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold text-[#1f2350]">{r.palletCode}</span>
        <Lamp status={r.status} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold">
        <span className="stk-chip bg-surface-2 text-ink-soft">TYPE : {r.palletType}</span>
        <Signal status={r.status} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-extrabold tabular-nums">
        <span className="stk-chip bg-surface-2">IN {r.inFreq}</span>
        <span className="stk-chip bg-surface-2">OUT {r.outFreq}</span>
        <span className="stk-chip bg-surface-2">REPAIR {r.repairFreq}</span>
        <span className="text-ink-soft">{dtBoth(r.lastMoveAt)}</span>
      </div>
    </div>
  );
});

const chip = (on: boolean) =>
  `inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold uppercase tracking-wide transition active:scale-95 ${on ? "text-white" : "bg-surface hover:bg-surface-2"}`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// PALLET CONTROL: charts on top, one pallet table grouped by customer below (?c=<customer> pre-selects the CUSTOMER filter)
export function PalletBoard({ initialCustomer }: { initialCustomer: string }) {
  const toast = useToast();
  const mobile = useMobile();
  const reduce = useReducedMotion();
  const [data, setData] = useState<PBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const failRef = useRef(false); // toast only on the first failure in a row
  const yearRef = useRef<number | null>(null);
  const monthsSig = useRef("");
  const dataRef = useRef<PBoard | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const [customer, setCustomer] = useState(initialCustomer);
  const [status, setStatus] = useState<PStatus | "">("");
  const [key, setKey] = useState("");
  const [page, setPage] = useState(0);
  const [collapsed, toggle] = useCollapsed();
  const [exp, setExp] = useState<Period | null>(null);
  const [expVal, setExpVal] = useState(today());
  const [expBusy, setExpBusy] = useState(false);
  const [expYear, setExpYear] = useState(today().slice(0, 4));
  const [expCust, setExpCust] = useState("");
  const k = useDebounced(key, 250);

  const load = useCallback(async (year?: number) => {
    const want = year ?? yearRef.current;
    try {
      const r = await api<PBoard>("/pallets/board", { query: want ? { year: want } : undefined });
      // a slower reply for another year (live reload racing a year pick) is dropped
      if (year == null && want !== yearRef.current) return;
      if (year != null) yearRef.current = year;
      // merge outside the state updater (StrictMode runs updaters twice; side effects must run once)
      const prev = dataRef.current;
      const ms = JSON.stringify(r.months);
      let next: PBoard = r;
      if (prev) {
        const rows = mergeByKey(prev.rows, r.rows, bKey);
        if (rows !== prev.rows) flashKeys(changedKeys(prev.rows, r.rows, bKey), "data-pc");
        const monthsSame = ms === monthsSig.current;
        const meta = prev.year === r.year && prev.syncedAt === r.syncedAt && prev.canSync === r.canSync && prev.years.join() === r.years.join();
        next = rows === prev.rows && monthsSame && meta ? prev : { ...r, rows, months: monthsSame ? prev.months : r.months };
      }
      monthsSig.current = ms;
      dataRef.current = next;
      setData(next);
      setFailed(false);
      failRef.current = false;
    } catch (e) {
      setFailed(true);
      if (!failRef.current) toast.show("ERROR", "ไม่สามารถโหลดข้อมูลพาเลทได้\n" + (e as Error).message, "error");
      failRef.current = true;
    }
  }, [toast]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["pallets"], () => load(), 30000);

  const pickYear = (y: number) => void load(y);
  const glide = () => requestAnimationFrame(() => tableRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
  const pickCustomer = (c: string) => (setCustomer(c), setPage(0), c && glide());
  const pickStatus = (s: PStatus | "") => (setStatus(s), setPage(0), s && glide());

  const customers = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.customer))], [data]);
  // same predicate for the charts' click, the table and the Excel (customer)
  const shown = useMemo(() => {
    const words = k.toLowerCase().split(/\s+/).filter(Boolean);
    return (data?.rows ?? []).filter((r) => {
      if (customer && r.customer !== customer) return false;
      if (status && r.status !== status) return false;
      const hay = `${r.customer} ${r.customerName} ${r.palletType} ${r.palletCode} ${r.statusText} ${sig(r.status).label}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [data, k, customer, status]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of data?.rows ?? []) if (!customer || r.customer === customer) m[r.status] = (m[r.status] ?? 0) + 1;
    return m;
  }, [data, customer]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const first = cur * PAGE;
  const view = shown.slice(first, first + PAGE);
  // groups of the visible page (rows are sorted by customer); GroupRow count = pallets of that customer in the current filter
  const groups = useMemo(() => {
    const total = new Map<string, number>();
    for (const r of shown) total.set(r.customer, (total.get(r.customer) ?? 0) + 1);
    const out: { key: string; name: string; count: number; items: { r: PBoardRow; no: number }[] }[] = [];
    view.forEach((r, i) => {
      let g = out[out.length - 1];
      if (!g || g.key !== r.customer) out.push((g = { key: r.customer, name: r.customerName, count: total.get(r.customer) ?? 0, items: [] }));
      g.items.push({ r, no: first + i + 1 });
    });
    return out;
  }, [shown, view, first]);

  async function runExport() {
    if (!exp || expBusy) return;
    const date = exp === "year" ? `${expYear}-01-01` : exp === "month" ? `${expVal.slice(0, 7)}-01` : expVal;
    setExpBusy(true);
    try {
      await download("/pallets/export", { customer: expCust, period: exp, date });
      setExp(null);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setExpBusy(false);
    }
  }
  const openExp = (p: Period) => {
    setExpVal(today());
    setExpYear(String(data?.year ?? today().slice(0, 4)));
    setExpCust(customer); // starts from the table's CUSTOMER filter, can be changed in the popup
    setExp(p);
  };
  const menu: MenuAction[] = (
    [
      ["day", "EXPORT DAY", "วัน", "#16a34a"],
      ["month", "EXPORT MONTH", "เดือน", "#2563eb"],
      ["year", "EXPORT YEAR", "ปี", "#7c3aed"],
    ] as [Period, string, string, string][]
  ).map(([p, title, th, color]) => ({
    key: p,
    title,
    detail: `ส่งออกรายงานพาเลทราย${th} เลือกลูกค้าและ${th}ได้ในหน้าต่างถัดไป (ชีท SUMMARY + MOVES)`,
    color,
    icon: p === "day" ? "calendar" : "export",
    onClick: () => openExp(p),
  }));

  return (
    <PageBody>
      <PageHeader
        icon="/icons/PalletControlPage.png" iconFull
        title="PALLET CONTROL"
        subtitle={data ? `ติดตามสถานะพาเลทหมุนเวียนของลูกค้า • ${customers.length} CUSTOMER(S)${syncedText(data.syncedAt)}` : "ติดตามสถานะพาเลทหมุนเวียนของลูกค้า"}
        actions={
          <>
            <SyncButton onDone={load} canSync={!!data?.canSync} />
            {data && <ActionMenu actions={menu} caption={["EXCEL", "DAY · MONTH · YEAR"]} />}
          </>
        }
      />
      {!data ? (
        failed ? <Empty>โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</Empty> : <Loading />
      ) : data.rows.length === 0 ? (
        <Empty>ยังไม่มีข้อมูลพาเลท กรุณาลงทะเบียนพาเลทที่ PALLET MASTER (ADD หรือ IMPORT EXCEL)</Empty>
      ) : (
        <>
          <PalletCharts data={data} customer={customer} status={status} onCustomer={pickCustomer} onStatus={pickStatus} onYear={pickYear} />

          <div ref={tableRef} className="relative z-20 flex scroll-mt-4 flex-wrap items-center gap-3 rounded-2xl border border-[#e2e4f0] bg-surface px-4 py-3 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-24px_rgb(40_45_110/0.28)]">
            <SearchField value={key} onChange={(v) => (setKey(v), setPage(0))} placeholder="Search Pallet Code, Type or Status..." />
            <CategoryPicker label="CUSTOMER" allLabel="ALL CUSTOMERS" options={customers} value={customer} onChange={(v) => (setCustomer(v), setPage(0))} />
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="FILTER BY STATUS">
              {STATUS_ORDER.filter((s) => s !== "OTHER" || counts.OTHER).map((s) => {
                const on = status === s;
                const g = sig(s);
                return (
                  <button key={s} type="button" aria-pressed={on} className={chip(on)} style={on ? { background: g.color, borderColor: g.color } : { borderColor: `color-mix(in srgb, ${g.color} 40%, transparent)`, color: g.color }} onClick={() => (setStatus(on ? "" : s), setPage(0))}>
                    <span aria-hidden>{g.glyph}</span>
                    {g.label} {(counts[s] ?? 0).toLocaleString()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={mobile ? "mc-wrap" : "max-h-[calc(100dvh-200px)] min-h-[320px] overflow-auto rounded-2xl border border-line/60 bg-surface shadow-sm"}>
            {shown.length === 0 ? (
              <Empty>ไม่พบพาเลทตามเงื่อนไขที่เลือก</Empty>
            ) : mobile ? (
              groups.map((g) => (
                <div key={g.key} className="mb-3">
                  <button type="button" aria-expanded={!collapsed.has(g.key)} onClick={() => toggle(g.key)} className="mb-2 flex w-full items-center gap-2 rounded-xl border border-[#dfe3fb] bg-[linear-gradient(90deg,#eef1ff,#fff)] px-3 py-2 text-left font-extrabold text-[#3730a3]">
                    <span className="min-w-0 flex-1 truncate">{g.key}</span>
                    <span className="rounded-full bg-[#4f46e5] px-2.5 py-0.5 text-[10px] text-white">{g.count.toLocaleString()} ITEMS</span>
                    <span className={`group-chev ${collapsed.has(g.key) ? "" : "is-open"}`} aria-hidden>›</span>
                  </button>
                  {!collapsed.has(g.key) && <div className="mc-list">{g.items.map((x) => <PCard key={bKey(x.r)} r={x.r} no={x.no} />)}</div>}
                </div>
              ))
            ) : (
              <table className="data-table store-table t-center w-full">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>NO</th>
                    <th>PALLET CODE</th>
                    <th>TYPE</th>
                    <th>IN (FREQ.)</th>
                    <th>OUT (FREQ.)</th>
                    <th>REPAIR (FREQ.)</th>
                    <th>LAST MOVE</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <Fragment key={g.key}>
                      <GroupRow colSpan={8} label="CUSTOMER" value={g.name && g.name !== g.key ? `${g.key} · ${g.name}` : g.key} count={g.count} collapsed={collapsed.has(g.key)} onToggle={() => toggle(g.key)} />
                      {!collapsed.has(g.key) && g.items.map((x) => <Row key={bKey(x.r)} r={x.r} no={x.no} />)}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {shown.length > PAGE && <Pager page={cur} pages={pages} total={shown.length} size={PAGE} onPage={setPage} />}
        </>
      )}

      <Modal
        open={!!exp}
        title={`EXPORT ${(exp ?? "day").toUpperCase()}`}
        onClose={() => setExp(null)}
        footer={
          <>
            <button className="btn bg-surface-2 !text-ink" onClick={() => setExp(null)}>CANCEL</button>
            <button className="btn bg-success" disabled={expBusy || (exp === "year" ? !/^(20\d\d|2100)$/.test(expYear) : !expVal)} onClick={runExport}>{expBusy ? "EXPORTING..." : "DOWNLOAD"}</button>
          </>
        }
      >
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">CUSTOMER</span>
            <Select
              ariaLabel="CUSTOMER"
              value={expCust}
              onChange={setExpCust}
              options={[{ value: "", label: "ALL CUSTOMERS" }, ...customers.map((c) => ({ value: c, label: c }))]}
            />
          </div>
          {exp === "year" ? (
            <div className="grid gap-1.5">
              <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">YEAR</span>
              <Select
                ariaLabel="YEAR"
                value={expYear}
                onChange={setExpYear}
                options={[...new Set([...(data?.years ?? []), Number(today().slice(0, 4))])].sort((a, b) => b - a).map((y) => ({ value: String(y), label: String(y) }))}
              />
            </div>
          ) : exp === "month" ? (
            <MonthField value={expVal.slice(0, 7)} onChange={(v) => setExpVal(`${v}-01`)} />
          ) : (
            <DateField label="DATE" value={expVal} onChange={setExpVal} />
          )}
        </div>
      </Modal>
    </PageBody>
  );
}
