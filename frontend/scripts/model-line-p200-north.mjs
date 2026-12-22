// PRESS 1, row of PM-200-16: line of PM-200-31 (bay F2) and the corner to the main aisle with the die cart · drawn from นนท์'s photos 99 - 101 and videos d, e (2026-12-17)
//   +X = west (aisle side of the row), +Z = north (main aisle). Corner x 34..42.2, z -16..-11.9 = ground of the widened aisle, south of its road (z -11.75). Every thing is built of its own loose parts (MOVE table).
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";
import { barFence, frameFan, scannerStand, sheet } from "./model-line-p200-mid.mjs";
import { coilStand } from "./model-line-p200-south.mjs";

const [ORANGE, LINE, GREY, AMBER, AMBER2] = ["#e0772a", "#e6e8e2", "#53575a", "#e58f14", "#c2740f"];
const [BLUE, BLUE2, NAVY, PAPER, INK, RED, MAROON, YELLOW, GREEN] = ["#1b64b4", "#134a88", "#1f3f86", "#f2f4f1", "#1a1c1f", "#cc2f2c", "#84222a", "#e8c81e", "#1c7a63"];
const [IRON, IRON2, IRON3, PIT, PLATE, STEEL, RUST, RUST2, DARK, WHITE] = ["#2c2e31", "#3b3e41", "#222427", "#121315", "#7e8285", "#a7adb0", "#5a4038", "#46332e", "#26211f", "#e9e9e4"];

const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 2.3)) * 43758.5; return s - Math.floor(s); };

/** round parts with more sides than props.pipe · far = 5 sides */
function rounds(k, far) {
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const unit = (v) => v.map((c) => c / Math.hypot(...v));
  const rings = (color, list, n) => { // list = [middle, radius, e, f]
    const at = ([o, r, e, f], i) => o.map((c, j) => c + r * (e[j] * Math.cos((i * 2 * Math.PI) / n) + f[j] * Math.sin((i * 2 * Math.PI) / n)));
    for (let q = 1; q < list.length; q++) for (let i = 0; i < n; i++) k.quad(typeof color === "function" ? color(q) : color, [at(list[q - 1], i), at(list[q - 1], i + 1), at(list[q], i + 1), at(list[q], i)]);
    return at;
  };
  /** straight round bar from a to b, caps on both ends */
  const cyl = (color, a, b, r, { n = 14, cap = color } = {}) => {
    if (far) n = 5;
    const t = unit(b.map((v, i) => v - a[i]));
    const e = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const f = cross(t, e);
    const at = rings(color, [[a, r, e, f], [b, r, e, f]], n);
    if (cap && !far) for (const o of [a, b]) for (let i = 0; i < n; i++) k.tri(cap, [at([o, r, e, f], i), at([o, r, e, f], i + 1), o]);
  };
  /** turned part standing upright: profile [[radius, y, colour of the piece below], ...] */
  const lathe = (x, z, profile, n = 18) => rings((q) => profile[q][2], profile.map(([r, y]) => [[x, y, z], r, [1, 0, 0], [0, 0, 1]]), far ? 6 : n);
  /** bent hose or cable through the points, soft corners */
  const hose = (color, pts, r = 0.012, { n = 6, part = 4 } = {}) => {
    if (far) return;
    const p = [pts[0], ...pts, pts.at(-1)];
    const way = [];
    for (let i = 1; i < p.length - 2; i++) for (let q = 0; q < part; q++) {
      const s = q / part;
      way.push(p[i].map((c, j) => 0.5 * (2 * c + (p[i + 1][j] - p[i - 1][j]) * s + (2 * p[i - 1][j] - 5 * c + 4 * p[i + 1][j] - p[i + 2][j]) * s * s + (3 * c - p[i - 1][j] - 3 * p[i + 1][j] + p[i + 2][j]) * s ** 3)));
    }
    way.push(pts.at(-1));
    let e = [0.31, 0.2, 0.93];
    rings(color, way.map((o, i) => {
      const t = unit(way[Math.min(i + 1, way.length - 1)].map((c, j) => c - way[Math.max(i - 1, 0)][j]));
      const f = unit(cross(t, e));
      e = cross(f, t);
      return [o, r, e, f];
    }), n);
  };
  return { cyl, lathe, hose };
}

/** things that can be moved (model-line-move.mjs) · not in it: blue pipe, sign and slings on the column, what hangs on the press, paint */
export const MOVE = [
  { id: "FX-P200N-SIGNPOST", name: "SIGN POST", th: "เสาป้าย + ไฟหมุน", box: [40.5, 41.5, -15.93, -15.25], not: (p) => p.hi[1] < 1 && p.lo[2] > -15.6 },
  { id: "FX-P200N-CONE", name: "CONE", th: "กรวยส้ม", box: [39.7, 40.16, -15.78, -15.32] },
  { id: "FX-P200N-SCRAP", name: "SCRAP BOX", th: "กระบะเศษเหล็ก", box: [39.96, 42.18, -15.42, -13.9] },
  { id: "FX-P200N-CART", name: "DIE CART", th: "รถขนแม่พิมพ์", box: [34.95, 36.75, -14.7, -13.1], y: [0.101, 1.2], not: (p) => p.hi[0] < 35.1 || (p.hi[1] < 0.26 && p.lo[0] < 34.7) },
  { id: "FX-P200N-TRACK", name: "DIE CART TRACK", th: "รางรถแม่พิมพ์", box: [34.3, 39.5, -14.65, -13.2] },
  { id: "FX-P200N-GUARD-W", name: "GUARD RAIL SIDE", th: "ราวกันชนขาวแดงด้านข้าง", box: [39.74, 39.97, -15.08, -12.66] },
  { id: "FX-P200N-GUARD-N", name: "GUARD RAIL FRONT", th: "ราวกันชนขาวแดงด้านถนน", box: [34.4, 39.9, -12.85, -12.6] },
  { id: "FX-P200N-GUARD-S", name: "GUARD RAIL LOW", th: "ราวเตี้ยขาวแดง", box: [34.4, 39.85, -15.22, -14.94] },
  { id: "FX-P200N-POSTER", name: "CHR POSTER", th: "บอร์ดโปสเตอร์ CHR", box: [35.45, 36.05, -16.58, -16.12] },
  { id: "FX-P200N-TANK", name: "AIR TANK", th: "ถังลม", box: [35.2, 36.99, -17.75, -16.15], y: [-0.02, 1.6] },
  { id: "FX-P200N-FENCE-N", name: "FENCE NORTH", th: "รั้วเหลือง + ป้ายความปลอดภัย", box: [37.15, 40.84, -16.06, -15.85] },
  { id: "FX-P200N-FENCE-E", name: "FENCE COLUMN SIDE", th: "รั้วเหลืองข้างเสา", box: [37.15, 37.36, -17.62, -15.9] },
  { id: "FX-P200N-FENCE-W", name: "FENCE AISLE", th: "รั้วเหลือง + บอร์ดงาน", box: [40.6, 40.84, -20.87, -15.9] },
  { id: "FX-P200N-SCANNER", name: "SCANNER STAND", th: "ขาตั้งสแกนเนอร์", box: [40.5, 41.2, -21.5, -20.75] },
  { id: "FX-P200N-STEP-1", name: "STEP PLATE FEEDER", th: "แท่นเหยียบหน้าเครื่องป้อน", box: [39.8, 40.56, -20.15, -18.55], y: [0, 0.2] },
  { id: "FX-P200N-STEP-2", name: "STEP PLATE PRESS", th: "แท่นเหยียบหน้าเครื่องปั๊ม", box: [40.0, 40.72, -23.5, -22.4], y: [0, 0.2] },
  { id: "FX-P200N-NEXT", name: "NEXT PRODUCTION SIGN", th: "ป้าย Next Production", box: [41.6, 42.1, -19.0, -18.74] },
  { id: "FX-P200N-COILS", name: "COIL STAND", th: "แท่นคอยล์", box: [40.9, 42.1, -18.85, -17.1] },
  { id: "FX-P200N-DIE", name: "DIE SET", th: "แม่พิมพ์", box: [40.9, 42.1, -20.95, -19.05] },
  { id: "FX-P200N-SIDETABLE", name: "SIDE TABLE", th: "โต๊ะรับงาน + รางไหล", box: [38.5, 39.6, -26.1, -24.4], y: [0, 1.3] },
  { id: "FX-P200N-STACK-JATH", name: "TOTE STACK JATH", th: "กองกล่อง CHR-JATH", box: [37.6, 38.3, -25.75, -25.15] },
  { id: "FX-P200N-PALLET-STM", name: "TOTE PALLET STM", th: "พาเลทกล่อง CHR-STM", box: [41.0, 41.85, -25.35, -24.55], y: [0, 1.2] },
  { id: "FX-P200N-FAN", name: "FAN", th: "พัดลม + เสาเขียว", box: [39.9, 41.35, -25.1, -24.0], y: [1.7, 3.8] },
];

