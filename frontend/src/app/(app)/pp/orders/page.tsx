"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { Modal } from "@/components/modals/Modal";
import { Reveal } from "@/components/motion/Reveal";
import { useToast } from "@/components/notifications/Toasts";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { daysAgo, isoDate, today } from "@/lib/format";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { useDebounced } from "@/lib/useDebounced";
import "../pp.css";

// 🧾 PRODUCTION PLAN › PRODUCTION ORDER: plan a part on a machine (qty, per box, date, shift) · RELEASE makes the Kanban cards from the BOM routing
//   board grouped by machine · status PLANNED / RELEASED / DONE / CANCELLED · phone = cards · updates itself (topic "pporder")
type Status = "PLANNED" | "RELEASED" | "DONE" | "CANCELLED";
type Order = {
  orderId: number;
  orderNo: string;
  bomId: number;
  partId: number;
  partA?: string | null;
  partNo?: string | null;
  partName?: string | null;
  name?: string | null;
  customer?: string | null;
  machineCode: string | null;
  planDate: string;
  shift: string | null;
  qty: number;
  perBox: number;
  status: Status;
  remark: string | null;
  cards?: number | null;
};
type PartOpt = { bomId: number; partId: number; partA: string | null; partNo: string | null; name: string | null; customer: string | null; packSize: number | null; perBox: number | null; machineCode: string | null };
type Mach = { code: string; group?: string | null };
type Form = { id: number; bomId: string; machine: string; qty: string; perBox: string; date: string; shift: string; remark: string };

const STATUS_TONE: Record<Status, string> = {
  PLANNED: "bg-surface-2 text-ink-soft",
  RELEASED: "bg-accent-soft text-accent",
  DONE: "bg-emerald-100 text-emerald-700",
  CANCELLED: "bg-rose-100 text-rose-700",
};
const SHIFTS = [
  { value: "", label: "- ไม่ระบุ -" },
  { value: "DAY", label: "DAY" },
  { value: "NIGHT", label: "NIGHT" },
];
const d10 = (v: string) => v.slice(0, 10);
const nameOf = (o: Order) => o.partName ?? o.name ?? "";
const cardsOf = (qty: number, perBox: number) => (qty > 0 && perBox > 0 ? Math.ceil(qty / perBox) : 0);
const blankForm = (): Form => ({ id: 0, bomId: "", machine: "", qty: "", perBox: "", date: today(), shift: "", remark: "" });

