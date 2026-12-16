// 🏭 MODEL LINE master: zones, machines, points of use and flows on the 3D plant (API /master/zones/model, script 171)
//   pure helpers only (tested in zoneModel.test.ts) · coordinates = plant metres, same axes as catalog.ts
import { MACHINES, type Machine } from "./catalog";
import { areaShape, inShape, type Shape, shapeSize } from "./shape";

export type XZ = { x: number; z: number };
export type Box = { x0: number; x1: number; z0: number; z1: number };
export type Area = Box & { stationId: number | null; name?: string | null; shape?: Shape | null }; // name = SUB ZONE: a named part of the zone, never owns machines · shape = slanted / curved / turned area (x0..z1 = the rectangle around it)
export type Source = "AREA" | "ADD" | "REMOVE";
export type ZoneMachine = { modelId: string; machineCode: string | null; stationId: number | null; source: Source };
export const POINT_TYPES = ["WORK", "IN", "OUT", "STORE", "QC", "FINAL", "OTHER"] as const;
export type PointType = (typeof POINT_TYPES)[number];
export type UsePoint = XZ & { stationId: number | null; name: string; type: PointType };
export type FlowPoint = XZ & { modelId: string | null; label: string | null };
export type LineStyle = "SOLID" | "DASH";
export type Flow = { name: string; style: LineStyle; color: string; points: FlowPoint[] };
export type Station = { stationId: number; code: string; name: string | null; active: boolean };
export type ModelZone = {
  zoneId: number; code: string; name: string | null; color: string | null; department: string | null; active: boolean;
  revision: number; updatedBy: string | null; updatedDate: string | null;
  stations: Station[]; areas: Area[]; machines: ZoneMachine[]; points: UsePoint[]; flows: Flow[];
};
export type ZoneModelRes = { ready: boolean; canEdit: boolean; canAdd?: boolean; canDelete?: boolean; zones: ModelZone[] };
/** what setZones / setFlows / setMarks of the engine take */
export type EngineZone = { id: string; name: string; color: string; boxes: Box[]; shapes?: Shape[]; keys?: string[]; subs?: { name: string; box: Box; shape?: Shape; key?: string }[]; machineIds: string[]; always?: boolean }; // always = frame and sub zones stay (zone being edited), else only under the pointer · shapes / keys go with boxes, key = `a${index in zone.areas}`
export type EngineFlow = { points: XZ[]; style: LineStyle; color: string };
export type EnginePoint = XZ & { name: string; type: PointType; color: string };

export const LIMIT = { areas: 20, machines: 400, points: 100, flows: 20, flowPoints: 200 };
export const POINT_COLOR: Record<PointType, string> = { WORK: "#2563eb", IN: "#16a34a", OUT: "#dc2626", STORE: "#7c3aed", QC: "#0891b2", FINAL: "#d97706", OTHER: "#64748b" };
export const FLOW_COLORS = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#334155"];

const r2 = (v: number) => Math.round(v * 100) / 100;

/** floor centre + footprint of every machine (the GLB origin is not its centre) */
export function placeOf(m: Machine) {
  const c = Math.cos(m.rotY);
  const s = Math.sin(m.rotY);
  const bx = ((m.b[0] + m.b[3]) / 2) * m.sx;
  const bz = ((m.b[2] + m.b[5]) / 2) * m.sz;
  const hw = (Math.abs(c) * m.w + Math.abs(s) * m.d) / 2;
  const hd = (Math.abs(s) * m.w + Math.abs(c) * m.d) / 2;
  return { m, x: r2(m.x + bx * c + bz * s), z: r2(m.z - bx * s + bz * c), hw, hd };
}
export const PLACES = new Map(MACHINES.map((m) => [m.id, placeOf(m)]));
export const EQUIPMENT = "EQUIPMENT"; // racks, fences ... of the layout: stand in a zone but are not its machines

export const inBox = (p: XZ, b: Box) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
/** a sub zone also while its name is still empty (being typed): only null / undefined = an area of the zone */
export const isSub = (a: { name?: string | null }) => a.name != null;
type Spot = Box & { name?: string | null; shape?: Shape | null };
/** inside an area: the rectangle first (cheap, and the whole answer without a shape) */
export const inArea = (p: XZ, a: Box & { shape?: Shape | null }) => inBox(p, a) && (!a.shape || inShape(p, a.shape));
const inAreas = (p: XZ, areas: Spot[]) => areas.some((a) => !isSub(a) && inArea(p, a));
export const machinesIn = (areas: Spot[]) => [...PLACES].filter(([, p]) => p.m.cat !== EQUIPMENT && inAreas(p, areas)).map(([id]) => id);
/** group of a spot = the smallest area over it */
function stationAt(p: XZ, areas: Area[]): number | null {
  let best: Area | undefined;
  for (const a of areas) if (!isSub(a) && inArea(p, a) && (!best || shapeSize(areaShape(a)) < shapeSize(areaShape(best)))) best = a;
  return best?.stationId ?? null;
}