export function p200North(far) {
  const k = kit();
  const P = props(k, far);
  const R = rounds(k, far);
  // corner to the main aisle
  railGuard(far, P, R);
  track(far, P);
  cart(k, far, P, R);
  scrapBox(far, P, 41.07, -14.66);
  cone(far, R, 39.93, -15.55);
  airTank(k, far, P, R);
  poster(far, P);
  signPost(far, P, R, 41.0, -15.82);
  // fence round the feeder: north side with the safety signs, short return at the column, aisle side with a gate
  barFence(k, far, P, [37.25, -15.95], [40.72, -15.95], 3, {});
  barFence(k, far, P, [37.25, -16.02], [37.25, -17.5], 1, {});
  barFence(k, far, P, [40.72, -16.02], [40.72, -20.75], 3, { gate: 2 });
  safetySigns(far, P);
  workBoard(far, P);
  scannerStand(k, far, P, 40.82, -21.12, "+x");
  platform(far, P, 40.2, -19.35, 0.62, 1.5, "#4d5357", "#5f666a");
  // places along the aisle
  coilStand(k, far, P, 41.5, -18.0, { along: "z", color: "#7d8486", len: 1.45, coils: [{ o: -0.38, r: 0.46, w: 0.1 }, { o: 0.2, r: 0.46, w: 0.14 }, { o: 0.42, r: 0.52, w: 0.24, film: true }] });
  nextSign(far, P, 41.5, -18.86);
  dieSet(far, P, R, 41.5, -19.98);
  // press
  platform(far, P, 40.36, -22.95, 0.6, 1.0, "#43282a", "#55363a");
  pressSide(far, P, R);
  fanOnBracket(k, far, P, R);
  sideTable(far, P, R);
  P.stack(37.95, -25.45, 0.02, far ? 4 : 5, { along: "x", names: ["CHR-JATH", "CHR-STM", "CHR-STM", "CHR-JATH", "CHR-JATH"], face: "-z" });
  woodPallet(far, P, R, 41.4, -24.95);

  const out = [...k.out("area_F2_p200_north", true), ...floor(far)];
  const tris = out.reduce((n, p) => n + p.I.length / 3, 0);
  if (tris > (far ? 1200 : 48000)) throw new Error(`p200 north too heavy: ${tris} triangles`);
  for (const p of out) for (let i = 0; i < p.pos.length; i += 3) {
    const [x, y, z] = p.pos.slice(i, i + 3);
    if (!Number.isFinite(x + y + z)) throw new Error("NaN");
    if (y > 0.06 && (x > 42.2 || x < 34.2 || z > -12.3)) throw new Error(`stands on the aisle: ${[x, y, z]}`);
  }
  return out;
}

/** orange edge of the corner, dark ground of the scrap box, white places, worn spots · floor node with depth offset, layers 5 mm apart */
function floor(far) {
  const k = kit();
  const Y = { grey: 0.032, wear: 0.037, line: 0.042, top: 0.047 };
  const way = (c, w, y, p) => { for (let i = 1; i < p.length; i++) k.strip(c, p[i - 1], p[i], w, y); };
  const fan = (c, y, p) => { for (let i = 2; i < p.length; i++) k.tri(c, [p[0], p[i - 1], p[i]].map(([x, z]) => [x, y, z])); };
  way(ORANGE, 0.11, Y.line, [[42.25, -16.66], [42.25, -12.45], [41.7, -11.9], [34.55, -11.9], [34.0, -12.45], [34.0, -16.6]]); // goes on from model-line-p200-south.mjs
  fan(GREY, Y.grey, [[39.95, -12.0], [41.6, -12.0], [42.14, -12.5], [42.14, -15.42], [39.95, -15.42]]);
  if (far) return k.out("floor_point_calls", true);
  way(LINE, 0.08, Y.line, [[42.1, -15.4], [39.95, -15.4], [39.95, -12.08], [41.55, -12.08], [42.1, -12.6]]);
  for (const [z0, z1] of [[-17.0, -19.02], [-19.02, -20.95]]) way(LINE, 0.07, Y.line, [[42.1, z0], [40.95, z0], [40.95, z1], [42.1, z1]]);
  way(LINE, 0.07, Y.top, [[42.1, -17.0], [42.1, -20.95]]);
  // places before the press: lines to the aisle and the box of the full totes
  way(LINE, 0.07, Y.line, [[40.5, -21.6], [42.1, -21.6]]);
  way(LINE, 0.07, Y.line, [[40.95, -24.55], [40.95, -25.35], [41.95, -25.35], [41.95, -24.55], [40.95, -24.55]]);
  way(LINE, 0.07, Y.line, [[40.45, -24.55], [40.9, -24.55]]);
  // worn paint: dark spots on the green, rests of green on the dark ground
  const spot = (c, y, x, z, rx, rz, s) => fan(c, y, Array.from({ length: 8 }, (_, i) => { const r = 0.5 + noise(s, i) * 0.6; return [x + rx * r * Math.cos((i * Math.PI) / 4), z + rz * r * Math.sin((i * Math.PI) / 4)]; }));
  for (let i = 0; i < 35; i++) {
    const r = (n) => noise(i, n, 5);
    const [x, z] = [34.5 + r(1) * 5.2, -12.5 + r(2) * 0.45]; // the wear along the aisle (z < -16) is drawn by model-line-p200-south.mjs
    spot(i % 4 ? "#33413a" : "#3d4a42", 0.02 + (i % 2) * 0.006, x, z, 0.03 + r(3) ** 3 * 0.3, 0.02 + r(4) ** 3 * 0.17, i);
  }
  for (let i = 0; i < 42; i++) { const r = (n) => noise(i, n, 11); spot("#2c7f55", Y.wear, 40.1 + r(1) * 1.75, -13.8 + r(2) * 1.65, 0.015 + r(3) ** 3 * 0.13, 0.02 + r(4) ** 3 * 0.12, i + 200); }
  return k.out("floor_point_calls", true);
}

/** red / white pipe guard on two sides of the track, low rail towards the feeder */
function railGuard(far, P, R) {
  const [X0, X1, N, S] = [34.5, 39.78, -12.72, -15.1];
  /** pipe in red and white pieces */
  const rail = (a, b, n, first = 0) => {
    const at = (s) => a.map((v, i) => v + (b[i] - v) * s);
    if (far) n = 2;
    for (let i = 0; i < n; i++) R.cyl((i + first) % 2 ? MAROON : WHITE, at(i / n), at((i + 1) / n), 0.034, { n: 12 });
  };
  const post = (x, z, h, c = WHITE) => {
    R.cyl(c, [x, 0.012, z], [x, h, z], 0.034, { n: 12 });
    if (far) return;
    const m = P.axes(x, z, "+z");
    P.solid("#39584b", m, -0.09, 0.09, 0, 0.012, -0.09, 0.09, "FKLRT");
    for (const u of [-0.065, 0.065]) for (const w of [-0.065, 0.065]) P.solid(STEEL, m, u - 0.012, u + 0.012, 0.012, 0.028, w - 0.012, w + 0.012, "FKLRT");
  };
  for (const y of [0.42, 0.98]) rail([X0, y, N], [X1, y, N], 5);
  for (const y of [0.42, 0.98]) rail([X1 + 0.07, y, N], [X1 + 0.07, y, -14.95], 3);
  post(X0, N, 1.01);
  post(X1, N, 1.01);
  post(X1 + 0.07, -14.95, 1.01, MAROON);
  rail([X0, 0.4, S], [39.1, 0.4, S], 9, 1); // low rail on short feet
  if (far) return;
  post(36.2, N, 1.01);
  post(37.95, N, 1.01, MAROON);
  for (const x of [35.1, 37.0, 38.9]) post(x, S, 0.38, MAROON);
  R.cyl(WHITE, [39.1, 0.4, S + 0.02], [X1 + 0.03, 0.95, -14.98], 0.022, { n: 10 });
}

