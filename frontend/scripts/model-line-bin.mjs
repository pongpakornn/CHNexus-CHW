// Green steel bin "CHR PRODUCTION B" full of parts, from นนท์'s photos 140 / 144 (2026-12-19).
//   The bin itself = steelBin() of model-line-zonem.mjs (the real one of the plant: 1.3 x 0.9 outside, inside 1.2 x 0.8, floor y 0.24, rim 0.78),
//   standing on its 4 black square feet (casters: false). Inside: 200 arc shaped sheets standing one behind the other in 3 rows along the long side,
//   the same look as GREEN BIN WITH SHEETS of ZONE B / the bins of ZONE M (arcSheets() of model-line-zonebc.mjs, copied here: zonebc / zonem belong to the plant).
//   Every face is wound to the outside: tools are drawn single sided (engine.ts farMat), a face wound inwards disappears.
//   binB(k, { x, z, rot, y, far, parts }) draws into kit `k` (rot = quarter turns in degrees, 0 / 180 = long side along x) and returns the top height.
//   binParts() = the same bin in the parts format of model-line-equip.mjs (front to +z, origin floor centre) for a toolbox tool.
import { props } from "./model-line-props.mjs";
import { steelBin } from "./model-line-zonem.mjs";

/** toolbox row fields (PLAN-model-line-flex2.md contract): bins pile up 4 high */
export const BIN_B_META = { kind: "bin", maxLevels: 4 };

const [SHEET, SHEET2, EDGE, HOLE, BED] = ["#b9bfc3", "#989fa4", "#d3d8da", "#5a6166", "#6a7175"];
/** 3 rows across the bin (w, centre height, shift along), sheets from u -0.54 over 1.08 m, outer radius at the front / back of one sheet, arc segments */
const ROWS = [[-0.262, 0.705, -0.02], [0, 0.735, 0.03], [0.262, 0.7, 0]];
const [START, LEN, R0, R1, SEG] = [-0.54, 1.08, 0.128, 0.118, 8];
const PER = (parts) => ROWS.map((_, r) => Math.floor(parts / 3) + (r < parts % 3 ? 1 : 0)); // 200 -> 67 67 66
const PITCH = LEN / Math.ceil(200 / 3);

export function binB(k, { x, z, rot = 0, y = 0, far = false, parts = 200 }) {
  const along = Math.round(rot / 90) % 2 ? "z" : "x";
  steelBin(k, far, x, z, { along, casters: false, discs: far && parts > 0, y }); // far: its "full" flat = one filled block
  if (far) return 0.78 + y;
  const { axes, face, solid } = props(k, far);
  const m = axes(x, z, along === "x" ? "+z" : "+x", y);
  const per = PER(Math.min(parts, 200));
  ROWS.forEach(([v, cy, o], r) => {
    const n = per[r];
    if (!n) return;
    const u0 = START + o;
    // arc of radius q at u, from one side (angle 0) over the top to the other side (angle pi)
    const arc = (u, q) => Array.from({ length: SEG + 1 }, (_, i) => [u, cy + q * Math.sin((i * Math.PI) / SEG), v + q * Math.cos((i * Math.PI) / SEG)]);
    // band between arc a (lower u) and arc b (higher u) wound to the outside, normal away from the row's axis
    const skin = (c, a, b) => { for (let i = 0; i < SEG; i++) face(c, m, [a[i], b[i], b[i + 1], a[i + 1]]); };
    // flat ring at one u between radius q0 and q1 (q0 > q1), facing -u (front = true) or +u
    const ring = (c, u, q0, q1, front) => { const [a, b] = [arc(u, q0), arc(u, q1)]; for (let i = 0; i < SEG; i++) face(c, m, front ? [a[i], a[i + 1], b[i + 1], b[i]] : [a[i], b[i], b[i + 1], a[i + 1]]); };
    for (let i = 0; i < n; i++) skin(i % 3 ? SHEET : SHEET2, arc(u0 + i * PITCH, R0), arc(u0 + (i + 1) * PITCH, R1));
    const u1 = u0 + n * PITCH;
    ring(EDGE, u0, R0, 0.095, true); // the open ends: edge of the first / last sheet, dark behind it
    ring(HOLE, u0, 0.095, 0.001, true);
    ring(EDGE, u1, R1, 0.095, false);
    ring(HOLE, u1, 0.095, 0.001, false);
    solid(BED, m, u0, u1, cy - 0.3, cy, v - 0.125, v + 0.125, "FKLR"); // what the sheets stand in: no light through below the arcs
  });
  return 0.78 + y;
}

/** toolbox model ({ colour: [[x, y, z] x 3 or 4] }), origin floor centre, front (long side) to +z */
export function binParts(parts = 200) {
  const out = {};
  const add = (c, list) => (out[c] ??= []).push(list);
  binB({ quad: add, tri: add, wire: () => {}, box: () => {} }, { x: 0, z: 0, parts });
  return out;
}

// self-check: node scripts/model-line-bin.mjs -> tris, exactly 200 sheets, every sheet face wound to the outside
if (process.argv[1]?.endsWith("model-line-bin.mjs")) {
  const p = binParts();
  const sheets = [SHEET, SHEET2].reduce((s, c) => s + p[c].length, 0) / SEG;
  if (sheets !== 200 || PER(200).join() !== "67,67,66") throw new Error(`bin B must hold 200 sheets, has ${sheets}`);
  for (const c of [SHEET, SHEET2]) for (const [a, b, d] of p[c]) {
    const [u, w] = [b.map((q, i) => q - a[i]), d.map((q, i) => q - a[i])];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const row = ROWS.reduce((best, r) => (Math.abs(r[0] - a[2]) < Math.abs(best[0] - a[2]) ? r : best)); // nearest row centre (w = z here)
    if (n[1] * (a[1] - row[1]) + n[2] * (a[2] - row[0]) <= 0) throw new Error("a sheet face points into its row: it would vanish (single sided)");
  }
  const tris = Object.values(p).reduce((s, l) => s + l.reduce((t, q) => t + q.length - 2, 0), 0);
  console.log(`bin B ${tris} tris, 200 sheets in 3 rows, outward faces ok`);
}
