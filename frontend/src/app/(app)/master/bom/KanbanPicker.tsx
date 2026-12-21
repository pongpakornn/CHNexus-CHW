"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { GlideSeg } from "./ui";
import { PartImg } from "../../mfg/kanban/shared";

// KANBAN PICKER (BOM step): KANBAN TYPE -> filters by type -> search -> pick. Pure client filter over options.kanbans.
export type PickKanban = {
  id: number;
  code: string;
  name: string | null;
  type: string;
  customer?: string | null;
  partA?: string | null;
  partNo?: string | null;
  withdrawKind?: string | null;
  zone?: string | null;
  machineCode?: string | null;
  machineName?: string | null;
  partKind?: string | null; // "A" = FG, "B" = WIP
  imageUrl?: string | null;
  partId?: number | null;
};

const TYPES = [{ v: "WITHDRAWAL", l: "สั่งเบิก" }, { v: "SETUP", l: "สั่ง Setup" }, { v: "PRODUCTION", l: "สั่งผลิต" }] as const;
const KINDS = ["MAT", "COMPONENT", "WIP", "FG"];

const Chips = ({ label, value, items, onPick }: { label: string; value: string; items: string[]; onPick: (v: string) => void }) => (
  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
    <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">{label}</span>
    {[["", "ทั้งหมด"], ...items.map((x) => [x, x])].map(([v, l]) => (
      <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors duration-200 ${value === v ? "border-accent bg-accent text-white" : "border-line bg-surface hover:border-accent"}`}>
        {l}
      </button>
    ))}
  </div>
);

const uniq = (a: (string | null | undefined)[]) => [...new Set(a.filter((x): x is string => !!x))].sort();

export function KanbanPicker({ open, kanbans, initialType, onPick, onClose }: { open: boolean; kanbans: PickKanban[]; initialType: string; onPick: (k: PickKanban) => void; onClose: () => void }) {
  const [type, setType] = useState(initialType || "WITHDRAWAL");
  const [kind, setKind] = useState(""); // withdraw kind
  const [cust, setCust] = useState("");
  const [pk, setPk] = useState(""); // PRODUCTION: "B" WIP / "A" FG
  const [zone, setZone] = useState("");
  const [mach, setMach] = useState("");
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);

  const ofType = useMemo(() => kanbans.filter((k) => k.type === type), [kanbans, type]);
  const wf = type === "WITHDRAWAL" && (kind === "WIP" || kind === "FG");
  const rows = useMemo(() => {
    const words = dq.toLowerCase().split(/\s+/).filter(Boolean);
    return ofType
      .filter((k) => {
        if (type === "WITHDRAWAL" && kind && k.withdrawKind !== kind) return false;
        if ((wf || type === "PRODUCTION") && cust && k.customer !== cust) return false;
        if (type === "PRODUCTION" && pk && k.partKind !== pk) return false;
        if (type === "SETUP" && ((zone && k.zone !== zone) || (mach && k.machineCode !== mach))) return false;
        const hay = [k.code, k.partA, k.partNo, k.name, k.customer, k.machineCode, k.machineName].join(" ").toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .slice(0, 200);
  }, [ofType, type, kind, wf, cust, pk, zone, mach, dq]);

  const reset = (t: string) => {
    setType(t);
    setKind("");
    setCust("");
    setPk("");
    setZone("");
    setMach("");
  };
  const kinds = KINDS.filter((x) => ofType.some((k) => k.withdrawKind === x));
  const custs = uniq(ofType.filter((k) => type !== "WITHDRAWAL" || k.withdrawKind === kind).map((k) => k.customer));
  const zones = uniq(ofType.map((k) => k.zone));
  const machs = uniq(ofType.filter((k) => !zone || k.zone === zone).map((k) => k.machineCode));

  return (
    <Modal open={open} title="ค้นหา KANBAN" onClose={onClose} wide>
      <div className="flex flex-col gap-3">
        <GlideSeg label="KANBAN TYPE" value={type} ro={false} opts={TYPES} onPick={reset} />
        {type === "WITHDRAWAL" && <Chips label="WITHDRAW" value={kind} items={kinds} onPick={(v) => { setKind(v); setCust(""); }} />}
        {(wf || type === "PRODUCTION") && <Chips label="CUSTOMER" value={cust} items={custs} onPick={setCust} />}
        {type === "PRODUCTION" && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="WIP / FG">
            <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">WIP / FG</span>
            {[["", "ทั้งหมด"], ["B", "WIP"], ["A", "FG"]].map(([v, l]) => (
              <button key={v} type="button" aria-pressed={pk === v} onClick={() => setPk(v)} className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors duration-200 ${pk === v ? "border-accent bg-accent text-white" : "border-line bg-surface hover:border-accent"}`}>
                {l}
              </button>
            ))}
          </div>
        )}
        {type === "SETUP" && (
          <>
            <Chips label="ZONE" value={zone} items={zones} onPick={(v) => { setZone(v); setMach(""); }} />
            <Chips label="MACHINE" value={mach} items={machs} onPick={setMach} />
          </>
        )}
        <input className="field" autoFocus placeholder="ค้นหา CODE / PART / ชื่อ" aria-label="ค้นหา KANBAN" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="kp-list grid max-h-[50vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2" aria-label="KANBAN">
          {rows.length === 0 && <li className="col-span-full py-6 text-center text-sm text-ink-soft">ไม่พบ KANBAN</li>}
          {rows.map((k) => (
            <li key={k.id}>
              <button type="button" onClick={() => onPick(k)} className="kp-item flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-2 text-left hover:border-accent">
                <span className="size-12 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-white p-0.5"><PartImg partId={k.partId ?? null} className="size-full !text-lg" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-sm font-extrabold">{k.code}</span>
                  <span className="block truncate text-xs text-ink-soft">{[k.partA, k.name].filter(Boolean).join(" · ") || "-"}</span>
                  <span className="block truncate text-[11px] text-ink-soft">{[k.customer, k.machineCode, k.withdrawKind].filter(Boolean).join(" · ")}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
