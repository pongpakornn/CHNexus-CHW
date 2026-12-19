// Rack and pallet tools of the MODEL LINE toolbox (นนท์'s photos 151-156, 2026-12-19): pipe rail span, empty plate slide, empty NBT pallet,
//   wooden tote pallet, shelf rack, roller conveyor, white wire rack on castors. Same look as the plant props they come from
//   (PIPE RAIL SOUTH = kaizen fence, PLATE SLIDE = zonekm, NBT PALLET 136 = zonek/zonekm nbt(), TOTE PALLET = props pallet "wood").
//   Every builder returns parts in the format of model-line-equip.mjs ({ colour: [box [x0, y0, z0, x1, y1, z1] | face [[x, y, z] x 3..n]] }),
//   metres, Y up, origin = floor centre, front = +Z. Colours are "#rrggbb", except the key "label" (see nbtPallet).
//   rackTools() = rows for TOOLS of model-line-equip.mjs: [file, name, th, parts, stack, meta] (meta = kind / maxLevels / decks / label of PLAN-model-line-flex2.md).
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";

const ROLL = "#dfe2e4";
const [BLUE, NAVY, SHOE, PAINT] = ["#1c4f8f", "#143a6b", "#6b4a35", "#d7dde2"];
const [GREY, DARK, WHITE, DECK, RUBBER] = ["#6f777a", "#3f4548", "#eef0ee", "#a9afb3", "#24262a"];

/** kit of model-line-props.mjs that writes equip parts (props draws with quad / tri / box) */
function collect() {
  const parts = {};
  const add = (c, list) => (parts[c] ??= []).push(list);
  return { parts, quad: add, tri: add, box: (c, x0, x1, y0, y1, z0, z1) => add(c, [x0, y0, z0, x1, y1, z1]) };
}

/** one cream pipe-rail panel along X as in PIPE RAIL SOUTH: posts 1 m high at both ends, rails at 0.5 / 0.95, short post in the middle, black joints */
export function pipeRailSpan(len = 1.17) {
  const k = collect();
  const P = props(k, false);
  const at = (t, y) => [-len / 2 + len * t, y, 0];
  const e = 0.04 / len;
  for (const t of [e, 1 - e]) P.pipe(at(t, 0), at(t, 1), 0.015);
  for (const y of [0.5, 0.95]) P.pipe(at(0, y), at(1, y), 0.015);
  P.pipe(at(0.5, 0.5), at(0.5, 0.95), 0.015);
  for (const y of [0.5, 0.95]) for (const t of [e, 0.5, 1 - e]) P.joint(...at(t, y));
  return k.parts;
}

/** brake-plate slide of cream pipes without plates (zonekm PLATE SLIDE): 0.48 wide, 1.7 long, high end at the back (-z) */
export function plateSlideEmpty() {
  const k = collect();
  const P = props(k, false);
  const [g0, g1, h0, h1] = [-0.24, 0.24, -0.85, 0.85];
  for (const x of [g0, g1]) {
    for (const [z, y] of [[h0, 0.98], [h1, 0.84]]) { P.pipe([x, 0, z], [x, y + 0.06, z]); P.joint(x, y, z); P.joint(x, 0.2, z); }
    P.pipe([x, 0.98, h0], [x, 0.84, h1]);
    P.pipe([x, 1.04, h0], [x, 0.9, h1]);
    P.pipe([x, 0.2, h0], [x, 0.2, h1]);
  }
  for (const z of [h0, h1]) P.pipe([g0, 0.2, z], [g1, 0.2, z]);
  for (let i = 0; i < 26; i++) { const [a, b] = [i / 26, (i + 0.55) / 26]; const at = (t, x) => [x, 0.97 - 0.14 * t, h0 + (h1 - h0) * t]; k.quad("#aeb3b5", [at(a, g0), at(b, g0), at(b, g1), at(a, g1)]); }
  return k.parts;
}

