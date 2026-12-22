// Floor of the main aisle after the widening (plantWiden.json): grey forklift road, orange edges before ZONE C and ZONE K / M, green STOP patches at both ends of ZONE B / J · from นนท์'s photos (2026-12-17)
//   NEW coordinates (+X west, +Z north): the whole road lies in the 4.5 m that come in at the cut, only walls and the crane rails above cross it.
//   Everything goes into floor_point_calls: the page draws that node with the depth offset of painted floors, so the thin layers do not flicker from far away.
import { kit } from "./model-line-edits.mjs";
import { letters } from "./model-line-equip.mjs";

const [ROAD, SOFT, TRACK, SCUFF, PALE, GREEN, ORANGE, WHITE] = ["#62625f", "#5e5e5b", "#5a5a58", "#545452", "#696966", "#1f9a55", "#ea7a1d", "#e9ebe6"];
const [X0, X1, S, N] = [9.5, 244, -11.75, -8.98]; // cream line across the aisle at x 9.45, walkway at x 244.2 and z -8.81
const Y = { road: 0.016, track: 0.02, scuff: 0.024, patch: 0.02, white: 0.026, digit: 0.031, orange: 0.034, cross: 0.04 };

/** convex patch, corners in order */
const fan = (k, c, p, y) => {
  for (let i = 2; i < p.length; i++) k.tri(c, [p[0], p[i - 1], p[i]].map(([x, z]) => [x, y, z]));
};
/** STOP, two feet, hands 1 right, 2 left, 3 ahead · at(u, v) = floor point u right and v ahead of the reader, 1.06 wide and 1.25 long · ink = floor colour of the digits · text = letters() or lighter ones */
export function stopMark(k, at, y, yDigit, ink = GREEN, text = letters) {
  for (const t of text("STOP", 0.24, 0.74)) fan(k, WHITE, t.map(([u, v]) => at(u, v)), y);
  const oval = (u, v, a, b) => fan(k, WHITE, Array.from({ length: 10 }, (_, i) => at(u + a * Math.cos((i * Math.PI) / 5), v + b * Math.sin((i * Math.PI) / 5))), y);
  for (const s of [-1, 1]) {
    oval(s * 0.1, 0.36, 0.05, 0.055);
    oval(s * 0.115, 0.55, 0.068, 0.12);
  }
  [[0.3, 0.86, Math.PI / 2], [-0.3, 0.86, -Math.PI / 2], [0, 1.02, 0]].forEach(([u, v, turn], i) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const hand = (p) => fan(k, WHITE, p.map(([a, b]) => at(u + a * c + b * s, v - a * s + b * c)), y);
    hand([[-0.07, -0.13], [0.07, -0.13], [0.1, -0.06], [0.1, 0.07], [-0.1, 0.07], [-0.1, -0.06]]); // fist
    hand([[-0.1, 0.07], [-0.035, 0.07], [-0.04, 0.2], [-0.067, 0.225], [-0.095, 0.2]]); // finger
    hand([[0.1, -0.04], [0.16, 0.03], [0.14, 0.06], [0.1, 0.04]]); // thumb
    for (const t of text(`${i + 1}`, 0.15)) fan(k, ink, t.map(([a, b]) => at(u + a, v - 0.08 + b)), yDigit);
  });
}

