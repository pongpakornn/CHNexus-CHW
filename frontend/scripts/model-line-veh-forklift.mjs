// Forklift 10 of the shipping area: HYUNDAI 25L(F)-7 LPG counterbalance truck as in นนท์'s photos (2026-12-19), real 2.5 t sizes
//   3.6 m long with the 1.05 m forks, 1.15 m wide, overhead guard 2.1 m, mast lowered 2.05 m. Yellow body, black guard / mast / skirt,
//   LPG bottle across the back, number 10 on the counterweight and an orange beacon on the guard (the site's own truck).
//   Origin = floor centre of the footprint, forks toward dir. Local axes: u = right looking at the fork tips, y = up, w = forward.
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";

const [YELLOW, BLACK, DARK, TYRE, LPG, WHITE, ORANGE, STEEL, CHAIN, RED] = ["#efcd2b", "#1d1f22", "#2b2f33", "#191a1c", "#c9ced1", "#f2f3f0", "#e8731c", "#6d7478", "#55595d", "#c4262c"];

/** draws into kit k · far = a few hundred triangles for the far view */
export function forklift(k, { x, z, dir = "-z", far = false }) {
  const P = props(k, far);
  const m = P.axes(x, z, dir);
  const face = (c, pts) => P.face(c, m, pts);
  const box = (c, u0, u1, y0, y1, w0, w1, s) => P.solid(c, m, u0, u1, y0, y1, w0, w1, s);
  const pipe = (c, a, b, r = 0.03) => P.pipe(m(...a), m(...b), r, c);
  const seg = far ? 6 : 16;

  /** solid of revolution around axis a (unit, local) from o: prof = [[t along a, radius], ...], radius 0 closes an end */
  const lathe = (c, o, a, prof, n = seg) => {
    const h = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e = [a[1] * h[2] - a[2] * h[1], a[2] * h[0] - a[0] * h[2], a[0] * h[1] - a[1] * h[0]];
    const l = Math.hypot(...e);
    const e1 = e.map((v) => v / l);
    const e2 = [a[1] * e1[2] - a[2] * e1[1], a[2] * e1[0] - a[0] * e1[2], a[0] * e1[1] - a[1] * e1[0]];
    const at = ([t, r], i) => { const q = (i * 2 * Math.PI) / n; return o.map((v, j) => v + a[j] * t + r * (Math.cos(q) * e1[j] + Math.sin(q) * e2[j])); };
    for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < n; i++) face(c, [at(prof[j], i), at(prof[j], i + 1), at(prof[j + 1], i + 1), at(prof[j + 1], i)]);
  };
  /** rounded rectangle seen from above (ccw in u, w): back corners rb, front corners rf */
  const rr = (u0, u1, w0, w1, rb, rf, d = 0) => {
    const cs = far ? 1 : 4;
    const [a, b] = [Math.max(0, rb - d), Math.max(0, rf - d)];
    return [[u1 - d - b, w1 - d - b, b, 0], [u0 + d + b, w1 - d - b, b, 1], [u0 + d + a, w0 + d + a, a, 2], [u1 - d - a, w0 + d + a, a, 3]]
      .flatMap(([cu, cw, r, q]) => Array.from({ length: cs + 1 }, (_, i) => { const t = ((q + i / cs) * Math.PI) / 2; return [cu + r * Math.cos(t), cw + r * Math.sin(t)]; }));
  };
  /** rounded body: outlines [y, [[u, w], ...]] of one point count from the bottom up, closed on top */
  const loft = (c, layers, top = true) => {
    for (let j = 0; j + 1 < layers.length; j++) {
      const [[y0, A], [y1, B]] = [layers[j], layers[j + 1]];
      A.forEach((p, i) => { const q = (i + 1) % A.length; face(c, [[p[0], y0, p[1]], [B[i][0], y1, B[i][1]], [B[q][0], y1, B[q][1]], [A[q][0], y0, A[q][1]]]); });
    }
    if (!top) return;
    const [y, T] = layers.at(-1);
    const [cu, cw] = [0, 1].map((i) => T.reduce((s, p) => s + p[i], 0) / T.length);
    T.forEach((p, i) => { const q = T[(i + 1) % T.length]; face(c, [[cu, y, cw], [q[0], y, q[1]], [p[0], y, p[1]]]); });
  };
  /** text on a face: map(a, b) turns the letter plane (a right, b up) into local (u, y, w) */
  const text = (c, str, size, map) => letters(str, size).forEach((t) => face(c, t.map(([a, b]) => map(a, b))));

  // ---- wheels: big solid drive tyres in front, small steer tyres under the counterweight, black rims
  const [wF, rF, wR, rR] = [0.18, 0.355, -1.42, 0.24];
  const wheel = (s, w, R, W, uIn) => {
    const o = [s * uIn, R, w];
    const a = [s, 0, 0];
    if (far) return lathe(TYRE, o, a, [[0, R], [W, R], [W, 0]]);
    lathe(TYRE, o, a, [[0.01, 0], [0.01, 0.62 * R], [0, 0.78 * R], [0, 0.92 * R], [0.1 * W, R], [0.9 * W, R], [W, 0.92 * R], [W, 0.78 * R], [W - 0.01, 0.64 * R]]);
    lathe(DARK, o, a, [[W - 0.01, 0.64 * R], [W - 0.04, 0.6 * R], [W - 0.07, 0.3 * R], [W - 0.05, 0.24 * R]]);
    lathe(STEEL, o, a, [[W - 0.05, 0.24 * R], [W - 0.04, 0.12 * R], [W - 0.04, 0]], 8);
  };
  for (const s of [-1, 1]) {
    wheel(s, wF, rF, 0.22, 0.35);
    wheel(s, wR, rR, 0.17, 0.315);
  }

  // ---- counterweight: rounded yellow block, black skirt round the back, red tail lamps
  const CW = (d) => rr(-0.575, 0.575, -1.8, -1.02, 0.3, 0.03, d);
  if (far) loft(YELLOW, [[0.22, CW(0)], [1.02, CW(0)], [1.14, CW(0.08)]]);
  else {
    loft(YELLOW, [[0.5, CW(0)], [1.02, CW(0)], [1.1, CW(0.03)], [1.14, CW(0.09)]]);
    const back = CW(0.01).map(([u, w]) => [u, Math.min(w, -1.68)]); // the part of the outline behind the steer tyres
    loft(BLACK, [[0.2, back], [0.5, back]], true);
    for (const s of [-1, 1]) box(RED, s * 0.27 - 0.03, s * 0.27 + 0.03, 0.9, 0.97, -1.81, -1.79);
  }

  // ---- body under the seat (engine hood), black frame, operator floor, dash cowl, fenders over the drive tyres
  const HOOD = (d) => rr(-0.55, 0.55, -1.04, -0.17, 0.02, 0.06, d);
  if (far) box(YELLOW, -0.55, 0.55, 0.38, 0.99, -1.04, -0.17, "FKLRT");
  else loft(YELLOW, [[0.38, HOOD(0)], [0.92, HOOD(0)], [0.99, HOOD(0.06)]]);
  box(BLACK, -0.5, 0.5, 0.16, 0.38, -1.1, -0.17, "FKLRD");
  box(BLACK, -0.34, 0.34, 0.16, 0.52, -0.17, 0.58, "FKLRT"); // floor + front axle housing
  const COWL = (d) => rr(-0.33, 0.33, 0.26, 0.55, 0.05, 0.04, d);
  if (far) box(YELLOW, -0.33, 0.33, 0.52, 1.0, 0.26, 0.55, "FKLRT");
  else loft(YELLOW, [[0.52, COWL(0)], [0.98, rr(-0.32, 0.32, 0.3, 0.52, 0.05, 0.04)], [1.03, rr(-0.32, 0.32, 0.3, 0.52, 0.05, 0.04, 0.05)]]);
  for (const s of [-1, 1]) {
    const [u0, u1] = s > 0 ? [0.34, 0.585] : [-0.585, -0.34];
    const n = far ? 3 : 8;
    const at = (r, i) => { const t = 0.2 + ((Math.PI - 0.4) * i) / n; return [wF + r * Math.cos(t), rF + r * Math.sin(t)]; };
    for (let i = 0; i < n; i++) {
      const [A, B] = [at(0.41, i), at(0.41, i + 1)];
      face(YELLOW, [[u0, A[1], A[0]], [u1, A[1], A[0]], [u1, B[1], B[0]], [u0, B[1], B[0]]]);
      if (!far) { const [a, b] = [at(0.38, i), at(0.38, i + 1)]; face(YELLOW, [[s * 0.585, A[1], A[0]], [s * 0.585, B[1], B[0]], [s * 0.585, b[1], b[0]], [s * 0.585, a[1], a[0]]]); }
    }
  }
  if (!far) {
    box(BLACK, -0.3, 0.3, 1.03, 1.035, 0.31, 0.43, "T"); // instrument panel
    for (const [i, u] of [0.12, 0.18, 0.24].entries()) { pipe(BLACK, [u, 1.0, 0.47], [u, 1.2, 0.44 - i * 0.01], 0.008); box(BLACK, u - 0.018, u + 0.018, 1.19, 1.24, 0.42, 0.46); } // lift / tilt / attachment levers
    box(DARK, 0.551, 0.556, 0.42, 0.62, -0.95, -0.3, "R"); // side hood vent
    box(DARK, -0.556, -0.551, 0.42, 0.62, -0.95, -0.3, "L");
  }

  // ---- seat (black high back), steering column + wheel tilted to the driver
  if (far) { box(BLACK, -0.24, 0.24, 0.99, 1.1, -0.82, -0.36, "FLRT"); box(BLACK, -0.25, 0.25, 1.1, 1.62, -0.88, -0.74, "FKLRT"); }
  else {
    const S = (d) => rr(-0.24, 0.24, -0.82, -0.36, 0.05, 0.08, d);
    loft(BLACK, [[0.99, S(0)], [1.08, S(0)], [1.12, S(0.04)]]);
    loft(BLACK, [[1.08, rr(-0.25, 0.25, -0.9, -0.76, 0.04, 0.04)], [1.4, rr(-0.26, 0.26, -0.9, -0.74, 0.05, 0.05)], [1.58, rr(-0.23, 0.23, -0.9, -0.76, 0.05, 0.05)], [1.65, rr(-0.18, 0.18, -0.89, -0.78, 0.04, 0.04)]]);
    box(DARK, -0.3, -0.25, 1.05, 1.28, -0.78, -0.5, "FKLRT"); // hip restraint
    const c = [0, 1.24, 0.13];
    pipe(BLACK, [0, 0.98, 0.33], c, 0.03);
    const e2 = [0, -0.6, -0.8];
    const rim = (t) => [0, 1, 2].map((j) => c[j] + 0.17 * (Math.cos(t) * [1, 0, 0][j] + Math.sin(t) * e2[j]));
    for (let i = 0; i < 12; i++) pipe(BLACK, rim((i * Math.PI) / 6), rim(((i + 1) * Math.PI) / 6), 0.016);
    for (const t of [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6]) pipe(BLACK, c, rim(t), 0.01);
    pipe(BLACK, rim(-Math.PI / 4), rim(-Math.PI / 4).map((v, j) => v + [0, 0.05, -0.02][j]), 0.015); // spinner knob
  }

  // ---- LPG bottle across the back on its black cradle, valve on the right end
  {
    const o = [-0.39, 1.36, -1.2];
    const R = 0.155;
    lathe(LPG, o, [1, 0, 0], far ? [[0, 0], [0.04, R], [0.74, R], [0.78, 0]] : [[0, 0], [0.02, 0.08], [0.06, 0.135], [0.1, R], [0.68, R], [0.72, 0.135], [0.76, 0.08], [0.78, 0]]);
    box(BLACK, -0.32, 0.32, 1.14, 1.22, -1.34, -1.06, "FKLRT");
    if (!far) {
      for (const t of [0.17, 0.6]) lathe(BLACK, [o[0] + t, o[1], o[2]], [1, 0, 0], [[0, R + 0.006], [0.04, R + 0.006]]);
      pipe(STEEL, [0.39, 1.36, -1.2], [0.47, 1.36, -1.2], 0.025);
      lathe(STEEL, [0.47, 1.36, -1.2], [1, 0, 0], [[0, 0.05], [0.01, 0.05], [0.01, 0]], 10); // hand wheel of the valve
      pipe(BLACK, [0.45, 1.33, -1.2], [0.45, 1.0, -1.0], 0.012); // gas hose to the engine
    }
  }

  // ---- overhead guard: black round tubes, front posts leaning back, roof slats across, work lamps front, beacon on the back
  const R = far ? 0.03 : 0.032;
  for (const s of [-1, 1]) {
    const u = s * 0.5;
    if (far) { pipe(BLACK, [u, 1.12, -1.0], [u, 2.07, -1.0], R); pipe(BLACK, [u, 2.07, 0.17], [u, 0.76, 0.47], R); continue; }
    pipe(BLACK, [u, 1.12, -1.0], [u, 2.03, -1.0], R);
    pipe(BLACK, [u, 2.03, -1.0], [u, 2.1, -0.93], R);
    pipe(BLACK, [u, 2.1, -0.93], [u, 2.1, 0.12], R);
    pipe(BLACK, [u, 2.1, 0.12], [u, 2.04, 0.2], R);
    pipe(BLACK, [u, 2.04, 0.2], [u, 0.76, 0.47], R);
    {
      box(BLACK, u - 0.05, u + 0.05, 0.72, 0.78, 0.4, 0.52); // post foot
      box(BLACK, u - 0.06, u + 0.06, 1.08, 1.14, -1.06, -0.94);
      lathe(BLACK, [s * 0.42, 2.19, 0.06], [0, 0, 1], [[0, 0], [0, 0.04], [0.06, 0.055], [0.08, 0.055]], 10); // work lamp
      lathe(WHITE, [s * 0.42, 2.19, 0.06], [0, 0, 1], [[0.08, 0.05], [0.081, 0]], 10);
      box(BLACK, s * 0.42 - 0.015, s * 0.42 + 0.015, 2.12, 2.15, 0.06, 0.12);
      box(ORANGE, u - 0.025, u + 0.025, 1.9, 1.96, 0.24, 0.27); // turn signal
    }
  }
  if (far) box(BLACK, -0.53, 0.53, 2.07, 2.13, -1.03, 0.17, "FKLRTD");
  else {
    pipe(BLACK, [-0.5, 2.1, 0.12], [0.5, 2.1, 0.12], R);
    pipe(BLACK, [-0.5, 2.1, -0.93], [0.5, 2.1, -0.93], R);
    for (let i = 0; i < 7; i++) { const w = -0.8 + i * 0.14; box(BLACK, -0.48, 0.48, 2.085, 2.115, w - 0.025, w + 0.025, "FKTD"); }
    pipe(BLACK, [-0.5, 1.45, 0.34], [-0.42, 1.0, 0.43], 0.015); // grab handle on the entry side
    lathe(BLACK, [0.5, 1.95, -1.04], [0, 0, -1], [[0, 0], [0, 0.04], [0.06, 0.05], [0.08, 0.05]], 10); // rear work lamp
    lathe(WHITE, [0.5, 1.95, -1.04], [0, 0, -1], [[0.08, 0.045], [0.081, 0]], 10);
  }
  // rotating beacon (the site's unit)
  if (!far) lathe(BLACK, [-0.3, 2.12, -0.93], [0, 1, 0], [[0, 0.05], [0.04, 0.05], [0.04, 0]], 10);
  lathe(ORANGE, [-0.3, 2.16, -0.93], [0, 1, 0], far ? [[0, 0.05], [0.1, 0]] : [[0, 0.055], [0.07, 0.05], [0.1, 0.035], [0.115, 0]], far ? 4 : 10);

  // ---- 2-stage mast: outer channels, inner channels, tie bars, lift cylinders, chains, hoses, tilt cylinders
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [0.29, 0.38] : [-0.38, -0.29];
    if (far) { box(BLACK, a, b, 0.06, 2.0, 0.56, 0.7, "FKLRT"); continue; }
    box(BLACK, a, b, 0.06, 2.0, 0.56, 0.58, "FKLRTD");
    box(BLACK, a, b, 0.06, 2.0, 0.68, 0.7, "FKLRTD");
    box(BLACK, s > 0 ? 0.36 : -0.38, s > 0 ? 0.38 : -0.36, 0.06, 2.0, 0.58, 0.68, "LRT");
    box(DARK, s > 0 ? 0.3 : -0.355, s > 0 ? 0.355 : -0.3, 0.1, 2.04, 0.585, 0.675, "FKLRT"); // inner channel
    pipe(BLACK, [s * 0.22, 0.1, 0.53], [s * 0.22, 1.72, 0.53], 0.038); // lift cylinder
    pipe(STEEL, [s * 0.22, 1.72, 0.53], [s * 0.22, 1.98, 0.53], 0.022);
    lathe(DARK, [s * 0.11, 2.02, 0.655], [1, 0, 0], [[0, 0], [0, 0.055], [0.05, 0.055], [0.05, 0]], 10); // chain sheave
    box(CHAIN, s * 0.135 - 0.018, s * 0.135 + 0.018, 0.6, 2.02, 0.705, 0.717, "FLR"); // chain, front run
    box(CHAIN, s * 0.135 - 0.018, s * 0.135 + 0.018, 1.62, 2.02, 0.595, 0.607, "KLR");
    pipe(BLACK, [s * 0.06, 0.5, 0.45], [s * 0.06, 1.98, 0.69], 0.013); // hoses up the mast
    pipe(BLACK, [s * 0.06, 1.98, 0.69], [s * 0.04, 0.95, 0.72], 0.013);
    box(BLACK, s > 0 ? 0.38 : -0.46, s > 0 ? 0.46 : -0.38, 0.88, 1.0, 0.53, 0.6); // tilt cylinder bracket
    pipe(BLACK, [s * 0.42, 0.8, 0.2], [s * 0.42, 0.94, 0.56], 0.035); // tilt cylinder
    pipe(STEEL, [s * 0.42, 0.88, 0.42], [s * 0.42, 0.94, 0.56], 0.02);
  }
  box(BLACK, -0.36, 0.36, 1.9, 1.99, 0.58, 0.68, "FKTD"); // outer top tie bar
  box(BLACK, -0.3, 0.3, 1.98, 2.06, 0.6, 0.67, "FKTD"); // inner top bar
  box(BLACK, -0.36, 0.36, 0.06, 0.14, 0.53, 0.58, "KTD");
  if (!far) {
    box(BLACK, -0.36, 0.36, 1.05, 1.12, 0.53, 0.58, "KTD");
    text(WHITE, "HYUNDAI", 0.07, (a, b) => [0.37 - b, 1.3 + a, 0.702]); // up the right channel, read from the side
  }

  // ---- fork carriage, load backrest, forks (tapered blades)
  box(BLACK, -0.52, 0.52, 0.1, 0.24, 0.71, 0.77, "FKLRTD");
  box(BLACK, -0.52, 0.52, 0.46, 0.6, 0.71, 0.77, "FKLRTD");
  if (far) box(BLACK, -0.52, 0.52, 0.6, 1.22, 0.74, 0.76, "FK");
  else {
    for (const s of [-1, 1]) box(BLACK, s * 0.21 - 0.02, s * 0.21 + 0.02, 0.1, 0.6, 0.7, 0.75, "LR");
    for (const u of [-0.5, -0.32, -0.12, 0.12, 0.32, 0.5]) box(BLACK, u - 0.015, u + 0.015, 0.6, 1.22, 0.74, 0.765, "FKLR");
    box(BLACK, -0.52, 0.52, 1.19, 1.24, 0.74, 0.765, "FKLRTD");
    box(BLACK, -0.52, 0.52, 0.88, 0.91, 0.745, 0.76, "FKTD");
  }
  const blade = [[0.77, 0], [1.79, 0], [1.8, 0.012], [1.72, 0.028], [0.82, 0.05], [0.77, 0.05]];
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * 0.29 - 0.05, s * 0.29 + 0.05];
    box(BLACK, u0, u1, 0.0, 0.62, 0.77, 0.82, "FKLRT");
    box(BLACK, u0, u1, 0.55, 0.62, 0.74, 0.77, "KLRT");
    blade.forEach(([w, y], i) => { const [w2, y2] = blade[(i + 1) % blade.length]; face(BLACK, [[u0, y, w], [u1, y, w], [u1, y2, w2], [u0, y2, w2]]); });
    if (!far) for (const u of [u0, u1]) for (let i = 1; i < blade.length - 1; i++) face(BLACK, [[u, blade[0][1], blade[0][0]], [u, blade[i][1], blade[i][0]], [u, blade[i + 1][1], blade[i + 1][0]]]);
  }

  // ---- number 10 on both sides and the back of the counterweight, 25LF-7 badge under the seat
  if (!far) {
    text(BLACK, "10", 0.22, (a, b) => [0.577, 0.66 + b, -1.3 - a]);
    text(BLACK, "10", 0.22, (a, b) => [-0.577, 0.66 + b, -1.3 + a]);
    text(BLACK, "10", 0.2, (a, b) => [-a, 0.6 + b, -1.802]);
    for (const s of [-1, 1]) {
      box(BLACK, s * 0.551, s * 0.555, 0.7, 0.8, -1.0, -0.66, s > 0 ? "R" : "L");
      text(WHITE, "25LF-7", 0.055, (a, b) => [s * 0.557, 0.725 + b, -0.83 - s * a]);
    }
  }
}
