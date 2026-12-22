// Corner of F7 north beside the stairs (across the blue walkway from STORE COMPONENT): pipe racks, plates, FINAL CHECK board, plastic sheets, from นนท์'s photo taken on the stairs (2026-12-17) · used by model-line-edits.mjs
//   Plant metres after the widening of the main aisle (+Z north). Area x 157.9..163.25, z -8.1..4.2 · walkway south of z -8.1, forklift road east of x 163.3.
//   Stays free: the way from the road (z 1.2..2.1) and along the wall (x 157.9..159.1) to the foot of the stairs (z -3.3), with the fire extinguisher (x 158.6..158.95, z -2.3..-1.9).
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";
import { disc, table } from "./model-line-zonekm.mjs";

/** what the friend's file has in the corner (coordinates of the plant file): small racks, hose tables, blue cage, crates · only the brick panel over the door behind it stays */
export const DROP_KAIZEN = [{ area: "area_F7", mat: /./, box: [157.9, 163.5, -12.61, -0.1], n: 1391 }];

const [CREAM, JOINT, TRACK, ROLL, STEEL, DARK] = ["#e9e0c4", "#1d1f22", "#8b8f8f", "#ced1cd", "#6d7478", "#3a3f42"];
const [PLATE, EDGE, BODY, BLUE, YELLOW, GREEN, WHITE] = ["#8d9496", "#5c6366", "#767e81", "#1c4fa6", "#f0cf3c", "#128a4a", "#f1f3f0"];
const [WOOD, FOAM, CARTON, TEAL, NAVY, ORANGE, FLOOR] = ["#8a8371", "#c9bd74", "#b98f5c", "#1d7f68", "#20262f", "#ea7a1d", "#126536"]; // FLOOR = paint of the plant file

