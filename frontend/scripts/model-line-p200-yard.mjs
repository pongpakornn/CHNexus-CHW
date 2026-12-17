// Behind the row of PM-200-16 (F2) and the die yard across the aisle: striped tarpaulins, big die on its bolster, stacks of dies, fence round the feeder of PM-300-02 · drawn from นนท์'s photos and video (2026-12-17) · used by model-line-edits.mjs
//   Seen from the stairs in the south one looks to +Z: left = high x. Stays free: aisle x 42.2..43.8, lane x 32.9..34.05, walkways z -46.6..-45.9 and -47.75..-47.1.
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { barFence, meshFence } from "./model-line-p200-mid.mjs";
import { die, pile } from "./model-line-press1-side.mjs";
import { props } from "./model-line-props.mjs";

const [BLUE, BLUE2, PALE, PALE2, ORANGE, RUST] = ["#2a5fb4", "#2456a6", "#b4c8e6", "#a5bcdf", "#d98a1c", "#7d4527"];
const [IRON, STEEL, GREY, MAROON, TEAL, WHITE, INK, NAVY] = ["#2c2e30", "#7c8386", "#9aa1a3", "#6b2329", "#12806a", "#eef0ec", "#24272a", "#1f4f9c"];
const LINE = "#e6e9e2";
const [PLATE, PLATE2, WORN, BODY, BODY2, PIT, CHROME, PINK] = ["#93918b", "#7f7e79", "#5c5d5b", "#26282a", "#3a3532", "#101213", "#c4c9cb", "#a8404c"];
const noise = (...v) => { const q = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return q - Math.floor(q); };
const g = (x, y, z) => [x, y, z];

/** die yard: middle of the stacks across (from the column to the aisle) and of both rows · how many dies on each other, label, P = its lowest body is painted red */
const [YARD_X, ROWS] = [[48.1, 47.32, 46.54, 45.76, 44.98, 44.24], [-43.72, -45.2]];
const STACKS = [
  [[2, "4", "P"], [3, "C5", "P"], [2, "C2"], [3, "C1"], [2, "B2"], [2, "B1"]],
  [[3, "B4"], [2, "B3"], [3, "D1"], "cast", [3, "B6"]],
];

/** stacks behind the presses and inside the tarpaulin: x, z, G = open grid on top, D = two dies, S = one, seed, width */
const BEHIND = [
  [35.1, -41.1, "D", 11], [36.15, -41.0, "S", 12], [35.6, -39.7, "G", 13], [35.3, -35.4, "D", 14], [36.28, -35.3, "S", 15], [35.5, -34.1, "G", 16], [35.6, -32.8, "S", 17],
  [29.6, -42.7, "D", 21, 0.95], [30.9, -42.6, "S", 22, 0.95], [30.3, -41.2, "G", 23, 0.95], [31.4, -39.6, "S", 24, 0.95],
];

/** what is moved as one thing in the LAYOUT tab (NEW = old coordinates here) · mirror, black box and both signs hang on columns and stay */
const around = (id, name, th, x, z, w, d) => ({ id: `FX-P200Y-${id}`, name, th, box: [x - w / 2, x + w / 2, z - d / 2, z + d / 2] });
export const MOVE = [
  ...STACKS.flatMap((row, j) => row.map((def, i) => around(`DIE-${j + 1}${i + 1}`, def === "cast" ? "DIE CASTING" : `DIE STACK ${def[1]}`, def === "cast" ? "แม่พิมพ์หล่อดำ" : `กองแม่พิมพ์ ${def[1]}`, YARD_X[i], ROWS[j], 0.9, 1.2))),
  around("TROLLEY", "TOOL TROLLEY", "รถเข็นเครื่องมือ", 44.3, -45.2, 0.66, 0.9),
  around("STAND", "SIGN STAND", "เสาป้ายริมทางเดิน", 43.98, -44.55, 0.3, 0.32),
  around("FENCE-S", "BAR FENCE SOUTH", "รั้วลูกกรง ด้านใต้", 45.8, -42.98, 3.6, 0.2),
  around("FENCE-W", "BAR FENCE AISLE", "รั้วลูกกรงริมทางเดิน", 44.0, -40.85, 0.24, 4.5),
  around("FENCE-E", "BAR FENCE CABINETS", "รั้วลูกกรงข้างตู้", 47.6, -41.12, 0.24, 3.9),
  around("SCANNER", "SCANNER STAND", "เสาสแกนเนอร์", 44.1, -38.4, 0.5, 0.22),
  around("CABINET-1", "GREEN CABINET 1", "ตู้เขียว 1", 48.08, -40.9, 0.72, 0.86),
  around("CABINET-2", "GREEN CABINET 2", "ตู้เขียว 2", 48.08, -40.1, 0.72, 0.76),
  around("BOXES", "STEEL BOXES", "กล่องเหล็กซ้อน", 48.1, -41.8, 0.64, 0.7),
  around("BOLSTER", "BIG DIE ON BOLSTER", "แม่พิมพ์ใหญ่บนแท่น", 35.5, -43.2, 2.3, 1.7),
  ...BEHIND.map(([x, z], i) => around(`PILE-${i + 1}`, `DIE STACK ${i + 1}`, `กองแม่พิมพ์ ${i + 1}`, x, z, 1.14, 1.1)),
  around("TOOLRACK", "TOOL RACK", "ชั้นเครื่องมือ", 35.75, -31.48, 1.7, 0.7),
  around("TARP-1", "TARPAULIN EAST", "ผ้าใบกั้น ด้านยาว", 32.49, -41.05, 0.46, 5.9),
  around("TARP-2", "TARPAULIN SOUTH", "ผ้าใบกั้น ด้านใต้", 30.85, -43.95, 3.6, 0.4),
  around("TARP-3", "TARPAULIN NORTH", "ผ้าใบกั้น ด้านเหนือ", 31.0, -38.12, 3.3, 0.4),
  around("TARP-4", "TARPAULIN PM-200-19", "ผ้าใบหลัง PM-200-19", 34.35, -32.55, 0.5, 7.4),
  around("TARP-5", "TARPAULIN PM-200-31", "ผ้าใบคลุมหลัง PM-200-31", 35.4, -22.5, 2.5, 4.6),
  around("PLATES", "OLD PLATES", "แผ่นเหล็กพิงผนัง", 25.35, -41.95, 0.8, 3.1),
  around("BARREL", "BARREL", "ถังน้ำมัน", 25.55, -39.8, 0.7, 0.7),
  around("FRAMES", "RED FRAMES", "โครงเหล็กแดง", 27.35, -42.05, 1.5, 2.1),
];

