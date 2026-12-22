// Right side of the PRESS 1 road (F3, around PM-300-03): row of crates with steel pots, field of press dies, round blanks, signs on the press · drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   One looks to the north: left = high x (road), right = low x. Free to walk: x > 58.0 (orange line at 58.1).
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";
import { pile } from "./model-line-press1-side.mjs";

const [FRAME, FRAME2, POT, POT2, RIM, INSIDE, SHINE, SHINE2] = ["#1d2b28", "#2d4a42", "#54585b", "#484c4f", "#aeb2b4", "#696e71", "#cfd3d5", "#aab0b3"];
const [STEEL, STEEL2, TOP, WOOD, PALLET, WHITE, YELLOW, BLUE] = ["#8b9093", "#a9aeb0", "#bdbcb8", "#c9a468", "#1f5a42", "#eef0ec", "#f0c92e", "#1f66b5"];
const ORANGE = "#e0772a";
const [BLACK, PLATE, MARK, RAIL] = ["#17191a", "#35594b", "#5d8071", "#9aa09e"];
const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return s - Math.floor(s); };

/** crates from south to north · P = pots, M = wire mesh, W = white parts, 2 = a layer less */
const ROW = "PPP2MPPPWP";
/** middle of the row, first crate, distance · the ladder of PM-300-03 reaches x 56.74 */
const [ROW_X, ROW_Z, ROW_STEP] = [57.38, -42.1, 1.72];
/** dies, one string per line from south to north (next to the crates first): pile kinds of press1-side, one on the other · L = low cart, the crane hook hangs over x 54.8, z -30 (nothing above 2.3 m there) */
const DIES = [
  [55.55, ["L", "DS", "DD", "DS", "G", "DD", "S", "DS"]],
  [54.08, ["DS", "DD", "DS", "D", "DS", "DS", "DD", "D"]],
  [52.61, ["D", "DS", "G", "DS", "DD", "D", "DS", "DS"]],
];
const [DIE_Z, DIE_STEP] = [-33.55, 1.24];

// ---- what can be moved in LAYOUT (format: model-line-move.mjs) · ids are never renamed
export const MOVE = [
  // pallets with coils and parts in 3 columns, totes along the road: numbered from the south
  ...[51.9, 53.38, 54.84].flatMap((x, c) => Array.from({ length: 8 }, (_, r) => {
    const z = Math.round((-34.16 + r * 1.2425) * 100) / 100;
    return { id: `FX-P1R-PALLET-${"ABC"[c]}${r + 1}`, name: `PALLET ${"ABC"[c]}${r + 1}`, th: `พาเลท ${"ABC"[c]}${r + 1}`, box: [x, x + 1.42, z, z + 1.22] };
  })),
  ...Array.from({ length: 10 }, (_, r) => ({ id: `FX-P1R-TOTES-${r + 1}`, name: `TOTE BLOCK ${r + 1}`, th: `กองกล่อง ${r + 1}`, box: [56.74, 58.05, -42.96 + r * 1.72, -41.26 + r * 1.72], not: (p) => p.lo[1] > 1.4 })),
  { id: "FX-P1R-TOTES-11", name: "TOTE BLOCK 11", th: "กองกล่อง 11", box: [49.38, 50.92, -42.97, -41.83] },
  { id: "FX-P1R-TOTES-12", name: "TOTE BLOCK 12", th: "กองกล่อง 12", box: [55.8, 56.74, -38.29, -36.95] },
  { id: "FX-P1R-ROLLS-1", name: "STEEL PALLET 1", th: "พาเลทเหล็กใส่ชิ้นงาน 1", box: [55.5, 56.7, -43.04, -42.01] },
  { id: "FX-P1R-ROLLS-2", name: "STEEL PALLET 2", th: "พาเลทเหล็กใส่ชิ้นงาน 2", box: [55.55, 56.7, -42.01, -41.01], y: [0, 1.2] },
  { id: "FX-P1R-ROLLS-3", name: "STEEL PALLET 3", th: "พาเลทเหล็กใส่ชิ้นงาน 3", box: [55.65, 56.75, -41.02, -40.02], y: [0, 1.2] },
  { id: "FX-P1R-TOTE", name: "TOTE WITH PARTS", th: "กล่องชิ้นส่วนเหล็ก", box: [54.9, 55.5, -40.76, -40.34], y: [0.04, 0.4] },
  { id: "FX-P1R-STAND", name: "PAPER STAND", th: "โต๊ะเอกสารข้างบันได", box: [56, 56.6, -36.8, -36.3] },
];
// ---- end of the table

