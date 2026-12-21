"use client";

import { useMemo, useState } from "react";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Modal } from "@/components/modals/Modal";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import RouteView from "../../model-line/RouteView";
import { layoutMachines } from "../../model-line/plantLayout";
import { routeFrame, routeStops, type RouteStep } from "../../model-line/routeStops";
import type { ModelZone } from "../../model-line/zoneModel";

// 🏭 PRODUCT STRUCTURE (BOM): machine by dropdown (ZONE first, then type + pick) and the routing drawn on MODEL LINE

type Opt = { value: string; label: string; sub?: string };
const codesOf = (z: ModelZone) => z.machines.filter((m) => m.source !== "REMOVE").map((m) => m.machineCode || m.modelId);

/** ZONE (UI filter only, not saved) -> MACHINE: type + pick · a saved free-text machine stays as it is */
export function MachinePick({ value, zones, options, layoutIds, onChange, disabled, label = "MACHINE" }: { value: string; zones: ModelZone[]; options: Opt[]; layoutIds: ReadonlySet<string>; onChange: (v: string) => void; disabled: boolean; label?: string }) {
  const [pick, setPick] = useState<string | null>(null);
  const live = useMemo(() => zones.filter((z) => z.active), [zones]);
  const derived = live.find((z) => !!value && codesOf(z).includes(value))?.code ?? ""; // editing: the zone of the saved machine
  const zone = pick ?? derived;
  const opts = useMemo(() => {
    const z = live.find((x) => x.code === zone);
    const set = z && new Set(codesOf(z));
    return options.filter((o) => !set || set.has(o.value)).map((o) => ({ ...o, sub: [o.sub, layoutIds.has(o.value) ? "ON LAYOUT" : ""].filter(Boolean).join(" · ") || undefined }));
  }, [options, live, zone, layoutIds]);
  return (
    <>
      {live.length > 0 && (
        <Field label="ZONE">
          {disabled ? <input className="field" readOnly value={zone || "-"} /> : <Select ariaLabel="ZONE" value={zone} onChange={(v) => setPick(v)} options={[{ value: "", label: "- ทั้งหมด -" }, ...live.map((z) => ({ value: z.code, label: z.code }))]} />}
        </Field>
      )}
      <Field label={label}>
        <ComboBox ariaLabel={label} value={value} onChange={onChange} options={opts} disabled={disabled} free={(t) => t.trim() || null} placeholder="" mono />
      </Field>
    </>
  );
}

/** PREVIEW MODEL LINE: the steps with a machine, in order, as numbered stops on the plant (only the zones they stand in) */
export default function BomModelLine({ steps, zones, layoutItems, onClose }: { steps: { machine: string }[]; zones: ModelZone[]; layoutItems: Parameters<typeof layoutMachines>[0] | null; onClose: () => void }) {
  const machines = useMemo(() => layoutItems && layoutMachines(layoutItems), [layoutItems]);
  const { stops, frame, missing } = useMemo(() => {
    const on = new Set((machines ?? []).map((m) => m.id));
    const ok = steps.map((s) => on.has(s.machine.trim()));
    const first = ok.indexOf(true);
    const last = ok.lastIndexOf(true);
    // every step goes in (numbers = step order); a step off the layout resolves nowhere -> missing keeps its number
    const rs: RouteStep[] = steps.map((s, i) => ({ machine: ok[i] ? s.machine.trim() : null, label: s.machine.trim() || `STEP ${i + 1}`, tag: !ok[i] ? null : i === first ? "START" : i === last ? "END" : null }));
    const r = routeStops(rs, zones);
    return { stops: r.stops, frame: routeFrame(r.stops, zones), missing: r.missing };
  }, [steps, zones, machines]);
  const empty = !steps.length ? "ยังไม่มีขั้นตอนใน PROCESS ROUTING · กด ADD STEP แล้วเลือก MACHINE ก่อน" : !steps.some((s) => s.machine.trim()) ? "ยังไม่ได้เลือก MACHINE ในขั้นตอนใดเลย · เลือก ZONE แล้วเลือกเครื่องในแต่ละขั้น" : undefined;
  return (
    <Modal open title="PREVIEW • MODEL LINE" onClose={onClose} size="xl" flush>
      <div className="relative h-[min(78dvh,900px)] min-h-[360px] w-full overflow-hidden bg-[#e9ecf1]">
        <RouteView stops={stops} frame={frame} machines={machines} missing={missing} title="PROCESS ROUTING" empty={empty} />
      </div>
    </Modal>
  );
}
