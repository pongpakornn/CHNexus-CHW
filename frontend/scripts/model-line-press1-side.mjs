// Side of the press row PM-400-01 .. PM-800-01 (F3): yellow gates with die carts, controls on the press columns, rail strips in the aisle, rows of press dies · drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   One looks from the road to the north: left = high x (presses), right = low x (dies). Free to walk: x 60.0..63.0 (columns at 60.9). Nothing within 0.8 m of TC-340-02 and PM-200-18.
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

const [AMBER, AMBER2, MESH, WIRE] = ["#e89b14", "#c67f10", "#cf942880", "#b9801f"];
const [IRON, IRON2, IRON3, PIT, PLATE, PLATE2, WORN, BRASS, CAP] = ["#2e3032", "#3a3c3e", "#242628", "#131415", "#8d908e", "#a3a5a1", "#6f7271", "#b98a3c", "#d9b92a"];
const [WOOD, RAIL, RAILDARK, CREAM, CREAM2, INK, PAPER, BLUE, NAVY] = ["#cda66a", "#9aa09e", "#3f4543", "#d9d6c8", "#bfbcae", "#1c1e20", "#f1f3f0", "#2362b4", "#25407f"];
const [RED, YELLOW, GREEN, BIN, BIN2, STENCIL, CAN, CAN2] = ["#c9303a", "#efd02c", "#2f9d57", "#1c4a39", "#2a5d49", "#b9c4ba", "#7d8488", "#9aa1a5"];
const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return s - Math.floor(s); };

/** one gate per press: side = x of the press wall + 14 mm (the open backs of the controls sit 6 mm in it), z = its front, carts = middle of the two die carts, mesh = z of the panel along the aisle, ctrl = z of the controls on the press */
const BAYS = [
  { name: "PM-400-01", side: 65.82, z: -41.95, carts: [-41.25, -40.1], mesh: [-40.75, -39.5], ctrl: -40.32 },
  { name: "PM-300-05", side: 65.345, z: -37.6, carts: [-36.9, -35.75], mesh: [-36.4, -35.1], ctrl: -37.05 },
  { name: "PM-300-06", side: 65.35, z: -30.7, carts: [-30.0, -28.9], mesh: [-29.6, -28.35], ctrl: -30.2 },
  { name: "PM-350-01", side: 64.98, z: -23.85, carts: [-23.15, -22.05], mesh: [-22.75, -21.6], ctrl: -23.5 },
  { name: "PM-800-01", side: 64.825, z: -20.4, carts: [-19.7, -18.6], mesh: [-19.2, -17.95], ctrl: -19.95 },
];
/** rows of dies from south to north, aisle row first · G = grid on a bed, D = two dies, S = one, W = wooden boards on top, C = cage with round parts, blank = the cross way */
const [NEAR_ROW, FAR_ROW] = ["GDWDDSDD  DDCDWDSDDCDD", "DDCDSDCD  DCDDSDCWDDCD"];
const [ROW0, PITCH] = [-41.27, 1.17];

export function press1Side(far) {
  const k = kit();
  const P = props(k, far);
  floor(k, far);
  BAYS.forEach((b, i) => bay(k, far, P, b, i));
  for (const [x, w, row] of [[59.3, 1.32, NEAR_ROW], [57.96, 1.14, FAR_ROW]]) [...row].forEach((c, i) => {
    const z = ROW0 + i * PITCH;
    if (c === "C") cage(k, far, P, x, z, w - 0.06, 0.98, i);
    else if (c !== " ") pile(k, far, P, x, z, 0.1, w, c, i);
  });
  bin(k, far, P, 59.03, -42.45, 1.3, 0.9, "tray");
  bin(k, far, P, 57.85, -42.4, 0.86, 1.1, "plates");
  return k.out("area_F3_press1_side", true);
}