export function p200Yard(far) {
  const k = kit();
  const floor = kit();
  const P = props(k, far);
  tarps(k, far, P);
  behind(k, far, P);
  yard(k, floor, far, P);
  aida(k, far, P);
  return [...k.out("area_F2_p200_yard", true), ...floor.out("floor_point_calls", true)];
}

/** striped tarpaulin from a to b [x, z] on orange posts: hangs between them, stripes run along · low / high = y of both edges */
function tarp(k, far, P, a, b, low, high, seed, { bay = 1.5, sag = 0.09 } = {}) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const bays = Math.max(1, Math.round(l / bay));
  const at = (t, y, o = 0) => [a[0] + ux * t - uz * o, y, a[1] + uz * t + ux * o];
  const step = far ? 1 : 7;
  const n = bays * step;
  const rows = far ? 4 : 13;
  const p = (i, j) => {
    const f = (i % step) / step; // place in its bay
    const hang = Math.sin(Math.PI * f);
    const y = low + ((high - sag * hang - low) * j) / rows;
    return at((l * i) / n, y, 0.03 + hang * 0.07 * Math.sin((j / rows) * Math.PI + seed) + (far ? 0 : 0.018 * Math.sin(i * 2.3 + j * 0.5 + seed)));
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) k.quad((j % 2 ? [PALE, PALE2] : [BLUE, BLUE2])[(i + seed) % 2], [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]);
  for (let i = 0; i <= bays; i++) {
    const [x, , z] = at((l * i) / bays, 0);
    if (far) { P.solid(ORANGE, P.axes(x, z, "-z"), -0.02, 0.02, 0, high + 0.05, -0.02, 0.02, "FL"); continue; }
    k.box(ORANGE, x - 0.02, x + 0.02, 0, high + 0.05, z - 0.02, z + 0.02);
    k.box(ORANGE, x - 0.09, x + 0.09, 0.002, 0.016, z - 0.09, z + 0.09);
  }
  if (far) return;
  for (let i = 0; i < bays; i++) {
    // loose rope of the long fields, tube of the short ones
    if (sag < 0.15) { k.wire(ORANGE, at((l * i) / bays, high + 0.02), at((l * (i + 1)) / bays, high + 0.02), 0.014); continue; }
    for (let j = 0; j < 6; j++) k.wire(WHITE, at((l * (i + j / 6)) / bays, high + 0.015 - sag * Math.sin((Math.PI * j) / 6), 0.03), at((l * (i + (j + 1) / 6)) / bays, high + 0.015 - sag * Math.sin((Math.PI * (j + 1)) / 6), 0.03), 0.006);
  }
  for (let i = 0; i <= bays; i++) for (const y of [low + 0.25, (low + high) / 2, high - 0.06]) { // cable ties
    const [x, , z] = at((l * i) / bays, 0);
    k.box(WHITE, x - 0.026, x + 0.026, y, y + 0.014, z - 0.026, z + 0.026);
  }
}
function tarps(k, far, P) {
  // round the old plates, south of PM-800-02
  tarp(k, far, P, [32.5, -43.9], [32.5, -38.2], 0.08, 1.4, 0);
  tarp(k, far, P, [29.2, -43.95], [32.5, -43.95], 0.08, 1.4, 1);
  tarp(k, far, P, [32.5, -38.2], [29.5, -38.2], 0.08, 1.4, 1);
  // between PM-200-19 and the lane: two lengths over each other
  tarp(k, far, P, [34.35, -36.1], [34.35, -29.0], 0.06, 1.25, 1, { bay: 2.4, sag: 0.24 });
  tarp(k, far, P, [34.27, -36.1], [34.27, -31.4], 1.1, 2.15, 0, { bay: 2.4, sag: 0.3 });
  meshFence(k, far, P, [32.5, -38.05], [30.3, -38.05], 2, { h: 2.1 }); // high frame behind it
  // behind PM-200-31: wall and a cover that slopes to the press
  tarp(k, far, P, [34.35, -24.6], [34.35, -20.4], 0.06, 1.9, 1);
  tarp(k, far, P, [34.35, -20.4], [36.45, -20.4], 0.06, 1.7, 0);
  const n = far ? 1 : 7;
  const rows = far ? 3 : 14;
  const p = (i, j) => [34.35 + (2.1 * j) / rows, 1.92 - (0.27 * j) / rows - (far ? 0 : 0.05 * Math.sin((i * Math.PI) / 3.5) ** 2 + 0.015 * Math.sin(i * 2 + j)), -24.6 + (4.2 * i) / n];
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) k.quad(j % 2 ? PALE : i % 2 ? BLUE : BLUE2, [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]);
  for (const z of [-24.6, -22.5]) k.box(ORANGE, 36.43, 36.47, 0, 1.62, z - 0.02, z + 0.02);
  if (far) return;
  // safety poster
  const m = P.axes(32.6, -42.6, "+x");
  P.card(WHITE, m, -0.22, 0.22, 0.92, 1.24, 0.07);
  P.card("#e8b92a", m, -0.2, 0.2, 1.16, 1.22, 0.075);
  P.card(NAVY, m, -0.18, -0.04, 0.96, 1.12, 0.075);
  for (const y of [0.98, 1.03, 1.08]) P.card("#8b949b", m, 0, 0.18, y, y + 0.014, 0.075);
}

