// Side of the press row PM-400-01 .. PM-800-01 (F3): yellow gates with die carts, controls on the press columns, rail strips in the aisle, rows of press dies · drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   One looks from the road to the north: left = high x (presses), right = low x. Road x RIGHT_X..LEFT_X stays free; crates and dies stand between the columns (x 60.54-60.98) and the gates (63.1), right of the road = model-line-press1-right.mjs. Nothing within 0.8 m of TC-340-02 and PM-200-18.
import { stopMark } from "./model-line-aisle.mjs";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

const [AMBER, AMBER2, MESH, WIRE] = ["#e89b14", "#c67f10", "#cf942880", "#b9801f"];
const [IRON, IRON2, IRON3, PIT, PLATE, PLATE2, WORN, BRASS, CAP] = ["#2e3032", "#3a3c3e", "#242628", "#131415", "#8d908e", "#a3a5a1", "#6f7271", "#b98a3c", "#d9b92a"];
const [WOOD, RAIL, RAILDARK, CREAM, CREAM2, INK, PAPER, BLUE, NAVY] = ["#cda66a", "#9aa09e", "#3f4543", "#d9d6c8", "#bfbcae", "#1c1e20", "#f1f3f0", "#2362b4", "#25407f"];
const [RED, YELLOW, GREEN] = ["#c9303a", "#efd02c", "#2f9d57"];
const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return s - Math.floor(s); };

/** one gate per press: side = x of the press wall + 14 mm (the open backs of the controls sit 6 mm in it), z = its front, carts = middle of the two die carts, mesh = z of the panel along the aisle, ctrl = z of the controls on the press */
const BAYS = [
  { name: "PM-400-01", side: 65.82, z: -41.95, carts: [-41.25, -40.1], mesh: [-40.75, -39.5], ctrl: -40.32 },
  { name: "PM-300-05", side: 65.345, z: -37.6, carts: [-36.9, -35.75], mesh: [-36.4, -35.1], ctrl: -37.05 },
  { name: "PM-300-06", side: 65.35, z: -30.7, carts: [-30.0, -28.9], mesh: [-29.6, -28.35], ctrl: -30.2 },
  { name: "PM-350-01", side: 64.98, z: -23.85, carts: [-23.15, -22.05], mesh: [-22.75, -21.6], ctrl: -23.5 },
  { name: "PM-800-01", side: 64.825, z: -20.4, carts: [-19.7, -18.6], mesh: [-19.2, -17.95], ctrl: -19.95 },
];
/** middle of the two orange lines of the road · right: the crates beside it just pass the ladder of PM-300-03 (x 56.74) */
export const [LEFT_X, RIGHT_X] = [60.42, 58.1];
const [SOUTH, NORTH] = [-45.85, -16.15]; // walkway, main aisle
const COLUMNS = [-42.5, -36, -30, -24, -18]; // x 60.54..60.98
const ORANGE = "#e0772a";
/** pot crates along the columns: z, length, frame, pots across x along, layers, pots upside down */
const CRATES = [
  [-41.42, 1.46, "wire", 3, 4, 3, 0.2], [-38.98, 1.4, "green", 3, 4, 2, 0], [-37.36, 1.46, "pale", 3, 4, 3, 1],
  [-35.06, 1.2, "green", 3, 3, 3, 0], [-28.94, 1.3, "green", 3, 3, 3, 0.1],
  [-22.94, 1.4, "green", 3, 4, 3, 0], [-21.38, 1.4, "wire", 3, 4, 2, 0.3], [-19.2, 1.4, "green", 3, 4, 3, 0],
];
/** stacks of dies before the gates: z, dies on top of each other, top plate */
const DIES = [[-41.3, 4, "grid"], [-40.14, 2, "slots"], [-38.98, 3, "grid"], [-37.82, 2, "boards"], [-36.66, 3, "slots"], [-35.3, 2, "grid"], [-28.9, 3, "grid"], [-22.8, 3, "slots"], [-21.6, 2, "grid"], [-19.4, 3, "grid"], [-18.2, 2, "slots"]];

/** things that can be moved (model-line-move.mjs) · number = place in the lists above: new things go to the END of a list, so the saved ids stay true */
export const MOVE = [
  ...CRATES.map(([z, d], i) => ({ id: `FX-P1L-CRATE-${i + 1}`, name: `POT CRATE ${i + 1}`, th: "ลังเหล็กใส่หม้อ", box: [60.5, 61.82, z - d / 2 - 0.04, z + d / 2 + 0.04] })),
  ...DIES.map(([z], i) => ({ id: `FX-P1L-DIE-${i + 1}`, name: `DIE STACK ${i + 1}`, th: "กองแม่พิมพ์", box: [61.8, 63.03, z - 0.56, z + 0.56] })),
  ...BAYS.flatMap((b) => b.carts.map((z, i) => ({ id: `FX-P1L-CART-${b.name.slice(3)}-${i + 1}`, name: `DIE CART ${b.name} ${i + 1}`, th: "รถรางแม่พิมพ์", box: [63.2, Math.min(64.7, b.side - 0.3), z - 0.47, z + 0.47], y: [0, 1.5] }))),
  ...BAYS.flatMap((b) => [
    { id: `FX-P1L-GATE-${b.name.slice(3)}`, name: `GATE ${b.name}`, th: "ประตูรั้วตาข่าย", box: [63.0, 63.18, b.mesh[0] - 0.05, b.mesh[1] + 0.05] },
    { id: `FX-P1L-FENCE-${b.name.slice(3)}`, name: `FENCE ${b.name}`, th: "รั้วตาข่ายข้างเครื่อง", box: [63.0, b.side - 0.2, b.z - 0.2, b.z + 0.2], y: [0, 2] },
  ]),
  { id: "FX-P1L-TIPPER", name: "TIPPER", th: "แท่นเอียงลัง", box: [60.5, 61.8, -40.68, -39.75] },
  { id: "FX-P1L-TUB-1", name: "STEEL TUB 1", th: "ถังเหล็กใส่ชิ้นงาน", box: [61.84, 62.62, -43.84, -42.7] },
  { id: "FX-P1L-TUB-2", name: "STEEL TUB 2", th: "ถังเหล็กใส่ชิ้นงาน", box: [61.13, 61.87, -43.84, -42.7] },
  { id: "FX-P1L-TUB-3", name: "STEEL TUB LOW", th: "ถังเหล็กเตี้ย", box: [61.16, 62.54, -44.76, -43.8] },
  { id: "FX-P1L-PALLET-TRUCK", name: "PALLET TRUCK", th: "รถลากพาเลท", box: [60.5, 61.2, -45.15, -42.7], y: [0, 1.35] },
];