/** NBT label quad: where "No.<n>" is painted on the front · corners bottom-left, bottom-right, top-right, top-left seen from the front = UV (0,0) (1,0) (1,1) (0,1) */
export const NBT_LABEL = { u0: -0.61, u1: -0.23, y0: 0.235, y1: 0.335, z: 0.494 };
/** empty blue steel pallet "NBT 4x4" as NBT PALLET 136 (photo 154): 1.36 x 0.98, closed sides, painted NBT / 4x4, number on the mesh "label" (white, drawn by the engine) */
export function nbtPallet() {
  const k = collect();
  const [x0, x1, z0, z1, deck, high] = [-0.68, 0.68, -0.49, 0.49, 0.27, 0.66];
  for (const a of [x0, x1 - 0.05]) for (const b of [z0, z1 - 0.05]) {
    k.box(NAVY, a, a + 0.05, 0.05, high + 0.09, b, b + 0.05);
    k.box(SHOE, a - 0.02, a + 0.07, 0, 0.06, b - 0.02, b + 0.07);
  }
  k.box(NAVY, x0 + 0.02, x1 - 0.02, deck - 0.05, deck, z0 + 0.02, z1 - 0.02);
  for (const [b0, b1] of [[z1 - 0.035, z1 - 0.005], [z0 + 0.005, z0 + 0.035]]) k.box(BLUE, x0 + 0.05, x1 - 0.05, deck - 0.07, high, b0, b1);
  for (const a of [x0 + 0.005, x1 - 0.035]) k.box(BLUE, a, a + 0.03, deck - 0.07, high, z0 + 0.05, z1 - 0.05);
  for (const a of [-0.2, 0.17]) k.box(NAVY, a, a + 0.03, 0.08, deck - 0.07, z1 - 0.06, z1 - 0.03); // fork guides
  for (const [str, size, v] of [["NBT", 0.085, 0.27], ["4x4", 0.07, 0.15]]) for (const t of letters(str, size)) k.tri(PAINT, t.map(([u, w]) => [-0.42 + u, deck - 0.04 + v + w, z1 + 0.003]));
  for (const [a, w] of [[-0.22, 0.09], [0.44, 0.14]]) k.box("#e9e6d2", a, a + w, high - 0.1, high - 0.03, z1 - 0.005, z1 + 0.003);
  for (const [a, b, w] of [[-0.05, 0.2, 0.22], [0.2, 0.12, 0.3], [0.02, 0.07, 0.15]]) k.box("#b9c3cc", a, a + w, deck + b, deck + b + 0.008, z1 - 0.005, z1 + 0.001); // scratches
  const { u0, u1, y0, y1, z } = NBT_LABEL;
  k.quad("label", [[u0, y0, z], [u1, y0, z], [u1, y1, z], [u0, y1, z]]);
  return k.parts;
}

/** wooden tote pallet without boxes (photo 155, TOTE PALLET): 1.2 x 1.0, top 0.13 = props pallet "wood" */
export function woodPallet(w = 1.2, d = 1.0) {
  const k = collect();
  props(k, false).pallet(0, 0, { w, d, kind: "wood" });
  return k.parts;
}

/** steel shelf (photo 155/156): white posts, grey decks at the heights `levels` (deck tops), crossed wires at the back */
export function shelfRack(W = 1.5, D = 0.6, levels = [0.12, 0.52, 0.92]) {
  const k = collect();
  const P = props(k, false);
  const [a, b, t] = [W / 2, D / 2, 0.035];
  const top = levels.at(-1);
  for (const x of [-a, a - t]) for (const z of [-b, b - t]) {
    k.box(WHITE, x, x + t, 0.015, top, z, z + t);
    k.box(RUBBER, x - 0.005, x + t + 0.005, 0, 0.015, z - 0.005, z + t + 0.005);
  }
  for (const y of levels) {
    k.box(DECK, -a + 0.005, a - 0.005, y - 0.02, y, -b + 0.005, b - 0.005);
    for (const z of [-b, b - 0.02]) k.box(WHITE, -a, a, y - 0.06, y - 0.02, z, z + 0.02); // beams under the deck, front and back
  }
  for (const s of [-1, 1]) P.pipe([-s * (a - 0.02), levels[0], -b + 0.01], [s * (a - 0.02), top - 0.06, -b + 0.01], 0.005, WHITE);
  return k.parts;
}

