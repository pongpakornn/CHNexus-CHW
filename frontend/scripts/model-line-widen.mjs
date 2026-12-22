// Main aisle wider than in the friend's plant file (นนท์ 2026-12-17): everything north of z = cut moves north by `by` metres · used by model-line-lod.mjs (shell) and model-line-catalog.mjs (machines)
//   Numbers: src/app/(app)/model-line/plantWiden.json. A thing across the cut: walls, floors and what is longer than 6 m stretch, the rest moves (or stays) in one piece, by its middle.
//   node scripts/model-line-widen.mjs = self-check
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const WIDEN = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/plantWiden.json", import.meta.url), "utf8"));
const LONG = 6;
const TOUCH = 0.02;
/** what lies across the cut in each file = self-check: something new there has to be looked at first */
const ACROSS = { factory: { stretched: 46, whole: 1 }, extras: { stretched: 11, whole: 5 }, site: { stretched: 30, whole: 7 } };
/** panel of breeze blocks on the wall of F7 (x 178.7, z -16.48..-12.25): stays, a second one fills the new 4.5 m of wall up to the column */
const FILL = { mat: /^M_F7P_b_/, parts: 151 }; // by material: the bake has already moved it to the node "area_walls"
/** an edge or point of the old plant -> today */
export const wideZ = (z) => (z > WIDEN.cut ? z + WIDEN.by : z);
/** a machine moves in one piece: middle of its footprint (x, z turned by rotY, as foot() of the catalog) */
export const middleZ = (m) => m.z - ((m.b[0] + m.b[3]) / 2) * m.sx * Math.sin(m.rotY) + ((m.b[2] + m.b[5]) / 2) * m.sz * Math.cos(m.rotY);
export const machineShift = (m) => (middleZ(m) > WIDEN.cut ? WIDEN.by : 0);
/** walls stretch however short they are, else the plant gets a hole */
const isWall = (r) => /^(walls|doors|north_block)$/.test(r.g) || (/^site_(Factory|Shared|Office|NorthBlock|Canteen)$/.test(r.g) && /^web_(wall|light_wall|door_frame|glass)/.test(r.mat.name ?? ""));

/** raw = pieces { g, pos, I, mat } in world metres, pos changed in place · looseParts from model-line-edits.mjs
 *  machines = the NEW catalog, follows = nodes whose parts go with the nearest machine (LOTO boxes, feeder feet) · file = name of the plant file for the self-check */
