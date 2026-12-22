// Black CHR plastic crate (นนท์'s photo 159, 2026-12-20; was the lidded tote of photo 136): open top, thin rim, slightly tapered walls with vertical ribs,
//   handle cut-outs on both short ends, a flat raised label panel on both long sides with white "CHR". House size = EQ_Box: 0.6 x 0.4, 0.278 high,
//   0.28 a box when stacked (toolbox stacking uses 0.278). Only the top crate of a column shows its inside (the ones below are covered).
//   chrBox / chrBoxStack draw into a kit of model-line-edits.mjs standing on the floor at (x, z), long side along the front, and return the top height:
//   rot = quarter turns in degrees (0 = front long side to -z, 90 = to -x, 180 = to +z, 270 = to +x), y = floor height, far = one block per stack.
//   chrBoxParts(n) = the same box(es) in the parts format of model-line-equip.mjs (EQ_Box = 1, EQ_BoxStack = 5), front to +z, origin floor centre.
//   Toolbox parts follow the contract of PLAN-model-line-flex2.md: colour key `tint` = body / rim / ribs / inside (the user recolours it),
//   key `label` = the flat label panel on each long side where the engine draws `CHR` or `CHR-<CustomerCode>` (4 points in the order
//   bottom-left, bottom-right, top-right, top-left seen from outside -> UV (0,0) (1,0) (1,1) (0,1)), key `labelText` = the baked white
//   "CHR" just in front of it. Baked look with no runtime text: the label panel has the body colour and the white CHR reads on it;
//   the engine that draws a runtime label gives `label` its own canvas material and hides `labelText`.
//   blackPallet / blackPalletParts = black plastic pallet 1.2 x 0.8 (2 x 2 boxes = 4 columns, 5 high = 20 boxes), all `tint`.
import { props } from "./model-line-props.mjs";

export const BOX = { long: 0.6, short: 0.4, h: 0.278, pitch: 0.28 };
const [BODY, RIM, RIB, INWALL, FLOOR, HOLE, WHITE] = ["#1b1d20", "#26292d", "#222529", "#141518", "#0f1012", "#060708", "#f2f3f0"];
const R = ["-z", "-x", "+z", "+x"];
/** colours main adds to C of model-line-equip.mjs for the keys below (tint / label default = the box body) */
export const TOOL_COLORS = { tint: BODY, label: BODY, labelText: WHITE };
const TINTED = new Set([BODY, RIM, RIB, INWALL, FLOOR]);
/** toolbox row fields (PLAN-model-line-flex2.md contract) */
export const BOX_META = { kind: "box", maxLevels: 5, tint: true, label: "box" };
export const BLACK_PALLET = { long: 1.2, short: 0.8, top: 0.15 };
export const BLACK_PALLET_META = { kind: "pallet", maxLevels: 4, decks: [BLACK_PALLET.top], tint: true };
// taper inset at the foot / under the rim, underside of the rim band, rim thickness (top ring), inside floor, label panel (box-local)
const [TB, TT, YR, RT, YF] = [0.016, 0.006, 0.226, 0.022, 0.02];
const PANEL = { u: 0.115, y0: 0.06, y1: 0.19 };
const RIBS = [[-0.27, -0.2, -0.135, 0.135, 0.2, 0.27], [-0.17, -0.105, 0.105, 0.17]]; // long side, short end

/** side j of a box in its own axes m (0 = front long side +w, 1 = right end +u, 2 = back, 3 = left end): (u, y, w) seen from outside that side */
const side = (m, j) => (u, y, w) => m(...[[u, y, w], [w, y, -u], [-u, y, -w], [-w, y, u]][j]);