export default function Page() {
  const can = useAuth().me?.can;
  const canAdd = can?.ppOrderAdd === true;
  const canEdit = can?.ppOrderEdit === true;
  const toast = useToast();
  const { confirm } = useDialogs();
  const [from, setFrom] = useState(() => daysAgo(1));
  const [to, setTo] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return isoDate(d);
  });
  const [machine, setMachine] = useState("");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [machines, setMachines] = useState<Mach[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ rows: (Omit<Order, "orderId" | "cards"> & { id: number; piCards?: number | null })[] }>("/pp/orders", { query: { from, to, machine } });
      const next: Order[] = r.rows.map(({ id, piCards, ...x }) => ({ ...x, orderId: id, cards: piCards || null }));
      setOrders((prev) => {
        if (!prev) return next;
        const merged = mergeByKey(prev, next, (o) => o.orderId);
        if (merged !== prev) flashKeys(changedKeys(prev, next, (o) => o.orderId), "data-order");
        return merged;
      });
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setOrders((o) => o ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, machine]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  useLive(["pporder"], load);
  useEffect(() => {
    api<Mach[]>("/master/machines/plan")
      .then(setMachines)
      .catch(() => setMachines([]));
  }, []);

  // /master/machines/plan is press-only: add machines that appear on loaded orders so non-press machines stay selectable
  const allMachines = useMemo(() => {
    const codes = new Set(machines.map((m) => m.code));
    const extra = (orders ?? []).map((o) => o.machineCode).filter((c): c is string => !!c && !codes.has(c));
    return [...machines, ...[...new Set(extra)].map((code) => ({ code }))];
  }, [machines, orders]);
  const machOpts = useMemo(() => [{ value: "", label: "ALL MACHINES" }, ...allMachines.map((m) => ({ value: m.code, label: m.code }))], [allMachines]);
  const groups = useMemo(() => {
    const g = new Map<string, Order[]>();
    for (const o of orders ?? []) g.set(o.machineCode || "NO MACHINE", [...(g.get(o.machineCode || "NO MACHINE") ?? []), o]);
    return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [orders]);

  const act = useCallback(
    async (o: Order, what: "release" | "cancel") => {
      const rel = what === "release";
      let cards = `${cardsOf(o.qty, o.perBox)} ใบ Kanban`;
      if (rel) {
        try {
          const c = await api<{ pi: number; pw: number }>("/pp/orders/preview-cards", { query: { bomId: o.bomId, qty: o.qty, perBox: o.perBox } });
          cards = `ผลิต ${c.pi} ใบ / เบิก ${c.pw} ใบ`;
        } catch {
          /* fall back to the client estimate */
        }
      }
      const ok = await confirm({
        title: rel ? "RELEASE ORDER" : "CANCEL ORDER",
        message: rel ? `ปล่อยใบสั่งผลิต ${o.orderNo} (${cards}) ใช่หรือไม่` : `ยกเลิกใบสั่งผลิต ${o.orderNo} ใช่หรือไม่`,
        ok: rel ? "RELEASE" : "CANCEL ORDER",
        danger: !rel,
      });
      if (!ok) return;
      setBusyId(o.orderId);
      try {
        const r = await api<{ message: string }>(`/pp/orders/${o.orderId}/${what}`, { method: "POST" });
        toast.show("SUCCESS", r.message, "ok");
        load();
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      } finally {
        setBusyId(null);
      }
    },
    [confirm, toast, load],
  );
  const edit = useCallback(
    (o: Order) => setForm({ id: o.orderId, bomId: String(o.bomId), machine: o.machineCode ?? "", qty: String(o.qty), perBox: String(o.perBox), date: d10(o.planDate), shift: o.shift ?? "", remark: o.remark ?? "" }),
    [],
  );

  return (
    <PageBody className="pp-page">
      <PageHeader
        icon="/icons/PickList.png"
        title="PRODUCTION ORDER"
        subtitle="PRODUCTION PLAN • ใบสั่งผลิต → ปล่อยเป็น Kanban ตาม ROUTING ของ BOM"
        actions={
          canAdd && (
            <button className="btn bg-accent" onClick={() => setForm(blankForm())}>
              + NEW ORDER
            </button>
          )
        }
      />
      <Card clip={false} bodyClass="grid grid-cols-1 gap-3 p-3 sm:grid-cols-3 md:p-4">
        <Field label="FROM">
          <input type="date" className="field" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </Field>
        <Field label="TO">
          <input type="date" className="field" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </Field>
        <Field label="MACHINE">
          <Select ariaLabel="MACHINE" value={machine} onChange={setMachine} options={machOpts} />
        </Field>
      </Card>

      {!orders ? (
        <Loading />
      ) : groups.length === 0 ? (
        <Card>
          <Empty>ไม่พบใบสั่งผลิตในช่วงนี้</Empty>
        </Card>
      ) : (
        groups.map(([m, list], i) => (
          <Reveal key={m} i={Math.min(i, 6)}>
            <Card
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="font-mono">{m}</span>
                  <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-extrabold text-accent">{list.length} ORDER</span>
                </span>
              }
              bodyClass="grid gap-2 p-3 md:p-4"
            >
              {list.map((o) => (
                <OrderRow key={o.orderId} o={o} busy={busyId === o.orderId} canEdit={canEdit} onAct={act} onEdit={edit} />
              ))}
            </Card>
          </Reveal>
        ))
      )}

      {form && <OrderModal key={form.id} init={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} machines={allMachines} />}
    </PageBody>
  );
}