export function press1Side(far) {
  const k = kit();
  const P = props(k, far);
  BAYS.forEach((b, i) => bay(k, far, P, b, i));
  for (const b of BAYS) for (const z of b.carts) for (const s of far ? [0] : [-0.28, 0.28]) {
    k.strip(far ? RAIL : RAILDARK, [63.0, z + s], [b.side - 0.15, z + s], far ? 0.1 : 0.15, 0.04);
    if (!far) for (const e of [-0.05, 0.05]) k.strip(RAIL, [63.0, z + s + e], [b.side - 0.15, z + s + e], 0.022, 0.044);
  }
  CRATES.forEach(([z, d, frame, nx, nz, layers, over], i) => potCrate(k, far, P, 61.17, z, 1.18, d, { frame, nx, nz, layers, over, seed: i + 3 }));
  DIES.forEach(([z, n, top], i) => tower(k, far, P, 62.4, z, 1.12, 1.02, n, i * 5 + 2, top));
  tipper(k, far, P, 61.12, -40.22);
  southEnd(k, far, P);
  COLUMNS.forEach((z, i) => foot(k, far, P, z, i));
  // thin blue pipe over the dies, on arms of the columns
  const [BLUEPIPE, px, py] = ["#2f6fb3", 62.0, 3.05];
  P.pipe([px, py, COLUMNS[0]], [px, py, COLUMNS[2]], 0.025, BLUEPIPE);
  for (const z of COLUMNS.slice(0, 3)) P.pipe([61.0, py, z], [px, py, z], 0.022, z === COLUMNS[1] ? "#7a8286" : BLUEPIPE);
  if (!far) P.pipe([61.08, 0.04, COLUMNS[0] + 0.3], [61.08, py, COLUMNS[0] + 0.3], 0.02, BLUEPIPE);
  const out = [...k.out("area_F3_press1_side", true), ...road(far)];
  const tris = out.reduce((n, p) => n + p.I.length / 3, 0);
  if (tris > (far ? 4000 : 80000)) throw new Error(`press1 side too heavy: ${tris} triangles`);
  for (const p of out) for (let i = 0; i < p.pos.length; i += 3) if (p.pos[i + 1] > 0.06 && p.pos[i] < LEFT_X + 0.05) throw new Error(`stands on the road: ${[...p.pos.slice(i, i + 3)]}`);
  return out;
}

/** floor paint on the green floor of the plant (no grey here: นนท์ 2026-12-17): light green strip, orange lines with cut corners, STOP · node with the depth offset of painted floors (see model-line-aisle.mjs) */
function road(far) {
  const k = kit();
  const Y = { green: 0.0455, line: 0.055 }; // 5 mm apart, closer layers flicker from far away
  const rect = (c, x0, x1, z0, z1, y) => k.quad(c, [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]]);
  const [L, R, G0, G1] = [LEFT_X, RIGHT_X, LEFT_X - 0.76, LEFT_X - 0.06];
  rect("#25906a", G0, G1, -44.0, -17.75, Y.green); // the STOP marks of model-line-stop.mjs (y 0.045) lie on the floor at both ends
  const line = (p, w = 0.11, c = ORANGE) => { for (let i = 1; i < p.length; i++) k.strip(c, p[i - 1], p[i], w, Y.line + (i % 2) * 0.0015); };
  line([[L, NORTH], [L, -44.3], [L + 0.6, -44.9], [62.2, -44.9], [62.66, -44.44], [62.66, -43.2]]);
  line([[R, NORTH], [R, -44.3], [R - 0.6, -44.9], [R - 3, -44.9]]);
  if (far) return k.out("floor_point_calls", true);
  line([[L - 0.03, -44.06], [L - 0.03, -44.5], [L + 0.5, -45.04]], 0.07); // second coat at the corner
  line([[G0 - 0.04, NORTH], [G0 - 0.04, SOUTH]], 0.06);
  // the two marks on the green strip are in model-line-stop.mjs
  stopMark(k, (u, v) => [64.3 + u * 0.6, -45.02 - v * 0.6], 0.045, 0.05);
  // yellow corner marks beside the first column
  for (const [x, s] of [[61.2, 1], [61.62, -1]]) for (const [z, t] of [[-42.84, 1], [-42.5, -1]]) {
    k.strip(YELLOW, [x, z], [x + s * 0.13, z], 0.045, Y.line);
    k.strip(YELLOW, [x, z], [x, z + t * 0.12], 0.045, Y.line + 0.0015);
  }
  return k.out("floor_point_calls", true);
}