/** two rails on a striped black / yellow plate, stop blocks at the end */
function track(far, P) {
  const m = P.axes(36.9, -13.92, "+z"); // u to low x: the end of the track is at -L
  const [L, H] = [2.45, 0.66];
  P.solid(IRON3, m, -L, L, 0, 0.035, -H, H, "FKLRT");
  for (const s of [-1, 1]) {
    P.solid(IRON2, m, -L, L, 0.035, 0.1, s * (H - 0.06) - 0.035, s * (H - 0.06) + 0.035, "FKLR");
    P.flat(STEEL, m, -L, L, 0.1, s * (H - 0.06) - 0.035, s * (H - 0.06) + 0.035);
  }
  const N = far ? 6 : 13;
  for (let i = 0; i < N; i++) { // slanted stripes between the rails
    const u = -L + 0.12 + (i * (2 * L - 0.35)) / (N - 1);
    P.face(AMBER, m, [[u - 0.08, 0.041, H - 0.12], [u + 0.1, 0.041, H - 0.12], [u + 0.17, 0.041, -H + 0.12], [u - 0.01, 0.041, -H + 0.12]]);
    if (far) continue;
    P.card(AMBER, m, u - 0.06, u + 0.1, 0.005, 0.031, H + 0.004);
    for (let q = 0; q < 3; q++) { const [a, b] = [u - 0.05 + noise(i, q) * 0.12, -0.45 + noise(i, q, 3) * 0.8]; P.flat(IRON, m, a, a + 0.05 + noise(q, i) * 0.06, 0.046, b, b + 0.03 + noise(q, i, 2) * 0.06); } // worn
  }
  if (far) return;
  for (const u of [-1.0, 0.75]) P.solid(AMBER2, m, u - 0.03, u + 0.03, 0.047, 0.085, -H + 0.12, H - 0.12, "FKLRT"); // sleepers
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      P.solid(IRON, m, e * (L - 0.08) - 0.06, e * (L - 0.08) + 0.06, 0.101, 0.25, s * (H - 0.06) - 0.05, s * (H - 0.06) + 0.05, "FKLRT");
      P.solid("#1b1c1e", m, e * (L - 0.155) - 0.015, e * (L - 0.155) + 0.015, 0.14, 0.23, s * (H - 0.06) - 0.04, s * (H - 0.06) + 0.04, "FKLRTD");
    }
    for (let i = 0; i < 6; i++) P.solid(STEEL, m, -L + 0.3 + i * 0.8, -L + 0.34 + i * 0.8, 0.035, 0.055, s * (H - 0.125) - 0.015, s * (H - 0.125) + 0.015, "FKLRT");
  }
  P.solid("#c9c3b4", m, -L - 0.12, -L - 0.01, 0, 0.05, -H, H, "FKLRT");
}

/** orange die cart with its motor, a striped deck and the bent rubber of a coil on it */
function cart(k, far, P, R) {
  const m = P.axes(35.75, -13.92, "+x"); // the motor looks to the end of the track
  const [A, B] = [0.56, 0.62];
  P.solid(AMBER, m, -A, A, 0.32, 0.54, -B, B, far ? "FKLR" : "FKLRTD");
  P.flat(IRON2, m, -A + 0.04, A - 0.04, 0.546, -B + 0.04, B - 0.04);
  if (far) return P.solid(IRON, m, -0.3, 0.4, 0.55, 0.72, -0.4, 0.3, "FKLRT");
  for (const u of [-0.35, A - 0.09]) P.solid(AMBER, m, u, u + 0.09, 0.54, 0.74, B - 0.05, B - 0.01, "FKLRT"); // ears
  P.solid(AMBER2, m, 0.0, 0.44, 0.35, 0.52, B, B + 0.2, "FLRTD"); // gear box
  P.solid(AMBER, m, 0.06, 0.38, 0.4, 0.47, B + 0.2, B + 0.212, "FLRTD");
  for (let i = 0; i < 6; i++) P.flat(i % 2 ? AMBER : "#4a4d50", m, -A + 0.05, -A + 0.32, 0.552, -B + 0.08 + i * 0.19, -B + 0.25 + i * 0.19);
  for (const w of [-0.4, 0.4]) for (const u of [-0.6, 0.6]) { // wheels on the rails
    R.cyl("#5b6064", m(u - 0.03, 0.2, w), m(u + 0.03, 0.2, w), 0.1, { n: 16, cap: "#8a9094" });
    P.solid(AMBER2, m, u - 0.045, u + 0.045, 0.2, 0.32, w - 0.05, w + 0.05, "FKLR");
  }
  // motor: green housing with ribs, round ends, terminal box, cable
  const M = B + 0.16;
  R.cyl("#3f7d63", m(-0.5, 0.44, M), m(-0.06, 0.44, M), 0.105, { n: 18 });
  for (let i = 0; i < 7; i++) R.cyl("#356b55", m(-0.44 + i * 0.05, 0.44, M), m(-0.425 + i * 0.05, 0.44, M), 0.118, { n: 18 });
  R.cyl("#25282b", m(-0.56, 0.44, M), m(-0.5, 0.44, M), 0.112, { n: 18, cap: "#3a3e41" });
  P.solid("#4b8b71", m, -0.36, -0.22, 0.55, 0.62, M - 0.06, M + 0.06, "FKLRT");
  R.hose(INK, [m(-0.29, 0.59, M - 0.06), m(-0.26, 0.64, B + 0.02), m(-0.16, 0.58, B - 0.1)], 0.01);
  // bent rubber strips: quarter rings lying on each other
  for (let s = 0; s < 9; s++) {
    const [u0, w0, rr, y] = [0.02 + (s % 3) * 0.12, -0.33 + (s % 2) * 0.03, 0.46 - (s % 3) * 0.04, 0.6 + Math.floor(s / 3) * 0.045 + (s % 3) * 0.012];
    const at = (i, r, h) => { const t = -0.5 + (i * 1.2) / 6; return m(u0 + r * Math.sin(t) - 0.05, h + 0.1 * Math.cos(t * 1.8), w0 + r * Math.cos(t)); };
    for (let i = 0; i < 6; i++) {
      k.quad(s % 2 ? "#1f2123" : "#2b2d30", [at(i, rr, y), at(i + 1, rr, y), at(i + 1, rr - 0.09, y), at(i, rr - 0.09, y)]);
      for (const e of [0, 0.09]) k.quad("#16181a", [at(i, rr - e, y), at(i + 1, rr - e, y), at(i + 1, rr - e, y - 0.035), at(i, rr - e, y - 0.035)]);
    }
  }
}