// one order: card on phone, a row on desktop (same markup, grid changes) · memo = a live refresh re-renders only the changed order
const OrderRow = memo(function OrderRow({ o, busy, canEdit, onAct, onEdit }: { o: Order; busy: boolean; canEdit: boolean; onAct: (o: Order, w: "release" | "cancel") => void; onEdit: (o: Order) => void }) {
  return (
    <div data-order={o.orderId} className="grid grid-cols-2 items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-3 py-2 md:grid-cols-[9rem_minmax(0,1fr)_6rem_7rem_6rem_auto]">
      <span className="font-mono text-sm font-extrabold">{o.orderNo}</span>
      <span className="col-span-2 min-w-0 md:order-none md:col-span-1">
        <b className="font-mono">{o.partA ?? o.partNo ?? "-"}</b> <span className="text-ink-soft">{nameOf(o)}</span>
        {o.customer && <span className="ml-2 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-extrabold text-accent">{o.customer}</span>}
        {o.remark && <span className="block truncate text-xs text-ink-soft">{o.remark}</span>}
      </span>
      <span className="text-sm font-semibold">
        {d10(o.planDate)}
        {o.shift ? ` · ${o.shift}` : ""}
      </span>
      <span className="text-sm">
        <b className="font-mono">{o.qty.toLocaleString()}</b> PCS <span className="text-ink-soft">/ {o.perBox.toLocaleString()} = {o.cards ?? cardsOf(o.qty, o.perBox)} ใบ</span>
      </span>
      <span className={`w-fit rounded-md px-2 py-0.5 text-[11px] font-extrabold ${STATUS_TONE[o.status]}`}>{o.status}</span>
      <span className="col-span-2 flex flex-wrap justify-end gap-1 md:col-span-1">
        {canEdit && o.status === "PLANNED" && (
          <>
            <button type="button" className="btn-ghost !px-3 !py-1 text-xs" disabled={busy} onClick={() => onEdit(o)}>
              EDIT
            </button>
            <button type="button" className="btn bg-accent !px-3 !py-1 text-xs" disabled={busy} onClick={() => onAct(o, "release")}>
              {busy ? "..." : "RELEASE"}
            </button>
          </>
        )}
        {canEdit && (o.status === "PLANNED" || o.status === "RELEASED") && (
          <button type="button" className="btn-ghost !px-3 !py-1 text-xs text-danger" disabled={busy} onClick={() => onAct(o, "cancel")}>
            CANCEL
          </button>
        )}
      </span>
    </div>
  );
});

