"use client";

import { useMemo } from "react";
import { Modal } from "@/components/modals/Modal";
import { layoutMachines } from "../../model-line/plantLayout";
import RouteView from "../../model-line/RouteView";
import { routeFrame, routeStops, type RouteStep } from "../../model-line/routeStops";
import { useZoneModel } from "../../model-line/useZoneModel";
import { storeStepType, type Step } from "./shared";

// 🧭 KANBAN › PREVIEW MODEL LINE: the flow's steps as numbered stops on the master Model Line (only the flow's zones are framed)
export function ModelPreview({ steps, title, onClose }: { steps: Step[]; title: string; onClose: () => void }) {
  const { data, layout, error } = useZoneModel();
  const zones = data?.zones;
  const machines = useMemo(() => layout && layoutMachines(layout.items), [layout]);
  const res = useMemo(() => {
    if (!zones) return null;
    const rs: RouteStep[] = steps.map((s) => ({ zone: s.zone, sub: s.subZone, point: s.point, machine: s.point, mapPoint: s.mapPoint, label: storeStepType(s.zone) ? s.point : s.zone, tag: s.subZone }));
    const r = routeStops(rs, zones);
    return { ...r, frame: routeFrame(r.stops, zones) };
  }, [zones, steps]);
  return (
    <Modal open title={`PREVIEW MODEL LINE • ${title}`} onClose={onClose} size="xl" flush>
      <div className="relative h-[min(78dvh,900px)] min-h-[360px] w-full overflow-hidden bg-[#e9ecf1]">
        {res ? (
          <RouteView stops={res.stops} frame={res.frame} machines={machines} missing={res.missing} title={`KANBAN ${title}`} />
        ) : (
          <p className="grid h-full place-items-center text-sm font-bold text-ink-soft">{error ? "โหลด MODEL LINE ไม่สำเร็จ · " + error : "กำลังโหลด MODEL LINE…"}</p>
        )}
      </div>
    </Modal>
  );
}
