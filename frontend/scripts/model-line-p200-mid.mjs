// PRESS 1, row of PM-200-16: line of PM-200-19 (bay F2) and the props all lines of the row share · drawn from นนท์'s photos 96 - 101 (2026-12-17)
//   +X = west (aisle side of the row), +Z = north. Every helper: (k, far, P, ...) with k = kit(), P = props(k, far); dir = where its front looks ("+x", "-x", "+z", "-z"); y 0 = floor.
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

const [AMBER, AMBER2, AMBER3, MESH, WIRE] = ["#dd8a1c", "#c97812", "#8f5a1a", "#cf942880", "#a5671b"];
const [BLUE, BLUE2, NAVY, CREAM, PAPER, INK, YELLOW, GREEN, RED, ORANGE] = ["#1f5fb8", "#184c96", "#223a5e", "#e3dcc3", "#f3f4f1", "#1a1c1f", "#f0dc4e", "#2c9a58", "#c5303a", "#e58a22"];
const [ALU, ALU2, BLACK, IRON] = ["#b3b8ba", "#8b9194", "#1b1d20", "#4a4e50"];

/** axes along a fence: t = metres from a to b, o = to the left of the way */
const along = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [c, s] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return [l, (t, y, o) => [a[0] + c * t + s * o, y, a[1] + s * t - c * o]];
};
/** frame of both fences: posts on foot plates, rails, gate = number of the field that is a door (0 = the first one from a) */
function fence(far, P, a, b, n, { h, rails, gate = -1, fill }) {
  const [l, m] = along(a, b);
  const w = l / n;
  for (let i = 0; i <= n; i++) {
    P.solid(AMBER, m, w * i - 0.028, w * i + 0.028, 0.012, h, -0.028, 0.028, far ? "FK" : "FKLRT");
    if (!far) {
      P.solid(IRON, m, w * i - 0.08, w * i + 0.08, 0, 0.012, -0.08, 0.08, "FKLRT");
      for (const t of [-0.058, 0.058]) for (const o of [-0.058, 0.058]) P.solid("#9aa0a2", m, w * i + t - 0.009, w * i + t + 0.009, 0.012, 0.024, o - 0.009, o + 0.009, "FKLRT");
    }
  }
  for (let i = 0; i < n; i++) {
    const door = i === gate;
    const [t0, t1] = [w * i + 0.03 + (door ? 0.02 : 0), w * (i + 1) - 0.03 - (door ? 0.02 : 0)];
    for (const y of rails) P.solid(y === rails[0] ? AMBER2 : AMBER, m, t0, t1, y - 0.02, y + 0.02, -0.018, 0.018, far ? "FK" : "FKTD");
    fill(m, t0, t1, i);
    if (!door || far) continue;
    for (const t of [t0, t1 - 0.035]) P.solid(AMBER, m, t, t + 0.035, rails[0] + 0.02, rails.at(-1) - 0.02, -0.017, 0.017, "FKLR");
    for (const y of [0.35, h - 0.35]) P.solid(AMBER3, m, t0 - 0.034, t0 + 0.012, y - 0.04, y + 0.04, 0.02, 0.036, "FLRTD"); // hinges
    for (const o of [-0.05, 0.034]) P.solid("#b98a3a", m, t1 - 0.07, t1 + 0.06, h * 0.62, h * 0.62 + 0.03, o, o + 0.016, "FKLRTD"); // latch
  }
}
/** orange fence of upright bars from a to b ([x, z]) in n fields */
export function barFence(k, far, P, a, b, n, { h = 1.35, gate = -1, step = 0.14 } = {}) {
  fence(far, P, a, b, n, { h, rails: [0.12, h - 0.025], gate, fill(m, t0, t1) {
    const c = Math.max(1, Math.round((t1 - t0) / (far ? step * 3 : step)));
    for (let i = 1; i < c; i++) {
      const t = t0 + ((t1 - t0) * i) / c;
      if (far) P.card(AMBER, m, t - 0.03, t + 0.03, 0.14, h - 0.045, 0);
      else P.solid(i % 4 === 2 ? AMBER2 : AMBER, m, t - 0.022, t + 0.022, 0.14, h - 0.045, -0.01, 0.01, "FKLR");
    }
  } });
}
/** orange frames with expanded metal from a to b ([x, z]) in n fields */
export function meshFence(k, far, P, a, b, n, { h = 1.75, gate = -1 } = {}) {
  const rails = [0.14, 0.14 + (h - 0.165) / 3, 0.14 + ((h - 0.165) * 2) / 3, h - 0.025];
  fence(far, P, a, b, n, { h, rails: far ? [rails[0], rails[3]] : rails, gate, fill(m, t0, t1) {
    P.card(MESH, m, t0, t1, 0.16, h - 0.045, 0);
    if (far) return;
    const g = 0.05;
    for (let r = 0; r < 3; r++) {
      const [lo, hi] = [rails[r] + 0.02, rails[r + 1] - 0.02];
      const H = hi - lo;
      for (let q = t0 - H + g / 2; q < t1; q += g) {
        const [f0, f1] = [Math.max(0, (t0 - q) / H), Math.min(1, (t1 - q) / H)];
        if (f1 - f0 < 0.03) continue;
        for (const s of [1, -1]) {
          const [ya, yb] = s > 0 ? [lo + f0 * H, lo + f1 * H] : [hi - f0 * H, hi - f1 * H];
          P.face(WIRE, m, [[q + f0 * H, ya - 0.003, s * 0.004], [q + f1 * H, yb - 0.003, s * 0.004], [q + f1 * H, yb + 0.003, s * 0.004], [q + f0 * H, ya + 0.003, s * 0.004]]);
        }
      }
    }
  } });
}

/** sheet of paper with grey lines on a front · u, y = lower left corner · board = blue clip board behind it */
export function sheet(far, P, m, u, y, b, h, w, { color = PAPER, board = false, tilt = 0 } = {}) {
  if (board) P.card(BLUE, m, u - 0.02, u + b + 0.02, y - 0.02, y + h + 0.05, w - 0.005, tilt);
  P.card(color, m, u, u + b, y, y + h, w, tilt);
  if (far) return;
  P.card("#7d9cc4", m, u + b * 0.12, u + b * 0.8, y + h * 0.88, y + h * 0.93, w + 0.004, tilt);
  for (let i = 0; i < Math.min(9, Math.floor(h / 0.035)); i++) P.card("#a9afb5", m, u + b * 0.08, u + b * (0.9 - ((i * 3) % 4) * 0.06), y + h * (0.8 - i * 0.085), y + h * (0.8 - i * 0.085) + 0.005, w + 0.004, tilt);
}

