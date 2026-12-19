// Pallet loads of the SHIPPING AREA, drawn from นนท์'s photos (2026-12-19), on the same pallet and crate as the LAYOUT toolbox (EQ_Pallet 1.15 x 1.1 x 0.155,
//   EQ_Box 0.6 x 0.4 x 0.278, pitch 0.28 when stacked): CHR-STM crate stacks, open crate trays, film-wrapped pallets, green crates, UD TRUCKS collars,
//   black pallet, blue CHR1-A pallet stack. Each load function draws into kit `k` standing on the floor at (x, z) and returns the height of its top:
//   rot = quarter turns in degrees (0 = front with the labels to -z, 90 = to -x, 180 = to +z, 270 = to +x), y = floor height, far = a few boxes only.
//   toolParts(kind) gives the same pallet / crate in the parts format of model-line-equip.mjs (front to +z, origin floor centre).
import { chrBoxParts, chrColumn } from "./model-line-box.mjs";
import { props } from "./model-line-props.mjs";

const [BLACK, RIM, RIB, INSIDE, WHITE, INK, YELLOW] = ["#1d1f22", "#2c2f33", "#26292d", "#0d0e10", "#f2f3f0", "#1b1e22", "#efcd2b"];
const [DECK, HOLE] = ["#34373b", "#0b0c0d"];
const [PURPLE, PURPLE_DK, KRAFT, KRAFT_DK, FILM, SILVER, SILVER_DK] = ["#6b3f8f", "#4a2a66", "#c49a63", "#a97f4c", "#e6edf1aa", "#c3c8cc", "#8e9497"];
const [GREEN, GREEN_RIM, GREEN_DK, WOOD, WOOD_DK, PLY, PLY_DK, STEEL] = ["#1f8a55", "#2aa166", "#0f4a2e", "#c79d62", "#a87d48", "#c08f5a", "#8f6538", "#a9afb3"];
const [BLUE, BLUE_DK, BLUE_TOP] = ["#2463b5", "#163e73", "#3a7fd0"];
/** house sizes (EQ_Pallet / EQ_Box): pallet half sizes + deck top, crate long / short / height / pitch */
export const PALLET = { hu: 0.575, hw: 0.55, top: 0.155 };
export const CRATE = { long: 0.6, short: 0.4, h: 0.278, pitch: 0.28 };
/** front, right, back, left in turn: the right of a front dir is the next one */
const R = ["-z", "-x", "+z", "+x"];
const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return s - Math.floor(s); };

/** local axes of one load (u right, w out of the front, y up from the floor) and the axes of each side of a box inside it */
function base(k, { x, z, rot = 0, y = 0, far = false }) {
  const P = props(k, far);
  const i = (((Math.round(rot / 90) % 4) + 4) % 4);
  const dir = (j) => R[(i + j) % 4];
  const m = P.axes(x, z, dir(0), y);
  /** axes on side j (0 front, 1 right, 2 back, 3 left) of something centred at local (u, w) */
  const at = (u, w, j) => { const p = m(u, 0, w); return P.axes(p[0], p[2], dir(j), y); };
  /** sides of a box centred at (cu, cw), half sizes (hu, hw), that can be seen from outside a load of half size (A, B) */
  const sides = (cu, cw, hu, hw, A = hu, B = hw) => [0, 1, 2, 3].filter((j) => [cw + hw >= B - 1e-3, cu + hu >= A - 1e-3, cw - hw <= -B + 1e-3, cu - hu <= -A + 1e-3][j])
    .map((j) => ({ j, s: at(cu, cw, j), half: j % 2 ? hw : hu, out: j % 2 ? hu : hw }));
  return { P, m, at, sides, far, x, z };
}

/** band round a box of half size (A, B) from y0 to y1, `o` outside its faces (strap, film shine) */
function band(c, { P, at }, A, B, y0, y1, o) {
  for (let j = 0; j < 4; j++) P.card(c, at(0, 0, j), -(j % 2 ? B : A) - o, (j % 2 ? B : A) + o, y0, y1, (j % 2 ? A : B) + o);
}