export function aisle(far) {
  const k = kit();
  const rect = (c, x0, x1, z0, z1, y) => k.quad(c, [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]]);
  const poly = (c, p, y) => fan(k, c, p, y);
  const line = (p) => {
    for (let i = 1; i < p.length; i++) k.strip(ORANGE, p[i - 1], p[i], 0.1, Y.orange + (i % 2) * 0.003);
  };

  // road: one calm surface, darker where the wheels run
  rect(ROAD, X0, X1, S, N, Y.road);
  for (const z of [-11.05, -9.7]) for (const [a, b, c] of [[-0.34, -0.16, SOFT], [-0.16, 0.16, TRACK], [0.16, 0.34, SOFT]]) rect(c, X0, X1, z + a, z + b, Y.track);
  if (!far) {
    let seed = 7;
    const rnd = (a, b) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647); // same marks in every bake
    for (let x = X0 + 2; x < X1 - 4; x += rnd(1, 2.2)) {
      const [z, l, w, t] = [rnd(S + 0.2, N - 0.2), rnd(1.2, 4), rnd(0.015, 0.04), rnd(-0.08, 0.08)];
      poly(rnd(0, 1) < 0.65 ? SCUFF : PALE, [[x, z], [x + 0.15, z + w], [x + l - 0.15, z + w + t], [x + l, z + t], [x + l - 0.15, z - w + t], [x + 0.15, z - w]], Y.scuff); // rubber streak along the road
    }
  }
  // zebras across the aisle: the friend's bars stop at the old edge, same beat on to the walkway [x0, x1, first bar, beat]
  for (const [x0, x1, from, beat] of [[11.75, 12.2, -13.355, 0.445], [16.37, 16.82, -13.545, 0.445], [85.15, 85.75, -13.47, 0.44]])
    for (let z = from; z + 0.25 < -8.99; z += beat) rect(WHITE, x0, x1, z, z + 0.25, Y.cross);

  // orange edges · B and J draw their own (model-line-zonebc.mjs, model-line-zonej.mjs)
  const C = [[113.9, -14.2], [113.9, -12.45], [114.45, -11.9], [121.95, -11.9], [122.5, -12.45], [122.5, -14.3]];
  const K = [[138.2, -14.2], [138.2, -12.45], [138.75, -11.9], [147, -11.9], [147.55, -12.45], [147.55, -14.2]];
  const M = [[148.5, -12.45], [149.05, -11.9], [157.3, -11.9], [157.85, -12.45], [157.85, -14.2]];
  line(C);
  line(K);
  line(M);
  for (const [x, z] of [[113.9, -14.28], [138.2, -14.28], [147.55, -14.28], [157.85, -14.28]]) // worn off towards the cream line of the fence
    k.dash(ORANGE, [x, z], [x, -16.02], 0.1, Y.orange, ...(far ? [2, 0] : [0.22, 0.1]));

  k.dash(ORANGE, [148.5, -12.52], [148.5, -24], 0.1, Y.orange, ...(far ? [4, 0] : [0.14, 0.12])); // left edge of ZONE M: dashes all the way

  // STOP patches in the mouths of the cross aisles: C | B and J | K, 2 cm beside the orange lines
  stop(123.46, [[122.57, -14.3], [124.36, -13.5], [124.36, -12.72], [125.21, -11.87], [125.3, S], [122.02, S], [122.02, -11.87], [122.57, -12.42]]);
  stop(137.1, [[136.02, -13.5], [138.13, -14.2], [138.13, -12.42], [138.68, -11.87], [138.68, S], [135.46, S], [135.46, -11.87], [136.02, -12.42]]);
  /** x = middle of the marks · read by who walks north to the road: STOP, feet, then look 1 right, 2 left, 3 ahead */
  function stop(x, outline) {
    const mid = [x, -12.9];
    outline.forEach((p, i) => k.tri(GREEN, [mid, p, outline[(i + 1) % outline.length]].map(([a, b]) => [a, Y.patch, b])));
    if (far) return rect(WHITE, x - 0.3, x + 0.3, -13.4, -13.22, Y.white);
    stopMark(k, (u, v) => [x - u, -13.45 + v], Y.white, Y.digit);
  }

  const out = k.out("floor_point_calls", true);
  const tris = out.reduce((n, p) => n + p.I.length / 3, 0);
  if (tris > (far ? 600 : 6000)) throw new Error(`aisle floor too heavy: ${tris} triangles`);
  for (const p of out) for (let i = 2; i < p.pos.length; i += 3) if (!(p.pos[i] > -24.1 && p.pos[i] < -8.9)) throw new Error(`aisle floor leaves its strip: z ${p.pos[i]}`);
  return out;
}