/** PROGRESSIVE POST: blue board with kanban slots on a cream pipe frame · (x, z) = middle of the foot, 0.66 wide, 0.46 deep, 1.88 high, the board stands at the front side · things = yellow box and date block on the shelf */
export function post(k, far, P, x, z, dir, name, { things = true } = {}) {
  const m = P.axes(x, z, dir);
  const [E, F, B] = [0.31, 0.06, -0.2]; // half width, plane of the board, pipes behind
  const rod = (a, b) => P.pipe(m(...a), m(...b), 0.017, CREAM);
  for (const u of [-E, E]) {
    for (const w of far ? [F - 0.04] : [F - 0.04, B]) rod([u, 0, w], [u, w === B ? 1.62 : 0.94, w]);
    if (far) continue;
    for (const w of [F - 0.04, B]) P.solid(CREAM, m, u - 0.05, u + 0.05, 0, 0.012, w - 0.05, w + 0.05, "FKLRT");
    for (const [y, w1] of [[0.26, F - 0.04], [0.92, 0.24], [1.26, F - 0.04], [1.62, F - 0.04]]) { rod([u, y, B], [u, y, w1]); P.joint(...m(u, y, B)); P.joint(...m(u, y, w1)); }
  }
  if (!far) for (const w of [F - 0.04, B]) rod([-E, 0.26, w], [E, 0.26, w]);
  // board, kanban slots let in
  P.solid(BLUE, m, -E - 0.02, E + 0.02, 0.95, 1.88, F - 0.03, F, far ? "FK" : "FKLRT");
  P.solid(BLUE, m, -E, E, 0.42, 0.88, F - 0.01, F, far ? "F" : "FKLRTD");
  P.solid(NAVY, m, -E - 0.01, E + 0.01, 0.925, 0.943, F, 0.25, "FLRTD");
  P.card(YELLOW, m, -0.17, 0.11, 1.73, 1.83, F + 0.005);
  for (const y of [1.4, 1.5]) P.card(y === 1.4 ? "#b9ad84" : "#a89a6e", m, -E + 0.02, E - 0.04, y === 1.4 ? 1.36 : 1.53, y === 1.4 ? 1.47 : 1.64, F + 0.005);
  if (far) return;
  P.card(PAPER, m, -0.178, 0.118, 1.722, 1.838, F + 0.002);
  P.write(INK, m, "PROGRESSIVE POST", 0.03, -0.03, 1.79, F + 0.009, 0.25);
  P.write(INK, m, name, 0.03, -0.03, 1.745, F + 0.009, 0.2);
  for (const [u, c, t] of [[0.15, GREEN, "17"], [0.2, "#e9ead8", "DEC"], [0.262, YELLOW, "2026"]]) { P.solid(c, m, u - 0.026, u + 0.028, 1.735, 1.8, F, F + 0.02, "FLRT"); P.card(PAPER, m, u - 0.02, u + 0.022, 1.742, 1.785, F + 0.024); P.write(BLUE2, m, t, 0.022, u + 0.001, 1.752, F + 0.028, 0.036); }
  P.card(PAPER, m, 0.17, 0.3, 1.82, 1.87, F + 0.004);
  P.card("#7fc4d6", m, 0.18, 0.29, 1.835, 1.845, F + 0.008);
  P.card(PAPER, m, -0.3, -0.21, 1.74, 1.85, F + 0.004);
  for (const y of [1.76, 1.81]) P.card("#8fa2b4", m, -0.29, -0.23, y, y + 0.02, F + 0.008);
  for (const [y, n, seed] of [[1.53, 17, 1], [1.36, 17, 2]]) {
    // white rail with its numbers, below it clear pockets with cards
    P.solid(PAPER, m, -E + 0.015, E - 0.03, y + 0.112, y + 0.15, F, F + 0.012, "FTD");
    P.card(seed === 1 ? YELLOW : "#8cc9e6", m, 0.1, E - 0.04, y + 0.134, y + 0.146, F + 0.016);
    P.card("#8cc9e6", m, -E + 0.03, -0.12, y + 0.134, y + 0.146, F + 0.016);
    for (let i = 0; i < n; i++) {
      const u = -E + 0.03 + (i * 0.54) / (n - 1);
      P.card("#7d7352", m, u - 0.0025, u + 0.0025, y, y + 0.11, F + 0.009);
      if (seed === 1 && i > 1 && i < 14 && i % 5 !== 4) P.card(i < 6 ? "#e7dfa6" : i % 3 ? "#cfd2c6" : "#8e8f80", m, u + 0.004, u + 0.03, y + 0.004, y + 0.06 + ((i * 7) % 5) * 0.007, F + 0.013);
    }
  }
  [PAPER, PAPER, RED, PAPER, "#a9d6ea", PAPER].forEach((c, i) => { // six labelled pockets
    const u = -0.29 + i * 0.092;
    P.card(c, m, u, u + 0.08, 1.3, 1.335, F + 0.005);
    P.card(c === RED ? PAPER : "#6f7c8c", m, u + 0.012, u + 0.068, 1.313, 1.321, F + 0.009);
    P.solid("#b7aa80", m, u + 0.002, u + 0.078, 1.19, 1.285, F, F + 0.02, "FLRT");
    P.card(["#8b8d80", "#d9d4b4", "#9fa290", "#4e5258", "#c08a55", "#e2e4de"][i], m, u + 0.014, u + 0.066, 1.2, 1.295 + (i % 2) * 0.01, F + 0.024, 0.004);
  });
  for (const y of [1.36, 1.53]) for (let i = 0; i < 18; i++) P.card(i % 5 ? "#8a9198" : RED, m, -E + 0.028 + i * 0.0325, -E + 0.032 + i * 0.0325, y + 0.117, y + 0.13, F + 0.016);
  P.card(YELLOW, m, -0.28, -0.06, 0.82, 0.865, F + 0.005);
  P.write(INK, m, "KANBAN", 0.022, -0.17, 0.834, F + 0.009, 0.18);
  sheet(far, P, m, -0.28, 0.47, 0.22, 0.31, F + 0.008, { tilt: -0.006 });
  sheet(far, P, m, 0.0, 0.44, 0.28, 0.36, F + 0.008, { tilt: 0.008 });
  // table top with the rounded black edge
  rod([-E, 0.92, 0.262], [E, 0.92, 0.262]);
  for (const u of [-E, E]) P.pipe(m(u, 0.92, 0.262), m(u * 0.72, 0.92, 0.262), 0.0215, BLACK);
  if (!things) return;
  P.solid(YELLOW, m, -0.27, -0.02, 0.945, 1.025, 0.1, 0.22, "FKLR");
  P.card(BLUE, m, -0.23, -0.06, 0.96, 1.005, 0.224);
  P.flat(INK, m, -0.26, -0.03, 1.0, 0.11, 0.21);
  P.solid(GREEN, m, 0.13, 0.2, 0.945, 0.985, 0.16, 0.2, "FLRT");
  P.solid(YELLOW, m, 0.205, 0.285, 0.945, 0.985, 0.16, 0.2, "FLRT");
  for (const u of [0.137, 0.212]) P.card(PAPER, m, u, u + 0.056, 0.951, 0.979, 0.204);
}