/** what can be moved in LAYOUT (model-line-move.mjs) · ids stay for ever, saved layouts use them */
export const MOVE = [
  // every span of a rail is a prop of its own (one group by default, LAYOUT can ungroup): the old id stays with span 1
  ...[0, 1, 2].map((i) => ({ id: `FX-KZ-FENCE-1${i ? `-${i + 1}` : ""}`, name: `PIPE RAIL SOUTH ${i + 1}`, th: `ราวท่อครีม ด้านใต้ ช่วงที่ ${i + 1}`, box: [i ? 158 + (3.5 * i) / 3 : 157.9, i < 2 ? 158 + (3.5 * (i + 1)) / 3 : 161.6, -7.8, -7.64], kind: "fence", group: "FX-KZ-FENCE-1" })),
  ...[0, 1, 2].map((i) => ({ id: `FX-KZ-FENCE-2${i ? `-${i + 1}` : ""}`, name: `PIPE RAIL WEST ${i + 1}`, th: `ราวท่อครีม ด้านตะวันตก ช่วงที่ ${i + 1}`, box: [163.02, 163.2, i ? -4.4 + 0.86 * i : -4.48, i < 2 ? -4.4 + 0.86 * (i + 1) : -1.74], kind: "fence", group: "FX-KZ-FENCE-2" })),
  { id: "FX-KZ-FENCE-3", name: "PIPE RAIL NORTH", th: "ราวท่อครีม ด้านเหนือ", box: [161.82, 163.12, -1.88, -1.76], kind: "fence" },
  { id: "FX-KZ-CABINET-1", name: "GREY CABINET 1", th: "ตู้เทา 1", box: [157.9, 159.28, -7.41, -6.07] },
  { id: "FX-KZ-CABINET-2", name: "GREY CABINET 2", th: "ตู้เทา 2", box: [157.9, 159.28, -6.08, -4.74] },
  { id: "FX-KZ-CABINET-3", name: "GREY CABINET 3", th: "ตู้เทา 3", box: [157.9, 159.28, -4.75, -3.41] },
  { id: "FX-KZ-BOARD-RACK", name: "BLUE BOARD RACK", th: "ชั้นบอร์ดน้ำเงิน", box: [160.25, 163.12, -7.42, -6.55] },
  { id: "FX-KZ-LOOSE-SHEET", name: "LOOSE BLUE SHEET", th: "แผ่นน้ำเงินพาดชั้น", box: [161.2, 162.1, -5.36, -4.95], y: [1.1, 1.25] },
  { id: "FX-KZ-BLUE-RACK", name: "BLUE SHEET RACK", th: "ชั้นแผ่นน้ำเงิน", box: [162, 163.15, -5.17, -4.4], kind: "rack", decks: [0.41, 0.86, 1.21] },
  { id: "FX-KZ-ROLLER-RACK", name: "ROLLER RACK", th: "ชั้นรางลูกกลิ้ง 3 ระดับ", box: [159.95, 162.85, -6.45, -5.18], kind: "rack", decks: [0.34, 0.74, 1.14, 1.49] },
  { id: "FX-KZ-SMALL-RACK", name: "SMALL RACK", th: "ชั้นเล็กวางโฟม", box: [159.65, 160.85, -5.17, -4.42], kind: "rack", decks: [0.31, 0.72] },
  { id: "FX-KZ-FINAL-CHECK", name: "FINAL CHECK BOARD", th: "บอร์ด FINAL CHECK", box: [159.6, 162.1, -5.12, -3.79] },
  { id: "FX-KZ-SHEETS", name: "PLASTIC SHEET STAND", th: "ขาตั้งแผ่นพลาสติก", box: [159.5, 162.2, -3.88, -2.55] },
  { id: "FX-KZ-PIPES", name: "PIPE STOCK", th: "ท่อครีมบนขาตั้ง", box: [159.1, 162.85, -2.56, -1.88] },
  { id: "FX-KZ-FRAME", name: "EMPTY PIPE FRAME", th: "โครงท่อเปล่า", box: [159.2, 161.66, -1.72, -0.86] },
  { id: "FX-KZ-GREEN-TABLE", name: "GREEN TABLE", th: "โต๊ะเขียว", box: [160.12, 161.43, -0.68, 0.2] },
  { id: "FX-KZ-GREY-BOX", name: "GREY BOX", th: "ถังเทา", box: [161.48, 162.12, -0.68, -0.03] },
  { id: "FX-KZ-DARK-TABLE", name: "DARK TABLE", th: "โต๊ะดำ", box: [161.22, 162.78, 0.12, 1.12] },
  { id: "FX-KZ-PANEL-STAND", name: "PANEL STAND", th: "ขาตั้งแผ่นเทา", box: [162.2, 163, -1.6, -0.85] },
  { id: "FX-KZ-CARTONS", name: "CARTONS", th: "กล่องกระดาษ", box: [159.15, 159.95, -0.56, 0.18] },
  { id: "FX-KZ-LABEL-RACK", name: "LABEL RACK", th: "ชั้นป้ายชิ้นงาน", box: [158.65, 160.65, 2.46, 4.15] },
  { id: "FX-KZ-CARTON-SHELF", name: "CARTON SHELF", th: "ชั้นกล่องกระดาษ", box: [157.92, 158.66, 2.42, 4.12] },
];

export function kaizen(far) {
  const [k, floor] = [kit(), kit()];
  const P = props(k, far);
  lines(floor);
  fence(far, P);
  plates(k, far);
  boardRack(k, far, P);
  rollerRacks(k, far, P);
  finalCheck(k, far, P);
  sheets(k, far, P);
  pipes(k, far, P);
  work(k, far, P);
  labelRack(k, far, P);
  return [...k.out("area_F7_kaizen", true), ...floor.out("floor_point_calls", true)];
}

/** surface leaning back by `turn` (radians from flat), seen from dir: u right, v up the slope, o out of it · (x, y, z) = middle of its low edge */
const slope = (P, x, y, z, dir, turn) => { const m = P.axes(x, z, dir, y); const [c, s] = [Math.cos(turn), Math.sin(turn)]; return (u, v, o) => m(u, v * s + o * c, -v * c + o * s); };
/** sheet with a thickness on such a surface */
const sheet = (P, c, m, u0, u1, v0, v1, o, t) => P.solid(c, m, u0, u1, v0, v1, o - t, o);

