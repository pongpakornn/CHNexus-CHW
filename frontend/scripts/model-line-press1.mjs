// Front of press PM-400-01 (F3): mesh fence, control cabinet, bins, table of round blanks, robot table · drawn from นนท์'s photos (2026-12-17)
//   Plant axes (+X, +Z north). The photos look from the walkway (south) to the north: left = higher x.
import { kit } from "./model-line-edits.mjs";
import { steelBin } from "./model-line-zonem.mjs";
import { props } from "./model-line-props.mjs";

/** the old cream line before the press: part of ONE long line round F3, so it goes by triangle (all three corners in the box), tris, m2 = self-check */
export const DROP_P1 = [{ node: "floor_lanes", mat: /^web_M_LinePaint_Yellow$/, box: [60.7, 73.2, -43.15, -42.55], tris: 6, m2: 1.273 }];

const [AMBER, MESH, WIRE, STEEL, GREEN, TABLE] = ["#d69a22", "#cf942880", "#b9801f", "#b9bec1", "#1f7a5c", "#16806a"];
const [PAPER, BLACK, BLUE, NAVY, WINE, YELLOW] = ["#eef1f0", "#1b1c1e", "#2c62bd", "#27548c", "#8c1f2d", "#f0b21c"];
const [ORANGE, LINE, PLATE, LIME, INK] = ["#e0772a", "#e9e9e4", "#54585b", "#9fd046", "#8795a3"];
const [WALL, CORNER, FENCE, GATE] = [72.6, 64.3, -43.75, -42.7]; // fence: wall -> corner -> north to the gate
const EDGE = -44.9; // middle of the orange line · the walkway begins at -45.9

/** things that can be moved (model-line-move.mjs) · the mesh fence = one prop per straight side with what hangs on it */
export const MOVE = [
  { id: "FX-P1-BOX-NC", name: "NC BOX", th: "กล่องเหล็ก NC", box: [63.05, 63.91, -44.75, -43.8] },
  { id: "FX-P1-BOX-NG", name: "NG BOX", th: "กล่องเหล็ก NG", box: [63.88, 64.74, -44.75, -43.8] },
  { id: "FX-P1-TRAY-STACK", name: "BLACK TRAY STACK", th: "กองถาดดำ", box: [64.74, 65.45, -44.62, -43.8] },
  { id: "FX-P1-BIN-SCRAP", name: "STEEL BIN SMALL PARTS", th: "ถังเหล็กใส่ชิ้นงาน", box: [65.4, 66.82, -44.8, -43.76] },
  { id: "FX-P1-ROLLER-STAND", name: "ROLLER STAND", th: "แท่นรางลูกกลิ้ง", box: [66.9, 67.85, -44.62, -43.82] },
  { id: "FX-P1-CABINET", name: "CONTROL CABINET", th: "ตู้ควบคุม", box: [67.92, 68.98, -44.52, -43.9] },
  { id: "FX-P1-BOARD", name: "A-STAND BOARD", th: "บอร์ดขาตั้ง", box: [71.72, 72.58, -44.45, -43.83] },
  { id: "FX-P1-BLANKS", name: "BLANK TABLE", th: "โต๊ะวางแผ่นเหล็กกลม", box: [63.05, 64.0, -43.78, -42.8] },
  { id: "FX-P1-BIN-DISC", name: "STEEL BIN DISCS", th: "ถังเหล็กใส่จาน", box: [65.72, 67.18, -43.66, -42.58], y: [0, 1] },
  { id: "FX-P1-BIN-EMPTY", name: "STEEL BIN", th: "ถังเหล็กเปล่า", box: [67.22, 68.68, -43.66, -42.58] },
  { id: "FX-P1-FAN", name: "FAN", th: "พัดลมขาตั้ง", box: [64.8, 65.95, -43.62, -43.08] },
  { id: "FX-P1-ROBOT-TABLE", name: "ROBOT TABLE", th: "โต๊ะหน้าหุ่นยนต์", box: [69.05, 72.3, -43.5, -41.7] },
  { id: "FX-P1-FENCE-GATE", name: "FENCE GATE", th: "รั้วตาข่ายข้างประตู", box: [63.45, 64.34, -42.82, -42.6] },
  { id: "FX-P1-FENCE-SIDE", name: "FENCE SIDE", th: "รั้วตาข่ายด้านข้าง", box: [64.18, 64.42, -43.73, -42.65] },
  { id: "FX-P1-FENCE-FRONT", name: "FENCE FRONT", th: "รั้วตาข่ายด้านหน้า", box: [64.2, 72.66, -43.95, -43.6] },
];