/** aluminium stand with the black counter (green digits), coloured sheet, green / yellow pocket and hand scanner · (x, z) = middle of the foot, 0.34 wide, 1.5 high */
export function scannerStand(k, far, P, x, z, dir) {
  const m = P.axes(x, z, dir);
  for (const u of [-0.15, 0.15]) P.solid(ALU, m, u - 0.02, u + 0.02, 0, 1.2, -0.02, 0.02, far ? "FK" : "FKLR");
  P.solid(BLACK, m, -0.17, 0.17, 1.2, 1.5, -0.12, 0.06, "FKLRTD");
  P.card("#5fe06a", m, -0.1, 0.03, 1.36, 1.42, 0.064);
  P.card(PAPER, m, -0.16, 0.14, 0.8, 1.17, 0.03);
  if (far) return;
  for (const u of [-0.15, 0.15]) P.solid(ALU2, m, u - 0.02, u + 0.02, 0, 0.04, -0.2, 0.2, "FKLRT");
  for (const y of [0.06, 0.6, 1.16]) P.solid(ALU2, m, -0.13, 0.13, y, y + 0.035, -0.016, 0.016, "FKTD");
  for (const u of [-0.172, 0.16]) P.solid(ALU2, m, u, u + 0.012, 1.2, 1.5, 0.06, 0.07, "FLRT");
  P.write(INK, m, "888", 0.045, -0.035, 1.368, 0.068, 0.11);
  for (const [u, c] of [[0.08, "#c9ced0"], [0.12, RED]]) P.card(c, m, u, u + 0.022, 1.38, 1.402, 0.064);
  P.card("#2f6fbd", m, -0.15, 0.13, 1.13, 1.16, 0.034);
  [RED, ORANGE, "#4f86c9", GREEN, "#8a6bb0", RED].forEach((c, i) => { P.card(c, m, -0.15, -0.09, 1.085 - i * 0.048, 1.108 - i * 0.048, 0.034); for (const u of [-0.07, 0.03]) P.card("#a9afb5", m, u, u + 0.08, 1.092 - i * 0.048, 1.1 - i * 0.048, 0.034); });
  P.solid(YELLOW, m, -0.17, 0.17, 0.62, 0.71, 0.03, 0.1, "FLRD");
  P.solid(GREEN, m, -0.17, 0.17, 0.71, 0.78, 0.03, 0.1, "FLRT");
  [[-0.085, "รอผลิต"], [0.085, "กำลังผลิต"]].forEach(([u, t]) => { P.card(PAPER, m, u - 0.07, u + 0.07, 0.675, 0.735, 0.105); P.write(INK, m, t, 0.034, u, 0.692, 0.109, 0.12); });
  // scanner in its holder, cable down to the foot
  const s = (u, y, w) => m(0.2 + w, y, -u);
  P.solid(BLACK, s, -0.02, 0.02, 0.84, 0.98, 0, 0.03, "FKLRTD");
  P.face(BLACK, s, [[-0.03, 0.98, 0.03], [0.03, 0.98, 0.03], [0.035, 1.03, 0.11], [-0.035, 1.03, 0.11]]);
  P.solid("#2b2e32", s, -0.035, 0.035, 1.0, 1.05, -0.02, 0.1, "FKLRTD");
  k.wire(BLACK, m(0.2, 0.84, 0), m(0.2, 0.3, 0.02), 0.006);
  k.wire(BLACK, m(0.2, 0.3, 0.02), m(0.15, 0.06, 0.03), 0.006);
}

/** two-hand button stand · dir = the side where the operator stands · (x, z) = middle of the foot, 0.98 high */
export function buttonStand(k, far, P, x, z, dir, { color = CREAM } = {}) {
  const m = P.axes(x, z, dir);
  P.solid(color, m, -0.03, 0.03, 0.02, 0.88, -0.03, 0.03, "FKLR");
  P.solid(color, m, -0.16, 0.16, 0.88, 0.97, -0.06, 0.06, "FKLRTD");
  if (far) return;
  for (const s of [-1, 1]) for (const e of [-1, 1]) P.face(IRON, m, [[s * 0.03, 0.02, e * -0.03], [s * 0.2, 0.012, e * 0.13], [s * 0.15, 0.012, e * 0.18], [s * -0.03, 0.02, e * 0.03]]); // crossed feet
  for (const [u, c, r, h] of [[-0.11, GREEN, 0.019, 0.016], [0, RED, 0.024, 0.03], [0.11, GREEN, 0.019, 0.016]]) { const [bx, , bz] = m(u, 0, 0); ring(k, "#d8c23a", bx, bz, r + 0.008, 0.97, 0.976, 16); ring(k, c, bx, bz, r, 0.976, 0.976 + h, 16); }
  for (const u of [-0.05, 0.05]) P.card(INK, m, u - 0.012, u + 0.012, 0.91, 0.934, 0.064);
  k.wire(BLACK, m(0.05, 0.88, -0.02), m(0.07, 0.4, -0.06), 0.007);
  k.wire(BLACK, m(0.07, 0.4, -0.06), m(0.05, 0.02, -0.2), 0.007);
}

/** blue box with the name of the machine and the red / yellow / green status lines on its front · (x, y, z) = middle of the lower front edge · arm = metres of the bracket behind it (0 = none) */
export function machineSign(k, far, P, x, y, z, dir, name, { arm = 0.5 } = {}) {
  const m = P.axes(x, z, dir);
  P.solid(BLUE, m, -0.21, 0.21, y, y + 0.32, -0.24, 0, far ? "FLR" : "FKLRTD");
  [GREEN, YELLOW, RED].forEach((c, i) => P.card(c, m, -0.2, 0.2, y + 0.012 + i * 0.068, y + 0.074 + i * 0.068, 0.005));
  P.card(PAPER, m, -0.2, 0.2, y + 0.216, y + 0.31, 0.005);
  if (arm) P.solid(IRON, m, -0.2, -0.16, y - 0.03, y, -0.24 - arm, -0.02, far ? "L" : "FKLRTD");
  if (far) return;
  P.write(INK, m, name, 0.055, 0, y + 0.24, 0.009, 0.34);
  for (let i = 0; i < 3; i++) P.card(i === 1 ? "#6b5f1c" : PAPER, m, -0.12, 0.1 - i * 0.03, y + 0.036 + i * 0.068, y + 0.05 + i * 0.068, 0.009);
}

/** upright cylinder with a lid, r0 = radius at the bottom */
function ring(k, c, x, z, r, y0, y1, n, { lid = true, r0 = r } = {}) {
  const p = (i, q, y) => [x + q * Math.cos((i * 2 * Math.PI) / n), y, z - q * Math.sin((i * 2 * Math.PI) / n)];
  for (let i = 0; i < n; i++) { k.quad(c, [p(i, r0, y0), p(i + 1, r0, y0), p(i + 1, r, y1), p(i, r, y1)]); if (lid) k.tri(c, [p(i, r, y1), p(i + 1, r, y1), [x, y1, z]]); }
}
/** cable or hose through the points as a round tube */
export function hose(k, far, c, pts, r, { steps = 5, sides = 8 } = {}) {
  if (far) return;
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const line = [];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < steps; s++) { const t = s / steps; line.push([0, 1, 2].map((a) => { const [p, q, u, v] = [at(i - 1)[a], at(i)[a], at(i + 1)[a], at(i + 2)[a]]; return 0.5 * (2 * q + (u - p) * t + (2 * p - 5 * q + 4 * u - v) * t * t + (3 * q - p - 3 * u + v) * t ** 3); })); }
  line.push(pts.at(-1));
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const unit = (v) => v.map((a) => a / Math.hypot(...v));
  let e = [0.31, 0.2, 0.93]; // carried along the line so the tube never twists
  const rings = line.map((p, i) => {
    const t = unit(line[Math.min(i + 1, line.length - 1)].map((v, a) => v - line[Math.max(0, i - 1)][a]));
    const d = e[0] * t[0] + e[1] * t[1] + e[2] * t[2];
    e = unit(e.map((v, a) => v - d * t[a]));
    const f = cross(t, e);
    return Array.from({ length: sides }, (_, n) => p.map((v, a) => v + r * (e[a] * Math.cos((n * 2 * Math.PI) / sides) + f[a] * Math.sin((n * 2 * Math.PI) / sides))));
  });
  for (let i = 0; i < rings.length - 1; i++) for (let n = 0; n < sides; n++) k.quad(c, [rings[i][n], rings[i][(n + 1) % sides], rings[i + 1][(n + 1) % sides], rings[i + 1][n]]);
}

