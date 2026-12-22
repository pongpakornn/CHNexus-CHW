/**
 * Parametric structures of the LAYOUT editor (PLAN-model-line-flex4.md, agent S): MEZZANINE, STAIRS (+ the hole they cut) and floor line styles.
 * Pure TypeScript, no three.js.
 *
 * Output for the engine:
 *  - mezzanine() / stairs() return Solid[]: 8 corners each (a box, maybe sheared), corner k = bit0 x, bit1 y, bit2 z (0 = min side).
 *  - meshOf(solids) turns them into { pos, col, idx }: exactly what engine.ts madeOf(pos, col, idx) takes (one BufferGeometry, vertex colours).
 *    No normals: made models use the flat-shaded far material, which derives face normals itself. Every face winds CCW seen from outside.
 *    Colours come out in linear space, the same as THREE.Color.set("#hex") gives with colour management on.
 *  - lineStyle() returns strips { x0, z0, x1, z1, c } in the same shape as plantLayout floorStrips().
 * Local space of an item: origin in the middle of its footprint, y up, floor at y = 0.
 */

export type Solid = { p: number[]; c: string }; // p = 8 corners * xyz
export type Rect = { x0: number; z0: number; x1: number; z1: number; open?: "x0" | "x1" | "z0" | "z1" }; // open = the side the stairs land on: no railing
export type Pose = { x: number; z: number; rotY: number; w: number; d: number; h: number };
export type Strip = { x0: number; z0: number; x1: number; z1: number; c: string };
export type LineStyle = "SOLID" | "DASH" | "REDWHITE" | "HAZARD";

export const STEEL = "#5b6168";
export const TREAD = "#8a8f98";
export const RAIL = "#f08a24"; // orange tube railing (photo 171)
const SLAB = 0.15;
const RAIL_H = 1.1;
const T = 0.05; // tube size
const EPS = 1e-6;

/** an axis-aligned box */
export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string): Solid {
  const p: number[] = [];
  for (let k = 0; k < 8; k++) p.push(k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0);
  return { p, c };
}
/** a box along z whose bottom rises from yA (at zA) to yB (at zB), t thick in y: stringers, sloped rails */
function slope(x0: number, x1: number, zA: number, yA: number, zB: number, yB: number, t: number, c: string): Solid {
  const p: number[] = [];
  for (let k = 0; k < 8; k++) p.push(k & 1 ? x1 : x0, (k & 4 ? yB : yA) + (k & 2 ? t : 0), k & 4 ? zB : zA);
  return { p, c };
}

const FACES = [0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6]; // -x +x -y +y -z +z, outward
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex: string) => [1, 3, 5].map((k) => lin(parseInt(hex.slice(k, k + 2), 16) / 255));

/** one geometry for engine madeOf(pos, col, idx) */
export function meshOf(solids: Solid[]): { pos: number[]; col: number[]; idx: number[] } {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  solids.forEach((s, n) => {
    const rgb = rgbOf(s.c);
    pos.push(...s.p);
    for (let k = 0; k < 8; k++) col.push(...rgb);
    for (const f of FACES) idx.push(n * 8 + f);
  });
  return { pos, col, idx };
}

/** rectangle minus rectangle: up to 4 pieces, zero-area ones dropped */
function cut(r: Rect, h: Rect): Rect[] {
  if (h.x1 <= r.x0 + EPS || h.x0 >= r.x1 - EPS || h.z1 <= r.z0 + EPS || h.z0 >= r.z1 - EPS) return [r];
  const [hx0, hx1, hz0, hz1] = [Math.max(r.x0, h.x0), Math.min(r.x1, h.x1), Math.max(r.z0, h.z0), Math.min(r.z1, h.z1)];
  return [
    { x0: r.x0, z0: r.z0, x1: r.x1, z1: hz0 },
    { x0: r.x0, z0: hz1, x1: r.x1, z1: r.z1 },
    { x0: r.x0, z0: hz0, x1: hx0, z1: hz1 },
    { x0: hx1, z0: hz0, x1: r.x1, z1: hz1 },
  ].filter((q) => q.x1 - q.x0 > EPS && q.z1 - q.z0 > EPS);
}
/** the deck as rectangles around the holes */
export function deckRects(w: number, d: number, holes: Rect[]): Rect[] {
  return holes.reduce<Rect[]>((rs, h) => rs.flatMap((r) => cut(r, h)), [{ x0: -w / 2, z0: -d / 2, x1: w / 2, z1: d / 2 }]);
}

