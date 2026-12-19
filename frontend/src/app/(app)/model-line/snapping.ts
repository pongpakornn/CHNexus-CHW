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
