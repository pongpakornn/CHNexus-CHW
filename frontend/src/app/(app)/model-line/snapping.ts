// 🧲 LAYOUT: fences / rails in a row - an end snaps flush to the end of the same kind, ADD NEXT puts one more behind the last · pure, tested in snapping.test.ts
/** middle of an item on the floor, rotY in degrees, hw / hd = half its size in its own axes */
export type Rail = { x: number; z: number; rotY: number; hw: number; hd: number };

const REACH = 0.5; // metres from the flush spot: closer = it snaps
const ANGLE = 30; // degrees off the line of the other one: more = meant as a corner, no snap
const half = (r: Rail) => Math.max(r.hw, r.hd);
/** its long axis on the plant (+rotY turns +X to -Z, as stacking.ts) */
function along(r: Rail) {
  const a = ((r.rotY + (r.hw >= r.hd ? 0 : -90)) * Math.PI) / 180;
  return { x: Math.cos(a), z: -Math.sin(a) };
}

/** `me` held near an end of one of `others`: flush behind it, turned into its line · null = nothing near */
export function snapEnd(me: Rail, others: Rail[], reach = REACH): { x: number; z: number; rotY: number } | null {
  let best: { x: number; z: number; rotY: number } | null = null;
  let near = reach;
  for (const o of others) {
    if (o.hw >= o.hd !== me.hw >= me.hd) continue; // not the same shape
    const turn = Math.round((me.rotY - o.rotY) / 180) * 180;
    if (Math.abs(me.rotY - o.rotY - turn) > ANGLE) continue;
    const d = along(o);
    const len = half(o) + half(me);
    for (const k of [1, -1]) {
      const [x, z] = [o.x + k * len * d.x, o.z + k * len * d.z];
      const far = Math.hypot(me.x - x, me.z - z);
      if (far < near) [near, best] = [far, { x, z, rotY: o.rotY + turn }];
    }
  }
  return best;
}

/** where one more of `me` goes: flush at its end, at the other end when that is taken, else behind the last one of the row */
export function nextSpot(me: Rail, others: Rail[]): { x: number; z: number; rotY: number } {
  const d = along(me);
  const step = 2 * half(me);
  const taken = (x: number, z: number) => others.some((o) => Math.hypot(o.x - x, o.z - z) < 0.05);
  const at = (n: number) => ({ x: me.x + n * step * d.x, z: me.z + n * step * d.z, rotY: me.rotY });
  for (const n of [1, -1]) if (!taken(at(n).x, at(n).z)) return at(n);
  for (let n = 2; n < 200; n++) if (!taken(at(n).x, at(n).z)) return at(n);
  return at(1);
}

/** a turn that is nearly on a plant axis (0 / 90 / 180 / 270 within tol degrees) goes onto it: floor paint never looks a little tilted */
export function snapAxis(deg: number, tol = 3) {
  const q = Math.round(deg / 90) * 90;
  return Math.abs(deg - q) <= tol ? ((q % 360) + 360) % 360 : deg;
}

/** DRAW: a straight run pressed at a and dragged to b · rotY = its direction in degrees (+rotY turns +X to -Z), on 0 / 45 / 90 ... unless free · len = along that direction, in 10 cm steps unless free */
export function runLine(a: { x: number; z: number }, b: { x: number; z: number }, free = false): { rotY: number; len: number; dx: number; dz: number } {
  const [x, z] = [b.x - a.x, b.z - a.z];
  const raw = (Math.atan2(-z, x) * 180) / Math.PI;
  const rotY = (((free ? Math.round(raw * 10) / 10 : Math.round(raw / 45) * 45) % 360) + 360) % 360;
  const [dx, dz] = [Math.cos((rotY * Math.PI) / 180), -Math.sin((rotY * Math.PI) / 180)];
  const along = Math.max(0, x * dx + z * dz);
  return { rotY, len: free ? along : Math.round(along * 10) / 10, dx, dz };
}
/** DRAW FENCE: the whole spans that fit end to end in the run (a piece cannot be cut), at least one once half a span is drawn · their middles, in order from a */
export function runSpans(a: { x: number; z: number }, b: { x: number; z: number }, span: number, free = false, max = 200): { rotY: number; len: number; spots: { x: number; z: number }[] } {
  const r = runLine(a, b, free);
  const n = span > 0 ? Math.min(max, Math.max(r.len >= span / 2 ? 1 : 0, Math.floor(r.len / span + 0.05))) : 0;
  return { rotY: r.rotY, len: n * span, spots: Array.from({ length: n }, (_, k) => ({ x: a.x + r.dx * (k + 0.5) * span, z: a.z + r.dz * (k + 0.5) * span })) };
}

/** picking by boxes: `best` = the nearest box the ray entered · something that the ray also hits and whose middle lies inside it (a box on a shelf of a rack) wins, the nearest of those · hit(i) = distance or Infinity · inside(outer, inner) must be false for inner = outer and for anything not smaller */
export function innerPick(best: number, n: number, hit: (i: number) => number, inside: (outer: number, inner: number) => boolean): number {
  for (let turn = 0; best >= 0 && turn < 3; turn++) {
    let next = -1;
    let d = Infinity;
    for (let i = 0; i < n; i++) {
      if (i === best || !inside(best, i)) continue;
      const h = hit(i);
      if (h < d) [d, next] = [h, i];
    }
    if (next < 0) break;
    best = next;
  }
  return best;
}
