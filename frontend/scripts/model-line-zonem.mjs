// End of ZONE M (F6): roller line of cream pipes from the slide past PM-110-09 to the green bin, and what stands round it · drawn from นนท์'s photos (2026-12-17)
//   Plant axes (+X, +Z north). The way of the parts and the bin they fall into = entry "M" of src/app/(app)/model-line/zoneOut.json.
import fs from "node:fs";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

const { way: WAY, bin: BIN } = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8")).find((z) => z.zone === "M");

const [GREEN, GREEN2, INNER, WORN, RUST, STENCIL, CAST, TYRE] = ["#23755f", "#1a614e", "#15493b", "#93a09c", "#5a4a3d", "#d8dcd2", "#3b3836", "#191a1c"];
const [PIPE, PIPE_END, TRACK, WHEEL, CYAN, STEEL, DARK] = ["#e9e0c4", "#1d1f22", "#83898d", "#e3e6e8", "#6fb9c9", "#6d7a7f", "#2b2f33"];
const [BLUE, YELLOW, SHEET, PRINT, RED, DISC, DISC2, LIGHT] = ["#1d5bb5", "#ecd92f", "#f3f5f4", "#9aa5b2", "#b3242a", "#aeb4b9", "#83898f", "#fdfefb"];

/** green steel bin CHR PRODUCTION, 1.3 x 0.9 outside, inside 1.2 x 0.8, floor at y 0.24, rim at 0.78 · along = its long side · discs = full of pressed discs */
export function steelBin(k, far, x, z, { along = "x", casters = true, discs = false, y = 0 } = {}) {
  const { axes, card, face, flat, solid, write } = props(k, far);
  const m = axes(x, z, along === "x" ? "+z" : "+x", y);
  const back = axes(x, z, along === "x" ? "-z" : "-x", y);
  const [A, B, LOW, FLOOR, RIM] = [0.65, 0.45, 0.21, 0.24, 0.78];
  const ends = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  if (far) {
    solid(GREEN, m, -A, A, LOW, RIM, -B, B, "FKLR");
    flat(discs ? "#8d9397" : INNER, m, -A, A, discs ? RIM - 0.06 : RIM - 0.1, -B, B);
    for (const [s, t] of ends) solid(CAST, m, s * (A - 0.06) - 0.05, s * (A - 0.06) + 0.05, 0, LOW, t * (B - 0.06) - 0.05, t * (B - 0.06) + 0.05, "FL");
    return;
  }
  // sheets inside a frame of square tubes
  for (const t of [-1, 1]) {
    solid(GREEN, m, -A + 0.03, A - 0.03, LOW, RIM - 0.03, t < 0 ? -B + 0.006 : B - 0.02, t < 0 ? -B + 0.02 : B - 0.006, t < 0 ? "K" : "F");
    solid(GREEN, m, t < 0 ? -A + 0.006 : A - 0.02, t < 0 ? -A + 0.02 : A - 0.006, LOW, RIM - 0.03, -B + 0.03, B - 0.03, t < 0 ? "L" : "R");
    solid(GREEN2, m, -A + 0.03, A - 0.03, RIM - 0.04, RIM, t < 0 ? -B : B - 0.05, t < 0 ? -B + 0.05 : B, "FKD");
    flat(WORN, m, -A + 0.03, A - 0.03, RIM, t < 0 ? -B : B - 0.05, t < 0 ? -B + 0.05 : B);
    solid(GREEN2, m, t < 0 ? -A : A - 0.05, t < 0 ? -A + 0.05 : A, RIM - 0.04, RIM, -B + 0.05, B - 0.05, "LRD");
    flat(WORN, m, t < 0 ? -A : A - 0.05, t < 0 ? -A + 0.05 : A, RIM, -B + 0.05, B - 0.05);
    face(INNER, m, [[-A + 0.05, FLOOR, t * (B - 0.05)], [A - 0.05, FLOOR, t * (B - 0.05)], [A - 0.05, RIM - 0.04, t * (B - 0.05)], [-A + 0.05, RIM - 0.04, t * (B - 0.05)]]);
    face("#0f3a2e", m, [[t * (A - 0.05), FLOOR, -B + 0.05], [t * (A - 0.05), FLOOR, B - 0.05], [t * (A - 0.05), RIM - 0.04, B - 0.05], [t * (A - 0.05), RIM - 0.04, -B + 0.05]]);
  }
  flat("#4d4238", m, -A + 0.05, A - 0.05, FLOOR, -B + 0.05, B - 0.05);
  for (const [s, t] of ends) {
    const [u, w] = [s * (A - 0.028), t * (B - 0.028)];
    solid(GREEN2, m, u - 0.031, u + 0.031, LOW - 0.02, RIM + 0.07, w - 0.031, w + 0.031, "FKLR");
    flat(WORN, m, u - 0.031, u + 0.031, RIM + 0.07, w - 0.031, w + 0.031);
    if (!casters) { solid(CAST, m, u - 0.06, u + 0.06, 0, LOW - 0.02, w - 0.06, w + 0.06, "FKLRT"); continue; }
    const [o, i] = [[[-1, -1], [1, -1], [1, 1], [-1, 1]], 0.075];
    o.forEach(([a, b], n) => { const [c, d] = o[(n + 1) % 4]; face(CAST, m, [[u + a * i, 0.15, w + b * i], [u + c * i, 0.15, w + d * i], [u + c * 0.035, LOW - 0.01, w + d * 0.035], [u + a * 0.035, LOW - 0.01, w + b * 0.035]]); });
    const p = (n, v, r = 0.068) => [u - 0.02 + r * Math.cos((n * Math.PI) / 5), 0.068 + r * Math.sin((n * Math.PI) / 5), w + v];
    for (let n = 0; n < 10; n++) {
      face(TYRE, m, [p(n, -0.02), p(n + 1, -0.02), p(n + 1, 0.02), p(n, 0.02)]);
      for (const v of [-0.02, 0.02]) face(n % 5 ? "#2b2c2e" : "#55514c", m, [p(n, v), p(n + 1, v), [u - 0.02, 0.068, w + v]]);
    }
    for (const v of [-0.032, 0.032]) face(CAST, m, [[u - 0.045, 0.055, w + v], [u + 0.01, 0.055, w + v], [u + 0.04, 0.152, w + v], [u - 0.04, 0.152, w + v]]);
  }
  // paint: name, letter, yellow patch, label, scratches
  const rnd = (n) => { const q = Math.sin(x * 12.9 + z * 41.3 + n * 7.7) * 43758.5; return q - Math.floor(q); };
  for (const [n, f] of [m, back].entries()) {
    const w = B - 0.002;
    write(STENCIL, f, "CHR", 0.062, 0.06, 0.53, w);
    write(STENCIL, f, "PRODUCTION", 0.056, 0.06, 0.44, w, 0.44);
    write(STENCIL, f, "B", 0.13, 0.4, 0.5, w);
    card("#a8902c", f, -0.5, -0.35, 0.52, 0.64, w);
    for (let i = 0; i < 9; i++) { const [u, v, l] = [(rnd(i + n * 20) - 0.5) * 1.1, LOW + 0.03 + rnd(i + 40 + n * 20) * 0.46, 0.04 + rnd(i + 80) * 0.14]; card(RUST, f, u, u + l, v, v + 0.005 + rnd(i + 60) * 0.008, B - 0.003, 0.006); }
  }
  for (const d of along === "x" ? ["-x", "+x"] : ["-z", "+z"]) { const f = axes(x, z, d, y); card("#e2e5e0", f, -0.3, -0.18, 0.6, 0.69, A - 0.002); card("#e2e5e0", f, -0.28, -0.14, 0.5, 0.515, A - 0.002, -0.008); }
  if (!discs) return;
  // discs lying on each other like fallen dominoes, two rows
  const N = 12;
  flat("#3c4043", m, -A + 0.05, A - 0.05, 0.56, -B + 0.05, B - 0.05);
  for (const row of [-0.2, 0.2]) for (let i = 0; i < 7; i++) {
    const [cu, t] = [-0.42 + i * 0.14, 0.34 + rnd(i) * 0.14];
    const p = (n, r, up = 0) => { const a = (n * 2 * Math.PI) / N; return [cu + r * Math.cos(a) * Math.cos(t) - up * Math.sin(t), 0.655 + r * Math.cos(a) * Math.sin(t) + up * Math.cos(t), row + r * Math.sin(a)]; };
    for (let n = 0; n < N; n++) {
      face(n % 3 ? "#b4babf" : "#9aa1a7", m, [p(n, 0.18), p(n + 1, 0.18), p(n + 1, 0.085), p(n, 0.085)]);
      face("#7b8288", m, [p(n, 0.18, -0.016), p(n + 1, 0.18, -0.016), p(n + 1, 0.18), p(n, 0.18)]);
      face("#858c92", m, [p(n, 0.085), p(n + 1, 0.085), p(n + 1, 0.06, -0.012), p(n, 0.06, -0.012)]);
    }
  }
}

