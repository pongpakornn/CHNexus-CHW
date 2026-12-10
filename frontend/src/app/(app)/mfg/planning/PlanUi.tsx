"use client";

import { DateField } from "@/components/forms/DateField";
import { TimeField } from "@/components/dropdowns/ComboBox";
import type { SelectOption } from "@/components/dropdowns/Select";
import { usePlanning } from "./store";

// shared bits of the PRODUCTION PLANNING screens (banner, field wrapper, date+time, empty-state options)
export const NO_MACHINE = "ยังไม่ได้เชื่อมข้อมูลเครื่องจักร";
export const NO_PART = "Part (รอเชื่อมฐานข้อมูล)";

export function InfoBanner() {
  return <div className="rounded-xl border border-info/30 bg-info/10 px-4 py-2.5 text-sm font-bold text-ink">ℹ️ หน้าจอเตรียมไว้ ยังไม่บันทึกลงฐานข้อมูล</div>;
}

export function Field({ label, error, note, className = "", children }: { label: string; error?: string | null; note?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">{label}</span>
      {children}
      {note && <span className="text-xs font-semibold text-ink-soft">{note}</span>}
      {error && <span className="text-xs font-bold text-danger">{error}</span>}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line/60 p-3 md:p-4">
      <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wide text-accent">{title}</h4>
      {children}
    </section>
  );
}

export const ReadOnly = ({ value }: { value: React.ReactNode }) => <div className="field flex min-h-9 items-center bg-accent-soft/40 text-ink-soft">{value === "" || value == null ? "-" : value}</div>;

/** ISO "YYYY-MM-DDTHH:mm" as one date picker + one time box; readOnly shows the text only */
export function DateTime({ label, value, onChange, readOnly, error }: { label: string; value: string; onChange?: (v: string) => void; readOnly?: boolean; error?: string | null }) {
  const [d, t] = value ? value.split("T") : ["", ""];
  const emit = (nd: string, nt: string) => onChange?.(nd ? `${nd}T${nt || "00:00"}` : "");
  return (
    <Field label={label} error={error}>
      {readOnly ? (
        <ReadOnly value={value ? value.replace("T", "  ") : ""} />
      ) : (
        <div className="grid grid-cols-[1fr_7rem] gap-2">
          <DateField label={label} value={d} onChange={(v) => emit(v, t)} />
          <TimeField value={t ?? ""} onChange={(v) => emit(d || (v ? new Date().toISOString().slice(0, 10) : ""), v)} ariaLabel={`${label} TIME`} />
        </div>
      )}
    </Field>
  );
}

export function useMachineOptions(): { options: SelectOption[]; empty: boolean } {
  const { machines } = usePlanning();
  const empty = machines.length === 0;
  return { empty, options: [{ value: "", label: empty ? NO_MACHINE : "— เลือกเครื่องจักร —" }, ...machines.map((m) => ({ value: m.code, label: `${m.code} - ${m.name}` }))] };
}

export const fmtDt = (s?: string) => (s ? s.replace("T", " ") : "-");

export function Dot({ color }: { color: string }) {
  return <i className="inline-block size-3 shrink-0 rounded-full border border-black/10" style={{ background: color }} />;
}