/** black plastic pallet of the toolbox (1.15 x 1.1, deck top 0.155): three runners, nine feet with a dark recess, chamfered deck with a grid of holes,
 *  hand-grip slots on every side · y0 = local height of its foot -> local height of the deck top */
export function pallet(c, y0 = 0) {
  const { P, m, at, far } = c;
  const { hu: A, hw: B, top } = PALLET;
  const [y1, y2] = [y0 + 0.12, y0 + top]; // under side of the deck, deck top
  if (far) { P.solid(RIM, m, -A, A, y0 + 0.02, y1, -B, B, "FKLR"); P.solid(DECK, m, -A, A, y1, y2, -B, B, "FKLRT"); return y2; }
  for (const w of [-0.48, 0, 0.48]) P.solid(BLACK, m, -A, A, y0, y0 + 0.02, w - 0.07, w + 0.07, "FKLRT");
  for (const u of [-0.49, 0, 0.49]) for (const w of [-0.48, 0, 0.48]) {
    P.solid(BLACK, m, u - 0.085, u + 0.085, y0 + 0.02, y1, w - 0.065, w + 0.065, "FKLR");
    if (Math.abs(w) > 0.1) P.card(HOLE, at(u, w, w > 0 ? 0 : 2), -0.05, 0.05, y0 + 0.035, y1 - 0.02, 0.066); // hollow of the foot
  }
  // deck: sides with grip slots, chamfer, dark ground with the grid bars over it
  for (let j = 0; j < 4; j++) {
    const s = at(0, 0, j);
    const [half, out] = j % 2 ? [B, A] : [A, B];
    P.card(RIM, s, -half, half, y1, y2 - 0.012, out);
    P.face(DECK, s, [[-half, y2 - 0.012, out], [half, y2 - 0.012, out], [half - 0.012, y2, out - 0.012], [-half + 0.012, y2, out - 0.012]]);
    for (const e of [-1, 1]) P.card(HOLE, s, e * (half - 0.25) - 0.06, e * (half - 0.25) + 0.06, y1 + 0.008, y2 - 0.016, out + 0.001);
  }
  P.flat(HOLE, m, -A + 0.012, A - 0.012, y2 - 0.006, -B + 0.012, B - 0.012);
  for (const u of [-0.49, 0, 0.49]) P.flat(DECK, m, u - 0.07, u + 0.07, y2, -B + 0.012, B - 0.012);
  for (let i = 1; i < 10; i++) { const w = -B + (i * 2 * B) / 10; P.flat(DECK, m, -A + 0.012, A - 0.012, y2 + 0.001, w - (i === 5 ? 0.04 : 0.012), w + (i === 5 ? 0.04 : 0.012)); }
  for (const u of [-0.245, 0.245]) P.flat(DECK, m, u - 0.012, u + 0.012, y2 + 0.0005, -B + 0.012, B - 0.012);
  return y2;
}

/** wooden pallet 1.15 x 1.1 (or A x B half sizes): three stringers on the bottom boards, seven top planks · -> local height of the top */
function woodPallet(c, A = PALLET.hu, B = PALLET.hw, y0 = 0) {
  const { P, m, far } = c;
  const top = y0 + 0.14;
  if (far) { P.solid(WOOD_DK, m, -A, A, y0, top - 0.022, -B, B, "FKLR"); P.solid(WOOD, m, -A, A, top - 0.022, top, -B, B, "FKLRT"); return top; }
  for (const u of [-A + 0.05, 0, A - 0.05]) P.solid(WOOD_DK, m, u - 0.05, u + 0.05, y0, y0 + 0.022, -B, B, "FKLRT");
  for (const u of [-A + 0.05, 0, A - 0.05]) for (const w of [-B + 0.05, 0, B - 0.05]) P.solid(WOOD_DK, m, u - 0.05, u + 0.05, y0 + 0.022, top - 0.022, w - 0.05, w + 0.05, "FKLR");
  for (let i = 0; i < 7; i++) { const w = -B + 0.05 + (i * (2 * B - 0.1)) / 6; P.solid(i % 2 ? WOOD : "#d0a86f", m, -A, A, top - 0.022, top, w - 0.05, w + 0.05, "FKLRT"); }
  return top;
}

