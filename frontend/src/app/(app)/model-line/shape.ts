// Shape of a zone / sub zone area on the plant floor: corners in order, each with the bend of the edge to the next corner.
//   bend = metres the middle of that edge is pushed sideways (0 = straight) · same maths in the API (ZoneShape.cs)
//   an area without a shape is the plain rectangle x0..z1 · with one, x0..z1 = the rectangle around it
import type { Box, XZ } from "./zoneModel";

export type Shape = [x: number, z: number, bend: number][];
export const SHAPE_MAX = 12; // corners
const STEPS = 12; // pieces of a bent edge
const r2 = (v: number) => Math.round(v * 100) / 100;

export const shapeOfBox = ({ x0, x1, z0, z1 }: Box): Shape => [[x0, z0, 0], [x1, z0, 0], [x1, z1, 0], [x0, z1, 0]];
export const areaShape = (a: Box & { shape?: Shape | null }): Shape => a.shape ?? shapeOfBox(a);
/** sideways direction of the edge a -> b */
const side = (a: XZ, b: XZ) => {
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.z - a.z) / l, z: -(b.x - a.x) / l };
};
const pt = (s: Shape, i: number): XZ => ({ x: s[i % s.length][0], z: s[i % s.length][1] });
/** point on edge i, t = 0..1 */
export function edgeAt(s: Shape, i: number, t: number): XZ {
  const [a, b] = [pt(s, i), pt(s, i + 1)];
  const n = side(a, b);
  const k = 4 * s[i][2] * t * (1 - t);
  return { x: a.x + (b.x - a.x) * t + n.x * k, z: a.z + (b.z - a.z) * t + n.z * k };
}
/** closed outline as straight pieces (first point not repeated) */
export const outline = (s: Shape): XZ[] => s.flatMap((c, i) => (c[2] ? Array.from({ length: STEPS }, (_, k) => edgeAt(s, i, k / STEPS)) : [pt(s, i)]));
export function shapeBox(s: Shape): Box {
  const o = outline(s);
  const [xs, zs] = [o.map((p) => p.x), o.map((p) => p.z)];
  return { x0: r2(Math.min(...xs)), x1: r2(Math.max(...xs)), z0: r2(Math.min(...zs)), z1: r2(Math.max(...zs)) };
}
export function inShape(p: XZ, s: Shape): boolean {
  const o = outline(s);
  let inn = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i].z > p.z !== o[j].z > p.z && p.x < ((o[j].x - o[i].x) * (p.z - o[i].z)) / (o[j].z - o[i].z) + o[i].x) inn = !inn;
  return inn;
}
const distTo = (p: XZ, a: XZ, b: XZ) => {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};
/** every edge of `inner` (corners and middles of its pieces) stays in `outer`, tol metres over its line are fine */
export function shapeInside(inner: Shape, outer: Shape, tol = 0.05): boolean {
  const o = outline(outer);
  const i = outline(inner);
  return i.flatMap((p, k) => [p, { x: (p.x + i[(k + 1) % i.length].x) / 2, z: (p.z + i[(k + 1) % i.length].z) / 2 }]).every((p) => inShape(p, outer) || o.some((a, k) => distTo(p, a, o[(k + 1) % o.length]) <= tol));
}
export function shapeSize(s: Shape): number {
  const o = outline(s);
  return Math.abs(o.reduce((n, p, i) => n + p.x * o[(i + 1) % o.length].z - o[(i + 1) % o.length].x * p.z, 0)) / 2;
}
/** edges that cross each other = not an area */
export function shapeCrosses(s: Shape): boolean {
  const o = outline(s);
  const turn = (a: XZ, b: XZ, c: XZ) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  for (let i = 0; i < o.length; i++)
    for (let j = i + 2; j < o.length; j++) {
      if (i === 0 && j === o.length - 1) continue; // neighbours
      const [a, b, c, d] = [o[i], o[i + 1], o[j], o[(j + 1) % o.length]];
      if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return true;
    }
  return false;
}
export const shapeCentre = (s: Shape): XZ => {
  const b = shapeBox(s);
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
};
/** a stretched / turned copy: every corner and every middle of an edge goes through f */
function mapped(s: Shape, f: (p: XZ) => XZ): Shape {
  const c = s.map((_, i) => f(pt(s, i)));
  return s.map((e, i) => {
    if (!e[2]) return [r2(c[i].x), r2(c[i].z), 0];
    const [a, b, m] = [c[i], c[(i + 1) % c.length], f(edgeAt(s, i, 0.5))];
    const n = side(a, b);
    return [r2(a.x), r2(a.z), r2((m.x - (a.x + b.x) / 2) * n.x + (m.z - (a.z + b.z) / 2) * n.z)];
  });
}
export const moveShape = (s: Shape, dx: number, dz: number): Shape => mapped(s, (p) => ({ x: p.x + dx, z: p.z + dz }));
export function turnShape(s: Shape, deg: number, about = shapeCentre(s)): Shape {
  const [c, n] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return mapped(s, (p) => ({ x: about.x + (p.x - about.x) * c - (p.z - about.z) * n, z: about.z + (p.x - about.x) * n + (p.z - about.z) * c }));
}
/** direction of the first edge in degrees, -180..180 · 0 = along X */
export const shapeAngle = (s: Shape) => Math.round((Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]) * 1800) / Math.PI) / 10;
/** SIZE: corner i dragged to p, the opposite corner stays, both measured along the shape's own direction · smallest side 0.5 m */
export function sizeShape(s: Shape, i: number, p: XZ): Shape {
  const a = (shapeAngle(s) * Math.PI) / 180;
  const loc = (q: XZ) => ({ u: q.x * Math.cos(a) + q.z * Math.sin(a), v: -q.x * Math.sin(a) + q.z * Math.cos(a) });
  const fix = loc(pt(s, i + Math.floor(s.length / 2)));
  const from = loc(pt(s, i));
  const to = loc(p);
  const k = (f: number, t: number, o: number) => {
    const w = f - o;
    if (Math.abs(w) < 0.01) return 1;
    return Math.max(0.5 / Math.abs(w), (t - o) / w);
  };
  const [ku, kv] = [k(from.u, to.u, fix.u), k(from.v, to.v, fix.v)];
  return mapped(s, (q) => {
    const l = loc(q);
    const [u, v] = [fix.u + (l.u - fix.u) * ku, fix.v + (l.v - fix.v) * kv];
    return { x: u * Math.cos(a) - v * Math.sin(a), z: u * Math.sin(a) + v * Math.cos(a) };
  });
}
/** SLANT: one corner goes to p, the others stay */
export const cornerTo = (s: Shape, i: number, p: XZ): Shape => s.map((c, k) => (k === i ? [r2(p.x), r2(p.z), c[2]] : c));
/** CURVE: the middle of edge i goes towards p · near the straight line it snaps to straight */
export function bendEdge(s: Shape, i: number, p: XZ): Shape {
  const [a, b] = [pt(s, i), pt(s, i + 1)];
  const n = side(a, b);
  const max = Math.hypot(b.x - a.x, b.z - a.z) / 2;
  const k = Math.max(-max, Math.min(max, (p.x - (a.x + b.x) / 2) * n.x + (p.z - (a.z + b.z) / 2) * n.z));
  return s.map((c, q) => (q === i ? [c[0], c[1], Math.abs(k) < 0.15 ? 0 : r2(k)] : c));
}
/** what is saved: a shape that is just the upright rectangle needs none */
export function packShape(s: Shape): Box & { shape: Shape | null } {
  const b = shapeBox(s);
  const plain = s.length === 4 && s.every((c) => !c[2] && (c[0] === b.x0 || c[0] === b.x1) && (c[1] === b.z0 || c[1] === b.z1)) && Math.abs(shapeSize(s) - (b.x1 - b.x0) * (b.z1 - b.z0)) < 0.05;
  return { ...b, shape: plain ? null : s };
}
