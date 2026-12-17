// COIL LINES (pure, test: robotLine.test.ts): which feeder feeds which press, and where the coil, the strip and the part are at time t.
//   The feeder says where its strip ends and which way it runs (measured from the model: playData.json "feed"); the press right there is its press.
//   One cycle: the strip steps forward while the die is open, the press strokes (robotLine.ts STROKE), the part leaves on the far side and falls into a steel bin.
import { HIT, place, RIM, slot, type Line, type Mach, type Pile, type PlayData } from "./robotLine";
import type { Part } from "./robotRig";

/** coil: middle + axle along z (model space), radius, half width · none = strip guide · path: top of the strip from the coil on, w = its width */
export type Feed = { coil: { x: number; y: number; z: number; r: number; hw: number } | null; path: number[][]; w: number };
/** everything in world metres · path = flat [x, y, z], len = way along it at every point, its last point is the middle of the die */
export type CoilPlan = {
  feeders: number[];
  path: number[]; len: number[]; w: number;
  from: number; // way along the path where the strip of the model ends (the rest is drawn while playing)
  pitch: number; // strip per stroke
  coil: { x: number; y: number; z: number; r: number; hw: number; fx: number; fz: number }; // f = direction the top of the coil runs
  under: number; // top of the press bed: the lower die fills the gap to the strip
  out: number[]; // [x, y, z] the part leaves the press here
};

const PERIOD = 3;
const FEED = [0.03, 0.7]; // the strip steps in this part of the cycle, the slide is up
const DROP = 0.8; // phase after the hit: the part is over the bin
const frac = (v: number) => v - Math.floor(v);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** coil and strip of a feeder model by its node names, null = no strip in it */
export function measureFeed(parts: Part[]): Feed | null {
  const box = (g: Part["geo"]) => (g.computeBoundingBox(), g.boundingBox!);
  const strips = parts.filter((p) => /_Strip(In|Out)?_strip/i.test(p.name)).sort((a, b) => (a.name < b.name ? -1 : 1));
  if (!strips.length) return null;
  const c = parts.find((p) => /_Coil_coil/.test(p.name));
  const b = c && box(c.geo);
  const coil = b ? { x: r3((b.min.x + b.max.x) / 2), y: r3((b.min.y + b.max.y) / 2), z: r3((b.min.z + b.max.z) / 2), r: r3((b.max.y - b.min.y) / 2), hw: r3((b.max.z - b.min.z) / 2) } : null;
  const path: number[][] = [];
  let w = 9;
  for (const s of strips) {
    const q = box(s.geo), p = s.geo.attributes.position;
    const alongX = q.max.x - q.min.x > q.max.z - q.min.z;
    const mid = alongX ? (q.min.z + q.max.z) / 2 : (q.min.x + q.max.x) / 2;
    w = Math.min(w, alongX ? q.max.z - q.min.z : q.max.x - q.min.x);
    const top = new Map<number, number>();
    for (let i = 0; i < p.count; i++) {
      const u = r3(alongX ? p.getX(i) : p.getZ(i));
      top.set(u, Math.max(top.get(u) ?? -9, p.getY(i)));
    }
    const line = [...top].sort((m, n) => m[0] - n[0]).map(([u, y]) => (alongX ? [u, r3(y), r3(mid)] : [r3(mid), r3(y), u]));
    const at = path.at(-1) ?? (coil ? [coil.x, 0, coil.z] : line[0]);
    const d = (o: number[]) => Math.hypot(o[0] - at[0], o[2] - at[2]);
    if (d(line.at(-1)!) < d(line[0])) line.reverse();
    path.push(...line);
  }
  return { coil, path, w: r3(w) };
}