/** column of `n` CHR-STM crates (house crate 0.6 x 0.4 x 0.278, pitch 0.28) at local (cu, cw) from height y0, long side along u (along = "u") or w,
 *  only the sides seen from outside a load of half size (A, B) · ribbed walls, lid rim with a ledge, hand holes on the short ends, white kanban card in a holder
 *  + yellow tag on the long sides (yellow = share, 1 = every front), top crate open (fill "parts" = silver parts in rows) · detail = toolbox model (corner posts, mid rib) */
export function crateColumn(c, cu, cw, y0, n, { along = "u", A, B, yellow = 0.4, fill = "", detail = false } = {}) {
  const { P, m, at, sides, far, x, z } = c;
  const { h, pitch } = CRATE;
  const [hu, hw] = along === "u" ? [CRATE.long / 2, CRATE.short / 2] : [CRATE.short / 2, CRATE.long / 2];
  const y1 = y0 + (n - 1) * pitch + h;
  if (far) { P.solid(RIM, m, cu - hu, cu + hu, y0, y1, cw - hw, cw + hw, "FKLR"); P.flat(fill ? SILVER_DK : INSIDE, m, cu - hu, cu + hu, y1, cw - hw, cw + hw); return y1; }
  for (const { j, s, half, out } of sides(cu, cw, hu, hw, A ?? hu, B ?? hw)) {
    const long = (j % 2 === 0) === (along === "u");
    const skin = out - 0.012; // rim, ribs and cards stay inside the house box (0.6 x 0.4)
    P.card(BLACK, s, -half + 0.004, half - 0.004, y0, y1 - 0.03, skin);
    const ribs = long ? [-half / 3, half / 3] : detail ? [-half / 2, half / 2] : [];
    for (const u of ribs) P.solid(RIB, s, u - 0.012, u + 0.012, y0 + 0.01, y1 - 0.035, skin, out - 0.003, "FLR");
    if (detail) for (const e of [-1, 1]) P.solid(RIB, s, e * (half - 0.02) - 0.016, e * (half - 0.02) + 0.016, y0, y1 - 0.03, skin, out - 0.003, "FLR");
    for (let t = 0; t < n; t++) {
      const b = y0 + t * pitch;
      const r = (q) => noise(x, z, cu, cw, t, j, q);
      // lid rim standing out with its ledge, the stacking foot of the crate above it a little darker
      P.card(RIM, s, -half, half, b + h - 0.032, b + h, out);
      P.face(RIM, s, [[-half, b + h, out], [half, b + h, out], [half - 0.01, b + h, skin], [-half + 0.01, b + h, skin]]);
      if (detail) P.card(RIB, s, -half + 0.03, half - 0.03, b + 0.11, b + 0.122, skin + 0.002);
      if (!long) { P.card(INSIDE, s, -0.065, 0.065, b + h - 0.075, b + h - 0.042, skin + 0.003); continue; } // hand hole
      // card holder with the white kanban card and its print, yellow tag at the right
      if (detail || r(1) > 0.12) {
        const u = -half + 0.03 + r(2) * 0.01;
        P.card(STEEL, s, u - 0.008, u + 0.148, b + 0.135, b + 0.142, skin + 0.003);
        P.card(WHITE, s, u, u + 0.14, b + 0.035, b + 0.14, skin + 0.004, (r(3) - 0.5) * 0.006);
        P.card(INK, s, u + 0.015, u + 0.11, b + 0.085, b + 0.105, skin + 0.005);
      }
      if (yellow >= 1 ? j === 0 : r(4) < yellow) P.card(YELLOW, s, half / 3 + 0.03, half / 3 + 0.14, b + 0.045, b + 0.135, skin + 0.004, (r(5) - 0.5) * 0.008);
    }
  }
  // top crate is open: inner walls, floor, rim ledge round the inside
  const b = y1 - h, ins = 0.02;
  const floor = fill ? y1 - 0.1 : b + 0.02;
  for (let j = 0; j < 4; j++) {
    const [half, out] = j % 2 ? [hw, hu] : [hu, hw];
    P.card(INSIDE, at(cu, cw, j), -half + ins, half - ins, floor, y1, out - ins);
    P.face(RIM, at(cu, cw, j), [[-half, y1, out - 0.008], [half, y1, out - 0.008], [half - ins, y1, out - ins], [-half + ins, y1, out - ins]]);
  }
  P.flat(INSIDE, m, cu - hu + ins, cu + hu - ins, floor, cw - hw + ins, cw + hw - ins);
  if (fill === "parts") for (let i = 0; i < 5; i++) {
    // silver parts laid in rows across the short way
    const [lu, lw] = along === "u" ? [hu - 0.04, 0.025] : [0.025, hw - 0.04];
    const o = -0.13 + i * 0.065;
    const [pu, pw] = along === "u" ? [cu, cw + o * (hw / 0.2)] : [cu + o * (hu / 0.2), cw];
    P.solid(i % 2 ? SILVER : SILVER_DK, m, pu - lu, pu + lu, floor, floor + 0.035, pw - lw, pw + lw, "FKT");
  }
  return y1;
}