/** cream pipe frame: posts at every x of `xs` on both z, rails along x and z at every height of `ys` */
function frame(far, P, xs, [z0, z1], h, ys) {
  const ends = [xs[0], xs.at(-1)];
  for (const x of far ? ends : xs) for (const z of [z0, z1]) P.pipe([x, 0, z], [x, h, z], 0.015);
  for (const y of ys) {
    for (const z of [z0, z1]) P.pipe([ends[0] - 0.03, y, z], [ends[1] + 0.03, y, z], 0.015);
    if (far) continue;
    for (const x of xs) {
      P.pipe([x, y, z0 - 0.03], [x, y, z1 + 0.03], 0.015);
      for (const z of [z0, z1]) P.joint(x, y, z);
    }
  }
}
/** roller rail from (x0, y0) to (x1, y1) at z */
function rail(k, far, x0, x1, y0, y1, z) {
  const y = (x) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  const top = (c, a, b, w, o) => k.quad(c, [[a, y(a) + o, z - w], [a, y(a) + o, z + w], [b, y(b) + o, z + w], [b, y(b) + o, z - w]]);
  if (far) return top(ROLL, x0, x1, 0.03, 0.02);
  for (const s of [-1, 1]) k.quad(TRACK, [[x0, y0 - 0.015, z + s * 0.028], [x1, y1 - 0.015, z + s * 0.028], [x1, y1 + 0.025, z + s * 0.028], [x0, y0 + 0.025, z + s * 0.028]]);
  top(DARK, x0, x1, 0.028, 0);
  for (let x = x0 + 0.02; x < x1 - 0.03; x += 0.05) top(ROLL, x, x + 0.032, 0.024, 0.02);
}

/** orange line with the cut corner; the friend's cream line (x 163.2..163.3, z -8.11..-8.02) goes under it, its corner under floor paint */
function lines(k) {
  k.tri(FLOOR, [[162.44, 0.034, -8.13], [163.33, 0.034, -8.13], [163.33, 0.034, -7.24]]);
  const p = [[157.9, -8.065], [162.4, -8.065], [163.25, -7.215], [163.25, 4.2]];
  for (let i = 1; i < p.length; i++) k.strip(ORANGE, p[i - 1], p[i], 0.145, 0.038 + (i % 2) * 0.003);
}

/** two rails with black joints, one post at every end of a panel, so two side by side */
function fence(far, P) {
  const panel = (a, b) => {
    const at = (t, y) => [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
    const e = 0.04 / Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const t of [e, 1 - e]) P.pipe(at(t, 0), at(t, 1), 0.015);
    for (const y of [0.5, 0.95]) P.pipe(at(e / 10, y), at(1 - e / 10, y), 0.015); // 4 mm short of the next span: each span is a prop of its own (MOVE)
    if (far) return;
    P.pipe(at(0.5, 0.5), at(0.5, 0.95), 0.015);
    for (const y of [0.5, 0.95]) for (const t of [e, 0.5, 1 - e]) P.joint(...at(t, y));
  };
  const run = (p, n) => { for (let i = 0; i < n; i++) panel(...[i, i + 1].map((j) => [0, 1].map((c) => p[0][c] + ((p[1][c] - p[0][c]) * j) / n))); };
  run([[158, -7.72], [161.5, -7.72]], 3);
  run([[163.1, -4.4], [163.1, -1.82]], 3);
  run([[163.1, -1.82], [161.9, -1.82]], 1);
}

/** three grey cabinets in a row along the stairs */
function plates(k, far) {
  for (let i = 0; i < 3; i++) {
    const [z0, z1] = [-7.4 + i * 1.33, -6.08 + i * 1.33];
    k.box(BODY, 158, 159.15, 0.06, 0.94, z0 + 0.02, z1 - 0.02);
    k.box(PLATE, 157.95, 159.22, 0.945, 0.97, z0 + 0.004, z1 - 0.004);
    if (far) continue;
    k.box(DARK, 158.03, 159.11, 0, 0.06, z0 + 0.04, z1 - 0.04);
    k.box(EDGE, 157.952, 159.224, 0.925, 0.944, z0 + 0.004, z1 - 0.004);
    for (const z of [z0 + 0.64, z0 + 0.69]) k.box(DARK, 159.15, 159.17, 0.45, 0.6, z - 0.008, z + 0.008); // handles
    k.box(EDGE, 159.15, 159.154, 0.1, 0.9, z0 + 0.66, z0 + 0.668);
  }
}

