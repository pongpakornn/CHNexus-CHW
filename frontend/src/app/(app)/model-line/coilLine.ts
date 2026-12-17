// COIL LINES (pure, test: robotLine.test.ts): which feeder feeds which press, and where the coil, the strip and the part are at time t.
//   The feeder says where its strip ends and which way it runs (measured from the model: playData.json "feed"); the press right there is its press.
//   Presses of coilOut.json throw small parts (and scrap) over a chute into a tote that stands in the plant instead.
//   One cycle: the strip steps forward while the die is open, the press strokes (robotLine.ts STROKE), the part leaves on the far side and falls into a steel bin.
import { along, HIT, place, RIM, slot, track, type Line, type Mach, type Pile, type PlayData, type Track } from "./robotLine";
import type { Part } from "./robotRig";

/** coil: middle + axle along z (model space), radius, half width · none = strip guide · path: top of the strip from the coil on, w = its width */
export type Feed = { coil: { x: number; y: number; z: number; r: number; hw: number } | null; path: number[][]; w: number };
/** coilOut.json: chutes of a press (world metres, way: top -> bottom of the upper face) and the tote or scrap box at their end (rim, floor: heights in it, hx, hz: half its inside), props = the movable prop each stands on */
export type CoilOut = { press: string; ways: { scrap?: boolean; way: number[][]; bin: { x: number; z: number; rot: number; rim: number; floor: number; hx: number; hz: number }; props?: { way?: string; bin?: string } }[] };
/** everything in world metres · path = flat [x, y, z], len = way along it at every point, its last point is the middle of the die */
export type CoilPlan = {
  feeders: number[];
  path: number[]; len: number[]; w: number;
  from: number; // way along the path where the strip of the model ends (the rest is drawn while playing)
  pitch: number; // strip per stroke
  coil: { x: number; y: number; z: number; r: number; hw: number; fx: number; fz: number }; // f = direction the top of the coil runs
  under: number; // top of the press bed: the lower die fills the gap to the strip
  out: number[]; // [x, y, z] the part leaves the press here
  chutes: Track[]; // die -> end of the chute, way k ends over line.piles[k] (empty: the part goes over `out` into the steel bin)
};

const PERIOD = 3;
const FEED = [0.03, 0.7]; // the strip steps in this part of the cycle, the slide is up
const DROP = 0.8; // phase after the hit: the part is over the bin
const REST = 1 - HIT + FEED[0]; // phase after the hit it lies under the open die, until the strip pushes the next one in
const SLIDE = DROP - 0.09; // phase after the hit it leaves the chute, then it falls
const BIT = 0.045, DEEP = 0.036, CELL = 0.098; // small part: half length, height, room it takes in the tote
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
    const chutes = chutesOf(data, p.c.id, p.k, [x, y, z]);
    if (chutes) taken.push(...chutes.piles);
    const bin = chutes ? chutes.piles[0] : place(M, p.k, null, "bin", r, deep, Math.atan2(dx, dz), 1, taken, side - mid + 0.6);
    if (!chutes) taken.push(bin);
    bin.at = frac(HIT + DROP);
    const c = toWorld(m, [f.coil.x, f.coil.y, f.coil.z]), t0 = way.find((q) => flat(q, way[0]) > 0.01)!, n = flat(t0, way[0]);
    return [{
      key: m.id, period: PERIOD, robots: [], piles: chutes?.piles ?? [bin], exit: null,
      presses: [{ i: p.k, x, z, y, open: Math.max(0, y + 0.1 - up), hit: y + 0.012 - up, r0: r, d0: deep, r1: r, d1: deep, tin: -1, tout: -1, front: [x, z] }],
      coil: {
        chutes: chutes?.ways ?? [], feeders, path: way.flat(), len, w, from: len[len.length - 2], pitch: 2 * r + 0.04, under: p.die[1], out: [x + dx * (side + r), y + 0.02, z + dz * (side + r)],
        coil: { x: c[0], y: c[1], z: c[2], r: f.coil.r * m.sy, hw: f.coil.hw * m.sz, fx: (t0[0] - way[0][0]) / n, fz: (t0[2] - way[0][2]) / n },
      },
    }];
  });
}