/** what is being edited · over = machines set by hand (ADD / REMOVE), everything else follows the areas */
export type Draft = { areas: Area[]; over: ZoneMachine[]; points: UsePoint[]; flows: Flow[]; moves: string[] };
export type Owners = Map<string, ModelZone>; // machine -> the OTHER zone that has it
export const draftOf = (z: ModelZone): Draft => ({ areas: z.areas, over: z.machines.filter((m) => m.source !== "AREA"), points: z.points, flows: z.flows, moves: [] });
export function ownersOf(zones: ModelZone[], zoneId: number): Owners {
  const o: Owners = new Map();
  for (const z of zones) if (z.zoneId !== zoneId) for (const m of z.machines) if (m.source !== "REMOVE") o.set(m.modelId, z);
  return o;
}
// "(ไม่มีรหัส)" = the model has no machine code · "#2" = second unit with the same code
const codeOf = (id: string) => {
  const n = PLACES.get(id)?.m.name ?? null;
  return n && !n.includes("(") ? n.slice(0, 50) : null;
};

/** final machine rows of the zone · other = inside the areas but owned by another zone (stay there until moved by hand) */
export function mergeMachines(d: Draft, owners: Owners): { rows: ZoneMachine[]; other: string[] } {
  const inside = machinesIn(d.areas);
  const over = new Map(d.over.map((m) => [m.modelId, m]));
  const free = (id: string) => !owners.has(id) || d.moves.includes(id);
  const rows: ZoneMachine[] = [];
  const other: string[] = [];
  for (const id of inside) {
    if (over.has(id)) continue;
    if (free(id)) rows.push({ modelId: id, machineCode: codeOf(id), stationId: stationAt(PLACES.get(id)!, d.areas), source: "AREA" });
    else other.push(id);
  }
  for (const m of d.over) {
    if (m.source === "REMOVE") {
      if (inside.includes(m.modelId)) rows.push({ ...m, stationId: null }); // outside every area: nothing left to remove
    } else if (free(m.modelId)) rows.push(m);
    else other.push(m.modelId);
  }
  return { rows, other };
}

/** tap on a machine: in -> out, out -> in · a machine of another zone comes in only through `move` */
export function toggleMachine(d: Draft, owners: Owners, id: string, stationId: number | null, move = false): Draft {
  const { rows } = mergeMachines(d, owners);
  const cur = rows.find((r) => r.modelId === id);
  const over = d.over.filter((m) => m.modelId !== id);
  const moves = d.moves.filter((m) => m !== id);
  const p = PLACES.get(id);
  const inside = !!p && inAreas(p, d.areas);
  if (cur && cur.source !== "REMOVE") return { ...d, moves, over: inside ? [...over, { modelId: id, machineCode: cur.machineCode, stationId: null, source: "REMOVE" }] : over };
  if (owners.has(id)) {
    if (!move) return d;
    moves.push(id);
  }
  const byArea = inside && (stationId === null || stationAt(p!, d.areas) === stationId);
  return { ...d, moves, over: byArea ? over : [...over, { modelId: id, machineCode: codeOf(id), stationId, source: "ADD" }] };
}
/** put a machine of the zone in a group (null = the group of its area, or none) */
export function setGroup(d: Draft, id: string, stationId: number | null): Draft {
  const p = PLACES.get(id);
  const over = d.over.filter((m) => m.modelId !== id);
  if (p && inAreas(p, d.areas) && stationAt(p, d.areas) === stationId) return { ...d, over };
  return { ...d, over: [...over, { modelId: id, machineCode: codeOf(id), stationId, source: "ADD" }] };
}

/** the model changed since SAVE: machines now inside the areas / not in the model (or the area) any more */
export function driftOf(z: ModelZone, owners: Owners): { added: string[]; missing: string[] } {
  const { rows } = mergeMachines(draftOf(z), owners);
  const saved = new Set(z.machines.map((m) => m.modelId));
  const now = new Set(rows.map((r) => r.modelId));
  return {
    added: rows.filter((r) => r.source === "AREA" && !saved.has(r.modelId)).map((r) => r.modelId),
    missing: z.machines.filter((m) => m.source !== "REMOVE" && (!PLACES.has(m.modelId) || !now.has(m.modelId))).map((m) => m.modelId),
  };
}