export function press1Front(far) {
  const k = kit();
  const P = props(k, far);
  /** axes of a thing that looks to the walkway: u = to the right = lower x */
  const south = (x, z, y) => P.axes(x, z, "-z", y);
  floor(k, far);
  fence(k, far, P);
  papers(far, P, south);
  cabinet(far, P, south(68.45, -44.2));
  outside(k, far, P, south);
  blanks(k, far);
  inside(k, far, P, south);
  return k.out("area_F3_press1_front", true);
}

function floor(k, far) {
  const [x0, x1, c, c0] = [62.93, 73.1, 0.5, 0.3]; // x0 = the dashed line of model-line-press1-side.mjs goes on from here
  const way = (o) => [[x1 - o, -42.6], [x1 - o, EDGE + c], [x1 - c, EDGE + o], [x0 + c0, EDGE + o], [x0 + o, EDGE + c0], [x0 + o, -42.6]];
  /** every piece = a quad between two offset ways, so the corners close */
  const draw = (color, o, w, y) => {
    const [a, b] = [way(o - w / 2), way(o + w / 2)];
    for (let i = 0; i < 5; i++) k.quad(color, [a[i], a[i + 1], b[i + 1], b[i]].map(([x, z]) => [x, y, z]));
  };
  draw(ORANGE, 0, 0.1, 0.03);
  if (far) return;
  draw(LINE, 0.085, 0.05, 0.03);
  // yellow corner marks of two free places at the left
  for (const [x, z, sx, sz] of [[71.6, -44.6, -1, 1], [70.95, -44.6, 1, 1], [71.6, -44.1, -1, -1], [70.95, -44.1, 1, -1]]) {
    k.strip(YELLOW, [x - sx * 0.02, z], [x + sx * 0.14, z], 0.04, 0.03);
    k.strip(YELLOW, [x, z + sz * 0.02], [x, z + sz * 0.14], 0.04, 0.03);
  }
}

/** mesh panels between square posts: see-through sheet + some real wires */
function fence(k, far, P) {
  const H = 1.62;
  const run = (a, b, n, high = H) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const at = (t, y, o = 0) => [a[0] + ((b[0] - a[0]) * t) / l + ((b[1] - a[1]) / l) * o, y, a[1] + ((b[1] - a[1]) * t) / l - ((b[0] - a[0]) / l) * o];
    const bar = (t0, t1, y0, y1, w) => {
      const v = [[t0, y0, -w], [t1, y0, -w], [t1, y1, -w], [t0, y1, -w], [t0, y0, w], [t1, y0, w], [t1, y1, w], [t0, y1, w]].map(([t, y, o]) => at(t, y, o));
      for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [3, 2, 6, 7], [1, 0, 4, 5], [4, 0, 3, 7], [1, 5, 6, 2]]) k.quad(AMBER, f.map((i) => v[i]));
    };
    for (let i = 0; i <= n; i++) bar((l * i) / n - 0.022, (l * i) / n + 0.022, 0, high, 0.022);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(l * i) / n + 0.022, (l * (i + 1)) / n - 0.022];
      for (const y of far ? [high - 0.04] : [0.1, 0.84, high - 0.04]) bar(t0, t1, y, y + 0.035, 0.016);
      k.quad(MESH, [at(t0, 0.12), at(t1, 0.12), at(t1, high - 0.04), at(t0, high - 0.04)]);
      if (far) continue;
      // diagonal wires, both ways
      const h = high - 0.16;
      for (let s = -h; s < t1 - t0; s += 0.12) {
        const [p, q] = [Math.max(0, s), Math.min(t1 - t0, s + h)];
        if (q - p < 0.03) continue;
        k.wire(WIRE, at(t0 + p, 0.12 + p - s), at(t0 + q, 0.12 + q - s), 0.0035);
        k.wire(WIRE, at(t1 - p, 0.12 + p - s), at(t1 - q, 0.12 + q - s), 0.0035);
      }
    }
  };
  run([WALL, FENCE], [CORNER, FENCE], 5);
  run([CORNER, FENCE + 0.05], [CORNER, GATE], 1);
  run([CORNER - 0.05, GATE], [63.55, GATE], 1, 1.95);
  if (far) return;
  P.pipe([66.1, 0.12, FENCE - 0.05], [67.2, 0.82, FENCE - 0.05], 0.015, AMBER);
}