/** long rusty scrap box: sheets in an angle frame, corner posts with ears, runners with fork pockets, silver cut-offs on the floor */
function scrapBox(far, P, x, z) {
  const m = P.axes(x, z, "+z");
  const [A, B, LOW, T] = [1.03, 0.66, 0.16, 0.86];
  const tone = (i) => [RUST, RUST2, "#4f3a34", "#5c453c"][i % 4];
  P.solid(RUST2, m, -A + 0.03, A - 0.03, LOW, T - 0.05, -B + 0.03, B - 0.03, "FKLR");
  P.flat("#2b2522", m, -A + 0.05, A - 0.05, LOW + 0.03, -B + 0.05, B - 0.05);
  for (const s of [-1, 1]) {
    P.solid(RUST, m, -A, A, T - 0.05, T, s * (B - 0.03) - 0.03, s * (B - 0.03) + 0.03, far ? "FT" : "FKTD");
    P.solid(RUST, m, s * (A - 0.03) - 0.03, s * (A - 0.03) + 0.03, T - 0.05, T, -B + 0.06, B - 0.06, far ? "T" : "LRTD");
  }
  if (far) return;
  P.solid(DARK, m, -A + 0.05, A - 0.05, LOW + 0.03, T - 0.05, -B + 0.05, B - 0.05, "FKLR");
  for (const s of [-1, 1]) {
    P.solid(RUST, m, -A, A, LOW - 0.02, LOW + 0.05, s * B - 0.012, s * B + 0.012, "FKTD");
    P.solid(RUST, m, s * A - 0.012, s * A + 0.012, LOW - 0.02, LOW + 0.05, -B + 0.05, B - 0.05, "LRTD");
    P.solid(tone(1), m, -0.03, 0.03, LOW + 0.05, T - 0.05, s * B - 0.02, s * B + 0.02, "FKLR"); // rib in the middle
    P.solid(RUST2, m, -A + 0.05, A - 0.05, 0.02, 0.09, s * (B - 0.12) - 0.04, s * (B - 0.12) + 0.04, "FKLRT"); // runner
    for (const u of [-0.55, 0.55]) P.solid(RUST2, m, u - 0.05, u + 0.05, 0.09, LOW, s * (B - 0.12) - 0.04, s * (B - 0.12) + 0.04, "FKLR");
    // stains of the sheets, 4 mm before them
    const blob = (c, at, s1, s2, n) => { const p = Array.from({ length: 7 }, (_, q) => { const r = 0.55 + noise(n, q) * 0.5; return at(s1 * r * Math.cos(q * 0.9), s2 * r * Math.sin(q * 0.9)); }); for (let q = 2; q < 7; q++) P.face(c, m, [p[0], p[q - 1], p[q]]); };
    for (let i = 0; i < 16; i++) { const [u, y] = [-A + 0.25 + noise(i, s) * (2 * A - 0.5), LOW + 0.16 + noise(i, s, 2) * 0.36]; if (Math.abs(u) > 0.2) blob(tone(i), (a, b) => [u + a, y + b, s * (B - 0.026 + (i % 3) * 0.003)], 0.06 + noise(i, 4) * 0.12, 0.04 + noise(i, 5) * 0.09, i); }
    for (let i = 0; i < 9; i++) { const [w, y] = [-B + 0.24 + noise(i, s, 7) * (2 * B - 0.48), LOW + 0.16 + noise(i, s, 8) * 0.36]; blob(tone(i + 1), (a, b) => [s * (A - 0.026 + (i % 3) * 0.003), y + b, w + a], 0.06 + noise(i, 6) * 0.1, 0.04 + noise(i, 3) * 0.09, i + 40); }
    for (const t of [-1, 1]) {
      const [u, w] = [s * (A - 0.02), t * (B - 0.02)];
      P.solid(RUST2, m, u - 0.045, u + 0.045, 0.02, T + 0.09, w - 0.045, w + 0.045, "FKLRTD");
      P.solid("#6f625c", m, u - 0.06, u + 0.06, 0, 0.02, w - 0.06, w + 0.06, "FKLRT");
      P.flat("#8b7a70", m, u - 0.03, u + 0.03, T + 0.094, w - 0.03, w + 0.03);
    }
  }
  // cut-offs: thin bright pieces lying over each other
  for (let i = 0; i < 70; i++) {
    const r = (n) => noise(i, n, 9);
    const [u, w, t, s, y] = [-0.75 + r(1) * 1.4 * (0.6 + r(8) * 0.4), -0.42 + r(2) * 0.8, r(3) * 6.3, 0.03 + r(4) * 0.07, LOW + 0.036 + (i % 7) * 0.006];
    const p = (a, b, h) => [u + s * (a * Math.cos(t) - b * Math.sin(t)), y + h, w + s * (a * Math.sin(t) + b * Math.cos(t))];
    P.face(["#b9bfc3", "#d5d9db", "#8f969b"][i % 3], m, i % 3 ? [p(-1, -0.4, 0), p(1, -0.5, r(5) * 0.03), p(0.8, 0.5, r(6) * 0.04), p(-0.6, 0.6, 0.004)] : [p(-1, -0.6, 0), p(1, -0.2, r(5) * 0.04), p(0, 0.8, 0.005)]);
  }
}

function cone(far, R, x, z) {
  R.lathe(x, z, far ? [[0.16, 0, RED], [0.03, 0.74, "#d9562a"]] : [[0.19, 0.0, RED], [0.19, 0.03, "#b5431f"], [0.15, 0.035, "#b5431f"], [0.145, 0.05, "#d9562a"], [0.108, 0.3, "#d9562a"], [0.084, 0.45, "#d8d3c6"], [0.06, 0.6, "#d9562a"], [0.045, 0.7, "#8a8d8c"], [0.03, 0.74, "#d9562a"], [0.001, 0.742, "#7a2d18"]], 20);
  if (!far) R.cyl("#70767a", [x, 0.735, z], [x, 0.84, z], 0.022, { n: 10 }); // stick in its top
}

/** blue air tank beside the column, pipe up and along the columns, hoses on the floor, sign on the column */
function airTank(k, far, P, R) {
  const [x, z] = [36.62, -16.75];
  const cap = (y, s) => (far ? [[0.31, y]] : [[0.31, y], [0.28, y + s * 0.07], [0.19, y + s * 0.12], [0.02, y + s * 0.135]]).map(([r, h]) => [r, h, BLUE]);
  R.lathe(x, z, [...cap(0.3, -1).reverse(), ...cap(1.32, 1)], 22);
  // pipe: out of the tank, up, over to the columns and along them to the press
  const pipe = (pts) => pts.slice(1).forEach((b, i) => {
    R.cyl(BLUE, pts[i], b, 0.032, { n: 12 });
    if (!far && i < pts.length - 2) k.box(BLUE2, b[0] - 0.042, b[0] + 0.042, b[1] - 0.042, b[1] + 0.042, b[2] - 0.042, b[2] + 0.042);
  });
  pipe([[x + 0.3, 1.1, z], [x + 0.42, 1.1, z], [x + 0.42, 2.45, z], [36.6, 2.45, z], [36.6, 2.45, -25.0]]);
  if (far) return;
  const m = P.axes(x, z, "+z");
  for (const t of [0, 1, 2]) { const a = t * 2.09 + 0.4; R.cyl(BLUE2, [x + 0.24 * Math.cos(a), 0, z + 0.24 * Math.sin(a)], [x + 0.24 * Math.cos(a), 0.3, z + 0.24 * Math.sin(a)], 0.025, { n: 8 }); }
  for (const y of [0.33, 1.29]) R.lathe(x, z, [[0.314, y - 0.02, BLUE2], [0.317, y, BLUE2], [0.314, y + 0.02, BLUE2]], 22); // weld seams
  R.cyl(BLUE2, m(0, 0.55, 0.28), m(0, 0.55, 0.37), 0.1, { n: 18 }); // hand hole with its bar
  R.cyl(BLUE, m(0, 0.55, 0.37), m(0, 0.55, 0.385), 0.12, { n: 18 });
  P.solid(BLUE2, m, -0.02, 0.02, 0.44, 0.66, 0.386, 0.41, "FLRTD");
  R.cyl("#c9ccca", m(0, 1.2, 0.29), m(0, 1.2, 0.37), 0.065, { n: 18, cap: "#f4f5f1" }); // gauge
  P.face(RED, m, [[-0.004, 1.195, 0.374], [0.004, 1.195, 0.374], [0.03, 1.245, 0.374]]);
  R.cyl("#b98a3a", [x, 1.45, z], [x, 1.56, z], 0.02, { n: 8 }); // safety valve
  P.card(PAPER, m, -0.07, 0.07, 0.9, 0.98, 0.318);
  P.write(BLUE2, m, "AIR TANK", 0.028, 0, 0.927, 0.322, 0.125);
  R.hose(INK, [[x - 0.2, 0.28, z + 0.1], [x - 0.45, 0.03, z + 0.2], [x - 0.95, 0.02, z + 0.5], [x - 1.25, 0.02, z + 0.1], [x - 1.0, 0.02, z - 0.25]], 0.013);
  R.hose(INK, [[x - 0.2, 0.28, z - 0.05], [x - 0.5, 0.02, z - 0.1], [x - 0.75, 0.02, z - 0.5], [x - 0.5, 0.02, z - 0.9], [x - 0.1, 0.02, z - 0.75]], 0.013);
  for (const c of [-18, -24]) P.solid(IRON2, P.axes(36.74, c, "-x"), -0.03, 0.03, 2.4, 2.5, 0, 0.105, "FKLRTD"); // clamps on the columns
  const col = P.axes(36.87, -17.775, "+z");
  P.card(PAPER, col, -0.15, 0.15, 1.56, 1.78, 0.01);
  P.write(INK, col, "จุดเก็บโซ่,สลิง", 0.045, 0, 1.65, 0.014, 0.27);
  // slings and cables on their hooks
  for (let i = 0; i < 4; i++) { const u = -0.1 + i * 0.065; R.hose(i % 2 ? "#8b8f8c" : INK, [col(u, 1.5, 0.025), col(u - 0.02, 1.0, 0.045), col(u + 0.02, 0.62 - i * 0.06, 0.05), col(u + 0.05, 1.0, 0.07), col(u + 0.02, 1.49, 0.04)], 0.011); }
  P.solid(IRON, col, -0.14, 0.15, 1.49, 1.515, 0.008, 0.05, "FLRTD");
}

