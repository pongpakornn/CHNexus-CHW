"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/notifications/Toasts";
import { Empty, Loading, PageBody } from "@/components/layout/Page";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { stockIcon, tileStyle } from "@/lib/stockIcons";
import { useMobile } from "../store/MobileCards";
import { SearchField, Pager } from "../store/Toolbar";
import { SyncButton } from "./SyncButton";
import { STATUS_ORDER, fk, sig, type PRow, type PStatus } from "./types";

const PAGE = 100;

function Lamp({ status }: { status: string }) {
  const s = sig(status);
  return <span className="lamp" style={{ width: 22, height: 22, "--c": s.color } as React.CSSProperties} role="img" aria-label={s.label} title={s.label}><i /></span>;
}

// SIGNAL = lamp + glyph + label (colour is never the only cue)
function Signal({ status }: { status: string }) {
  const s = sig(status);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-extrabold" style={{ color: s.color }}>
      <Lamp status={status} />
      <span aria-hidden>{s.glyph}</span>
      {s.label}
    </span>
  );
}

const Row = memo(function Row({ r, no }: { r: PRow; no: number }) {
  return (
    <tr data-pc={fk(r.palletCode)}>
      <td className="text-center tabular-nums">{no}</td>
      <td className="text-center font-bold">{r.palletType}</td>
      <td className="font-extrabold">{r.palletCode}</td>
      <td className="text-center font-semibold">{r.statusText}</td>
      <td className="text-center"><Signal status={r.status} /></td>
    </tr>
  );
});

const PCard = memo(function PCard({ r, no }: { r: PRow; no: number }) {
  return (
    <div className="mc-card" data-pc={fk(r.palletCode)} style={{ "--tone": sig(r.status).color } as React.CSSProperties}>
      <div className="flex items-center gap-2">
        <span className="text-xs font-extrabold tabular-nums text-ink-soft">#{no}</span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold text-[#1f2350]">{r.palletCode}</span>
        <Lamp status={r.status} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold">
        <span className="stk-chip bg-surface-2 text-ink-soft">TYPE : {r.palletType}</span>
        <span className="text-ink-soft">{r.statusText}</span>
      </div>
      <div className="mt-2"><Signal status={r.status} /></div>
    </div>
  );
});

const chip = (on: boolean) =>
  `inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold uppercase tracking-wide transition active:scale-95 ${on ? "text-white" : "bg-surface hover:bg-surface-2"}`;

