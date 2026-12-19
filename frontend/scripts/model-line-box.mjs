// Black CHR plastic box with lid (นนท์'s photo 136, 2026-12-19): slightly tapered black tote, flat lid with a dark slate top panel, white "CHR" on both
//   long sides, cream label holder on one short end. House size = EQ_Box: 0.6 x 0.4, 0.278 high, 0.28 a box when stacked (toolbox stacking uses 0.278).
//   chrBox / chrBoxStack draw into a kit of model-line-edits.mjs standing on the floor at (x, z), long side along the front, and return the top height:
//   rot = quarter turns in degrees (0 = front long side to -z, 90 = to -x, 180 = to +z, 270 = to +x), y = floor height, far = one block per stack.
//   chrBoxParts(n) = the same box(es) in the parts format of model-line-equip.mjs (EQ_Box = 1, EQ_BoxStack = 5), front to +z, origin floor centre.
import { props } from "./model-line-props.mjs";

export const BOX = { long: 0.6, short: 0.4, h: 0.278, pitch: 0.28 };
const [BODY, RIM, SEAM, LID, PANEL, HOLE, WHITE, LABEL, LABEL_DK] = ["#1b1d20", "#26292d", "#0b0c0e", "#2b2e33", "#3d434b", "#0d0e10", "#f2f3f0", "#efe7c6", "#c9bf98"];
const R = ["-z", "-x", "+z", "+x"];
const [TB, TT, YR, YL] = [0.016, 0.006, 0.226, 0.252]; // taper inset at the foot / under the rim, underside of the rim, seam of the lid (box-local heights)

/** side j of a box in its own axes m (0 = front long side +w, 1 = right end +u, 2 = back, 3 = left end): (u, y, w) seen from outside that side */
const side = (m, j) => (u, y, w) => m(...[[u, y, w], [w, y, -u], [-u, y, -w], [-w, y, u]][j]);

/** column of `n` CHR boxes in box axes m (u along the long side, w out of the front, y up) from local height y0 · show = sides that can be seen -> top */
export function chrColumn(P, m, n, y0 = 0, { far = false, show = [0, 1, 2, 3] } = {}) {
  const [A, B] = [BOX.long / 2, BOX.short / 2];
  const top = y0 + (n - 1) * BOX.pitch + BOX.h;
  if (far) {
    P.solid(RIM, m, -A, A, y0, top, -B, B, show.map((j) => "FRKL"[j]).join(""));
    P.flat(PANEL, m, -A, A, top, -B, B);
    return top;
  }
  for (let i = 0; i < n; i++) {
    const b = y0 + i * BOX.pitch;
    const t = b + BOX.h;
    for (const j of show) {
      const s = side(m, j);
      const [half, out] = j % 2 ? [B, A] : [A, B];
      // tapered wall, the ledge under the rim, rim + lid band with the dark seam between them
      P.face(BODY, s, [[-half + TB, b, out - TB], [half - TB, b, out - TB], [half - TT, b + YR, out - TT], [-half + TT, b + YR, out - TT]]);
      P.face(RIM, s, [[-half + TT, b + YR, out - TT], [half - TT, b + YR, out - TT], [half, b + YR, out], [-half, b + YR, out]]);
      P.card(RIM, s, -half, half, b + YR, t, out);
      P.card(SEAM, s, -half, half, b + YL - 0.002, b + YL + 0.002, out + 0.001);
      const wall = (y) => out - TB + ((TB - TT) * (y - b)) / YR + 0.002; // just outside the sloping wall at height y
      if (j % 2 === 0) P.write(WHITE, s, "CHR", 0.1, -0.03, b + 0.07, wall(b + 0.145), 0.26);
      else {
        P.card(HOLE, s, -0.065, 0.065, b + YR - 0.05, b + YR - 0.018, wall(b + YR - 0.018)); // hand hole
        if (j === 1) {
          P.card(LABEL_DK, s, -0.085, 0.085, b + 0.055, b + 0.165, wall(b + 0.165));
          P.card(LABEL, s, -0.075, 0.075, b + 0.063, b + 0.157, wall(b + 0.165) + 0.001);
        }
      }
      // lid: black border round the top, sloping a little to the panel
      P.face(LID, s, [[-half, t - 0.002, out], [half, t - 0.002, out], [half - 0.03, t, out - 0.03], [-half + 0.03, t, out - 0.03]]);
    }
    if (i === n - 1) P.flat(PANEL, m, -A + 0.03, A - 0.03, t, -B + 0.03, B - 0.03); // the panels below are under the next box
  }
  return top;
}

function axesOf(k, { x, z, rot = 0, y = 0, far = false }) {
  const P = props(k, far);
  return { P, m: P.axes(x, z, R[(((Math.round(rot / 90) % 4) + 4) % 4)], y) };
}
/** one CHR box -> height of its lid */
export function chrBox(k, o) {
  const { P, m } = axesOf(k, o);
  return chrColumn(P, m, 1, 0, { far: o.far });
}
/** `count` CHR boxes stacked (default 5) -> height of the top lid */
export function chrBoxStack(k, { count = 5, ...o }) {
  const { P, m } = axesOf(k, o);
  return chrColumn(P, m, count, 0, { far: o.far });
}
/** toolbox model in the parts format of model-line-equip.mjs ({ colour: [[x, y, z] x 3 or 4] }): n = 1 (EQ_Box) or 5 (EQ_BoxStack) */
export function chrBoxParts(n = 1) {
  const parts = {};
  const add = (c, list) => (parts[c] ??= []).push(list);
  chrBoxStack({ quad: add, tri: add, wire: () => {}, box: () => {} }, { x: 0, z: 0, rot: 180, count: n });
  return parts;
}
