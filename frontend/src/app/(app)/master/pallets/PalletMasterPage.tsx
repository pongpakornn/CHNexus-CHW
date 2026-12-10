"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { ExcelMenu } from "@/components/import/ExcelMenu";
import { Checkbox } from "@/components/forms/Checkbox";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { QrImage } from "@/components/print/QrImage";
import { Pager } from "@/components/tables/Pager";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { useDebounced } from "@/lib/useDebounced";
import { useMobile } from "../../cims/store/MobileCards";
import { SearchField } from "../../cims/store/Toolbar";
import { Signal, dtBoth } from "../../cims/pallet/Signal";
import { fk, sig } from "../../cims/pallet/types";
import { PalletLabelPrint, type LabelPallet } from "./PalletLabelPrint";

// MASTER DATA › PALLET MASTER: every returnable pallet, split by customer (chips) · ADD · EXCEL TEMPLATE / IMPORT · QR labels
type MRow = { palletCode: string; palletType: string; customer: string; customerName: string; status: string; statusText: string; origin: string; createdAt: string | null; createdBy: string | null };
type MCust = { customer: string; name: string; count: number };
type Data = { rows: MRow[]; customers: MCust[] };
type CustRow = { customer: string; name: string | null };
const PAGE = 50;
const rk = (r: MRow) => r.palletCode; // primary key
const dk = (r: MRow) => fk(rk(r));

const chip = (on: boolean) =>
  `inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold uppercase tracking-wide transition active:scale-95 ${on ? "text-white" : "bg-surface hover:bg-surface-2"}`;

type RowAct = { tick: (k: string, v: boolean) => void };

const Row = memo(function Row({ r, no, on, act }: { r: MRow; no: number; on: boolean; act: RowAct }) {
  return (
    <tr data-pm={dk(r)} onClick={() => act.tick(rk(r), !on)} className={`cursor-pointer ${on ? "bg-accent-soft/20" : ""}`}>
      <td className="text-center" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`SELECT ${r.palletCode}`} checked={on} onChange={(e) => act.tick(rk(r), e.target.checked)} /></td>
      <td className="text-center tabular-nums">{no}</td>
      <td className="font-bold">{r.customerName || r.customer}</td>
      <td className="text-center font-bold">{r.palletType}</td>
      <td className="font-extrabold">{r.palletCode}</td>
      <td className="text-center"><QrImage text={r.palletCode} size={44} /></td>
      <td className="text-center"><Signal status={r.status} /></td>
      <td className="whitespace-nowrap text-center text-xs font-bold text-ink-soft">{dtBoth(r.createdAt)}</td>
    </tr>
  );
});

const Card = memo(function Card({ r, no, on, act }: { r: MRow; no: number; on: boolean; act: RowAct }) {
  return (
    <div className="mc-card" data-pm={dk(r)} style={{ "--tone": sig(r.status).color } as React.CSSProperties}>
      <div className="flex items-center gap-2">
        <Checkbox checked={on} onChange={(v) => act.tick(rk(r), v)} />
        <span className="text-xs font-extrabold tabular-nums text-ink-soft">#{no}</span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold text-[#1f2350]">{r.palletCode}</span>
        <QrImage text={r.palletCode} size={48} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold">
        <span className="stk-chip bg-surface-2 text-ink-soft">{r.customerName || r.customer}</span>
        <span className="stk-chip bg-surface-2 text-ink-soft">TYPE : {r.palletType}</span>
        <span className="text-ink-soft">{dtBoth(r.createdAt)}</span>
      </div>
      <div className="mt-2"><Signal status={r.status} /></div>
    </div>
  );
});