/** 2 x 3 crates per layer (long side along u: 1.2 x 1.2, as on the real pallets) -> centres */
const LAYER = [-0.3, 0.3].flatMap((u) => [-0.4, 0, 0.4].map((w) => [u, w]));

/** (1) black CHR boxes with lid (model-line-box.mjs, photo 136), 6 per layer, `tiers` high (2-9) on the black pallet, white PP straps over the top */
export function crateStack(k, { x, z, rot = 0, y = 0, tiers = 6, far = false } = {}) {
  const c = base(k, { x, z, rot, y, far });
  const top = pallet(c);
  let high = top;
  for (const [cu, cw] of LAYER) {
    const n = Math.max(1, tiers - (noise(x, z, cu, cw) > 0.8 ? 1 : 0));
    const show = [cw > 0.1, cu > 0, cw < -0.1, cu < 0].flatMap((v, j) => (v ? [j] : [])); // outer sides of the 2 x 3 layer only
    high = Math.max(high, chrColumn(c.P, (u, h, w) => c.m(cu + u, h, cw + w), n, top, { far, show }));
  }
  if (far) return high;
  const { P, m, at } = c;
  // two straps front - over the top - back, one round the top layer
  const st = high - CRATE.h;
  for (const u of [-0.3, 0.3]) {
    for (const j of [0, 2]) P.card(WHITE, at(0, 0, j), (j ? -1 : 1) * u - 0.012, (j ? -1 : 1) * u + 0.012, st, high + 0.004, 0.605);
    P.flat(WHITE, m, u - 0.012, u + 0.012, high + 0.004, -0.605, 0.605);
  }
  band(WHITE, c, 0.6, 0.6, st + 0.18, st + 0.195, 0.006);
  return high;
}

/** (2) one layer of open black crates (2 x 3) on the black pallet, silver parts in most, yellow CHR1-A card on the front one, a strap round */
export function crateTray(k, { x, z, rot = 0, y = 0, far = false } = {}) {
  const c = base(k, { x, z, rot, y, far });
  const top = pallet(c);
  let high = top;
  for (const [cu, cw] of LAYER) high = crateColumn(c, cu, cw, top, 1, { A: 0.6, B: 0.6, yellow: 0, fill: noise(x, z, cu, cw) > 0.2 ? "parts" : "" });
  if (far) return high;
  const s = c.at(-0.3, 0.4, 0);
  c.P.card(YELLOW, s, 0.06, 0.27, top + 0.15, top + 0.24, 0.202);
  c.P.write(INK, s, "CHR1-A", 0.035, 0.165, top + 0.165, 0.203, 0.18);
  band(WHITE, c, 0.6, 0.6, top + 0.2, top + 0.215, 0.006);
  return high;
}

/** (3) / (4) pallet wrapped in stretch film · colour 'purple' = a layer of black crates + purple printed boxes with a yellow print band (photo 101),
 *  'carton' = tan cartons with tape and labels, stepped top (photo 104) · both on the black pallet */
