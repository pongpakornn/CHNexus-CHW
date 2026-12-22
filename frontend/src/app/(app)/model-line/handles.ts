// Pure maths of the edit handles on the plant (tested in handles.test.ts): what a drag makes of an area, and the flat triangles of areas and handles
import { ShapeUtils, Vector2 } from "three";
import { bendEdge, cornerTo, edgeAt, inShape, moveShape, shapeAngle, shapeCentre, shapeCrosses, sizeShape, turnShape, type Shape } from "./shape";
import type { XZ } from "./zoneModel";

export type ShapeMode = "SIZE" | "SLANT" | "CURVE";
export type Handle = { k: "corner" | "edge" | "turn" | "move"; i: number };
const r05 = (v: number) => Math.round(v * 20) / 20;

/** a 15 degree step when the angle is within `near` of it · free = 0.1 degree */
export function snapDeg(deg: number, free: boolean, near = 7.5) {
  const s = Math.round(deg / 15) * 15;
  return !free && Math.abs(deg - s) <= near ? s : Math.round(deg * 10) / 10;
}
/** middle of the first edge and the way out of the area there: the turn knob stands on it */
export function topEdge(s: Shape): { m: XZ; n: XZ } {
  const m = edgeAt(s, 0, 0.5);
  const [dx, dz] = [s[1][0] - s[0][0], s[1][1] - s[0][1]];
  const l = Math.hypot(dx, dz) || 1;
  const n = { x: dz / l, z: -dx / l };
  return { m, n: inShape({ x: m.x + n.x * 0.05, z: m.z + n.z * 0.05 }, s) ? { x: -n.x, z: -n.z } : n };
}
/** the area after its handle h went from floor spot a to b, 0.05 m steps · null = its edges would cross */
export function dragShape(s: Shape, h: Handle, mode: ShapeMode, a: XZ, b: XZ, free: boolean): Shape | null {
  let n: Shape;
  if (h.k === "turn") {
    const c = shapeCentre(s);
    const by = ((Math.atan2(b.z - c.z, b.x - c.x) - Math.atan2(a.z - c.z, a.x - c.x)) * 180) / Math.PI;
    const was = shapeAngle(s);
    n = turnShape(s, snapDeg(was + by, free, 4) - was, c);
  } else {
    const p = h.k === "edge" ? edgeAt(s, h.i, 0.5) : { x: s[h.i][0], z: s[h.i][1] };
    const q = { x: r05(p.x + b.x - a.x), z: r05(p.z + b.z - a.z) };
    n = h.k === "edge" ? bendEdge(s, h.i, q) : h.k === "move" ? moveShape(s, q.x - p.x, q.z - p.z) : (mode === "SLANT" ? cornerTo : sizeShape)(s, h.i, q);
  }
  return shapeCrosses(n) ? null : n;
}

/** the outline w metres further in (w < 0 = out), same number of points, very sharp corners are cut */
export function inset(o: XZ[], w: number): XZ[] {
  const n = o.length;
  const turn = Math.sign(o.reduce((v, p, i) => v + p.x * o[(i + 1) % n].z - o[(i + 1) % n].x * p.z, 0)) || 1;
  const side = o.map((a, i) => {
    const b = o[(i + 1) % n];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (-(b.z - a.z) / l) * turn, z: ((b.x - a.x) / l) * turn };
  });
  return o.map((p, i) => {
    const [e, f] = [side[(i + n - 1) % n], side[i]];
    const k = w / Math.max(1 + e.x * f.x + e.z * f.z, 0.4);
    return { x: p.x + (e.x + f.x) * k, z: p.z + (e.z + f.z) * k };
  });
}
/** triangles (3 corners each): the inside of an outline · the band between two outlines */
export const innerTris = (o: XZ[]): XZ[] => ShapeUtils.triangulateShape(o.map((p) => new Vector2(p.x, p.z)), []).flatMap((t) => t.map((i) => o[i]));
export const bandTris = (o: XZ[], q: XZ[]): XZ[] =>
  o.flatMap((p, i) => {
    const j = (i + 1) % o.length;
    return [p, o[j], q[j], p, q[j], q[i]];
  });
