"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { useToast } from "@/components/notifications/Toasts";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { useParts, type Part } from "@/app/(app)/mfg/kanban/shared";
import { api } from "@/lib/api";

export type BomRow = { id: number; partId: number; customer: string | null; partA: string | null; partNo: string | null; partName: string | null; steps: number; hasFg: boolean; isActive: boolean; remark: string | null; updatedAt: string | null; updatedBy: string | null; imageUrl?: string | null };

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();

// ADD / EDIT BOM: CUSTOMER filters the parts · picking any of PART A / PART NO / PART NAME fills all three (same logic as Kanban SetKanban)
export function BomForm({ row, onClose, onSaved }: { row: BomRow | null; onClose: () => void; onSaved: (m: string, newId?: number) => void }) {
  const toast = useToast();
  const parts = useParts();
  const [customers, setCustomers] = useState<{ code: string; name: string | null; isActive: boolean }[]>([]);
  const [customer, setCustomer] = useState(row?.customer ?? "");
  const [partId, setPartId] = useState<number | null>(row?.partId ?? null);
  const [remark, setRemark] = useState(row?.remark ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ rows: { code: string; name: string | null; isActive: boolean }[] }>("/master/customers")
      .then((r) => setCustomers(r.rows))
      .catch(() => setCustomers([]));
  }, []);

  const part = useMemo(() => parts?.find((p) => p.id === partId) ?? null, [parts, partId]);
  const pool = useMemo(() => (parts ?? []).filter((p) => !customer || same(p.customer, customer)), [parts, customer]);
  const custOpts = useMemo(() => customers.filter((c) => c.isActive || c.code === customer).map((c) => ({ value: c.code, label: c.code, sub: c.name ?? undefined })), [customers, customer]);
  const opts = useMemo(() => {
    const mk = (label: (p: Part) => string, sub: (p: Part) => string) => pool.filter((p) => label(p)).map((p) => ({ value: String(p.id), label: label(p), sub: sub(p) }));
    return {
      a: mk((p) => p.partA, (p) => [`PART ${p.kind}`, p.partNo, p.name, customer ? "" : p.customer].filter(Boolean).join(" · ")),
      no: mk((p) => p.partNo, (p) => [p.partA, p.name].filter(Boolean).join(" · ")),
      name: mk((p) => p.name, (p) => [p.partA, p.partNo].filter(Boolean).join(" · ")),
    };
  }, [pool, customer]);

  const pickPart = (v: string) => {
    const p = parts?.find((x) => String(x.id) === v);
    if (!p) return setPartId(null);
    setPartId(p.id);
    if (!customer && p.customer) setCustomer(customers.find((c) => same(c.code, p.customer))?.code ?? "");
  };
  const pickCustomer = (v: string) => {
    setCustomer(v);
    if (part && v && !same(part.customer, v)) setPartId(null);
  };

  const err = partId ? null : "กรุณาเลือกชิ้นงาน (PART)";
  const save = async () => {
    setTried(true);
    if (err || busy) return;
    setBusy(true);
    try {
      if (row) {
        const r = await api<{ message: string }>(`/master/bom/${row.id}`, { method: "PUT", body: { partId, customer: customer.trim(), remark: remark.trim(), isActive: row.isActive } });
        onSaved(r.message);
      } else {
        const r = await api<{ id: number; message: string }>("/master/bom", { method: "POST", body: { partId, customer: customer.trim(), remark: remark.trim() } });
        onSaved(r.message, r.id);
      }
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={row ? "EDIT BOM" : "ADD BOM"}
      footer={
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button className="btn bg-accent" disabled={busy} onClick={save}>
            {busy ? "SAVING..." : "SAVE"}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="CUSTOMER" className="sm:col-span-3" note="เลือกลูกค้าเพื่อกรองรายการ PART">
          <ComboBox ariaLabel="CUSTOMER" value={customer} onChange={pickCustomer} options={custOpts} placeholder="พิมพ์ค้นหา / เลือกลูกค้า" />
        </Field>
        <Field label="PART A" error={tried ? err : null}>
          <ComboBox ariaLabel="PART A" value={part ? String(part.id) : ""} onChange={pickPart} options={opts.a} placeholder="PART A" mono />
        </Field>
        <Field label="PART NO">
          <ComboBox ariaLabel="PART NO" value={part ? String(part.id) : ""} onChange={pickPart} options={opts.no} placeholder="PART NO" mono />
        </Field>
        <Field label="PART NAME">
          <ComboBox ariaLabel="PART NAME" value={part ? String(part.id) : ""} onChange={pickPart} options={opts.name} placeholder="PART NAME" />
        </Field>
        <Field label="REMARK" className="sm:col-span-3">
          <input className="field" value={remark} maxLength={500} onChange={(e) => setRemark(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