/** tall poster in a frame with feet */
function poster(far, P) {
  const m = P.axes(35.75, -16.35, "+z");
  P.solid("#d8d5c6", m, -0.27, 0.27, 0.12, 1.9, -0.02, 0.0, far ? "FK" : "FKLRTD");
  if (far) return;
  for (const u of [-0.22, 0.22]) P.solid(IRON2, m, u - 0.02, u + 0.02, 0, 0.12, -0.2, 0.2, "FKLRT");
  P.card(RED, m, -0.25, 0.25, 1.72, 1.86, 0.004);
  P.write(PAPER, m, "CHR", 0.085, -0.16, 1.755, 0.008, 0.14);
  for (const y of [1.765, 1.8]) P.card(PAPER, m, -0.06, 0.22, y, y + 0.014, 0.008);
  for (let i = 0; i < 5; i++) {
    const y = 1.36 - i * 0.28;
    P.card(i % 2 ? "#b9c7b4" : "#c9bda2", m, -0.22, -0.04, y, y + 0.22, 0.004);
    P.card(i % 2 ? "#4b6a58" : "#6a5646", m, -0.17, -0.09, y + 0.03, y + 0.15, 0.008);
    for (let l = 0; l < 4; l++) P.card("#7b7f7a", m, 0.0, 0.22 - (l % 3) * 0.04, y + 0.17 - l * 0.045, y + 0.18 - l * 0.045, 0.004);
  }
}

/** grey post with the red rotating lamp, blue poster and the white table sign to the main aisle, switch box behind */
function signPost(far, P, R, x, z) {
  const m = P.axes(x, z, "+z");
  P.solid("#8d989b", m, -0.03, 0.03, 0.012, 2.85, -0.03, 0.03, far ? "FL" : "FKLRT");
  P.solid("#8d989b", m, -0.03, 0.03, 2.79, 2.85, 0.03, 0.5, far ? "L" : "FLRTD");
  const lamp = m(0, 2.78, 0.44);
  R.lathe(lamp[0], lamp[2], far ? [[0.09, 2.79, RED], [0.07, 2.5, "#c01f28"]] : [[0.001, 2.789, INK], [0.085, 2.789, "#b9bdbb"], [0.085, 2.73, "#d9dbd6"], [0.095, 2.72, "#8c1c20"], [0.09, 2.6, "#c01f28"], [0.07, 2.52, "#d8323a"], [0.001, 2.49, "#d8323a"]], 18);
  P.solid(BLUE, m, -0.23, 0.23, 1.95, 2.6, 0.03, 0.05, far ? "FK" : "FKLRTD");
  P.card(PAPER, m, -0.21, 0.21, 1.98, 2.57, 0.055);
  P.solid(PAPER, m, -0.46, 0.46, 1.3, 1.88, 0.03, 0.045, far ? "FK" : "FKLRTD");
  if (far) return;
  P.solid("#6f7a7d", m, -0.1, 0.1, 0, 0.012, -0.1, 0.1, "FKLRT");
  P.solid("#9aa5a8", m, -0.12, 0.26, 1.2, 1.72, -0.09, -0.03, "FKLRTD"); // switch box
  P.solid(YELLOW, m, -0.05, 0.05, 1.2, 1.29, 0.031, 0.07, "FLRTD");
  R.cyl(RED, m(0, 1.245, 0.07), m(0, 1.245, 0.1), 0.028, { n: 14 });
  R.hose(INK, [m(0.02, 2.79, 0.34), m(0.05, 2.7, 0.2), m(0.045, 2.5, -0.04), m(0.05, 1.72, -0.06)], 0.008);
  // poster STOP - CALL - WAIT
  P.write(NAVY, m, "ป้าย หยุด-เรียก-รอ", 0.05, 0, 2.5, 0.059, 0.36);
  [["#d4453c", 2.34], ["#e79a3c", 2.18], ["#3b9b6b", 2.02]].forEach(([c, y], i) => {
    const s = (i % 2) * 0.2;
    P.card(c, m, -0.19, 0.19, y, y + 0.135, 0.059);
    P.card(PAPER, m, -0.18 + s, -0.03 + s, y + 0.015, y + 0.12, 0.064);
    P.card("#8fa7c4", m, -0.16 + s, -0.07 + s, y + 0.03, y + 0.09, 0.068);
    for (let l = 0; l < 3; l++) P.card(PAPER, m, -0.01 - s * 0.85, 0.16 - s * 0.85 - l * 0.02, y + 0.095 - l * 0.03, y + 0.105 - l * 0.03, 0.064);
  });
  // table: number, kind of box, picture, quantity
  P.write(INK, m, "มาตรฐานการจัดวางภาชนะใส่งาน", 0.034, 0, 1.825, 0.049, 0.7);
  const cols = [-0.43, -0.35, -0.02, 0.2, 0.43];
  const rows = [1.79, 1.74, 1.658, 1.576, 1.494, 1.412, 1.33];
  for (const y of rows) P.card("#8b9196", m, cols[0], cols[4], y - 0.0015, y + 0.0015, 0.049);
  for (const u of cols) P.card("#8b9196", m, u - 0.0015, u + 0.0015, rows[6], rows[0], 0.052);
  ["NO.", "รายการ", "รูปภาพ", "จำนวน"].forEach((t, i) => P.write(INK, m, t, 0.022, (cols[i] + cols[i + 1]) / 2, 1.756, 0.049, cols[i + 1] - cols[i] - 0.02));
  for (let r = 0; r < 5; r++) {
    const y = rows[r + 2];
    P.write(INK, m, String(r + 1), 0.03, -0.39, y + 0.025, 0.049, 0.05);
    for (const l of [0, 1]) P.card("#5b6166", m, -0.33, -0.07 - l * 0.05 - (r % 2) * 0.02, y + 0.05 - l * 0.026, y + 0.058 - l * 0.026, 0.049);
    P.face(r === 3 ? RED : r === 4 ? "#b5bcc0" : "#3c4145", m, [[0.05, y + 0.02, 0.049], [0.14, y + 0.015, 0.049], [0.15, y + 0.055, 0.049], [0.04, y + 0.06, 0.049]]);
    P.card("#8b9196", m, 0.27, 0.36, y + 0.035, y + 0.041, 0.049);
  }
}