/** [a, b] minus the gaps */
function spans(a: number, b: number, gaps: [number, number][]): [number, number][] {
  let out: [number, number][] = [[a, b]];
  for (const [g0, g1] of gaps)
    out = out.flatMap(([s, e]) => {
      const keep: [number, number][] = g1 <= s || g0 >= e ? [[s, e]] : [[s, g0], [g1, e]];
      return keep.filter(([u, v]) => v - u > 0.05);
    });
  return out;
}
/** top + mid rail and posts every <= 1.2 m, along x (alongX) or z, at the other coordinate `at`, standing on y */
function railing(alongX: boolean, a: number, b: number, at: number, y: number): Solid[] {
  const bar = (u0: number, u1: number, y0: number, y1: number, half: number) =>
    alongX ? box(u0, y0, at - half, u1, y1, at + half, RAIL) : box(at - half, y0, u0, at + half, y1, u1, RAIL);
  const n = Math.max(1, Math.ceil((b - a - T) / 1.2));
  const posts = Array.from({ length: n + 1 }, (_, k) => a + T / 2 + ((b - a - T) * k) / n).map((u) => bar(u - T / 2, u + T / 2, y, y + RAIL_H - T, T / 2));
  return [bar(a, b, y + RAIL_H - T, y + RAIL_H, T / 2), bar(a, b, y + 0.5, y + 0.5 + T * 0.8, T * 0.4), ...posts];
}

/** MEZZANINE: deck (0.15 thick, top at h) on steel columns every <= 3 m + edge beams, orange railing on open edges, holes cut out (railing around them except their open side) */
export function mezzanine({ w, d, h, color }: { w: number; d: number; h: number; color: string }, holes: Rect[] = []): Solid[] {
  const [hw, hd] = [w / 2, d / 2];
  const y0 = h - SLAB;
  const out: Solid[] = deckRects(w, d, holes).map((r) => box(r.x0, y0, r.z0, r.x1, h, r.z1, color));
  // edge beams under the slab
  const B = 0.2;
  out.push(box(-hw, y0 - B, -hd, hw, y0, -hd + 0.1, STEEL), box(-hw, y0 - B, hd - 0.1, hw, y0, hd, STEEL), box(-hw, y0 - B, -hd + 0.1, -hw + 0.1, y0, hd - 0.1, STEEL), box(hw - 0.1, y0 - B, -hd + 0.1, hw, y0, hd - 0.1, STEEL));
  // columns on a grid, none inside a hole
  const C = 0.15;
  const grid = (len: number) => {
    const n = Math.max(1, Math.ceil(len / 3));
    return Array.from({ length: n + 1 }, (_, k) => -len / 2 + C / 2 + ((len - C) * k) / n);
  };
  for (const x of grid(w)) for (const z of grid(d)) if (!holes.some((r) => x > r.x0 - C && x < r.x1 + C && z > r.z0 - C && z < r.z1 + C)) out.push(box(x - C / 2, 0, z - C / 2, x + C / 2, y0 - B, z + C / 2, STEEL));
  // deck edges: a gap where a hole touches the edge
  const on = (v: number, e: number) => Math.abs(v - e) < 0.01;
  const gapsX = (z: number) => holes.filter((r) => on(z < 0 ? r.z0 : r.z1, z)).map((r): [number, number] => [r.x0, r.x1]);
  const gapsZ = (x: number) => holes.filter((r) => on(x < 0 ? r.x0 : r.x1, x)).map((r): [number, number] => [r.z0, r.z1]);
  const i = T / 2 + 0.01;
  for (const z of [-hd, hd]) for (const [a, b] of spans(-hw, hw, gapsX(z))) out.push(...railing(true, a, b, z - Math.sign(z) * i, h));
  for (const x of [-hw, hw]) for (const [a, b] of spans(-hd, hd, gapsZ(x))) out.push(...railing(false, a, b, x - Math.sign(x) * i, h));
  // around each hole, on the deck side, except its open side and sides on the deck edge
  // shortcut: rails of overlapping holes are not trimmed against each other; trim if stairs ever share one opening
  for (const r of holes) {
    if (r.open !== "z0" && !on(r.z0, -hd) && r.x1 - r.x0 > 0.05) out.push(...railing(true, r.x0, r.x1, r.z0 - i, h));
    if (r.open !== "z1" && !on(r.z1, hd) && r.x1 - r.x0 > 0.05) out.push(...railing(true, r.x0, r.x1, r.z1 + i, h));
    if (r.open !== "x0" && !on(r.x0, -hw) && r.z1 - r.z0 > 0.05) out.push(...railing(false, r.z0, r.z1, r.x0 - i, h));
    if (r.open !== "x1" && !on(r.x1, hw) && r.z1 - r.z0 > 0.05) out.push(...railing(false, r.z0, r.z1, r.x1 + i, h));
  }
  return out;
}

/** number of risers of a flight h high (rise <= 0.2 m) */
export const risers = (h: number) => Math.max(1, Math.ceil(h / 0.2 - 1e-9));

