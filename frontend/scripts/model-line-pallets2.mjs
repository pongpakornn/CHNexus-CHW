// Steel pallets + floor STOP mark of the MODEL LINE toolbox (นนท์'s photos 158, 160, 164, 2026-12-20): frame pallet for round blanks (2 stacks / empty),
//   cage pallet (pressed parts / empty), white STOP + feet + pointing hands. Pallets stack 2 high: the next one stands on the post tops (= stack).
//   Parts in the format of model-line-equip.mjs ({ colour: [box [x0, y0, z0, x1, y1, z1] | face [[x, y, z] x 3..n]] }), metres, Y up, origin = floor centre, front = +Z.
//   pallet2Tools() = rows for TOOLS of model-line-equip.mjs: [file, name, th, parts, stack, meta].
import { stopMark } from "./model-line-aisle.mjs";

const [FRAME, PLATE, BLANK, BLANK_LINE, BLANK_TOP] = ["#2f4954", "#1d2a30", "#9aa0a5", "#6c7278", "#b9bec2"];
const [CAGE, CAGE_EMPTY, PART, PART_TOP, FLANGE] = ["#3e5247", "#384b50", "#a9afb3", "#c4c9cc", "#8e9498"];

function kit() {
  const parts = {};
  const box = (c, x0, x1, y0, y1, z0, z1) => (parts[c] ??= []).push([x0, y0, z0, x1, y1, z1]);
  const face = (c, pts) => (parts[c] ??= []).push(pts);
  return { parts, box, face };
}

/** square-tube pallet frame W x D: corner posts up to `post`, rail bands (y0, y1) round the sides, short feet on plates under the posts · returns the kit */
function steelFrame(k, c, W, D, post, bands, t = 0.06) {
  const [a, b, r] = [W / 2, D / 2, 0.05];
  for (const x of [-a, a - t]) for (const z of [-b, b - t]) {
    k.box(c, x, x + t, 0.015, post, z, z + t);
    k.box(PLATE, x - 0.02, x + t + 0.02, 0, 0.015, z - 0.02, z + t + 0.02);
  }
  for (const [y0, y1] of bands) {
    for (const z of [-b + 0.005, b - r - 0.005]) k.box(c, -a + t, a - t, y0, y1, z, z + r); // front and back
    for (const x of [-a + 0.005, a - r - 0.005]) k.box(c, x, x + r, y0, y1, -b + t, b - t); // ends
  }
}

/** one stack of round blanks: 16-sided drum, thin darker lines between the sheets, light top */
function blanks(k, cx, cz, r, y0, y1) {
  const n = 16;
  const at = (i, y) => [cx + r * Math.cos((i * 2 * Math.PI) / n), y, cz - r * Math.sin((i * 2 * Math.PI) / n)]; // z = -sin: faces point outward
  for (let y = y0, j = 0; y < y1 - 1e-6; j++) {
    const top = Math.min(y1, y + (j % 2 ? 0.006 : 0.034));
    for (let i = 0; i < n; i++) k.face(j % 2 ? BLANK_LINE : BLANK, [at(i, y), at(i + 1, y), at(i + 1, top), at(i, top)]);
    y = top;
  }
  k.face(BLANK_TOP, Array.from({ length: n }, (_, i) => at(i, y1)));
}

/** dark steel frame pallet for round blanks (photo 158): 1.2 x 0.66, two bays, top rail at 0.82 = where the feet of the next frame stand · full = 2 stacks of blanks */
export function blankFrame(full = true) {
  const k = kit();
  const [a, b, H] = [0.6, 0.33, 0.82];
  steelFrame(k, FRAME, 1.2, 0.66, H, [[0.12, 0.17], [H - 0.05, H]]);
  for (const z of [-b, b - 0.05]) k.box(FRAME, -0.025, 0.025, 0.17, H - 0.05, z, z + 0.05); // middle posts
  for (const y of [0.12, H - 0.05]) k.box(FRAME, -0.025, 0.025, y, y + 0.05, -b + 0.06, b - 0.06); // middle cross bars
  for (const z of [-0.17, 0.12]) k.box(FRAME, -a + 0.055, a - 0.055, 0.12, 0.17, z, z + 0.05); // bars the blanks stand on
  if (full) for (const x of [-0.29, 0.29]) blanks(k, x, 0, 0.255, 0.17, 0.74);
  return k.parts;
}

