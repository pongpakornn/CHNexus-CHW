// 10-wheel decorated truck, part 2: box body, rear doors / lamp bar, box-side decor (see model-line-veh-truck10.mjs for T10)
//   Walls are flat: paint = cards a few mm proud, hardware (frame, lock bars, keepers, hinges) = chamfered slabs standing out of the wall.
import { T10 } from "./model-line-veh-truck10.mjs";

const [WHITE, GREY, SILVER, CHROME] = ["#f8f7f3", "#dcd9e0", "#a4abb1", "#e6e9ec"];
const [TEAL, AQUA, SKY, BLUE, PURPLE, PINK] = ["#149a92", "#93e8e2", "#3f9be0", "#1f3db5", "#8f49b8", "#e267c1"];
const [ORANGE, YELLOW, MAGENTA, RED] = ["#f0981c", "#f4d23c", "#c61d58", "#e22a2a"];
const [BLACK, DARK] = ["#1b1d20", "#34383d"];

const END = 0.53; // width of the teal ornament panel at both ends of a side
const POST = 0.1; // teal corner post of the rear face
const SKIRT = 1.1; // bottom of the black skirt rail under the deck
const BAR = [0.8, 1.22]; // rear lamp bar, bottom / top
const BAR_W = -9.15; // its front face (it sticks out behind the box, magenta ends)