function papers(far, P, south) {
  /** paper with lines in a coloured frame */
  const sheet = (m, u, y, w, h, frame, rows = 5, o = 0) => {
    if (frame) P.card(frame, m, u - w / 2 - 0.02, u + w / 2 + 0.02, y - 0.02, y + h + 0.02, o);
    P.card(PAPER, m, u - w / 2, u + w / 2, y, y + h, o + 0.004);
    if (!far) for (let i = 0; i < rows; i++) P.card(INK, m, u - w * 0.42, u + w * (0.42 - 0.13 * (i % 3)), y + (h * (i + 0.6)) / (rows + 1), y + (h * (i + 0.6)) / (rows + 1) + h * 0.03, o + 0.007);
  };
  const m = south(WALL, FENCE - 0.03);
  for (const [u, name, kind] of [[1.2, "RT50", "4x2 RH/LH"], [2.45, "RP00", "4x2 RH/LH"]]) {
    P.card(GREEN, m, u - 0.22, u + 0.22, 0.95, 1.21, 0);
    P.card(PAPER, m, u - 0.2, u + 0.2, 0.97, 1.16, 0.004);
    if (far) continue;
    P.write(BLACK, m, "JIG", 0.055, u, 1.105, 0.007);
    P.write(BLACK, m, name, 0.042, u, 1.045, 0.007);
    P.write(BLACK, m, kind, 0.03, u, 0.99, 0.007);
  }
  sheet(m, 3.35, 1.0, 0.5, 0.26, BLUE);
  sheet(m, 3.32, 1.35, 0.24, 0.13, "", 2);
  for (const [u, w] of [[4.0, 0.34], [4.42, 0.4], [4.85, 0.36]]) sheet(m, u, 1.2, w, 0.25, u > 4.8 ? BLUE : "", 5);
  // rail with gloves
  P.solid(AMBER, m, 0.75, 3.1, 0.8, 0.83, 0.03, 0.05, far ? "FT" : "FKTD");
  const gloves = ["#24402f", "#2b4a36", "#24402f", "#8fae2e", "#93b22f", "#2b4a36", "#8aa92c", "#24402f"];
  gloves.forEach((c, i) => {
    const u = 0.95 + i * 0.27;
    P.card(c, m, u - 0.11, u + 0.11, 0.5, 0.8, 0.055);
    if (!far) for (let f = 0; f < 4; f++) P.card(c, m, u - 0.11 + f * 0.058, u - 0.065 + f * 0.058, 0.36 + (f % 3) * 0.02, 0.5, 0.055);
  });
  // blue sheet and a cloth bag over the fence
  P.card("#4d7fd0", m, 5.5, 6.85, 1.2, 1.5, 0.02, 0.03);
  P.card("#3f70c2", m, 5.55, 6.9, 1.42, 1.58, 0.028, 0.035);
  if (!far) {
    P.solid("#c9bfa8", m, 5.62, 6.15, 0.86, 1.14, 0.02, 0.12, "FLRTD");
    P.card("#b7ac94", m, 5.7, 6.05, 0.92, 1.08, 0.123, 0.02);
  }
  // paper holder on the short side, instruction board on the column at the gate
  const side = P.axes(CORNER - 0.03, -43.3, "-x");
  sheet(side, 0.1, 0.95, 0.26, 0.34, BLUE);
  const g = south(63.93, GATE - 0.03);
  P.card(GREEN, g, -0.3, 0.3, 0.55, 1.88, 0);
  for (const [y, h] of [[0.6, 0.36], [1.0, 0.34], [1.38, 0.34]]) sheet(g, 0, y, 0.5, h, "", 5, 0.002);
  if (!far) for (const [u, y] of [[-0.14, 1.45], [0.1, 1.45], [-0.14, 1.08], [0.1, 0.68]]) P.card("#5f87a8", g, u - 0.05, u + 0.05, y, y + 0.16, 0.012);
  // A stand with the green framed board at the wall
  const a = south(72.15, -44.05);
  const lean = (u, y, w) => a(u, y, w - 0.16 * (y / 1.5));
  const board = (c, u0, u1, y0, y1, o) => P.face(c, lean, [[u0, y0, o], [u1, y0, o], [u1, y1, o], [u0, y1, o]]);
  board(GREEN, -0.36, 0.36, 0.5, 1.5, 0);
  board(PAPER, -0.32, 0.32, 0.54, 1.46, 0.005);
  board("#c63a34", -0.28, -0.2, 1.36, 1.43, 0.009);
  if (!far) for (let i = 0; i < 12; i++) board(i % 3 ? "#8fa0ab" : "#5d7380", -0.27 + (i % 3) * 0.19, -0.12 + (i % 3) * 0.19, 0.6 + Math.floor(i / 3) * 0.18, 0.72 + Math.floor(i / 3) * 0.18, 0.009);
  for (const u of [-0.34, 0.34]) {
    P.pipe(a(u, 0.02, 0), lean(u, 1.5, -0.012), 0.013, GREEN);
    P.pipe(a(u, 0.02, -0.02), a(u, 0.02, 0.3), 0.013, GREEN);
  }
  P.pipe(a(-0.34, 0.02, 0.3), a(0.34, 0.02, 0.3), 0.013, GREEN);
}