/** lamp tower on a thin pole from y up: green, orange, red · lit = the green one glows */
export function signalTower(k, far, P, x, y, z, { pole = 0.35 } = {}) {
  const N = far ? 4 : 16;
  if (!far) ring(k, "#c9cdcb", x, z, 0.014, y, y + pole, N, { lid: false });
  ring(k, "#d9dbd5", x, z, 0.03, y + pole, y + pole + 0.06, N, { lid: !far });
  [["#37e08a", 0.06], ["#ef7a22", 0.14], ["#d7302f", 0.22]].forEach(([c, h], i) => ring(k, c, x, z, 0.028, y + pole + h, y + pole + h + 0.076, N, { lid: i === 2 }));
}

/** round fan in a square frame, tilted down · (x, y, z) = middle · s = half of the frame · bracket = metres of the two arms behind it */
export function frameFan(k, far, P, x, y, z, dir, { s = 0.36, frame = "#e6e7e2", tilt = 0.25, bracket = 0.4 } = {}) {
  const g = P.axes(x, z, dir);
  const m = (u, v, w) => g(u, y + v * Math.cos(tilt) - w * Math.sin(tilt), w * Math.cos(tilt) + v * Math.sin(tilt));
  for (const [a, b, c, d] of [[-s, s, s - 0.03, s], [-s, s, -s, -s + 0.03], [-s, -s + 0.03, -s + 0.03, s - 0.03], [s - 0.03, s, -s + 0.03, s - 0.03]]) P.solid(frame, m, a, b, c, d, -0.02, 0.02, far ? "FK" : "FKLRTD");
  const N = far ? 6 : 18;
  const p = (i, r, w) => [r * Math.cos((i * 2 * Math.PI) / N), r * Math.sin((i * 2 * Math.PI) / N), w];
  const R = s * 0.82;
  for (let i = 0; i < N; i++) P.face("#1f2326", m, [p(i, R, -0.03), p(i + 1, R, -0.03), [0, 0, -0.03]]);
  for (const e of far ? [] : [-1, 1]) if (bracket) P.solid(frame, g, e * s - 0.015, e * s + 0.015, y - 0.015, y + 0.015, -bracket, 0, "FKLRTD");
  if (far) return;
  for (let b = 0; b < 4; b++) { const t = b * 4.5; P.face("#767d80", m, [p(t, R * 0.18, -0.02), p(t + 0.8, R * 0.9, -0.008), p(t + 3, R * 0.86, -0.022), p(t + 2.2, R * 0.18, -0.022)]); }
  for (const r of [1, 0.72, 0.44]) for (let i = 0; i < N; i++) P.face("#4b5155", m, [p(i, R * r, 0.02), p(i + 1, R * r, 0.02), p(i + 1, R * r - 0.01, 0.02), p(i, R * r - 0.01, 0.02)]);
  for (let i = 0; i < N; i += 2) k.wire("#4b5155", m(...p(i, R * 0.16, 0.024)), m(...p(i, R, 0.02)), 0.0025);
  for (let i = 0; i < N; i++) P.face("#33383b", m, [p(i, R * 0.16, 0.026), p(i + 1, R * 0.16, 0.026), [0, 0, 0.026]]);
  for (let i = 0; i < 4; i++) { const [a, c] = [Math.cos(Math.PI / 4 + (i * Math.PI) / 2), Math.sin(Math.PI / 4 + (i * Math.PI) / 2)]; k.wire(frame, m(a * R, c * R, -0.01), m(a * s * 1.36, c * s * 1.36, -0.01), 0.008); }
}

// line of PM-200-19: machines never move here, their surfaces: table edge x 39.65, feeder x <= 40.05 and z <= -26.84
const [FX, FZ] = [41.0, -26.55]; // corner of the fence at the aisle
const NAME = "PM-200-19";
const [RUST, RUST2, RUST3] = ["#6a3f2c", "#52301f", "#7d5038"];

/** bolts on the foot plates of the fence belong to the fence, also under the post and the table */
const bolt = (p) => p.lo[1] > 0.01 && p.hi[1] < 0.03;
/** things one person would move as one · a part belongs to the first box it lies in completely */
export const MOVE = [
  { id: "FX-P200B-POST", name: "PROGRESSIVE POST PM-200-19", th: "บอร์ดคัมบัง PROGRESSIVE POST PM-200-19", box: [40.15, 40.95, -26.5, -25.9], not: bolt },
  { id: "FX-P200B-TABLE", name: "RECORD TABLE", th: "โต๊ะบันทึกงาน", box: [39.6, 40.15, -26.515, -26.1], y: [0, 1.22], not: bolt },
  { id: "FX-P200B-GAUGE", name: "GAUGE TOOL BOARD", th: "บอร์ดแขวนเกจวัดชิ้นงาน", box: [38.0, 38.95, -26.515, -26.3], y: [1.2, 1.9] },
  { id: "FX-P200B-FENCE-N", name: "MESH FENCE NORTH", th: "รั้วตาข่ายด้านหลังคอยล์", box: [37.2, 41.1, -26.65, -26.2] },
  { id: "FX-P200B-FENCE-A", name: "MESH FENCE AISLE", th: "รั้วตาข่ายริมทางเดิน", box: [40.85, 41.15, -29.65, -26.5] },
  { id: "FX-P200B-SCANNER", name: "SCANNER STAND", th: "ขาตั้งเครื่องสแกน", box: [40.75, 41.3, -30.2, -29.66] },
  { id: "FX-P200B-SCRAP", name: "SCRAP BOX PM-200-19", th: "กระบะเหล็กใส่เศษ", box: [39.55, 41.95, -34.64, -33.6] },
  { id: "FX-P200B-STEP", name: "STEP PLATE", th: "แท่นยืนเหล็ก", box: [40.5, 41.7, -35.3, -34.62] },
  { id: "FX-P200B-TOTE", name: "PART TOTE STAND", th: "ขาตั้งลังรับชิ้นงาน", box: [39.5, 40.5, -35.85, -34.8] },
  { id: "FX-P200B-STACK", name: "TOTE SKID", th: "ฐานเหล็กวางลังชิ้นงาน", box: [40.75, 42.05, -36.1, -35.3] },
  { id: "FX-P200B-TOTES-E", name: "TOTE STACKS", th: "กองลังหลังรั้ว", box: [36.5, 37.3, -27.95, -26.7] },
  { id: "FX-P200B-WOOD", name: "WOOD SKID", th: "พาเลทไม้ในรั้ว", box: [40.15, 40.85, -28.9, -27.5] },
  { id: "FX-P200B-FAN", name: "FAN PM-200-19", th: "พัดลม PM-200-19", box: [39.0, 40.0, -36.8, -35.6], y: [1.9, 3.2] },
  { id: "FX-P200B-HOSES", name: "AIR HOSES", th: "สายลมและสายไฟหน้าเครื่อง", box: [39.6, 40.6, -33.2, -31.7] },
];