/** rack with the long blue board: green / yellow / red cards at its left, old packs on top */
function boardRack(k, far, P) {
  frame(far, P, [160.35, 161.25, 162.15, 163.0], [-7.3, -6.8], 1.5, far ? [1.2] : [0.3, 1.2, 1.5]);
  k.box(WOOD, 161.1, 163.05, 1.53, 1.66, -7.22, -6.9);
  k.box(FOAM, 160.6, 161.06, 1.53, 1.6, -6.98, -6.86);
  const m = slope(P, 161.85, 1.02, -6.66, "+z", 1.2);
  sheet(P, BLUE, m, -1.2, 1.2, 0, 0.5, 0, 0.012);
  if (far) return;
  for (let i = 0; i < 5; i++) k.box(i % 2 ? "#79735f" : "#989079", 161.096, 163.054, 1.54 + i * 0.024, 1.549 + i * 0.024, -7.224, -6.896);
  for (const u of [1.4, 1.75]) k.box(WHITE, 160.35 + u, 160.37 + u, 1.526, 1.664, -7.226, -6.894); // string
  ["#e9ebe6", GREEN, YELLOW, "#d23b2c"].forEach((c, i) => {
    P.card(c, m, -1.14 + i * 0.15, -1.0 + i * 0.15, 0.22, 0.4, 0.004);
    for (const v of [0.26, 0.3, 0.34]) P.card(i === 2 ? "#5c5a2c" : i ? WHITE : "#7a8084", m, -1.12 + i * 0.15, -1.03 + i * 0.15 - (v === 0.3 ? 0.02 : 0), v, v + 0.012, 0.007);
  });
  P.card(YELLOW, m, 0.1, 0.5, 0.43, 0.48, 0.004);
  for (const x of [160.35, 161.25, 162.15]) rail(k, far, x + 0.03, x + 0.86, 0.33, 0.33, -7.05);
}

/** big rack with roller rails on three levels, the one with blue sheets at its east end, the small one before it */
function rollerRacks(k, far, P) {
  const xs = [160.05, 160.7, 161.35, 162.0, 162.75];
  frame(far, P, xs, [-6.3, -5.25], 1.45, far ? [0.65, 1.4] : [0.25, 0.65, 1.05, 1.4]);
  for (const [i, y] of [0.29, 0.69, 1.09, 1.44].entries())
    for (const z of far ? (i === 3 ? [-6.1, -5.45] : []) : i === 3 ? [-6.12, -5.45] : [-6.15, -5.91, -5.64, -5.4]) rail(k, far, 160.08, 162.72, y + 0.05, y, z);
  k.box(JOINT, 160.3, 162.5, 1.43, 1.46, -6.36, -6.32); // black lip along the back
  // blue sheets under short rails, the round part on top
  frame(far, P, [162.1, 162.6, 163.05], [-5.1, -4.5], 1.2, far ? [1.15] : [0.35, 0.8, 1.15]);
  for (const y of far ? [1.17] : [0.37, 0.82, 1.17]) k.box(BLUE, 162.12, 163.03, y, y + 0.008, -5.08, -4.52);
  if (!far) for (const y of [0.4, 0.85, 1.2]) for (const z of [-5.0, -4.86, -4.72, -4.58]) rail(k, far, 162.12, 163.03, y + 0.02, y, z);
  disc(k, far, P, 162.72, 1.24, -4.8, "up", { r: 0.17, color: "#23262a", edge: "#0f1012", deep: 0.05 });
  // sheet that lies across
  const m = slope(P, 161.75, 1.12, -4.98, "+z", 0.25);
  sheet(P, BLUE, m, -0.5, 0.3, 0, 0.36, 0, 0.01);
  // small one: foam pack on top, box with parts below
  frame(far, P, [159.75, 160.75], [-5.05, -4.5], 1.1, far ? [1.05] : [0.3, 0.7, 1.05]);
  k.box(FOAM, 159.82, 160.4, 1.07, 1.16, -5.02, -4.75);
  k.box(BLUE, 159.8, 160.72, 1.066, 1.074, -4.74, -4.52);
  if (far) return;
  for (const y of [1.09, 1.115, 1.14]) k.box("#9d935a", 159.818, 160.402, y, y + 0.006, -5.022, -4.748);
  k.box("#4a3a30", 159.82, 160.3, 0.72, 0.9, -4.98, -4.56);
  k.box("#1b1c1e", 159.84, 160.28, 0.9, 0.904, -4.96, -4.58);
  for (const [x, c] of [[159.9, "#d8702a"], [160.02, "#c7cbcd"], [160.15, "#84898c"]]) k.box(c, x, x + 0.08, 0.894, 0.93, -4.85, -4.68);
}

