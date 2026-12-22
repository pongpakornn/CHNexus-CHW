// Props of STORE-OUTS (F4, beside the TPS building): totes, pallets, roller lanes, kanban post, signs, pipes, pallet truck · drawn from นนท์'s photos (2026-12-17)
//   Every prop draws in its own axes: u = to the right as one looks at its front, y = up, w = out of the front towards the viewer.
import { letters } from "./model-line-equip.mjs";

const N = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] };
const TOTE = ["#1b1d20", "#1f2124", "#191b1f", "#222428"];
/** green totes of the press lines: shades of the body, rim, ribs, inside */
const GREEN = [["#134a3c", "#17513f", "#11443a", "#164c42"], "#1f6350", "#1a5847", "#0c2f27"];
const [LIP, RIB, INSIDE, STENCIL] = ["#33363b", "#292c30", "#0f1012", "#dcdcd4"];
const DARK = [TOTE, LIP, RIB, INSIDE];
const [PINK, SKY, PAPER, ORANGE, HOLDER] = ["#eda3c4", "#9fd3e0", "#eef0ee", "#e8611f", "#96948a"];
const [CREAM, JOINT, BLUE, YELLOW, STEEL, ROLL] = ["#e9e0c4", "#1d1f22", "#2466c8", "#f2e03a", "#6d7478", "#dfe2e4"];
const DAYS = ["#f0dc3c", "#ea9ac4", "#4fa98a", "#ee9a52", "#3f9fcb", "#a295cf"];
/** stencil letters of the totes: strokes [u0, y0, u1, y1] or four corners in a 1 x 1 cell · a quarter of the triangles of letters() and the same cut as the painted ones */
const [S, B] = [0.27, 0.15];
const [TOP, MID, LOW, L, R] = [[0, 1 - B, 1, 1], [0, 0.43, 1, 0.57], [0, 0, 1, B], [0, 0, S, 1], [1 - S, 0, 1, 1]];
const GLYPH = {
  A: [L, R, TOP, MID], B: [L, [0, 1 - B, 0.8, 1], [0, 0.43, 0.8, 0.57], [0, 0, 0.8, B], [1 - S, 0.1, 1, 0.43], [1 - S, 0.57, 1, 0.9]], C: [L, TOP, LOW], D: [L, TOP, LOW, [1 - S, 0.08, 1, 0.92]], E: [L, TOP, MID, LOW], F: [L, TOP, MID],
  G: [L, TOP, LOW, [1 - S, 0, 1, 0.5], [0.5, 0.38, 1, 0.5]], H: [L, R, MID], I: [[0.36, 0, 0.64, 1]], 1: [[0.36, 0, 0.64, 1]], J: [R, LOW, [0, 0, S, 0.35]], K: [L, [0.2, 0.45, 0.45, 0.6, 1, 1, 0.68, 1], [0.2, 0.55, 0.68, 0, 1, 0, 0.45, 0.6]],
  L: [L, LOW], M: [L, R, [0, 1, 0.38, 0.35, 0.62, 0.35, 0.3, 1], [0.7, 1, 0.38, 0.35, 0.62, 0.35, 1, 1]], N: [L, R, [0, 1, 0.7, 0, 1, 0, 0.3, 1]], O: [L, R, TOP, LOW], 0: [L, R, TOP, LOW], P: [L, TOP, MID, [1 - S, 0.45, 1, 1]],
  R: [L, TOP, MID, [1 - S, 0.45, 1, 1], [0.35, 0.5, 0.7, 0, 1, 0, 0.65, 0.5]], S: [TOP, MID, LOW, [0, 0.43, S, 1], [1 - S, 0, 1, 0.57]], T: [TOP, [0.36, 0, 0.64, 1]], U: [L, R, LOW], V: [[0, 1, 0.36, 0, 0.64, 0, 0.27, 1], [0.73, 1, 0.36, 0, 0.64, 0, 1, 1]], Y: [[0.36, 0, 0.64, 0.5], [0, 1, 0.36, 0.4, 0.64, 0.4, 0.27, 1], [0.73, 1, 0.36, 0.4, 0.64, 0.4, 1, 1]],
  "-": [[0.1, 0.45, 0.9, 0.55], [0, 0.5, 0.35, 0.34, 0.35, 0.66, 0, 0.5], [1, 0.5, 0.65, 0.66, 0.65, 0.34, 1, 0.5]], _: [[0.15, 0.43, 0.85, 0.57]], " ": [],
};
const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return s - Math.floor(s); };