/** g = { k, m, face, solid } from frame() */
export function box10(g, far) {
  const { face, solid } = g;
  const { BOX0, BOX1, DECK, TOP, HALF, FRAME } = T10;
  const REAR = -T10.L;
  const LEN = BOX0 - BOX1;
  const RAIL = TOP - 0.15; // teal top rail from here up
  /** the same box on side s (+1 / -1), u from a0 to b0 away from the middle · sides: Outer Inner instead of Left Right */
  const ms = (c, s, a0, b0, y0, y1, w0, w1, sides = "FKOITD") => solid(c, s > 0 ? a0 : -b0, s > 0 ? b0 : -a0, y0, y1, w0, w1, sides.replace("O", s > 0 ? "R" : "L").replace("I", s > 0 ? "L" : "R"));
  /** wall frames (a, y, d): a = along the wall, y = up, d = out of the wall */
  const sideF = (s) => (a, y, d) => [s * (HALF + d), y, BOX0 - a]; // a = metres back from the front of the box
  const rearF = (a, y, d) => [a, y, BOX1 - d];
  const barF = (a, y, d) => [a, y, REAR - d];
  const frontF = (a, y, d) => [a, y, BOX0 + d];
  const poly = (c, f, pts, d = 0) => face(c, pts.map(([a, y]) => f(a, y, d)), f(pts[0][0], pts[0][1], d - 1));
  const card = (c, f, a0, a1, y0, y1, d = 0) => poly(c, f, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]], d);
  const dia = (c, f, a, y, ha, hy, d) => poly(c, f, [[a - ha, y], [a, y - hy], [a + ha, y], [a, y + hy]], d);
  /** raised block on a wall: front face at depth d, pulled in by the chamfer ch, slanted flanks down to the wall */
  const slab = (c, f, a0, a1, y0, y1, d, ch = 0) => {
    const o = f((a0 + a1) / 2, (y0 + y1) / 2, 0);
    const b = [[a0, y0], [a1, y0], [a1, y1], [a0, y1]];
    const t = [[a0 + ch, y0 + ch], [a1 - ch, y0 + ch], [a1 - ch, y1 - ch], [a0 + ch, y1 - ch]];
    face(c, t.map(([a, y]) => f(a, y, d)), o);
    for (let i = 0; i < 4; i++) face(c, [f(...b[i], 0), f(...b[(i + 1) % 4], 0), f(...t[(i + 1) % 4], d), f(...t[i], d)], o);
  };
  /** round lamp / boss: n-gon cone, rim at depth d0, middle at d1 */
  const dome = (c, f, a, y, r, d0, d1, n = 10) => {
    for (let i = 0; i < n; i++) {
      const [p, q] = [i, i + 1].map((j) => [a + r * Math.cos((j * 2 * Math.PI) / n), y + r * Math.sin((j * 2 * Math.PI) / n)]);
      face(c, [f(...p, d0), f(...q, d0), f(a, y, d1)], f(a, y, d0 - 1));
    }
  };

  if (far) {
    solid(GREY, -HALF, HALF, DECK, TOP, BOX1, BOX0, "KLRT");
    solid(TEAL, -HALF - 0.012, HALF + 0.012, RAIL, TOP, BOX1 - 0.012, BOX0, "KLR");
    for (const f of [sideF(1), sideF(-1)]) {
      for (const a of [0, LEN - END]) card(TEAL, f, a, a + END, DECK, RAIL, 0.012);
      card(TEAL, f, END, LEN - END, 2.44, 2.64, 0.012);
      card(BLUE, f, END, LEN - END, 1.82, 1.96, 0.012);
    }
    card(TEAL, rearF, -HALF, HALF, 2.44, 2.64, 0.012);
    card(BLUE, rearF, -HALF, HALF, 1.82, 1.96, 0.012);
    card(MAGENTA, frontF, -HALF, HALF, DECK, TOP);
    face(MAGENTA, [[-HALF, TOP, BOX0], [HALF, TOP, BOX0], [HALF, TOP - 0.3, BOX0 + 0.5], [-HALF, TOP - 0.3, BOX0 + 0.5]], [0, TOP - 0.4, BOX0]);
    solid(BLACK, -HALF + 0.02, HALF - 0.02, FRAME[1], DECK, BAR_W, BOX0, "LRD");
    solid(ORANGE, -HALF, HALF, BAR[0], BAR[1], REAR, BAR_W, "KT");
    solid(MAGENTA, -HALF, HALF, BAR[0], BAR[1], REAR, BAR_W, "LR");
    for (const e of [-1, 1]) {
      card(RED, barF, e * 0.85 - 0.3, e * 0.85 + 0.3, 0.9, 1.12, 0.01);
      card(BLACK, barF, e * 0.86 - 0.37, e * 0.86 + 0.37, 0.12, BAR[0], -0.07);
    }
    card(WHITE, barF, -0.24, 0.24, 0.7, 0.92, 0.01);
    return;
  }

  // ---- one framed wall (both sides and the rear doors share it): white over grey panel, painted stripes, teal band with diamonds,
  //      silver frame, 4 lock bars with keepers, middle seam, 4 bullet hinges at each end
  const [Y0, Y1] = [DECK + 0.07, RAIL];
  const yf = (t) => Y1 - t * (Y1 - Y0); // t = 0 top of the panel, 1 bottom
  const wall = (f, a0, a1) => {
    const at = (t) => a0 + t * (a1 - a0);
    card(WHITE, f, a0, a1, yf(0.24), Y1);
    card(GREY, f, a0, a1, Y0, yf(0.24));
    for (const [c, t0, t1] of [[PINK, 0.425, 0.443], [AQUA, 0.452, 0.458], [TEAL, 0.458, 0.548], [AQUA, 0.548, 0.554], [PINK, 0.563, 0.581], [PINK, 0.645, 0.667], [PURPLE, 0.674, 0.682], [PINK, 0.7, 0.714], [PURPLE, 0.742, 0.75], [BLUE, 0.75, 0.812], [PURPLE, 0.812, 0.82], [PINK, 0.842, 0.864], [PURPLE, 0.871, 0.879], [PINK, 0.9, 0.914]])
      card(c, f, a0 + 0.04, a1 - 0.04, yf(t1), yf(t0), 0.004);
    const n = Math.round((a1 - a0) / 0.5);
    for (let i = 0; i < n; i++) { // band: big silver diamond with an aqua eye, small diamonds between
      const [a, y] = [at((i + 0.5) / n), yf(0.504)];
      dia(CHROME, f, a, y, 0.1, 0.04, 0.008);
      dia(TEAL, f, a, y, 0.04, 0.016, 0.011);
      for (const e of [-1, 1]) dia(AQUA, f, a + e * 0.155, y, 0.03, 0.022, 0.008);
      if (i) for (const e of [-1, 1]) dia(YELLOW, f, at(i / n), y + e * 0.03, 0.02, 0.014, 0.008);
    }
    for (const t of [0.3, 0.7]) { // chrome studs with wings on the blue band
      const [a, y] = [at(t), yf(0.781)];
      dome(CHROME, f, a, y, 0.03, 0.006, 0.03, 6);
      for (const e of [-1, 1]) poly(AQUA, f, [[a + e * 0.05, y], [a + e * 0.11, y + 0.012], [a + e * 0.2, y], [a + e * 0.11, y - 0.012]], 0.008);
    }
    const [W, D, C] = [0.065, 0.04, 0.016]; // frame tube
    slab(SILVER, f, a0, a1, Y1 - W, Y1, D, C);
    slab(SILVER, f, a0, a1, Y0, Y0 + W, D, C);
    slab(SILVER, f, a0, a0 + W, Y0 + W, Y1 - W, D, C);
    slab(SILVER, f, a1 - W, a1, Y0 + W, Y1 - W, D, C);
    for (const t of [0.17, 0.42, 0.58, 0.83]) {
      const a = at(t);
      slab(SILVER, f, a - 0.036, a + 0.036, Y0 + 0.03, Y1 - 0.03, 0.062, 0.02); // lock bar
      for (const y of [Y1 - 0.2, Y0 + 0.04]) slab(CHROME, f, a - 0.06, a + 0.06, y, y + 0.16, 0.085, 0.02); // cam keepers top / bottom
      for (const q of [0.35, 0.64]) slab(CHROME, f, a - 0.058, a + 0.058, yf(q) - 0.032, yf(q) + 0.032, 0.08, 0.016); // bar guides
    }
    for (const e of [-1, 1]) slab(SILVER, f, at(0.5) + e * 0.022 - 0.012, at(0.5) + e * 0.022 + 0.012, Y0 + W, Y1 - W, 0.028, 0.006); // door edges
    card(DARK, f, at(0.5) - 0.008, at(0.5) + 0.008, Y0 + W, Y1 - W, 0.005); // seam between them
    for (const [a, e] of [[a0, 1], [a1, -1]])
      for (const t of [0.08, 0.36, 0.63, 0.9]) { // hinge: strap from the post onto the door, pointed tip
        const y = yf(t);
        slab(CHROME, f, Math.min(a - e * 0.07, a + e * 0.2), Math.max(a - e * 0.07, a + e * 0.2), y - 0.04, y + 0.04, 0.062, 0.014);
        poly(CHROME, f, [[a + e * 0.19, y - 0.032], [a + e * 0.33, y], [a + e * 0.19, y + 0.032]], 0.045);
        dome(SILVER, f, a - e * 0.02, y, 0.02, 0.062, 0.075, 6); // pin
      }
  };
  /** corner colours on the top rail: yellow, aqua, pink, blue lines */
  const cap = (f, a0, a1, d) => {
    for (const [c, y0, y1] of [[YELLOW, 0.02, 0.075], [AQUA, 0.095, 0.115], [PINK, 0.13, 0.15], [BLUE, 0.215, 0.24]]) card(c, f, a0, a1, TOP - y1, TOP - y0, y1 > 0.15 ? 0.004 : d);
  };
  /** teal ornament panel: chain of blue / aqua diamonds with leaves, orange foot */
  const ornament = (f, a0, a1) => {
    const [c, h] = [(a0 + a1) / 2, (a1 - a0) / 2];
    card(TEAL, f, a0, a1, DECK + 0.09, RAIL);
    card(ORANGE, f, a0, a1, DECK, DECK + 0.09);
    cap(f, a0 + 0.03, a1 - 0.03, 0.016);
    for (const e of [-1, 1]) card(AQUA, f, c + e * (h - 0.045) - 0.006, c + e * (h - 0.045) + 0.006, DECK + 0.2, TOP - 0.36, 0.004); // border lines
    const [y0, n] = [DECK + 0.26, 4];
    const step = (TOP - 0.42 - y0) / n;
    for (let i = 0; i < n; i++) {
      const y = y0 + (i + 0.5) * step;
      dia(AQUA, f, c, y, h - 0.08, step * 0.5, 0.004);
      dia(BLUE, f, c, y, h - 0.12, step * 0.5 - 0.055, 0.007);
      dia(SKY, f, c, y, h - 0.19, step * 0.5 - 0.14, 0.01);
      dia(WHITE, f, c, y, 0.035, 0.05, 0.013);
      for (const e of [-1, 1]) { // leaves in the notches between two diamonds
        if (i) poly(BLUE, f, [[c + e * 0.05, y - step / 2], [c + e * (h - 0.07), y - step / 2 - 0.07], [c + e * (h - 0.07), y - step / 2 + 0.07]], 0.004);
        poly(WHITE, f, [[c + e * 0.07, y + step * 0.2], [c + e * 0.13, y + step * 0.2 + 0.04], [c + e * 0.07, y + step * 0.2 + 0.11], [c + e * 0.04, y + step * 0.2 + 0.05]], 0.013);
      }
    }
  };

  // ---- sides
  for (const s of [-1, 1]) {
    const f = sideF(s);
    ornament(f, 0, END);
    ornament(f, LEN - END, LEN);
    card(ORANGE, f, END, LEN - END, DECK, Y0);
    wall(f, END, LEN - END);
    card(AQUA, f, END, LEN - END, TOP - 0.085, TOP - 0.07, 0.016); // light line on the top rail
    // chrome hub ornament low at the front, dark rim
    const [ca, cy] = [END + 0.5, yf(0.77)];
    dome(DARK, f, ca, cy, 0.275, 0.012, 0.012, 16);
    for (let i = 0; i < 16; i++) {
      const [p, q] = [i, i + 1].map((j) => [Math.cos((j * Math.PI) / 8), Math.sin((j * Math.PI) / 8)]);
      const at = (v, r, d) => f(ca + v[0] * r, cy + v[1] * r, d);
      face(i % 2 ? CHROME : SILVER, [at(p, 0.24, 0.02), at(q, 0.24, 0.02), at(q, 0.13, 0.075), at(p, 0.13, 0.075)], f(ca, cy, -1));
      face(CHROME, [at(p, 0.13, 0.075), at(q, 0.13, 0.075), f(ca, cy, 0.095)], f(ca, cy, -1));
    }
    // "V" plate low at the rear
    const [va, vt, vb] = [LEN - END - 0.82, yf(0.71), yf(0.85)];
    poly(BLACK, f, [[va, vb], [va + 0.45, vb], [va + 0.62, vt], [va, vt]], 0.008);
    for (const e of [0, 1]) poly(WHITE, f, [[va + 0.06 + e * 0.3, vt - 0.05], [va + 0.16 + e * 0.3, vt - 0.05], [va + 0.27, vb + 0.05], [va + 0.19, vb + 0.05]], 0.012);
    // deck edge: yellow rail with blue / purple slanted blocks, black skirt with marker lamps, magenta nose block
    for (let a = 0.02, i = 0; a < LEN - 0.14; a += 0.16, i++) poly(i % 2 ? PURPLE : BLUE, f, [[a, DECK - 0.07], [a + 0.08, DECK - 0.07], [a + 0.12, DECK - 0.01], [a + 0.04, DECK - 0.01]], 0.016);
    for (const a of [0.62, 2.9, 4.95, 6.05]) {
      slab(RED, f, a - 0.09, a + 0.09, SKIRT + 0.025, SKIRT + 0.095, 0.02, 0.01);
      card(YELLOW, f, a - 0.025, a + 0.025, SKIRT + 0.045, SKIRT + 0.075, 0.024);
    }
    slab(MAGENTA, f, 0, 0.3, SKIRT, DECK - 0.08, 0.014, 0.012);
    ms(BLACK, s, HALF - 0.04, HALF, SKIRT, DECK - 0.08, BAR_W, BOX0, "OIDF"); // skirt rail
    ms(BLACK, s, 0.3, 0.46, FRAME[1], DECK - 0.1, BOX1 + 0.1, BOX0, "OIFK"); // bearer on the chassis rail
    // ladder under the rear corner
    for (const w of [BAR_W + 0.07, BAR_W + 0.5]) ms(WHITE, s, HALF - 0.06, HALF - 0.025, 0.6, SKIRT, w - 0.018, w + 0.018, "FKOID");
    for (const y of [0.62, 0.8, 0.98]) ms(CHROME, s, HALF - 0.06, HALF - 0.025, y - 0.016, y + 0.016, BAR_W + 0.088, BAR_W + 0.482, "OITD");
    // front edge of the box: magenta corner cap down to the deck
    ms(MAGENTA, s, HALF - 0.03, HALF + 0.014, DECK, TOP - 0.8, BOX0, BOX0 + 0.03, "FOID");
  }
  for (let i = 0; i < 13; i++) { const w = BOX0 - 0.1 - (i * (LEN - 0.2)) / 12; solid(BLACK, -HALF + 0.07, HALF - 0.07, DECK - 0.1, DECK - 0.01, w - 0.04, w + 0.04, "FKD"); } // cross members
  solid(DARK, -HALF, HALF, DECK - 0.01, DECK, BOX1, BOX0, "D"); // floor from below
  solid(YELLOW, -HALF - 0.012, HALF + 0.012, DECK - 0.08, DECK, BOX1 - 0.012, BOX0, "KLRD"); // deck edge rail
  solid(TEAL, -HALF - 0.012, HALF + 0.012, RAIL, TOP, BOX1 - 0.012, BOX0, "KLRT"); // top rail
  solid(GREY, -HALF + 0.07, HALF - 0.07, TOP, TOP + 0.012, BOX1 + 0.07, BOX0 - 0.07, "TFKLR"); // roof skin

  // ---- rear: teal corner posts with a diamond chain, two doors (4 lock bars), deck edge pattern
  for (const e of [-1, 1]) {
    const [a0, a1] = e > 0 ? [HALF - POST, HALF] : [-HALF, -HALF + POST];
    card(TEAL, rearF, a0, a1, DECK + 0.07, RAIL);
    cap(rearF, a0, a1, 0.016);
    for (let y = DECK + 0.3, i = 0; y < TOP - 0.4; y += 0.24, i++) dia(i % 2 ? AQUA : BLUE, rearF, (a0 + a1) / 2, y, 0.028, 0.06, 0.004);
  }
  card(ORANGE, rearF, -HALF, HALF, DECK, Y0);
  wall(rearF, -HALF + POST, HALF - POST);
  card(AQUA, rearF, -HALF + POST, HALF - POST, TOP - 0.085, TOP - 0.07, 0.016);
  for (let a = -HALF + 0.03, i = 0; a < HALF - 0.14; a += 0.16, i++) poly(i % 2 ? PURPLE : BLUE, rearF, [[a, DECK - 0.07], [a + 0.08, DECK - 0.07], [a + 0.12, DECK - 0.01], [a + 0.04, DECK - 0.01]], 0.016);

  // ---- rear lamp bar: orange with slanted yellow / purple / pink stripes (a V in the middle), magenta ends, two lamp housings with 4 round lamps,
  //      white plate in a dark frame, yellow reflectors, under-run bar, big mud flaps
  solid(ORANGE, -HALF, HALF, BAR[0], BAR[1], REAR, BAR_W, "KTD");
  solid(MAGENTA, -HALF, HALF, BAR[0], BAR[1], REAR, BAR_W, "LR");
  solid(BLACK, -HALF, HALF, BAR[0], BAR[1], REAR, BAR_W, "F");
  solid(ORANGE, -0.42, 0.42, 0.58, BAR[0], REAR, REAR + 0.12, "KLRDF");
  for (const e of [-1, 1]) {
    for (let a = 0, i = 0; a < HALF - 0.3; a += 0.085, i++) { // the V
      const lean = Math.min(0.22, HALF - 0.055 - a);
      poly([YELLOW, PURPLE, PINK][i % 3], barF, [[e * a, BAR[0] + 0.01], [e * (a + 0.055), BAR[0] + 0.01], [e * (a + 0.055 + lean), BAR[1] - 0.01], [e * (a + lean), BAR[1] - 0.01]], 0.004);
    }
    for (let i = 0; i < 4; i++) poly([PURPLE, YELLOW, PINK][i % 3], barF, [[e * (0.08 + i * 0.085), 0.59], [e * (0.135 + i * 0.085), 0.59], [e * (0.105 + i * 0.085), 0.65], [e * (0.05 + i * 0.085), 0.65]], 0.004); // under the plate
    const [h0, h1] = e > 0 ? [0.5, 1.2] : [-1.2, -0.5];
    slab(CHROME, barF, h0 - 0.02, h1 + 0.02, 0.86, 1.16, 0.022, 0.008);
    slab(DARK, barF, h0, h1, 0.88, 1.14, 0.032, 0.008);
    [CHROME, RED, RED, ORANGE].forEach((c, j) => { // white reverse lamp inside, two reds, amber outside
      const a = e * (0.595 + j * 0.17);
      dome(BLACK, barF, a, 1.01, 0.078, 0.034, 0.034, 12);
      dome(c, barF, a, 1.01, 0.066, 0.036, 0.062, 12);
      if (c === RED) dome(PINK, barF, a, 1.01, 0.02, 0.058, 0.068, 6); // bulb glint
    });
    solid(DARK, h0 + 0.1, h1 - 0.1, 0.66, BAR[0], REAR, REAR + 0.06, "KLRD");
    card(YELLOW, barF, h0 + 0.12, h1 - 0.12, 0.68, 0.78, 0.004);
    ms(BLACK, e, 0.3, 0.38, 0.56, FRAME[1], BOX1 + 0.05, BOX1 + 0.13, "FKOI"); // hanger of the under-run bar
    ms(BLACK, e, 0.49, 1.235, 0.12, BAR[0], REAR + 0.07, REAR + 0.09, "FKOID"); // mud flap
    card(DARK, barF, e * 0.86 - 0.34, e * 0.86 + 0.34, 0.15, 0.21, -0.066); // its weight strip
    for (const u of [0.68, 1.04]) ms(SILVER, e, u - 0.02, u + 0.02, 0.6, BAR[0] - 0.02, REAR + 0.062, REAR + 0.07, "KOI"); // flap straps
  }
  slab(DARK, barF, -0.31, 0.31, 0.62, 0.98, 0.03, 0.01);
  card(WHITE, barF, -0.25, 0.25, 0.68, 0.92, 0.034);
  solid(BLACK, -1.15, 1.15, 0.44, 0.56, BOX1 + 0.03, BOX1 + 0.15); // under-run bar

  // ---- front of the box: magenta over blue, yellow uprights, magenta wind deflector over the cab roof
  card(MAGENTA, frontF, -HALF, HALF, 3.0, TOP);
  card(BLUE, frontF, -HALF, HALF, DECK, 3.0);
  for (const e of [-1, 1]) card(YELLOW, frontF, e * (HALF - 0.2) - 0.07, e * (HALF - 0.2) + 0.07, DECK, 3.0, 0.004);
  const V = [[TOP, BOX0], [TOP - 0.3, BOX0 + 0.5], [TOP - 0.8, BOX0]]; // shortcut: reaches 0.25 m over the cab roof (gap to the cab is 0.25), lower its tip if the cab part grows above ~3.4 m there
  for (const [p, q] of [[V[0], V[1]], [V[1], V[2]]]) face(MAGENTA, [[-HALF, ...p], [HALF, ...p], [HALF, ...q], [-HALF, ...q]], [0, TOP - 0.4, BOX0]);
  for (const e of [-1, 1]) face(MAGENTA, V.map((p) => [e * HALF, ...p]), [0, TOP - 0.4, BOX0 + 0.1]);
}