/** 0..1, same value for the same numbers */
const noise = (...v) => { const s = Math.sin(v.reduce((a, b, i) => a + b * [12.9898, 78.233, 37.719, 4.581][i], 0)) * 43758.5453; return s - Math.floor(s); };

/** steel box on feet with scrap: inside x 40.65..41.79, z -34.55..-33.75, floor y 0.16, rim 0.86, heap below 0.5 (PLAY adds its own on top) */
function scrapBox(k, far, P) {
  chute(k, far, [39.62, 1.1, -34.2], [40.95, 0.95, -34.18]);
  if (!far) for (const z of [-34.262, -34.12]) k.box(IRON, 40.612, 40.63, 0.86, 0.978, z - 0.01, z + 0.01); // props of the slide on the rim
  const m = P.axes(41.22, -34.15, "+x");
  const [U, W] = [0.45, 0.62];
  if (far) {
    P.solid(RUST, m, -U, U, 0.12, 0.86, -W, W, "FKLR");
    return P.flat("#8b9094", m, -U + 0.04, U - 0.04, 0.5, -W + 0.04, W - 0.04);
  }
  const walls = [["+x", 0.62, 0.45], ["-x", 0.62, 0.45], ["+z", 0.45, 0.62], ["-z", 0.45, 0.62]];
  for (const [dir, out, half] of walls) {
    const q = P.axes(41.22, -34.15, dir);
    P.solid(RUST, q, -half, half, 0.13, 0.84, out - 0.03, out, "FKTD");
    P.solid(RUST2, q, -half + 0.05, half - 0.05, 0.825, 0.86, out - 0.042, out + 0.01, "FKLRTD"); // folded rim
    P.solid(RUST2, q, -half + 0.05, half - 0.05, 0.13, 0.17, out, out + 0.01, "FLRTD");
    // calm rust: two wide soft patches per side, close to the ground colour
    for (let i = 0; i < 2; i++) {
      const [u, y, r] = [(i ? 0.4 : -0.35) * half, i ? 0.36 + noise(out, half) * 0.1 : 0.6, 0.13 + noise(i, out, 3) * 0.05];
      const p = Array.from({ length: 14 }, (_, n) => { const g = r * (0.94 + noise(n, i, half, out) * 0.12); return [Math.max(-half + 0.06, Math.min(half - 0.06, u + 1.5 * g * Math.cos((n * 2 * Math.PI) / 14))), Math.max(0.18, Math.min(0.815, y + g * Math.sin((n * 2 * Math.PI) / 14))), out + 0.004]; });
      for (let n = 1; n < 13; n++) P.face(i % 2 ? "#734630" : "#613826", q, [p[0], p[n], p[n + 1]]);
    }
  }
  P.flat(RUST2, m, -U, U, 0.16, -W, W);
  for (const u of [-1, 1]) for (const w of [-1, 1]) {
    const [a, b] = [u > 0 ? U - 0.045 : -U - 0.012, w > 0 ? W - 0.045 : -W - 0.012];
    P.solid(RUST2, m, a, a + 0.057, 0.02, 0.89, b, b + 0.057, "FKLRT");
    P.solid(IRON, m, a - 0.025, a + 0.082, 0, 0.02, b - 0.025, b + 0.082, "FKLRT");
    k.wire(RUST3, m(u * (U - 0.09), 0.13, w * (W + 0.004)), m(u * (U + 0.004), 0.05, w * (W + 0.004)), 0.006);
  }
  P.card(PAPER, m, -0.4, -0.35, 0.72, 0.78, W + 0.008, 0.004);
  // scrap: hump of steel blanks
  const top = (u, w) => 0.3 + 0.1 * Math.cos((u / U) * 1.3) * Math.cos((w / W) * 1.3);
  const n = 6;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const g = (a, b) => { const [u, w] = [(-1 + (2 * a) / n) * (U - 0.03), (-1 + (2 * b) / n) * (W - 0.03)]; return [u, top(u, w) + noise(a, b, 7) * 0.025, w]; };
    P.face((i + j) % 3 ? "#7c8286" : "#6a7074", m, [g(i, j + 1), g(i + 1, j + 1), g(i + 1, j), g(i, j)]);
  }
  for (let i = 0; i < 170; i++) {
    const [u, w, t, l] = [(noise(i, 1) - 0.5) * 1.7 * (U - 0.08), (noise(i, 2) - 0.5) * 1.75 * (W - 0.08), noise(i, 3) * 6.28, 0.03 + noise(i, 4) * 0.03];
    const [c, s, y] = [Math.cos(t), Math.sin(t), top(u, w) + 0.024 + noise(i, 5) * 0.035];
    const p = (a, b, h) => [u + a * c - b * s, y + h, w + a * s + b * c];
    P.face(["#c3c8ca", "#a9afb2", "#d7dad9", "#8d9396"][i % 4], m, [p(-l, 0.016, 0), p(l, 0.016, noise(i, 6) * 0.03), p(l, -0.016, noise(i, 6) * 0.03 + 0.006), p(-l, -0.016, 0.006)]);
  }
  hose(k, far, "#d9dbd6", [m(0.1, 0.872, 0.3), m(0.2, 0.9, 0.42), m(0.3, 0.872, 0.6), m(0.34, 0.8, 0.66)], 0.005, { sides: 5 });
}

/** sheet steel slide 0.16 wide, its upper face runs from a to b (PLAY slides along this line) */
function chute(k, far, a, b) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const [nx, nz] = [(b[2] - a[2]) / l, -(b[0] - a[0]) / l];
  const p = (q, e, y) => [q[0] + nx * e, q[1] + y, q[2] + nz * e];
  const plate = (c, e0, e1, y0, y1) => {
    const v = [p(a, e0, y0), p(b, e0, y0), p(b, e1, y0), p(a, e1, y0), p(a, e0, y1), p(b, e0, y1), p(b, e1, y1), p(a, e1, y1)];
    for (const f of [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) k.quad(c, f.map((i) => v[i]));
  };
  plate("#8d9598", -0.08, 0.08, -0.006, 0);
  if (far) return;
  for (const e of [-1, 1]) plate("#6f777b", e * 0.083 - 0.003, e * 0.083 + 0.003, -0.006, 0.035);
}