/** stainless control cabinet: doors below, desk, sloping face with the yellow screen */
function cabinet(far, P, m) {
  const [W, D] = [0.45, 0.24];
  P.solid(STEEL, m, -W, W, 0.05, 0.82, -D, D, "FKLRT");
  P.solid("#8b9195", m, -W + 0.03, W - 0.03, 0, 0.05, -D + 0.03, D - 0.03, "FLR");
  const [y0, y1, f0, f1, b] = [0.82, 1.3, 0.06, -0.08, -D + 0.01];
  const [U, slope] = [0.4, (y) => f0 + ((f1 - f0) * (y - y0)) / (y1 - y0)];
  P.face("#aeb4b8", m, [[-U, y0, f0], [U, y0, f0], [U, y1, f1], [-U, y1, f1]]);
  P.face(STEEL, m, [[-U, y1, f1], [U, y1, f1], [U, y1, b], [-U, y1, b]]);
  P.face(STEEL, m, [[U, y0, b], [-U, y0, b], [-U, y1, b], [U, y1, b]]);
  for (const s of [-1, 1]) P.face("#9da3a7", m, [[s * U, y0, b], [s * U, y0, f0], [s * U, y1, f1], [s * U, y1, b]]);
  const on = (c, u0, u1, v0, v1, o) => P.face(c, m, [[u0, v0, slope(v0) + o], [u1, v0, slope(v0) + o], [u1, v1, slope(v1) + o], [u0, v1, slope(v1) + o]]);
  on(YELLOW, -0.34, 0.02, 0.94, 1.24, 0.006);
  on("#3b4a45", -0.29, -0.03, 0.98, 1.2, 0.01);
  if (far) return;
  on("#76a08f", -0.27, -0.12, 1.08, 1.18, 0.014);
  on("#c9d3b0", -0.27, -0.06, 1.0, 1.05, 0.014);
  P.card("#7d8488", m, -0.003, 0.003, 0.08, 0.79, D + 0.003);
  for (const u of [-0.04, 0.025]) P.card("#4d5256", m, u, u + 0.018, 0.42, 0.54, D + 0.005);
  const round = (c, u, y, r, o) => { for (let i = 0; i < 8; i++) { const p = (n) => [u + r * Math.cos((n * Math.PI) / 4), y + r * Math.sin((n * Math.PI) / 4), slope(y) + o]; P.face(c, m, [p(i), p(i + 1), [u, y, slope(y) + o + 0.012]]); } };
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) round(["#c8342c", "#e8ebe9", "#2c9a5a", "#2b2d30", "#d8b02c"][(r * 2 + c) % 5], 0.08 + c * 0.066, 0.98 + r * 0.105, r ? 0.018 : 0.023, 0.008);
  P.solid(PAPER, m, -0.4, -0.14, 0.823, 0.835, 0.09, 0.21, "FLRT"); // note and cloth on the desk
  P.solid("#d6d2c6", m, -0.1, 0.1, 0.823, 0.85, 0.1, 0.19, "FLRT");
  P.pipe(m(0.3, 1.3, -0.15), m(0.3, 1.46, -0.15), 0.012, "#55595c");
}