export function wrappedPallet(k, { x, z, rot = 0, y = 0, far = false, colour = "purple" } = {}) {
  const c = base(k, { x, z, rot, y, far });
  const { P, m, at, sides } = c;
  const purple = colour === "purple";
  const top = pallet(c);
  const A = 0.56;
  let b0 = top;
  if (purple) { for (const [cu, cw] of LAYER) b0 = crateColumn(c, cu * 0.93, cw * 0.93, top, 1, { A: 0.56, B: 0.56, yellow: 0 }); }
  const [layers, h] = purple ? [3, 0.22] : [4, 0.27];
  const high = b0 + layers * h;
  if (far) {
    P.solid(purple ? PURPLE : KRAFT, m, -A, A, b0, high, -A, A, "FKLRT");
    P.solid(FILM, m, -A - 0.012, A + 0.012, top - 0.03, high + 0.012, -A - 0.012, A + 0.012, "FKLRT");
    return high + 0.012;
  }
  const boxes = purple ? [[-0.28, 0, 0.28, A], [0.28, 0, 0.28, A]] : [[-0.28, -0.28, 0.28, 0.28], [0.28, -0.28, 0.28, 0.28], [-0.28, 0.28, 0.28, 0.28], [0.28, 0.28, 0.28, 0.28]];
  for (let l = 0; l < layers; l++) {
    const b = b0 + l * h;
    const last = l === layers - 1;
    for (const [cu, cw, hu, hw] of boxes) {
      if (!purple && last && cu > 0 && cw > 0) continue; // carton top: one box missing, one lower
      const bh = !purple && last && cu < 0 && cw < 0 ? h * 0.65 : h - 0.006;
      const tone = purple ? (l % 2 ? PURPLE_DK : PURPLE) : noise(x, z, l, cu, cw) > 0.5 ? KRAFT : KRAFT_DK;
      for (const { j, s, half, out } of sides(cu, cw, hu, hw, A, A)) {
        P.card(tone, s, -half + 0.003, half - 0.003, b, b + bh, out);
        if (purple) P.face(YELLOW, s, [[-half + 0.05, b + 0.05, out + 0.001], [half * 0.5, b + 0.11, out + 0.001], [half * 0.5, b + 0.14, out + 0.001], [-half + 0.05, b + 0.08, out + 0.001]]);
        else {
          P.card(KRAFT_DK, s, -0.012, 0.012, b + bh - 0.08, b + bh, out + 0.001); // tape over the flaps
          if (noise(x, z, l, cu, cw, j) > 0.45) { P.card(WHITE, s, -half + 0.05, -half + 0.2, b + 0.06, b + 0.15, out + 0.001); P.card(INK, s, -half + 0.065, -half + 0.185, b + 0.075, b + 0.09, out + 0.002); }
        }
      }
      if (last || (!purple && l === layers - 2 && cu > 0 && cw > 0)) {
        P.flat(tone, m, cu - hu + 0.003, cu + hu - 0.003, b + bh, cw - hw + 0.003, cw + hw - 0.003);
        P.flat(purple ? PURPLE_DK : KRAFT_DK, m, cu - hu + 0.003, cu + hu - 0.003, b + bh + 0.001, cw - 0.012, cw + 0.012); // flap seam / tape
      }
    }
  }
  // white shipping labels on the front and the right
  for (const j of [0, 1]) {
    const s = at(0, 0, j);
    P.card(WHITE, s, -0.16, 0.16, b0 + 0.2, b0 + 0.4, A + 0.003);
    for (let r = 0; r < 3; r++) P.card(INK, s, -0.13, r ? 0.05 : 0.13, b0 + 0.23 + r * 0.05, b0 + 0.25 + r * 0.05, A + 0.004);
  }
  // the film: see-through skin a little bigger, from the pallet deck to over the top, with a thicker shiny band
  P.solid(FILM, m, -A - 0.014, A + 0.014, top - 0.05, high + 0.012, -A - 0.014, A + 0.014, "FKLRT");
  band("#f4f7f9aa", c, A, A, b0 + h * 0.8, b0 + h * 0.8 + 0.06, 0.017);
  return high + 0.012;
}