export function widenRaw(file, raw, looseParts, machines = [], follows = new Set()) {
  const { cut, by } = WIDEN;
  const parts = raw.flatMap((r) => looseParts(r).map((p) => ({ r, ...p })));
  const move = (p, d) => {
    if (d) for (const v of new Set(p.idx)) p.r.pos[v * 3 + 2] += d;
  };
  const old = machines.map((m) => {
    const d = middleZ(m) > cut + by ? by : 0; // nothing has its middle between cut and cut + by any more
    return { ...m, z: m.z - d, d };
  });
  const gap = (p, m) => {
    const [dx, dz] = [(p.lo[0] + p.hi[0]) / 2 - m.x, (p.lo[2] + p.hi[2]) / 2 - m.z];
    const [cs, sn] = [Math.cos(m.rotY), Math.sin(m.rotY)];
    const [lx, lz] = [dx * cs - dz * sn, dx * sn + dz * cs];
    return Math.hypot(Math.max(m.b[0] * m.sx - lx, lx - m.b[3] * m.sx, 0), Math.max(m.b[2] * m.sz - lz, lz - m.b[5] * m.sz, 0));
  };
  let filled = 0;
  const log = { north: 0, stretched: [], whole: [] };
  const across = [];
  const small = []; // close to the cut: may belong to a thing across it
  for (const p of parts) {
    const mid = (p.lo[2] + p.hi[2]) / 2;
    if (follows.has(p.r.g) && old.length) {
      const m = old.reduce((a, q) => (gap(p, q) < gap(p, a) ? q : a));
      move(p, gap(p, m) > 1.5 ? (mid > cut ? by : 0) : m.d);
    } else if (p.lo[2] < cut && p.hi[2] > cut) {
      if (p.hi[2] - p.lo[2] > LONG || isWall(p.r)) {
        for (const v of new Set(p.idx)) if (p.r.pos[v * 3 + 2] > cut) p.r.pos[v * 3 + 2] += by;
        log.stretched.push(p);
      } else across.push(p);
    } else if (p.hi[2] > cut - LONG && p.lo[2] < cut + LONG && p.hi[2] - p.lo[2] <= LONG && p.hi[1] > 0.06 && !isWall(p.r)) small.push(p);
    else if (mid > cut) {
      move(p, by);
      log.north++;
    }
  }
  // what touches a small thing across the cut belongs to it, as long as the whole stays under 6 m
  const free = new Set(small);
  for (const seed of across.sort((a, b) => b.hi[2] - b.lo[2] - a.hi[2] + a.lo[2])) {
    if (seed.done) continue;
    const [lo, hi, list] = [[...seed.lo], [...seed.hi], [seed]];
    seed.done = true;
    for (let i = 0; i < list.length; i++)
      for (const p of [...free, ...across.filter((q) => !q.done)]) {
        const a = list[i];
        if ([0, 1, 2].some((c) => p.lo[c] > a.hi[c] + TOUCH || a.lo[c] > p.hi[c] + TOUCH)) continue;
        if (Math.max(hi[2], p.hi[2]) - Math.min(lo[2], p.lo[2]) > LONG) continue;
        for (let c = 0; c < 3; c++) [lo[c], hi[c]] = [Math.min(lo[c], p.lo[c]), Math.max(hi[c], p.hi[c])];
        free.delete(p);
        p.done = true;
        list.push(p);
      }
    const d = (lo[2] + hi[2]) / 2 > cut ? by : 0;
    for (const p of list) move(p, d);
    if (FILL.mat.test(seed.r.mat.name)) {
      if (d) throw new Error("breeze block panel of F7: moves north, must stay (update model-line-widen.mjs)");
      filled++;
      if (list.length !== FILL.parts) throw new Error(`breeze block panel of F7: ${list.length} parts, not ${FILL.parts} (the plant file changed: update model-line-widen.mjs)`);
      for (const r of new Set(list.map((p) => p.r))) {
        const idx = list.filter((p) => p.r === r).flatMap((p) => p.idx);
        const at = (a, dz) => a && Float32Array.from(idx.flatMap((v) => [a[v * 3], a[v * 3 + 1], a[v * 3 + 2] + dz]));
        raw.push({ ...r, pos: at(r.pos, by), nor: at(r.nor, 0), I: Uint32Array.from(idx, (_, k) => k) });
      }
    }
    log.whole.push({ node: seed.r.g, mat: seed.r.mat.name, parts: list.length, lo, hi, moved: !!d });
  }
  for (const p of free)
    if (p.lo[2] >= cut) {
      move(p, by);
      log.north++;
    }
  if (file === "extras" && filled !== 1) throw new Error(`breeze block panel of F7: found ${filled} times, not once (update model-line-widen.mjs)`);
  const want = ACROSS[file];
  if (want && (log.stretched.length !== want.stretched || log.whole.length !== want.whole)) throw new Error(`${file}: ${log.stretched.length} stretched and ${log.whole.length} whole things across z ${cut}, not ${want.stretched} and ${want.whole}: check that nothing tears, then update ACROSS in model-line-widen.mjs`);
  console.log(`aisle +${by} m: ${log.north} parts north of z ${cut} moved, ${log.stretched.length} stretched, ${log.whole.length} things across it in one piece (${log.whole.filter((w) => w.moved).length} moved)`);
  return log;
}

function selfCheck() {
  const box = (g, mat, z0, z1, x = 0, y = 0) => ({ g, mat: { name: mat }, pos: Float32Array.from([x, y, z0, x + 1, y + 1, z0, x, y, z1, x + 1, y + 1, z1]), I: Uint32Array.from([0, 1, 2, 1, 3, 2]) });
  const loose = (r) => [{ idx: [...r.I], lo: [0, 1, 2].map((c) => Math.min(...[0, 1, 2, 3].map((v) => r.pos[v * 3 + c]))), hi: [0, 1, 2].map((c) => Math.max(...[0, 1, 2, 3].map((v) => r.pos[v * 3 + c]))) }];
  const { cut, by } = WIDEN;
  const raw = [box("a", "south", cut - 3, cut - 1), box("a", "north", cut + 1, cut + 2, 9), box("a", "long", cut - 5, cut + 5, 20), box("walls", "short wall", cut - 1, cut + 1, 30), box("a", "bench", cut - 1, cut + 2, 40), box("a", "cup on it", cut - 1, cut - 0.8, 40, 1), box("a", "stays", cut - 2, cut + 1, 50), box("loto", "switch", cut - 2, cut - 1.9, 60)];
  const nc = { x: 60, z: cut + 1 + by, rotY: 0, sx: 1, sz: 1, b: [-1, 0, -2.5, 1, 1, 2.5] };
  widenRaw("", raw, loose, [nc], new Set(["loto"]));
  const want = { south: [-3, -1], north: [1 + by, 2 + by], long: [-5, 5 + by], "short wall": [-1, 1 + by], bench: [-1 + by, 2 + by], "cup on it": [-1 + by, -0.8 + by], stays: [-2, 1], switch: [-2 + by, -1.9 + by] };
  for (const r of raw) {
    const [p] = loose(r);
    want[r.mat.name].forEach((w, i) => {
      if (Math.abs((i ? p.hi : p.lo)[2] - cut - w) > 1e-4) throw new Error(`${r.mat.name}: ${p.lo[2] - cut}..${p.hi[2] - cut}, not ${want[r.mat.name]}`);
    });
  }
  if (machineShift({ ...nc, z: cut + 0.1 }) !== by || machineShift({ ...nc, z: cut - 0.1 }) !== 0) throw new Error("machineShift");
  console.log("ok");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) selfCheck();
