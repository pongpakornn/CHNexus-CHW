"use client";

import { useEffect, useState } from "react";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";

// KANBAN MANAGEMENT: the type-specific parts of the form (same look and logic as the BOM ROUTING steps)
//   WITHDRAWAL = WITHDRAW KIND -> ITEM (server search) -> QTY STD (item packing) / CUSTOM · SETUP = MACHINE TYPE -> MACHINE -> STD SETUP TIME
export type KItem = { partId: number; code: string; name: string | null; packSize: number | null; unit: string | null };
export type KMachine = { code: string; name: string | null; type?: string | null; setupMin?: number | null };
export type KMachines = { machines: KMachine[]; machineTypes?: string[] };
export const WITHDRAW_KINDS = ["MAT", "COMPONENT", "WIP", "FG"] as const;

const L = ({ label, note, children, className = "" }: { label: string; note?: string; children: React.ReactNode; className?: string }) => (
  <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
    <span className="text-[11px] font-extrabold uppercase text-ink-soft">{label}</span>
    {children}
    {note && <span className="text-xs font-semibold text-ink-soft">{note}</span>}
  </div>
);

export function Seg<T extends string>({ label, value, opts, ro, onPick }: { label: string; value: string; opts: readonly { v: T; l: string }[]; ro: boolean; onPick: (v: T) => void }) {
  return (
    <div className="inline-flex w-fit max-w-full flex-wrap overflow-hidden rounded-lg border border-line" role="group" aria-label={label}>
      {opts.map((o) => (
        <button key={o.v} type="button" disabled={ro} aria-pressed={value === o.v} onClick={() => value !== o.v && onPick(o.v)} className={`px-3.5 py-1.5 text-xs font-extrabold transition-colors duration-200 ${value === o.v ? "bg-accent text-white" : "bg-surface text-ink-soft hover:bg-surface-2"}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function ItemPicker({ kind, label, disabled, onPick }: { kind: string; label: string; disabled: boolean; onPick: (it: KItem) => void }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [list, setList] = useState<KItem[]>([]);
  const [loading, setLoading] = useState(false);
  const q = useDebounced(text.trim(), 250);
  useEffect(() => {
    if (!typing) return;
    let live = true;
    api<KItem[]>("/kanban/items", { query: { kind, q } })
      .then((r) => live && setList(r))
      .catch(() => live && setList([]))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [kind, q, typing]);
  return (
    <div className="relative">
      <input
        className="field"
        aria-label="ITEM"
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
                {it.packSize ? <span className="text-[11px] font-bold text-ink-soft">x{it.packSize}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WithdrawFields({ kind, itemLabel, packSize, qtyMode, stdQty, ro, onKind, onItem, onMode, onQty }: { kind: string; itemLabel: string; packSize: number; qtyMode: "STD" | "CUSTOM"; stdQty: string; ro: boolean; onKind: (k: string) => void; onItem: (it: KItem) => void; onMode: (m: "STD" | "CUSTOM") => void; onQty: (v: string) => void }) {
  return (
    <>
      <L label="WITHDRAW *">
        <Seg label="WITHDRAW" value={kind} ro={ro} opts={WITHDRAW_KINDS.map((k) => ({ v: k, l: k }))} onPick={onKind} />
      </L>
      <L label="ITEM *">{kind ? <ItemPicker key={kind} kind={kind} label={itemLabel} disabled={ro} onPick={onItem} /> : <input className="field" readOnly aria-label="ITEM" />}</L>
      {kind && (
        <>
          <L label="QTY MODE">
            <Seg label="QTY MODE" value={qtyMode} ro={ro} opts={[{ v: "STD", l: "STD" }, { v: "CUSTOM", l: "CUSTOM" }] as const} onPick={onMode} />
          </L>
          <L label="QTY">
            {qtyMode === "STD" ? <input className="field font-mono" readOnly value={packSize ? String(packSize) : "-"} /> : <input className="field font-mono" inputMode="decimal" readOnly={ro} value={stdQty} onChange={(e) => onQty(e.target.value.replace(/[^\d.]/g, "").slice(0, 10))} />}
          </L>
        </>
      )}
    </>
  );
}

export function SetupFields({ m, machineType, machine, ro, onType, onMachine }: { m: KMachines | null; machineType: string; machine: string; ro: boolean; onType: (t: string) => void; onMachine: (code: string, type?: string | null) => void }) {
  const list = m?.machines ?? [];
  const types = m?.machineTypes ?? [...new Set(list.map((x) => x.type).filter((x): x is string => !!x))];
  const cur = list.find((x) => x.code === machine);
  return (
    <>
      <L label="MACHINE TYPE">{ro ? <input className="field" readOnly value={machineType || "-"} /> : <Select ariaLabel="MACHINE TYPE" value={machineType} onChange={onType} options={[{ value: "", label: "- ทั้งหมด -" }, ...types.map((t) => ({ value: t, label: t }))]} />}</L>
      <L label="MACHINE *">
        <ComboBox ariaLabel="MACHINE" value={machine} onChange={(v) => onMachine(v, list.find((x) => x.code === v)?.type)} disabled={ro} placeholder="" mono options={list.filter((x) => !machineType || x.type === machineType).map((x) => ({ value: x.code, label: x.code, sub: x.name ?? undefined }))} />
      </L>
      <L label="STD SETUP TIME (MIN.)">
        <input className="field w-40 font-mono" readOnly value={cur?.setupMin ?? "-"} />
      </L>
    </>
  );
}