/** painted foot of a column · the first one carries the signs */
function foot(k, far, P, z, i) {
  const [PAINT, PAINT2, x] = ["#7f979d", "#8ba3a8", 60.76];
  k.box(PAINT, x - 0.28, x + 0.28, 0.03, 0.46, z - 0.28, z + 0.28);
  k.box(PAINT2, x - 0.235, x + 0.235, 0.46, 1.55, z - 0.235, z + 0.235);
  if (far) return;
  const m = P.axes(x + 0.07, z - 0.235, "-z");
  P.card(PAPER, m, -0.15, 0.15, 1.28, 1.4, 0.006);
  P.card("#4b5560", m, -0.1, 0.1, 1.325, 1.355, 0.01);
  if (i % 3) return;
  // board turned towards the road, warning and speed limit below it
  P.solid("#8b9296", m, -0.04, 0.04, 1.75, 2.8, 0.02, 0.05);
  P.solid("#2b66b4", m, -0.34, 0.34, 2.28, 2.78, 0.05, 0.07);
  P.card(PAPER, m, -0.31, 0.31, 2.31, 2.75, 0.075);
  P.card("#2b66b4", m, -0.31, 0.31, 2.71, 2.75, 0.079);
  for (let l = 0; l < 4; l++) P.card("#3a66a0", m, -0.24 + (l % 2) * 0.05, 0.24 - (l % 3) * 0.05, 2.62 - l * 0.075, 2.645 - l * 0.075, 0.079);
  P.solid(YELLOW, m, -0.34, -0.01, 1.8, 2.25, 0.05, 0.062);
  P.face(INK, m, [[-0.3, 1.95, 0.067], [-0.05, 1.95, 0.067], [-0.175, 2.19, 0.067]]);
  P.face(YELLOW, m, [[-0.26, 1.972, 0.071], [-0.09, 1.972, 0.071], [-0.175, 2.14, 0.071]]);
  P.card(INK, m, -0.185, -0.165, 2.01, 2.08, 0.075);
  P.card(INK, m, -0.28, -0.07, 1.86, 1.9, 0.067);
  P.solid(PAPER, m, 0.01, 0.34, 1.8, 2.25, 0.05, 0.062);
  const ring = (r, i2, w) => [0.175 + r * Math.cos((i2 * Math.PI) / 8), 2.08 + r * Math.sin((i2 * Math.PI) / 8), w];
  for (let q = 0; q < 16; q++) P.face(RED, m, [ring(0.12, q, 0.067), ring(0.14, q, 0.067), ring(0.14, q + 1, 0.067), ring(0.12, q + 1, 0.067)]);
  P.write(INK, m, "10", 0.12, 0.175, 2.02, 0.067);
  P.card(RED, m, 0.03, 0.32, 1.82, 1.9, 0.067);
}

/** small yellow tipping bin, slanted front to the road */
function tipper(k, far, P, x, z) {
  const m = P.axes(x, z, "-x");
  const [A, Y2] = ["#eda51c", "#c9860f"];
  for (const s of [-1, 1]) {
    P.face(A, m, [[s * 0.36, 0.14, -0.45], [s * 0.36, 0.14, 0.16], [s * 0.36, 0.82, 0.5], [s * 0.36, 0.82, -0.45]]);
    if (!far) P.solid(Y2, m, s * 0.3 - 0.05, s * 0.3 + 0.05, 0.03, 0.135, -0.42, 0.2);
  }
  P.face(A, m, [[-0.36, 0.14, 0.16], [0.36, 0.14, 0.16], [0.36, 0.82, 0.5], [-0.36, 0.82, 0.5]]);
  P.card(Y2, m, -0.36, 0.36, 0.14, 0.82, -0.45);
  P.flat("#8a6a2a", m, -0.36, 0.36, 0.145, -0.45, 0.16);
  if (far) return;
  for (const s of [-1, 1]) P.solid(A, m, s * 0.375 - 0.015, s * 0.375 + 0.015, 0.8, 0.84, -0.47, 0.5);
  P.solid(A, m, -0.36, 0.36, 0.8, 0.84, -0.49, -0.455);
}