/** black casting with deep pockets: frame with ribs on a block -> its top · cells = pockets across and deep */
function casting(k, far, P, x, z, y, w, d, seed, cells, turn = 0) {
  const q = P.axes(x, z, "-z", y);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const m = (u, v, o) => q(u * c - o * s, v, u * s + o * c);
  const [a, b, h] = [w / 2, d / 2, 0.88];
  if (far) { P.solid(IRON, m, -a, a, 0, h, -b, b, "FKLRT"); return y + h; }
  die(k, far, P, x, z, y, w, d, seed, { top: "dark", h: 0.46, turn });
  P.solid(BODY, m, -a * 0.94, a * 0.94, 0.46, 0.6, -b * 0.94, b * 0.94, "FKLRT");
  const rib = (u0, u1, v0, v1, top = h) => P.solid("#34373a", m, u0, u1, 0.6, top, v0, v1, "FKLRT");
  const t = 0.036;
  for (const v of [-1, 1]) { rib(-a, a, v > 0 ? b - t : -b, v > 0 ? b : t - b); rib(v > 0 ? a - t : -a, v > 0 ? a : t - a, t - b, b - t); }
  for (let i = 1; i < cells[0]; i++) { const u = -a + (w * i) / cells[0]; rib(u - t / 2, u + t / 2, t - b, b - t, h - 0.004); }
  for (let j = 1; j < cells[1]; j++) { const v = -b + (d * j) / cells[1]; rib(t - a, a - t, v - t / 2, v + t / 2, h - 0.008); }
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    P.solid("#34373a", m, u * a * 0.86 - 0.05, u * a * 0.86 + 0.05, 0.7, 0.79, v > 0 ? b : -b - 0.06, v > 0 ? b + 0.06 : -b, "FKLRTD"); // clamping lugs
    knob(P, m, u, a, v * b * 0.55, 0.2);
  }
  for (let i = 0; i < cells[0]; i++) for (const v of [-1, 1]) P.card(PIT, m, -a + (w * (i + 0.3)) / cells[0], -a + (w * (i + 0.7)) / cells[0], 0.66, 0.8, v * (b + 0.004));
  return y + h;
}
/** lifting pin with a round head at the end of a die, s = -1 / 1 = which end */
function knob(P, m, s, a, v, y, r = 0.028) {
  const ring = (o, q) => Array.from({ length: 8 }, (_, i) => [s * (a + o), y + q * Math.sin((i * Math.PI) / 4), v + q * Math.cos((i * Math.PI) / 4)]);
  const rings = [ring(-0.02, r * 0.6), ring(0.06, r * 0.6), ring(0.06, r), ring(0.1, r)];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) P.face(j === 1 ? CHROME : WORN, m, [rings[j][i], rings[j][(i + 1) % 8], rings[j + 1][(i + 1) % 8], rings[j + 1][i]]);
  P.face(CHROME, m, [...ring(0.1, r)]);
}
/** stack of press dies as they stand in the yard: steel plates with clamp slots and bolt holes, dark bodies, bright guide posts -> its top */
function stack(k, far, P, x, z, w, d, n, seed, label, red) {
  const [H, y0] = [0.4, 0.1];
  if (far) {
    const m = P.axes(x, z, "-z");
    P.solid(IRON, m, -w / 2, w / 2, 0.04, y0 + n * H, -d / 2, d / 2, "FLR");
    P.flat("#93918b", m, -w / 2, w / 2, y0 + n * H, -d / 2, d / 2);
    return y0 + n * H;
  }
  for (const u of [-1, 1]) k.box("#9a7c4c", x + u * w * 0.3 - 0.045, x + u * w * 0.3 + 0.045, 0.043, y0, z - d * 0.47, z + d * 0.47);
  for (let i = 0; i < n; i++) {
    const rnd = (q) => noise(seed, i * 7 + q, x);
    const last = i === n - 1;
    const turn = (rnd(1) - 0.5) * 0.07;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const q = P.axes(x + (rnd(2) - 0.5) * 0.03, z + (rnd(3) - 0.5) * 0.03, "-z", y0 + i * H);
    const m = (u, v, o) => q(u * c - o * s, v, u * s + o * c);
    const [a, b] = [(w / 2) * (0.9 + rnd(4) * 0.1), (d / 2) * (0.88 + rnd(5) * 0.12)];
    const body = red && i === 0 ? MAROON : rnd(6) > 0.65 ? BODY2 : BODY;
    const [y1, y2, y3, y4] = [0.05, 0.16 + rnd(7) * 0.03, 0.25, 0.345];
    P.solid(red && i === 0 ? PINK : WORN, m, -a, a, 0, y1, -b, b, "FKLRTD");
    P.solid(body, m, -a * 0.8, a * 0.8, y1, y2, -b * 0.82, b * 0.82, "FKLRT");
    P.solid(BODY, m, -a * 0.5, a * 0.5, y2, y3, -b * 0.6, b * 0.6, "FKLR"); // punches
    P.solid(body, m, -a * 0.84, a * 0.84, y3, y4, -b * 0.86, b * 0.86, "FKLRD");
    const metal = [PLATE, PLATE2, "#a09c92"][Math.floor(rnd(8) * 3)];
    P.solid(WORN, m, -a, a, y4, H - 0.004, -b, b, "FKLRD");
    P.flat(metal, m, -a, a, H - 0.004, -b, b);
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const [pu, pv] = [u * a * 0.68, v * b * 0.72];
      P.solid(CHROME, m, pu - 0.022, pu + 0.022, y2, y3, pv - 0.022, pv + 0.022, "FKLR");
      P.solid(BODY2, m, pu - 0.036, pu + 0.036, y2, y2 + 0.03, pv - 0.036, pv + 0.036, "FKLRT");
      knob(P, m, u, a * 0.8, v * b * 0.5, (y1 + y2) / 2, 0.022);
      if (rnd(u * 2 + v + 20) > 0.72) P.solid("#c9a227", m, pu - 0.028, pu + 0.028, y1 + 0.01, y1 + 0.06, v > 0 ? b * 0.82 : -b * 0.82 - 0.035, v > 0 ? b * 0.82 + 0.035 : -b * 0.82, "FKLRT"); // spring cap
    }
    // windows and ribs of the castings, clamp slots in the edge of the plate
    for (const v of [-1, 1]) {
      for (const u of [-0.5, 0, 0.5]) P.card(PIT, m, u * a - 0.05, u * a + 0.05, y1 + 0.02, y2 - 0.025, v * (b * 0.82 + 0.004));
      for (const u of [-0.24, 0.24]) P.solid(body, m, u * a - 0.014, u * a + 0.014, y1, y2, v > 0 ? b * 0.82 : -b * 0.82 - 0.03, v > 0 ? b * 0.82 + 0.03 : -b * 0.82, "FKLRT");
      for (const u of [-0.5, 0.5]) P.card(PIT, m, u * a - 0.022, u * a + 0.022, y4 + 0.003, H - 0.008, v * (b + 0.004));
    }
    if (!last) continue;
    const t = H;
    const slot = (u0, u1, v0, v1) => P.flat(PIT, m, u0, u1, t, v0, v1);
    for (const e of [-0.5, 0.5]) {
      slot(e * a - 0.02, e * a + 0.02, -b, -b + 0.075); slot(e * a - 0.02, e * a + 0.02, b - 0.075, b);
      slot(-a, -a + 0.075, e * b - 0.02, e * b + 0.02); slot(a - 0.075, a, e * b - 0.02, e * b + 0.02);
    }
    const hole = (u, v, o, col = PIT, y = t) => P.face(col, m, Array.from({ length: 8 }, (_, j) => [u + o * Math.cos((j * Math.PI) / 4), y, v + o * Math.sin((j * Math.PI) / 4)]));
    for (const u of [-1, 1]) for (const v of [-1, 1]) { hole(u * a * 0.72, v * b * 0.78, 0.028, "#b9b6ad"); hole(u * a * 0.72, v * b * 0.78, 0.017, PIT, t + 0.003); }
    // two mirrored rows of bolts with some free ones
    for (let j = 0; j < 9; j++) for (const u of [-1, 1]) if (rnd(30 + j) > 0.25) hole(u * a * (0.16 + rnd(40 + j) * 0.34), b * (-0.64 + j * 0.16), 0.011 + rnd(50 + j) * 0.01);
    if (label) P.write(LINE, m, label, 0.055, a * 0.62, y3 + 0.015, b * 0.86 + 0.006, 0.12);
    P.card(WHITE, m, -a * 0.2, a * 0.1, y1 + 0.01, y1 + 0.075, b * 0.82 + 0.036);
  }
  return y0 + n * H;
}