export function PalletTable({ customer, onBack }: { customer: string; onBack: () => void }) {
  const toast = useToast();
  const mobile = useMobile();
  const [rows, setRows] = useState<PRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const failRef = useRef(false); // toast only on the first failure in a row
  const [canSync, setCanSync] = useState(false);
  const [key, setKey] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState<PStatus | "">("");
  const [page, setPage] = useState(0);
  const k = useDebounced(key, 250);
  const [ic, col] = stockIcon("STORE-FG", 0, "PRODUCT");

  const load = useCallback(async () => {
    try {
      const r = await api<{ rows: PRow[] }>("/pallets", { query: { customer } });
      setRows((prev) => {
        if (!prev) return r.rows;
        const next = mergeByKey(prev, r.rows, (x) => x.palletCode);
        if (next !== prev) flashKeys(changedKeys(prev, r.rows, (x) => fk(x.palletCode)), "data-pc");
        return next;
      });
      setFailed(false);
      failRef.current = false;
    } catch (e) {
      setFailed(true);
      if (!failRef.current) toast.show("ERROR", "ไม่สามารถโหลดรายการพาเลทได้\n" + (e as Error).message, "error");
      failRef.current = true;
    }
  }, [customer, toast]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    api<{ canSync: boolean }>("/pallets/summary").then((r) => setCanSync(!!r.canSync)).catch(() => undefined);
  }, []);
  useLive(["pallets"], load, 30000);

  const types = useMemo(() => [...new Set((rows ?? []).map((r) => r.palletType).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [rows]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of rows ?? []) m[r.status] = (m[r.status] ?? 0) + 1;
    return m;
  }, [rows]);
  const shown = useMemo(() => {
    const words = k.toLowerCase().split(/\s+/).filter(Boolean);
    return (rows ?? []).filter((r) => {
      if (type && r.palletType !== type) return false;
      if (status && r.status !== status) return false;
      const hay = `${r.palletType} ${r.palletCode} ${r.statusText} ${sig(r.status).label}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [rows, k, type, status]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const view = shown.slice(cur * PAGE, cur * PAGE + PAGE);
  const first = cur * PAGE;

  return (
    <PageBody>
      <div className="stk-head flex flex-wrap items-center gap-3">
        <button type="button" className="back-btn" onClick={onBack} title="กลับไปหน้ารวมลูกค้า (ALL CUSTOMERS)" aria-label="Back to all customers">
          <span className="back-ic">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </span>
          <span className="back-txt hidden sm:inline">ALL CUSTOMERS</span>
        </button>
        <span className="stk-tile grid size-12 shrink-0 place-items-center rounded-[16px]" style={tileStyle(col)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ic} alt="" className="size-7 object-contain" draggable={false} />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold tracking-tight text-primary md:text-2xl">PALLET CONTROL</h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold">
            <span className="stk-chip" style={{ color: col, background: `color-mix(in srgb, ${col} 10%, transparent)` }}>{customer}</span>
            <span className="stk-chip bg-surface-2 text-ink-soft">{rows ? `${rows.length.toLocaleString()} PALLETS` : "LOADING..."}</span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SyncButton onDone={load} canSync={canSync} />
        </div>
      </div>

      <div className="relative z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-[#e2e4f0] bg-surface px-4 py-3 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-24px_rgb(40_45_110/0.28)]">
        <SearchField value={key} onChange={(v) => (setKey(v), setPage(0))} placeholder="Search Pallet Code, Type or Status..." />
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="FILTER BY TYPE">
          <button type="button" aria-pressed={!type} className={chip(!type)} style={!type ? { background: "#2563eb", borderColor: "#2563eb" } : { borderColor: "#e2e4f0" }} onClick={() => (setType(""), setPage(0))}>ALL TYPES</button>
          {types.map((t) => (
            <button key={t} type="button" aria-pressed={type === t} className={chip(type === t)} style={type === t ? { background: "#2563eb", borderColor: "#2563eb" } : { borderColor: "#e2e4f0" }} onClick={() => (setType(type === t ? "" : t), setPage(0))}>{t}</button>
          ))}
        </div>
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

      <div className={mobile ? "mc-wrap" : "max-h-[calc(100dvh-330px)] min-h-[320px] overflow-auto rounded-2xl border border-line/60 bg-surface shadow-sm"}>
        {!rows ? (
          failed ? <Empty>โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</Empty> : <Loading />
        ) : shown.length === 0 ? (
          <Empty>{rows.length === 0 ? "ยังไม่มีพาเลทของลูกค้านี้ กรุณาลงทะเบียนที่ PALLET MASTER (ADD หรือ IMPORT EXCEL)" : "ไม่พบพาเลทตามเงื่อนไขที่เลือก"}</Empty>
        ) : mobile ? (
          <div className="mc-list">{view.map((r, i) => <PCard key={r.palletCode} r={r} no={first + i + 1} />)}</div>
        ) : (
          <table className="data-table store-table t-center w-full">
            <thead className="sticky top-0 z-10">
              <tr>
                <th>NO</th>
                <th>TYPE PALLET</th>
                <th className="!text-left">PALLET CODE</th>
                <th>STATUS</th>
                <th>SIGNAL</th>
              </tr>
            </thead>
            <tbody>{view.map((r, i) => <Row key={r.palletCode} r={r} no={first + i + 1} />)}</tbody>
          </table>
        )}
      </div>
      {shown.length > PAGE && <Pager page={cur} pages={pages} total={shown.length} size={PAGE} onPage={setPage} />}
    </PageBody>
  );
}