/** roller conveyor section (photo 156): rollers across a grey channel frame, legs with a brace, top of the rollers at `top` */
export function rollerConveyor(L = 2.4, W = 0.6, top = 0.55) {
  const k = collect();
  const P = props(k, false);
  const [a, b, r] = [W / 2, L / 2, 0.022];
  for (const s of [-1, 1]) {
    k.box(GREY, s * a - (s > 0 ? 0 : 0.04), s * a + (s > 0 ? 0.04 : 0), top - 0.1, top - 0.01, -b, b);
    k.box(DARK, s * a - (s > 0 ? 0 : 0.005), s * a + (s > 0 ? 0.005 : 0), top - 0.09, top - 0.02, -b, b); // shadow of the channel inside
  }
  for (let z = -b + 0.05; z < b - 0.03; z += 0.09) P.pipe([-a, top - r, z], [a, top - r, z], r, "#b4bbc0");
  const legs = L > 2 ? [-b + 0.1, 0, b - 0.1] : [-b + 0.1, b - 0.1];
  for (const z of legs) {
    for (const s of [-1, 1]) {
      const x = s * (a + 0.02);
      k.box(GREY, x - 0.02, x + 0.02, 0.015, top - 0.1, z - 0.02, z + 0.02);
      k.box(RUBBER, x - 0.035, x + 0.035, 0, 0.015, z - 0.035, z + 0.035);
    }
    k.box(GREY, -a, a, 0.14, 0.17, z - 0.015, z + 0.015);
  }
  return k.parts;
}

/** swivel castor under (x, z): plate, fork, wheel of radius r across x · top of the plate at 0.12 */
function castor(k, x, z, r = 0.04) {
  k.box(DARK, x - 0.045, x + 0.045, 0.105, 0.12, z - 0.035, z + 0.035);
  k.box(GREY, x - 0.02, x + 0.02, 0.09, 0.105, z - 0.02, z + 0.02);
  for (const s of [-1, 1]) k.box(GREY, x + s * 0.02 - 0.003, x + s * 0.02 + 0.003, r, 0.09, z - 0.012, z + 0.012);
  const n = 8;
  const at = (i, u) => [x + u, r + r * Math.sin((i * 2 * Math.PI) / n), z + 0.01 + r * Math.cos((i * 2 * Math.PI) / n)];
  for (let i = 0; i < n; i++) k.quad(RUBBER, [at(i, -0.015), at(i, 0.015), at(i + 1, 0.015), at(i + 1, -0.015)]);
  for (const u of [-0.015, 0.015]) k.quad("#55514c", Array.from({ length: n }, (_, i) => at(u > 0 ? n - i : i, u)));
}