/** checker plate step in front of the press */
function step(k, far, P) {
  const m = P.axes(41.1, -34.96, "+x");
  const [U, W, c] = [0.29, 0.48, "#2f5a4c"];
  P.solid(c, m, -U, U, 0.2, 0.235, -W, W, "FKLRTD");
  if (far) return;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 15; j++) {
    const [u, w, s] = [-U + 0.045 + i * 0.0625, -W + 0.045 + j * 0.0637, (i + j) % 2 ? 1 : -1];
    P.face("#48796a", m, [[u - 0.018, 0.239, w + s * 0.018 + 0.004], [u + 0.018, 0.239, w - s * 0.018 + 0.004], [u + 0.018, 0.239, w - s * 0.018 - 0.004], [u - 0.018, 0.239, w + s * 0.018 - 0.004]]);
  }
  for (const u of [-1, 1]) for (const w of [-1, 1]) {
    P.solid(c, m, u * 0.25 - 0.025, u * 0.25 + 0.025, 0.05, 0.2, w * 0.43 - 0.025, w * 0.43 + 0.025, "FKLR");
    const [x, , z] = m(u * 0.25, 0, w * 0.43);
    ring(k, "#27463c", x, z, 0.036, 0.012, 0.05, 12, { r0: 0.055 });
    ring(k, IRON, x, z, 0.062, 0, 0.012, 12);
  }
}

/** steel skid with full totes, small stand with the open tote for PLAY, stacks behind the fence */
function totes(k, far, P) {
  const m = P.axes(41.4, -35.7, "+x");
  const [U, W, G] = [0.28, 0.55, "#33403d"];
  for (const u of [-1, 1]) P.solid(G, m, u * U - 0.03, u * U + 0.03, 0.14, 0.2, -W, W, far ? "FKLR" : "FKLRTD");
  P.solid("#4b5552", m, -U + 0.03, U - 0.03, 0.17, 0.19, -W, W, far ? "FKT" : "FKTD");
  for (const u of [-1, 1]) for (const w of [-1, 1]) {
    const [x, , z] = m(u * U, 0, w * (W - 0.035));
    if (far) { k.box(G, x - 0.035, x + 0.035, 0, 0.3, z - 0.035, z + 0.035); continue; }
    ring(k, G, x, z, 0.038, 0.06, 0.31, 12);
    ring(k, "#26302e", x, z, 0.04, 0.015, 0.06, 12, { r0: 0.062 });
    ring(k, IRON, x, z, 0.07, 0, 0.015, 12);
  }
  const o = { along: "z", w: 0.5, d: 0.42, h: 0.175, face: "+x" };
  P.stack(41.67, -35.7, 0.192, 7, { ...o, names: ["CHI-A", "CHR-GM", "CHR-CS", "CHR-TGT", "CHR-GM", "CHI-CS", "CHR-ATC"], green: [0, 0, 0, 0, 1], fill: "parts" });
  P.stack(41.2, -35.7, 0.192, 5, { ...o, names: ["CHI-A", "CHR-GM", "CHI-A", "CHR-GM", "CHI-A"], green: [0, 1], fill: "paper" });
  chute(k, far, [39.62, 1.12, -35.2], [40.06, 0.97, -35.42]);
  if (!far) P.pipe([40.04, 0.74, -35.41], [40.04, 0.972, -35.41], 0.01, IRON);
  // stand: its tote stays empty, PLAY fills it
  const t = P.axes(40.2, -35.5, "+x");
  for (const u of [-0.23, 0.23]) for (const w of [-0.14, 0.14]) { P.pipe(t(u, 0, w), t(u, 0.74, w)); if (!far) { P.joint(...t(u, 0.72, w)); P.joint(...t(u, 0.2, w)); } }
  for (const w of [-0.14, 0.14]) for (const y of far ? [0.72] : [0.2, 0.72]) P.pipe(t(-0.23, y, w), t(0.23, y, w));
  if (!far) for (const u of [-0.23, 0.23]) for (const y of [0.2, 0.72]) P.pipe(t(u, y, -0.14), t(u, y, 0.14));
  for (const [dir, half, out] of [["+x", 0.27, 0.18], ["-x", 0.27, 0.18], ["+z", 0.18, 0.27], ["-z", 0.18, 0.27]]) {
    const q = P.axes(40.2, -35.5, dir);
    P.solid("#26292d", q, -half + 0.012, half - 0.012, 0.76, 0.885, out - 0.018, out - 0.008, far ? "FK" : "FKT");
    if (far) continue;
    P.solid("#33373c", q, -half, half, 0.882, 0.9, out - 0.02, out, "FKLRTD");
    for (const e of [-1, 0, 1]) P.solid("#2d3135", q, e * half * 0.7 - 0.008, e * half * 0.7 + 0.008, 0.765, 0.882, out - 0.008, out - 0.001, "FLR");
  }
  P.flat("#1f2225", t, -0.25, 0.25, 0.775, -0.16, 0.16);
  if (!far) P.write(PAPER, P.axes(40.2, -35.5, "+x"), "CHR-GM", 0.045, 0, 0.805, 0.176, 0.16);
  // behind the fence
  const b = { along: "x", w: 0.56, d: 0.38, h: 0.21, face: "+z" };
  P.stack(36.92, -27.0, 0.005, 6, { ...b, names: ["CHR-GM", "CHR-STM", "CHR-GM", "CHI-A", "CHR-STM", "CHR-GM"], green: [0, 0, 0, 1, 0, 1], cards: "yellow", fill: "parts" });
  P.stack(36.92, -27.5, 0.005, 5, { ...b, names: ["CHI-A", "CHR-GM", "CHI-A", "CHR-GM", "CHR-STM"], green: [0, 0, 1], cards: "yellow" });
}