/** place for full bins at the south end: dark one with a black tote, blue one with a white sheet, green one with round plates, DLX hand pallet truck */
function southEnd(k, far, P) {
  tub(k, far, P, 62.2, -43.28, 0.66, 1.0, "#24423b", "#1d2624");
  tub(k, far, P, 61.5, -43.28, 0.66, 1.0, "#24445a", "#1b2a33");
  tub(k, far, P, 61.84, -44.28, 1.2, 0.8, "#2c6f5c", "#33453d");
  if (far) return;
  const m = P.axes(62.2, -43.28, "-z");
  P.solid("#17191b", m, -0.24, 0.24, 0.3, 0.62, -0.4, 0.3, "FKLR"); // tote
  P.flat("#0f1112", m, -0.21, 0.21, 0.34, -0.37, 0.27);
  for (const s of [-1, 1]) { P.flat("#34393d", m, s * 0.225 - 0.02, s * 0.225 + 0.02, 0.623, -0.4, 0.3); P.flat("#34393d", m, -0.2, 0.2, 0.623, s * 0.335 - 0.065, s * 0.335 - 0.035); }
  const b = P.axes(61.5, -43.28, "-z");
  P.face("#e9ece8", b, [[-0.2, 0.3, -0.36], [0.12, 0.34, -0.36], [0.16, 0.36, 0.34], [-0.24, 0.31, 0.3]]);
  P.face("#f6f8f5", b, [[0.12, 0.34, -0.36], [0.26, 0.55, -0.3], [0.27, 0.5, 0.36], [0.16, 0.36, 0.34]]);
  const g = P.axes(61.84, -44.28, "-z");
  for (let i = 0; i < 5; i++) { // round plates lying over each other
    const [u, v, y, r] = [-0.36 + i * 0.18, (i % 2 ? 0.12 : -0.12), 0.5 + (i % 3) * 0.035, 0.19];
    const at = (q, rr, h) => [u + rr * Math.cos((q * Math.PI) / 6), h + 0.03 * Math.cos((q * Math.PI) / 6), v + rr * Math.sin((q * Math.PI) / 6)];
    for (let q = 0; q < 12; q++) { P.face(i % 2 ? "#c3c8cb" : "#aeb4b8", g, [[u, y, v], at(q, r, y), at(q + 1, r, y)]); P.face("#7b8286", g, [at(q, r, y), at(q + 1, r, y), at(q + 1, r, y - 0.15), at(q, r, y - 0.15)]); }
  }
  P.palletTruck(60.84, -44.0, "+z");
}
/** steel bin of sheets with corner posts and feet, open on top */
function tub(k, far, P, x, z, w, d, color, inner) {
  const m = P.axes(x, z, "-z");
  const [a, b, T] = [w / 2, d / 2, 0.8];
  P.solid(color, m, -a, a, 0.12, T, -b, b, "FKLR");
  P.flat(inner, m, -a + 0.03, a - 0.03, far ? T - 0.05 : 0.22, -b + 0.03, b - 0.03);
  if (far) return;
  P.solid(inner, m, -a + 0.03, a - 0.03, 0.22, T, -b + 0.03, b - 0.03, "FKLR");
  for (const s of [-1, 1]) {
    P.flat("#7f8d88", m, -a, a, T, s > 0 ? b - 0.03 : -b, s > 0 ? b : -b + 0.03);
    P.flat("#7f8d88", m, s > 0 ? a - 0.03 : -a, s > 0 ? a : -a + 0.03, T, -b + 0.03, b - 0.03);
    P.solid(color, m, -a + 0.04, a - 0.04, 0.44, 0.48, s > 0 ? b : -b - 0.015, s > 0 ? b + 0.015 : -b, "FKTD");
    for (const t of [-1, 1]) P.solid(t > 0 ? color : "#4d6b62", m, s * a - 0.035, s * a + 0.035, 0.03, T + 0.08, t * b - 0.035, t * b + 0.035, "FKLRT");
    for (let i = 0; i < 2; i++) P.card("#6d4a35", m, -a + 0.1 + i * 0.3, -a + 0.24 + i * 0.3, 0.16, 0.2 + i * 0.07, s * (b + 0.004)); // rust
  }
}

/** n dies on two beams · top = slots | grid | boards */
export function tower(k, far, P, x, z, w, d, n, seed, top = "grid") {
  const H = 0.42;
  const turn = (noise(seed, 4) - 0.5) * 0.06;
  if (far) {
    const m = P.axes(x, z, "-z");
    P.solid(IRON, m, -w / 2, w / 2, 0.04, 0.12 + n * H, -d / 2, d / 2, "FLR");
    return P.flat(top === "boards" ? WOOD : "#a9a89c", m, -w / 2, w / 2, 0.12 + n * H, -d / 2, d / 2);
  }
  for (const s of [-1, 1]) k.box(WOOD, x + s * w * 0.3 - 0.05, x + s * w * 0.3 + 0.05, 0.04, 0.12, z - d * 0.46, z + d * 0.46);
  let y = 0.12;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const f = last && top === "grid" ? 1 : 0.86 + noise(seed, i) * 0.12;
    y = die(k, far, P, x + (noise(seed, i, 2) - 0.5) * 0.04, z, y, w * f, d * f, seed + i, { h: H, turn: i % 2 ? turn : -turn, top: last ? (top === "boards" ? "slots" : top) : "under", plate: last && top === "grid" ? "#c2bfae" : undefined, cells: [4, 3] });
  }
  if (top === "boards") for (let i = 0; i < 4; i++) k.box(i % 2 ? WOOD : "#d8b57c", x - 0.36, x + 0.34, y + 0.008, y + 0.04 + (i % 2) * 0.02, z - 0.28 + i * 0.145, z - 0.18 + i * 0.145);
}

/** round steel pot in the axes m: foot at u, y, v · wall = draw the outside, open = draw the inside, over = upside down, tilt = rise to +u */
export function pot(P, m, u, y, v, r, h, { wall = true, open = true, over = false, tilt = 0, n = 10 } = {}) {
  const at = (i, q, o) => [u + q * Math.cos((i * 2 * Math.PI) / n), y + o + (tilt * q * Math.cos((i * 2 * Math.PI) / n)) / r, v + q * Math.sin((i * 2 * Math.PI) / n)];
  const [low, up] = over ? [r, r * 0.95] : [r * 0.95, r];
  const ring = (c, i, r0, y0, r1, y1) => P.face(c, m, [at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1), at(i, r1, y1)]);
  for (let i = 0; i < n; i++) {
    if (wall) ring(["#5f656a", "#6d7378", "#777e83"][(i * 3) % 4 % 3], i, low, 0, up, h);
    if (!open) continue;
    if (over) { ring("#a9afb2", i, up, h, up * 0.8, h + 0.008); P.face("#dfe3e3", m, [at(i, up * 0.8, h + 0.008), at(i + 1, up * 0.8, h + 0.008), [u, y + h + 0.012, v]]); continue; }
    ring("#aeb4b7", i, r, h, r * 0.93, h);
    ring(i % 2 ? "#4b5054" : "#565c60", i, r * 0.93, h, r * 0.88, 0.03);
    P.face(i % 5 > 2 ? "#b4babd" : "#cfd4d5", m, [at(i, r * 0.88, 0.03), at(i + 1, r * 0.88, 0.03), [u, y + 0.03, v]]);
  }
}