/** chutes of this press with their totes · null = it has none or it was moved away from them */
function chutesOf(data: PlayData, id: string, mach: number, die: number[]) {
  const e = data.coilOuts?.find((q) => q.press === id);
  if (!e || e.ways.some((w) => Math.hypot(w.way[0][0] - die[0], w.way[0][2] - die[2]) > 1.6)) return null;
  const piles = e.ways.map(({ scrap, bin: { x, z, rot, rim, floor, hx, hz } }): Pile => {
    const nx = Math.max(1, Math.floor((hx * 2 - 0.02) / CELL)), nz = Math.max(1, Math.floor((hz * 2 - 0.02) / CELL)), pitch = DEEP * 0.6;
    const high = clamp(Math.floor((rim - floor - DEEP) / pitch), 1, scrap ? 1 : 4);
    return { kind: "bin", own: true, late: true, small: scrap ? "scrap" : "part", x, z, rot, y: floor, size: Math.max(hx, hz) * 2, hx, hz, r: BIT, d: DEEP, nx, nz, cap: nx * nz * high, pitch, at: frac(HIT + DROP), mach };
  });
  return { piles, ways: e.ways.map((w): Track => track([die, ...w.way])) };
}

const off = new Float32Array(3);
const mix = (n: number, k: number) => frac(Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) - 0.5;
/** place of small part n in its tote, thrown in · o = [x, y, z of its underside from the middle of the floor, turned round y, z, x] */
export function bitIn(p: Pile, n: number, o: Float32Array) {
  const k = ((n % p.cap) + p.cap) % p.cap, all = p.nx * p.nz, i = (k * 7) % all; // not one beside the other
  const u = ((i % p.nx) - (p.nx - 1) / 2) * ((p.hx! * 2 - 0.02) / p.nx) + 0.014 * mix(k, 1), v = (Math.floor(i / p.nx) - (p.nz - 1) / 2) * ((p.hz! * 2 - 0.02) / p.nz) + 0.014 * mix(k, 2);
  const co = Math.cos(p.rot), si = Math.sin(p.rot);
  o[0] = co * u + si * v;
  o[1] = Math.floor(k / all) * p.pitch + 0.004;
  o[2] = co * v - si * u;
  o[3] = p.rot + mix(k, 3) * 5;
  o[4] = mix(k, 4) * 0.35;
  o[5] = mix(k, 5) * 0.35;
}
const lies = new Float32Array(6);
/** small part on chute k, from the hit on until it lies in the tote · o = [x, y, z of its underside, turned round y, z, x] · false = it lies there */
export function bitAt(line: Line, k: number, t: number, o: Float32Array): boolean {
  const way = line.coil!.chutes[k], bin = line.piles[k], v = t - bin.at, n = Math.floor(v); // same sum as pileAt: never in both
  const u = v - n - (1 - DROP);
  if (u < 0) return false;
  const L = way.len[way.len.length - 1], s = clamp((u - REST) / (SLIDE - REST), 0, 1);
  along(way, L * s ** 1.6, o);
  o[4] = Math.asin(clamp(o[4], -1, 1));
  o[3] = Math.atan2(-o[5], o[3]);
  o[5] = 0;
  if (u <= SLIDE) return true;
  // off the end with the speed it has, then down into the tote, tumbling
  const T = DROP - SLIDE, f = Math.min(1, (u - SLIDE) / T), g = f * (1 - f) * (1 - f) * ((1.6 * L * T) / (SLIDE - REST)), D = way.dir, e = D.length - 3, c = smooth(f);
  bitIn(bin, n + 1, lies);
  o[0] += g * D[e] + (bin.x + lies[0] - o[0]) * c;
  o[1] += g * D[e + 1] + (bin.y + lies[1] - o[1]) * f * f;
  o[2] += g * D[e + 2] + (bin.z + lies[2] - o[2]) * c;
  const a = lies[3] - o[3];
  o[3] += (a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI) * c;
  o[4] += (lies[4] - o[4]) * c;
  o[5] = lies[5] * c;
  return true;
}
/** strip that has run since t = 0, in pitches */
export const fedAt = (t: number) => Math.floor(t) + smooth(clamp((frac(t) - FEED[0]) / (FEED[1] - FEED[0]), 0, 1));
/** the part from the hit on until it is over the bin · o = [x, y, z] of its underside · false = it is in the bin */
export function partAt(line: Line, t: number, o: Float32Array): boolean {
  const c = line.coil!, p = line.presses[0], bin = line.piles[0];
  const u = frac(t - HIT);
  if (u >= DROP) return false;
  const a = smooth(clamp((u - REST) / 0.38, 0, 1)), b = clamp((u - REST - 0.36) / (DROP - REST - 0.36), 0, 1);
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