function behind(k, far, P) {
  // big die on a bolster plate beside the column
  const [x0, x1, z0, z1] = [34.4, 36.6, -44.0, -42.4];
  k.box(IRON, x0 + 0.12, x1 - 0.12, 0.1, 0.62, z0 + 0.12, z1 - 0.12);
  k.box(MAROON, x0, x1, 0.62, 0.7, z0, z1);
  k.box(STEEL, x0 + 0.004, x1 - 0.004, 0.7, 0.73, z0 + 0.004, z1 - 0.004);
  if (!far) {
    for (const x of [x0 + 0.2, x1 - 0.36]) k.box("#3c3f41", x, x + 0.16, 0.004, 0.1, z0 + 0.1, z1 - 0.1);
    for (let i = 0; i < 5; i++) { const x = x0 + 0.3 + i * 0.4; k.box(MAROON, x - 0.03, x + 0.03, 0.12, 0.62, z0 + 0.06, z0 + 0.12); P.flat(INK, g, x - 0.016, x + 0.016, 0.734, z0 + 0.05, z1 - 0.05); } // ribs, slots
    for (const x of [x0 + 0.06, x1 - 0.06]) for (let i = 0; i < 6; i++) k.box(INK, x - 0.02, x + 0.02, 0.732, 0.742, z0 + 0.1 + i * 0.28, z0 + 0.14 + i * 0.28);
  }
  casting(k, far, P, 35.55, -43.2, 0.73, 1.35, 0.95, 4, [6, 3], 0.03);
  P.hang(36.5, 2.35, -42.27, "-z", { w: 0.5, h: 0.36, edge: "#3f74b8", lines: [["Parking lot 1", 0.03], ["--------- ----", 0.012], ["---- ---------- -----", 0.012], ["------ -------- ---", 0.012]] });
  // dies along the backs of the presses
  for (const [x, z, kind, seed, w = 0.86] of BEHIND) {
    if (kind === "G") pile(k, far, P, x, z, 0.12, w, kind, seed);
    else stack(k, far, P, x, z, w, 0.94, kind === "D" ? 2 : 1, seed);
  }
  // tool rack behind PM-200-19: three shelves full of small parts
  for (const x of [35.0, 36.5]) for (const z of [-31.7, -31.2]) k.box(GREY, x - 0.02, x + 0.02, 0, 1.15, z - 0.02, z + 0.02);
  for (const y of [0.2, 0.62, 1.08]) {
    k.box(GREY, 34.98, 36.52, y, y + 0.03, -31.72, -31.18);
    if (!far) for (let i = 0; i < 6; i++) if (y < 1 || i < 1 || i > 2) { const x = 35.06 + i * 0.24; k.box(["#33383c", "#8f2f2c", "#4c5357", "#2b4f8e"][(i * 3 + Math.round(y * 10)) % 4], x, x + 0.17, y + 0.03, y + 0.12 + ((i * 5) % 3) * 0.05, -31.66, -31.28); }
  }
  for (let i = 0; i < (far ? 1 : 3); i++) { // blue crates on top
    const y = 1.112 + i * 0.12;
    k.box("#2f86cf", 35.3, 35.72, y, far ? 1.47 : y + 0.1, -31.64, -31.3);
    if (!far) k.box("#2574b8", 35.285, 35.735, y + 0.1, y + 0.117, -31.655, -31.285);
  }
  P.hang(36.2, 1.95, -31.75, "-z", { w: 0.55, h: 0.28, edge: "#e9ebe6", lines: [["FIFO", 0.05], ["------ -- ------", 0.014]] });
  for (const x of [35.9, 36.5]) k.box(WHITE, x - 0.015, x + 0.015, 1.1, 1.98, -31.726, -31.69);

  // inside the tarpaulin: old plates against the wall, barrel, frames on the floor
  const lean = (c, z, w, h, o) => {
    const v = [[25.5 + o, 0.01, z], [25.5 + o, 0.01, z + w], [25.05 + o, h, z + w], [25.05 + o, h, z]];
    const back = v.map(([x, y, q]) => [x - 0.04, y, q]);
    k.quad(c, v);
    for (let i = 0; i < 4; i++) k.quad(INK, [v[i], v[(i + 1) % 4], back[(i + 1) % 4], back[i]]);
  };
  lean("#3b4144", -43.4, 2.9, 1.65, 0);
  lean("#454b4d", -42.9, 1.7, 1.2, 0.12);
  barrel(P, far, 25.55, -39.8);
  for (const [x, z, y] of [[27.2, -42.2, 0.02], [27.5, -41.9, 0.1]]) {
    for (const e of [-0.5, 0, 0.5]) k.box(MAROON, x + e - 0.03, x + e + 0.03, y, y + 0.07, z - 0.8, z + 0.8);
    if (!far) for (const e of [-0.765, 0, 0.765]) k.box("#7d2c30", x - 0.5, x + 0.5, y + 0.004, y + 0.066, z + e - 0.03, z + e + 0.03);
  }
}
function barrel(P, far, x, z) {
  const n = far ? 6 : 14;
  const p = (i, y, r) => [x + r * Math.cos((i * 2 * Math.PI) / n), y, z + r * Math.sin((i * 2 * Math.PI) / n)];
  const rings = far ? [[0, 0.29], [0.88, 0.29]] : [[0, 0.285], [0.28, 0.285], [0.3, 0.3], [0.32, 0.285], [0.57, 0.285], [0.59, 0.3], [0.61, 0.285], [0.86, 0.285], [0.88, 0.295]];
  for (let i = 0; i < n; i++) {
    for (let j = 1; j < rings.length; j++) P.face(i % 4 ? RUST : "#6b3a22", g, [p(i, ...rings[j - 1]), p(i + 1, ...rings[j - 1]), p(i + 1, ...rings[j]), p(i, ...rings[j])]);
    P.face("#8a5233", g, [[x, 0.86, z], p(i, 0.86, 0.285), p(i + 1, 0.86, 0.285)]);
  }
}