export function press1Right(far) {
  const k = kit();
  const P = props(k, far);
  [...ROW].forEach((c, i) => crate(k, far, P, ROW_X + (noise(i, 3) - 0.5) * 0.04, ROW_Z + i * ROW_STEP, 1.2, 1.6, c, i));
  crate(k, far, P, 56.29, -37.62, 0.84, 1.2, "P", 21); // beside the ladder
  crate(k, far, P, 50.15, -42.4, 1.4, 1.0, "2", 22); // the other side of the press
  for (const [x, list] of DIES) list.forEach((kinds, i) => {
    const z = DIE_Z + i * DIE_STEP;
    if (kinds === "L") return cart(k, far, P, x, z);
    let y = 0.1;
    [...kinds].forEach((c, n) => { y = pile(k, far, P, x, z, y, n ? 1.16 : 1.26, c, i * 5 + n * 2 + Math.round(x), 1.04) ?? y + { D: 1.0, G: 1.06, S: 0.52 }[c]; });
  });
  blanks(k, far, P, 56.06, -42.52, 1, 0);
  blanks(k, far, P, 56.1, -41.5, 2, 1);
  blanks(k, far, P, 56.2, -40.52, 1, 2);
  press(k, far, P);
  // same node name as press1-side: painted floors get a depth offset
  const f = kit();
  f.strip(ORANGE, [55.1, -44.9], [49.4, -44.9], 0.11, 0.042); // goes on from the corner of press1-side
  if (!far) f.dash(ORANGE, [55.4, -44.62], [50.6, -44.62], 0.08, 0.042, 0.7, 0.55);
  return [...k.out("area_F3_press1_right", true), ...f.out("floor_point_calls", true)];
}

/** deep-drawn steel pot, open on top · lean = slope of the pot, wall / open = draw the outside / the inside */
function pot(P, m, u, y, w, r, h, [a, b] = [0, 0], wall = true, open = true, n = 12) {
  const at = (i, q, o) => { const [c, s] = [Math.cos((i * 2 * Math.PI) / n) * q, Math.sin((i * 2 * Math.PI) / n) * q]; return [u + c, y + o + c * a + s * b, w + s]; };
  for (let i = 0; i < n; i++) {
    if (wall) P.face(i % 4 === 1 ? POT2 : POT, m, [at(i, r * 0.96, 0), at(i + 1, r * 0.96, 0), at(i + 1, r, h), at(i, r, h)]);
    if (!open) continue;
    P.face(RIM, m, [at(i, r, h), at(i + 1, r, h), at(i + 1, r * 0.93, h), at(i, r * 0.93, h)]);
    P.face(i % 4 === 2 ? STEEL : INSIDE, m, [at(i, r * 0.93, h), at(i + 1, r * 0.93, h), at(i + 1, r * 0.88, 0.04), at(i, r * 0.88, 0.04)]);
    P.face(i % 5 < 2 ? SHINE2 : SHINE, m, [at(i, r * 0.88, 0.04), at(i + 1, r * 0.88, 0.04), [u, y + 0.055, w]]);
  }
}