export default function PalletMasterPage() {
  const toast = useToast();
  const { me } = useAuth();
  const mobile = useMobile();
  const canEdit = !!me?.can.palletControlEdit;
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const failRef = useRef(false);
  const [cust, setCust] = useState("");
  const [key, setKey] = useState("");
  const [page, setPage] = useState(0);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [labels, setLabels] = useState<LabelPallet[] | null>(null);
  const k = useDebounced(key, 250);

  const load = useCallback(async () => {
    try {
      const r = await api<Data>("/pallets/master");
      setData((prev) => {
        if (!prev) return r;
        const rows = mergeByKey(prev.rows, r.rows, rk);
        if (rows !== prev.rows) flashKeys(changedKeys(prev.rows, r.rows, dk), "data-pm");
        return rows === prev.rows && JSON.stringify(prev.customers) === JSON.stringify(r.customers) ? prev : { rows, customers: r.customers };
      });
      setFailed(false);
      failRef.current = false;
    } catch (e) {
      setFailed(true);
      if (!failRef.current) toast.show("ERROR", "ไม่สามารถโหลดรายการพาเลทได้\n" + (e as Error).message, "error");
      failRef.current = true;
    }
  }, [toast]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["pallets"], load, 30000);

  const rows = data?.rows;
  const shown = useMemo(() => {
    const words = k.toLowerCase().split(/\s+/).filter(Boolean);
    return (rows ?? []).filter((r) => {
      if (cust && r.customer !== cust) return false;
      const hay = `${r.customerName} ${r.customer} ${r.palletType} ${r.palletCode} ${r.statusText}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [rows, k, cust]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const view = shown.slice(cur * PAGE, cur * PAGE + PAGE);
  const act = useMemo<RowAct>(() => ({ tick: (key2, v) => setTicked((s) => { const n = new Set(s); if (v) n.add(key2); else n.delete(key2); return n; }) }), []);
  const nTick = useMemo(() => (rows ?? []).filter((r) => ticked.has(rk(r))).length, [rows, ticked]);
  const total = (data?.customers ?? []).reduce((a, c) => a + c.count, 0);
  const allOn = view.length > 0 && view.every((r) => ticked.has(rk(r)));

  const openLabels = () => {
    const src = nTick > 0 ? (rows ?? []).filter((r) => ticked.has(rk(r))) : shown;
    if (src.length === 0) return toast.show("QR", "ไม่มีพาเลทให้พิมพ์ QR", "warn");
    setLabels(src.map(({ palletCode, palletType, customer, customerName }) => ({ palletCode, palletType, customer, customerName })));
  };
  const tickPage = (v: boolean) => setTicked((s) => { const n = new Set(s); for (const r of view) { if (v) n.add(rk(r)); else n.delete(rk(r)); } return n; });

  return (
    <PageBody className="md-gray md-color-actions">
      <PageHeader
        icon="/icons/StoreMaxMin.png"
        title="PALLET MASTER"
        subtitle="MASTER DATA · พาเลทหมุนเวียนแยกตามลูกค้า / QR CODE"
        actions={
          <>
            <ExcelMenu templateUrl="/pallets/template" importUrl="/pallets/import" applyUrl="/pallets/import/apply" canTemplate={canEdit} canImport={canEdit} title="PALLET" onDone={load} />
            <button type="button" className="fill-btn" onClick={openLabels} disabled={!rows}>
              {nTick > 0 ? `EXPORT QR (${nTick.toLocaleString()})` : "EXPORT QR"}
            </button>
            {nTick > 0 && <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => setTicked(new Set())}>CLEAR SELECTION ({nTick.toLocaleString()})</button>}
            {canEdit && <button type="button" className="cta-btn is-purple" onClick={() => setAdding(true)}>＋ ADD PALLET</button>}
          </>
        }
      />

      <div className="relative z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-[#e2e4f0] bg-surface px-4 py-3 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-24px_rgb(40_45_110/0.28)]">
        <SearchField value={key} onChange={(v) => (setKey(v), setPage(0))} placeholder="Search Customer, Type or Pallet Code..." />
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="FILTER BY CUSTOMER">
          <button type="button" aria-pressed={!cust} className={chip(!cust)} style={!cust ? { background: "#2563eb", borderColor: "#2563eb" } : { borderColor: "#e2e4f0" }} onClick={() => (setCust(""), setPage(0))}>ALL {total.toLocaleString()}</button>
          {(data?.customers ?? []).map((c) => (
            <button key={c.customer} type="button" aria-pressed={cust === c.customer} className={chip(cust === c.customer)} style={cust === c.customer ? { background: "#2563eb", borderColor: "#2563eb" } : { borderColor: "#e2e4f0" }} onClick={() => (setCust(cust === c.customer ? "" : c.customer), setPage(0))}>
              {c.name || c.customer} {c.count.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      <div className={mobile ? "mc-wrap" : "max-h-[calc(100dvh-330px)] min-h-[320px] overflow-auto rounded-2xl border border-line/60 bg-surface shadow-sm"}>
        {!data ? (
          failed ? <Empty>โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</Empty> : <Loading />
        ) : shown.length === 0 ? (
          <Empty>{data.rows.length === 0 ? "ยังไม่มีพาเลทในระบบ" : "ไม่พบพาเลทตามเงื่อนไขที่เลือก"}</Empty>
        ) : mobile ? (
          <div className="mc-list">{view.map((r, i) => <Card key={rk(r)} r={r} no={cur * PAGE + i + 1} on={ticked.has(rk(r))} act={act} />)}</div>
        ) : (
          <table className="data-table store-table t-center w-full">
            <thead className="sticky top-0 z-10">
              <tr>
                <th><input type="checkbox" aria-label="SELECT PAGE" checked={allOn} onChange={(e) => tickPage(e.target.checked)} /></th>
                <th>NO</th>
                <th className="!text-left">CUSTOMER</th>
                <th>TYPE PALLET</th>
                <th className="!text-left">PALLET CODE</th>
                <th>QR</th>
                <th>STATUS</th>
                <th>CREATED</th>
              </tr>
            </thead>
            <tbody>{view.map((r, i) => <Row key={rk(r)} r={r} no={cur * PAGE + i + 1} on={ticked.has(rk(r))} act={act} />)}</tbody>
          </table>
        )}
      </div>
      {shown.length > PAGE && <Pager page={cur} pages={pages} total={shown.length} size={PAGE} onPage={setPage} />}

      {adding && <AddModal types={data?.rows ?? []} onClose={() => setAdding(false)} onDone={() => (setAdding(false), load())} />}
      {labels && <PalletLabelPrint items={labels} title="PALLET QR" onClose={() => setLabels(null)} />}
    </PageBody>
  );
}

function AddModal({ types, onClose, onDone }: { types: MRow[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [custs, setCusts] = useState<CustRow[] | null>(null);
  const [customer, setCustomer] = useState("");
  const [type, setType] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    api<{ customers: CustRow[] }>("/pallets/customers")
      .then((r) => setCusts(r.customers))
      .catch((e) => (setCusts([]), toast.show("ERROR", "โหลดรายชื่อลูกค้าไม่สำเร็จ\n" + (e as Error).message, "error")));
  }, [toast]);

  const custOpts = useMemo(() => (custs ?? []).map((c) => ({ value: c.customer, label: c.name || c.customer, sub: c.customer })), [custs]);
  const typeOpts = useMemo(() => [...new Set(types.filter((r) => r.customer === customer).map((r) => r.palletType).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((t) => ({ value: t, label: t })), [types, customer]);

  async function save() {
    if (lock.current) return;
    const t = type.trim();
    const c = code.trim();
    if (!customer) return toast.show("PALLET", "กรุณาเลือกลูกค้า", "warn");
    if (!t) return toast.show("PALLET", "กรุณาระบุ TYPE PALLET", "warn");
    if (!c) return toast.show("PALLET", "กรุณาระบุ PALLET CODE", "warn");
    lock.current = true;
    setBusy(true);
    try {
      await api("/pallets/master", { method: "POST", body: { customer, palletType: t, palletCode: c } });
      toast.show("PALLET", `เพิ่มพาเลท ${c} แล้ว`, "ok");
      onDone();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="＋ ADD PALLET"
      onClose={onClose}
      footer={
        <>
          <button className="fill-btn mr-auto" onClick={onClose} disabled={busy}>CANCEL</button>
          <button className="cta-btn is-purple" onClick={save} disabled={busy}>{busy ? "SAVING..." : "SAVE"}</button>
        </>
      }
    >
      <div className="grid gap-4">
        <label className="grid gap-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">CUSTOMER</span>
          {custs ? <ComboBox value={customer} options={custOpts} onChange={(v) => (setCustomer(v), setType(""))} placeholder="เลือกลูกค้า" ariaLabel="CUSTOMER" /> : <Loading compact />}
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">TYPE PALLET</span>
          <ComboBox value={type} options={typeOpts} onChange={setType} free={(t) => t.trim() || null} placeholder="เลือก หรือพิมพ์ชนิดใหม่" ariaLabel="TYPE PALLET" disabled={!customer} />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">PALLET CODE</span>
          <input className="field" value={code} maxLength={50} autoComplete="off" onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="เช่น P-0001" />
        </label>
      </div>
    </Modal>
  );
}