/** white tent card with a blue edge */
function tent(k, P, x, y, z) {
  for (const s of [-1, 1]) {
    k.quad(NAVY, [[x - 0.11, y, z + s * 0.05], [x + 0.11, y, z + s * 0.05], [x + 0.11, y + 0.16, z], [x - 0.11, y + 0.16, z]]);
    const at = (u, f, o) => [x + u, y + 0.16 * f, z + s * (0.05 * (1 - f) + o)];
    k.quad(WHITE, [at(-0.09, 0.12, 0.004), at(0.09, 0.12, 0.004), at(0.09, 0.86, 0.004), at(-0.09, 0.86, 0.004)]);
    for (const f of [0.3, 0.5, 0.68]) k.quad("#8b949b", [at(-0.07, f, 0.008), at(0.06, f, 0.008), at(0.06, f + 0.06, 0.008), at(-0.07, f + 0.06, 0.008)]);
  }
}

function yard(k, floor, far, P) {
  // white grid: one cell per stack, aisle side open for the trolley
  const [s, n, mid] = [-45.82, -43.16, -44.45];
  for (const z of [s, mid]) floor.strip(LINE, [43.88, z], [48.5, z], 0.05, 0.037);
  for (const x of [...YARD_X.slice(1).map((v, i) => (v + YARD_X[i]) / 2), 48.49]) for (const [a, b] of [[s + 0.025, mid - 0.025], [mid + 0.025, n]]) floor.strip(LINE, [x, a], [x, b], 0.05, 0.037);
  STACKS.forEach((row, j) => row.forEach((def, i) => {
    const [x, z] = [YARD_X[i], ROWS[j]];
    const seed = j * 10 + i + 31;
    if (def === "cast") {
      if (!far) for (const e of [-0.2, 0.2]) k.box("#9a7c4c", x + e - 0.05, x + e + 0.05, 0.043, 0.13, z - 0.42, z + 0.42);
      return casting(k, far, P, x, z, 0.13, 0.7, 0.96, seed, [2, 3], 0.05);
    }
    const top = stack(k, far, P, x, z, 0.64, 0.92, def[0], seed, def[1], def[2]);
    if (!far && j === 1 && i === 1) tent(k, P, x, top + 0.006, z - 0.1);
    if (far || j || i) return;
    // silver tray on the stack at the column
    const y = top + 0.006;
    for (const [a, b, c, d] of [[-0.17, 0.17, -0.13, -0.12], [-0.17, 0.17, 0.12, 0.13], [-0.17, -0.16, -0.12, 0.12], [0.16, 0.17, -0.12, 0.12]]) k.box("#cdd2d4", x + a, x + b, y, y + 0.06, z + c, z + d);
    k.box("#aab0b3", x - 0.16, x + 0.16, y, y + 0.006, z - 0.12, z + 0.12);
  }));
  trolley(k, far, P, 44.3, -45.2);
  // diamond plate on a thin stand at the aisle
  const [x, z] = [43.98, -44.55];
  k.box(WHITE, x - 0.1, x + 0.1, 0.043, 0.058, z - 0.1, z + 0.1);
  P.pipe([x, 0.05, z], [x, 1.35, z], 0.012, WHITE);
  k.quad("#8d7a5c", [[x - 0.12, 1.33, z], [x, 1.37, z - 0.14], [x + 0.12, 1.41, z], [x, 1.37, z + 0.14]]);
}
/** grey trolley with tools: three shelves with a lip, tools on its side, long bar in its corner */
function trolley(k, far, P, x, z) {
  const [a, b, GB] = [0.27, 0.42, "#7f9299"];
  for (const u of [-a, a - 0.035]) for (const v of [-b, b - 0.035]) k.box(GB, x + u, x + u + 0.035, far ? 0 : 0.13, 0.95, z + v, z + v + 0.035);
  for (const y of [0.16, 0.52, 0.88]) k.box(y > 0.8 ? GREY : GB, x - a + 0.003, x + a - 0.003, y, y + 0.03, z - b + 0.003, z + b - 0.003);
  if (far) return;
  for (const y of [0.16, 0.52, 0.88]) { for (const v of [-b, b - 0.008]) k.box(GB, x - a + 0.035, x + a - 0.035, y + 0.03, y + 0.06, z + v, z + v + 0.008); for (const u of [-a, a - 0.008]) k.box(GB, x + u, x + u + 0.008, y + 0.03, y + 0.06, z - b + 0.035, z + b - 0.035); }
  for (const u of [-a + 0.04, a - 0.04]) for (const v of [-b + 0.06, b - 0.06]) { k.box(INK, x + u - 0.015, x + u + 0.015, 0.037, 0.12, z + v - 0.04, z + v + 0.04); k.box(GREY, x + u - 0.022, x + u + 0.022, 0.1, 0.16, z + v - 0.02, z + v + 0.02); }
  tent(k, P, x + 0.1, 0.912, z - 0.27);
  // teal cloth, steel plates, two keys
  const fold = (i, j) => [x - 0.2 + i * 0.07, 0.916 + 0.03 * Math.abs(Math.sin(i * 1.9 + j * 1.3)), z + 0.02 + j * 0.06];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) k.quad((i + j) % 2 ? "#1c8f94" : "#177c82", [fold(i, j), fold(i + 1, j), fold(i + 1, j + 1), fold(i, j + 1)]);
  k.box("#5b6164", x + 0.12, x + 0.2, 0.912, 0.95, z + 0.0, z + 0.32);
  k.box(WORN, x - 0.22, x - 0.04, 0.912, 0.93, z - 0.36, z - 0.06);
  P.pipe([x - 0.02, 0.92, z - 0.3], [x + 0.02, 0.92, z - 0.12], 0.009, CHROME);
  P.pipe([x + 0.02, 0.92, z - 0.12], [x + 0.06, 0.92, z - 0.13], 0.009, CHROME);
  // middle: jug, clamps, black bars · bottom: bucket, round dies
  k.box(WHITE, x - 0.2, x - 0.06, 0.55, 0.76, z - 0.3, z - 0.18);
  k.box(INK, x - 0.02, x + 0.2, 0.55, 0.7, z - 0.36, z - 0.14);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? INK : "#4b5155", x - 0.2 + i * 0.085, x - 0.14 + i * 0.085, 0.552, 0.64 + ((i * 3) % 4) * 0.03, z - 0.06, z + 0.32);
  round(P, x - 0.08, z - 0.22, 0.19, 0.42, 0.11, "#9c2b2b", "#6f1f20");
  for (const [v, h, c] of [[0.05, 0.32, "#3d4246"], [0.27, 0.28, "#555b5f"]]) round(P, x, z + v, 0.19, h, 0.1, c, CHROME);
  // wrenches on the aisle side
  for (let i = 0; i < 4; i++) {
    const v = z - 0.1 + i * 0.07;
    P.pipe([x - a - 0.012, 0.84, v], [x - a - 0.012, 0.5 - i * 0.03, v + 0.01], 0.008, i % 2 ? "#4f5659" : CHROME);
    k.box(CHROME, x - a - 0.02, x - a - 0.004, 0.83, 0.88, v - 0.018, v + 0.018);
  }
  k.box("#d9c94a", x - a - 0.014, x - a - 0.002, 0.42, 0.47, z - 0.36, z - 0.14);
  const bar = [x - a - 0.02, z + b - 0.05];
  P.pipe([bar[0], 0.3, bar[1]], [bar[0], 1.42, bar[1]], 0.019, "#4f5659");
  P.pipe([bar[0], 1.42, bar[1]], [bar[0], 1.6, bar[1]], 0.009, "#62696c");
}
/** pot or disc with its top */
function round(P, x, z, y0, y1, r, c, top, n = 12) {
  const p = (i, y) => [x + r * Math.cos((i * 2 * Math.PI) / n), y, z + r * Math.sin((i * 2 * Math.PI) / n)];
  for (let i = 0; i < n; i++) { P.face(c, g, [p(i, y0), p(i + 1, y0), p(i + 1, y1), p(i, y1)]); P.face(top, g, [[x, y1 - 0.004, z], p(i, y1 - 0.004), p(i + 1, y1 - 0.004)]); }
}

