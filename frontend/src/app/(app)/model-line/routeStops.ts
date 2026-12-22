// 🧭 ROUTE over the MODEL LINE master: ordered steps (Kanban flow, BOM routing) -> numbered stops on the plant
//   pure helpers only (tested in routeStops.test.ts) · names are matched case-insensitive, trimmed · AreaIDs are not stable, so sub zones go by NAME
import { engineBoxes, isSub, PLACES, zoneColor, zoneKey, type Area, type EngineZone, type ModelZone, type XZ } from "./zoneModel";

/** one step of a flow · mapPoint = the ZonePoint chosen by hand, "ZONE/POINT NAME" (wins over everything) */
export type RouteStep = { zone?: string | null; sub?: string | null; point?: string | null; machine?: string | null; mapPoint?: string | null; label?: string | null; tag?: string | null };
/** a ZonePoint a step could stand on · key = "ZONE/POINT NAME" (what mapPoint saves) */
export type RouteCandidate = XZ & { key: string; zone: string; name: string };
export type RouteVia = "MAP" | "SUB" | "POINT" | "MACHINE" | "ZONE";
/** n = number of the step in the flow (1-based, gaps where a step had no place) · zoneId / sub = what is framed for it · candidates = every ZonePoint with its name (> 1: offer a picker) */
export type RouteStop = XZ & { n: number; label: string; sub?: string; via: RouteVia; zoneId?: number; subName?: string; candidates: RouteCandidate[] };
export type RouteMiss = { n: number; label: string; sub?: string };
export type RouteResult = { stops: RouteStop[]; missing: RouteMiss[] };
type At = { x: number; z: number };

const norm = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();
const mid = (a: Pick<Area, "x0" | "x1" | "z0" | "z1">) => ({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 });
export const pointKey = (zone: string, name: string) => `${zone}/${name}`;

/** every ZonePoint of the master, keyed "ZONE/POINT NAME" */
export function routeCandidates(zones: ModelZone[]): RouteCandidate[] {
  return zones.filter((z) => z.active).flatMap((z) => z.points.map((p) => ({ key: pointKey(z.code, p.name), zone: z.code, name: p.name, x: p.x, z: p.z })));
}

/** steps -> stops, in step order · order: mapPoint > sub zone centre > ZonePoint named like the point / zone > machine code > first area of the zone */
export function routeStops(steps: RouteStep[], zones: ModelZone[], places: ReadonlyMap<string, At> = PLACES): RouteResult {
  const live = zones.filter((z) => z.active);
  const byCode = new Map(live.map((z) => [norm(z.code), z]));
  const all = routeCandidates(live);
  const ownerOf = (code: string) => byCode.get(norm(code));
  const machineZone = (id: string) => live.find((z) => z.machines.some((m) => m.modelId === id && m.source !== "REMOVE"));
  const stops: RouteStop[] = [];
  const missing: RouteMiss[] = [];
  steps.forEach((s, i) => {
    const n = i + 1;
    const zone = ownerOf(s.zone ?? "");
    const label = s.label?.trim() || s.sub?.trim() || s.zone?.trim() || s.machine?.trim() || `STEP ${n}`;
    const sub = s.tag?.trim() || undefined;
    const names = [norm(s.point), norm(s.zone)].filter(Boolean);
    const candidates = names.length ? all.filter((c) => names.includes(norm(c.name))) : [];
    const put = (at: At, via: RouteVia, z?: ModelZone, subName?: string) => stops.push({ n, label, sub, x: at.x, z: at.z, via, zoneId: z?.zoneId, subName, candidates });
    const map = norm(s.mapPoint) && all.find((c) => norm(c.key) === norm(s.mapPoint));
    if (map) return put(map, "MAP", ownerOf(map.zone));
    const area = zone && norm(s.sub) ? zone.areas.find((a) => isSub(a) && norm(a.name) === norm(s.sub)) : undefined;
    if (zone && area) return put(mid(area), "SUB", zone, area.name!);
    // a point name beats the zone name: the zone's own first point is picked when both match
    const named = candidates.find((c) => norm(c.name) === names[0]) ?? candidates[0];
    if (named) return put(named, "POINT", ownerOf(named.zone));
    const at = s.machine?.trim() ? places.get(s.machine.trim()) : undefined;
    if (at) return put(at, "MACHINE", zone ?? machineZone(s.machine!.trim()));
    const first = zone && (zone.areas.find((a) => !isSub(a)) ?? zone.areas[0]);
    if (first) return put(mid(first), "ZONE", zone, isSub(first) ? first.name! : undefined);
    missing.push({ n, label, sub });
  });
  return { stops, missing };
}

/** the zones the stops stand in, as setZones takes them: frame + name always on, only the sub zones the flow uses (D1: no other zone gets a frame or label) */
export function routeFrame(stops: RouteStop[], zones: ModelZone[]): EngineZone[] {
  const used = new Map<number, Set<string>>();
  for (const s of stops) if (s.zoneId != null) (used.get(s.zoneId) ?? used.set(s.zoneId, new Set()).get(s.zoneId)!).add(norm(s.subName));
  return zones
    .filter((z) => used.has(z.zoneId))
    .map((z) => {
      const subs = used.get(z.zoneId)!;
      const e = engineBoxes(z.areas);
      return { id: zoneKey(z), name: z.code, color: zoneColor(z), ...e, subs: e.subs.filter((s) => subs.has(norm(s.name))), machineIds: [], always: true };
    });
}
