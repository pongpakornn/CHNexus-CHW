"use client";

import { useMemo } from "react";
import { Modal } from "@/components/modals/Modal";
import RouteView from "../../model-line/RouteView";
import { layoutMachines } from "../../model-line/plantLayout";
import { routeFrame, routeStops, type RouteStep } from "../../model-line/routeStops";
import type { ModelZone } from "../../model-line/zoneModel";

// 🏭 PRODUCT STRUCTURE (BOM): machine by dropdown (ZONE first, then type + pick) and the routing drawn on MODEL LINE


/** PREVIEW MODEL LINE: the steps with a machine, in order, as numbered stops on the plant (only the zones they stand in) */
export default function BomModelLine({ steps, zones, layoutItems, onClose }: { steps: { machine: string; zone: string }[]; zones: ModelZone[]; layoutItems: Parameters<typeof layoutMachines>[0] | null; onClose: () => void }) {
  const machines = useMemo(() => layoutItems && layoutMachines(layoutItems), [layoutItems]);
  const { stops, frame, missing } = useMemo(() => {
    const on = new Set((machines ?? []).map((m) => m.id));
    const ok = steps.map((s) => on.has(s.machine.trim()) || !!s.zone.trim()); // a step with only a ZONE stands in that zone
    const first = ok.indexOf(true);
    const last = ok.lastIndexOf(true);
    // every step goes in (numbers = step order); a step off the layout resolves nowhere -> missing keeps its number
    const rs: RouteStep[] = steps.map((s, i) => ({ machine: s.machine.trim() || null, zone: s.zone.trim() || null, label: s.machine.trim() || s.zone.trim() || `STEP ${i + 1}`, tag: !ok[i] ? null : i === first ? "START" : i === last ? "END" : null }));
    const r = routeStops(rs, zones);
    return { stops: r.stops, frame: routeFrame(r.stops, zones), missing: r.missing };
  }, [steps, zones, machines]);
  const empty = !steps.length ? "ยังไม่มีขั้นตอนใน PROCESS ROUTING · กด ADD STEP แล้วเลือก MACHINE ก่อน" : !steps.some((s) => s.machine.trim() || s.zone.trim()) ? "ยังไม่ได้เลือก ZONE / MACHINE ในขั้นตอนใดเลย" : undefined;
  return (
    <Modal open title="PREVIEW • MODEL LINE" onClose={onClose} size="xl" flush>
      <div className="relative h-[min(78dvh,900px)] min-h-[360px] w-full overflow-hidden bg-[#e9ecf1]">
        <RouteView stops={stops} frame={frame} machines={machines} missing={missing} title="PROCESS ROUTING" empty={empty} />
      </div>
    </Modal>
  );
}