/** steel frame crate full of pots, w across, d along the road */
function crate(k, far, P, x, z, w, d, kind, seed) {
  const m = P.axes(x, z, "-z");
  const [a, b, t, H] = [w / 2, d / 2, 0.05, kind === "M" ? 0.9 : 0.8];
  const c = kind === "M" ? "#5b6265" : seed % 3 ? FRAME : FRAME2;
  const layers = kind === "2" ? 3 : 4;
  const [nu, nw] = [Math.round((w - 0.1) / 0.37), Math.round((d - 0.1) / 0.375)];
  const [r, h] = [Math.min((w - 0.12) / nu, (d - 0.12) / nw) / 2 - 0.003, 0.222];
  const full = 0.14 + layers * h;
  if (far) {
    P.solid(c, m, -a, a, 0.1, 0.7, -b, b, "FKLR");
    P.solid(kind === "W" ? WHITE : POT, m, -a + 0.06, a - 0.06, 0.7, full, -b + 0.06, b - 0.06, "FKLRT");
    return;
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const [u, v] = [s * (a - t / 2), e * (b - t / 2)];
    P.solid(c, m, u - t / 2, u + t / 2, 0.002, H + 0.1, v - t / 2, v + t / 2, "FKLRT");
    P.flat(RIM, m, u - 0.012, u + 0.012, H + 0.104, v - 0.012, v + 0.012);
    P.solid(c, m, u - 0.045, u + 0.045, 0.002, 0.055, v - 0.045, v + 0.045, "FKLRT");
  }
  for (const y of [0.09, 0.44, H]) {
    for (const e of [-1, 1]) P.solid(y === H ? FRAME2 : c, m, -a + t, a - t, y, y + 0.045, e * (b - 0.025) - 0.02, e * (b - 0.025) + 0.02, "FKTD");
    for (const s of [-1, 1]) P.solid(y === H ? FRAME2 : c, m, s * (a - 0.025) - 0.02, s * (a - 0.025) + 0.02, y, y + 0.045, -b + t, b - t, "LRTD");
  }
  P.flat("#2b2f30", m, -a + 0.04, a - 0.04, 0.115, -b + 0.04, b - 0.04);
  // bars, or the wires of the mesh crate
  const [g, q] = kind === "M" ? [0.085, 0.004] : [0.31, 0.016];
  for (const [l, f] of [[a, (u, v) => P.solid(c, m, u - q, u + q, 0.135, H, v * b - v * 0.025 - q, v * b - v * 0.025 + q, "FKLR")], [b, (u, v) => P.solid(c, m, v * a - v * 0.025 - q, v * a - v * 0.025 + q, 0.135, H, u - q, u + q, "FKLR")]]) {
    const n = Math.round((2 * l - 2 * t) / g);
    for (let i = 1; i < n; i++) for (const s of [-1, 1]) f(-l + t + (i * (2 * l - 2 * t)) / n, s);
  }
  if (kind === "M") for (let y = 0.2; y < H - 0.05; y += 0.1) if (Math.abs(y - 0.44) > 0.06) for (const s of [-1, 1]) {
    P.card(c, m, -a + t, a - t, y, y + 0.008, s * (b - 0.019));
    const u = s * (a - 0.019);
    P.face(c, m, [[u, y, -b + t], [u, y, b - t], [u, y + 0.008, b - t], [u, y + 0.008, -b + t]]);
  }
  if (kind === "W") {
    P.solid("#33383a", m, -a + 0.07, a - 0.07, 0.15, 0.72, -b + 0.07, b - 0.07, "FKLRT");
    for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) pin(P, m, -a + 0.17 + i * ((w - 0.34) / 4), 0.724, -b + 0.18 + j * ((d - 0.36) / 6), 0.075, 0.2 + noise(i, j) * 0.05);
    return;
  }
  for (let l = 0; l < layers; l++) for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) {
    const top = l === layers - 1;
    const edge = i === 0 || j === 0 || i === nu - 1 || j === nw - 1;
    if (!top && !edge) continue;
    const n = (v) => noise(seed * 7 + v, l, i, j) - 0.5;
    if (top && noise(seed, i, j) > 0.93) continue; // some are taken out
    const u = (i - (nu - 1) / 2) * ((w - 0.12) / nu);
    const v = (j - (nw - 1) / 2) * ((d - 0.12) / nw);
    const lift = top ? noise(seed, j, i + 4) * 0.06 : 0;
    pot(P, m, u, 0.13 + l * h + lift, v, r, h - 0.015, top ? [n(1) * 0.36, n(2) * 0.36] : [0, 0], true, top || (l === layers - 2 && noise(seed, i, j) > 0.93), top ? 14 : 8);
  }
}
/** small white part standing on its end */
function pin(P, m, u, y, w, r, h) {
  const at = (i, q, o) => [u + q * Math.cos((i * Math.PI) / 4), y + o, w + q * Math.sin((i * Math.PI) / 4)];
  for (let i = 0; i < 8; i++) {
    P.face(i % 3 ? WHITE : "#cfd2ce", m, [at(i, r, 0), at(i + 1, r, 0), at(i + 1, r * 0.8, h), at(i, r * 0.8, h)]);
    P.face("#ffffff", m, [at(i, r * 0.8, h), at(i + 1, r * 0.8, h), [u, y + h + 0.012, w]]);
  }
}

