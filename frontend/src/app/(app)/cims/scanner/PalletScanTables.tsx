"use client";

import { memo, useMemo } from "react";
import { Loading } from "@/components/layout/Page";
import { Signal, dtTime } from "../pallet/Signal";
import { sig } from "../pallet/types";
import { CategoryPicker } from "../store/Toolbar";
import { ACTION_COLOR, type Move, type Summary } from "./PalletMoves";

// CHECK PALLET daily tables, same look as the Store Multi-Scanner: DAILY PALLET SCAN (one row per move) + DAILY PALLET SUMMARY (one row per pallet)
export const PALLET_TYPES = ["IN", "OUT", "REPAIR"];
const SIGNAL_COLS = ["IN", "OUT", "REPAIR"] as const;
type Row = { key: string; code: string; type: string; customer: string; n: Record<string, number>; status: string };

const Empty = () => <div className="py-10 text-center text-sm font-bold text-ink-soft">ยังไม่มีรายการสแกนวันนี้</div>;
const Pill = ({ a }: { a: string }) => (
  <span className="sc-pill" style={{ "--c": ACTION_COLOR[a] ?? "var(--primary)" } as React.CSSProperties}>
    <span className="sc-pill-dot" />
    {a}
  </span>
);
const Flow = ({ s }: { s: string }) => (s ? <span className="font-extrabold" style={{ color: sig(s).color }}>{sig(s).label}</span> : <span className="text-ink-soft">-</span>);
const HeadIc = ({ d }: { d: string }) => (
  <span className="sc-tbl-ic">
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  </span>
);

const ScanRow = memo(function ScanRow({ r }: { r: Move }) {
  return (
    <tr className="sc-row" data-pm={String(r.moveId)}>
      <td className="whitespace-nowrap text-xs font-bold text-ink-soft">{dtTime(r.movedAt)}</td>
      <td className="font-bold">{r.customer}</td>
      <td className="break-all font-extrabold text-primary">{r.palletCode}</td>
      <td className="font-bold">{r.palletType}</td>
      <td><Pill a={r.action} /></td>
      <td className="whitespace-nowrap text-xs"><Flow s={r.statusBefore} /> → <Flow s={r.statusAfter} /></td>
      <td className="text-xs font-bold">{r.by}</td>
    </tr>
  );
});

const SumRow = memo(function SumRow({ r }: { r: Row }) {
  return (
    <tr>
      <td className="font-bold">{r.customer}</td>
      <td className="break-all font-extrabold text-primary">{r.code}</td>
      <td className="font-bold">{r.type}</td>
      {SIGNAL_COLS.map((a) => <td key={a} className="tabular-nums">{r.n[a] || 0}</td>)}
      <td><Signal status={r.status} /></td>
    </tr>
  );
});

export function PalletScanTables({ day, customer, onCustomer, type, onType }: { day: { rows: Move[]; summary: Summary } | null; customer: string; onCustomer: (v: string) => void; type: string; onType: (v: string) => void }) {
  const customers = useMemo(() => {
    const set = new Set((day?.rows ?? []).map((r) => r.customer).filter(Boolean));
    if (customer) set.add(customer);
    return [...set].sort();
  }, [day, customer]);
  const scans = useMemo(() => (day?.rows ?? []).filter((r) => !customer || r.customer === customer), [day, customer]);
  const sum = useMemo(() => {
    const m = new Map<string, Row>();
    // rows come newest first: the first move seen per pallet is its latest (CURRENT STATUS)
    for (const r of scans) {
      const k = `${r.customer}|${r.palletCode}`;
      let x = m.get(k);
      if (!x) m.set(k, (x = { key: k, code: r.palletCode, type: r.palletType, customer: r.customer, n: {}, status: r.statusAfter }));
      x.n[r.action] = (x.n[r.action] || 0) + 1;
    }
    return [...m.values()].filter((x) => !type || x.n[type]).sort((a, b) => a.customer.localeCompare(b.customer) || a.code.localeCompare(b.code));
  }, [scans, type]);
  const tot = (a: string) => sum.reduce((s, x) => s + (x.n[a] || 0), 0);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <CategoryPicker label="CUSTOMER" allLabel="ALL" options={customers} value={customer} onChange={onCustomer} />
        <CategoryPicker label="ACTION" allLabel="ALL" options={PALLET_TYPES} value={type} onChange={onType} />
      </div>
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="sc-card overflow-hidden">
          <div className="sc-tbl-head flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
              <HeadIc d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8" />
              DAILY PALLET SCAN ( IN / OUT / REPAIR )
            </h3>
            <span className="sc-count">{scans.length.toLocaleString()} รายการ</span>
          </div>
          <div className="max-h-[min(520px,60dvh)] overflow-auto">
            {day ? (
              <table className="data-table t-center w-full">
                <thead className="sticky top-0 z-[1]">
                  <tr>
                    <th>TIME</th>
                    <th>CUSTOMER</th>
                    <th>PALLET CODE</th>
                    <th>TYPE</th>
                    <th>ACTION</th>
                    <th>BEFORE → AFTER</th>
                    <th>BY</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.map((r) => <ScanRow key={r.moveId} r={r} />)}
                  {scans.length === 0 && <tr><td colSpan={7}><Empty /></td></tr>}
                </tbody>
              </table>
            ) : <Loading />}
          </div>
        </div>

        <div className="sc-card overflow-hidden">
          <div className="sc-tbl-head flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
              <HeadIc d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
              DAILY PALLET SUMMARY
            </h3>
            <span className="sc-count">{sum.length.toLocaleString()} พาเลท</span>
          </div>
          <div className="max-h-[min(520px,60dvh)] overflow-auto">
            {day ? (
              <table className="data-table t-center w-full">
                <thead className="sticky top-0 z-[1]">
                  <tr>
                    <th>CUSTOMER</th>
                    <th>PALLET CODE</th>
                    <th>TYPE</th>
                    <th>IN (FREQ.)</th>
                    <th>OUT (FREQ.)</th>
                    <th>REPAIR (FREQ.)</th>
                    <th>CURRENT STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {sum.map((r) => <SumRow key={r.key} r={r} />)}
                  {sum.length === 0 && <tr><td colSpan={7}><Empty /></td></tr>}
                </tbody>
                {sum.length > 0 && (
                  <tfoot className="sticky bottom-0 z-[1]">
                    <tr className="bg-surface-2 font-extrabold">
                      <td colSpan={3}>TOTAL ({sum.length.toLocaleString()} PALLETS)</td>
                      {SIGNAL_COLS.map((a) => <td key={a} className="tabular-nums">{tot(a).toLocaleString()}</td>)}
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : <Loading />}
          </div>
        </div>
      </section>
    </>
  );
}