/** column of `n` CHR crates in box axes m (u along the long side, w out of the front, y up) from local height y0 · show = sides that can be seen -> top */
export function chrColumn(P, m, n, y0 = 0, { far = false, show = [0, 1, 2, 3], tool = false } = {}) {
  if (tool) P = tinted(P);
  const [A, B] = [BOX.long / 2, BOX.short / 2];
  const top = y0 + (n - 1) * BOX.pitch + BOX.h;
  if (far) {
    P.solid(RIM, m, -A, A, y0, top, -B, B, show.map((j) => "FRKL"[j]).join(""));
    P.flat(FLOOR, m, -A, A, top, -B, B);
    return top;
  }
  for (let i = 0; i < n; i++) {
    const b = y0 + i * BOX.pitch;
    const t = b + BOX.h;
    const wallAt = (out) => (y) => out - TB + ((TB - TT) * (y - b)) / YR; // the sloping wall at height y
    for (const j of show) {
      const s = side(m, j);
      const [half, out] = j % 2 ? [B, A] : [A, B];
      const wall = wallAt(out);
      // tapered wall, the ledge under the rim, the rim band
      P.face(BODY, s, [[-half + TB, b, wall(b)], [half - TB, b, wall(b)], [half - TT, b + YR, wall(b + YR)], [-half + TT, b + YR, wall(b + YR)]]);
      P.face(RIM, s, [[-half + TT, b + YR, out - TT], [half - TT, b + YR, out - TT], [half, b + YR, out], [-half, b + YR, out]]);
      P.card(RIM, s, -half, half, b + YR, t, out);
      for (const u of RIBS[j % 2]) rib(P, s, wall, u, 0.008, 0.007, b + 0.012, b + YR);
      if (j % 2 === 0) {
        // raised flat label panel + white CHR (tool: panel = `label`, letters = `labelText`)
        const [y1, y2, pw] = [b + PANEL.y0, b + PANEL.y1, wall(b + PANEL.y1) + 0.005];
        const [u0, u1] = [-PANEL.u, PANEL.u];
        P.face(tool ? "label" : BODY, s, [[u0, y1, pw], [u1, y1, pw], [u1, y2, pw], [u0, y2, pw]]);
        P.face(RIB, s, [[u0, y2, pw], [u1, y2, pw], [u1, y2, wall(y2)], [u0, y2, wall(y2)]]);
        P.face(RIB, s, [[u0, y1, wall(y1)], [u1, y1, wall(y1)], [u1, y1, pw], [u0, y1, pw]]);
        P.face(RIB, s, [[u0, y1, wall(y1)], [u0, y1, pw], [u0, y2, pw], [u0, y2, wall(y2)]]);
        P.face(RIB, s, [[u1, y1, pw], [u1, y1, wall(y1)], [u1, y2, wall(y2)], [u1, y2, pw]]);
        P.write(tool ? "labelText" : WHITE, s, "CHR", 0.085, 0, b + 0.096, pw + 0.002, 0.2);
      } else {
        // hand hole with a frame round it, high on the end
        const [h0, h1] = [b + YR - 0.058, b + YR - 0.016];
        P.card(RIB, s, -0.074, 0.074, h0 - 0.01, h1 + 0.006, wall(h1) + 0.001);
        P.card(HOLE, s, -0.06, 0.06, h0, h1, wall(h1) + 0.002);
      }
    }
    // top ring on every crate (it shows round the tapered foot of the next one), inside only on the top crate
    for (let j = 0; j < 4; j++) {
      const s = side(m, j);
      const [half, out] = j % 2 ? [B, A] : [A, B];
      P.face(RIM, s, [[-half, t, out], [half, t, out], [half - RT, t, out - RT], [-half + RT, t, out - RT]]);
      if (i === n - 1) P.face(INWALL, s, [[half - RT, b + YF, out - RT], [-half + RT, b + YF, out - RT], [-half + RT, t, out - RT], [half - RT, t, out - RT]]);
    }
    if (i < n - 1) continue;
    P.flat(FLOOR, m, -A + RT, A - RT, b + YF, -B + RT, B - RT);
  }
  return top;
}

/** vertical rib on a wall: centre u, half width e, sticks out d, from y0 to y1 · front + both sides (top / foot are hidden) */
function rib(P, s, wall, u, e, d, y0, y1) {
  const [a, c] = [wall(y0), wall(y1)];
  P.face(RIB, s, [[u - e, y0, a + d], [u + e, y0, a + d], [u + e, y1, c + d], [u - e, y1, c + d]]);
  P.face(RIB, s, [[u - e, y0, a], [u - e, y0, a + d], [u - e, y1, c + d], [u - e, y1, c]]);
  P.face(RIB, s, [[u + e, y0, a + d], [u + e, y0, a], [u + e, y1, c], [u + e, y1, c + d]]);
}

