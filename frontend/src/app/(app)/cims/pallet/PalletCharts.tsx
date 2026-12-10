"use client";

import { useMemo } from "react";
import { Panel, KpiCard } from "../stock-intel/IntelPanel";
import { BarList, Columns, Donut, Legend, Reveal, pal, type BarItem } from "../stock-intel/IntelCharts";
import { SIGNAL, SIG_HEX, STATUS_ORDER, type PBoard, type PStatus } from "./types";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// Top: KPI row + monthly usage + status donut + top customers. Data follows the CUSTOMER filter; a click filters the table (same predicate).
export function PalletCharts({ data, customer, status, onCustomer, onStatus, onYear }: {
  data: PBoard;
  customer: string;
  status: PStatus | "";
  onCustomer: (c: string) => void;
  onStatus: (s: PStatus | "") => void;
  onYear: (y: number) => void;
}) {
  const { scoped, monthly, counts, top } = useMemo(() => {
    const scoped = customer ? data.rows.filter((r) => r.customer === customer) : data.rows;
    const monthly = { in: Array(12).fill(0), out: Array(12).fill(0), repair: Array(12).fill(0) } as Record<"in" | "out" | "repair", number[]>;
    for (const m of data.months) {
      if (customer && m.customer !== customer) continue;
      monthly.in[m.month - 1] += m.in;
      monthly.out[m.month - 1] += m.out;
      monthly.repair[m.month - 1] += m.repair;
    }
    const counts: Record<string, number> = {};
    for (const r of scoped) counts[r.status] = (counts[r.status] ?? 0) + 1;
    const byCust = new Map<string, number>();
    for (const r of data.rows) if (r.status === "OUT") byCust.set(r.customer, (byCust.get(r.customer) ?? 0) + 1); // pallets out now
    const names = new Map(data.rows.map((r) => [r.customer, r.customerName]));
    const top: BarItem[] = [...byCust]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v], i) => ({ key: k, label: k, value: v, color: pal(i), sub: names.get(k) }));
    return { scoped, monthly, counts, top };
  }, [data, customer]);

  const total = scoped.length;
  const kpi = (s: PStatus, i: number, tone: "success" | "info" | "warning", label: string) => (
    <KpiCard key={s} i={i} label={label} value={counts[s] ?? 0} total={total} totalLabel="PALLETS" tone={tone} hint={SIGNAL[s].th} active={status === s} onClick={() => onStatus(status === s ? "" : s)} />
  );
  const slices = STATUS_ORDER.map((s) => ({ key: s, label: SIGNAL[s].label, value: counts[s] ?? 0, color: SIG_HEX[s] }));
  const yearPick = (
    <div className="flex items-center gap-1" role="group" aria-label="YEAR">
      {data.years.map((y) => (
        <button key={y} type="button" aria-pressed={y === data.year} onClick={() => onYear(y)} className={`h-8 rounded-lg border px-2.5 text-xs font-extrabold tabular-nums transition active:scale-95 ${y === data.year ? "border-[#2563eb] bg-[#2563eb] text-white" : "border-[#e2e4f0] bg-surface hover:bg-surface-2"}`}>{y}</button>
      ))}
    </div>
  );
  const legend = (["IN", "OUT", "REPAIR"] as PStatus[]).map((s) => ({ label: s, color: SIG_HEX[s] }));

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard i={0} label="TOTAL PALLETS" value={total} tone="accent" hint={customer || "ALL CUSTOMERS"} />
        {kpi("IN", 1, "success", "IN STOCK")}
        {kpi("OUT", 2, "info", "OUT")}
        {kpi("REPAIR", 3, "warning", "REPAIR")}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Reveal i={1} className="h-full xl:col-span-2">
          <Panel
            title="MONTHLY USAGE"
            subtitle={`${data.year} · ${customer || "ALL CUSTOMERS"} · PALLETS PER MONTH`}
            actions={yearPick}
            table={{ head: ["MONTH", "IN", "OUT", "REPAIR"], rows: MONTHS.map((m, i) => [m, monthly.in[i], monthly.out[i], monthly.repair[i]]) }}
          >
            <Columns
              labels={MONTHS}
              series={[
                { name: "IN", color: SIG_HEX.IN, values: monthly.in },
                { name: "OUT", color: SIG_HEX.OUT, values: monthly.out },
                { name: "REPAIR", color: SIG_HEX.REPAIR, values: monthly.repair },
              ]}
              empty="ยังไม่มีการเคลื่อนไหวพาเลทในปีนี้"
            />
            <Legend items={legend} />
          </Panel>
        </Reveal>
        <Reveal i={2} className="h-full">
          <Panel title="STATUS" subtitle={customer || "ALL CUSTOMERS"}>
            <Donut slices={slices} title="PALLETS" active={status || null} onPick={(k) => onStatus(status === k ? "" : (k as PStatus))} />
          </Panel>
        </Reveal>
      </div>
      <Reveal i={3}>
        <Panel title="TOP CUSTOMERS" subtitle={`PALLETS OUT NOW · CLICK = FILTER TABLE`}>
          <BarList items={top} active={customer || null} onPick={(k) => onCustomer(customer === k ? "" : k)} max={5} empty="ยังไม่มีการส่งออกพาเลทในปีนี้" />
        </Panel>
      </Reveal>
    </div>
  );
}