export const normBox = (a: XZ, b: XZ): Box => ({ x0: r2(Math.min(a.x, b.x)), x1: r2(Math.max(a.x, b.x)), z0: r2(Math.min(a.z, b.z)), z1: r2(Math.max(a.z, b.z)) });

/** next points of a flow after a tap · square = straight runs and right-angle turns
 *  floor tap: slides onto the line of the previous point · machine / point: stays where it is, one corner is added */
export function flowStep(points: FlowPoint[], next: FlowPoint, square: boolean): FlowPoint[] {
  const a = points.at(-1);
  const p = { ...next, x: r2(next.x), z: r2(next.z) };
  if (!a) return [p];
  if (a.modelId === p.modelId && a.x === p.x && a.z === p.z) return points;
  if (!square) return [...points, p];
  const dx = Math.abs(p.x - a.x);
  const dz = Math.abs(p.z - a.z);
  if (!p.modelId && !p.label) return [...points, dx >= dz ? { ...p, z: a.z } : { ...p, x: a.x }];
  if (dx < 0.3 || dz < 0.3) return [...points, p];
  const b = points.at(-2);
  const alongX = b ? Math.abs(a.x - b.x) >= Math.abs(a.z - b.z) : dx >= dz; // keep going straight, then turn
  return [...points, { modelId: null, label: null, x: alongX ? p.x : a.x, z: alongX ? a.z : p.z }, p];
}

/** change a point of use · the flow stops made on it follow its name and place */
export function editPoint(d: Draft, i: number, p: Partial<UsePoint>): Draft {
  const old = d.points[i];
  if (!old) return d;
  const now = { ...old, ...p };
  now.x = r2(now.x);
  now.z = r2(now.z);
  const on = (q: FlowPoint) => !q.modelId && q.label === old.name && q.x === old.x && q.z === old.z;
  return {
    ...d,
    points: d.points.map((q, k) => (k === i ? now : q)),
    flows: d.flows.map((f) => (f.points.some(on) ? { ...f, points: f.points.map((q) => (on(q) ? { ...q, x: now.x, z: now.z, label: now.name } : q)) } : f)),
  };
}

/** path on the floor: machines give their own position (the line follows a moved machine), the ends stop at the machine's edge */
export function flowPath(points: FlowPoint[]): XZ[] {
  const at = points.map((p) => (p.modelId && PLACES.get(p.modelId)) || p);
  const out: XZ[] = at.map((p) => ({ x: p.x, z: p.z }));
  const trim = (i: number, j: number) => {
    const m = points[i].modelId ? PLACES.get(points[i].modelId!) : undefined;
    if (!m || !out[j]) return;
    const dx = out[j].x - m.x;
    const dz = out[j].z - m.z;
    const t = Math.min(dx ? (m.hw + 0.4) / Math.abs(dx) : Infinity, dz ? (m.hd + 0.4) / Math.abs(dz) : Infinity);
    if (t < 0.9) out[i] = { x: m.x + dx * t, z: m.z + dz * t };
  };
  if (out.length > 1) {
    trim(0, 1);
    trim(out.length - 1, out.length - 2);
  }
  return out;
}

/** polyline -> ribbon pieces + arrow heads for instancing · w = line width (m) · a = angle about Y · f = 0..1 along the path (draw order) */
export type Piece = XZ & { a: number; len: number; f: number };
export function flowParts(path: XZ[], style: LineStyle, w: number): { bars: Piece[]; arrows: Piece[]; length: number } {
  const segs: { a: XZ; ux: number; uz: number; len: number; s: number }[] = [];
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const len = Math.hypot(path[i].x - a.x, path[i].z - a.z);
    if (len < 0.01) continue;
    segs.push({ a, ux: (path[i].x - a.x) / len, uz: (path[i].z - a.z) / len, len, s: length });
    length += len;
  }
  const bars: Piece[] = [];
  const arrows: Piece[] = [];
  const head = w * 3;
  const on = w * 3; // dash / solid chunk
  const gap = style === "DASH" ? w * 2 : 0;
  segs.forEach((g, i) => {
    const last = i === segs.length - 1;
    const put = (list: Piece[], from: number, to: number) => {
      const c = (from + to) / 2;
      list.push({ x: g.a.x + g.ux * c, z: g.a.z + g.uz * c, a: Math.atan2(-g.uz, g.ux), len: to - from, f: (g.s + Math.max(0, from)) / length });
    };
    // solid: half a width longer at a corner so it closes · the ribbon ends inside the last arrow head
    const lo = style === "SOLID" && i > 0 ? -w / 2 : 0;
    const hi = last ? Math.max(0, g.len - head * 0.6) : g.len + (style === "SOLID" ? w / 2 : 0);
    const n0 = Math.floor(g.s / (on + gap)); // dashes run on around the corner
    for (let k = style === "SOLID" ? 0 : n0; ; k++) {
      const s = style === "SOLID" ? lo + k * on : k * (on + gap) - g.s;
      if (s >= hi) break;
      const from = Math.max(lo, s);
      const to = Math.min(hi, s + on);
      if (to - from > 0.01) put(bars, from, to);
    }
    // arrows in the middle of the runs, never on a corner
    if (g.len > head * 2) {
      const n = Math.max(1, Math.round(g.len / (w * 22)));
      for (let k = 0; k < n; k++) {
        const c = ((k + 0.5) / n) * g.len;
        put(arrows, c - head / 2, c + head / 2);
      }
    }
    if (last) put(arrows, g.len - head, g.len);
  });
  return { bars, arrows, length };
}