/** STAIRS: bottom at z = -d/2 on the floor, top at z = +d/2 at height h · stringers, n treads (the last one level with h), handrails both sides */
export function stairs({ w, d, h }: { w: number; d: number; h: number }): Solid[] {
  const n = risers(h);
  const [rise, run, hw, hd] = [h / n, d / n, w / 2, d / 2];
  const S = 0.06;
  const out: Solid[] = [];
  for (let k = 1; k <= n; k++) out.push(box(-hw + S, k * rise - 0.04, -hd + (k - 1) * run, hw - S, k * rise, -hd + k * run, TREAD));
  const SH = 0.25; // stringer depth
  out.push(slope(-hw, -hw + S, -hd, 0, hd, h - SH, SH, STEEL), slope(hw - S, hw, -hd, 0, hd, h - SH, SH, STEEL));
  const line = (z: number) => ((z + hd) / d) * h; // nosing line
  for (const xc of [-hw + S / 2, hw - S / 2]) {
    const [x0, x1] = [xc - T / 2, xc + T / 2];
    out.push(slope(x0, x1, -hd, 0.9, hd, h + 0.9, T, RAIL), slope(x0, x1, -hd, 0.45, hd, h + 0.45, T * 0.8, RAIL));
    const m = Math.max(1, Math.ceil((d - T) / 1.2));
    for (let k = 0; k <= m; k++) {
      const z = -hd + T / 2 + ((d - T) * k) / m;
      out.push(box(x0, line(z), z - T / 2, x1, line(z) + 0.9, z + T / 2, RAIL));
    }
  }
  return out;
}

/** world (x, z) -> local of a pose (three.js rotY) */
const toLocal = (p: Pose, x: number, z: number) => {
  const [c, s, dx, dz] = [Math.cos(p.rotY), Math.sin(p.rotY), x - p.x, z - p.z];
  return [dx * c - dz * s, dx * s + dz * c];
};
const toWorld = (p: Pose, x: number, z: number) => {
  const [c, s] = [Math.cos(p.rotY), Math.sin(p.rotY)];
  return [p.x + x * c + z * s, p.z - x * s + z * c];
};

/** the hole a STAIRS item cuts in a MEZZANINE (mezzanine local coords), or null when its top landing is not at the deck (within 0.3 m, height ± 0.15) */
export function stairHole(stair: Pose, mezz: Pose): Rect | null {
  if (Math.abs(stair.h - mezz.h) > 0.15) return null;
  const [hw, hd] = [mezz.w / 2, mezz.d / 2];
  const [tx, tz] = toLocal(mezz, ...(toWorld(stair, 0, stair.d / 2) as [number, number]));
  if (Math.abs(tx) > hw + 0.3 || Math.abs(tz) > hd + 0.3) return null;
  // shortcut: the box around the turned stair footprint; exact only when stairs and deck turn by a multiple of 90°
  const pts = [-1, 1].flatMap((a) => [-1, 1].map((b) => toLocal(mezz, ...(toWorld(stair, (a * stair.w) / 2, (b * stair.d) / 2) as [number, number]))));
  const cl = (v: number, m: number) => Math.min(m, Math.max(-m, v));
  const xs = pts.map(([x]) => cl(x, hw));
  const zs = pts.map(([, z]) => cl(z, hd));
  const [bx, bz] = toLocal(mezz, ...(toWorld(stair, 0, stair.d / 2 + 1) as [number, number])); // uphill direction
  const [ux, uz] = [bx - tx, bz - tz];
  const open = Math.abs(ux) > Math.abs(uz) ? (ux > 0 ? "x1" : "x0") : uz > 0 ? "z1" : "z0";
  return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), open };
}

/** a floor line from (x0, z0) to (x1, z1), width thick, as strips · DASH 1 m / 0.5 m gap · REDWHITE 0.5 m · HAZARD 0.3 m black-yellow · c = colour of SOLID / DASH */
export function lineStyle(style: LineStyle | string | null | undefined, x0: number, z0: number, x1: number, z1: number, width: number, c = "#f2c81d"): Strip[] {
  // shortcut: lines run along x or z (items turn as a whole); a slanted segment is laid along its longer axis
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const [a, b] = alongX ? [Math.min(x0, x1), Math.max(x0, x1)] : [Math.min(z0, z1), Math.max(z0, z1)];
  const mid = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
  const piece = (u0: number, u1: number, col: string): Strip =>
    alongX ? { x0: u0, z0: mid - width / 2, x1: u1, z1: mid + width / 2, c: col } : { x0: mid - width / 2, z0: u0, x1: mid + width / 2, z1: u1, c: col };
  const pattern = (on: number, off: number, cols: string[]) => {
    const out: Strip[] = [];
    for (let u = a, k = 0; u < b - EPS; u += on + off, k++) out.push(piece(u, Math.min(b, u + on), cols[k % cols.length]));
    return out;
  };
  if (style === "DASH") return pattern(1, 0.5, [c]);
  if (style === "REDWHITE") return pattern(0.5, 0, ["#d63a32", "#f4f4f1"]);
  if (style === "HAZARD") return pattern(0.3, 0, ["#f2c81d", "#1b1b1b"]);
  return [piece(a, b, c)];
}
