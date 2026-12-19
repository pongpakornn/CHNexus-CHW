// HINO 500 crane truck, part 2: UNIC crane, drop-side flatbed, steel coils (sizes TC in model-line-veh-crane.mjs)
//   From นนท์'s 4-view sheet: red UNIC column on a black base with stowed outrigger jacks, telescopic boom lying back over the bed,
//   white drop-side bed with ribbed gates and silver posts, red / white striped skirts over black tool boxes, chevron rear,
//   two silver steel coils (eye across the truck) banded with straps on wooden chocks.
import { letters } from "./model-line-equip.mjs";
import { TC } from "./model-line-veh-crane.mjs";

const [WHITE, RIB, SHADE, RED, BLACK, DARK, ALU, CHROME] = ["#f2f3f0", "#d9dde0", "#c4c9cc", "#d3202a", "#1b1d20", "#2e3135", "#aeb5ba", "#dde1e4"];
const [ORANGE, YELLOW, AMBER, LAMP, COIL, COIL2, STRAP, WOOD] = ["#e8731c", "#efcd2b", "#f28a1c", "#eceff1", "#c6ccd1", "#9aa1a8", "#4b5056", "#8a6440"];
const COL = -2.4; // crane column axis (w)

/** g = { k, m, face, solid } from frame() */
export function craneBed(g, far) {
  const { face, solid } = g;
  const { HALF, DECK, GATE, BED0, BED1 } = TC;
  const TOP = DECK + GATE;
  /** the same box on side s (+1 / -1), u from a0 to b0 away from the middle · sides: Outer Inner instead of Left Right */
  const ms = (c, s, a0, b0, y0, y1, w0, w1, sides = "FKOITD") => solid(c, s > 0 ? a0 : -b0, s > 0 ? b0 : -a0, y0, y1, w0, w1, sides.replace("O", s > 0 ? "R" : "L").replace("I", s > 0 ? "L" : "R"));
  /** flat panel frames: (s, y, d) = along the face, up, out towards the viewer */
  const side = (s) => (p, y, d) => [s * (HALF + d), y, -p]; // bed side, p = metres back from the bumper
  const back = (s, y, d) => [-s, y, BED1 - d];
  const card = (c, f, s0, s1, y0, y1, d = 0) => face(c, [f(s0, y0, d), f(s1, y0, d), f(s1, y1, d), f(s0, y1, d)], f((s0 + s1) / 2, (y0 + y1) / 2, d - 1));
  const write = (c, f, str, size, s, y, d, width) => letters(str, size, width).forEach((t) => face(c, t.map(([p, q]) => f(s + p, y + q, d)), f(s, y, d - 1)));
  /** round bar from a to b (local points), n sides, end caps in colour cap (null = open) */
  const tube = (c, a, b, r, n = 8, cap = c) => {
    const d = b.map((v, i) => v - a[i]);
    const l = Math.hypot(...d);
    const t = d.map((v) => v / l);
    const h = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]];
    e1 = e1.map((v) => v / Math.hypot(...e1));
    const e2 = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]];
    const at = (p, i) => p.map((v, k) => v + r * (Math.cos((i * 2 * Math.PI) / n) * e1[k] + Math.sin((i * 2 * Math.PI) / n) * e2[k]));
    const mid = a.map((v, i) => (v + b[i]) / 2);
    for (let i = 0; i < n; i++) face(c, [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], mid);
    if (cap) for (const [p, o] of [[a, b], [b, a]]) face(cap, Array.from({ length: n }, (_, i) => at(p, i)), o);
  };
  /** convex outline [[w, y], ...] pushed across from u0 to u1 */
  const prism = (c, poly, u0, u1) => {
    const o = [(u0 + u1) / 2, poly.reduce((s, p) => s + p[1], 0) / poly.length, poly.reduce((s, p) => s + p[0], 0) / poly.length];
    poly.forEach(([w, y], i) => { const [v, z] = poly[(i + 1) % poly.length]; face(c, [[u0, y, w], [u1, y, w], [u1, z, v], [u0, z, v]], o); });
    for (const u of [u0, u1]) face(c, poly.map(([w, y]) => [u, y, w]), o);
  };
  /** flat bar on the skirt plane u = s * U from a to b ([w, y]), h high, in alternating colours about seg long, with a top edge */
  const U = HALF - 0.05;
  const bar = (s, a, b, h, seg, cols) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(l / seg));
    const [nw, ny] = [(-(b[1] - a[1]) / l) * (h / 2), ((b[0] - a[0]) / l) * (h / 2)];
    const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < n; i++) {
      const [p0, p1] = [p(i / n), p((i + 1) / n)];
      const q = [[p0[0] - nw, p0[1] - ny], [p1[0] - nw, p1[1] - ny], [p1[0] + nw, p1[1] + ny], [p0[0] + nw, p0[1] + ny]];
      const c = cols[i % cols.length];
      face(c, q.map(([w, y]) => [s * U, y, w]), [0, (p0[1] + p1[1]) / 2, (p0[0] + p1[0]) / 2]);
      const [e0, e1] = q[2][1] + q[3][1] > q[0][1] + q[1][1] ? [q[3], q[2]] : [q[0], q[1]]; // upper long edge
      face(c, [[s * U, e0[1], e0[0]], [s * U, e1[1], e1[0]], [s * (U - 0.04), e1[1], e1[0]], [s * (U - 0.04), e0[1], e0[0]]], [s * (U - 0.02), (p0[1] + p1[1]) / 2 - 1, (p0[0] + p1[0]) / 2]);
    }
  };
  /** polygon [[q, y], ...] cut to lo <= q <= hi */
  const clip = (poly, lo, hi) => [[lo, 1], [hi, -1]].reduce((p, [e, sg]) => {
    const out = [];
    const ins = (v) => sg * (v[0] - e) >= 0;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if (ins(a)) out.push(a);
      if (ins(a) !== ins(b)) out.push([e, a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0])]);
    });
    return out;
  }, poly);
  /** red / white V chevron on frame f, |s| from qa to qb */
  const chevron = (f, qa, qb, y0, y1, d, sw = 0.11) => {
    const h = y1 - y0;
    card(WHITE, f, -qb, qb, y0, y1, d);
    for (const s of [-1, 1])
      for (let t = qa - h; t < qb; t += sw * 2) {
        const poly = clip([[t, y0], [t + sw, y0], [t + sw + h, y1], [t + h, y1]], qa, qb);
        if (poly.length > 2) face(RED, poly.map(([q, y]) => f(s * q, y, d + 0.003)), f(s * (qa + qb) / 2, (y0 + y1) / 2, d - 1));
      }
  };

  // ---- UNIC crane: black base on the rails, outrigger beam with stowed jacks, slewing ring + turret, column, lift cylinder, boom, hook
  solid(BLACK, -0.5, 0.5, TC.FRAME[1], 1.25, TC.CRANE1 + 0.02, TC.CRANE0 - 0.02);
  solid(RED, -1.1, 1.1, 1.0, 1.22, COL - 0.21, COL + 0.07);
  if (far) {
    solid(RED, -0.17, 0.17, 1.25, 3.05, COL - 0.17, COL + 0.17, "FKLR");
    solid(RED, -0.15, 0.15, 3.05, 3.45, -6.05, TC.CRANE0, "FKLRTD");
    solid(RED, -0.11, 0.11, 2.95, 3.05, -6.05, -5.85, "FKLR");
    for (const s of [-1, 1]) ms(RED, s, 1.12, 1.27, 0.45, 1.25, COL - 0.14, COL, "FKO");
  } else {
    for (const s of [-1, 1]) {
      ms(RED, s, 1.1, 1.18, 0.98, 1.24, COL - 0.23, COL + 0.09); // beam end plate
      tube(RED, [s * 1.2, 1.3, COL - 0.07], [s * 1.2, 0.62, COL - 0.07], 0.065); // jack barrel
      tube(CHROME, [s * 1.2, 0.62, COL - 0.07], [s * 1.2, 0.43, COL - 0.07], 0.038, 6);
      ms(BLACK, s, 1.12, 1.28, 0.39, 0.43, COL - 0.15, COL + 0.01); // foot pad
      ms(ALU, s, 1.18, 1.19, 1.06, 1.16, COL - 0.19, COL + 0.05, "O"); // its label plate
      // control levers on a red valve bank, step under them
      ms(RED, s, 0.28, 0.5, 1.22, 1.62, -2.66, -2.18);
      for (const w of [-2.27, -2.36, -2.45, -2.54, -2.63]) {
        tube(ALU, [s * 0.42, 1.62, w], [s * 0.49, 1.93, w], 0.012, 4);
        ms(BLACK, s, 0.46, 0.53, 1.92, 1.99, w - 0.025, w + 0.025);
      }
      ms(BLACK, s, 0.72, 1.06, 0.6, 0.64, -2.76, -2.16); // step
      for (const w of [-2.3, -2.46, -2.62]) ms(ALU, s, 0.73, 1.05, 0.64, 0.65, w - 0.02, w + 0.02, "OIT");
      for (const w of [-2.2, -2.72]) ms(BLACK, s, 0.74, 0.78, 0.64, 1.0, w - 0.02, w + 0.02, "FKOI");
    }
    // operator seat on the right
    ms(BLACK, 1, 0.56, 0.86, 1.52, 1.6, -2.62, -2.22);
    ms(BLACK, 1, 0.56, 0.86, 1.6, 1.86, -2.68, -2.62);
    tube(ALU, [0.71, 1.22, -2.42], [0.71, 1.52, -2.42], 0.025, 6);
    tube(DARK, [0, 1.25, COL], [0, 1.38, COL], 0.3, 12); // slewing ring
    solid(RED, -0.27, 0.27, 1.38, 1.72, COL - 0.28, COL + 0.25); // turret
    solid(BLACK, -0.28, 0.28, 1.5, 1.53, COL - 0.29, COL + 0.26, "FKLR"); // its seam
    tube(RED, [0, 1.72, COL], [0, 2.98, COL], 0.17, 8); // column
    solid(RED, -0.2, 0.2, 2.94, 3.3, COL - 0.2, COL + 0.23); // column head
    tube(ALU, [-0.235, 3.2, -2.3], [0.235, 3.2, -2.3], 0.045, 8); // boom pin
    solid(RED, -0.08, 0.08, 1.56, 1.7, -2.68, -2.56); // cylinder lug
    tube(RED, [0, 1.64, -2.63], [0, 2.62, -2.71], 0.075, 8); // lift cylinder
    tube(CHROME, [0, 2.6, -2.71], [0, 3.02, -2.74], 0.045, 6);
    solid(RED, -0.09, 0.09, 2.98, 3.06, -2.82, -2.66); // lug under the boom
    for (const s of [-1, 1]) tube(BLACK, [s * 0.12, 1.72, COL + 0.1], [s * 0.1, 3.0, -2.28], 0.014, 4); // hoses up the column
    // telescopic boom: three sections with dark wear collars, head bent down at the tip, sheave, hook block
    for (const [hw, y0, y1, w0, w1] of [[0.16, 3.05, 3.45, -4.25, -2.12], [0.13, 3.08, 3.42, -5.2, -4.25], [0.105, 3.105, 3.395, -5.85, -5.2]]) {
      solid(RED, -hw, hw, y0, y1, w0, w1);
      solid(DARK, -hw - 0.008, hw + 0.008, y0 - 0.008, y1 + 0.008, w0 - 0.02, w0 + 0.04, "KLRTD");
    }
    for (const s of [-1, 1]) ms(DARK, s, 0.16, 0.165, 3.1, 3.12, -4.2, -2.2, "OT"); // hose along the boom
    prism(RED, [[-5.83, 3.42], [-6.08, 3.42], [-6.12, 3.3], [-6.08, 3.02], [-5.94, 2.96], [-5.83, 3.1]], -0.12, 0.12);
    tube(BLACK, [-0.06, 3.02, -6.0], [0.06, 3.02, -6.0], 0.09, 10);
    for (const s of [-1, 1]) tube(DARK, [s * 0.03, 2.94, -5.99], [s * 0.03, 2.77, -5.96], 0.008, 3);
    solid(RED, -0.08, 0.08, 2.6, 2.78, -6.04, -5.86);
    for (const s of [-1, 1]) ms(BLACK, s, 0.08, 0.095, 2.62, 2.76, -6.02, -5.88, "FKOT");
    const hook = [[0, 2.6, -5.95], [0, 2.5, -5.95], [0, 2.43, -5.92], [0, 2.42, -5.86], [0, 2.47, -5.82]];
    hook.slice(1).forEach((p, i) => tube(ALU, hook[i], p, 0.02, 5, null));
    for (const s of [-1, 1]) {
      const f = (p, y, d) => [s * (0.16 + d), y, s > 0 ? -p : p];
      write(BLACK, f, "UNIC", 0.2, s > 0 ? 3.2 : -3.2, 3.16, 0.002, 1.0);
    }
  }

  // ---- bed: sub-frame, deck, white side sills with the orange line, headboard + rack, drop-side gates, tailgate
  for (const s of [-1, 1]) ms(BLACK, s, 0.36, 0.5, TC.FRAME[1], 1.05, BED1 + 0.02, BED0, "OITD");
  solid(DARK, -HALF + 0.08, HALF - 0.08, 1.05, 1.05, BED1, BED0, "D");
  solid(SHADE, -HALF, HALF, DECK - 0.01, DECK, BED1, BED0, "T");
  for (const s of [-1, 1]) ms(WHITE, s, HALF - 0.1, HALF, 0.98, DECK, BED1, BED0, "FKOID");
  solid(WHITE, -HALF, HALF, 0.98, DECK, BED1, BED1 + 0.1, "KD");
  solid(WHITE, -HALF, HALF, DECK, TOP, BED0 - 0.08, BED0, "FKLRT"); // headboard
  const LEAVES = [[-BED0 + 0.06, 5.57], [5.63, -BED1 - 0.04]];
  if (far) {
    for (const s of [-1, 1]) {
      ms(WHITE, s, HALF - 0.04, HALF, DECK, TOP, BED1, BED0 - 0.08, "OIT");
      card(ORANGE, side(s), -BED0, -BED1, 0.99, 1.03, 0.003);
      ms(DARK, s, 1.1, 1.16, 0.48, 0.96, -8.25, -2.97, "O");
      card(RED, side(s), 2.97, 8.25, 0.68, 0.75, -0.085);
    }
    solid(WHITE, -HALF + 0.04, HALF - 0.04, DECK, TOP, BED1, BED1 + 0.04, "FKT");
    for (const y of [2.0, 2.56]) solid(ALU, -HALF, HALF, y, y + 0.06, BED0 - 0.05, BED0 - 0.03, "FKT");
    solid(BLACK, -HALF, HALF, 0.66, 0.92, BED1 - 0.06, BED1 + 0.12, "KT");
    card(RED, back, -HALF, HALF, 0.99, 1.14, 0.002);
  } else {
    for (let w = BED0 - 0.3; w > BED1 + 0.2; w -= 0.55) solid(BLACK, -HALF + 0.1, HALF - 0.1, 1.0, 1.05, w - 0.04, w + 0.04, "FKD"); // cross members
    for (const s of [-1, 1]) {
      card(ORANGE, side(s), -BED0, -BED1, 0.99, 1.03, 0.003);
      for (const p of [3.4, 5.3, 7.4]) card(AMBER, side(s), p - 0.04, p + 0.04, 1.05, 1.11, 0.004); // side marker lamps
      for (const [p0, p1] of LEAVES) {
        ms(WHITE, s, HALF - 0.04, HALF, DECK, TOP, -p1, -p0, "FKOIT");
        const bw = (p1 - p0) / 3;
        for (let j = 0; j < 3; j++) {
          const [x0, x1] = [p0 + j * bw + 0.06, p0 + (j + 1) * bw - 0.06];
          for (const [y0, y1] of [[DECK + 0.06, DECK + GATE / 2 - 0.025], [DECK + GATE / 2 + 0.025, TOP - 0.06]]) {
            card(RIB, side(s), x0, x1, y0, y1, 0.003);
            card(SHADE, side(s), x0, x1, y1 - 0.014, y1, 0.005);
          }
        }
        for (const p of [p0 + 0.3, (p0 + p1) / 2, p1 - 0.3]) ms(ALU, s, HALF, HALF + 0.02, DECK - 0.04, DECK + 0.04, -p - 0.05, -p + 0.05, "FKOTD"); // hinges
        for (const p of [p0 + 0.12, p1 - 0.12]) ms(ALU, s, HALF, HALF + 0.025, TOP - 0.11, TOP - 0.04, -p - 0.06, -p + 0.06, "FKOTD"); // latches
      }
      for (const p of [-BED0 + 0.03, 5.6, -BED1 - 0.03]) ms(ALU, s, HALF - 0.05, HALF + 0.025, DECK - 0.02, TOP + 0.03, -p - 0.03, -p + 0.03, "FKOIT"); // posts
    }
    // tailgate
    solid(WHITE, -HALF + 0.05, HALF - 0.05, DECK, TOP, BED1, BED1 + 0.04, "FKT");
    const tw = (2 * HALF - 0.1) / 3;
    for (let j = 0; j < 3; j++) {
      const [x0, x1] = [-HALF + 0.05 + j * tw + 0.06, -HALF + 0.05 + (j + 1) * tw - 0.06];
      for (const [y0, y1] of [[DECK + 0.06, DECK + GATE / 2 - 0.025], [DECK + GATE / 2 + 0.025, TOP - 0.06]]) {
        card(RIB, back, x0, x1, y0, y1, 0.003);
        card(SHADE, back, x0, x1, y1 - 0.014, y1, 0.005);
      }
    }
    for (const u of [-0.9, -0.3, 0.3, 0.9]) solid(ALU, u - 0.05, u + 0.05, DECK - 0.04, DECK + 0.04, BED1 - 0.02, BED1 + 0.01, "KLRTD");
    for (const u of [-1.05, 1.05]) solid(ALU, u - 0.06, u + 0.06, TOP - 0.11, TOP - 0.04, BED1 - 0.025, BED1, "KLRTD");
    // headboard: panels on the back, rack of tubes above it, boom rest in the middle
    const hb = (s, y, d) => [-s, y, BED0 - 0.08 - d];
    for (const [x0, x1] of [[-1.15, -0.42], [-0.36, 0.36], [0.42, 1.15]]) card(RIB, hb, x0, x1, DECK + 0.06, TOP - 0.06, 0.003);
    const RW = BED0 - 0.04;
    for (const s of [-1, 1]) ms(WHITE, s, HALF - 0.07, HALF, TOP, 2.64, RW - 0.035, RW + 0.035, "FKOIT");
    for (const y of [2.0, 2.32, 2.62]) tube(ALU, [-HALF + 0.07, y, RW], [HALF - 0.07, y, RW], 0.025, 6, null);
    for (const u of [-0.75, -0.3, 0.3, 0.75]) tube(ALU, [u, TOP, RW], [u, 2.62, RW], 0.02, 6, null);
    solid(ALU, -0.04, 0.04, 2.62, 3.0, RW - 0.04, RW + 0.04, "FKLR");
    solid(BLACK, -0.12, 0.12, 3.0, 3.05, RW - 0.06, RW + 0.06);
  }

  // ---- skirts under the bed: black tool boxes behind red / white bars, yellow step frame at the front
  if (!far) {
    const RW2 = [RED, WHITE];
    const lerp = (a, b, y) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    for (const s of [-1, 1]) {
      for (const [w0, w1] of [[-5.1, -3.5], [-8.25, -6.95]]) {
        ms(DARK, s, 0.8, 1.14, 0.5, 0.94, w0, w1, "FKOTD");
        card(BLACK, side(s), -w1 + 0.02, -w0 - 0.02, 0.87, 0.88, -0.105);
        for (const w of [w1 - 0.35, w0 + 0.35]) card(ALU, side(s), -w - 0.05, -w + 0.05, 0.82, 0.86, -0.104);
      }
      // front section: yellow step frame, then bars up to the diagonal before the rear wheels
      const [sf0, sf1, sr0, sr1] = [[-3.25, 0.47], [-3.45, 0.96], [-5.3, 0.47], [-5.15, 0.96]];
      bar(s, [-2.97, 0.47], [-2.97, 0.96], 0.05, 1, [YELLOW]);
      bar(s, [-2.97, 0.47], sf0, 0.05, 1, [YELLOW]);
      bar(s, sf0, sf1, 0.05, 1, [YELLOW]);
      for (const y of [0.64, 0.8]) ms(ALU, s, 0.95, U, y - 0.015, y + 0.015, -3.3, -3.0, "FKOT"); // treads
      for (const y of [0.5, 0.71, 0.93]) bar(s, [lerp(sf0, sf1, y), y], [lerp(sr0, sr1, y), y], 0.05, 0.25, RW2);
      bar(s, sr0, sr1, 0.05, 0.12, RW2);
      for (const w of [-3.95, -4.5]) bar(s, [w, 0.47], [w, 0.96], 0.045, 0.12, RW2);
      // rear section: diagonal behind the wheels to the rear end
      const [rf0, rf1] = [[-6.82, 0.47], [-6.62, 0.96]];
      for (const y of [0.5, 0.71, 0.93]) bar(s, [lerp(rf0, rf1, y), y], [-8.3, y], 0.05, 0.25, RW2);
      bar(s, rf0, rf1, 0.05, 0.12, RW2);
      for (const w of [-7.3, -7.82, -8.3]) bar(s, [w, 0.47], [w, 0.96], 0.045, 0.12, RW2);
      for (const w of [-3.6, -5.0, -7.0, -8.15]) ms(BLACK, s, 0.5, U - 0.04, 0.9, 0.98, w - 0.03, w + 0.03, "FKD"); // brackets
    }

    // ---- rear: chevron sill, black lamp bar with lamp clusters and chevron middle, plate, end mud flaps
    chevron(back, 0, HALF, 0.99, 1.14, 0.002);
    solid(BLACK, -HALF, HALF, 0.66, 0.92, BED1 - 0.06, BED1 + 0.12, "KTDLR");
    for (const s of [-1, 1]) {
      ms(BLACK, s, 0.42, 0.5, 0.92, 0.99, BED1, BED1 + 0.1, "KOI");
      for (const [c, u] of [[AMBER, 1.1], [RED, 0.93], [LAMP, 0.76]]) card(c, back, -s * u - 0.075, -s * u + 0.075, 0.71, 0.87, 0.065);
      card(DARK, back, -s * 0.935 - 0.27, -s * 0.935 + 0.27, 0.69, 0.89, 0.062);
      ms(BLACK, s, 0.72, 1.18, 0.28, 0.66, BED1 + 0.08, BED1 + 0.1, "FKOID"); // rubber flap
    }
    chevron(back, 0, 0.62, 0.69, 0.89, 0.062);
    solid(BLACK, -0.3, 0.3, 0.41, 0.66, BED1 - 0.045, BED1 - 0.01, "KLRD");
    card(RED, back, -0.29, 0.29, 0.42, 0.65, 0.047);
    card(LAMP, back, -0.25, 0.25, 0.45, 0.62, 0.05);
    write(BLACK, back, "70-8452", 0.08, 0, 0.5, 0.052, 0.42);
  }

  // ---- steel coils: axis across the truck, eye dark, X straps through the eye + two bands round, on wooden chocks
  const coil = (wc, W, R, r0) => {
    const yc = DECK + 0.12 + R;
    const n = far ? 8 : 24;
    const at = (r, u, a) => [u, yc + r * Math.sin(a), wc + r * Math.cos(a)];
    const ring = (c, ra, ua, rb, ub, inward = false, a0 = 0, a1 = 2 * Math.PI, m = n) => {
      for (let i = 0; i < m; i++) {
        const [t0, t1] = [a0 + ((a1 - a0) * i) / m, a0 + ((a1 - a0) * (i + 1)) / m];
        const pts = [at(ra, ua, t0), at(ra, ua, t1), at(rb, ub, t1), at(rb, ub, t0)];
        const mid = pts.reduce((s, p) => s.map((v, k) => v + p[k] / 4), [0, 0, 0]);
        face(c, pts, inward ? [mid[0], 2 * mid[1] - yc, 2 * mid[2] - wc] : [0, yc, wc]);
      }
    };
    if (far) {
      ring(COIL, R, -W / 2, R, W / 2);
      for (const e of [-1, 1]) {
        ring(COIL, r0, (e * W) / 2, R, (e * W) / 2);
        face(DARK, Array.from({ length: n }, (_, i) => at(r0, e * (W / 2 - 0.05), (i * 2 * Math.PI) / n)), [0, yc, wc]);
      }
      return;
    }
    const B = 0.03; // rounded outer edge
    ring(COIL, R, -W / 2 + B, R, W / 2 - B);
    ring(DARK, r0, -W / 2, r0, W / 2, true);
    const rs = [r0, r0 + 0.04, r0 + 0.14, R - 0.2, R - 0.09, R - B];
    for (const e of [-1, 1]) {
      ring(COIL, R, e * (W / 2 - B), R - B, (e * W) / 2);
      rs.slice(1).forEach((r, j) => ring(j % 2 ? COIL : COIL2, rs[j], (e * W) / 2, r, (e * W) / 2));
    }
    for (const u of [-W * 0.3, W * 0.3]) ring(STRAP, R + 0.006, u - 0.022, R + 0.006, u + 0.022);
    for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
      const da = (r) => 0.022 / r;
      ring(STRAP, R + 0.008, -W / 2, R + 0.008, W / 2, false, a - da(R), a + da(R), 1);
      ring(STRAP, r0 - 0.006, -W / 2, r0 - 0.006, W / 2, true, a - da(r0), a + da(r0), 1);
      for (const e of [-1, 1]) {
        const u = e * (W / 2 + 0.006);
        face(STRAP, [at(r0, u, a - da(r0)), at(r0, u, a + da(r0)), at(R, u, a + da(R)), at(R, u, a - da(R))], [0, yc, wc]);
      }
    }
    // wooden chocks front and back of the coil on two runner boards
    const b = DECK + 0.05;
    const surf = (o) => yc - Math.sqrt(R * R - o * o);
    for (const u of [-(W / 2 - 0.15), W / 2 - 0.15]) solid(WOOD, u - 0.06, u + 0.06, DECK, b, wc - 0.66, wc + 0.66, "FKLRT");
    for (const e of [-1, 1]) prism(WOOD, [[wc + e * 0.2, b], [wc + e * 0.58, b], [wc + e * 0.58, Math.min(b + 0.17, surf(0.58) - 0.01)], [wc + e * 0.3, surf(0.3) - 0.005]], -W / 2 - 0.08, W / 2 + 0.08);
    // chains from the eye to the bed sides
    for (const e of [-1, 1]) for (const o of [-0.3, 0.3]) tube(DARK, [e * (W / 2 - 0.02), yc - r0 + 0.02, wc], [e * (HALF - 0.06), TOP - 0.04, wc + o], 0.012, 3, null);
  };
  coil(-4.42, 1.15, 0.74, 0.27);
  coil(-6.97, 1.5, 0.8, 0.29);
}
