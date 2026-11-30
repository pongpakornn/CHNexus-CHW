"use client";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { Select } from "@/components/dropdowns/Select";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { api } from "@/lib/api";
import { CHART_TYPES, type ChartInput, type ChartSummary, type ChartType } from "../lib/types";

const L = "mb-1 block text-[11px] font-extrabold uppercase text-ink-soft";
/** STORE-FG + STORE-SUB part (GET /mifc/charts/parts) */
type Part = { id: number; partNo: string; name: string; customer: string; stock: string };
const PICK = "#"; // ComboBox value of a picked part = "#<id>" (anything else = typed text)

// ADD / EDIT MIFC header (repo ChartFormModal) - house Modal + fields
export function ChartFormModal({
  chart,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  chart?: ChartSummary | null;
  busy: boolean;
  error?: string | null;
  onSubmit: (input: ChartInput) => void;
  onClose: () => void;
}) {
  const editing = !!chart;
  const [form, setForm] = useState<ChartInput>({
    code: chart?.code ?? "",
    name: chart?.name ?? "",
    lineName: chart?.lineName ?? "",
    partNo: chart?.partNo ?? "",
    partName: chart?.partName ?? "",
    customer: chart?.customer ?? "",
    chartType: chart?.chartType ?? "Initial",
    description: chart?.description ?? "",
  });
  const [touched, setTouched] = useState(false);
  const set = (k: keyof ChartInput, v: string) => setForm((f) => ({ ...f, [k]: v }));

  // CUSTOMER -> PART NO / PRODUCT NAME of STORE-FG + STORE-SUB; picking one fills customer, part no and product name
  const [parts, setParts] = useState<Part[]>([]);
  useEffect(() => {
    api<Part[]>("/mifc/charts/parts").then(setParts, () => setParts([]));
  }, []);
  const customerOpts = useMemo(() => [...new Set(parts.map((p) => p.customer).filter(Boolean))].sort().map((c) => ({ value: c, label: c })), [parts]);
  const mine = useMemo(() => (form.customer ? parts.filter((p) => p.customer === form.customer) : parts), [parts, form.customer]);
  const noOpts = useMemo(() => mine.map((p) => ({ value: PICK + p.id, label: p.partNo, sub: [p.name, p.customer, p.stock].filter(Boolean).join(" · ") })), [mine]);
  const nameOpts = useMemo(() => mine.map((p) => ({ value: PICK + p.id, label: p.name || p.partNo, sub: [p.partNo, p.customer, p.stock].filter(Boolean).join(" · ") })), [mine]);
  const pick = (field: "partNo" | "partName") => (v: string) => {
    const p = v.startsWith(PICK) ? parts.find((x) => PICK + x.id === v) : undefined;
    if (p) setForm((f) => ({ ...f, partNo: p.partNo, partName: p.name, customer: p.customer || f.customer }));
    else set(field, v);
  };
  const nameError = touched && !form.name.trim() ? "กรุณากรอกชื่อ MIFC" : null;

  const submit = () => {
    setTouched(true);
    if (!form.name.trim()) return;
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])) as unknown as ChartInput;
    onSubmit(clean);
  };

  return (
    <Modal
      open
      title={editing ? `EDIT MIFC · ${chart!.code}` : "ADD MIFC"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="btn bg-accent min-w-[140px]" disabled={busy} onClick={submit}>
            {busy ? "…" : editing ? "SAVE CHANGES" : "＋ CREATE MIFC"}
          </button>
        </>
      }
    >
      <form
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="block sm:col-span-2">
          <span className={L}>MIFC NAME *</span>
          <input autoFocus className="field" maxLength={200} value={form.name} onChange={(e) => set("name", e.target.value)} />
          {nameError && <span className="mt-1 block text-xs font-bold text-danger">{nameError}</span>}
        </label>
        <label className="block">
          <span className={L}>MIFC CODE</span>
          <input className="field font-mono uppercase" maxLength={50} value={form.code} onChange={(e) => set("code", e.target.value)} title="เว้นว่าง = ระบบสร้างรหัสให้อัตโนมัติ" />
        </label>
        <div>
          <span className={L}>TYPE</span>
          <Select ariaLabel="TYPE" value={form.chartType ?? "Initial"} onChange={(v) => set("chartType", v as ChartType)} options={CHART_TYPES.map((t) => ({ value: t, label: t.toUpperCase() }))} />
        </div>
        <div>
          <span className={L}>CUSTOMER</span>
          <ComboBox ariaLabel="CUSTOMER" value={form.customer ?? ""} onChange={(v) => set("customer", v)} options={customerOpts} placeholder="" free={(t) => t.trim().toUpperCase().slice(0, 50)} mono />
        </div>
        <label className="block">
          <span className={L}>LINE</span>
          <input className="field" maxLength={200} value={form.lineName} onChange={(e) => set("lineName", e.target.value)} />
        </label>
        <div className="sm:col-span-2">
          <span className={L}>PART NO.</span>
          <ComboBox ariaLabel="PART NO." value={form.partNo ?? ""} onChange={pick("partNo")} options={noOpts} placeholder="" free={(t) => t.trim().slice(0, 200)} mono />
        </div>
        <div className="sm:col-span-2">
          <span className={L}>PRODUCT NAME</span>
          <ComboBox ariaLabel="PRODUCT NAME" value={form.partName ?? ""} onChange={pick("partName")} options={nameOpts} placeholder="" free={(t) => t.trim().slice(0, 200)} />
        </div>
        <label className="block sm:col-span-2">
          <span className={L}>DESCRIPTION</span>
          <textarea className="field min-h-20" maxLength={1000} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </label>
        {error && <p className="whitespace-pre-line rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-danger sm:col-span-2">{error}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