/** crate full of steel pots, w along x, d along z · frame = green (bars) | wire | pale (wire, pale posts) · layers = pots in each other, over = share of pots upside down (top layer) */
export function potCrate(k, far, P, x, z, w, d, { frame = "green", nx = 3, nz = 4, layers = 3, over = 0, h = 0.92, seed = 1 } = {}) {
  const m = P.axes(x, z, "-z");
  const [a, b, t] = [w / 2, d / 2, 0.022];
  const wire = frame !== "green";
  const c = { green: seed % 3 ? "#24453a" : "#2c5a4b", wire: "#4c4f4e", pale: "#a09a88" }[frame];
  const [pu, pv] = [(w - 0.1) / nx, (d - 0.1) / nz];
  const r = Math.min(pu, pv) / 2 - 0.006;
  const top = 0.2 + (layers - 1) * 0.25 + 0.24;
  if (far) {
    P.solid(c, m, -a, a, 0.06, h, -b, b, "FLR");
    P.flat(over > 0.5 ? "#cfd3d3" : "#7b8185", m, -a, a, Math.max(h, top - 0.04), -b, b);
    return;
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    P.solid(c, m, s * (a - t) - t, s * (a - t) + t, 0.04, h + 0.05, e * (b - t) - t, e * (b - t) + t, "FKLRT");
    P.solid(c, m, s * (a - 0.05) - 0.05, s * (a - 0.05) + 0.05, 0.037, 0.06, e * (b - 0.05) - 0.05, e * (b - 0.05) + 0.05, "FKLRT");
  }
  for (const y of wire ? [0.12, h - 0.04] : [0.12, 0.5, h - 0.04]) for (const s of [-1, 1]) {
    P.solid(c, m, -a + 2 * t, a - 2 * t, y, y + 0.04, s * (b - t) - 0.016, s * (b - t) + 0.016, "FKTD");
    P.solid(c, m, s * (a - t) - 0.016, s * (a - t) + 0.016, y, y + 0.04, -b + 2 * t, b - 2 * t, "LRTD");
  }
  P.flat("#3b3f40", m, -a + t, a - t, 0.158, -b + t, b - t);
  const [g, hw] = wire ? [0.09, 0.0035] : [0.3, 0.014];
  for (const s of [-1, 1]) {
    for (const [len, off, side] of [[a, b, 0], [b, a, 1]]) {
      const N = Math.round((2 * len - 0.1) / g);
      const put = (q0, q1, y0, y1) => P.face(c, m, [[q0, y0], [q1, y0], [q1, y1], [q0, y1]].map(([q, y]) => (side ? [s * (off - t), y, q] : [q, y, s * (off - t)])));
      for (let i = 1; i < N; i++) put(-len + (2 * len * i) / N - hw, -len + (2 * len * i) / N + hw, 0.16, h - 0.04);
      if (wire) for (let y = 0.16 + g; y < h - 0.06; y += g) put(-len + 2 * t, len - 2 * t, y - hw, y + hw);
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const q = (n) => noise(seed, i, j, n) - 0.5;
    const [u, v] = [-a + 0.05 + pu * (i + 0.5), -b + 0.05 + pv * (j + 0.5)];
    const rim = i === 0 || i === nx - 1 || j === 0 || j === nz - 1;
    for (let l = 0; l < layers; l++) {
      const last = l === layers - 1;
      const up = last && q(9) + 0.5 < over;
      if (!last && !rim) continue;
      const H = last ? 0.25 : 0.247;
      pot(P, m, u + (last ? q(2) * 0.008 : 0), 0.164 + l * 0.25 + (last ? 0.03 + (q(1) + 0.5) * (up ? 0.02 : 0.09) : 0), v, last ? r * (0.97 + q(5) * 0.06) : r * 0.985, H, { open: last, over: up, tilt: last && !up ? q(3) * 0.1 : 0 });
    }
  }
}

/** yellow frame with bars or mesh · m = axes, u0..u1 wide */
function panel(k, far, P, m, u0, u1, w, { bars = 0, y0 = 0.08, y1 = 1.95, mid = 0.95 } = {}) {
  const t = 0.04;
  for (const u of [u0, u1 - t]) P.solid(AMBER, m, u, u + t, bars ? y0 : 0, y1, w - 0.02, w + 0.02, far ? "FK" : "FKLRT");
  for (const y of [y0, mid, y1 - t]) P.solid(AMBER, m, u0 + t, u1 - t, y, y + t, w - 0.018, w + 0.018, far ? "FK" : "FKTD");
  for (let i = 1; i <= bars; i++) {
    const u = u0 + t + ((u1 - u0 - 2 * t) * i) / (bars + 1);
    if (far) { if (i % 2) P.card(AMBER, m, u - 0.02, u + 0.02, y0, y1, w); continue; }
    for (const [a, b] of [[y0 + t, mid], [mid + t, y1 - t]]) P.solid(i % 3 ? AMBER : AMBER2, m, u - 0.014, u + 0.014, a, b, w - 0.012, w + 0.012, "FKLR");
  }
  if (bars) return;
  P.card(MESH, m, u0 + t, u1 - t, y0 + t, y1 - t, w);
  if (far) return;
  // expanded metal: crossing strips, cut at the frame
  const g = 0.11;
  for (const [a, b] of [[y0 + t, mid], [mid + t, y1 - t]]) {
    const [l, r, h] = [u0 + t, u1 - t, b - a];
    for (let q = l - h + g / 2; q < r; q += g) for (const s of [1, -1]) {
      const [f0, f1] = [Math.max(0, (l - q) / h), Math.min(1, (r - q) / h)];
      if (f1 - f0 < 0.02) continue;
      const [ya, yb] = s > 0 ? [a + f0 * h, a + f1 * h] : [b - f0 * h, b - f1 * h];
      P.face(WIRE, m, [[q + f0 * h, ya - 0.004, w + s * 0.004], [q + f1 * h, yb - 0.004, w + s * 0.004], [q + f1 * h, yb + 0.004, w + s * 0.004], [q + f0 * h, ya + 0.004, w + s * 0.004]]);
    }
  }
}
/** blue file or sheet hanging on a panel */
function sheet(P, far, m, u, y, w, b = 0.21, h = 0.3, c = PAPER, tilt = 0) {
  P.card(c, m, u, u + b, y, y + h, w, tilt);
  if (far || c !== PAPER) return;
  P.card("#7fa9d6", m, u + 0.02, u + b - 0.03, y + h - 0.06, y + h - 0.035, w + 0.004, tilt);
  for (let i = 0; i < 6; i++) P.card("#b4bbc0", m, u + 0.02, u + b - 0.03 - (i % 3) * 0.03, y + h - 0.1 - i * 0.032, y + h - 0.094 - i * 0.032, w + 0.004, tilt);
}

function bay(k, far, P, { name, side, z, carts, mesh, ctrl }, i) {
  const X0 = 63.1; // edge of the aisle
  const X1 = Math.min(64.92, side - 0.32);
  // front: mesh panel from the press to the aisle, the bar gate folded before its outer half
  const f = P.axes(X1, z, "-z");
  const W = X1 - X0;
  // u runs to low x from here on
  panel(k, far, P, f, 0, W, 0);
  panel(k, far, P, f, W - 0.86, W - 0.02, 0.07, { bars: 6, mid: 0.9 });
  if (i % 2 === 0) panel(k, far, P, f, W - 0.8, W + 0.03, 0.13, { bars: 6, y0: 0.1, y1: 1.92, mid: 0.9 });
  sheet(P, far, f, 0.18, 0.98, 0.03, 0.42, 0.4, BLUE);
  sheet(P, far, f, 0.16, 0.92, 0.038, 0.24, 0.36, "#8cc6dc", 0.02);
  sheet(P, far, f, 0.33, 0.9, 0.046, 0.23, 0.34, PAPER, -0.01);
  if (!far) sheet(P, far, f, 0.36, 0.5, 0.03, 0.25, 0.32);
  for (const u of far ? [] : [W - 0.62, W - 0.36]) sheet(P, far, f, u, 1.0, 0.045, 0.2, 0.5, NAVY);
  // along the aisle: mesh panel with files, yellow tag
  const a = P.axes(X0, (mesh[0] + mesh[1]) / 2, "-x");
  const L = (mesh[1] - mesh[0]) / 2;
  panel(k, far, P, a, -L, L, 0);
  sheet(P, far, a, L - 0.5, 1.05, 0.03, 0.3, 0.42, BLUE);
  sheet(P, far, a, L - 0.46, 0.95, 0.038, 0.24, 0.4, PAPER, 0.015);
  if (!far) sheet(P, far, a, -L + 0.2, 1.45, 0.03, 0.1, 0.3, YELLOW, 0.02);
  // carts with dies behind the gate
  const [cx, w] = [(X0 + 0.22 + X1 - 0.06) / 2, Math.min(1.2, X1 - X0 - 0.3)];
  carts.forEach((c, n) => {
    if (!far) {
      k.box(IRON3, cx - w / 2 + 0.04, cx + w / 2 - 0.04, 0.12, 0.19, c - 0.42, c + 0.42);
      for (const u of [-1, 1]) for (const v of [-0.28, 0.28]) k.box(PIT, cx + u * (w / 2 - 0.14) - 0.06, cx + u * (w / 2 - 0.14) + 0.06, 0.05, 0.12, c + v - 0.03, c + v + 0.03);
    }
    pile(k, far, P, cx, c, 0.196, w, n ? "D" : i % 2 ? "D" : "S", i * 7 + n + 40, 0.86);
  });
  controls(k, far, P, side, ctrl, name, z);
}

/** button box, switch cabinet and round gauge on the wall of the press, status sign on an arm with a signal tower */
function controls(k, far, P, side, z, name, zf) {
  const m = P.axes(side - 0.008, z, "-x");
  const sides = far ? "FLR" : "FLRTD";
  P.solid(CREAM, m, -0.24, 0.1, 1.2, 1.98, 0, 0.16, sides);
  P.solid(CREAM2, m, 0.12, 0.335, 1.12, 1.9, 0, 0.26, sides);
  P.solid(CREAM2, m, -0.2, 0.12, 2.06, 2.42, 0, 0.14, sides);
  if (!far) {
    P.card("#b9b7ab", m, -0.215, 0.075, 1.23, 1.95, 0.166);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) { const [u, y] = [-0.18 + c * 0.065, 1.36 + r * 0.068]; P.card(r === 7 && c < 2 ? PAPER : ["#26292b", "#26292b", "#8a2b2b", "#2c6b46", "#c7a93a"][(r * 3 + c * 5) % 5], m, u, u + 0.034, y, y + 0.034, 0.171); }
    P.solid(RED, m, -0.19, -0.13, 1.26, 1.32, 0.166, 0.2, "FLRTD");
    P.solid(INK, m, -0.02, 0.04, 1.26, 1.32, 0.166, 0.2, "FLRTD");
    P.card(INK, m, 0.155, 0.3, 1.72, 1.8, 0.266);
    P.card(PAPER, m, 0.175, 0.275, 1.2, 1.5, 0.266);
    for (let i = 0; i < 4; i++) P.card("#55606a", m, 0.19, 0.26, 1.24 + i * 0.055, 1.26 + i * 0.055, 0.27);
    const at = (r, i, w, n = 14) => [-0.04 + r * Math.cos((i * 2 * Math.PI) / n), 2.24 + r * Math.sin((i * 2 * Math.PI) / n), w];
    for (let i = 0; i < 14; i++) P.face(INK, m, [[-0.04, 2.24, 0.146], at(0.13, i, 0.146), at(0.13, i + 1, 0.146)]);
    for (let i = 0; i < 14; i++) P.face("#c9ccc8", m, [at(0.095, i, 0.15), at(0.11, i, 0.15), at(0.11, i + 0.5, 0.15), at(0.095, i + 0.5, 0.15)]);
    P.face("#46c26a", m, [[-0.04, 2.24, 0.154], at(0.1, 3, 0.154), at(0.1, 4, 0.154)]);
    P.pipe([side - 0.1, 1.98, z + 0.05], [side - 0.1, 2.06, z + 0.05], 0.014, INK);
  }
  // sign: one side to the road, one to the aisle · over the gate
  const [sx, sz, y] = [side - 0.78, Math.max(zf + 0.1, z - 0.62), 2.12];
  const arm = z - 0.5 > zf ? sz + 0.03 : z - 0.3;
  k.box("#7a8286", sx - 0.02, side - 0.008, y - 0.03, y, arm - 0.02, arm + 0.02);
  if (Math.abs(arm - sz) > 0.05) k.box("#7a8286", sx - 0.02, sx + 0.02, y - 0.03, y, Math.min(arm, sz) + 0.02, Math.max(arm, sz) - 0.02);
  for (const [s, at] of [["-z", P.axes(sx + 0.2, sz - 0.02, "-z")], ["-x", P.axes(sx - 0.02, sz + 0.2, "-x")]]) {
    P.solid("#2a7fc0", at, -0.21, 0.21, y + 0.004, y + 0.32, -0.012, 0, far ? "FK" : "FKLRT");
    [GREEN, YELLOW, RED].forEach((c, i) => P.card(c, at, -0.2, 0.2, y + 0.015 + i * 0.06, y + 0.07 + i * 0.06, 0.005));
    P.card(PAPER, at, -0.2, 0.2, y + 0.2, y + 0.31, 0.005);
    if (!far && s === "-z") P.write(INK, at, name, 0.06, 0, y + 0.225, 0.009, 0.34);
  }
  const [tx, tz] = [sx + 0.46, arm];
  if (far) return P.solid(RED, P.axes(tx, tz, "-x"), -0.03, 0.03, y, y + 0.3, -0.03, 0.03, "FL");
  P.pipe([tx, y, tz], [tx, y + 0.14, tz], 0.012, "#9aa1a4");
  [GREEN, "#e58a22", RED].forEach((c, i) => k.box(c, tx - 0.028, tx + 0.028, y + 0.14 + i * 0.065, y + 0.2 + i * 0.065, tz - 0.028, tz + 0.028));
}