/** pressed steel part as in photo 160: flange plate, raised body, flat top */
function pressedPart(k, x, y, z) {
  k.box(FLANGE, x - 0.165, x + 0.165, y, y + 0.012, z - 0.2, z + 0.2);
  k.box(PART, x - 0.135, x + 0.135, y + 0.012, y + 0.1, z - 0.17, z + 0.17);
  k.box(PART_TOP, x - 0.105, x + 0.105, y + 0.1, y + 0.12, z - 0.13, z + 0.13);
}

/** steel cage pallet 1.2 x 1.0 (photo 160): rails at the foot, the middle and the top, posts 5 cm above the top rail = where the next cage stands · full = 3 x 2 x 5 pressed parts */
export function cagePallet(full = true) {
  const k = kit();
  const c = full ? CAGE : CAGE_EMPTY;
  const [a, b, POST] = [0.6, 0.5, 0.96];
  steelFrame(k, c, 1.2, 1.0, POST, [[0.13, 0.19], [0.48, 0.52], [0.86, 0.91]]);
  const bar = 0.035;
  for (const x of [-0.3, 0, 0.3]) for (const z of [-b + 0.008, b - bar - 0.008]) k.box(c, x - bar / 2, x + bar / 2, 0.19, 0.86, z, z + bar); // front / back verticals
  for (const z of [-0.17, 0.17]) for (const x of [-a + 0.008, a - bar - 0.008]) k.box(c, x, x + bar, 0.19, 0.86, z - bar / 2, z + bar / 2); // end verticals
  for (const z of [-0.3, 0, 0.3]) k.box(c, -a + 0.055, a - 0.055, 0.14, 0.19, z - 0.025, z + 0.025); // floor slats
  if (full) for (let l = 0; l < 5; l++) for (const x of [-0.36, 0, 0.36]) for (const z of [-0.22, 0.22]) pressedPart(k, x, 0.19 + l * 0.13, z);
  return k.parts;
}

/** white floor marking: STOP, two feet, hands 1 right / 2 left / 3 ahead (photo 164, same drawing as the plant's marks) · reader walks in from the front (+Z), 1.06 x 1.25 */
export function stopMarkTool() {
  const k = kit();
  stopMark({ tri: k.face }, (u, v) => [u, 0.62 - v], 0.004, 0.008, "#148a3a");
  return k.parts;
}

/** rows for TOOLS of model-line-equip.mjs: [file, name, th, parts, stack, meta] */
export function pallet2Tools() {
  return [
    ["EQ_BlankFrame.glb", "BLANK FRAME", "แร็คเหล็กวางแผ่นเหล็กกลม (BLANK) 2 ตั้ง 1.2 × 0.66 เมตร ซ้อนได้ 2 ชั้น", blankFrame(), 0.82, { kind: "pallet", maxLevels: 2 }],
    ["EQ_BlankFrameEmpty.glb", "BLANK FRAME EMPTY", "แร็คเหล็กวางแผ่นเหล็กกลม (เปล่า) 1.2 × 0.66 เมตร ซ้อนได้ 2 ชั้น", blankFrame(false), 0.82, { kind: "pallet", maxLevels: 2 }],
    ["EQ_CagePallet.glb", "CAGE PALLET", "พาเลทกรงเหล็ก 1.2 × 1.0 เมตร มีชิ้นงานเหล็กปั๊ม ซ้อนได้ 2 ชั้น", cagePallet(), 0.96, { kind: "pallet", maxLevels: 2 }],
    ["EQ_CagePalletEmpty.glb", "CAGE PALLET EMPTY", "พาเลทกรงเหล็ก 1.2 × 1.0 เมตร (เปล่า) ซ้อนได้ 2 ชั้น", cagePallet(false), 0.96, { kind: "pallet", maxLevels: 2 }],
    ["EQ_StopMark.glb", "STOP MARK", "เครื่องหมายพื้นสีขาว STOP + รอยเท้า + มือชี้ 1 2 3", stopMarkTool(), undefined, {}],
  ];
}