export function buildCoils(M: readonly Mach[], data: PlayData, lines: Line[]): Line[] {
  const busy = new Set(lines.flatMap((l) => l.presses.map((p) => p.i)));
  const taken: Pile[] = lines.flatMap((l) => l.piles);
  const toWorld = (m: Mach, p: number[]) => {
    const c = Math.cos(m.rotY), s = Math.sin(m.rotY), x = p[0] * m.sx, z = p[2] * m.sz;
    return [m.x + c * x + s * z, m.y + p[1] * m.sy, m.z - s * x + c * z];
  };
  const flat = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  return M.flatMap((m, i): Line[] => {
    const f = data.feed[m.file];
    if (!f?.coil) return [];
    const feeders = [i];
    const way = f.path.map((p) => toWorld(m, p));
    // a strip guide goes on where the feeder ends
    M.forEach((g, k) => {
      const q = data.feed[g.file];
      if (!q || q.coil) return;
      const next = q.path.map((p) => toWorld(g, p));
      if (flat(next.at(-1)!, way.at(-1)!) < flat(next[0], way.at(-1)!)) next.reverse();
      if (flat(next[0], way.at(-1)!) > 0.6) return;
      feeders.push(k);
      way.push(...next);
    });
    const end = way.at(-1)!;
    const back = way.findLast((p) => flat(p, end) > 0.2) ?? way[0]; // a very short one: its whole length
    const d = flat(back, end);
    if (d < 0.02) return [];
    const dx = (end[0] - back[0]) / d, dz = (end[2] - back[2]) / d;
    // the press the strip runs into
    const ahead = (p: number[]) => (p[0] - end[0]) * dx + (p[2] - end[2]) * dz;
    const p = M.map((c, k) => ({ c, k, die: data.press[c.file] && toWorld(c, [data.press[c.file].x, data.press[c.file].y, data.press[c.file].z]) }))
      .filter((c) => c.c.cat === "PRESS" && c.die && !busy.has(c.k) && Math.abs((c.die[0] - end[0]) * dz - (c.die[2] - end[2]) * dx) < 0.7 && ahead(c.die) > 0 && ahead(c.die) < 3)
      .sort((a, b) => ahead(a.die) - ahead(b.die))[0];
    if (!p) return [];
    busy.add(p.k);
    const die = data.press[p.c.file], up = die.up * p.c.sy;
    const y = Math.max(end[1], p.die[1] + 0.02);
    way.push([end[0] + dx * ahead(p.die), y, end[2] + dz * ahead(p.die)]);
    const [x, , z] = way.at(-1)!;
    const len = [0];
    for (let k = 1; k < way.length; k++) len.push(len[k - 1] + Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1], way[k][2] - way[k - 1][2]));
    const w = f.w * m.sz, r = clamp(w * 0.42, 0.1, 0.24), deep = 0.05;
    // far side of the press
    const b = p.c.b;
    const side = Math.max(...[b[0], b[3]].flatMap((u) => [b[2], b[5]].map((v) => toWorld(p.c, [u, 0, v])).map((q) => (q[0] - x) * dx + (q[2] - z) * dz)));
    const mid = (p.c.x - x) * dx + (p.c.z - z) * dz;
    const bin = place(M, p.k, null, "bin", r, deep, Math.atan2(dx, dz), 1, taken, side - mid + 0.6);
    taken.push(bin);
    bin.at = frac(HIT + DROP);
    const c = toWorld(m, [f.coil.x, f.coil.y, f.coil.z]), t0 = way.find((q) => flat(q, way[0]) > 0.01)!, n = flat(t0, way[0]);
    return [{
      key: m.id, period: PERIOD, robots: [], piles: [bin], exit: null,
      presses: [{ i: p.k, x, z, y, open: Math.max(0, y + 0.1 - up), hit: y + 0.012 - up, r0: r, d0: deep, r1: r, d1: deep, tin: -1, tout: -1, front: [x, z] }],
      coil: {
        feeders, path: way.flat(), len, w, from: len[len.length - 2], pitch: 2 * r + 0.04, under: p.die[1], out: [x + dx * (side + r), y + 0.02, z + dz * (side + r)],
        coil: { x: c[0], y: c[1], z: c[2], r: f.coil.r * m.sy, hw: f.coil.hw * m.sz, fx: (t0[0] - way[0][0]) / n, fz: (t0[2] - way[0][2]) / n },
      },
    }];
  });
}

const off = new Float32Array(3);
/** strip that has run since t = 0, in pitches */
export const fedAt = (t: number) => Math.floor(t) + smooth(clamp((frac(t) - FEED[0]) / (FEED[1] - FEED[0]), 0, 1));
/** the part from the hit on until it is over the bin · o = [x, y, z] of its underside · false = it is in the bin */
export function partAt(line: Line, t: number, o: Float32Array): boolean {
  const c = line.coil!, p = line.presses[0], bin = line.piles[0];
  const u = frac(t - HIT);
  if (u >= DROP) return false;
  const rest = 1 - HIT + FEED[0]; // it lies under the open die until the strip pushes the next one in
  const a = smooth(clamp((u - rest) / 0.38, 0, 1)), b = clamp((u - rest - 0.36) / (DROP - rest - 0.36), 0, 1);
  if (b <= 0) {
    o[0] = p.x + (c.out[0] - p.x) * a;
    o[1] = p.y + (c.out[1] - p.y) * a;
    o[2] = p.z + (c.out[2] - p.z) * a;
  } else {
    const x = p.x + (c.out[0] - p.x) * a, z = p.z + (c.out[2] - p.z) * a, s = smooth(b);
    slot(bin, Math.round(t - bin.at), off);
    o[0] = x + (bin.x + off[0] - x) * s;
    o[1] = c.out[1] + (RIM - c.out[1]) * b * b + 0.1 * Math.sin(Math.PI * b);
    o[2] = z + (bin.z + off[2] - z) * s;
  }
  return true;
}
/** point at way s along the strip · o = [x, y, z, dx, dy, dz] */
export function stripAt(c: CoilPlan, s: number, o: Float32Array) {
  let k = 1;
  while (k < c.len.length - 1 && (c.len[k] < s || c.len[k] - c.len[k - 1] < 1e-4)) k++;
  const l = c.len[k] - c.len[k - 1], f = (s - c.len[k - 1]) / l, P = c.path, a = k * 3 - 3;
  for (let e = 0; e < 3; e++) {
    const d = P[a + 3 + e] - P[a + e];
    o[e] = P[a + e] + d * f;
    o[3 + e] = d / l;
  }
}
