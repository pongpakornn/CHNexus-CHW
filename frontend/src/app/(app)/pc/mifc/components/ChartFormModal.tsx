"use client";
import { useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { Select } from "@/components/dropdowns/Select";
import { CHART_TYPES, type ChartInput, type ChartSummary, type ChartType } from "../lib/types";

const L = "mb-1 block text-[11px] font-extrabold uppercase text-ink-soft";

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
    chartType: chart?.chartType ?? "Initial",
    description: chart?.description ?? "",
  });
  const [touched, setTouched] = useState(false);
  const set = (k: keyof ChartInput, v: string) => setForm((f) => ({ ...f, [k]: v }));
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
          <input autoFocus className="field" maxLength={200} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="เช่น MIFC Back Plate IMV 640" />
          {nameError && <span className="mt-1 block text-xs font-bold text-danger">{nameError}</span>}
        </label>
        <label className="block">
          <span className={L}>MIFC CODE</span>
          <input className="field font-mono uppercase" maxLength={50} value={form.code} onChange={(e) => set("code", e.target.value)} placeholder="เว้นว่าง = สร้างอัตโนมัติ" />
        </label>
        <div>
          <span className={L}>TYPE</span>
          <Select ariaLabel="TYPE" value={form.chartType ?? "Initial"} onChange={(v) => set("chartType", v as ChartType)} options={CHART_TYPES.map((t) => ({ value: t, label: t.toUpperCase() }))} />
        </div>
        <label className="block">
          <span className={L}>LINE</span>
          <input className="field" maxLength={200} value={form.lineName} onChange={(e) => set("lineName", e.target.value)} placeholder="เช่น Back Plate 640 A" />
        </label>
        <label className="block">
          <span className={L}>PART NO.</span>
          <input className="field" maxLength={200} value={form.partNo} onChange={(e) => set("partNo", e.target.value)} placeholder="เช่น 32192286/32192285" />
        </label>
        <label className="block sm:col-span-2">
          <span className={L}>PART NAME</span>
          <input className="field" maxLength={200} value={form.partName} onChange={(e) => set("partName", e.target.value)} placeholder="เช่น Back Plate RH/LH" />
        </label>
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
