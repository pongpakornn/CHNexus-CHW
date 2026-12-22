// STOP, two feet and the hands 1 right, 2 left, 3 ahead before every crossing of the blue walkways and of the green lanes · from นนท์'s photo 87 (2026-12-17)
//   NEW coordinates (+X west, +Z north): the main aisle is already 4.5 m wider. Everything goes into floor_point_calls (depth offset of painted floors, see model-line-aisle.mjs).
import { kit } from "./model-line-edits.mjs";
import { stopMark } from "./model-line-aisle.mjs";

const [BLUE, GREEN] = ["#397fc5", "#148a3a"]; // digits = the floor showing through
const EDGE = "#f9e759"; // edge lines of the plant file
const B = 0.61; // width of the blue walkways
const DIR = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }; // way the reader walks
const TH = (i) => `เครื่องหมาย STOP ชี้นิ้ว จุดที่ ${i + 1}`;

/** [x, z of the edge of the crossing on the middle of the arm, way the reader walks, width of the arm, free floor before the edge = 0.5]
 *  APPEND ONLY: the place in this list is the number of the prop FX-STOP-n (saved layouts use it) */
const ARMS = [
  // main walkway z -8.415: both sides of every zebra
  ...[[17.66, 18.81, 16.37], [37.86, 42.61], [53.65, 54.8], [64.02, 65.17], [81.19, 83.24], [99.3, 103.15], [120.43, 122.48], [135.09, 136.24], [163.3, 166.8], [171.14, 172.29], [237.31, 238.46]]
    .flatMap(([a, b, from = a]) => [[from, -8.415, "W", B], [b, -8.415, "E", B, b === 83.24 ? 0.15 : 0.5]]),
  [11.75, -8.415, "W", B], [12.2, -8.415, "E", B], [85.15, -8.415, "W", B, 0.15], [85.75, -8.415, "E", B], [244.2, -8.415, "W", B],
  // lanes that come to it from the north
  [10.6, -8.02, "S", 2.2], [18.24, -8.02, "S", 1], [40.2, -8.02, "S", 2], [54.23, -8.02, "S", 1], [64.6, -8.02, "S", 1], [82.2, -8.02, "S", 2], [101.2, -8.02, "S", 2], [121.5, -8.02, "S", 1.5], [135.67, -8.02, "S", 1, 0.85], // behind the door
  [164.7, -8.02, "S", 2], [166.5, -8.11, "S", B], [237.9, -8.02, "S", 0.8], [245.65, -8.02, "S", 2],
  [112, -8.02, "S", 1], [115.15, -8.02, "S", 0.9], [117.3, -8.02, "S", 0.4], // between the racks of STORE-WIP
  // mouths of the cross aisles on the other side of the main aisle (C | B and J | K have theirs in model-line-aisle.mjs)
  [11.75, -17.35, "N", 1], // before its zebra
  ...[[16.65, 1], [33.45, 1], [43, 1.3], [73.5, 0.65], [83.7, 2], [85.45, B], [90.65, 1], [102, 1.4], [113, 1.4], [171.75, 1], [178.1, 0.6], [193.7, 0.6], [202.9, 2], [225.85, 0.65], [237.65, 1], [247.4, B]].map(([x, w]) => [x, -16.2, "N", w]),
  // walkway x 85.45: zebra to the west room aisle, two cross aisles
  [85.45, -46.65, "N", B], [85.45, -45.95, "S", B], [82.2, -46.3, "W", B], [83.7, -46.65, "N", 2], [83.7, -45.95, "S", 2],
  [85.45, -39.55, "N", B, 2.3], [85.45, -38.4, "S", B], [85.85, -38.97, "E", 1], [85.45, -57.8, "S", B], [85.85, -58.45, "E", 1.1],
  // walkways z -47.4 and -46.3 in the south of F1 - F3
  [18.4, -47.43, "E", B], [38.5, -47.43, "W", B], [42, -46.3, "E", B], [16.65, -47.8, "N", 1], [16.65, -41.3, "S", 1], [33.45, -44.1, "S", 1], [43, -43, "S", 1.3], [73.7, -43, "S", 0.9], [78.2, -43, "S", 1.4],
  // walkway z -47.4 in F7, F8
  [166.2, -47.4, "E", B], [183.45, -47.4, "W", B], [184.6, -47.4, "E", B], [189, -47.4, "W", B], [189.8, -47.4, "E", B], [201.05, -47.4, "W", B],
  [165.2, -47.75, "N", 1.8], [165.2, -44.1, "S", 1.8], [184.03, -47.8, "N", 1], [189.4, -47.8, "N", 0.65], [202.9, -47.75, "N", 2], [202.9, -44.1, "S", 2], [171.7, -44.1, "S", 1], [178.1, -44.1, "S", 0.6], [189.4, -44.1, "S", 0.65],
  // walkway x 247.4 and the one along the south wall of F9
  [247.4, -8.75, "N", B], [247.4, -8.08, "S", B], [247.4, -58.5, "S", B], [244.2, -59.2, "W", B], [245.65, -58.85, "S", 2], [247.8, -58.95, "E", 0.8], [237.65, -56, "S", 1],
  // green strip of the PRESS 1 aisle (floor of model-line-press1*.mjs)
  [59.98, -16.2, "N", 0.75], [59.98, -45.5, "S", 0.75],
  // green lanes: where the plant file had its marks, moved clear of fences and walls (the one at 178.1, -25.9 lay inside a room) · [x, z of the middle of the mark, way, width of the lane]
  ...[
    [5.45, -43.15, "W", 2], [9.19, -43.15, "E", 2], [7.15, -45.9, "N", 1],
    [113, -45.64, "N", 1.4], [113, -41.26, "S", 1.4], [114.75, -43.45, "E", 1.3], [117.56, -43.45, "W", 1.3], [121.91, -43.27, "W", 0.9], [126.99, -43.45, "E", 1.3], [124.45, -45.1, "N", 2], [124.1, -41.8, "S", 1.3],
    [124.1, -31.94, "N", 1.3], [124.1, -28.06, "S", 1.3], [121.45, -30, "W", 0.6],
    [165.25, -41.44, "N", 2], [167.25, -39.4, "E", 1], [170.25, -39.4, "W", 1], [171.75, -41.44, "N", 1], [171.75, -37.36, "S", 1], [171.75, -25.91, "N", 1], [171.75, -21.92, "S", 1], [173.25, -23.91, "E", 0.9],
    [176.78, -34.85, "W", 0.9], [176.78, -28.91, "W", 0.9], [176.78, -24.95, "W", 0.9], [178.11, -36.84, "N", 0.65], [178.11, -32.86, "S", 0.65], [178.11, -30.91, "N", 0.65], [178.11, -21.92, "S", 0.65],
    [193.68, -27.56, "N", 0.6], [193.68, -23.88, "S", 0.6], [193.68, -23.13, "N", 0.6], [193.68, -18.25, "S", 0.6], [194.99, -25.72, "E", 0.6], [194.99, -20.09, "E", 0.6], [200.15, -25.72, "W", 0.6], [200.15, -20.09, "W", 0.6], [200.15, -59.36, "W", 0.6],
    [202.9, -57.49, "S", 2], [202.9, -27.56, "N", 2], [202.9, -23.88, "S", 2], [202.9, -21.93, "N", 2], [202.9, -18.65, "S", 2],
  ].map(([x, z, way, w]) => { const d = 0.5 + 0.625 * Math.min(1, w / 1.07); return [x + DIR[way][0] * d, z + DIR[way][1] * d, way, w]; }),
];