/** record table, gauge board, helmet and the sheets that hang on the north fence */
function northSide(k, far, P) {
  const f = P.axes(39.9, FZ + 0.03, "+z"); // u to the east from here on, w away from the fence
  // table: thin steel top, two legs, clip board at its front
  P.solid("#7f868a", f, -0.22, 0.22, 0.94, 0.965, 0.02, 0.36, far ? "FLRT" : "FKLRTD");
  for (const u of [-0.19, 0.19]) P.solid("#6c7377", f, u - 0.018, u + 0.018, 0, 0.94, 0.3, 0.336, far ? "F" : "FKLR");
  sheet(far, P, f, -0.18, 0.5, 0.3, 0.38, 0.385, { board: true, tilt: 0.006 });
  // gauge board
  const g = P.axes(38.5, FZ + 0.045, "+z");
  P.solid(BLUE, g, -0.42, 0.4, 1.46, 1.82, 0, 0.015, far ? "F" : "FKLRTD");
  if (far) return;
  for (const u of [-0.19, 0.19]) { P.solid("#6c7377", f, u - 0.018, u + 0.018, 0, 0.94, 0.03, 0.066, "FKLR"); P.solid(IRON, f, u - 0.035, u + 0.035, 0, 0.01, 0.29, 0.35, "FLRT"); }
  P.solid("#5d6468", f, -0.17, 0.17, 0.3, 0.33, 0.04, 0.06, "FKTD");
  P.solid("#3c4145", f, -0.06, 0.06, 0.87, 0.9, 0.39, 0.402, "FLRTD"); // clip
  P.card(YELLOW, f, 0.0, 0.1, 0.89, 0.99, 0.41, 0.02);
  // paper pile, tape dispenser, dark cup
  for (let i = 0; i < 4; i++) P.solid(i % 2 ? "#e3e4df" : PAPER, f, -0.2 + i * 0.012, 0.03 + i * 0.008, 0.965 + i * 0.007, 0.972 + i * 0.007, 0.08 + i * 0.01, 0.31 - i * 0.008, "FLRT");
  P.solid("#52c24a", f, 0.05, 0.21, 0.966, 0.985, 0.2, 0.29, "FKLRT");
  for (const w of [0.21, 0.28]) P.face("#52c24a", f, [[0.06, 0.985, w], [0.2, 0.985, w], [0.19, 1.05, w], [0.1, 1.01, w]]);
  for (let i = 0; i < 18; i++) { const p = (r, n, w) => [0.145 + r * Math.cos((n * Math.PI) / 9), 1.045 + r * Math.sin((n * Math.PI) / 9), w]; for (const w of [0.232, 0.258]) P.face("#e9e2c4", f, [p(0.042, i, w), p(0.042, i + 1, w), p(0.022, i + 1, w), p(0.022, i, w)]); P.face("#d8cfae", f, [p(0.042, i, 0.258), p(0.042, i, 0.232), p(0.042, i + 1, 0.232), p(0.042, i + 1, 0.258)]); P.face(INK, f, [p(0.022, i, 0.232), p(0.022, i, 0.258), p(0.022, i + 1, 0.258), p(0.022, i + 1, 0.232)]); }
  const [cx, , cz] = f(0.11, 0, 0.12);
  ring(k, "#24344f", cx, cz, 0.04, 0.966, 1.15, 16, { r0: 0.034 });
  ring(k, "#16191d", cx, cz, 0.043, 1.15, 1.172, 16);
  // sheets on the fence over the table
  sheet(far, P, f, -0.02, 1.36, 0.25, 0.36, 0.035, { board: true, tilt: -0.004 });
  P.solid("#3c4145", f, 0.06, 0.16, 1.72, 1.745, 0.035, 0.045, "FLRTD");
  for (let i = 0; i < 4; i++) sheet(i < 3, P, f, -0.02 + i * 0.02, 1.2 - i * 0.006, 0.19, 0.12, 0.03 + i * 0.006, { color: i % 2 ? "#e4e6e3" : PAPER, tilt: (i - 1.5) * 0.004 });
  // helmet on a hook
  const [hx, hy, hz] = [39.28, 1.6, FZ + 0.15];
  P.solid("#8d9497", P.axes(hx, FZ, "+z"), -0.012, 0.012, 1.74, 1.86, 0.03, 0.036, "FLRT");
  const p = (i, j) => { const [a, b] = [(i * Math.PI) / 9, (j * Math.PI) / 12]; return [hx + 0.115 * Math.cos(a) * Math.cos(b), hy + 0.14 * Math.sin(b), hz + 0.1 * Math.sin(a) * Math.cos(b)]; };
  for (let i = 0; i < 18; i++) for (let j = 0; j < 6; j++) k.quad("#1f63b5", [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)]);
  ring(k, "#1a5197", hx, hz, 0.115, hy - 0.022, hy, 18, { r0: 0.128, lid: false });
  P.solid("#1a5197", P.axes(hx, hz + 0.1, "+z"), -0.09, 0.09, hy - 0.02, hy - 0.008, -0.02, 0.055, "FKLRTD");
  P.card(PAPER, P.axes(hx, hz + 0.108, "+z"), -0.022, 0.022, hy + 0.045, hy + 0.08, 0, 0);
  hose(k, far, INK, [[hx - 0.11, hy - 0.02, hz], [hx - 0.06, hy - 0.16, hz + 0.02], [hx + 0.06, hy - 0.17, hz + 0.02], [hx + 0.11, hy - 0.02, hz]], 0.005, { sides: 5 });
  // gauges: bent steel plates with jaws on hooks, red and yellow tags
  P.card(YELLOW, g, -0.17, 0.17, 1.755, 1.81, 0.019);
  P.write(INK, g, "GAUGE CHECK PART", 0.03, 0, 1.77, 0.023, 0.31);
  for (let i = 0; i < 6; i++) {
    const [u, t] = [-0.33 + i * 0.13, (noise(i, 9) - 0.5) * 0.02];
    P.solid("#50565a", g, u - 0.004, u + 0.004, 1.725, 1.733, 0.015, 0.09, "FLRTD");
    P.solid("#979da0", g, u - 0.045, u + 0.03, 1.6 + t, 1.73, 0.03, 0.04, "FKLRTD");
    P.solid("#7d8487", g, u - 0.045, u + 0.045, 1.57 + t, 1.615 + t, 0.028, 0.1, "FKLRTD");
    P.solid("#b4b9bb", g, u + 0.012, u + 0.04, 1.6 + t, 1.69, 0.045, 0.06 + (i % 3) * 0.012, "FKLRTD");
    P.solid("#6a7074", g, u - 0.03, u - 0.008, 1.62 + t, 1.66 + t, 0.041, 0.085, "FLRTD");
    P.card(i % 2 ? YELLOW : RED, g, u - 0.03, u + 0.03, 1.475 + t, 1.565 + t, 0.088, t);
    P.card("#6b2226", g, u - 0.02, u + 0.02, 1.52 + t, 1.527 + t, 0.092, 0);
  }
}

/** what hangs on the aisle fence, the fences themselves and the beacon */
function fences(k, far, P) {
  const h = 1.85;
  meshFence(k, far, P, [FX - 0.075, FZ], [37.3, FZ], 4, { h });
  meshFence(k, far, P, [FX, FZ - 0.075], [FX, -29.52], 2, { h, gate: 0 });
  k.box(AMBER, FX - 0.04, FX + 0.04, 0.012, h + 0.015, FZ - 0.04, FZ + 0.04); // thick corner post
  if (!far) k.box(IRON, FX - 0.1, FX + 0.1, 0, 0.011, FZ - 0.03, FZ + 0.09);
  const a = P.axes(FX + 0.024, -28.8, "+x");
  P.card(BLUE, a, 0.12, 0.54, 1.02, 1.46, 0.01);
  P.card(PAPER, a, 0.15, 0.51, 1.04, 1.34, 0.016, 0.003);
  P.card(PAPER, a, 0.2, 0.46, 1.5, 1.74, 0.01);
  if (far) return;
  P.write(INK, a, "STOCK COIL", 0.032, 0.33, 1.69, 0.014, 0.22);
  P.write(INK, a, NAME, 0.032, 0.33, 1.645, 0.014, 0.22);
  P.write(BLUE2, a, "กำลังผลิตชิ้นงาน", 0.032, 0.33, 1.59, 0.014, 0.23);
  P.card("#7fc4d6", a, 0.22, 0.44, 1.52, 1.57, 0.014);
  P.write(PAPER, a, NAME, 0.04, 0.33, 1.375, 0.016, 0.26);
  P.card("#7fa9d6", a, 0.17, 0.49, 1.285, 1.32, 0.022);
  for (let i = 0; i < 6; i++) {
    for (const [u, b] of [[0.17, 0.05], [0.3, 0.06], [0.38, 0.1]]) P.card(["#3f4a55", "#7d9cc4"][i % 2], a, u, u + b, 1.066 + i * 0.036, 1.073 + i * 0.036, 0.022);
    P.face("#2b3a4a", a, [[0.24, 1.06 + i * 0.036, 0.022], [0.27, 1.072 + i * 0.036, 0.022], [0.268, 1.08 + i * 0.036, 0.022], [0.238, 1.07 + i * 0.036, 0.022]]);
  }
  for (const [u, y] of [[0.22, 1.73], [0.44, 1.73], [0.16, 1.45], [0.5, 1.45]]) P.card("#c8ccd0", a, u - 0.012, u + 0.012, y - 0.006, y + 0.018, 0.026);
  // orange beacon on the top rail
  const [bx, bz] = [40.2, FZ];
  ring(k, "#3a3e41", bx, bz, 0.05, h - 0.005, h + 0.03, 18);
  ring(k, "#ee5a1e", bx, bz, 0.042, h + 0.03, h + 0.12, 18, { r0: 0.046 });
  ring(k, "#f58a4a", bx, bz, 0.03, h + 0.12, h + 0.135, 18, { r0: 0.042 });
}