function outside(k, far, P, south) {
  // blue stand with two roller lanes
  const [x0, x1, z0, z1, y] = [66.95, 67.8, -44.55, -43.86, 0.78];
  for (const [a, b] of [[x1 - 0.4, x1], [x0, x0 + 0.4]]) {
    P.lanes(a, b, z0, z1, { n: 1, y, color: NAVY, legs: false });
    for (const x of [a + 0.018, b - 0.018]) {
      for (const z of [z0 + 0.018, z1 - 0.018]) k.box(NAVY, x - 0.018, x + 0.018, 0, y - 0.066, z - 0.018, z + 0.018);
      if (!far) k.box(NAVY, x - 0.015, x + 0.015, 0.16, 0.19, z0 + 0.037, z1 - 0.037);
    }
    if (far) continue;
    for (const z of [z0 + 0.018, z1 - 0.018]) k.box(NAVY, a + 0.037, b - 0.037, 0.16, 0.19, z - 0.015, z + 0.015);
  }
  // green steel bin with small parts
  const bin = [66.1, -44.26];
  steelBin(k, far, ...bin, { casters: false });
  const rnd = (n) => { const q = Math.sin(n * 12.99) * 43758.5; return q - Math.floor(q); };
  P.flat("#4b4f52", P.axes(...bin, "+z"), -0.59, 0.59, 0.5, -0.39, 0.39);
  if (!far) for (let i = 0; i < 60; i++) {
    const [u, w, t, s] = [(i % 10) * 0.112 - 0.5 + rnd(i) * 0.04, Math.floor(i / 10) * 0.125 - 0.31 + rnd(i + 70) * 0.04, rnd(i + 9) * 6.3, 0.045 + rnd(i + 30) * 0.02];
    const [c, d, h] = [Math.cos(t), Math.sin(t), 0.52 + rnd(i + 50) * 0.05];
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [bin[0] + u + (a * c - b * d) * s, h + a * 0.018 + b * 0.01, bin[1] + w + (a * d + b * c) * s * 0.75]);
    k.quad(["#7d8387", "#646a6e", "#8f9599"][i % 3], q);
    k.quad("#44484b", [q[0], q[1], [q[1][0], 0.503, q[1][2]], [q[0][0], 0.503, q[0][2]]]);
  }
  // black trays on a steel plate
  const t = south(65.08, -44.2);
  P.solid(PLATE, t, -0.33, 0.33, 0.09, 0.12, -0.36, 0.36, "FKLRT");
  for (const u of [-0.28, 0.28]) for (const w of [-0.3, 0.3]) P.solid("#3b3f42", t, u - 0.035, u + 0.035, 0, 0.09, w - 0.035, w + 0.035, "FKLR");
  for (let i = 0; i < (far ? 1 : 5); i++) {
    const [b, h] = [0.122 + i * 0.075, far ? 0.37 : 0.052];
    P.solid(BLACK, t, -0.26, 0.26, b, b + h, -0.3, 0.3, "FKLR");
    if (!far) P.solid("#2d2f32", t, -0.285, 0.285, b + h, b + h + 0.02, -0.325, 0.325, "FKLRT");
  }
  P.flat("#b9bfc3", t, -0.25, 0.25, far ? 0.495 : 0.498, -0.29, 0.29);
  if (!far) for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) { const [u, w] = [-0.2 + c * 0.1, -0.24 + r * 0.096]; P.face((r + c) % 2 ? "#dfe4e6" : "#9aa1a5", t, [[u - 0.042, 0.502, w + 0.04], [u + 0.042, 0.502, w + 0.04], [u + 0.03, 0.525, w - 0.03], [u - 0.03, 0.525, w - 0.03]]); }
  // NG and NC steel boxes
  for (const [x, c, inner, name, note] of [[64.3, WINE, "#5e1420", "NG", "NG"], [63.49, YELLOW, "#b8820f", "NC", "NC"]]) {
    const m = south(x, -44.25);
    const [U, W, lo, hi] = [0.36, 0.38, 0.12, 0.62];
    for (const s of [-1, 1]) {
      P.solid(c, m, -U, U, lo, hi, s > 0 ? W - 0.02 : -W, s > 0 ? W : -W + 0.02, "FKTD");
      P.solid(c, m, s > 0 ? U - 0.02 : -U, s > 0 ? U : -U + 0.02, lo, hi, -W + 0.02, W - 0.02, "LRTD");
      for (const e of [-1, 1]) P.solid(c, m, s * U - 0.035, s * U + 0.035, 0, hi + 0.06, e * W - 0.035, e * W + 0.035, far ? "FKLRT" : "FKLRTD");
    }
    P.flat(inner, m, -U + 0.02, U - 0.02, far ? hi - 0.12 : lo + 0.03, -W + 0.02, W - 0.02);
    if (far) continue;
    P.card(name === "NC" ? "#ffe36a" : PAPER, m, -0.14, 0.14, 0.26, 0.5, W + 0.004);
    P.write(name === "NC" ? BLACK : "#b3202c", m, note, 0.12, 0, 0.32, W + 0.008);
    P.card(INK, m, -0.1, 0.1, 0.285, 0.293, W + 0.008);
    if (name === "NG") {
      // one pressed plate, leaning on the rim
      const p = (u, v, o = 0) => m(u, 0.56 - v * 0.5 + o * 0.85, v * 0.82 + o * 0.5);
      const ring = [[-0.2, -0.28], [0.2, -0.28], [0.27, -0.21], [0.27, 0.21], [0.2, 0.28], [-0.2, 0.28], [-0.27, 0.21], [-0.27, -0.21]];
      ring.forEach((a, i) => { const b = ring[(i + 1) % 8]; k.tri("#b4babd", [p(...a), p(...b), p(0, 0)]); k.quad("#7f868a", [p(...a, -0.02), p(...b, -0.02), p(...b), p(...a)]); });
      for (let i = 0; i < 12; i++) { const q = (n, r) => p(r * Math.cos((n * Math.PI) / 6), r * Math.sin((n * Math.PI) / 6), 0.005); k.quad("#858c90", [q(i, 0.11), q(i + 1, 0.11), q(i + 1, 0.125), q(i, 0.125)]); }
      for (const u of [-0.04, 0.03]) k.quad("#858c90", [p(u, -0.06, 0.005), p(u + 0.02, -0.06, 0.005), p(u + 0.02, 0.06, 0.005), p(u, 0.06, 0.005)]);
    } else for (let i = 0; i < 5; i++) P.solid(i % 2 ? "#8d8a83" : "#6c6a66", m, -0.26 + i * 0.02, 0.2 - i * 0.03, 0.2 + i * 0.05, 0.23 + i * 0.05, -0.2 + i * 0.07, -0.12 + i * 0.07, "FKLRT");
  }
}