/** all 52 worn small STOP marks of the plant file (no feet, 1 and 2 the other way round) · entry for DROP in model-line-edits.mjs */
export const DROP_STOP = [{ area: "floor_point_calls", mat: /^M_F4P_g_floor_paint_white_worn$/, n: 733, box: [0, 260, -62, 0] }];

/** letters of bars like the stencil in the photo: a fifth of the triangles of real ones · [u0, v0, u1, v1], 0.62 wide, 1 high */
const BARS = {
  S: [[0, 0, 0.62, 0.2], [0.42, 0.2, 0.62, 0.4], [0, 0.4, 0.62, 0.6], [0, 0.6, 0.2, 0.8], [0, 0.8, 0.62, 1]],
  T: [[0, 0.8, 0.62, 1], [0.21, 0, 0.41, 0.8]],
  O: [[0, 0, 0.2, 1], [0.42, 0, 0.62, 1], [0.2, 0, 0.42, 0.2], [0.2, 0.8, 0.42, 1]],
  P: [[0, 0, 0.2, 1], [0.2, 0.8, 0.62, 1], [0.42, 0.6, 0.62, 0.8], [0.2, 0.4, 0.62, 0.6]],
  1: [[0.21, 0, 0.41, 1]],
  2: [[0, 0, 0.62, 0.2], [0, 0.2, 0.2, 0.4], [0, 0.4, 0.62, 0.6], [0.42, 0.6, 0.62, 0.8], [0, 0.8, 0.62, 1]],
  3: [[0.42, 0, 0.62, 1], [0, 0, 0.42, 0.2], [0.1, 0.4, 0.42, 0.6], [0, 0.8, 0.42, 1]],
};
function bars(str, size) {
  const x0 = -(str.length * 0.82 - 0.2) / 2;
  return [...str].flatMap((ch, i) => BARS[ch].map(([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]].map(([u, v]) => [(x0 + i * 0.82 + u) * size, v * size])));
}