/** engine id of a zone (never the id of a factory) */
export const zoneKey = (z: Pick<ModelZone, "zoneId">) => `db:${z.zoneId}`;
/** engine id of its sub zone k (index in EngineZone.subs) */
export const subKey = (zoneId: string, k: number) => `${zoneId}/sub/${k}`;
const boxOf = ({ x0, x1, z0, z1 }: Area): Box => ({ x0, x1, z0, z1 });
/** areas of a zone as the engine takes them */
export const engineBoxes = (areas: Area[]) => {
  const all = areas.map((a, i) => ({ name: a.name, box: boxOf(a), shape: areaShape(a), key: `a${i}` }));
  const own = all.filter((a) => !isSub(a));
  return { boxes: own.map((a) => a.box), shapes: own.map((a) => a.shape), keys: own.map((a) => a.key), subs: all.filter(isSub).map((a) => ({ ...a, name: a.name! })) };
};
export const zoneColor = (z: Pick<ModelZone, "color">) => z.color ?? "#2563eb"; // the API gives every zone its colour
/** zones that have something on the model */
export function toEngineZones(zones: ModelZone[]): EngineZone[] {
  return zones
    .filter((z) => z.active)
    .map((z) => ({ id: zoneKey(z), name: z.code, color: zoneColor(z), ...engineBoxes(z.areas), machineIds: z.machines.filter((m) => m.source !== "REMOVE" && PLACES.has(m.modelId)).map((m) => m.modelId) }))
    .filter((z) => z.boxes.length + z.subs.length + z.machineIds.length > 0);
}
/** every area of a zone, its own first and then the sub zones (k = same index as the hover slots and frames of the engine) */
export const zoneParts = (z: Pick<EngineZone, "boxes" | "shapes" | "keys" | "subs">): { box: Box; shape: Shape; key?: string }[] => [
  ...z.boxes.map((box, i) => ({ box, shape: z.shapes?.[i] ?? areaShape(box), key: z.keys?.[i] })),
  ...(z.subs ?? []).map((s) => ({ box: s.box, shape: s.shape ?? areaShape(s.box), key: s.key })),
];
/** zone under a floor spot = the smallest area over it · sub = index in subs, -1 = the zone itself · show = which kinds count */
export function zoneUnder(p: XZ, zones: EngineZone[], show = { zones: true, subs: true }): { id: string; sub: number; key?: string } | null {
  let best: { id: string; sub: number; key?: string } | null = null;
  let size = Infinity;
  for (const z of zones)
    zoneParts(z).forEach((a, k) => {
      const sub = Math.max(-1, k - z.boxes.length);
      if (!z.always && !(sub < 0 ? show.zones : show.subs)) return;
      if (!inArea(p, { ...a.box, shape: a.shape })) return;
      const n = shapeSize(a.shape);
      if (n > size) return;
      size = n;
      best = { id: z.id, sub, key: a.key };
    });
  return best;
}
export const toEngineFlows = (flows: Flow[]): EngineFlow[] => flows.filter((f) => f.points.length > 1).map((f) => ({ points: flowPath(f.points), style: f.style, color: f.color }));
export const toEnginePoints = (points: UsePoint[]): EnginePoint[] => points.map((p) => ({ x: p.x, z: p.z, name: p.name, type: p.type, color: POINT_COLOR[p.type] ?? POINT_COLOR.OTHER }));