/** low die cart: rust-coloured plate on a frame with red jacks */
function cart(k, far, P, x, z) {
  const m = P.axes(x, z, "-z");
  P.solid("#8a7766", m, -0.63, 0.63, 0.56, 0.62, -0.54, 0.54, far ? "FKLRT" : "FKLRTD");
  if (far) return P.solid(BLACK, m, -0.58, 0.58, 0.05, 0.56, -0.5, 0.5, "FKLR");
  P.solid("#3c3f3c", m, -0.6, 0.6, 0.1, 0.2, -0.5, 0.5, "FKLRT");
  P.solid("#26292a", m, -0.56, 0.56, 0.46, 0.56, -0.48, 0.48, "FKLR");
  for (const u of [-0.5, 0.5]) for (const w of [-0.42, 0.42]) {
    P.solid("#26292a", m, u - 0.05, u + 0.05, 0.2, 0.46, w - 0.05, w + 0.05, "FKLR");
    P.solid(BLACK, m, u - 0.05, u + 0.05, 0.004, 0.1, w - 0.03, w + 0.03, "FKLR");
  }
  for (const u of [-0.26, 0.26]) P.solid("#b3262c", m, u - 0.03, u + 0.03, 0.2, 0.46, 0.4, 0.46, "FKLR");
  for (let i = 0; i < 16; i++) {
    const [u, w, l] = [(noise(i, 1) - 0.5) * 1.0, (noise(i, 2) - 0.5) * 0.9, 0.04 + noise(i, 3) * 0.12];
    P.flat(i % 2 ? "#6d5a4b" : "#a08c79", m, u - l, u + l, 0.6235 + (i % 2) * 0.003, w - 0.01, w + 0.02);
  }
}

/** pile of round steel sheets (diameter 0.94) on a small green pallet · extra: 1 = wooden strips between two piles, 2 = wrapped block on top */
function blanks(k, far, P, x, z, tiers, extra) {
  const m = P.axes(x, z, "-z");
  const r = 0.47;
  const n = far ? 8 : 24;
  const ring = (i, q, y) => [q * Math.cos((i * 2 * Math.PI) / n), y, q * Math.sin((i * 2 * Math.PI) / n)];
  if (!far) {
    for (const w of [-0.3, 0.3]) P.solid(PALLET, m, -0.5, 0.5, 0.1, 0.15, w - 0.04, w + 0.04, "FKLRTD");
    for (const u of [-0.42, 0.42]) {
      P.solid(PALLET, m, u - 0.04, u + 0.04, 0.152, 0.19, -0.44, 0.44, "FKLRT");
      for (const w of [-0.3, 0.3]) P.solid(PALLET, m, u - 0.04, u + 0.04, 0.002, 0.1, w - 0.035, w + 0.035, "FKLR");
    }
  }
  let y = 0.194;
  for (let t = 0; t < tiers; t++) {
    const h = extra === 2 ? 0.24 : 0.34;
    const bands = far ? 1 : 8;
    for (let s = 0; s < bands; s++) {
      const q = r - (s % 2) * 0.006 - noise(s, t, x) * 0.004;
      for (let i = 0; i < n; i++) P.face(s % 2 ? "#6f7477" : i % 6 < 2 ? STEEL2 : STEEL, m, [ring(i, q, y + (h * s) / bands), ring(i + 1, q, y + (h * s) / bands), ring(i + 1, q, y + (h * (s + 1)) / bands), ring(i, q, y + (h * (s + 1)) / bands)]);
    }
    y += h;
    for (let i = 0; i < n; i++) P.face(TOP, m, [ring(i, r, y), ring(i + 1, r, y), [0, y, 0]]);
    if (t < tiers - 1 || extra === 2) {
      if (!far) for (const w of [-0.26, 0.26]) P.solid(WOOD, m, -0.55, 0.5, y + 0.004, y + 0.05, w - 0.04, w + 0.04, "FKLRTD");
      y += 0.054;
    }
  }
  if (extra !== 2) return;
  P.solid("#b9bec0", m, -0.36, 0.36, y, y + 0.26, -0.33, 0.33, "FKLRT");
  if (far) return;
  P.flat("#dfe3e4", m, -0.28, 0.3, y + 0.264, -0.26, 0.24);
  for (let i = 0; i < 7; i++) { const u = -0.33 + i * 0.105; P.card("#e6eaeb", m, u, u + 0.03, y + 0.02, y + 0.24, 0.334, (i % 3) * 0.006); }
}