/** yellow FINAL CHECK board, read from the racks: pockets, papers, two document holders */
function finalCheck(k, far, P) {
  const m = slope(P, 161.35, 0.72, -4.5, "-z", 0.75);
  sheet(P, YELLOW, m, -0.62, 0.62, 0, 0.92, 0, 0.012);
  for (const x of [160.85, 161.85]) {
    P.pipe([x, 0, -4.42], [x, 0.76, -4.42], 0.015);
    P.pipe([x, 0, -3.9], [x, 1.26, -3.9], 0.015);
    if (!far) P.pipe([x, 0.4, -4.42], [x, 0.4, -3.9], 0.015);
  }
  if (far) return;
  P.card("#f7e37a", m, -0.22, 0.22, 0.82, 0.9, 0.004);
  P.write(JOINT, m, "FINAL CHECK", 0.05, 0, 0.84, 0.007, 0.4);
  for (const u of [-0.58, -0.18, 0.22]) for (const v of [0.06, 0.45]) {
    P.card("#fbeb9c", m, u, u + 0.35, v, v + 0.32, 0.004);
    P.card("#e9c93a", m, u + 0.012, u + 0.338, v + 0.012, v + 0.308, 0.006);
  }
  for (const [u, v, w, h] of [[-0.55, 0.48, 0.26, 0.2], [-0.15, 0.5, 0.2, 0.24], [0.25, 0.1, 0.2, 0.2]]) paper(P, m, u, v, w, h, 0.009, "#d8d4c4");
  // holders lie loose on the board
  for (const [u, v, w, h, t] of [[-0.5, 0.12, 0.3, 0.42, 0.05], [-0.12, 0.3, 0.17, 0.2, -0.03]]) {
    P.card(GREEN, m, u - 0.012, u + w + 0.012, v - 0.012, v + h + 0.012, 0.014, t * w);
    P.card(WHITE, m, u, u + w, v, v + h, 0.017, t * w);
    for (let i = 1; i < 7; i++) P.card("#8a9094", m, u + 0.03, u + w * (i % 3 ? 0.85 : 0.6), v + h * (0.9 - i * 0.12), v + h * (0.9 - i * 0.12) + 0.008, 0.02, t * w * 0.8);
  }
  P.write(GREEN, m, "IN", 0.07, -0.035, 0.36, 0.024, 0.13);
  P.pipe([160.8, 1.1, -4.05], [161.75, 1.1, -4.05], 0.013);
}
/** sheet of paper with lines nobody can read */
function paper(P, m, u, v, w, h, o, c = WHITE) {
  P.card(c, m, u, u + w, v, v + h, o);
  for (let i = 1; i < 5; i++) P.card("#9a9c98", m, u + w * 0.1, u + w * (i % 2 ? 0.9 : 0.65), v + h * (1 - i * 0.2), v + h * (1 - i * 0.2) + 0.006, o + 0.003);
}

/** A-stand of grey steel with large plastic sheets: blue in front, yellow and green behind it */
function sheets(k, far, P) {
  const [x0, x1] = [159.55, 162.1];
  const m = slope(P, (x0 + x1) / 2, 0.22, -3.72, "-z", 0.84);
  const h = (x1 - x0) / 2;
  sheet(P, BLUE, m, -h, h - 0.1, 0, 1.22, 0, 0.02);
  sheet(P, "#e0b64a", m, -h + 0.03, h - 0.08, 0.02, 1.27, -0.03, 0.02);
  sheet(P, GREEN, m, -h + 0.55, h - 0.1, 0.02, 1.37, -0.06, 0.02);
  sheet(P, YELLOW, m, -h - 0.02, -h + 0.54, 0.02, 1.37, -0.06, 0.02);
  if (!far) sheet(P, YELLOW, m, -h + 0.02, h - 0.12, 0.02, 1.39, -0.085, 0.012);
  for (const x of [x0 + 0.2, x1 - 0.3]) {
    const [a, b, c] = [[x, 0.1, -3.72], [x, 1.34, -2.68], [x, 0, -2.62]];
    for (const [p, q] of [[a, b], [b, c], [[x, 0.1, -3.8], [x, 0.1, -2.62]]]) beam(k, "#5f6b6a", p, q, 0.025);
    k.box("#5f6b6a", x - 0.025, x + 0.025, 0, 0.3, -3.8, -3.75);
  }
  if (!far) k.box("#5f6b6a", x0 + 0.2, x1 - 0.3, 0.5, 0.55, -2.66, -2.61);
}
/** square bar in the plane x = constant */
function beam(k, c, [x, y0, z0], [, y1, z1], r) {
  const l = Math.hypot(y1 - y0, z1 - z0);
  const [a, b] = [(-(z1 - z0) / l) * r, ((y1 - y0) / l) * r];
  const v = [[x - r, y0 + a, z0 + b], [x + r, y0 + a, z0 + b], [x + r, y0 - a, z0 - b], [x - r, y0 - a, z0 - b]];
  const w = v.map(([p, q, s]) => [p, q + y1 - y0, s + z1 - z0]);
  for (let i = 0; i < 4; i++) k.quad(c, [v[i], v[(i + 1) % 4], w[(i + 1) % 4], w[i]]);
}