/** (5) green plastic crates, 2 x 3 columns `tiers` high (0.15 each), on a wooden pallet, small white labels */
export function greenCrates(k, { x, z, rot = 0, y = 0, tiers = 6, far = false } = {}) {
  const c = base(k, { x, z, rot, y, far });
  const { P, m, at, sides } = c;
  const [A, B, hu, hw, h] = [0.545, 0.547, 0.27, 0.18, 0.15]; // A, B = outer faces of the crates (pallet 1.15 x 1.1 under them)
  const top = woodPallet(c);
  const high = top + tiers * h;
  if (far) { P.solid(GREEN, m, -A, A, top, high, -B, B, "FKLR"); P.flat(GREEN_RIM, m, -A, A, high, -B, B); return high; }
  for (const cu of [-0.275, 0.275]) for (const cw of [-0.367, 0, 0.367]) {
    for (const { j, s, half, out } of sides(cu, cw, hu, hw, A, B)) {
      P.card(GREEN, s, -half, half, top, high, out - 0.006);
      for (const u of j % 2 ? [0] : [-0.13, 0.13]) P.solid(GREEN_RIM, s, u - 0.01, u + 0.01, top, high, out - 0.006, out, "FLR");
      for (let t = 0; t < tiers; t++) {
        const b = top + t * h;
        P.card(GREEN_RIM, s, -half, half, b + h - 0.022, b + h - 0.002, out + 0.003);
        P.card(GREEN_DK, s, -0.06, 0.06, b + h - 0.05, b + h - 0.03, out + 0.001); // hand hole
        if (noise(x, z, cu, cw, t, j) > 0.3) P.card(WHITE, s, -half + 0.03, -half + 0.11, b + 0.03, b + 0.08, out + 0.002);
      }
    }
    P.flat(GREEN_DK, m, cu - hu + 0.02, cu + hu - 0.02, high - 0.03, cw - hw + 0.02, cw + hw - 0.02);
    for (let j = 0; j < 4; j++) { const [half, out] = j % 2 ? [hw, hu] : [hu, hw]; P.face(GREEN_RIM, at(cu, cw, j), [[-half, high, out], [half, high, out], [half - 0.02, high, out - 0.02], [-half + 0.02, high, out - 0.02]]); }
  }
  return high;
}

/** (6) UD TRUCKS wooden pallet collars: `rings` hinged collar rings (0.195 each) on a 1.2 x 0.8 wood pallet, plywood lid · long side = front */
export function udCollar(k, { x, z, rot = 0, y = 0, rings = 3, far = false, lid = true } = {}) {
  const c = base(k, { x, z, rot, y, far });
  const { P, m, at } = c;
  const [A, B, h] = [0.6, 0.4, 0.195];
  const top = woodPallet(c, A, B);
  const high = top + rings * h + (lid ? 0.012 : 0);
  if (far) { P.solid(PLY, m, -A, A, top, high, -B, B, "FKLRT"); return high; }
  const INKW = "#3b3128";
  const ring = Array.from({ length: 10 }, (_, q) => (q * 2 * Math.PI) / 10);
  for (let r = 0; r < rings; r++) {
    const b = top + r * h;
    for (let j = 0; j < 4; j++) {
      const s = at(0, 0, j);
      const [half, out] = j % 2 ? [B, A] : [A, B];
      P.card(noise(x, z, r, j) > 0.5 ? PLY : "#b9895a", s, -half, half, b + 0.004, b + h - 0.004, out);
      P.card(PLY_DK, s, -half, half, b + 0.094, b + 0.1, out + 0.001); // joint of the two boards
      P.face(PLY_DK, s, [[-half, b + h - 0.004, out], [half, b + h - 0.004, out], [half - 0.02, b + h - 0.004, out - 0.02], [-half + 0.02, b + h - 0.004, out - 0.02]]);
      // galvanised hinge plates folded round each corner
      for (const e of [-1, 1]) P.card(STEEL, s, e > 0 ? half - 0.06 : -half - 0.003, e > 0 ? half + 0.003 : -half + 0.06, b + 0.01, b + h - 0.01, out + 0.003);
      // print: UD in a ring on every side, UD TRUCKS after it on the front
      if (j > 1) continue; // print on the front and right only (triangle budget)
      const lu = j === 0 ? -0.3 : 0;
      for (let q = 0; q < 10; q++) {
        const p = (a, rr) => [lu + Math.cos(a) * rr, b + 0.1 + Math.sin(a) * rr, out + 0.002];
        P.face(INKW, s, [p(ring[q], 0.055), p(ring[(q + 1) % 10], 0.055), p(ring[(q + 1) % 10], 0.045), p(ring[q], 0.045)]);
      }
      P.write(INKW, s, "UD", 0.045, lu, b + 0.08, out + 0.002, 0.07);
      if (j === 0) P.write(INKW, s, "UD TRUCKS", 0.06, 0.08, b + 0.075, out + 0.002, 0.5);
    }
  }
  if (lid) P.solid(PLY_DK, m, -A - 0.01, A + 0.01, high - 0.012, high, -B - 0.01, B + 0.01, "FKLRT");
  else P.flat(PLY_DK, m, -A + 0.02, A - 0.02, top + 0.01, -B + 0.02, B - 0.02);
  return high;
}