function OrderModal({ init, machines, onClose, onSaved }: { init: Form; machines: Mach[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<Form>(init);
  const [parts, setParts] = useState<PartOpt[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // shortcut: loads every part with a BOM once and filters in the ComboBox, switch to ?q= search if the list grows past a few hundred
    api<PartOpt[]>("/pp/orders/parts")
      .then(setParts)
      .catch((e: Error) => {
        setParts([]);
        toast.show("ERROR", e.message, "error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (p: Partial<Form>) => setF((o) => ({ ...o, ...p }));
  const partOpts = useMemo(() => (parts ?? []).map((p) => ({ value: String(p.bomId), label: `${p.partA ?? p.partNo ?? "-"} · ${p.name ?? ""}`, sub: [p.partNo, p.customer].filter(Boolean).join(" · ") })), [parts]);
  const partMachine = parts?.find((x) => String(x.bomId) === f.bomId)?.machineCode;
  const machOpts = useMemo(() => {
    const codes = new Set(machines.map((m) => m.code));
    for (const c of [partMachine, f.machine]) if (c) codes.add(c);
    return [...codes].map((code) => ({ value: code, label: code }));
  }, [machines, partMachine, f.machine]);
  const pickPart = (v: string) => {
    const p = parts?.find((x) => String(x.bomId) === v);
    set({ bomId: v, machine: p?.machineCode ?? f.machine, perBox: p ? String(p.perBox ?? p.packSize ?? "") : f.perBox });
  };
  const qty = Number(f.qty);
  const per = Number(f.perBox);
  const dq = useDebounced(f.qty, 400);
  const dp = useDebounced(f.perBox, 400);
  const [cards, setCards] = useState<{ pi: number; pw: number } | null>(null);
  useEffect(() => {
    if (!f.bomId || !(Number(dq) > 0) || !(Number(dp) > 0)) return;
    let live = true;
    api<{ pi: number; pw: number }>("/pp/orders/preview-cards", { query: { bomId: f.bomId, qty: dq, perBox: dp } })
      .then((c) => live && setCards(c))
      .catch(() => live && setCards({ pi: cardsOf(Number(dq), Number(dp)), pw: 0 }));
    return () => {
      live = false;
    };
  }, [f.bomId, dq, dp]);
  const cardsNote = f.bomId && qty > 0 && per > 0 && cards ? `ผลิต ${cards.pi.toLocaleString()} ใบ / เบิก ${cards.pw.toLocaleString()} ใบ` : undefined;

  const save = async () => {
    if (busy) return;
    if (!f.bomId) return toast.show("WARNING", "กรุณาเลือก PART", "warn");
    if (!(qty > 0)) return toast.show("WARNING", "QTY ต้องมากกว่า 0", "warn");
    if (!(per > 0)) return toast.show("WARNING", "PER BOX ต้องมากกว่า 0", "warn");
    if (!f.date) return toast.show("WARNING", "กรุณาเลือกวันที่", "warn");
    const p = parts?.find((x) => String(x.bomId) === f.bomId);
    setBusy(true);
    try {
      const body = { bomId: Number(f.bomId), partId: p?.partId, machineCode: f.machine || null, planDate: f.date, shift: f.shift || null, qty, perBox: per, remark: f.remark.trim() };
      const r = await api<{ message: string }>(f.id ? `/pp/orders/${f.id}` : "/pp/orders", { method: f.id ? "PUT" : "POST", body });
      toast.show("SAVED", r.message, "ok");
      onSaved();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={f.id ? "EDIT ORDER" : "NEW ORDER"}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <button className="btn-ghost" disabled={busy} onClick={onClose}>
            CLOSE
          </button>
          <button className="btn bg-accent" disabled={busy || !parts} onClick={save}>
            {busy ? "SAVING..." : "SAVE"}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="PART (มี BOM)" className="sm:col-span-2">
          <ComboBox ariaLabel="PART" value={f.bomId} onChange={pickPart} options={partOpts} disabled={!parts || f.id > 0} placeholder={parts ? "พิมพ์รหัสหรือชื่อชิ้นงาน" : "กำลังโหลด..."} />
        </Field>
        <Field label="MACHINE">
          <ComboBox ariaLabel="MACHINE" value={f.machine} onChange={(v) => set({ machine: v })} options={machOpts} mono placeholder="เลือกเครื่องจักร" />
        </Field>
        <Field label="DATE">
          <input type="date" className="field" value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="SHIFT">
          <Select ariaLabel="SHIFT" value={f.shift} onChange={(v) => set({ shift: v })} options={SHIFTS} />
        </Field>
        <Field label="QTY (PCS)">
          <input className="field font-mono" inputMode="numeric" value={f.qty} onChange={(e) => set({ qty: e.target.value.replace(/\D/g, "").slice(0, 8) })} />
        </Field>
        <Field label="PER BOX (PCS)" note={cardsNote}>
          <input className="field font-mono" inputMode="numeric" value={f.perBox} onChange={(e) => set({ perBox: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
        </Field>
        <Field label="REMARK" className="sm:col-span-2">
          <input className="field" value={f.remark} maxLength={300} onChange={(e) => set({ remark: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