/** long cream pipes on three steel brackets */
function pipes(k, far, P) {
  const [z0, z1, y] = [-2.5, -1.98, 0.72];
  k.box("#cfc6ab", 159.25, 162.65, y, y + 0.12, z0 + 0.02, z1 - 0.02);
  for (const x of far ? [159.6, 162.3] : [159.6, 160.95, 162.3]) {
    k.box(STEEL, x - 0.025, x + 0.025, y - 0.05, y, z0 - 0.02, z1 + 0.04);
    for (const z of [z0 - 0.02, z1]) k.box(STEEL, x - 0.025, x + 0.025, 0, z === z1 ? y + 0.35 : y - 0.05, z, z + 0.04);
  }
  if (far) return;
  const n = 13;
  for (let i = 0; i < n; i++) {
    const z = z0 + 0.02 + (i * (z1 - z0 - 0.04)) / (n - 1);
    const d = ((i * 7) % 5) * 0.03; // ends never in line
    P.pipe([159.2 + d, y + 0.13 + (i % 3) * 0.008, z], [162.6 + d, y + 0.13 + ((i + 1) % 3) * 0.008, z], 0.0195, i % 4 ? CREAM : "#f2ead2");
    for (const x of [159.2 + d, 162.6 + d]) k.box("#4a463c", x - 0.002, x + 0.002, y + 0.12, y + 0.145, z - 0.011, z + 0.011);
  }
  for (const z of [z0 + 0.005, z1 - 0.005]) for (const h of [0.025, 0.065, 0.1]) P.pipe([159.22, y + h, z], [162.68, y + h, z], 0.0195);
}

/** empty pipe frame, green table, cartons, grey box, dark table */
function work(k, far, P) {
  frame(far, P, [159.3, 160.05, 160.8, 161.55], [-1.6, -0.95], 1.35, far ? [1.3] : [0.35, 0.85, 1.3]);
  table(k, far, 160.2, 161.35, -0.6, 0.15, 0.78, far ? [] : [0.3], TEAL);
  k.box("#a7a692", 161.55, 162.05, 0.02, 0.85, -0.6, -0.1);
  table(k, far, 161.3, 162.7, 0.2, 1.05, 0.8, far ? [] : [0.2], NAVY);
  // small stand with a grey panel
  for (const x of far ? [] : [162.35, 162.9]) for (const [z, h] of [[-1.45, 0.75], [-0.95, 1.1]]) P.pipe([x, 0, z], [x, h, z], 0.015);
  sheet(P, STEEL, slope(P, 162.62, 0.75, -1.45, "-z", 0.6), -0.32, 0.32, 0, 0.6, 0.02, 0.012);
  k.box(CARTON, 159.35, 159.75, 0.01, 0.26, -0.5, -0.2);
  if (far) return;
  for (const z of [-1.4, -1.15]) rail(k, far, 159.33, 161.52, 0.9, 0.88, z);
  k.box("#8d8c7a", 161.54, 162.06, 0.85, 0.88, -0.61, -0.09);
  k.box(JOINT, 162.052, 162.056, 0.3, 0.6, -0.5, -0.2);
  // open flaps
  for (const [a, b] of [[159.35, 159.23], [159.75, 159.87]]) k.quad("#c9a06c", [[a, 0.26, -0.5], [a, 0.26, -0.2], [b, 0.2, -0.2], [b, 0.2, -0.5]]);
  k.quad("#5b4630", [[159.37, 0.263, -0.48], [159.37, 0.263, -0.22], [159.73, 0.263, -0.22], [159.73, 0.263, -0.48]]);
  k.box("#c6996a", 159.42, 159.7, 0.01, 0.17, -0.12, 0.12);
  k.box("#33393f", 161.32, 162.68, 0.8, 0.806, 0.22, 1.03);
  paper(P, P.axes(161.7, 0.9, "+z"), -0.1, 0.58, 0.2, 0.14, 0.155);
  for (const [x, z, c] of [[160.4, -0.4, "#c8cdd0"], [160.75, -0.25, "#3b4146"], [161.05, -0.4, CARTON]]) k.box(c, x, x + 0.18, 0.78, 0.86, z, z + 0.14);
}