function axesOf(k, { x, z, rot = 0, y = 0, far = false }) {
  const P = props(k, far);
  return { P, m: P.axes(x, z, R[(((Math.round(rot / 90) % 4) + 4) % 4)], y) };
}
/** one CHR crate -> height of its rim */
export function chrBox(k, o) {
  const { P, m } = axesOf(k, o);
  return chrColumn(P, m, 1, 0, { far: o.far });
}
/** `count` CHR crates stacked (default 5) -> height of the top rim */
export function chrBoxStack(k, { count = 5, ...o }) {
  const { P, m } = axesOf(k, o);
  return chrColumn(P, m, count, 0, { far: o.far });
}
/** toolbox model in the parts format of model-line-equip.mjs ({ colour: [[x, y, z] x 3 or 4] }): n = 1 (EQ_Box) or 5 (EQ_BoxStack) · tint / label keys */
export function chrBoxParts(n = 1) {
  const { parts, k } = collect();
  const { P, m } = axesOf(k, { x: 0, z: 0, rot: 180 });
  chrColumn(P, m, n, 0, { tool: true });
  return parts;
}

/** same drawing calls, body colours of the box -> `tint` */
function tinted(P) {
  const c = (col) => (TINTED.has(col) ? "tint" : col);
  return { ...P, face: (col, ...a) => P.face(c(col), ...a), card: (col, ...a) => P.card(c(col), ...a), flat: (col, ...a) => P.flat(c(col), ...a), solid: (col, ...a) => P.solid(c(col), ...a) };
}
function collect() {
  const parts = {};
  const add = (c, list) => (parts[c] ??= []).push(list);
  return { parts, k: { quad: add, tri: add, wire: () => {}, box: () => {} } };
}

/** black plastic pallet 1.2 x 0.8 for the CHR boxes: 3 runners, 9 feet, deck with grip slots and a grid on top · col = body colour -> deck top height */
export function blackPallet(k, o, col = BODY) {
  const { P, m } = axesOf(k, o);
  const [A, B, top] = [BLACK_PALLET.long / 2, BLACK_PALLET.short / 2, BLACK_PALLET.top];
  const [y1, y2] = [0.12, top]; // underside of the deck, deck top
  if (o.far) { P.solid(col, m, -A, A, 0.02, y2, -B, B, "FKLRT"); return y2; }
  for (const w of [-0.33, 0, 0.33]) P.solid(col, m, -A, A, 0, 0.02, w - 0.06, w + 0.06, "FKLRT");
  for (const u of [-0.52, 0, 0.52]) for (const w of [-0.33, 0, 0.33]) P.solid(col, m, u - 0.075, u + 0.075, 0.02, y1, w - 0.06, w + 0.06, "FKLR");
  for (let j = 0; j < 4; j++) {
    const s = side(m, j);
    const [half, out] = j % 2 ? [B, A] : [A, B];
    P.card(col, s, -half, half, y1, y2 - 0.012, out);
    P.face(col, s, [[-half, y2 - 0.012, out], [half, y2 - 0.012, out], [half - 0.012, y2, out - 0.012], [-half + 0.012, y2, out - 0.012]]);
    for (const e of [-1, 1]) P.card(HOLE, s, e * (half - 0.2) - 0.06, e * (half - 0.2) + 0.06, y1 + 0.006, y2 - 0.016, out + 0.001);
  }
  P.flat(HOLE, m, -A + 0.012, A - 0.012, y2 - 0.006, -B + 0.012, B - 0.012);
  for (const u of [-0.52, 0, 0.52]) P.flat(col, m, u - 0.07, u + 0.07, y2, -B + 0.012, B - 0.012);
  for (let i = 1; i < 8; i++) { const w = -B + (i * 2 * B) / 8; P.flat(col, m, -A + 0.012, A - 0.012, y2 - 0.0005, w - 0.012, w + 0.012); }
  return y2;
}
/** toolbox model of the black pallet, all body in `tint` */
export function blackPalletParts() {
  const { parts, k } = collect();
  blackPallet(k, { x: 0, z: 0, rot: 180 }, "tint");
  return parts;
}

// self-check: node scripts/model-line-box.mjs -> tris, tint / label keys present, label quads 2 per box
if (process.argv[1]?.endsWith("model-line-box.mjs")) {
  const tris = (p) => Object.values(p).reduce((s, l) => s + l.reduce((t, q) => t + q.length - 2, 0), 0);
  const [one, five, pal] = [chrBoxParts(1), chrBoxParts(5), blackPalletParts()];
  if (!one.tint || one.label?.length !== 2 || five.label?.length !== 10 || !one.labelText || one[WHITE] || one[BODY]) throw new Error("box parts must carry tint / 2 label quads a box / labelText");
  if (!pal.tint || pal[BODY]) throw new Error("black pallet must be tint");
  console.log(`box ${tris(one)} tris, stack of 5 ${tris(five)} tris, black pallet ${tris(pal)} tris`);
}