/** one press die: bed with slots, lower block, guide posts, upper block, top plate · returns its top */
export function die(k, far, P, x, z, y, w, d, seed, { top = "slots", h = 0.5, turn = 0, plate, cells = [3, 3] } = {}) {
  const q = P.axes(x, z, "-z");
  const [c, s0] = [Math.cos(turn), Math.sin(turn)];
  const m = (u, v, o) => q(u * c - o * s0, v, u * s0 + o * c);
  const rnd = (n) => noise(seed, n, x);
  const [a, b] = [w / 2, d / 2];
  const dark = [IRON, IRON2, IRON3][seed % 3];
  const [bed, low, gap] = [0.07, h * 0.36, h * 0.2];
  const [y1, y2, y3, y4] = [y + bed, y + bed + low, y + bed + low + gap, y + h - 0.055];
  P.solid(dark, m, -a, a, y, y1, -b, b, "FKLR");
  P.flat(rnd(1) > 0.5 ? PLATE : WORN, m, -a, a, y1, -b, b);
  P.solid(dark, m, -a * 0.84, a * 0.84, y1, y2, -b * 0.8, b * 0.8, "FKLRT");
  P.solid(IRON2, m, -a * 0.86, a * 0.86, y3, y4, -b * 0.84, b * 0.84, "FKLRD");
  const metal = plate ?? (top === "dark" ? WORN : rnd(2) > 0.45 ? PLATE2 : PLATE);
  P.solid(top === "dark" ? IRON2 : WORN, m, -a * 0.97, a * 0.97, y4, y + h, -b * 0.97, b * 0.97, "FKLRD");
  P.flat(metal, m, -a * 0.97, a * 0.97, y + h, -b * 0.97, b * 0.97);
  // guide posts, caps of the springs
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const [u, v] = [s * a * 0.72, t * b * 0.66];
    P.solid(BRASS, m, u - 0.035, u + 0.035, y2, y3, v - 0.035, v + 0.035, "FKLR");
    P.solid(rnd(s + t * 3 + 9) > 0.5 ? CAP : "#a8702e", m, u - 0.03, u + 0.03, y1 + low * 0.35, y1 + low * 0.35 + 0.06, t > 0 ? b * 0.8 : -b * 0.8 - 0.03, t > 0 ? b * 0.8 + 0.03 : -b * 0.8, t > 0 ? "FLRTD" : "KLRTD");
    // lifting pins at the ends
    P.solid(dark, m, s > 0 ? a * 0.84 : -a * 0.84 - 0.09, s > 0 ? a * 0.84 + 0.09 : -a * 0.84, y1 + low * 0.5, y1 + low * 0.5 + 0.045, t * b * 0.45 - 0.022, t * b * 0.45 + 0.022, s > 0 ? "FKTDR" : "FKTDL");
  }
  // clamp slots: bed and top plate
  for (const s of [-1, 1]) for (const t of [-0.5, 0, 0.5]) {
    P.flat(PIT, m, s > 0 ? a - 0.085 : -a + 0.0, s > 0 ? a : -a + 0.085, y1 + 0.005, t * d * 0.72 - 0.018, t * d * 0.72 + 0.018);
    P.card(PIT, m, t * w * 0.8 - 0.02, t * w * 0.8 + 0.02, y + 0.004, y1 - 0.004, s > 0 ? b + 0.006 : -b - 0.006);
  }
  const t = y + h + 0.004;
  if (top === "slots") for (const s of [-1, 1]) for (const v of [-0.3, 0.3]) P.flat(PIT, m, s > 0 ? a * 0.97 - 0.12 : -a * 0.97, s > 0 ? a * 0.97 : -a * 0.97 + 0.12, t, v * d - 0.02, v * d + 0.02);
  if (top === "slots" || top === "dark") for (let i = 0; i < 7; i++) { const [u, v, r] = [(rnd(20 + i) - 0.5) * w * 0.62, (rnd(30 + i) - 0.5) * d * 0.72, 0.012 + rnd(40 + i) * 0.016]; P.face(PIT, m, [[u - r, t + 0.003, v], [u, t + 0.003, v + r], [u + r, t + 0.003, v], [u, t + 0.003, v - r]]); }
  if (top === "slots" && rnd(5) > 0.4) P.flat(PIT, m, -0.05, 0.05, t, -d * 0.3, d * 0.3);
  if (top === "grid") for (let i = 0; i < cells[0]; i++) for (let j = 0; j < cells[1]; j++) {
    const [p, q] = [(a * 0.615) / cells[0], (b * 0.615) / cells[1]];
    const [u, v] = [(a * 1.5 * (i - (cells[0] - 1) / 2)) / cells[0], (b * 1.5 * (j - (cells[1] - 1) / 2)) / cells[1]];
    P.flat(PIT, m, u - p, u + p, t, v - q, v + q);
    P.flat(IRON2, m, u - p, u + p, t + 0.004, v - q, v - q + 0.035); // light on the far wall of the pocket
  }
  // marks of the milling cutter on the plate
  if (top === "slots" && rnd(5) <= 0.4) for (const e of [0.36, 0.52, 0.68]) for (const s of [-1, 1]) {
    P.flat(WORN, m, -a * e, a * e, t - 0.001, s * b * e - 0.004, s * b * e + 0.004);
    P.flat(WORN, m, s * a * e - 0.004, s * a * e + 0.004, t - 0.001, -b * e, b * e);
  }
  // ribs of the castings
  for (const u of [-0.28, 0, 0.28]) for (const s of [-1, 1]) {
    P.solid(dark, m, u * w * 0.8 - 0.02, u * w * 0.8 + 0.02, y1, y2, s > 0 ? b * 0.8 : -b * 0.8 - 0.035, s > 0 ? b * 0.8 + 0.035 : -b * 0.8, s > 0 ? "FLRT" : "KLRT");
    P.card(PIT, m, u * w * 0.62 - 0.07, u * w * 0.62 + 0.07, y3 + 0.015, y4 - 0.07, s * (b * 0.84 + 0.006));
  }
  // chalk number and paint on the front
  const n = Math.floor(rnd(8) * 3);
  for (let i = 0; i < 4 + n; i++) P.card("#a9aca6", m, -0.2 + i * 0.06, -0.165 + i * 0.06, y4 - 0.055 + (i % 2) * 0.008, y4 - 0.047 + (i % 3) * 0.014, b * 0.84 + 0.004, 0.004);
  return y + h;
}
/** dies on two beams: kind as in the rows above */
export function pile(k, far, P, x, z, y, w, kind, seed, depth = 0.96) {
  const rnd = (n) => noise(seed, n, x, z);
  const top = { G: 1.16, D: 1.1, W: 1.1, S: 0.62 }[kind];
  if (far) {
    const m = P.axes(x, z, "-z");
    P.solid(IRON, m, -w / 2, w / 2, 0.04, y + top - 0.1, -depth / 2, depth / 2, "FLR");
    P.flat(kind === "W" ? WOOD : PLATE, m, -w / 2, w / 2, y + top - 0.1, -depth / 2, depth / 2);
    return;
  }
  const turn = (rnd(9) - 0.5) * 0.07;
  if (y < 0.15) for (const s of [-1, 1]) k.box(WOOD, x + s * w * 0.3 - 0.05, x + s * w * 0.3 + 0.05, 0.006, y, z - depth * 0.46, z + depth * 0.46);
  if (kind === "S") return die(k, far, P, x, z, y, w, depth * (0.88 + rnd(1) * 0.12), seed, { h: 0.56, turn });
  if (kind === "G") {
    const t = die(k, far, P, x, z, y, w, depth, seed, { h: 0.52 });
    return die(k, far, P, x - 0.02, z + 0.06, t, w * 0.82, depth * 0.8, seed + 1, { h: 0.58, top: "grid" });
  }
  const t = die(k, far, P, x, z, y, w, depth * (0.92 + rnd(2) * 0.08), seed, { top: "dark", h: 0.48 + rnd(3) * 0.06, turn: -turn / 2 });
  const [w2, d2, dx] = [w * (0.84 + rnd(4) * 0.12), depth * (0.8 + rnd(5) * 0.14), (rnd(6) - 0.5) * 0.06];
  const t2 = die(k, far, P, x + dx, z, t, w2, d2, seed + 3, { h: 0.46 + rnd(7) * 0.1, top: rnd(8) > 0.7 ? "grid" : "slots", turn });
  if (kind !== "W") return t2;
  for (const s of [-1, 1]) k.box("#b98f55", x + s * 0.24 - 0.035, x + s * 0.24 + 0.035, t2 + 0.008, t2 + 0.06, z - 0.3, z + 0.3);
  for (let i = 0; i < 4; i++) k.box(i % 2 ? WOOD : "#d8b57c", x - 0.36, x + 0.34, t2 + 0.06, t2 + 0.08, z - 0.28 + i * 0.145, z - 0.18 + i * 0.145);
}