/** paint and wear under the line, node floor_point_calls · lanes of the plant are at y 0.03, the mark of the loads lies over them */
function floorMarks(far) {
  const f = kit();
  for (const [x, z, s, t] of [[40.72, -36.1, 1, 1], [42.08, -36.1, -1, 1], [42.08, -35.32, -1, -1], [40.72, -35.32, 1, -1]]) {
    f.strip("#e9ebe6", [x - s * 0.02, z], [x + s * 0.3, z], 0.04, 0.036);
    f.strip("#e9ebe6", [x, z + t * 0.02], [x, z + t * 0.22], 0.04, 0.036);
  }
  if (!far) for (const [x, z, r, seed] of [[40.28, -32.75, 0.3, 1], [40.1, -33.4, 0.17, 2], [40.45, -31.9, 0.1, 3]]) {
    const p = Array.from({ length: 22 }, (_, i) => { const q = r * (0.72 + noise(i, seed) * 0.5); return [x + 0.8 * q * Math.cos((i * Math.PI) / 11), 0.018, z - 1.3 * q * Math.sin((i * Math.PI) / 11)]; });
    p.forEach((v, i) => f.tri("#3c4a45", [v, p[(i + 1) % 22], [x, 0.018, z]]));
  }
  return f.out("floor_point_calls", true);
}

export function p200Mid(far) {
  const k = kit();
  const P = props(k, far);
  fences(k, far, P);
  post(k, far, P, 40.56, FZ + 0.31, "+z", NAME);
  northSide(k, far, P);
  scannerStand(k, far, P, FX, -29.86, "+x");
  scrapBox(k, far, P);
  step(k, far, P);
  totes(k, far, P);
  frameFan(k, far, P, 39.5, 2.55, -36.3, "+x", { s: 0.42, bracket: 0 });
  if (!far) {
    for (const y of [2.3, 2.8]) k.box("#e6e7e2", 39.46, 39.6, y, y + 0.035, -35.885, -35.622);
    // on the foot shelf of the post: cream switch box, paper roll beside it
    const b = P.axes(40.56, FZ + 0.31, "+z");
    P.solid("#ded8c6", b, -0.12, 0.25, 0.28, 0.37, -0.18, 0.0, "FKLRTD");
    P.solid("#b9b29c", b, 0.04, 0.09, 0.31, 0.34, 0.0, 0.012, "FLRTD");
    P.write("#4b4f52", b, "SWITCH BOX", 0.02, -0.04, 0.315, 0.004, 0.13);
    const [rx, , rz] = b(-0.2, 0, -0.07);
    ring(k, "#e4e1da", rx, rz, 0.045, 0, 0.62, 16);
    ring(k, "#5a5f62", rx, rz, 0.018, 0.62, 0.624, 12);
    P.card("#b9a6d6", b, -0.35, -0.27, 1.2, 1.31, 0.068, 0.02);
    P.card("#efe9a0", b, 0.21, 0.3, 1.02, 1.12, 0.068, -0.01);
    // skid inside the fence with a cut strip end, red rag
    P.pallet(40.5, -28.2, { w: 0.6, d: 1.0, kind: "wood" });
    for (const [i, e] of [0, 1, 2].entries()) k.box(["#c79d62", "#b98a52", "#d0a86f"][i], 40.3 + e * 0.02, 40.62, 0.131 + e * 0.07, 0.2 + e * 0.07, -28.62 + e * 0.05, -27.8 - e * 0.1);
    k.box("#c3334a", 40.36, 40.6, 0.341, 0.365, -28.35, -28.12);
    // hoses and cable from the table of the press to the floor
    hose(k, far, "#d58a4e", [[39.67, 0.95, -32.6], [39.82, 0.8, -32.55], [39.84, 0.35, -32.6], [39.95, 0.04, -32.75], [40.15, 0.028, -32.95], [40.3, 0.028, -33.12]], 0.011);
    hose(k, far, "#c97c44", [[39.67, 0.95, -32.68], [39.8, 0.6, -32.72], [39.86, 0.12, -32.68], [40.02, 0.028, -32.5], [40.25, 0.028, -32.42], [40.45, 0.028, -32.5]], 0.011);
    hose(k, far, BLACK, [[39.67, 0.9, -32.76], [39.88, 0.55, -32.6], [39.86, 0.4, -32.35], [39.8, 0.06, -32.2], [39.95, 0.03, -32.0], [40.12, 0.03, -31.9]], 0.014);
    for (const [x, z, t] of [[40.3, -33.12, 1], [40.45, -32.5, 0]]) k.box("#c2a24a", x - 0.012, x + 0.04 - t * 0.02, 0.014, 0.042, z - 0.015 - t * 0.02, z + 0.015);
    k.box("#22201f", 40.02, 40.34, 0.0, 0.016, -32.1, -31.86); // oil mat
  }
  const out = [...k.out("area_F2_p200_mid", true), ...floorMarks(far)];
  const n = out.reduce((a, p) => a + p.I.length / 3, 0);
  if (n > (far ? 1000 : 42000)) throw new Error(`p200Mid(${far}): ${n} triangles, over the budget`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) for (const far of [false, true]) {
  const out = p200Mid(far);
  for (const { pos } of out) for (let i = 0; i < pos.length; i += 3) if (!(pos[i] >= 36.5 && pos[i] <= 42.13 && pos[i + 1] > -0.001 && pos[i + 1] < 3.1 && pos[i + 2] >= -36.75 && pos[i + 2] <= -25.9)) throw new Error("outside the line: " + pos.slice(i, i + 3));
  console.log(far ? "far" : "near", out.reduce((n, p) => n + p.I.length / 3, 0), "triangles");
}