/** blue rack: three steps of sloping blue boards with a row of white part labels each, cartons beside it */
function labelRack(k, far, P) {
  const [x0, x1] = [158.75, 160.55];
  for (let s = 0; s < 3; s++) {
    const m = slope(P, (x0 + x1) / 2, 0.62 + s * 0.32, 2.55 + s * 0.5, "-z", 0.45);
    const h = (x1 - x0) / 2;
    sheet(P, BLUE, m, -h, h, 0, 0.54, 0, 0.015);
    if (far) continue;
    for (const v of [0.08, 0.32]) for (let i = 0; i < 6; i++) {
      const u = -h + 0.1 + i * 0.285;
      P.card(WHITE, m, u, u + 0.17, v, v + 0.13, 0.005);
      P.card("#23272b", m, u + 0.05, u + 0.12, v + 0.045, v + 0.075, 0.008, 0.012); // picture of the part
    }
    P.card("#163f87", m, -h, h, 0.258, 0.27, 0.004);
  }
  for (const x of [x0, (x0 + x1) / 2, x1]) for (const [z, h] of [[2.56, 0.6], [4.02, 1.46]]) k.box("#22448c", x - 0.02, x + 0.02, 0, h, z - 0.02, z + 0.02);
  for (const x of [x0, x1]) beam(k, "#22448c", [x, 0.58, 2.56], [x, 1.44, 4.02], 0.02);
  k.box("#22448c", x0, x1, 0.25, 0.28, 2.56, 4.02);
  // shelf at the wall with cartons
  k.box(STEEL, 158, 158.6, 0.84, 0.87, 2.5, 4.05);
  for (const z of [2.5, 4.01]) for (const x of [158, 158.56]) k.box(STEEL, x, x + 0.04, 0, 0.84, z, z + 0.04);
  for (const [z, c, h] of [[2.55, "#2a2725", 0.2], [2.95, "#8c6b45", 0.26], [3.3, CARTON, 0.22], [3.65, "#c9a06c", 0.3]]) {
    k.box(c, 158.06, 158.52, 0.87, 0.87 + h, z, z + 0.31);
    if (!far) k.box("#d9c49a", 158.055, 158.525, 0.872 + h * 0.4, 0.875 + h * 0.6, z + 0.13, z + 0.18);
  }
}

// node scripts/model-line-kaizen.mjs = self-check: weight, floor of the area, free way to the stairs
if (process.argv[1]?.endsWith("model-line-kaizen.mjs")) {
  for (const far of [false, true]) {
    const out = kaizen(far);
    const tris = out.reduce((n, p) => n + p.I.length / 3, 0);
    if (tris > (far ? 1500 : 25000)) throw new Error(`kaizen corner too heavy: ${tris} triangles`);
    for (const p of out) for (let i = 0; i < p.I.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((v) => p.I[i + v] * 3);
      if (![a, b, c].every((v) => [0, 1, 2].every((n) => Number.isFinite(p.pos[v + n])))) throw new Error("kaizen corner: broken number");
      const [lo, hi] = [Math.min, Math.max].map((f) => [0, 1, 2].map((n) => f(p.pos[a + n], p.pos[b + n], p.pos[c + n])));
      if (lo[0] < 157.89 || hi[0] > 163.34 || lo[2] < -8.14 || hi[2] > 4.22) throw new Error(`kaizen corner leaves its floor: ${lo} .. ${hi}`);
      if (p.g === "floor_point_calls") continue;
      for (const [x0, x1, z0, z1] of [[157.9, 159.1, -3.36, 1.6], [157.9, 163.3, 1.15, 2.2]]) if (hi[0] > x0 && lo[0] < x1 && hi[2] > z0 && lo[2] < z1) throw new Error(`kaizen corner blocks the way to the stairs: ${p.mat.name} ${lo} .. ${hi}`);
    }
    console.log(far ? "far" : "near", tris, "triangles");
  }
}