/** AIDA side: bar fence round the feeder, table with boxes at the column, mirror */
function aida(k, far, P) {
  barFence(k, far, P, [47.5, -42.98], [44.1, -42.98], 3);
  barFence(k, far, P, [47.6, -39.3], [47.6, -42.95], 3);
  barFence(k, far, P, [44.0, -42.95], [44.0, -38.75], 4, { gate: 3 });
  P.hang(43.96, 1.34, -39.3, "-x", { w: 0.36, h: 0.24, edge: WHITE, lines: [["Material", 0.04]] });
  // scanner post at the end of the fence
  k.box(STEEL, 44.0, 44.05, 0, 1.5, -38.45, -38.4);
  k.box(TEAL, 44.06, 44.3, 0.35, 1.25, -38.44, -38.41);
  k.box("#d8dcda", 43.93, 44.2, 1.22, 1.42, -38.4, -38.3);
  ["#2f9d57", "#e5b222", "#c9303a"].forEach((c, i) => k.box(c, 44.1, 44.15, 1.46 + i * 0.07, 1.52 + i * 0.07, -38.45, -38.4));
  k.box(NAVY, 43.955, 43.968, 0.95, 1.28, -42.7, -42.35); // blue plate on the fence

  // teal cabinets between feeder and column
  for (const [a, b, h] of [[-41.3, -40.5, 0.95], [-40.45, -39.75, 1.15]]) {
    k.box(TEAL, 47.75, 48.4, 0.04, h, a, b);
    k.box("#b9bdb2", 47.73, 48.42, h, h + 0.03, a - 0.02, b + 0.02);
    if (far) continue;
    k.box("#0d6252", 47.742, 47.75, 0.12, h - 0.08, (a + b) / 2 - 0.004, (a + b) / 2 + 0.004);
    for (const y of [0.3, 0.55]) k.box("#b9bdb2", 47.734, 47.75, y, y + 0.02, a + 0.1, a + 0.22); // handles
    for (let i = 0; i < 3; i++) k.box(["#e9ebe6", "#d7dad8", "#f3f4f1"][i], 47.82 + i * 0.03, 48.06 + i * 0.03, h + 0.032 + i * 0.006, h + 0.037 + i * 0.006, a + 0.06 + i * 0.02, a + 0.36 + i * 0.02);
    round(P, 48.22, b - 0.2, h + 0.03, h + 0.1, 0.11, "#d9dcd9", "#f2f3f0", 16);
  }
  for (const [y, c] of [[0.03, "#4a5054"], [0.33, "#5d6467"], [0.63, "#3b4043"]]) k.box(c, 47.85 + y * 0.1, 48.35, y, y + 0.27, -42.1 + y * 0.1, -41.5);

  // convex mirror and the sign under it, on the column
  const m = P.axes(48.45, -42.24, "-z", 2.8);
  const n = far ? 8 : 20;
  const p = (i, r, w) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n), w];
  for (let i = 0; i < n; i++) {
    P.face("#a3202b", m, [p(i, 0.36, 0), p(i + 1, 0.36, 0), p(i + 1, 0.32, 0.05), p(i, 0.32, 0.05)]);
    if (far) { P.face("#a9bcbc", m, [[0, 0, 0.1], p(i, 0.32, 0.05), p(i + 1, 0.32, 0.05)]); continue; }
    const c = p(i + 0.5, 1, 0)[1]; // sky above, floor below
    P.face(c > 0.2 ? "#cfd8da" : c < -0.3 ? "#4b9a70" : "#8fa3a4", m, [p(i, 0.32, 0.05), p(i + 1, 0.32, 0.05), p(i + 1, 0.17, 0.09), p(i, 0.17, 0.09)]);
    P.face(c > 0 ? "#b7c4c6" : "#6fa588", m, [[0, 0, 0.105], p(i, 0.17, 0.09), p(i + 1, 0.17, 0.09)]);
  }
  P.hang(48.45, 2.33, -42.26, "-z", { w: 0.4, h: 0.26, edge: "#3f74b8", lines: [["------ -- ------", 0.012], ["1.1 m", 0.05]] });
  k.box(INK, 48.58, 48.8, 1.42, 1.6, -42.3, -42.225);
  if (!far) for (let i = 0; i < 6; i++) P.pipe([48.69 + 0.1 * Math.sin(i / 2), 1.42 - i * 0.12, -42.25], [48.69 + 0.1 * Math.sin((i + 1) / 2), 1.3 - i * 0.12, -42.25], 0.01, INK);
}