/** (8) stack of blue CHR plastic pallets (photo 105): `count` pallets 0.13 high, 1.15 x 1.1, fork openings, white CHR1-A label on the front of each */
export function bluePalletStack(k, { x, z, rot = 0, y = 0, far = false, count = 14 } = {}) {
  const c = base(k, { x, z, rot, y, far });
  const { P, m, at } = c;
  const { hu: A, hw: B } = PALLET;
  const h = 0.13;
  const high = count * h;
  if (far) { P.solid(BLUE, m, -A, A, 0, high, -B, B, "FKLRT"); return high; }
  for (let i = 0; i < count; i++) {
    const b = i * h;
    for (let j = 0; j < 4; j++) {
      const s = at(0, 0, j);
      const [half, out] = j % 2 ? [B, A] : [A, B];
      P.card(BLUE_DK, s, -half, half, b, b + h - 0.035, out - 0.03); // dark inside, seen through the fork openings
      P.card(BLUE, s, -half, half, b + h - 0.035, b + h, out);
      for (const u of [-half + 0.06, 0, half - 0.06]) P.card(BLUE, s, u - 0.06, u + 0.06, b, b + h - 0.035, out);
      if (j === 0) { P.card(WHITE, s, 0.18, 0.36, b + h - 0.031, b + h - 0.005, out + 0.001); P.card(INK, s, 0.2, 0.32, b + h - 0.022, b + h - 0.014, out + 0.002); }
    }
  }
  P.flat(BLUE_TOP, m, -A, A, high, -B, B);
  for (let r = 1; r < 8; r++) P.flat(BLUE_DK, m, -A + 0.03, A - 0.03, high + 0.001, -B + (r * 2 * B) / 8 - 0.008, -B + (r * 2 * B) / 8 + 0.008);
  P.write(INK, at(0, 0, 0), "CHR1-A", 0.05, -0.25, high - h + 0.04, B + 0.002, 0.16);
  return high;
}

/** toolbox models in the parts format of model-line-equip.mjs ({ colour: [[x, y, z] x 3 or 4] }), origin floor centre, front to +z:
 *  "pallet" (EQ_Pallet), "box" (EQ_Box), "boxStack" (EQ_BoxStack, 5 high) */
export function toolParts(kind) {
  const parts = {};
  const add = (col, list) => (parts[col] ??= []).push(list);
  const k = { quad: add, tri: add, wire: () => {}, box: () => {} };
  const c = base(k, { x: 0, z: 0, rot: 180 });
  if (kind === "pallet") pallet(c);
  else return chrBoxParts(kind === "boxStack" ? 5 : 1); // the CHR box with lid of the plant (model-line-box.mjs)
  return parts;
}