export function zoneM(far) {
  const k = kit();
  const P = props(k, far);
  const { pipe, joint, axes, card, solid, write } = P;
  const front = (x, z) => axes(x, z, "+z");
  const tube = (c, x, z, y0, y1, r = 0.018) => k.box(c, x - r, x + r, y0, y1, z - r, z + r);
  /** pressed part: ring + deeper middle with a hole · e, f = its plane */
  const disc = (c, r, e = [1, 0, 0], f = [0, 0, -1]) => {
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const N = far ? 6 : 16;
    const at = (i, q, up) => c.map((v, j) => v + q * r * (e[j] * Math.cos((i * 2 * Math.PI) / N) + f[j] * Math.sin((i * 2 * Math.PI) / N)) + up * n[j]);
    for (let i = 0; i < N; i++) {
      k.quad(i % 4 ? DISC : "#c3c8cc", [at(i, 1, 0), at(i + 1, 1, 0), at(i + 1, 0.62, 0.006), at(i, 0.62, 0.006)]);
      if (far) continue;
      k.quad(DISC2, [at(i, 0.62, 0.006), at(i + 1, 0.62, 0.006), at(i + 1, 0.56, 0.022), at(i, 0.56, 0.022)]);
      k.quad(i % 2 ? "#9da4a9" : DISC, [at(i, 0.56, 0.022), at(i + 1, 0.56, 0.022), at(i + 1, 0.26, 0.022), at(i, 0.26, 0.022)]);
      k.quad("#5d6368", [at(i, 1, -0.012), at(i + 1, 1, -0.012), at(i + 1, 1, 0), at(i, 1, 0)]);
    }
  };

  /** piece of the line from p to q (middle of the surface): tracks with white wheels between cream pipes · legs = where they stand, 0..1 · turn = from here on nothing stands above the rollers on the inside of the bend (PLAY parts of 0.3 m radius cut the corner) */
  function run(p, q, half, { legs = [0.03, 0.97], tracks = 4, slats = 0, turn = 1 } = {}) {
    const d = q.map((v, i) => v - p[i]);
    const len = Math.hypot(d[0], d[2]);
    const [a, b] = [d[0] / len, d[2] / len];
    const at = (t, v, up) => [p[0] + d[0] * t - b * v, p[1] + d[1] * t + up, p[2] + d[2] * t + a * v];
    if (far) k.quad(TRACK, [at(0, -half, 0), at(0, half, 0), at(1, half, 0), at(1, -half, 0)]);
    else {
      const wheel = (c, v0, v1, t, r) => { for (const e of [-1, 1]) k.quad(c, [at(t + (e * r) / len, v0, -r * 0.9), at(t + (e * r) / len, v1, -r * 0.9), at(t, v1, -0.002), at(t, v0, -0.002)]); };
      const t0 = slats / len;
      for (let i = 0; i < tracks; i++) {
        const v = -half + ((i + 0.5) * 2 * half) / tracks;
        for (const [v0, v1, u0, u1] of [[v - 0.032, v + 0.032, -0.026, -0.026], [v - 0.032, v - 0.032, -0.06, -0.012], [v + 0.032, v + 0.032, -0.06, -0.012]]) k.quad(TRACK, [at(t0, v0, u0), at(1, v0, u0), at(1, v1, u1), at(t0, v1, u1)]);
        for (let t = t0 + 0.035 / len; t < 1 - 0.02 / len; t += 0.07 / len) wheel(WHEEL, v - 0.022, v + 0.022, t, 0.019);
      }
      for (let t = 0.02 / len; t < t0; t += 0.052 / len) wheel(CYAN, -half + 0.02, half - 0.02, t, 0.023);
    }
    for (const e of [-1, 1]) {
      const v = e * (half + 0.025);
      const guide = e < 0 ? turn : 1;
      if (guide) pipe(at(0, v, 0.055), at(guide, v, 0.055));
      pipe(at(0, v, -0.1), at(1, v, -0.1));
      for (const t of legs) {
        const [x, y, z] = at(t, v, -0.1);
        const top = t <= guide ? y + 0.155 : y;
        pipe([x, 0, z], [x, top, z]);
        for (const h of new Set([top, y, 0.3])) joint(x, h, z);
      }
      if (!far) pipe([...at(legs[0], v, 0)].map((c, i) => (i === 1 ? 0.3 : c)), [...at(legs.at(-1), v, 0)].map((c, i) => (i === 1 ? 0.3 : c)));
    }
    for (const t of legs) {
      const [l, r] = [at(t, -half - 0.025, -0.1), at(t, half + 0.025, -0.1)];
      pipe(l, r);
      if (!far) pipe([l[0], 0.3, l[2]], [r[0], 0.3, r[2]]);
    }
  }
  const [W0, W1, W2] = WAY;
  const fall = (W1[1] - W0[1]) / (W1[2] - W0[2]);
  const along = (z) => [W0[0], W0[1] + fall * (z - W0[2]), z];
  const side = (W2[1] - W1[1]) / (W2[0] - W1[0]);
  const across = (x) => [x, W1[1] + side * (x - W1[0]), W2[2]];
  run([151.97, 0.71, -20.56], [151.97, 0.68, -19.62], 0.33, { legs: [0.05, 0.95] }); // parts of the slide wait here for the press
  run(along(-19.56), along(-17.74), 0.33, { legs: [0.02, 0.5, 0.97], turn: 0.5 });
  run(across(151.5), across(152.92), 0.33, { turn: 0, legs: [0.02, 0.93], slats: 0.62 });
  const [a, c] = [across(151.49), 0.355];
  pipe([a[0], a[1] + 0.055, a[2] - c], [a[0], a[1] + 0.055, a[2] + c]); // outside of the bend
  for (const z of [-20.28, -19.86]) disc([151.97, 0.72 + (z + 20.56) * -0.03, z], 0.19);
  if (!far) for (let i = 0; i < 6; i++) k.box(i % 2 ? SHEET : RED, 151.42 + i * 0.05, 151.47 + i * 0.05, 0.84, 0.876, -20.62, -20.584); // barrier pipe at the slide
  if (!far) for (const y of [0.63, 0.85]) joint(151.42, y, -20.6);
  pipe([151.42, 0, -20.6], [151.42, 0.86, -20.6]);

  // where the line ends + empty ones waiting on the left
  steelBin(k, far, BIN.x, BIN.z);
  steelBin(k, far, 150.25, -16.95);
  steelBin(k, far, 150.08, -17.97);
  steelBin(k, far, 149.95, -19, { casters: false });

  /** sheet of paper on a board: frame, title line, print · kind = table, bars, photos */
  const paper = (m, u0, u1, y0, y1, w, kind) => {
    card(SHEET, m, u0, u1, y0, y1, w);
    if (far) return;
    const [l, h] = [u1 - u0, y1 - y0];
    card("#5f7fb0", m, u0 + l * 0.2, u1 - l * 0.2, y1 - h * 0.11, y1 - h * 0.06, w + 0.003);
    if (kind === 1) for (const a of [0.12, 0.52]) for (const b of [0.1, 0.46]) card(a + b > 0.7 ? "#8d6a4e" : "#56626c", m, u0 + l * a, u0 + l * (a + 0.34), y0 + h * b, y0 + h * (b + 0.3), w + 0.003);
    else if (kind === 2) for (let i = 0; i < 6; i++) card(i % 3 ? "#4f86c9" : "#d2503f", m, u0 + l * (0.12 + i * 0.13), u0 + l * (0.2 + i * 0.13), y0 + h * 0.12, y0 + h * (0.3 + ((i * 7) % 5) * 0.1), w + 0.003);
    else for (let i = 0; i < 6; i++) card(i ? PRINT : "#c9474a", m, u0 + l * 0.08, u1 - l * (0.08 + ((i * 3) % 4) * 0.06), y1 - h * (0.26 + i * 0.11), y1 - h * (0.225 + i * 0.11), w + 0.003);
  };

  // Q-POINT board at the corner of the line
  const q = front(151.2, -18.02);
  solid(BLUE, q, -0.22, 0.22, 0.66, 1.24, -0.008, 0.008);
  card(SHEET, q, -0.19, 0.19, 0.93, 1.21, 0.012);
  if (!far) {
    card("#14171b", q, -0.19, 0.19, 1.165, 1.21, 0.015);
    write(YELLOW, q, "Q-POINT", 0.028, -0.05, 1.175, 0.018);
    card(RED, q, 0.06, 0.18, 1.17, 1.205, 0.018);
    for (const [u, y, c] of [[-0.13, 1.05, "#3f474f"], [0, 1.05, "#59636b"], [0.12, 1.05, "#3d6ea8"], [-0.13, 0.95, "#6a7279"], [0, 0.95, "#a5502f"], [0.12, 0.95, "#48525b"]]) card(c, q, u - 0.05, u + 0.05, y, y + 0.08, 0.015);
    for (const u of [-0.13, 0, 0.12]) card(RED, q, u - 0.05, u + 0.05, 1.035, 1.044, 0.015);
  }
  for (const y of [0.74, 0.9]) pipe([151.41, y, -18.0], [151.54, y, -18.0]);

  // NC / NG stand: yellow box on the step behind, dark red one in front
  const [nx, nz] = [151.95, -16.68];
  const open = (c, dark, x0, x1, y0, y1, z0, z1) => {
    solid(c, front(0, 0), x0, x1, y0, y1, z0, z1, "FKLR");
    k.quad(dark, [[x0, y1 - 0.03, z1], [x1, y1 - 0.03, z1], [x1, y1 - 0.03, z0], [x0, y1 - 0.03, z0]]);
    if (far) return;
    for (const [a, b, e, f] of [[x0 - 0.004, x1 + 0.004, z1 - 0.012, z1 + 0.004], [x0 - 0.004, x1 + 0.004, z0 - 0.004, z0 + 0.012], [x0 - 0.004, x0 + 0.012, z0 + 0.012, z1 - 0.012], [x1 - 0.012, x1 + 0.004, z0 + 0.012, z1 - 0.012]]) k.box(dark, a, b, y1 - 0.012, y1 + 0.006, e, f);
  };
  for (const x of [nx - 0.36, nx + 0.36]) {
    tube(GREEN2, x, nz - 0.24, 0, 0.5);
    tube(GREEN2, x, nz, 0.24, 0.5);
    tube(GREEN2, x, nz + 0.24, 0, 0.24);
    for (const [y, z1] of [[0.5, nz + 0.018], [0.24, nz + 0.258]]) k.box(GREEN, x - 0.018, x + 0.018, y - 0.002, y + 0.03, nz - 0.258, z1);
  }
  for (const [y, z] of [[0.5, nz - 0.24], [0.5, nz], [0.24, nz + 0.24], [0.24, nz - 0.24]]) k.box(GREEN, nx - 0.342, nx + 0.342, y, y + 0.028, z - 0.017, z + 0.017);
  open("#c2a21f", "#4a3f1c", nx - 0.35, nx + 0.35, 0.532, 0.73, nz - 0.235, nz - 0.01);
  open("#7a1c26", "#33151a", nx - 0.33, nx + 0.37, 0.272, 0.47, nz + 0.02, nz + 0.225);
  disc([nx + 0.02, 0.8, nz - 0.125], 0.15, [0.98, 0.12, 0.1], [-0.12, 0.66, -0.74]);
  const label = front(nx, nz);
  card(YELLOW, label, -0.1, 0.14, 0.585, 0.71, -0.004);
  card(SHEET, label, 0.02, 0.17, 0.345, 0.425, 0.231);
  if (!far) {
    write("#16181b", label, "ชิ้นงาน NC", 0.036, 0.02, 0.655, 0, 0.2);
    write("#16181b", label, "NC PART", 0.03, 0.02, 0.6, 0, 0.2);
    write("#16181b", label, "NG PART", 0.02, 0.095, 0.392, 0.234);
    write("#16181b", label, "DAY SHIFT", 0.02, 0.095, 0.36, 0.234);
  }

  // drum under the line
  const [dx, dz, R, D] = [152.5, -18.28, 0.16, far ? 8 : 18];
  const rim = (i, y, r = R) => [dx + r * Math.cos((i * 2 * Math.PI) / D), y, dz + r * Math.sin((i * 2 * Math.PI) / D)];
  for (let i = 0; i < D; i++) {
    for (const [c, y0, y1] of far ? [["#39474c", 0, 0.42]] : [["#1b2226", 0, 0.1], ["#56666a", 0.1, 0.2], ["#1f272b", 0.2, 0.26], ["#56666a", 0.26, 0.42]]) k.quad(c, [rim(i, y0), rim(i + 1, y0), rim(i + 1, y1), rim(i, y1)]);
    k.tri("#16191b", [rim(i, 0.37), rim(i + 1, 0.37), [dx, 0.37, dz]]);
    if (!far) for (const y of [0.4, 0.28, 0.1]) k.quad("#8c989b", [rim(i, y, R + 0.007), rim(i + 1, y, R + 0.007), rim(i + 1, y + 0.016, R + 0.007), rim(i, y + 0.016, R + 0.007)]);
  }
  if (!far) card(SHEET, axes(dx, dz, "+z"), -0.06, 0.05, 0.12, 0.19, R + 0.004);

  /** steel table on four legs · [x0, x1], [z0, z1], height */
  const table = (c, top, [x0, x1], [z0, z1], h, shelf) => {
    k.box(top, x0, x1, h - 0.035, h, z0, z1);
    for (const x of [x0 + 0.03, x1 - 0.03]) for (const z of [z0 + 0.03, z1 - 0.03]) tube(c, x, z, 0, h - 0.035, 0.02);
    for (const z of [z0 + 0.03, z1 - 0.03]) k.box(c, x0 + 0.05, x1 - 0.05, h - 0.075, h - 0.036, z - 0.015, z + 0.015);
    for (const x of [x0 + 0.03, x1 - 0.03]) k.box(c, x - 0.015, x + 0.015, 0.16, 0.19, z0 + 0.05, z1 - 0.05);
    if (shelf) k.box(c, x0 + 0.015, x1 - 0.015, 0.19, 0.205, z0 + 0.015, z1 - 0.015);
  };

  // table with tools beside the bin: tote, checking jig with lamp, tilted grey chutes with yellow tags, red box below
  table(STEEL, DARK, [154.42, 155.44], [-17.66, -17.02], 0.74, true);
  k.box(RED, 154.55, 154.95, 0.208, 0.4, -17.5, -17.16);
  P.stack(154.75, -17.47, 0.742, 1, { w: 0.56, d: 0.34, h: 0.22, tags: false });
  k.box("#2e4f86", 154.56, 154.82, 0.742, 0.8, -17.25, -17.08);
  k.box("#8a959c", 154.6, 154.78, 0.8, 0.83, -17.22, -17.11);
  k.box("#d8642a", 154.96, 155.02, 0.742, 0.82, -17.14, -17.08);
  for (const [i, x] of [155.14, 155.34].entries()) {
    const m = (u, y, w) => [x + u, 0.8 + y + w * 0.42, -17.36 - w];
    k.quad("#78868b", [m(-0.09, 0, -0.26), m(0.09, 0, -0.26), m(0.09, 0, 0.24), m(-0.09, 0, 0.24)]);
    for (const e of [-0.09, 0.09]) k.quad("#8b999d", [m(e, 0, -0.26), m(e, 0, 0.24), m(e, 0.12, 0.24), m(e, 0.12, -0.26)]);
    k.quad("#6b797e", [m(-0.09, 0, -0.26), m(0.09, 0, -0.26), m(0.09, 0.12, -0.26), m(-0.09, 0.12, -0.26)]);
    if (far) continue;
    for (const v of [0.14, -0.04]) k.quad(v > 0 ? YELLOW : i ? "#bcdde0" : YELLOW, [m(-0.093, 0.02, v - 0.06), m(-0.093, 0.02, v + 0.05), m(-0.093, 0.1, v + 0.05), m(-0.093, 0.1, v - 0.06)]);
    k.quad(i ? "#bcdde0" : YELLOW, [m(-0.06, 0.025, -0.263), m(0.06, 0.025, -0.263), m(0.06, 0.1, -0.263), m(-0.06, 0.1, -0.263)]);
    k.quad("#191b1d", [m(-0.07, 0.05, 0.02), m(0.07, 0.05, 0.02), m(0.07, 0.1, 0.2), m(-0.07, 0.1, 0.2)]);
  }

  /** lamp bar with a glowing tube */
  const lamp = (x0, x1, y, z) => {
    k.box("#d5d8d8", x0, x1, y, y + 0.04, z - 0.045, z + 0.045);
    k.box(LIGHT, x0 + 0.04, x1 - 0.04, y - 0.03, y - 0.002, z - 0.018, z + 0.018);
  };
  // over the end of the line: one post at the pipes, one beside the table
  for (const x of [152.72, 154.36]) tube(x < 153 ? PIPE : STEEL, x, -17.86, 0, 1.78);
  lamp(152.74, 154.34, 1.74, -17.86);

  /** square fan in a frame, looks to the north · (x, y) = middle */
  const fan = (x, y, z, s, frame, blade) => {
    const m = front(x, z);
    solid(frame, m, -s, s, y - s, y + s, -0.1, -0.02, "FKLRTD");
    const N = far ? 8 : 20;
    const p = (i, r, w) => [r * Math.cos((i * 2 * Math.PI) / N), y + r * Math.sin((i * 2 * Math.PI) / N), w];
    for (let i = 0; i < N; i++) k.tri("#15171a", [p(i, s * 0.86, -0.016), p(i + 1, s * 0.86, -0.016), [0, y, -0.016]].map((v) => m(...v)));
    if (far) return;
    for (let b = 0; b < 5; b++) { const t = b * 4; k.quad(blade, [p(t, s * 0.16, -0.008), p(t + 0.6, s * 0.78, -0.002), p(t + 2.2, s * 0.74, -0.01), p(t + 1.6, s * 0.16, -0.01)].map((v) => m(...v))); }
    for (const r of [0.84, 0.6, 0.36]) for (let i = 0; i < N; i++) k.quad("#4b5156", [p(i, s * r, 0.02), p(i + 1, s * r, 0.02), p(i + 1, s * (r - 0.025), 0.02), p(i, s * (r - 0.025), 0.02)].map((v) => m(...v)));
    for (let i = 0; i < N; i += 2) k.wire("#4b5156", m(...p(i, s * 0.14, 0.02)), m(...p(i, s * 0.84, 0.02)), 0.003);
    for (let i = 0; i < N; i++) k.tri("#33383c", [p(i, s * 0.14, 0.024), p(i + 1, s * 0.14, 0.024), [0, y, 0.024]].map((v) => m(...v)));
  };
  // fan on a cream post beside the slide, lamp under its arm
  const [fx, fz] = [151.16, -20.05];
  tube(PIPE, fx, fz, 0, 2.32, 0.03);
  k.box(PIPE, fx - 0.09, fx + 0.09, 0, 0.012, fz - 0.09, fz + 0.09);
  k.box(PIPE, 149.8, 152.1, 2.32, 2.37, fz - 0.025, fz + 0.025);
  for (const e of [-1, 1]) { const [a, b] = [[fx + e * 0.03, 1.94], [fx + e * 0.4, 2.32]]; k.quad(PIPE, [[a[0], a[1], fz + 0.015], [a[0], a[1] + 0.06, fz + 0.015], [b[0], b[1], fz + 0.015], [b[0] - e * 0.06, b[1], fz + 0.015]]); }
  for (const x of [150.04, 150.96]) tube(PIPE, x, fz, 2.37, 3.3, 0.022);
  k.box(PIPE, 150.018, 150.982, 3.3, 3.344, fz - 0.022, fz + 0.022);
  fan(150.5, 2.86, fz + 0.14, 0.4, "#555c60", "#6b5f5a");
  lamp(149.85, 150.95, 2.2, fz);
  k.box("#d9d6c8", fx - 0.06, fx + 0.06, 1.28, 1.62, fz + 0.032, fz + 0.11); // switch box on the post
  if (!far) for (const [y, c] of [[1.54, "#2c9c54"], [1.46, RED], [1.38, "#22262a"]]) k.box(c, fx - 0.018, fx + 0.018, y, y + 0.036, fz + 0.11, fz + 0.125);
  // fan on the building column 7D
  for (const y of [2.72, 3.22]) k.box(STEEL, 154.74, 155.13, y, y + 0.04, -17.775, -17.66);
  fan(154.935, 2.99, -17.54, 0.36, "#3b3f43", "#6f7577");

  // fence of the robot cell: name of the zone, production board, white hose on its tray
  const F = -22.44;
  const s = front(149.35, F);
  solid(BLUE, s, -0.27, 0.27, 2.02, 2.24, -0.012, 0.004);
  card(SHEET, s, -0.245, 0.245, 2.045, 2.215, 0.008);
  if (!far) write("#16181b", s, "ZONE : M", 0.08, 0, 2.09, 0.011, 0.44);
  const b = front(149.66, F);
  solid(BLUE, b, -0.58, 0.58, 1.02, 1.74, -0.012, 0.004);
  card(YELLOW, b, -0.3, 0.3, 1.69, 1.73, 0.008);
  if (!far) write("#20242a", b, "PRODUCTION CONTROL BOARD", 0.026, 0, 1.699, 0.011, 0.56);
  for (let i = 0; i < 6; i++) {
    const [u, y] = [-0.56 + (i % 3) * 0.377, i < 3 ? 1.375 : 1.04];
    paper(b, u, u + 0.365, y, y + 0.27, 0.008, [1, 0, 1, 2, 0, 0][i]);
    if (!far) card(YELLOW, b, u + 0.1, u + 0.265, y + 0.28, y + 0.298, 0.008);
  }
  k.box("#79858a", 149, 152.8, 2.3, 2.34, F - 0.1, F + 0.08);
  for (const x of [149.0, 151.4]) tube("#79858a", x + 0.02, F + 0.02, 1.98, 2.3, 0.015);
  const [H, hr] = [far ? 4 : 8, 0.065];
  for (let x = 149, i = 0; x < 152.76; x += far ? 3.8 : 0.05, i++) {
    const r = i % 2 && !far ? hr : hr - 0.009;
    const p = (n, u) => [u, 2.407 + r * Math.sin((n * 2 * Math.PI) / H), F - 0.01 + r * Math.cos((n * 2 * Math.PI) / H)];
    for (let n = 0; n < H; n++) if (far || n < 5 || n === 7) k.quad(i % 2 ? "#eef0ee" : "#c5cac9", [p(n, x), p(n, x + (far ? 3.8 : 0.05)), p(n + 1, x + (far ? 3.8 : 0.05)), p(n + 1, x)]);
  }

  // in front of the fence: green table with yellow boxes, grey one with the tote of rings, stand with pegs
  table(GREEN2, GREEN, [149.12, 150.06], [-22.34, -21.86], 0.78);
  for (const x of [149.18, 149.4, 149.72]) {
    k.box("#dfb91f", x, x + 0.19, 0.782, 0.86, -22.32, -22.14);
    if (!far) card(SHEET, front(x + 0.095, -22.14), -0.07, 0.07, 0.8, 0.83, 0.003);
  }
  table(STEEL, "#8b9599", [150.14, 151.02], [-21.98, -21.44], 0.7);
  P.stack(150.5, -21.7, 0.702, 1, { w: 0.6, d: 0.4, h: 0.22, tags: false, green: true });
  const G = far ? 8 : 24;
  for (let n = 0; n < (far ? 2 : 6); n++) {
    const [cx, lean] = [150.34 + n * (far ? 0.2 : 0.05), 0.25 + n * 0.1];
    const p = (i, r, w) => { const [u, v] = [r * Math.cos((i * 2 * Math.PI) / G), r * Math.sin((i * 2 * Math.PI) / G)]; return [cx + v * Math.sin(lean) + w, 0.96 + v * Math.cos(lean), -21.7 + u]; };
    for (let i = 0; i < G; i++) {
      k.quad(i % 5 ? "#8e9499" : "#c8cdd0", [p(i, 0.18, 0), p(i + 1, 0.18, 0), p(i + 1, 0.18, 0.022), p(i, 0.18, 0.022)]);
      if (!far) k.quad("#5f656a", [p(i, 0.18, 0), p(i + 1, 0.18, 0), p(i + 1, 0.166, 0), p(i, 0.166, 0)]);
    }
  }
  table("#59666b", "#6f7c81", [151.1, 151.46], [-21.9, -21.5], 0.78);
  if (!far) for (const x of [151.16, 151.28, 151.4]) for (const z of [-21.84, -21.56]) k.box(PIPE_END, x - 0.02, x + 0.02, 0.782, 0.84, z - 0.02, z + 0.02);

  // yellow corners on the floor: places of the stand and of the bin
  if (!far) for (const [x0, x1, z0, z1] of [[151.48, 152.42, -17.0, -16.36], [152.86, 154.34, -17.84, -16.76]])
    for (const [x, u] of [[x0, 1], [x1, -1]]) for (const [z, w] of [[z0, 1], [z1, -1]]) {
      const [a, c] = [(p, t) => [x + u * p, 0.031, z + w * t], "#e8d32c"];
      k.quad(c, [a(0, 0), a(0.12, 0), a(0.12, 0.045), a(0, 0.045)]);
      k.quad(c, [a(0, 0.045), a(0.045, 0.045), a(0.045, 0.12), a(0, 0.12)]);
    }
  if (!far) k.dash("#d9742b", [148.95, -21.4], [148.95, -16.4], 0.07, 0.031, 0.14, 0.12); // worn edge of the zone
  return k.out("area_F6_zone_m", true);
}