/** five blue safety signs on the north fence */
function safetySigns(far, P) {
  const m = P.axes(38.55, -15.95, "+z");
  const A = [["สวมหมวกนิรภัย", "WEAR HEAD", "PROTECTION"], ["สวมปลั๊กอุดหู", "WEAR EARPLUGS", ""], ["สวมปลอกแขน", "WEAR TACKLE", "HAND"], ["สวมถุงมือนิรภัย", "WEAR HAND", "PROTECTION"], ["สวมรองเท้านิรภัย", "WEAR FOOT", "PROTECTION"]];
  A.forEach(([th, en, en2], i) => {
    const u = (i - 2) * 0.265;
    const c = i % 2 && i < 3 ? BLUE : NAVY;
    if (far) return P.card(c, m, u - 0.125, u + 0.125, 0.9, 1.31, 0.04);
    P.solid(PAPER, m, u - 0.125, u + 0.125, 0.9, 1.31, 0.031, 0.037);
    P.card(c, m, u - 0.115, u + 0.115, 0.91, 1.03, 0.041);
    const p = (q) => [u + 0.108 * Math.cos((q * Math.PI) / 9), 1.17 + 0.108 * Math.sin((q * Math.PI) / 9), 0.041];
    for (let q = 0; q < 18; q++) P.face(c, m, [p(q), p(q + 1), [u, 1.17, 0.041]]);
    P.write(PAPER, m, th, 0.026, u, 0.998, 0.045, 0.2);
    P.write(PAPER, m, en, 0.021, u, 0.96, 0.045, 0.2);
    if (en2) P.write(PAPER, m, en2, 0.021, u, 0.928, 0.045, 0.2);
    const poly = (color, pts, o = 0.046) => { for (let q = 2; q < pts.length; q++) P.face(color, m, [pts[0], pts[q - 1], pts[q]].map(([a, b]) => [u + a, 1.17 + b, o])); };
    if (i === 0) { // head with helmet
      poly(PAPER, [[-0.06, 0.01], [0.06, 0.01], [0.055, 0.045], [0.03, 0.07], [-0.03, 0.07], [-0.055, 0.045]]);
      poly(PAPER, [[-0.07, -0.002], [0.07, -0.002], [0.07, 0.008], [-0.07, 0.008]]);
      poly(PAPER, [[-0.042, -0.006], [0.042, -0.006], [0.04, -0.05], [0.02, -0.075], [-0.02, -0.075], [-0.04, -0.05]]);
    } else if (i === 1) { // cord of the plugs
      for (let q = 0; q < 26; q++) { const at = (j, r) => [(r - j * 0.0018) * Math.cos(j * 0.48), (r - j * 0.0018) * 0.8 * Math.sin(j * 0.48)]; poly(PAPER, [at(q, 0.075), at(q + 1, 0.075), at(q + 1, 0.067), at(q, 0.067)]); }
    } else if (i === 2) poly(PAPER, [[-0.03, 0.075], [0.005, 0.085], [0.04, -0.05], [0.025, -0.075], [0.0, -0.075]]);
    else if (i === 3) { // glove
      poly(PAPER, [[-0.035, -0.075], [0.03, -0.075], [0.04, 0.01], [-0.035, 0.01]]);
      for (let f = 0; f < 4; f++) poly(PAPER, [[-0.035 + f * 0.0195, 0.012], [-0.019 + f * 0.0195, 0.012], [-0.017 + f * 0.0195, 0.06 + (f % 3) * 0.012], [-0.033 + f * 0.0195, 0.06 + (f % 3) * 0.012]]);
      poly(PAPER, [[0.042, -0.03], [0.072, 0.015], [0.06, 0.025], [0.041, 0.0]]);
    } else { poly(PAPER, [[-0.03, 0.075], [0.02, 0.075], [0.015, -0.02], [-0.035, -0.02]]); poly(PAPER, [[0.015, -0.02], [0.07, -0.045], [0.07, -0.065], [-0.035, -0.065], [-0.035, -0.02]]); poly(c, [[-0.03, -0.048], [0.065, -0.048], [0.065, -0.053], [-0.03, -0.053]], 0.051); }
  });
}

/** blue board with the plan of the press and the load sheet above it, hanging on the aisle fence */
function workBoard(far, P) {
  const m = P.axes(40.72, -20.1, "+x");
  P.solid(BLUE, m, -0.27, 0.27, 0.16, 1.1, 0.031, 0.04, far ? "F" : "FKLRTD");
  P.card(PAPER, m, -0.22, 0.22, 0.24, 1.02, 0.045, 0.006);
  P.solid(PAPER, m, -0.16, 0.2, 1.12, 1.34, 0.031, 0.037, far ? "F" : "FKLRTD");
  if (far) return;
  for (const u of [-0.24, 0.24]) P.card(STEEL, m, u - 0.012, u + 0.012, 1.06, 1.084, 0.045);
  P.write(INK, m, "Work Load PM-200-31", 0.034, 0.02, 1.285, 0.041, 0.32);
  P.write(BLUE2, m, "9.96", 0.04, 0.02, 1.225, 0.041, 0.1);
  P.write(INK, m, "กำลังผลิตชิ้นงาน", 0.036, 0.02, 1.15, 0.041, 0.26);
  P.card("#a9c6e6", m, -0.21, 0.21, 0.955, 1.01, 0.05, 0.006);
  P.write(BLUE2, m, "PM-200-31", 0.036, -0.11, 0.968, 0.054, 0.17);
  for (const u of [0.0, 0.06, 0.12]) P.card(BLUE2, m, u, u + 0.045, 0.975, 0.985, 0.054);
  for (let i = 0; i < 15; i++) {
    const y = 0.91 - i * 0.045;
    P.card("#c4cbd1", m, -0.21, 0.21, y - 0.012, y - 0.0095, 0.05, 0.006);
    P.card(i % 3 ? "#3c4349" : "#6b7378", m, -0.19 + (i % 2) * 0.01, -0.15, y, y + 0.02, 0.05);
    for (const u of [-0.11, -0.05]) if ((i + (u > -0.08 ? 1 : 0)) % 4) P.face(BLUE, m, [[u, y, 0.05], [u + 0.018, y, 0.05], [u + 0.032, y + 0.022, 0.05], [u + 0.014, y + 0.022, 0.05]]);
    for (let q = 0; q < 2; q++) P.card(i % 5 === 2 && q ? "#a14b45" : "#8b949b", m, 0.02 + q * 0.1, 0.085 + q * 0.1 - (i % 3) * 0.012, y + 0.004, y + 0.013, 0.05);
  }
}

/** low step of chequer plate on angle feet · w along x, d along z */
function platform(far, P, x, z, w, d, color, light) {
  const m = P.axes(x, z, "+x");
  const [a, b, T] = [d / 2, w / 2, 0.13];
  P.solid(color, m, -a, a, T - 0.04, T, -b, b, far ? "FT" : "FKLRT");
  if (far) return;
  for (const s of [-1, 1]) for (const t of [-1, 1]) P.solid(color, m, s * (a - 0.05) - 0.03, s * (a - 0.05) + 0.03, 0, T - 0.04, t * (b - 0.05) - 0.03, t * (b - 0.05) + 0.03, "FKLR");
  const [nu, nw] = [Math.round(d / 0.095), Math.round(w / 0.095)];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) { // raised tears, every second one turned
    const [u, v, s] = [-a + ((i + 0.5) * d) / nu, -b + ((j + 0.5) * w) / nw, (i + j) % 2 ? 1 : -1];
    P.face(light, m, [[u - 0.028, T + 0.004, v - s * 0.028], [u - s * 0.006, T + 0.004, v + 0.006], [u + 0.028, T + 0.004, v + s * 0.028], [u + s * 0.006, T + 0.004, v - 0.006]]);
  }
}

/** black tent card "Next Production" beside the coil stand */
function nextSign(far, P, x, z) {
  if (far) return;
  const m = P.axes(x, z, "+x");
  for (const s of [-1, 1]) P.face(INK, m, [[-0.1, 0, 0.3 + s * 0.12], [0.1, 0, 0.3 + s * 0.12], [0.1, 0.24, 0.3], [-0.1, 0.24, 0.3]]);
  const slope = (u, y, w) => m(u, y * 0.894, 0.42 - y * 0.447 + w);
  P.card("#d9dcdb", slope, -0.09, 0.09, 0.03, 0.25, 0.004);
  P.write(INK, slope, "Next", 0.05, 0, 0.16, 0.008, 0.15);
  P.write(INK, slope, "Production", 0.05, 0, 0.08, 0.008, 0.16);
}