/** what stands and hangs at PM-300-03: chequer plates, rails of the die cart, tote, board, signs */
function press(k, far, P) {
  // the press stands on its own plate (y 0.04), its front is at z -40.31
  for (const [x0, x1, z0, z1] of [[50.95, 52.5, -41.3, -40.75], [52.54, 54.0, -41.3, -40.75], [54.04, 55.45, -41.3, -40.75], [51.0, 52.9, -42.35, -41.75], [52.94, 54.9, -42.35, -41.75]]) {
    const m = P.axes((x0 + x1) / 2, (z0 + z1) / 2, "-z");
    const [a, b] = [(x1 - x0) / 2, (z1 - z0) / 2];
    P.flat(PLATE, m, -a, a, 0.048, -b, b);
    if (far) continue;
    for (let i = 0; i < Math.floor(a * 18); i++) for (let j = 0; j < 5; j++) {
      const [u, w, s] = [-a + 0.07 + i * 0.108, -b + 0.06 + j * ((2 * b - 0.12) / 4), (i + j) % 2 ? 1 : -1];
      P.face(MARK, m, [[u - 0.025, 0.052, w - 0.02 * s], [u, 0.052, w - 0.008], [u + 0.025, 0.052, w + 0.02 * s], [u, 0.052, w + 0.008]]);
    }
  }
  for (const z of [-41.4, -41.65]) k.box(RAIL, 49.5, 55.5, 0.043, 0.06, z - 0.025, z + 0.025);
  const s = P.axes(0, 0, "-z"); // u = -x, out = -z
  // noise sign and blue sign on the ladder cage, both look to the south
  P.solid(WHITE, s, -56.76, -55.98, 2.4, 3.05, 40.04, 40.06, "FKLRTD");
  P.card(YELLOW, s, -56.74, -56.0, 2.86, 3.03, 40.064);
  P.solid(BLUE, s, -57.06, -56.84, 2.5, 2.86, 40.04, 40.06, "FKLRTD");
  P.solid("#d9a521", s, -57.08, -55.96, 2.83, 2.86, 40.015, 40.036, "FKLRTD");
  // board with the number of the press on its corner
  P.solid(WHITE, s, -55.62, -55.02, 2.1, 2.46, 40.27, 40.29, "FKLRTD");
  [["#2a8fc4", 2.36, 2.46], ["#c93038", 2.28, 2.33], ["#efc92c", 2.21, 2.26], ["#2f9d57", 2.12, 2.18]].forEach(([c, a, b]) => P.card(c, s, -55.6, -55.04, a, b, 40.294));
  if (far) return;
  P.write("#1b1d1e", s, "PM-300-03", 0.07, -55.32, 2.375, 40.298, 0.5);
  P.face(BLACK, s, [[-56.69, 2.885, 40.068], [-56.57, 2.885, 40.068], [-56.63, 3.0, 40.068]]);
  P.face(YELLOW, s, [[-56.645, 2.9, 40.072], [-56.615, 2.9, 40.072], [-56.63, 2.97, 40.072]]);
  P.card(BLACK, s, -56.5, -56.1, 2.92, 2.965, 40.068);
  disc(P, s, BLUE, -56.6, 2.6, 0.1, 40.066);
  disc(P, s, WHITE, -56.6, 2.6, 0.055, 40.07);
  P.card(BLUE, s, -56.66, -56.54, 2.6, 2.625, 40.074);
  for (const [a, b, y] of [[-56.45, -56.04, 2.79], [-56.45, -56.1, 2.74], [-56.45, -56.06, 2.51], [-56.45, -56.14, 2.46]]) P.card("#5a6062", s, a, b, y, y + 0.018, 40.066);
  P.write("#c22a30", s, "85", 0.12, -56.32, 2.58, 40.066);
  P.write("#1b1d1e", s, "dB", 0.1, -56.13, 2.58, 40.066);
  disc(P, s, WHITE, -56.95, 2.72, 0.08, 40.064);
  disc(P, s, BLUE, -56.95, 2.745, 0.022, 40.068);
  P.card(BLUE, s, -56.98, -56.92, 2.66, 2.715, 40.068);
  for (const y of [2.57, 2.54]) P.card(WHITE, s, -57.03, -56.87, y, y + 0.012, 40.064);
  for (const u of [-56.95, -56.6, -56.1]) P.solid("#3a3f41", s, u - 0.008, u + 0.008, 3.05, 3.1, 40.02, 40.045, "FKLR");
  // yellow mesh door and papers low on the same column
  P.solid("#d99a1e", s, -55.66, -55.3, 0.5, 1.3, 40.25, 40.265, "FKLRTD");
  for (let i = 1; i < 8; i++) P.card("#8a6414", s, -55.64, -55.32, 0.5 + i * 0.1, 0.512 + i * 0.1, 40.269);
  for (let i = 1; i < 6; i++) P.card("#8a6414", s, -55.66 + i * 0.06, -55.652 + i * 0.06, 0.52, 1.28, 40.273);
  for (const [u, y, w, h, c] of [[-55.4, 1.5, 0.28, 0.2, WHITE], [-55.25, 1.8, 0.14, 0.17, "#9fd8de"], [-55.02, 1.55, 0.12, 0.17, WHITE], [-55.45, 1.78, 0.12, 0.09, "#e9ecdf"]]) P.card(c, s, u - w / 2, u + w / 2, y, y + h, 40.262);
  // black tote with iron parts
  const t = P.axes(55.2, -40.55, "-z");
  P.solid(BLACK, t, -0.24, 0.24, 0.054, 0.2, -0.16, 0.16, "FKLR");
  P.solid("#26292b", t, -0.22, 0.22, 0.07, 0.2, -0.14, 0.14, "FKLR");
  P.flat("#202325", t, -0.22, 0.22, 0.07, -0.14, 0.14);
  for (let i = 0; i < 5; i++) P.solid(i % 2 ? STEEL : "#5f6466", t, -0.19 + i * 0.075, -0.13 + i * 0.075, 0.075, 0.14 + (i % 3) * 0.02, -0.1, 0.08, "FKLRT");
  // stand with a board beside the ladder
  for (const x of [56.1, 56.5]) for (const z of [-36.7, -36.4]) P.pipe([x, 0.042, z], [x, 0.95, z], 0.014, "#c9b78a");
  P.solid("#8f8a76", s, -56.54, -56.06, 0.95, 0.98, 36.36, 36.74, "FKLRTD");
  P.solid("#d8cfb0", s, -56.5, -56.1, 0.984, 1.03, 36.42, 36.7, "FKLRT");
  P.card(WHITE, s, -56.46, -56.14, 0.62, 0.9, 36.718);
}
/** round plate on a front */
function disc(P, m, c, u, y, r, w) {
  for (let i = 0; i < 12; i++) P.face(c, m, [[u, y, w], ...[i, i + 1].map((n) => [u + r * Math.cos((n * Math.PI) / 6), y + r * Math.sin((n * Math.PI) / 6), w])]);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const [far, most] of [[false, 60000], [true, 2000]]) {
    let n = 0;
    for (const { pos, I } of press1Right(far)) {
      n += I.length / 3;
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = pos.slice(i, i + 3);
        if (![x, y, z].every(Number.isFinite)) throw new Error("not a number");
        if (x > 58.045) throw new Error(`stands on the road: ${[x, y, z]}`);
        if (x < 49.3 || z < (y > 0.043 ? -43.05 : -45) || z > -23.69) throw new Error(`leaves its area: ${[x, y, z]}`);
        if (Math.abs(x - 54.82) < 0.35 && Math.abs(z + 30) < 0.35 && y > 2.3) throw new Error(`touches the crane hook: ${[x, y, z]}`);
      }
    }
    if (n > most) throw new Error(`${n} triangles, far = ${far}`);
    console.log(far ? "far" : "near", n, "triangles");
  }
}
