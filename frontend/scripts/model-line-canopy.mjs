// CANOPY button of the plant pages: the sheets get nodes of their own (area_canopy_*), pipes, signs and goods stay in their area.
import { looseParts } from "./model-line-edits.mjs";

const CLOTH = /^NEW_#(efece3|e8e4d9|f3f1ea)$/; // roof of model-line-coating.mjs
const CLEAR = /^NEW_#(e6eef2ff|fbfdfd)$/; // its curtains at both ends and their glints
const CANOPIES = [
  { area: "area_F5_north_store", node: "area_canopy_F5", mat: /^M_F5N_Tarp/, has: () => true, least: 10000 }, // STORE-WIP: roofs + hanging sides
  // STORE-OUTS · the low clear screen between its pallets (z -58.1..-55.5) is no canopy
  { area: "area_F4_store_outs", node: "area_canopy_F4", mat: CLOTH, has: (p) => p.lo[1] > 2.3 && p.lo[2] > -59.6, least: 12 },
  { area: "area_F4_store_outs", node: "area_canopy_F4", mat: CLEAR, has: (p) => p.lo[2] > -59.5 && p.hi[2] < -54.7 && (p.hi[2] < -59.2 || p.lo[2] > -55), least: 4 },
];

/** raw = pieces { g, pos, nor, I, mat } of extras.glb (near or far), after applyEdits() and before the simplifier · changed in place */
export function splitCanopies(raw) {
  for (const { area, node, mat, has, least } of CANOPIES) {
    let n = 0;
    for (const r of raw.filter((q) => q.g === area && mat.test(q.mat.name ?? ""))) {
      const [sheet, rest] = [[], []];
      for (const p of looseParts(r)) (has(p) ? sheet : rest).push(...p.idx);
      if (!sheet.length) continue;
      n += sheet.length / 3;
      r.I = Uint32Array.from(rest);
      // own vertices: the area must not keep those of the sheet, nor the other way round
      const at = (a) => a && Float32Array.from(sheet.flatMap((v) => [a[v * 3], a[v * 3 + 1], a[v * 3 + 2]]));
      raw.push({ ...r, g: node, pos: at(r.pos), nor: at(r.nor), I: Uint32Array.from(sheet, (_, i) => i) });
    }
    if (n < least) throw new Error(`canopy ${node} ${mat}: ${n} triangles (the plant file or the coating module changed: update model-line-canopy.mjs)`);
  }
}