/** progressive die: bolster plates with clamp slots, shoe with yellow edge, guide posts with springs, stripper, top plate */
function dieSet(far, P, R, x, z) {
  const m = P.axes(x, z, "+x"); // u = to lower z
  const [A, B] = [0.76, 0.5];
  if (far) { P.solid(IRON, m, -A, A, 0.05, 0.34, -B, B, "FLR"); P.solid(IRON3, m, -0.6, 0.6, 0.34, 0.8, -0.36, 0.36, "FLR"); P.solid(YELLOW, m, -A + 0.06, A - 0.06, 0.8, 0.85, -0.42, 0.42, "FLR"); return P.flat(PLATE, m, -A + 0.06, A - 0.06, 0.85, -0.42, 0.42); }
  for (const u of [-0.5, 0.5]) P.solid("#b58d58", m, u - 0.05, u + 0.05, 0, 0.066, -B + 0.02, B - 0.02, "FKLR"); // wood below
  /** plate whose long edges have clamp slots: teeth between them */
  const plate = (c, top, a, b, y0, y1, slots) => {
    const D = 0.11;
    P.solid(c, m, -a, a, y0, y1, -b + D, b - D, "LRD");
    P.flat(top, m, -a, a, y1, -b + D, b - D);
    const cut = [-a, ...slots.flatMap((s) => [s - 0.035, s + 0.035]), a];
    for (const s of [-1, 1]) {
      const w = s > 0 ? [b - D, b] : [-b, -b + D];
      for (let i = 0; i < cut.length; i += 2) { P.solid(c, m, cut[i], cut[i + 1], y0, y1, ...w, s > 0 ? "FLRD" : "KLRD"); P.flat(top, m, cut[i], cut[i + 1], y1, ...w); }
      for (const q of slots) P.card(PIT, m, q - 0.035, q + 0.035, y0, y1, s * (b - D + 0.004));
    }
  };
  plate(IRON, "#55595c", A, B, 0.07, 0.2, [-0.45, -0.15, 0.15, 0.45]);
  plate(IRON2, "#63676a", A - 0.05, B - 0.03, 0.204, 0.31, [-0.4, 0, 0.4]);
  // die shoe: black block, yellow edges and foot rail
  P.solid(IRON3, m, -0.6, 0.6, 0.32, 0.46, -0.35, 0.35, "FKLRT");
  for (const s of [-1, 1]) { P.solid(YELLOW, m, -0.62, 0.62, 0.314, 0.36, s * 0.39 - 0.03, s * 0.39 + 0.03, "FKLRTD"); P.solid(YELLOW, m, s * 0.615 - 0.01, s * 0.615 + 0.01, 0.314, 0.47, -0.355, 0.355, "FKLRTD"); }
  P.write(INK, m, "24 TDEM1-011", 0.032, -0.3, 0.322, 0.424, 0.28);
  for (const [u0, u1] of [[-0.6, -0.3], [0.32, 0.6]]) for (const [w0, w1] of [[0.1, 0.36], [-0.36, -0.1]]) P.solid(IRON, m, u0, u1, 0.46, 0.62, w0, w1, "FKLRT");
  P.solid(IRON2, m, -0.28, 0.3, 0.46, 0.56, -0.3, 0.2, "FKLRT");
  P.card("#b8bcbc", m, -0.02, 0.2, 0.39, 0.435, 0.354);
  P.write(PAPER, m, "PRD 31", 0.03, -0.45, 0.57, 0.364, 0.16);
  P.write(PAPER, m, "1.6x75x72", 0.03, -0.45, 0.5, 0.364, 0.22);
  P.face("#c9cdcb", m, [[-0.06, 0.475, 0.21], [-0.01, 0.475, 0.21], [0.06, 0.55, 0.205], [0.03, 0.55, 0.205]]);
  for (const u of [-0.16, 0.06, 0.3]) R.cyl("#8f969a", m(u, 0.31, 0.45), m(u, 0.335, 0.45), 0.026, { n: 12 });
  // posts and springs
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      R.cyl(STEEL, m(s * 0.53, 0.62, t * 0.26), m(s * 0.53, 0.77, t * 0.26), 0.032, { n: 12 });
      R.cyl(IRON3, m(s * 0.53, 0.62, t * 0.26), m(s * 0.53, 0.65, t * 0.26), 0.062, { n: 14, cap: IRON2 });
      for (let i = 0; i < 4; i++) R.cyl(i % 2 ? "#6f7578" : "#8d9396", m(s * 0.53, 0.655 + i * 0.028, t * 0.26), m(s * 0.53, 0.669 + i * 0.028, t * 0.26), 0.048, { n: 12 });
      R.cyl(YELLOW, m(s * 0.6, 0.795, t * 0.45), m(s * 0.6, 0.795, t * 0.405), 0.03, { n: 12 });
      R.cyl("#7d8386", m(s * (A + 0.06), 0.135, t * 0.3), m(s * (A - 0.01), 0.135, t * 0.3), 0.028, { n: 12 }); // lifting pins
      R.cyl("#a3791f", m(s * 0.7, 0.4, t * 0.25), m(s * 0.62, 0.4, t * 0.25), 0.024, { n: 10 });
    }
    for (let i = 0; i < 5; i++) P.solid(i % 2 ? YELLOW : IRON2, m, -0.42 + i * 0.19, -0.35 + i * 0.19, 0.686, 0.769, s * 0.21 - 0.03, s * 0.21 + 0.03, "FKLR");
  }
  // stripper, feeler arms, upper shoe, top plate with slots and bores
  P.solid("#4a4d50", m, -0.46, 0.46, 0.63, 0.685, -0.26, 0.26, "FKLRTD");
  for (const u of [-0.67, 0.64]) P.solid("#9a2f2c", m, u, u + 0.03, 0.5, 0.76, 0.05, 0.12, "FKLRTD");
  for (const [y, w] of [[0.7, 0.22], [0.64, -0.04]]) P.solid(YELLOW, m, -0.86, -0.465, y, y + 0.03, w - 0.03, w + 0.03, "FKLRTD");
  P.solid(YELLOW, m, -A + 0.08, A - 0.08, 0.77, 0.818, -0.41, 0.41, "FKLRD");
  plate("#777b7e", "#9b9fa0", A - 0.05, 0.45, 0.822, 0.87, [-0.22, 0.22]);
  for (let i = 0; i < 38; i++) {
    const [u, v, r] = [-0.62 + noise(i, 1) * 1.24, -0.3 + noise(i, 2) * 0.6, 0.007 + noise(i, 3) ** 2 * 0.018];
    P.face(PIT, m, [[u - r, 0.875, v], [u, 0.875, v + r], [u + r, 0.875, v], [u, 0.875, v - r]]);
  }
}

/** on the press itself: red switch box over the cabinet, green angle with sockets and cables, warning plates, rag */
function pressSide(far, P, R) {
  const m = P.axes(38.9, -25.25, "-z"); // u = to lower x · south wall of the press
  P.solid("#d32a22", m, -0.98, -0.62, 1.74, 2.12, 0.004, 0.14, "FLRT");
  if (far) return;
  P.card("#e2463c", m, -0.95, -0.65, 1.77, 2.09, 0.144);
  for (const u of [-0.94, -0.66]) for (const y of [1.78, 2.08]) P.solid("#8c1a16", m, u - 0.008, u + 0.008, y - 0.008, y + 0.008, 0.144, 0.15, "FLRT");
  P.solid(GREEN, m, -0.56, 0.72, 1.74, 1.8, 0.004, 0.03, "FLRTD");
  P.card("#cfd3cc", m, -0.2, 0.06, 1.755, 1.788, 0.034);
  P.solid(PAPER, m, -0.54, -0.42, 1.84, 2.0, 0.004, 0.06, "FLRTD"); // socket
  for (const y of [1.88, 1.95]) R.cyl(INK, m(-0.48, y, 0.06), m(-0.48, y, 0.075), 0.02, { n: 10 });
  R.hose(INK, [m(-0.48, 1.95, 0.075), m(-0.4, 1.9, 0.12), m(-0.1, 1.72, 0.06), m(0.35, 1.82, 0.05), m(0.75, 1.95, 0.04)], 0.011);
  // DANGER / WARNING
  P.card(PAPER, m, -0.12, 0.24, 2.18, 2.3, 0.005);
  P.card("#d8262c", m, -0.115, 0.06, 2.255, 2.295, 0.009);
  P.card("#ee8a2a", m, 0.065, 0.235, 2.255, 2.295, 0.009);
  P.write(PAPER, m, "DANGER", 0.026, -0.027, 2.264, 0.013, 0.14);
  P.write(INK, m, "WARNING", 0.026, 0.15, 2.264, 0.013, 0.14);
  for (const u of [-0.1, 0.07]) { P.face(INK, m, [[u, 2.19, 0.009], [u + 0.06, 2.19, 0.009], [u + 0.03, 2.245, 0.009]]); for (let l = 0; l < 3; l++) P.card("#8c9195", m, u + 0.07, u + 0.15, 2.235 - l * 0.018, 2.242 - l * 0.018, 0.009); }
  sheet(far, P, m, 0.62, 1.35, 0.17, 0.25, 0.008); // papers at the rear
  sheet(far, P, m, 0.63, 1.62, 0.12, 0.1, 0.008, { color: "#f1e8a8" });
  P.solid("#c8d420", m, 0.46, 0.5, 1.1, 1.32, 0.004, 0.04, "FLRTD"); // hook gauge
  // blue rag over the angle
  P.face("#4f9fd8", m, [[-0.36, 1.81, 0.04], [-0.22, 1.82, 0.045], [-0.24, 1.66, 0.06], [-0.33, 1.63, 0.05]]);
  P.face("#3f8cc6", m, [[-0.24, 1.66, 0.06], [-0.33, 1.63, 0.05], [-0.29, 1.56, 0.055]]);
}