/** green table right of the corner: chequered plate, round blanks between blue posts */
function blanks(k, far) {
  const [x0, x1, z0, z1, top] = [63.1, 63.95, -43.72, -42.85, 0.72];
  const [FRAME, DECK] = ["#1c5f52", "#3d9b83"];
  k.box(DECK, x0, x1, top - 0.02, top, z0, z1);
  for (const x of [x0 + 0.02, x1 - 0.02]) {
    for (const z of [z0 + 0.02, z1 - 0.02]) k.box(FRAME, x - 0.02, x + 0.02, 0, top - 0.02, z - 0.02, z + 0.02);
    if (!far) for (const y of [0.18, top - 0.065]) k.box(FRAME, x - 0.015, x + 0.015, y, y + 0.04, z0 + 0.04, z1 - 0.04);
  }
  if (!far) for (const z of [z0 + 0.02, z1 - 0.02]) for (const y of [0.18, top - 0.065]) k.box(FRAME, x0 + 0.04, x1 - 0.04, y, y + 0.04, z - 0.015, z + 0.015);
  if (!far) for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
    const [x, z, s] = [x0 + 0.04 + i * 0.07, z0 + 0.045 + j * 0.071, (i + j) % 2 ? 1 : -1];
    k.quad("#62b89f", [[x - 0.018, top + 0.003, z - s * 0.018 - 0.004], [x - 0.018, top + 0.003, z - s * 0.018 + 0.004], [x + 0.018, top + 0.003, z + s * 0.018 + 0.004], [x + 0.018, top + 0.003, z + s * 0.018 - 0.004]]);
  }
  const N = far ? 8 : 18;
  const x = (x0 + x1) / 2;
  for (const [z, n] of [[-43.5, 7], [-43.08, 8]]) {
    for (const [s, t] of [[-1, 0], [1, 0]]) k.box(FRAME, x + s * 0.12 - 0.02, x + s * 0.12 + 0.02, top + 0.004 + t, top + 0.05, z - 0.19, z + 0.19);
    const p = (i, y, r) => [x + r * Math.cos((i * 2 * Math.PI) / N), y, z - r * Math.sin((i * 2 * Math.PI) / N)];
    const layers = far ? 1 : n;
    const h = far ? n * 0.024 : 0.018;
    for (let l = 0; l < layers; l++) {
      const b = top + 0.052 + l * 0.024;
      const r = 0.2 - (l % 2) * 0.006;
      for (let i = 0; i < N; i++) {
        k.quad(l % 2 ? "#7e858a" : "#949b9f", [p(i, b, r), p(i + 1, b, r), p(i + 1, b + h, r), p(i, b + h, r)]);
        if (l === layers - 1) k.tri("#b3b9bc", [p(i, b + h, r), p(i + 1, b + h, r), [x, b + h, z]]);
        else k.quad("#6b7175", [p(i, b + h, r), p(i + 1, b + h, r), p(i + 1, b + h, r - 0.02), p(i, b + h, r - 0.02)]);
      }
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [-43.66, -43.29, -42.91]) k.box(NAVY, x + s * 0.235 - 0.016, x + s * 0.235 + 0.016, top, top + 0.42, z - 0.016, z + 0.016);
    k.box(NAVY, x + s * 0.235 - 0.016, x + s * 0.235 + 0.016, top + 0.42, top + 0.45, -43.68, -42.89);
  }
}