/** one mark: at(u, v) = floor point u right and v ahead of the reader, box = its floor print */
const MARKS = ARMS.map(([x, z, way, width, gap = 0.5]) => {
  const [fx, fz] = DIR[way];
  const s = Math.min(1, width / 1.07); // hands reach from edge to edge
  const back = gap + 1.25 * s; // foot of the letters, measured from the crossing
  const at = (u, v) => [x - fx * back - fz * u * s + fx * v * s, z - fz * back + fx * u * s + fz * v * s];
  const [a, b] = [at(-0.535, 0), at(0.535, 1.25)];
  return { at, ink: width === B ? BLUE : GREEN, box: [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])] };
});
/** every mark can be moved in LAYOUT (model-line-move.mjs): paint on the fixed node floor_point_calls, taken by name (area) */
export const MOVE = MARKS.map(({ box }, i) => ({ id: `FX-STOP-${i + 1}`, name: `STOP MARK ${i + 1}`, th: TH(i), area: "floor_point_calls", box: [box[0] - 0.02, box[1] + 0.02, box[2] - 0.02, box[3] + 0.02], y: [0, 0.07] }));

export function stops(far) {
  if (far) return []; // half a metre of paint: not one pixel in the overview
  const k = kit();
  const boxes = [];
  for (const { at, ink, box } of MARKS) {
    stopMark(k, at, 0.045, 0.05, ink, bars);
    const hit = boxes.find((q) => q[0] < box[1] && q[1] > box[0] && q[2] < box[3] && q[3] > box[2]);
    if (hit) throw new Error(`two STOP marks on top of each other: ${box} and ${hit}`);
    boxes.push(box);
  }
  // the two gate lanes north of the main walkway had no edge lines: cut corners as at the other lanes
  for (const [a, b] of [[37.86, 42.61], [99.3, 103.15]])
    for (const [x, d] of [[a, 0.5], [b, -0.5]]) {
      k.strip(EDGE, [x, -8.07], [x + d, -7.57], 0.1, 0.034);
      k.strip(EDGE, [x + d, -7.6], [x + d, -4.5], 0.1, 0.038);
    }

  const out = k.out("floor_point_calls", true);
  const tris = out.reduce((n, p) => n + p.I.length / 3, 0);
  if (tris > 17000) throw new Error(`STOP marks too heavy: ${tris} triangles`);
  return out;
}