/** big dark fan on a green pipe frame at the front column of the press */
function fanOnBracket(k, far, P, R) {
  const [x, z] = [40.33, -24.92];
  R.cyl(GREEN, [x, 1.75, z], [x, 3.5, z], 0.026, { n: 12 });
  for (const y of far ? [3.1] : [2.05, 3.1]) R.cyl(GREEN, [39.96, y, z], [x, y, z], 0.022, { n: 12 });
  frameFan(k, far, P, x + 0.45, 3.05, z + 0.42, "+x", { s: 0.42, frame: "#4a4d4b", tilt: 0.5, bracket: 0 });
  if (far) return;
  for (const [y, h] of [[3.3, 3.3], [2.75, 2.85]]) R.cyl(GREEN, [x, y, z], [x + 0.36, h, z + 0.42], 0.022, { n: 12 });
  R.hose(INK, [[x + 0.36, 3.05, z + 0.42], [x + 0.13, 2.85, z + 0.2], [x + 0.03, 2.5, z + 0.04], [x + 0.04, 2.0, z], [x - 0.05, 1.76, z]], 0.013);
}

/** open tote with thick rim, inside w x d · floor = y of its inner floor */
function openTote(P, x, z, w, d, y0, floor, y1) {
  const t = P.axes(x, z, "-z");
  const [a, b, e] = [w / 2, d / 2, 0.03];
  P.solid("#1d2023", t, -a - e + 0.008, a + e - 0.008, y0, y1 - 0.03, -b - e + 0.008, b + e - 0.008, "FKLR");
  P.solid("#2a2e31", t, -a - e, a + e, y1 - 0.03, y1, -b - e, b + e, "FKLR");
  for (const s of [-1, 1]) { P.flat("#34393d", t, -a - e, a + e, y1, s > 0 ? b : -b - e, s > 0 ? b + e : -b); P.flat("#34393d", t, s > 0 ? a : -a - e, s > 0 ? a + e : -a, y1, -b, b); }
  P.solid("#16181a", t, -a, a, floor, y1, -b, b, "FKLR");
  P.flat("#202326", t, -a, a, floor, -b, b);
  return t;
}

/** steel table under the side window: chute out of the press, empty tote under it (PLAY fills it), tote with rings on paper beside it, gloves on the shelf */
function sideTable(far, P, R) {
  const m = P.axes(39.05, -25.69, "-z");
  const [A, B, T] = [0.45, 0.29, 0.5];
  const LEG = "#6c8583";
  P.solid(LEG, m, -A, A, T - 0.035, T, -B, B, far ? "FLT" : "FKLRTD");
  for (const s of [-1, 1]) for (const t of far ? [1] : [-1, 1]) P.solid(LEG, m, s * (A - 0.02) - 0.02, s * (A - 0.02) + 0.02, 0.006, T - 0.035, t * (B - 0.02) - 0.02, t * (B - 0.02) + 0.02, far ? "F" : "FKLR");
  // chute: upper face from (y 1.20, z -24.45) to (0.96, -25.50), 0.16 wide
  const c = P.axes(38.84, -24.45, "-z");
  const at = (u, t, o) => [u, 1.2 - 0.24 * t + o, 1.05 * t];
  P.face("#70767a", c, [at(-0.08, 1, 0), at(0.08, 1, 0), at(0.08, 0, 0), at(-0.08, 0, 0)]);
  const [x, z] = [38.84, -25.68];
  if (far) { P.solid("#1d2023", P.axes(x, z, "-z"), -0.19, 0.19, T, 0.9, -0.25, 0.25, "FLRT"); return P.solid("#1d2023", P.axes(39.27, z, "-z"), -0.2, 0.2, T, 0.745, -0.28, 0.28, "FLRT"); }
  P.solid("#5b4a42", m, -A + 0.045, A - 0.045, 0.17, 0.19, -B + 0.045, B - 0.045, "FKLRTD");
  for (const s of [-1, 1]) {
    P.face("#5d6367", c, [at(s * 0.08, 1, 0), at(s * 0.08, 0, 0), at(s * 0.08, 0, 0.03), at(s * 0.08, 1, 0.03)]);
    P.solid(IRON2, m, 0.21 + s * 0.11 - 0.012, 0.21 + s * 0.11 + 0.012, T + 0.001, 0.955, -B + 0.001, -B + 0.02, "FKLRT"); // support of the chute
    for (const t of [-1, 1]) P.solid("#8f9a97", m, s * (A - 0.02) - 0.04, s * (A - 0.02) + 0.04, 0, 0.006, t * (B - 0.02) - 0.04, t * (B - 0.02) + 0.04, "FKLRT");
    P.solid(LEG, m, s * (A - 0.02) - 0.008, s * (A - 0.02) + 0.008, 0.19, 0.22, -B + 0.045, B - 0.045, "LRTD");
  }
  P.face("#4b5054", c, [at(-0.08, 1, -0.004), at(0.08, 1, -0.004), at(0.08, 0, -0.004), at(-0.08, 0, -0.004)]);
  P.face("#8b9296", c, [at(-0.03, 0.995, 0.004), at(0.035, 0.995, 0.004), at(0.02, 0.1, 0.004), at(-0.02, 0.1, 0.004)]); // polished way of the parts
  const a = openTote(P, x, z, 0.32, 0.44, T + 0.002, 0.52, 0.625);
  openTote(P, x, z, 0.32, 0.44, 0.63, 0.64, 0.745);
  const d = openTote(P, x, z, 0.32, 0.44, 0.75, 0.76, 0.9);
  P.card(PAPER, a, -0.1, 0.06, T + 0.03, T + 0.075, 0.246, 0.004);
  P.write(PAPER, d, "CHi1-A", 0.07, 0, 0.78, 0.246, 0.28);
  // tote with rings on newspaper
  const top = P.stack(39.27, z, T + 0.002, 1, { along: "z", w: 0.56, d: 0.4, fill: "paper", names: ["CHR-JATH"], face: "-x", tags: false });
  for (const [u, w] of [[39.2, -25.52], [39.34, -25.55], [39.22, -25.7], [39.33, -25.76]]) ring(R, u, top - 0.05, w, 0.052);
  // gloves
  const glove = (color, u, w, y) => {
    P.face(color, m, [[u, y, w], [u + 0.13, y + 0.01, w + 0.02], [u + 0.15, y + 0.03, w + 0.12], [u + 0.02, y + 0.02, w + 0.13]]);
    for (let i = 0; i < 4; i++) P.face(color, m, [[u + 0.02 + i * 0.032, y + 0.022, w + 0.125], [u + 0.046 + i * 0.032, y + 0.024, w + 0.122], [u + 0.05 + i * 0.034, y + 0.012, w + 0.19], [u + 0.026 + i * 0.034, y + 0.012, w + 0.19]]);
  };
  glove("#c9b9a2", -0.2, 0.02, 0.2);
  glove("#9aa7a5", -0.08, 0.04, 0.235);
}
/** small drawn ring with its teeth, as the press makes it */
function ring(R, x, y, z, r) {
  R.lathe(x, z, [[r, y, STEEL], [r, y + 0.03, "#aeb4b8"], [r * 0.82, y + 0.034, "#e3e6e7"], [r * 0.62, y + 0.034, "#c9ced1"], [r * 0.58, y + 0.006, "#6d7478"], [0.001, y + 0.006, "#8d9498"]], 12);
}

/** three totes on a wood pallet, the top one full of rings on paper */
function woodPallet(far, P, R, x, z) {
  const m = P.axes(x, z, "+x");
  if (far) { P.solid("#c79d62", m, -0.25, 0.25, 0.02, 0.094, -0.34, 0.34, "FLRT"); return P.stack(x, z, 0.095, 3, { along: "x" }); }
  for (const u of [-0.19, 0, 0.19]) P.solid("#b98a52", m, u - 0.035, u + 0.035, 0, 0.07, -0.34, 0.34, "FKLR");
  for (let i = 0; i < 5; i++) P.solid(i % 2 ? "#c79d62" : "#d4ae76", m, -0.25, 0.25, 0.071, 0.094, -0.34 + i * 0.145, -0.24 + i * 0.145, "FKLRTD");
  const top = P.stack(x, z, 0.095, 3, { along: "x", names: ["CHR-STM", "CHR-JATH", "CHR-STM"], fill: "paper", face: "-z" });
  for (let i = 0; i < 12; i++) ring(R, x - 0.21 + (i % 4) * 0.138 + (noise(i, 1) - 0.5) * 0.02, top - 0.045 + (i % 3) * 0.004, z - 0.115 + Math.floor(i / 4) * 0.115, 0.05);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) for (const far of [false, true]) console.log(far ? "far" : "near", p200North(far).reduce((n, p) => n + p.I.length / 3, 0), "triangles");