function inside(k, far, P, south) {
  // two green bins before the press, one with discs
  steelBin(k, far, 67.95, -43.12, { casters: false });
  steelBin(k, far, 66.45, -43.12, { casters: false, discs: true });
  // robot table: green frame, dark top, black / yellow stripes to the fence
  const [x0, x1, z0, z1, top] = [69.1, 71.9, -43.4, -41.75, 0.78];
  k.box(TABLE, x0, x1, top - 0.1, top - 0.02, z0, z1);
  k.box("#3f4345", x0 + 0.03, x1 - 0.03, top - 0.02, top, z0 + 0.03, z1 - 0.03);
  for (const x of [x0 + 0.06, (x0 + x1) / 2, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.06]) k.box(TABLE, x - 0.05, x + 0.05, 0, top - 0.1, z - 0.05, z + 0.05);
  const m = south((x0 + x1) / 2, z0 - 0.003);
  P.card(BLACK, m, -1.3, 1.3, 0.3, 0.52, 0);
  if (far) return fan(k, far, P);
  for (let i = 0; i < 12; i++) { const u = -1.26 + i * 0.21; P.face(YELLOW, m, [[u, 0.3, 0.004], [u + 0.1, 0.3, 0.004], [u + 0.2, 0.52, 0.004], [u + 0.1, 0.52, 0.004]]); }
  // ladder-like rack, plates, coils of cable on the table
  for (const z of [-43.22, -42.98]) k.box(STEEL, 69.4, 71.2, top + 0.003, top + 0.06, z - 0.02, z + 0.02);
  for (let x = 69.5; x < 71.2; x += 0.15) k.box("#9aa0a4", x, x + 0.04, top + 0.06, top + 0.075, -43.2, -43);
  k.box("#c7b899", 69.5, 69.85, top + 0.003, top + 0.07, -42.6, -42.35);
  k.box("#a3a9ad", 70.1, 70.75, top + 0.003, top + 0.04, -42.3, -42.1);
  for (const [cx, cz, r, n] of [[71.45, -42.5, 0.26, 4], [70.5, -42.62, 0.2, 3]]) for (let l = 0; l < n; l++) for (let i = 0; i < 14; i++) {
    const p = (q) => [cx + (r - l * 0.03) * Math.cos((q * Math.PI) / 7) + l * 0.02, top + 0.02 + l * 0.018 + 0.008 * Math.sin(q * 2), cz + (r - l * 0.025) * Math.sin((q * Math.PI) / 7)];
    k.wire(l % 2 ? "#2a2c2f" : "#3a3330", p(i), p(i + 1), 0.011);
  }
  for (const [a, b] of [[[71.45, 0.8, -42.24], [71.95, 0.78, -42.1]], [[71.95, 0.78, -42.1], [72.02, 0.02, -42.2]], [[71.6, 0.8, -42.75], [71.95, 0.8, -42.9]], [[71.95, 0.8, -42.9], [72.05, 0.02, -43]], [[72.02, 0.02, -42.2], [72.2, 0.02, -43.3]]]) k.wire(BLACK, a, b, 0.014);
  // grey boxes on the wall side
  k.box("#c7c2b4", 72.4, 72.62, 0.95, 1.5, -42.75, -42.3);
  k.box("#b5b0a3", 72.45, 72.62, 1.65, 1.95, -43.3, -43.05);
  fan(k, far, P);
}

