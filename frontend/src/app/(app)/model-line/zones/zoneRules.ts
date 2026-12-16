// 🏭 ZONE VIEW + MODEL LINE / OEE pages: pure helpers over the MODEL LINE master (tested in zoneRules.test.ts)
import { BAYS } from "../catalog";
import { ZONES, type Zone } from "../zones";
import { PLACES, POINT_TYPES, inBox, zoneColor, zoneKey, type EngineZone, type FlowPoint, type ModelZone, type PointType, type UsePoint, type ZoneMachine } from "../zoneModel";

export const machineName = (id: string) => PLACES.get(id)?.m.name ?? id;
/** machines of the zone that are really in the plant model */
export const activeMachines = (z: ModelZone): ZoneMachine[] => z.machines.filter((m) => m.source !== "REMOVE" && PLACES.has(m.modelId));
/** something drawn: an area or a machine (the engine shows only these) */
export const isPlaced = (z: ModelZone) => z.areas.length + activeMachines(z).length > 0;

/** zones.ts areas hidden because a zone of the master has an area over their centre (same rule as the engine) */
export function coveredIds(zones: ModelZone[]): Set<string> {
  const out = new Set<string>();
  for (const q of ZONES) {
    const c = { x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2 };
    if (zones.some((z) => z.active && z.areas.some((a) => inBox(c, a)))) out.add(q.id);
  }
  return out;
}
const bayAt = (x: number, z: number) => BAYS.filter((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1).sort((p, q) => (p.x1 - p.x0) * (p.z1 - p.z0) - (q.x1 - q.x0) * (q.z1 - q.z0))[0];

/** what the page needs to name a zone of the engine: db:<zoneId> = master zone, else zones.ts */
export type ZoneRef = Pick<Zone, "id" | "name" | "factory">;
export function zoneRefById(zones: ModelZone[], id: string): ZoneRef | undefined {
  const z = id.startsWith("db:") ? zones.find((x) => zoneKey(x) === id) : undefined;
  if (!z) return ZONES.find((q) => q.id === id);
  const a = z.areas[0];
  const p = a ? { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 } : PLACES.get(activeMachines(z)[0]?.modelId ?? "");
  return { id, name: z.code, factory: (p && bayAt(p.x, p.z)?.id) || "" };
}
/** zones the search can find: master zones + the zones.ts ones that are not replaced */
export function searchableZones(zones: ModelZone[]): ZoneRef[] {
  const hidden = coveredIds(zones);
  const own = zones.filter((z) => z.active && isPlaced(z)).map((z) => zoneRefById(zones, zoneKey(z))!);
  return [...own, ...ZONES.filter((q) => !hidden.has(q.id))];
}
/** zone shown for a machine on the panel: its master zone, else the zones.ts one over it */
export function zoneNameOf(zones: ModelZone[], machineId: string, x: number, z: number, fallback: (x: number, z: number) => string | undefined): string | undefined {
  const own = zones.find((q) => q.active && q.machines.some((m) => m.modelId === machineId && m.source !== "REMOVE"));
  if (own) return own.code;
  const f = fallback(x, z);
  const hidden = coveredIds(zones);
  return f && ZONES.some((q) => q.name === f && hidden.has(q.id)) ? undefined : f;
}

/** group (workstation) of the zone as the view lists it · stationId null = machines / points without a group */
export type GroupRows = { station: ModelZone["stations"][number] | null; machines: ZoneMachine[]; points: UsePoint[] };
export function groupsOf(z: ModelZone): GroupRows[] {
  const ms = activeMachines(z);
  const rows: GroupRows[] = z.stations.filter((s) => s.active).map((s) => ({ station: s, machines: ms.filter((m) => m.stationId === s.stationId), points: z.points.filter((p) => p.stationId === s.stationId) }));
  const known = new Set(rows.map((r) => r.station!.stationId));
  const rest = { station: null, machines: ms.filter((m) => m.stationId === null || !known.has(m.stationId)), points: z.points.filter((p) => p.stationId === null || !known.has(p.stationId)) };
  return rest.machines.length + rest.points.length ? [...rows, rest] : rows;
}
/** the zone as the engine takes it when one group is picked: only that group's areas + machines (same id, so the isolation just changes) */
export function groupEngineZone(z: ModelZone, stationId: number): EngineZone {
  return { id: zoneKey(z), name: z.code, color: zoneColor(z), boxes: z.areas.filter((a) => a.stationId === stationId).map(({ x0, x1, z0, z1 }) => ({ x0, x1, z0, z1 })), machineIds: activeMachines(z).filter((m) => m.stationId === stationId).map((m) => m.modelId) };
}
export const pointsByType = (points: UsePoint[]): [PointType, UsePoint[]][] => POINT_TYPES.map((t) => [t, points.filter((p) => p.type === t)] as [PointType, UsePoint[]]).filter(([, l]) => l.length > 0);
/** ordered stops of a flow: machine or point of use by name · corners (no name) are left out */
export const stopsOf = (points: FlowPoint[]): string[] => points.flatMap((p) => (p.modelId && PLACES.has(p.modelId) ? [machineName(p.modelId)] : p.label ? [p.label] : []));