/** rails for the die carts (two strips each) + the dashed orange line along the gates */
function floor(k, far) {
  for (const b of BAYS) for (const z of b.carts) for (const s of far ? [0] : [-0.28, 0.28]) {
    k.strip(far ? RAIL : RAILDARK, [60.1, z + s], [b.side - 0.15, z + s], far ? 0.1 : 0.15, 0.038);
    if (!far) for (const e of [-0.05, 0.05]) k.strip(RAIL, [60.1, z + s + e], [b.side - 0.15, z + s + e], 0.022, 0.044);
  }
  // not at TC-340-02 and PM-200-18
  for (const [z0, z1] of [[-42.5, -34.4], [-30.75, -28.3], [-23.9, -16.4]]) k.dash("#e0772a", [62.93, z0], [62.93, z1], 0.1, 0.032, 1.1, 0.35);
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
function die(k, far, P, x, z, y, w, d, seed, { top = "slots", h = 0.5, turn = 0 } = {}) {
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
  const metal = top === "dark" ? WORN : rnd(2) > 0.45 ? PLATE2 : PLATE;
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
  if (top === "grid") for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const [u, v, p, q] = [i * a * 0.5, j * b * 0.5, a * 0.205, b * 0.205];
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
function pile(k, far, P, x, z, y, w, kind, seed, depth = 0.96) {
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

/** steel cage with round steel parts */
function cage(k, far, P, x, z, w, d, seed) {
  const [a, b, c] = [w / 2, d / 2, seed % 2 ? "#2b4a73" : "#3b4146"];
  const m = P.axes(x, z, "-z");
  if (far) { P.solid(c, m, -a, a, 0.06, 0.8, -b, b, "FLR"); return P.flat(CAN, m, -a, a, 0.8, -b, b); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) P.solid(c, m, s * (a - 0.025) - 0.025, s * (a - 0.025) + 0.025, 0.01, 1.0, t * (b - 0.025) - 0.025, t * (b - 0.025) + 0.025, "FKLRT");
  for (const y of [0.14, 0.4, 0.66, 0.9]) for (const s of [-1, 1]) {
    P.solid(c, m, -a + 0.05, a - 0.05, y, y + 0.03, s * (b - 0.025) - 0.012, s * (b - 0.025) + 0.012, "FKTD");
    P.solid(c, m, s * (a - 0.025) - 0.012, s * (a - 0.025) + 0.012, y, y + 0.03, -b + 0.05, b - 0.05, "LRTD");
  }
  for (let i = 1; i < 5; i++) for (const s of [-1, 1]) P.solid(c, m, -a + (w * i) / 5 - 0.01, -a + (w * i) / 5 + 0.01, 0.17, 0.9, s * (b - 0.045) - 0.006, s * (b - 0.045) + 0.006, s > 0 ? "FLR" : "KLR");
  P.flat("#4a4f52", m, -a + 0.05, a - 0.05, 0.15, -b + 0.05, b - 0.05);
  const r = Math.min((w - 0.16) / 6, (d - 0.16) / 6);
  for (let l = 0; l < 4; l++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (l === 3 && noise(seed, i, j) > 0.55) continue;
    can(P, m, (i - 1) * (w - 0.14) / 3, 0.156 + l * 0.2, (j - 1) * (d - 0.14) / 3, r, 0.19, l > 1 || j === 2 || i !== 1, l === 3 || (l === 2 && noise(seed, i, j) > 0.55));
  }
}
/** deep-drawn round shell, open on top */
function can(P, m, u, y, v, r, h, wall, open) {
  const at = (i, q, o) => [u + q * Math.cos((i * Math.PI) / 5), o, v + q * Math.sin((i * Math.PI) / 5)];
  for (let i = 0; i < 10; i++) {
    if (wall) P.face(i % 3 ? CAN : CAN2, m, [at(i, r, y), at(i + 1, r, y), at(i + 1, r, y + h), at(i, r, y + h)]);
    if (!open) continue;
    P.face("#c3c8ca", m, [at(i, r, y + h), at(i + 1, r, y + h), at(i + 1, r * 0.88, y + h), at(i, r * 0.88, y + h)]);
    P.face("#54595c", m, [at(i, r * 0.88, y + h), at(i + 1, r * 0.88, y + h), at(i + 1, r * 0.82, y + 0.05), at(i, r * 0.82, y + 0.05)]);
    P.face("#6c7275", m, [at(i, r * 0.82, y + 0.05), at(i + 1, r * 0.82, y + 0.05), [u, y + 0.05, v]]);
  }
}

/** old green steel bin BACK PLATE ZF · what = tray (black tray on a board) or plates (row of thin plates) */
function bin(k, far, P, x, z, w, d, what) {
  const [a, b, T] = [w / 2, d / 2, 0.82];
  const m = P.axes(x, z, "-z");
  P.solid(BIN, m, -a, a, 0.1, T, -b, b, "FKLR");
  P.flat(far ? "#5b4a3a" : "#4a3b30", m, -a + 0.03, a - 0.03, far ? T - 0.06 : 0.2, -b + 0.03, b - 0.03);
  if (far) return;
  P.solid("#3a2f28", m, -a + 0.03, a - 0.03, 0.2, T, -b + 0.03, b - 0.03, "FKLR");
  for (const s of [-1, 1]) {
    P.flat(BIN2, m, -a, a, T, s > 0 ? b - 0.03 : -b, s > 0 ? b : -b + 0.03);
    P.flat("#8b9a92", m, s > 0 ? a - 0.03 : -a, s > 0 ? a : -a + 0.03, T, -b + 0.03, b - 0.03);
    for (const t of [-1, 1]) {
      P.solid(BIN2, m, s * a - 0.036, s * a + 0.036, 0.06, T + 0.1, t * b - 0.036, t * b + 0.036, "FKLR");
      P.flat("#aeb8b2", m, s * a - 0.036, s * a + 0.036, T + 0.1, t * b - 0.036, t * b + 0.036);
      P.solid(IRON3, m, s * (a - 0.05) - 0.07, s * (a - 0.05) + 0.07, 0, 0.06, t * (b - 0.05) - 0.07, t * (b - 0.05) + 0.07, "FKLRT");
    }
  }
  P.write(STENCIL, m, "BACK PLATE", 0.11, 0, 0.56, b + 0.004, w * 0.78);
  P.write(STENCIL, m, "ZF", 0.11, 0.02, 0.4, b + 0.004);
  P.card(PAPER, m, -0.05, 0.1, 0.24, 0.35, b + 0.004, 0.006);
  if (what === "tray") {
    P.flat(WOOD, m, -0.02, a - 0.06, 0.42, -b + 0.06, b - 0.06);
    P.solid("#a67f49", m, -0.02, a - 0.06, 0.39, 0.42, -b + 0.06, b - 0.06, "FKLR");
    const [u0, u1, v0, v1, y] = [-a + 0.08, -0.04, -b + 0.1, b - 0.1, 0.36];
    P.solid("#17181a", m, u0, u1, y, y + 0.22, v0, v1, "FKLR");
    P.solid("#26292c", m, u0 + 0.03, u1 - 0.03, y + 0.03, y + 0.22, v0 + 0.03, v1 - 0.03, "FKLR");
    P.flat("#1d1f21", m, u0 + 0.03, u1 - 0.03, y + 0.03, v0 + 0.03, v1 - 0.03);
    for (const [p, q, r, s] of [[u0, u1, v0, v0 + 0.03], [u0, u1, v1 - 0.03, v1], [u0, u0 + 0.03, v0 + 0.03, v1 - 0.03], [u1 - 0.03, u1, v0 + 0.03, v1 - 0.03]]) P.flat("#3a3e42", m, p, q, y + 0.22, r, s);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 12; j++) { const [u, v] = [u0 + 0.08 + (i * (u1 - u0 - 0.2)) / 8, v0 + 0.08 + (j * (v1 - v0 - 0.16)) / 11]; P.flat("#5a5f63", m, u, u + 0.03, y + 0.034, v - 0.008, v + 0.008); }
  } else for (let i = 0; i < 30; i++) {
    const v = -b + 0.07 + (i * (d - 0.14)) / 29;
    P.solid(i % 2 ? "#b9bec1" : "#858b8f", m, -a + 0.07, a - 0.07, 0.36, 0.66 + noise(i) * 0.02, v - 0.009, v + 0.009, "FT");
  }
}