// node scripts/model-line-p200-yard.mjs = self-check: weight, what has to stay free
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  /** presses, feeders, aisle, lane, walkways [x0, x1, z0, z1, up to y] */
  const FREE = [
    [42.2, 43.82, -60, -15], [32.9, 34.1, -60, -15], [18, 60, -46.62, -45.88], [18, 60, -60, -47.1],
    [37.2, 40.4, -60, -15], [25.89, 31.97, -35.23, -30.99], [27.61, 31.23, -28.45, -25.54], [44.39, 47.44, -42.82, -35.74], [36.77, 36.97, -42.2, -17.8],
  ];
  for (const far of [false, true]) {
    const out = p200Yard(far);
    const tris = out.reduce((n, p) => n + p.I.length / 3, 0);
    if (tris > (far ? 1300 : 42000)) throw new Error(`die yard too heavy: ${tris} triangles`);
    for (const p of out) for (let i = 0; i < p.I.length; i += 3) {
      const v = [0, 1, 2].map((c) => [0, 1, 2].map((n) => p.pos[p.I[i + n] * 3 + c]));
      if (v.flat().some((q) => !Number.isFinite(q))) throw new Error("die yard: broken number");
      const [lo, hi] = [v.map((q) => Math.min(...q)), v.map((q) => Math.max(...q))];
      const f = FREE.find(([x0, x1, z0, z1]) => hi[0] > x0 && lo[0] < x1 && hi[2] > z0 && lo[2] < z1);
      if (f) throw new Error(`die yard stands in the way: ${p.mat.name} ${lo} .. ${hi} in ${f}`);
    }
    console.log(far ? "far" : "near", tris, "triangles");
  }
}