/** big fan in a green frame on a light green post, blows to the press */
function fan(k, far, P) {
  const [x, z, y] = [65.05, -43.35, 1.75];
  P.pipe([x, 0.02, z], [x, 2.3, z], 0.032, LIME);
  P.solid(LIME, P.axes(x, z, "-z"), -0.2, 0.2, 0, 0.02, -0.2, 0.2, "FKLRT");
  const m = P.axes(x + 0.45, z, "-z");
  const [S, D] = [0.38, 0.11];
  for (const s of [-1, 1]) {
    P.solid("#2f8f5a", m, -S, S, y + s * S - 0.02, y + s * S + 0.02, -D, D, "FKTD");
    P.solid("#2f8f5a", m, s * S - 0.02, s * S + 0.02, y - S + 0.02, y + S - 0.02, -D, D, "FKLR");
    P.pipe([x, y + s * S * 0.8, z], [x + 0.08, y + s * S * 0.8, z], 0.02, LIME);
  }
  const N = far ? 8 : 20;
  const p = (i, r, w) => [r * Math.cos((i * 2 * Math.PI) / N), y + r * Math.sin((i * 2 * Math.PI) / N), w];
  for (let i = 0; i < N; i++) {
    P.face("#5a1f26", m, [p(i, 0.31, 0), p(i + 1, 0.31, 0), [0, y, 0]]);
    if (far) continue;
    for (const [r, w] of [[0.34, 0.06], [0.25, 0.085], [0.16, 0.095]]) P.face("#8f979c", m, [p(i, r, w), p(i + 1, r, w), p(i + 1, r - 0.012, w), p(i, r - 0.012, w)]);
    P.face("#7c8489", m, [p(i, 0.35, -0.08), p(i + 1, 0.35, -0.08), p(i + 1, 0.35, 0.06), p(i, 0.35, 0.06)]);
    P.face("#d4d8da", m, [p(i, 0.08, 0.1), p(i + 1, 0.08, 0.1), [0, y, 0.115]]);
  }
  if (far) return;
  for (let b = 0; b < 6; b++) { const a = (b * Math.PI) / 3; const q = (r, t, w) => [r * Math.cos(a + t), y + r * Math.sin(a + t), w]; P.face("#8d2f38", m, [q(0.07, 0, 0.02), q(0.3, 0.12, 0.02), q(0.3, 0.75, 0.045), q(0.07, 0.9, 0.04)]); }
  for (const u of [-0.16, 0.13]) P.solid("#9aa2a7", m, u, u + 0.03, y - S + 0.02, y + S - 0.02, 0.115, 0.125, "FLR");
  for (const v of [-0.16, 0.13]) P.solid("#9aa2a7", m, -S + 0.02, S - 0.02, y + v, y + v + 0.03, 0.126, 0.134, "FTD");
}