/** white wire rack on castors (photo 151, castors like ROLLER RACK 1L): grey bed with `lanes` roller lanes front to back, thin white cage above · bed = top of the rollers */
export function wireRackCastor(L = 2.4, W = 1.2, lanes = 4, bed = 0.3, h = 1.35) {
  const k = collect();
  const P = props(k, false);
  const m = P.axes(0, 0, "+z");
  const [a, b, lane] = [W / 2, L / 2, W / lanes];
  // bed frame: side channels, end and middle beams
  for (const s of [-1, 1]) k.box(GREY, s > 0 ? a - 0.04 : -a, s > 0 ? a : -a + 0.04, bed - 0.08, bed - 0.01, -b, b);
  for (const z of [-b, 0, b - 0.04]) k.box(GREY, -a, a, bed - 0.08, bed - 0.03, z, z + 0.04);
  // lanes: two wheel tracks each, rollers seen from above as two slopes (props lanes())
  for (let i = 0; i < lanes; i++) {
    const mid = -a + (i + 0.5) * lane;
    for (const e of [-1, 1]) {
      const u = mid + e * lane * 0.26;
      P.solid(DARK, m, u - 0.03, u + 0.03, bed - 0.05, bed - 0.022, -b + 0.04, b - 0.04, "LRT");
      for (let v = -b + 0.07; v < b - 0.06; v += 0.1) {
        const [lo, hi, f, k2] = [bed - 0.017, bed, v + 0.021, v - 0.021];
        P.face(ROLL, m, [[u - 0.022, lo, f], [u + 0.022, lo, f], [u + 0.022, hi, v], [u - 0.022, hi, v]]); // slope to the front
        P.face(ROLL, m, [[u + 0.022, lo, k2], [u - 0.022, lo, k2], [u - 0.022, hi, v], [u + 0.022, hi, v]]); // slope to the back
      }
    }
  }
  // short legs on the castors, at the corners and the middle of the long sides
  for (const s of [-1, 1]) for (const z of [-b + 0.04, 0, b - 0.04]) {
    const x = s * (a - 0.04);
    k.box(GREY, x - 0.02, x + 0.02, 0.12, bed - 0.08, z - 0.02, z + 0.02);
    castor(k, x, z);
  }
  // white wire cage: posts, rails round the top and half way, one bar across the middle
  const wire = (p, q) => P.pipe(p, q, 0.007, WHITE);
  for (const s of [-1, 1]) for (const z of [-b + 0.02, 0, b - 0.02]) wire([s * (a - 0.02), bed - 0.01, z], [s * (a - 0.02), h, z]);
  for (const y of [bed + 0.55, h]) {
    for (const s of [-1, 1]) wire([s * (a - 0.02), y, -b + 0.02], [s * (a - 0.02), y, b - 0.02]);
    for (const z of [-b + 0.02, b - 0.02]) wire([-a + 0.02, y, z], [a - 0.02, y, z]);
  }
  wire([-a + 0.02, h, 0], [a - 0.02, h, 0]);
  return k.parts;
}

/** rows for TOOLS of model-line-equip.mjs: [file, name, th, parts, stack, meta] */
export function rackTools() {
  return [
    ["EQ_PipeRailSpan.glb", "PIPE RAIL SPAN", "ราวท่อครีม 1 ช่วง ยาว 1.17 เมตร ต่อกันเป็นแนวได้", pipeRailSpan(), undefined, { kind: "fence" }],
    ["EQ_PlateSlideEmpty.glb", "PLATE SLIDE EMPTY", "รางวางจานเบรกท่อครีม (เปล่า)", plateSlideEmpty(), undefined, {}],
    ["EQ_NbtPalletEmpty.glb", "NBT PALLET EMPTY", "พาเลทเหล็กน้ำเงิน NBT 4x4 (เปล่า) ใส่เลขพาเลทได้ วางซ้อนได้ 2 ชั้น", nbtPallet(), 0.75, { kind: "nbt", maxLevels: 2, decks: [0.27], label: "number" }],
    ["EQ_WoodPallet.glb", "WOOD PALLET", "พาเลทไม้ 1.2 × 1.0 เมตร วางกล่องได้ ซ้อนได้ 4 ชั้น", woodPallet(), 0.13, { kind: "pallet", maxLevels: 4, decks: [0.13] }],
    ["EQ_ShelfRack.glb", "SHELF RACK", "ชั้นวางเหล็ก 3 ชั้น 1.5 × 0.6 เมตร วางกล่องได้ทุกชั้น", shelfRack(), undefined, { kind: "rack", decks: [0.12, 0.52, 0.92] }],
    ["EQ_RollerConveyor.glb", "ROLLER CONVEYOR", "รางลูกกลิ้ง ยาว 2.4 เมตร วางกล่องได้", rollerConveyor(), undefined, { kind: "rack", decks: [0.55] }],
    ["EQ_WireRackCastor.glb", "WIRE RACK CASTOR", "ชั้นลูกกลิ้งโครงลวดขาว มีล้อ 4 แถว วางกล่องได้", wireRackCastor(), undefined, { kind: "rack", decks: [0.3] }],
  ];
}