export function props(k, far) {
  /** local axes at (x, z) with the front to dir: (u, y, w) -> plant */
  const axes = (x, z, dir, y0 = 0) => { const [a, b] = N[dir]; return (u, y, w) => [x + u * b + w * a, y0 + y, z - u * a + w * b]; };
  const face = (c, m, pts) => (pts.length === 3 ? k.tri : k.quad)(c, pts.map((p) => m(...p)));
  /** flat rectangle on a front */
  const card = (c, m, u0, u1, y0, y1, w, tilt = 0) => face(c, m, [[u0, y0 - tilt, w], [u1, y0 + tilt, w], [u1, y1 + tilt, w], [u0, y1 - tilt, w]]);
  const flat = (c, m, u0, u1, y, w0, w1) => face(c, m, [[u0, y, w1], [u1, y, w1], [u1, y, w0], [u0, y, w0]]);
  /** box with only the sides that can be seen: Front bacK Left Right Top Down */
  const solid = (c, m, u0, u1, y0, y1, w0, w1, sides = "FKLRTD") => {
    const v = { F: [[u0, y0, w1], [u1, y0, w1], [u1, y1, w1], [u0, y1, w1]], K: [[u1, y0, w0], [u0, y0, w0], [u0, y1, w0], [u1, y1, w0]], L: [[u0, y0, w0], [u0, y0, w1], [u0, y1, w1], [u0, y1, w0]], R: [[u1, y0, w1], [u1, y0, w0], [u1, y1, w0], [u1, y1, w1]], T: [[u0, y1, w1], [u1, y1, w1], [u1, y1, w0], [u0, y1, w0]], D: [[u0, y0, w0], [u1, y0, w0], [u1, y0, w1], [u0, y0, w1]] };
    for (const s of sides) face(c, m, v[s]);
  };
  const write = (c, m, str, size, u, y, w, width) => letters(str, size, width).forEach((t) => face(c, m, t.map(([a, b]) => [u + a, y + b, w])));
  const stencil = (c, m, name, size, y, w, width) => {
    const str = name.startsWith("CHR-") ? name : name.replaceAll("-", "_"); // the arrow between the names is only on the CHR totes
    if ([...str].some((ch) => !GLYPH[ch])) return write(c, m, name, size, 0, y, w, width);
    const s = Math.min(size, width / (str.length * 0.54));
    const from = (-(str.length * 0.54 - 0.1) * s) / 2;
    [...str].forEach((ch, i) => GLYPH[ch].forEach((g) => {
      const q = g.length === 4 ? [g[0], g[1], g[2], g[1], g[2], g[3], g[0], g[3]] : g;
      face(c, m, [0, 2, 4, 6].map((n) => [from + (i * 0.54 + q[n] * 0.44) * s, y + q[n + 1] * s, w]));
    }));
  };

  function pipe(a, b, r = 0.02, color = CREAM) {
    if (far) return k.wire(color, a, b, r);
    const d = b.map((v, i) => v - a[i]);
    const l = Math.hypot(...d);
    const t = d.map((v) => v / l);
    const n = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const p = cross(t, n);
    const e = p.map((v) => v / Math.hypot(...p));
    const f = cross(t, e);
    const at = (o, i) => o.map((v, j) => v + r * (e[j] * Math.cos((i * Math.PI) / 3) + f[j] * Math.sin((i * Math.PI) / 3)));
    for (let i = 0; i < 6; i++) k.quad(color, [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)]);
  }
  const joint = (x, y, z) => !far && k.box(JOINT, x - 0.028, x + 0.028, y - 0.035, y + 0.035, z - 0.028, z + 0.028);

  function stack(x, z, y, n, { along = "x", w = 0.6, d = 0.4, h = 0.245, names = [], tags = true, fill = "", white = [], face: front = "+x", green = [], cards = "" } = {}) {
    const tone = (i) => (green === true || green[i] ? GREEN : DARK); // green = true (all) or one flag per tote from the bottom
    const top = y + n * h;
    const [hx, hz] = along === "x" ? [w / 2, d / 2] : [d / 2, w / 2];
    if (far) {
      for (let i = 0, j; i < n; i = j) {
        for (j = i + 1; j < n && tone(j) === tone(i); ) j++; // totes of one colour = one box
        solid(tone(i)[0][1], axes(x, z, "+z"), -hx, hx, y + i * h, y + j * h, -hz, hz, "FKLR");
      }
      flat(fill === "paper" ? "#c9c2b8" : fill === "parts" ? "#6b7074" : tone(n - 1)[3], axes(x, z, "+z"), -hx, hx, top, -hz, hz);
      return top;
    }
    const sides = Object.entries(N).map(([dir, [a]]) => ({ dir, m: axes(x, z, dir), half: a ? hz : hx, out: a ? hx : hz, long: (along === "x") !== !!a, named: !!a === !!N[front][0] }));
    /** ring around the tote: outer faces + the ledge on top */
    const lip = (c, y0, y1, deep) => sides.forEach(({ m, half, out }) => {
      card(c, m, -half, half, y0, y1, out);
      face(c, m, [[-half, y1, out], [half, y1, out], [half - deep, y1, out - deep], [-half + deep, y1, out - deep]]);
    });
    for (let i = 0; i < n; i++) {
      const b = y + i * h;
      const rnd = (q) => noise(x, z, b, q);
      const [bodies, rim, rib] = tone(i);
      const body = bodies[Math.floor(rnd(1) * 4)];
      lip(rim, b + h - 0.024, b + h - 0.004, 0.026);
      lip(rib, b + h - 0.05, b + h - 0.036, 0.02);
      for (const { m, half, out, long, named } of sides) {
        const skin = out - 0.02;
        card(body, m, -half + 0.02, half - 0.02, b - 0.004, b + h - 0.02, skin);
        for (const u of long ? [-half + 0.035, -half / 3, half / 3, half - 0.035] : [-half + 0.035, half - 0.035]) solid(rib, m, u - 0.009, u + 0.009, b, b + h - 0.05, skin, out - 0.007, "FLR");
        if (named && names[i]) {
          const plate = white.includes(i);
          const fit = long ? (half * 2) / 3 - 0.034 : half * 1.15; // long side: between the two middle ribs
          if (plate) card(PAPER, m, -fit / 2 - 0.004, fit / 2 + 0.004, b + 0.078, b + 0.14, skin + 0.004);
          if (plate) write("#16181b", m, names[i], 0.034, 0, b + 0.096, skin + 0.007, fit - 0.01);
          else stencil(STENCIL, m, names[i], 0.062, b + (long ? 0.08 : 0.108), skin + 0.004, fit);
        }
        if (!tags || long) continue;
        if (cards === "sky") {
          // press lines: wide blue part card behind the metal clip, label at the right
          const q = half * 0.62;
          card("#93b8b4", m, -q, q * 0.45, b + 0.045, b + h - 0.085, skin + 0.004, 0.003);
          card(HOLDER, m, -q * 0.8, q * 0.25, b + 0.03, b + 0.05, skin + 0.007);
          for (const u of [-q * 0.8, q * 0.25 - 0.02]) card(HOLDER, m, u, u + 0.02, b + 0.05, b + h * 0.45, skin + 0.007);
          card("#4b6f6c", m, -q * 0.85, -q * 0.5, b + 0.07, b + h - 0.1, skin + 0.007);
          card(SKY, m, q * 0.72, q * 1.2, b + 0.06 + rnd(9) * 0.012, b + 0.11 + rnd(9) * 0.012, skin + 0.006, (rnd(3) - 0.5) * 0.012);
          continue;
        }
        if (cards === "yellow") {
          if (rnd(5) > 0.2) card("#e6dd77", m, half * 0.3, half * 0.5, b + 0.05, b + 0.1, skin + 0.006, (rnd(3) - 0.5) * 0.03);
          card(HOLDER, m, -half * 0.5, half * 0.1, b + 0.06, b + 0.07, skin + 0.006);
          continue;
        }
        // metal card holder, the card in it, the pink kanban beside it
        const [u, v, tip] = [-0.045 + rnd(2) * 0.02, b + 0.022, (rnd(3) - 0.5) * 0.012];
        card(HOLDER, m, u - 0.07, u + 0.07, v + 0.056, v + 0.066, skin + 0.006);
        for (const e of [-1, 1]) face(HOLDER, m, [[u + e * 0.08 - 0.006, v, skin + 0.006], [u + e * 0.08 + 0.006, v, skin + 0.006], [u + e * 0.066 + 0.006, v + 0.056, skin + 0.006], [u + e * 0.066 - 0.006, v + 0.056, skin + 0.006]]);
        const hot = i === n - 1 && rnd(4) > 0.75;
        if (rnd(5) > 0.12) card(hot ? ORANGE : rnd(6) > 0.85 ? SKY : PAPER, m, u - 0.035, u + 0.055, v + 0.006, v + (hot ? 0.085 : 0.05), skin + 0.01, tip);
        if (rnd(7) > 0.2) card(rnd(8) > 0.85 ? SKY : PINK, m, 0.065, 0.135, b + 0.045 + rnd(9) * 0.05, b + 0.09 + rnd(9) * 0.05, skin + 0.01, -tip);
      }
    }
    // the top one is open
    const [m, b] = [axes(x, z, "+z"), top - h];
    const floor = b + (fill ? h - 0.085 : 0.02);
    for (const s of sides) face(tone(n - 1)[3], s.m, [[s.half - 0.026, floor, s.out - 0.026], [-s.half + 0.026, floor, s.out - 0.026], [-s.half + 0.026, top - 0.004, s.out - 0.026], [s.half - 0.026, top - 0.004, s.out - 0.026]]);
    const [iu, iw] = [hx - 0.028, hz - 0.028];
    flat(fill === "parts" ? "#4b4f53" : fill === "paper" ? "#d9d0c6" : tone(n - 1)[3], m, -iu, iu, floor, -iw, iw);
    if (fill === "paper") {
      // newspaper: creased sheets with grey lines of print, one clearly above the other (print 5 mm over its sheet, sheets 12 mm apart)
      const sheet = (c, u0, u1, w0, w1, low, high) => {
        const at = (f, g, o = 0) => [u0 + (u1 - u0) * f + g * 0.015, floor + low + (high - low) * f + o, w0 + (w1 - w0) * g];
        face(c, m, [at(0, 1), at(1, 1), at(1, 0), at(0, 0)]);
        for (let i = 0; i < 5; i++) face(i === 1 ? "#b5654a" : "#b4b1ac", m, [at(0.1 + i * 0.17, 0.9, 0.005), at(0.18 + i * 0.17, 0.9, 0.005), at(0.18 + i * 0.17, 0.15 + (i % 2) * 0.3, 0.005), at(0.1 + i * 0.17, 0.15 + (i % 2) * 0.3, 0.005)]);
      };
      sheet("#ead6cd", -iu, iu * 0.3, -iw, iw * 0.95, 0.03, 0.008);
      sheet("#efeee9", -iu * 0.25, iu - 0.02, -iw * 0.9, iw * 0.9, 0.035, 0.07);
    }
    if (fill === "parts") for (let i = 0; i < 16; i++) {
      const [cu, cw, t] = [(noise(x, z, i) - 0.5) * 1.6 * iu, (noise(z, i, x) - 0.5) * 1.6 * iw, noise(i, x) * 6.3];
      const [a, e] = [Math.cos(t), Math.sin(t)];
      const p = (f, s, q) => [cu + a * f - e * s, floor + q, cw + e * f + a * s];
      face(i % 3 ? "#c3c8cc" : "#83898f", m, [p(-0.05, -0.012, 0.012), p(0.05, -0.012, 0.05 + (i % 4) * 0.008), p(0.05, 0.012, 0.055), p(-0.05, 0.012, 0.02)]);
    }
    return top;
  }

  const WOODS = ["#c79d62", "#b98a52", "#d0a86f"];
  function pallet(x, z, { w = 1.1, d = 1.1, kind = "black", y = 0 } = {}) {
    const m = axes(x, z, "+z", y);
    const [a, b, top] = [w / 2, d / 2, kind === "wood" ? 0.13 : 0.14];
    if (kind === "wood") {
      const planks = d < 0.7 ? Math.max(2, Math.floor((d + 0.02) / 0.12)) : 7; // 10 cm planks never overlap
      for (const e of [-1, 0, 1]) solid(WOODS[1], m, e * (a - 0.045) - 0.045, e * (a - 0.045) + 0.045, 0, 0.108, -b, b, "FKLR");
      if (far) solid(WOODS[0], m, -a, a, 0.108, top, -b, b);
      else for (let i = 0; i < planks; i++) { const v = -b + (i * (d - 0.1)) / (planks - 1); solid(WOODS[i % 3], m, -a, a, 0.108, top, v, v + 0.1); }
      return y + top;
    }
    const [deck, side, hole] = kind === "blue" ? ["#8cc0dc", "#6ba3c4", "#2f5f7d"] : ["#34373b", "#24262a", "#0d0e10"];
    const feet = (s, f) => { for (const u of [-a + 0.07, 0, a - 0.07]) for (const v of [-b + 0.07, 0, b - 0.07]) solid(s, m, u - 0.07, u + 0.07, 0.02, 0.095, v - 0.07, v + 0.07, f); };
    solid(side, m, -a, a, 0.095, top, -b, b, "FKLR");
    if (far) { feet(side, "FKLR"); flat(deck, m, -a, a, top, -b, b); return y + top; }
    feet(side, "FKLR");
    for (const u of [-a + 0.07, 0, a - 0.07]) solid(side, m, u - 0.07, u + 0.07, 0, 0.02, -b, b, "FKLRT");
    // open grid: dark ground, bars on top of it, a wide band over the runners
    flat(hole, m, -a, a, top - 0.025, -b, b);
    for (const u of [-a + 0.06, 0, a - 0.06]) flat(deck, m, u - 0.06, u + 0.06, top, -b, b);
    for (let i = 1; i < 12; i++) if (i !== 6) { const u = -a + 0.06 + (i * (w - 0.12)) / 12; flat(deck, m, u - 0.007, u + 0.007, top, -b, b); }
    for (let i = 0; i <= 14; i++) { const v = -b + 0.012 + (i * (d - 0.024)) / 14; flat(deck, m, -a, a, top + 0.001, v - (i % 7 ? 0.007 : 0.012), v + (i % 7 ? 0.007 : 0.012)); }
    // holes of the hand grips at the corners
    for (const dir of Object.keys(N)) { const [g, half, out] = N[dir][0] ? [axes(x, z, dir, y), b, a] : [axes(x, z, dir, y), a, b]; for (const e of [-1, 0, 1]) card("#0b0c0d", g, e * (half - 0.07) - 0.02, e * (half - 0.07) + 0.02, 0.045, 0.085, out + 0.003); }
    return y + top;
  }

  /** brown steel pallet of the press lines: plate with a rim, bell feet, posts at the corners that stand `post` higher than the plate (0 = none) -> top of the plate */
  function steelPallet(x, z, { w = 1.3, d = 1.1, y = 0.24, rim = 0.02, post = 0.12, color = "#463a35" } = {}) {
    const m = axes(x, z, "+z");
    const [a, b, edge, foot] = [w / 2, d / 2, "#57483f", "#33292a"];
    flat("#6b5d57", m, -a, a, y, -b, b);
    solid(color, m, -a, a, y - 0.07, y - 0.004, -b, b, "FKLRD");
    for (const [u0, u1, w0, w1] of [[-a, a, b - 0.02, b], [-a, a, -b, -b + 0.02], [-a, -a + 0.02, -b + 0.02, b - 0.02], [a - 0.02, a, -b + 0.02, b - 0.02]]) solid(edge, m, u0, u1, y, y + rim, w0, w1, far ? "FR" : "FKLRT");
    for (const e of [-1, 1]) for (const f of [-1, 1]) {
      const [u, v] = [e * (a - 0.035), f * (b - 0.035)];
      if (post) solid(edge, m, u - 0.039, u + 0.039, y - 0.07, y + post, v - 0.039, v + 0.039, far ? "FRL" : "FKLRT");
      if (far) { solid(foot, m, u - 0.05, u + 0.05, 0, y - 0.07, v - 0.05, v + 0.05, "FRL"); continue; }
      solid(foot, m, u - 0.036, u + 0.036, 0.07, y - 0.07, v - 0.036, v + 0.036, "FKLR");
      const ring = (r, q) => [[u - r, q, v + r], [u + r, q, v + r], [u + r, q, v - r], [u - r, q, v - r]];
      const [top, low] = [ring(0.036, 0.075), ring(0.075, 0.012)];
      for (let i = 0; i < 4; i++) face(foot, m, [low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]]);
      solid(foot, m, u - 0.08, u + 0.08, 0, 0.012, v - 0.08, v + 0.08, "FKLRT");
    }
    // worn bright spots of the plate
    if (!far) for (let i = 0; i < 4; i++) { const [u, v, r] = [(noise(x, i) - 0.5) * (w - 0.5), (noise(z, i, 2) - 0.5) * (d - 0.4), 0.06 + noise(i, x, z) * 0.1]; face(i % 2 ? "#776a63" : "#62554f", m, [0, 1, 2, 3].map((n) => [u + r * 1.6 * Math.cos(n * 1.57 + i), y + 0.003 + i * 0.003, v - r * Math.sin(n * 1.57 + i)])); }
    return y;
  }

  /** (x, z) = middle of its foot · leans back by 8 degrees, the three beams look to the front */
  function leaningPallet(x, z, { dir = "+x", w = 1.1, h = 1.2 } = {}) {
    const g = axes(x, z, dir);
    const [c, s] = [Math.cos(0.14), Math.sin(0.14)];
    const m = (u, y, v) => g(u, y * c + v * s + 0.01, v * c - y * s);
    const a = w / 2;
    for (let i = 0; i < (far ? 4 : 7); i++) { const y = 0.02 + (i * (h - 0.13)) / (far ? 3 : 6); solid(WOODS[i % 2], m, -a, a, y, y + 0.09, -0.02, 0.002, "FKLRTD"); }
    for (const e of [-1, 0, 1]) {
      const u = e * (a - 0.05);
      solid(WOODS[e ? 2 : 0], m, u - 0.05, u + 0.05, 0, h, 0.002, 0.1, "FLRTD");
      // black stains of the oil
      if (!far) for (let i = 0; i < 6; i++) { const [y, q] = [noise(e, i) * (h - 0.16), noise(i, e, 3)]; card("#4a3622", m, u - 0.045 + q * 0.05, u - 0.005 + q * 0.05, y, y + 0.05 + q * 0.09, 0.103, 0.008); }
    }
    if (!far) for (let i = 0; i < 12; i++) { const [y, q] = [0.02 + ((i % 7) * (h - 0.13)) / 6, noise(i, 7)]; const u = (i % 2 ? 0.06 : -a + 0.11) + q * (a - 0.27); card("#5d4327", m, u, u + 0.06 + q * 0.05, y + 0.01, y + 0.06, 0.005, 0.006); }
  }

  /** full = steel rollers over the whole lane with low end posts (canopy), else two strips of white wheels per lane (ZINC) */
  function lanes(x0, x1, z0, z1, { along = "z", n = 3, y = 0.16, color = STEEL, legs = true, full = false } = {}) {
    const z = along === "z";
    const m = axes((x0 + x1) / 2, (z0 + z1) / 2, z ? "+z" : "+x");
    const [a, b] = z ? [(x1 - x0) / 2, (z1 - z0) / 2] : [(z1 - z0) / 2, (x1 - x0) / 2];
    const lane = (2 * a) / n;
    for (const e of [-1, 1]) solid(color, m, -a, a, y - 0.065, y - 0.015, e * (b - 0.02) - 0.02, e * (b - 0.02) + 0.02, "FKTD");
    for (let i = 0; i <= n; i++) {
      const u = -a + 0.018 + (i * (2 * a - 0.036)) / n;
      solid(color, m, u - 0.018, u + 0.018, y - 0.065, y + (full ? 0.012 : -0.008), -b, b, far ? "LRT" : "FKLRT");
      if (far) continue;
      if (legs) for (const v of [-b + 0.02, 0, b - 0.02]) solid(color, m, u - 0.018, u + 0.018, 0, y - 0.065, v - 0.018, v + 0.018, "FKLR");
      if (full) for (const v of [-b + 0.02, b - 0.02]) solid(color, m, u - 0.018, u + 0.018, y + 0.012, y + 0.12, v - 0.018, v + 0.018, "FKLRT");
    }
    if (far) { flat(full ? "#8b9195" : "#a4aaad", m, -a, a, y - 0.02, -b, b); return y; }
    /** roller seen from above: two slopes, so it catches the light */
    const row = (c, u0, u1, step, r) => { for (let v = -b + 0.05 + r; v < b - 0.04 - r; v += step) for (const e of [-1, 1]) face(c, m, [[u0, y - r * 0.8, v + e * r], [u1, y - r * 0.8, v + e * r], [u1, y, v], [u0, y, v]]); };
    for (let i = 0; i < n; i++) {
      const mid = -a + (i + 0.5) * lane;
      if (full) { row("#9aa0a4", mid - lane / 2 + 0.034, mid + lane / 2 - 0.034, 0.085, 0.024); continue; }
      for (const e of [-1, 1]) {
        const u = mid + e * lane * 0.26;
        solid("#555b5f", m, u - 0.034, u + 0.034, y - 0.06, y - 0.024, -b + 0.04, b - 0.04, "LRT");
        row(ROLL, u - 0.024, u + 0.024, 0.085, 0.021);
      }
    }
    return y;
  }

  /** round dial with a coloured hand */
  const dial = (m, u, y, w, r, c, turn) => {
    const p = (i, q = r) => [u + q * Math.cos((i * Math.PI) / 4 + 0.4), y + q * Math.sin((i * Math.PI) / 4 + 0.4)];
    const at = (i, o) => [...p(i), w + o];
    face("#f3f4f2", m, [at(0, 0), at(1, 0), at(2, 0), at(3, 0)]);
    face("#f3f4f2", m, [at(0, 0), at(3, 0), at(4, 0), at(7, 0)]);
    face("#f3f4f2", m, [at(4, 0), at(5, 0), at(6, 0), at(7, 0)]);
    face(c, m, [[u, y, w + 0.003], [...p(turn, r * 0.9), w + 0.003], [...p(turn + 1, r * 0.9), w + 0.003]]);
  };

  /** (x, z) = middle of the whole thing, 1.2 wide and 0.52 deep: table in front, board in the middle, pipes + cream board behind */
  function kanbanPost(x, z, dir, { title = "KANBAN POST", sub = "COATING (112Y,926F,D24X)", rows = 6, cols = 6 } = {}) {
    const m = axes(x, z, dir);
    const [W, H, Y, F, E] = [1.15, 1.35, 0.75, 0, 0.56];
    const rod = (a, b) => pipe(m(...a), m(...b));
    const knot = (...p) => joint(...m(...p));
    // table + frame behind
    for (const u of [-E, E]) {
      for (const w of [0.22, -0.2]) { rod([u, 0, w], [u, w > 0 ? Y - 0.04 : 1.74, w]); knot(u, Y - 0.045, w); knot(u, 0.27, w); }
      rod([u, Y - 0.04, -0.07], [u, 1.74, -0.07]);
      rod([u, 1.74, -0.2], [u, 1.74, -0.07]);
      rod([u, Y - 0.045, -0.2], [u, Y - 0.045, 0.22]);
      rod([u, 0.27, -0.2], [u, 0.27, 0.22]);
      knot(u, 1.74, -0.2); knot(u, 1.74, -0.07); knot(u, Y - 0.045, -0.07);
    }
    for (const w of [0.22, -0.2]) { rod([-E, 0.27, w], [E, 0.27, w]); rod([-E, Y - 0.045, w], [E, Y - 0.045, w]); }
    solid("#2458a8", m, -W / 2 - 0.02, W / 2 + 0.02, Y - 0.02, Y - 0.004, F - 0.01, 0.25, "FLRTD");
    solid("#e3dcc0", m, -E + 0.03, E - 0.03, Y + 0.02, 1.7, -0.185, -0.165, "FKLRTD");
    if (!far) {
      for (const y of [1.0, 1.24, 1.48]) card("#c9bf9c", (u, q, w) => m(-u, q, -w), -E + 0.05, E - 0.05, y, y + 0.012, 0.188);
      for (const u of [-0.27, 0, 0.27]) card("#c9bf9c", (q, y, w) => m(-q, y, -w), u - 0.006, u + 0.006, Y + 0.04, 1.68, 0.188);
    }
    // board: the pockets are real holes, so the blue face is made of bands
    const U = (f) => -W / 2 + f * W;
    const V = (f) => Y + H - f * H;
    const [pu, pv] = [0.835 / cols, 0.755 / rows];
    const cell = (r, c) => ({ u0: U(0.118 + c * pu), u1: U(0.118 + c * pu + pu * 0.68), y1: V(0.281 + r * pv), y0: V(0.281 + r * pv + pv * 0.7) });
    solid(BLUE, m, -W / 2, W / 2, Y, Y + H, F - 0.02, F, far ? "FKLRT" : "LRT");
    if (far) {
      card(YELLOW, m, U(0.31), U(0.7), V(0.095), V(0.01), F + 0.01);
      for (let r = 0; r < rows; r++) { const { y0, y1 } = cell(r, 0); card("#c9a35c", m, U(0.12), U(0.93), y0, y1, F + 0.01); card(PAPER, m, U(0.12), U(0.93), y1, y1 + 0.04, F + 0.01); }
      return;
    }
    const back = (u0, u1, y0, y1) => { card(BLUE, m, u0, u1, y0, y1, F); face("#174a96", m, [[u1, y0, F - 0.02], [u0, y0, F - 0.02], [u0, y1, F - 0.02], [u1, y1, F - 0.02]]); };
    for (let r = 0; r <= rows; r++) back(-W / 2, W / 2, r === rows ? Y : cell(r, 0).y1, r ? cell(r - 1, 0).y0 : Y + H);
    for (let r = 0; r < rows; r++) {
      const { y0, y1 } = cell(r, 0);
      for (let c = 0; c <= cols; c++) back(c ? cell(r, c - 1).u1 : -W / 2, c === cols ? W / 2 : cell(r, c).u0, y0, y1);
      card(DAYS[2], m, U(0.03), U(0.1), y1 - 0.016, y1 - 0.004, F + 0.004);
      card(r % 5 === 0 || r === 1 ? "#f1c3dc" : PAPER, m, U(0.03), U(0.1), y1 - 0.058, y1 - 0.016, F + 0.004);
      for (const q of [0.028, 0.042]) card("#8d94a0", m, U(0.037), U(0.09), y1 - q - 0.005, y1 - q, F + 0.007);
      for (let c = 0; c < cols; c++) {
        const { u0, u1 } = cell(r, c);
        const D = F - 0.15;
        card("#cda55c", m, u0, u1, y0, y1, D);
        face("#e0bb73", m, [[u0, y0, F], [u0, y0, D], [u0, y1, D], [u0, y1, F]]);
        face("#a98243", m, [[u1, y0, D], [u1, y0, F], [u1, y1, F], [u1, y1, D]]);
        flat("#8a6a38", m, u0, u1, y0, D, F);
        face("#b08a4a", m, [[u0, y1, D], [u1, y1, D], [u1, y1, F], [u0, y1, F]]);
        const held = noise(r, c, 5);
        if (held > 0.35) face("#3a3531", m, [[u0 + 0.004, y0 + 0.006, F - 0.008], [u1 - 0.004, y0 + 0.006 + held * 0.008, F - 0.008], [u1 - 0.006, y0 + 0.012 + held * 0.016, D + 0.03], [u0 + 0.006, y0 + 0.02, D + 0.03]]);
        // day label over the pocket
        const [a, b, t] = [u0 - 0.006, u1 + 0.008, y1 + 0.043];
        card(DAYS[c % 6], m, a, b, t - 0.013, t, F + 0.004);
        card(PAPER, m, a, b, y1 + 0.002, t - 0.013, F + 0.004);
        card("#2d3138", m, (a + b) / 2 - 0.018, (a + b) / 2 + 0.018, t - 0.009, t - 0.004, F + 0.007);
        card("#a9adb3", m, a + 0.004, b - 0.004, y1 + 0.013, y1 + 0.015, F + 0.007);
        dial(m, u1 + 0.024, (y0 + y1) / 2 + 0.006, F + 0.005, 0.021, held > 0.7 ? "#2f9a5c" : held > 0.3 ? "#e3c52f" : held > 0.12 ? "#59636b" : "#d0453c", Math.floor(held * 37) % 8);
      }
    }
    // head of the board
    card(YELLOW, m, U(0.31), U(0.7), V(0.095), V(0.008), F + 0.006);
    write("#20242a", m, title, 0.043, U(0.505), V(0.05), F + 0.009, 0.4);
    write("#1f8fb8", m, sub, 0.026, U(0.505), V(0.084), F + 0.009, 0.41);
    card(PAPER, m, U(0.075), U(0.195), V(0.12), V(0.045), F + 0.004);
    for (const q of [0.054, 0.088]) { card("#8fa5b0", m, U(0.085), U(0.11), V(q + 0.024), V(q), F + 0.007); for (const s of [0.004, 0.016]) card("#777d85", m, U(0.12), U(0.185), V(q + s + 0.005), V(q + s), F + 0.007); }
    card(PAPER, m, U(0.59), U(0.775), V(0.21), V(0.115), F + 0.004);
    for (const q of [0.135, 0.17]) card("#b9bdc2", m, U(0.59), U(0.775), V(q + 0.002), V(q), F + 0.007);
    for (const u of [0.65, 0.712]) card("#b9bdc2", m, U(u), U(u + 0.002), V(0.21), V(0.115), F + 0.007);
    ["15.30", "16.30", "10.30", "11.00"].forEach((t, i) => write("#3a4048", m, t, 0.014, U(i % 2 ? 0.744 : 0.682), V(i > 1 ? 0.196 : 0.16), F + 0.007));
    for (const [t, u] of [["STATUS", 0.83], ["REMARK", 0.94]]) { card(YELLOW, m, U(u - 0.052), U(u + 0.052), V(0.127), V(0.113), F + 0.004); write("#2d5f9a", m, t, 0.014, U(u), V(0.126), F + 0.007); }
    for (const q of [0.155, 0.2]) { dial(m, U(0.83), V(q), F + 0.005, 0.026, "#2f9a5c", 1); card("#f0c9a0", m, U(0.91), U(0.97), V(q + 0.006), V(q - 0.004), F + 0.004); }
  }

  /** hanging sign · arrow: with a picture inside at the lower right, without one below the sign · lines smaller than 1.6 cm become grey bars (nobody can read them, letters cost 10 times more) */
  function hang(x, y, z, dir, { w = 0.4, h = 0.4, lines = [], edge = "#1d62bd", arrow = false, picture = false } = {}) {
    const m = axes(x, z, dir);
    const [a, strip] = [w / 2, Math.min(0.06, h * 0.14)];
    solid("#c9d3dc", m, -a, a, y - h, y, -0.005, 0.002, far ? "FK" : "FKLRTD");
    card("#fafbf9", m, -a + 0.006, a - 0.006, y - h + 0.006, y - strip, 0.006);
    card(edge, m, -a, a, y - strip, y, 0.006);
    const down = (u, t, s) => { card("#2f7fc4", m, u - s * 0.22, u + s * 0.22, t - s * 0.5, t, 0.009); face("#2f7fc4", m, [[u - s * 0.5, t - s * 0.5, 0.009], [u, t - s, 0.009], [u + s * 0.5, t - s * 0.5, 0.009]]); };
    if (arrow && !picture) down(0, y - h - 0.01, 0.2);
    if (far) return;
    for (const e of [-0.6, 0.6]) solid("#8a8f94", m, e * a - 0.004, e * a + 0.004, y - 0.012, y + 0.03, 0.006, 0.01, "FLR");
    const room = h - strip - 0.02 - (picture ? h * 0.3 : 0);
    const need = lines.reduce((t, [, size]) => t + size * 1.6, 0);
    const s = Math.min(1, room / need);
    let t = y - strip - 0.01 - (picture ? 0 : Math.max(0, room - need) / 2);
    for (const [text, size, color = "#2b3036"] of lines) {
      t -= size * 1.6 * s;
      if (size * s >= 0.016) write(color, m, text, size * s, 0, t + size * 0.35 * s, 0.009, w * 0.9);
      else { const q = Math.min(w * 0.42, text.length * size * s * 0.3); card(color, m, -q, q, t + size * 0.45 * s, t + size * s, 0.009); }
    }
    if (!picture) return;
    const [p, q] = [y - h + h * 0.17, arrow ? -w * 0.12 : 0];
    face("#5f93ad", m, [[q - w * 0.24, p, 0.009], [q + w * 0.2, p + h * 0.02, 0.009], [q + w * 0.2, p + h * 0.06, 0.009], [q - w * 0.24, p + h * 0.04, 0.009]]);
    face("#477a94", m, [[q - w * 0.3, p - h * 0.07, 0.01], [q - w * 0.25, p - h * 0.08, 0.01], [q - w * 0.19, p + h * 0.04, 0.01], [q - w * 0.24, p + h * 0.04, 0.01]]);
    card("#477a94", m, q + w * 0.02, q + w * 0.06, p - h * 0.05, p + h * 0.02, 0.01);
    if (arrow) down(w * 0.33, p + h * 0.1, h * 0.19);
  }

  /** (x, z) = middle of the forks, 1.15 long and 0.54 wide; head + handle stand behind them (1.6 from the fork tips to the handle) */
  function palletTruck(x, z, dir, { color = ORANGE } = {}) {
    const m = axes(x, z, dir);
    const [DARK, FORK] = ["#24272b", "#7c4632"];
    for (const e of [-1, 1]) {
      solid(FORK, m, e * 0.19 - 0.08, e * 0.19 + 0.08, 0.045, 0.085, -0.575, 0.5, "FLRT");
      face(FORK, m, [[e * 0.19 - 0.08, 0.085, 0.5], [e * 0.19 - 0.05, 0.05, 0.575], [e * 0.19 + 0.05, 0.05, 0.575], [e * 0.19 + 0.08, 0.085, 0.5]]);
      if (far) continue;
      solid("#b9bdc1", m, e * 0.19 - 0.045, e * 0.19 + 0.045, 0, 0.05, 0.32, 0.4, "FKLR");
    }
    // sloping hood: low at the forks, high at the mast
    const [a, lo, hi, w0, w1] = [0.14, 0.1, 0.44, -0.79, -0.5];
    solid(color, m, -0.27, 0.27, 0.045, lo, w0, w1, "FKLRT");
    face(color, m, [[-a, lo, w1], [a, lo, w1], [a, hi, w0 + 0.08], [-a, hi, w0 + 0.08]]);
    for (const e of [-1, 1]) face(color, m, [[e * a, lo, w0], [e * a, lo, w1], [e * a, hi, w0 + 0.08], [e * a, hi, w0]]);
    face(color, m, [[-a, hi, w0 + 0.08], [a, hi, w0 + 0.08], [a, hi, w0], [-a, hi, w0]]);
    face(color, m, [[a, lo, w0], [-a, lo, w0], [-a, hi, w0], [a, hi, w0]]);
    const mast = [m(0, 0.2, -0.86), m(0, 0.98, -1.0)];
    pipe(...mast, 0.026, DARK);
    const loop = [[-0.05, 0.98, -1], [-0.17, 1.06, -1.01], [-0.17, 1.2, -1.03], [-0.12, 1.25, -1.04], [0.12, 1.25, -1.04], [0.17, 1.2, -1.03], [0.17, 1.06, -1.01], [0.05, 0.98, -1]];
    for (let i = 0; i < 7; i++) pipe(m(...loop[i]), m(...loop[i + 1]), 0.015, DARK);
    if (far) return solid(DARK, m, -0.12, 0.12, 0, 0.2, -0.96, -0.79, "FKLRT");
    // steering wheels + pump
    for (const e of [-1, 1]) {
      const p = (i, u, r = 0.1) => [u, 0.1 + r * Math.sin((i * Math.PI) / 6), -0.86 + r * Math.cos((i * Math.PI) / 6)];
      const [u0, u1] = [e * 0.045, e * 0.105];
      for (let i = 0; i < 12; i++) {
        face("#2c2f33", m, [p(i, u0), p(i + 1, u0), p(i + 1, u1), p(i, u1)]);
        face("#2c2f33", m, [p(i, u1), p(i + 1, u1), p(i + 1, u1, 0.07), p(i, u1, 0.07)]);
        face(i % 3 ? "#9ba1a6" : "#5c6267", m, [p(i, u1, 0.07), p(i + 1, u1, 0.07), [u1, 0.1, -0.86]]);
      }
    }
    solid("#5c5f60", m, -0.05, 0.05, 0.19, 0.36, -0.92, w0, "FKLRT");
    solid("#8a8d8d", m, -0.1, 0.1, 0.17, 0.21, -0.94, w0, "FKLRTD");
    // name of the maker on the slope
    const [dy, dw] = [hi - lo, w0 + 0.08 - w1];
    const l = Math.hypot(dy, dw);
    const slope = (u, t, o) => m(u, lo + (dy * t) / l + (-dw / l) * o, w1 + (dw * t) / l + (dy / l) * o);
    write(PAPER, (u, t, o) => slope(t - 0.05, 0.2 - u, o), "DLX", 0.1, 0, 0, 0.004);
  }

  return { axes, face, card, flat, solid, write, stack, pallet, steelPallet, leaningPallet, lanes, kanbanPost, hang, pipe, joint, palletTruck };
}
