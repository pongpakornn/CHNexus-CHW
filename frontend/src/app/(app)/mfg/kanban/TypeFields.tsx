"use client";

import { useEffect, useState } from "react";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";

// KANBAN MANAGEMENT: the type-specific parts of the form
//   WITHDRAWAL = WITHDRAW KIND -> (FG: CUSTOMER) -> ITEM (server search) · flow only: no QTY / PACKING / formula
//   SETUP = ZONE -> MACHINE NAME -> MACHINE -> STD SETUP TIME / CHANGE DIE / MACHINE SPEED (read-only)
export type KItem = { partId: number; code: string; name: string | null; packSize: number | null; unit: string | null; model?: string | null; partA?: string | null; partNo?: string | null };
export type KMachine = { code: string; name: string | null; type?: string | null; zone?: string | null; setupMin?: number | null; changeDieMin?: number | null; speedSph?: number | null };
export type KMachines = { machines: KMachine[]; machineTypes?: string[] };
export const WITHDRAW_KINDS = ["MAT", "COMPONENT", "WIP", "FG"] as const;

const L = ({ label, note, children, className = "" }: { label: string; note?: string; children: React.ReactNode; className?: string }) => (
  <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
    <span className="text-[11px] font-extrabold uppercase text-ink-soft">{label}</span>
    {children}
    {note && <span className="text-xs font-semibold text-ink-soft">{note}</span>}
  </div>
);

// same look as the Capacity dashboard department tabs (.md-seg + sliding glider) · column count set inline
export function Seg<T extends string>({ label, value, opts, ro, onPick }: { label: string; value: string; opts: readonly { v: T; l: string }[]; ro: boolean; onPick: (v: T) => void }) {
  const n = Math.max(1, opts.length);
  return (
    <div className="md-seg w-fit max-w-full" role="group" aria-label={label} style={{ "--n": Math.max(0, opts.findIndex((o) => o.v === value)), gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, minWidth: 0 } as React.CSSProperties}>
      <span className="md-seg-glider" aria-hidden style={{ width: `calc((100% - 8px) / ${n})` }} />
      {opts.map((o) => (
        <button key={o.v} type="button" disabled={ro} aria-pressed={value === o.v} className={`px-4 ${value === o.v ? "is-on" : ""}`} onClick={() => value !== o.v && onPick(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function ItemPicker({ kind, customer, aria, label, disabled, onPick }: { kind: string; customer: string; aria: string; label: string; disabled: boolean; onPick: (it: KItem) => void }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [list, setList] = useState<KItem[]>([]);
  const [loading, setLoading] = useState(false);
  const q = useDebounced(text.trim(), 250);
  useEffect(() => {
    if (!typing) return;
    let live = true;
    api<KItem[]>("/kanban/items", { query: { kind, q, customer } })
      .then((r) => live && setList(r))
      .catch(() => live && setList([]))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [kind, q, customer, typing]);
  return (
    <div className="relative">
      <input
        className="field"
        aria-label={aria}
        readOnly={disabled}
        value={typing ? text : label}
        onFocus={() => {
          setText("");
          setTyping(true);
          setLoading(true);
        }}
        onBlur={() => setTimeout(() => setTyping(false), 150)}
        onChange={(e) => {
          setText(e.target.value);
          setLoading(true);
        }}
      />
      {typing && !disabled && (
        <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-line bg-surface p-1 shadow-lg" role="listbox">
          {list.length === 0 && <li className="px-3 py-2 text-xs text-ink-soft">{loading ? "กำลังค้นหา..." : "ไม่พบรายการ"}</li>}
          {list.map((it) => (
            <li key={it.partId}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="flex w-full items-baseline gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-surface-2"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(it);
                  setTyping(false);
                }}
              >
                <span className="font-mono font-bold">{it.code}</span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{it.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ITEM_LABEL: Record<string, string> = { MAT: "PRODUCT - MATERIAL", COMPONENT: "PRODUCT - COMPONENT", WIP: "PART B", FG: "PART A" };
const ro1 = (v: string | number | null | undefined) => <input className="field font-mono" readOnly value={v || "-"} />;

// WITHDRAWAL: only says where to withdraw from (flow) · children = the CUSTOMER field (shown for FG only, rendered by the page)
export function WithdrawFields({ kind, customer, itemLabel, item, ro, onKind, onItem, children }: { kind: string; customer: string; itemLabel: string; item: KItem | null; ro: boolean; onKind: (k: string) => void; onItem: (it: KItem) => void; children?: React.ReactNode }) {
  const fg = kind === "FG" || kind === "WIP"; // WIP works like FG: CUSTOMER first, items filtered by it
  const aria = ITEM_LABEL[kind] ?? "ITEM";
  return (
    <>
      <L label="WITHDRAW *" className="sm:col-span-2">
        <Seg label="WITHDRAW" value={kind} ro={ro} opts={WITHDRAW_KINDS.map((k) => ({ v: k, l: k }))} onPick={onKind} />
      </L>
      {fg && children}
      <L label={`${aria} *`}>
        {kind ? <ItemPicker key={`${kind}|${customer}`} kind={kind} customer={fg ? customer : ""} aria={aria} label={itemLabel} disabled={ro || (fg && !customer)} onPick={onItem} /> : <input className="field" readOnly aria-label="ITEM" />}
        {fg && !customer && <span className="text-xs font-semibold text-warning">เลือก CUSTOMER ก่อน</span>}
      </L>
      {fg && (
        <>
          <L label="MODEL">{ro1(item?.model)}</L>
          <L label="PRODUCT CODE">{ro1(item?.partNo)}</L>
          <L label="PRODUCT NAME">{ro1(item?.name)}</L>
          <L label="PACKING">{ro1(item?.packSize)}</L>
        </>
      )}
    </>
  );
}

// SETUP: machines follow the picked ZONE and MACHINE NAME · times / speed come from the machine master (read-only) · server fills MachineType
export function SetupFields({ m, zone, machineName, machine, ro, onName, onMachine }: { m: KMachines | null; zone: string; machineName: string; machine: string; ro: boolean; onName: (n: string) => void; onMachine: (code: string, name?: string | null) => void }) {
  const all = m?.machines ?? [];
  const inZone = all.filter((x) => !zone || (x.zone ?? "").toUpperCase() === zone.toUpperCase() || x.code === machine);
  const names = [...new Set(inZone.map((x) => x.name).filter((x): x is string => !!x))];
  const cur = all.find((x) => x.code === machine);
  return (
    <>
      <L label="MACHINE NAME">{ro ? <input className="field" readOnly value={machineName || "-"} /> : <Select ariaLabel="MACHINE NAME" value={machineName} onChange={onName} options={[{ value: "", label: "- ทั้งหมด -" }, ...names.map((t) => ({ value: t, label: t }))]} />}</L>
      <L label="MACHINE *" note={zone ? undefined : "เลือก ZONE ก่อนเพื่อกรองเครื่องจักร"}>
        <ComboBox ariaLabel="MACHINE" value={machine} onChange={(v) => onMachine(v, inZone.find((x) => x.code === v)?.name)} disabled={ro} placeholder="" mono options={inZone.filter((x) => !machineName || x.name === machineName).map((x) => ({ value: x.code, label: x.code, sub: x.name ?? undefined }))} />
      </L>
      <L label="STD SETUP TIME (MIN.)">{ro1(cur?.setupMin)}</L>
      <L label="CHANGE DIE (MIN.)">{ro1(cur?.changeDieMin)}</L>
      <L label="MACHINE SPEED">{ro1(cur?.speedSph)}</L>
    </>
  );
}
