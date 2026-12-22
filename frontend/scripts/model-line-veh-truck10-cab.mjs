// 10-wheel decorated truck, part 1: cab, chassis, wheels (see model-line-veh-truck10.mjs for the shared sizes T10)
//   Teal Hino-style tilt cab with the "แต่ง" decor of นนท์'s sheet: lamp crown, flame, whips, ribbed chrome stacks, horns, purple lamp bumper, flag fans, black wings.
//   Stops at the cab back (w = T10.CAB) + ladder in the gap; the chassis, tanks, skirts, guards, flaps and all 10 wheels run the full length.
import { letters } from "./model-line-equip.mjs";
import { T10 } from "./model-line-veh-truck10.mjs";

const [TEAL, TEAL_D, BLUE, PURPLE] = ["#17a398", "#0c6b65", "#1b8fc4", "#7a3fc9"];
const [CHROME, SILVER, CREAM, WHITE, LENS, SHADE] = ["#dfe3e6", "#b4babf", "#e4dfcb", "#f4f5f2", "#cfe6f2", "#8f969b"];
const [BLACK, DARK, TYRE, TREAD, GLASS] = ["#17191b", "#2e3135", "#2a2c2f", "#3b3e42", "#1d2a33"];
const [ORANGE, YELLOW, RED, GREEN, PINK] = ["#f07a16", "#f4cf23", "#d8232b", "#5fc21f", "#e23c8f"];

/** g = { k, m, face, solid } from frame() */
export function cab10(g, far) {
  const { k, m, face, solid } = g;
  const { L, CAB, BOX0, AX_F, AX_R1, AX_R2, R, FRAME: [F0, F1] } = T10;
  const H = T10.CAB_HALF;
  const TAU = 2 * Math.PI;
  /** the same box on side s (+1 / -1), u from a0 to b0 away from the middle · sides: Outer Inner instead of Left Right */
  const ms = (c, s, a0, b0, y0, y1, w0, w1, sides = "FKOITD") => solid(c, s > 0 ? a0 : -b0, s > 0 ? b0 : -a0, y0, y1, w0, w1, sides.replace("O", s > 0 ? "R" : "L").replace("I", s > 0 ? "L" : "R"));
  /** solid of revolution round the axis ax (0 = u, 1 = y, 2 = w) through o: profile [[radius, along], ...] · faces look away from `inside` · c = colour or (segment, band) => colour */
  const lathe = (c, o, ax, prof, n, inside = o) => {
    const at = (r, t, a) => (ax === 0 ? [o[0] + t, o[1] + r * Math.sin(a), o[2] + r * Math.cos(a)] : ax === 1 ? [o[0] + r * Math.cos(a), o[1] + t, o[2] + r * Math.sin(a)] : [o[0] + r * Math.cos(a), o[1] + r * Math.sin(a), o[2] + t]);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < prof.length - 1; j++) {
        const [[r0, t0], [r1, t1]] = [prof[j], prof[j + 1]];
        const [a0, a1] = [(i * TAU) / n, ((i + 1) * TAU) / n];
        const pts = [at(r0, t0, a0), at(r0, t0, a1), at(r1, t1, a1), at(r1, t1, a0)];
        if (r0 < 1e-6) pts.splice(0, 1);
        else if (r1 < 1e-6) pts.splice(2, 1);
        face(typeof c === "function" ? c(i, j) : c, pts, inside);
      }
  };
  /** flat round disc (n-gon) at o, normal along axis ax towards +dir */
  const disc = (c, o, ax, r, n, dir) => {
    const back = o.map((v, i) => (i === ax ? v - dir : v));
    face(c, Array.from({ length: n }, (_, e) => { const a = (e * TAU) / n; return ax === 0 ? [o[0], o[1] + r * Math.sin(a), o[2] + r * Math.cos(a)] : ax === 1 ? [o[0] + r * Math.cos(a), o[1], o[2] + r * Math.sin(a)] : [o[0] + r * Math.cos(a), o[1] + r * Math.sin(a), o[2]]; }), back);
  };
  /** loft of rounded plans stacked in y: levels [y, wFront, wBack, halfWidth, cornerRadius], front corners rounded */
  const plan = ([y, wf, wb, h, r], n) => {
    const pts = [[-h, y, wb]];
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([-h + r - r * Math.cos(t), y, wf - r + r * Math.sin(t)]); }
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([h - r + r * Math.sin(t), y, wf - r + r * Math.cos(t)]); }
    pts.push([h, y, wb]);
    return pts;
  };
  const loft = (color, levels, n, cap) => {
    const rings = levels.map((l) => plan(l, n));
    const mid = [0, (levels[0][0] + levels.at(-1)[0]) / 2, (levels[0][1] + levels[0][2]) / 2];
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < rings[j].length - 1; i++) face(typeof color === "function" ? color(j) : color, [rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]], mid);
    if (cap) face(cap, rings.at(-1), [0, -9, mid[2]]);
  };
  const front = (s, y, d) => [s, y, d]; // panel frame of the front: d = w
  const card = (c, s0, s1, y0, y1, d) => face(c, [front(s0, y0, d), front(s1, y0, d), front(s1, y1, d), front(s0, y1, d)], [0, (y0 + y1) / 2, d - 1]);
  const write = (c, str, size, s, y, d, width) => letters(str, size, width).forEach((t) => face(c, t.map(([p, q]) => front(s + p, y + q, d)), [s, y, d - 1]));

  // ---- cab geometry shared by glass and trim
  const [BELT, EAVE, ROOF] = [2.02, 2.9, 3.12]; // bottom of the windscreen, top of it, roof
  const WB = AX_F + 0.69; // back of the bumper = front of the wheel arch
  const slope = (y) => -0.08 - ((y - BELT) / (EAVE - BELT)) * 0.34 + 0.008; // w of the windscreen at height y
  const hw = (y) => (y <= BELT ? H : H - ((y - BELT) / (EAVE - BELT)) * 0.04); // half width of the cab at height y
  /** polygon on cab side s from [w, y] points, d out of the skin */
  const sp = (c, s, pts, d = 0.005) => face(c, pts.map(([w, y]) => [s * (hw(y) + d), y, w]), [0, 2, -1.2]);
  const pane = (c, s, w0, w1, y0, y1, d) => sp(c, s, [[w0, y0], [w1, y0], [w1, y1], [w0, y1]], d);

  // ---- wheels (photos: silver steel rim, ring of round holes, lug nuts, charcoal tyre with tread) · 2 front singles + 2 x 2 rear twins = 10
  //      the segment count is a multiple of 4, so one corner of the tyre is straight down: the tyre stands on y = 0
  const wheel = (u, w, wid, kind) => {
    const [s, h, o] = [Math.sign(u), wid / 2, [u, R, w]];
    if (far) {
      lathe(TYRE, o, 0, [[R, s * h], [R, -s * h]], 8);
      disc(TYRE, [u + s * h, R, w], 0, R, 8, s);
      disc(SILVER, [u + s * (h + 0.004), R, w], 0, 0.34, 8, s);
      return;
    }
    if (kind === "inner") { lathe((q, j) => (j === 1 && q % 2 ? TREAD : TYRE), o, 0, [[0.36, s * h], [R, s * (h - 0.05)], [R, -s * (h - 0.05)], [0.4, -s * h]], 16); return; }
    lathe((q, j) => (j === 5 ? BLACK : j === 4 || j === 6 ? TREAD : ((j === 2 || j === 3) && q % 2) || ((j === 7 || j === 8) && (q + 1) % 2) ? TREAD : TYRE), o, 0,
      [[0.36, s * h], [0.45, s * h], [0.51, s * (h - 0.02)], [R, s * (h - 0.07)], [R, s * 0.02], [R - 0.015, s * 0.02], [R - 0.015, -s * 0.02], [R, -s * 0.02], [R, -s * (h - 0.07)], [0.47, -s * (h - 0.01)]], 20);
    // rim = same 20 sides as the tyre (no see-through sliver): bright outer lip, slope into a recessed hole channel, raised dish with the lug nuts
    const f = s * (h - (kind === "front" ? 0.07 : 0.14)); // floor of the hole channel: rear rims are dished deep
    const d = f + s * 0.035; // raised dish
    const hub = kind === "front" ? [[0.11, d], [0.1, d + s * 0.07], [0.06, d + s * 0.09], [0, d + s * 0.09]] : [[0.13, d], [0.12, d + s * 0.09], [0, d + s * 0.09]];
    lathe((q, j) => (j === 0 ? CHROME : j === 1 ? SHADE : SILVER), o, 0, [[0.36, s * h], [0.345, s * (h - 0.02)], [0.335, f], [0.235, f], [0.215, d], ...hub], 20, [u - s * 3, R, w]);
    const dots = (rr, rad, t0, cnt, t, sides, ring) => { // round hole: dark disc, grey collar under it = reads as pressed into the steel
      for (let j = 0; j < cnt; j++) {
        const a = t0 + (j * TAU) / cnt;
        if (ring) disc(SHADE, [u + t + s * 0.002, R + rr * Math.sin(a), w + rr * Math.cos(a)], 0, ring, sides, s);
        disc(BLACK, [u + t + s * 0.004, R + rr * Math.sin(a), w + rr * Math.cos(a)], 0, rad, sides, s);
      }
    };
    dots(0.285, 0.037, 0.157, 10, f, 10, kind === "front" ? 0.047 : 0); // collar on the front rims only (tris)
    dots(0.155, 0.017, 0, 10, d, 6, 0);
  };
  for (const s of [-1, 1]) {
    wheel(s * 1.0, AX_F, 0.3, "front");
    for (const w of [AX_R1, AX_R2]) {
      if (far) { wheel(s * 0.93, w, 0.6, "rear"); continue; }
      wheel(s * 0.77, w, 0.28, "inner");
      wheel(s * 1.08, w, 0.28, "rear");
    }
  }

  // ---- chassis: black frame rails, engine, axles, skirt box under the box front, fuel tank, battery box, air tanks, tandem guard, mud flaps
  solid(BLACK, -0.43, 0.43, F0, F1, -L + 0.15, -0.66, far ? "LRK" : "LRKD");
  for (const s of [-1, 1]) {
    ms(CREAM, s, 0.72, 1.24, 0.5, 1.22, -4.2, -2.8, far ? "O" : "FKOD"); // side skirt / step box
    ms(BLACK, s, 0.6, 1.25, 0.1, 1.0, AX_R2 - 0.72, AX_R2 - 0.7, far ? "K" : "FKOI"); // flap behind the tandem
  }
  if (!far) {
    solid(BLACK, -0.8, 0.8, 0.45, 1.22, CAB, WB, "LRDK"); // engine under the cab
    for (const w of [AX_F, AX_R1, AX_R2]) lathe(DARK, [0, R, w], 0, [[0.09, -0.75], [0.09, 0.75]], 6); // axles
    for (const w of [AX_R1, AX_R2]) lathe(DARK, [0, R, w], 0, [[0, -0.24], [0.21, -0.1], [0.21, 0.1], [0, 0.24]], 6); // differentials
    lathe(DARK, [0, R + 0.05, AX_R1], 2, [[0.05, 0], [0.05, -AX_R1 + CAB]], 4); // prop shaft
    for (const s of [-1, 1]) {
      ms(SILVER, s, 0.72, 1.245, 1.06, 1.22, -4.21, -2.79, "FKO"); // skirt: top band, teal lines
      for (const y of [0.74, 0.86]) ms(TEAL, s, 1.24, 1.246, y, y + 0.05, -4.2, -2.8, "O");
      for (const w of [-4.2, -2.8]) k.wire(WHITE, m(s * 1.25, 0.5, w), m(s * 1.25, 1.24, w), 0.02);
      k.wire(WHITE, m(s * 1.25, 1.24, -4.2), m(s * 1.25, 1.24, -2.8), 0.02);
      ms(BLACK, s, 0.8, 1.24, 0.1, 0.92, AX_F - 0.74, AX_F - 0.72, "FKOI"); // flap behind the front wheel
      ms(BLACK, s, 0.6, 1.24, 1.12, 1.16, AX_R2 - 0.7, AX_R1 + 0.7, "FKOD"); // plate over the tandem
      // white tube guard round the tandem
      const guard = [[AX_R1 + 0.82, 0.7], [AX_R1 + 0.6, 1.1], [AX_R2 - 0.56, 1.1], [AX_R2 - 0.68, 0.72]];
      for (let i = 0; i < 3; i++) k.wire(WHITE, m(s * 1.26, guard[i][1], guard[i][0]), m(s * 1.26, guard[i + 1][1], guard[i + 1][0]), 0.028);
    }
    // left: round fuel tank with straps · right: battery box + two air tanks
    lathe(SILVER, [0.9, 0.74, -5.3], 2, [[0, 0], [0.26, 0.03], [0.3, 0.06], [0.3, 0.84], [0.26, 0.87], [0, 0.9]], 10, [0.9, 0.74, -4.85]);
    for (const w of [-5.05, -4.65]) lathe(DARK, [0.9, 0.74, w], 2, [[0.306, -0.025], [0.306, 0.025]], 10);
    lathe(CHROME, [1.1, 1.02, -4.6], 1, [[0.05, 0], [0.05, 0.04], [0, 0.04]], 6, [1.1, 0.9, -4.6]); // filler cap
    solid(DARK, -1.22, -0.66, 0.52, 1.0, -4.95, -4.35);
    solid(CHROME, -1.23, -0.65, 1.0, 1.03, -4.96, -4.34, "FKLRT");
    for (const y of [0.64, 0.92]) lathe(SILVER, [-0.95, y, -5.45], 2, [[0, 0], [0.12, 0.03], [0.12, 0.37], [0, 0.4]], 8, [-0.95, y, -5.25]);
  }

  // ---- cab body: rounded loft · lower panel, raked windscreen, header, roof · bumper below it
  const n = far ? 1 : 4;
  loft(TEAL, [[1.22, -0.06, CAB, H, 0.14], [BELT, -0.08, CAB, H, 0.16], [EAVE, -0.42, CAB, H - 0.04, 0.2], [3.05, -0.5, CAB, H - 0.08, 0.22], [ROOF, -0.64, CAB, H - 0.16, 0.22]], n, TEAL);
  solid(TEAL, -H + 0.04, H - 0.04, 1.22, ROOF - 0.04, CAB, CAB + 0.1, "K");
  loft((j) => [CHROME, PURPLE, BLUE][j], [[0.36, 0, WB, H, 0.14], [0.5, 0, WB, H, 0.14], [0.8, 0, WB, H, 0.14], [1.22, -0.02, WB, H, 0.14]], n, false);
  face(GLASS, [[-1.0, BELT + 0.05, slope(BELT + 0.05)], [1.0, BELT + 0.05, slope(BELT + 0.05)], [0.94, EAVE - 0.04, slope(EAVE - 0.04)], [-0.94, EAVE - 0.04, slope(EAVE - 0.04)]], [0, 2.4, -1]);
  const glassSide = (c, s, y0, y1, wb, d) => sp(c, s, [[wb, y0], [slope(y0) - 0.3, y0], [slope(y1) - 0.3, y1], [wb, y1]], d); // front edge along the A-pillar
  // lamp board over the windscreen, flame on top · grille · black wings beside the bumper + spoiler under it
  solid(BLACK, -1.12, 1.12, 2.84, 3.52, -0.44, -0.3, far ? "FLRT" : "FKLRTD");
  solid(ORANGE, -0.34, 0.34, 3.52, far ? 3.82 : 3.74, -0.44, -0.3, "FKLRT");
  face(CHROME, [[-0.9, 1.28, -0.05], [0.9, 1.28, -0.05], [1.02, 1.82, -0.05], [-1.02, 1.82, -0.05]], [0, 1.5, -1]);
  solid(BLACK, -H, H, 0.1, 0.38, -0.1, -0.06, "FLR");
  for (const s of [-1, 1]) {
    const wing = [[s * 1.08, 0.1, -0.1], [s * 1.66, 0.12, -0.34], [s * 1.66, 1.28, -0.34], [s * 1.08, 1.3, -0.1]];
    face(BLACK, wing, [0, 0.7, -3]);
    face(BLACK, wing, [0, 0.7, 3]);
    glassSide(GLASS, s, 2.16, EAVE - 0.07, -1.5, 0.008);
    ms(BLACK, s, 0.85, H, 0.42, 1.22, CAB, AX_F - 0.69, far ? "O" : "FKOD"); // step box behind the wheel
  }
  if (far) { card(LENS, -1.05, 1.05, 2.9, 3.46, -0.296); card(LENS, -0.98, 0.98, 0.56, 0.74, 0.004); return; }

  // ---- lamp crown: three rows of chrome lamps + a row of small red ones on the board, white / yellow blossoms and the orange flame on top
  const lamp = (u, y, w, r, lens) => {
    lathe(CHROME, [u, y, w], 2, [[r, 0], [r, 0.05], [r * 0.72, 0.05]], 8);
    lathe(lens, [u, y, w], 2, [[r * 0.72, 0.05], [0, 0.072]], 8);
  };
  for (const [y, cnt, r, lens] of [[2.95, 12, 0.085, LENS], [3.125, 11, 0.085, LENS], [3.265, 12, 0.05, RED], [3.41, 12, 0.085, LENS]])
    for (let i = 0; i < cnt; i++) lamp((i - (cnt - 1) / 2) * 0.186, y, -0.3, r, lens);
  for (const s of [-1, 1])
    for (let i = 0; i < 18; i++) {
      const [row, j] = [i % 2, i >> 1]; // front row on the board, back row higher behind it
      lathe(i % 5 === 3 ? YELLOW : WHITE, [s * (0.42 + j * 0.082 + row * 0.04), 3.575 + row * 0.1 + 0.03 * ((i * 7) % 3), -0.34 - row * 0.09], 1, [[0, -0.075], [0.07, 0], [0, 0.075]], 4);
    }
  [[-0.26, 0.1], [-0.13, 0.2], [0, 0.14], [0.13, 0.22], [0.26, 0.11]].forEach(([u, h], i) => {
    const tip = [u + (i % 2 ? 0.03 : -0.03), 3.74 + h, -0.37];
    const base = [[u - 0.08, 3.74, -0.3], [u + 0.08, 3.74, -0.3], [u + 0.08, 3.74, -0.44], [u - 0.08, 3.74, -0.44]];
    for (let e = 0; e < 4; e++) face(ORANGE, [base[e], base[(e + 1) % 4], tip], [u, 3.74, -0.37]);
    face(YELLOW, [[u - 0.05, 3.54, -0.296], [u + 0.05, 3.54, -0.296], [u, 3.66 + h * 0.5, -0.296]], [u, 3.6, -1]);
  });
  // whip antennas from the roof corners, bending in and back
  for (const s of [-1, 1]) {
    const at = (t) => m(s * (1.12 - 0.5 * t * t), 3.0 + 1.5 * t, -0.5 - 0.3 * t * t);
    for (let i = 0; i < 6; i++) k.wire(DARK, at(i / 6), at((i + 1) / 6), 0.012);
  }
  // roof: two beacons, twin chrome horn trumpets on each gutter
  for (const u of [-0.45, 0.45]) {
    lathe(CHROME, [u, ROOF, -1.5], 1, [[0.1, 0], [0.1, 0.04]], 8);
    lathe(ORANGE, [u, ROOF, -1.5], 1, [[0.085, 0.04], [0.085, 0.15], [0, 0.17]], 8);
  }
  for (const s of [-1, 1])
    for (const y of [3.0, 3.17]) {
      lathe(CHROME, [s * 1.2, y, -1.25], 2, [[0, 0], [0.03, 0.02], [0.03, 0.6], [0.045, 0.8], [0.085, 0.95]], 8, [s * 1.2, y, -0.8]);
      disc(BLACK, [s * 1.2, y, -0.31], 2, 0.07, 8, 1);
    }

  // ---- front: visor band, reflections, sticker, wipers, cowl ledge with the three white mascots, ribbed chrome stacks beside the windscreen
  const onGlass = (c, pts, d) => face(c, pts.map(([u, y]) => [u, y, slope(y) + d]), [0, 2.4, -1]);
  onGlass(BLACK, [[-0.95, 2.66], [0.95, 2.66], [0.94, EAVE - 0.04], [-0.94, EAVE - 0.04]], 0.003);
  for (const [u, wd] of [[-0.42, 0.2], [-0.12, 0.09], [0.3, 0.16]]) onGlass(WHITE, [[u, BELT + 0.07], [u + wd, BELT + 0.07], [u + wd + 0.3, 2.64], [u + 0.3, 2.64]], 0.003);
  onGlass(YELLOW, [[-0.93, 2.12], [-0.75, 2.12], [-0.75, 2.3], [-0.93, 2.3]], 0.005);
  onGlass(BLACK, [[-0.89, 2.15], [-0.79, 2.15], [-0.84, 2.27]], 0.007);
  for (const u of [-0.55, 0.15]) onGlass(BLACK, [[u, BELT + 0.07], [u + 0.6, 2.2], [u + 0.6, 2.225], [u, BELT + 0.095]], 0.008);
  solid(BLACK, -1.02, 1.02, BELT - 0.02, BELT + 0.05, -0.14, -0.02, "FLRT");
  for (const u of [0.38, 0.57, 0.76]) {
    lathe(WHITE, [u, BELT + 0.05, -0.075], 1, [[0.04, 0], [0.058, 0.05], [0.042, 0.09], [0.062, 0.14], [0.04, 0.19], [0.05, 0.24], [0, 0.3]], 6, [u, BELT + 0.15, -0.075]);
    face(BLUE, [[u - 0.04, BELT + 0.15, -0.012], [u - 0.02, BELT + 0.13, -0.012], [u + 0.04, BELT + 0.21, -0.016], [u + 0.02, BELT + 0.23, -0.016]], [u, 2.2, -1]); // sash
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const y = BELT + 0.02 + i * 0.062;
      ms(CHROME, s, 1.0, 1.26, y, y + 0.042, slope(y) + 0.02, slope(y) + 0.12, "FOITD");
    }
    face(DARK, [[s * 1.02, BELT, slope(BELT) + 0.04], [s * 1.24, BELT, slope(BELT) + 0.04], [s * 1.24, EAVE - 0.02, slope(EAVE) + 0.04], [s * 1.02, EAVE - 0.02, slope(EAVE) + 0.04]], [0, 2.4, -2]);
    face(DARK, [[s * 1.25, BELT, slope(BELT) + 0.03], [s * 1.25, BELT, slope(BELT) + 0.1], [s * 1.25, EAVE - 0.02, slope(EAVE) + 0.1], [s * 1.25, EAVE - 0.02, slope(EAVE) + 0.03]], [0, 2.4, -0.2]);
  }
  // teal panel: grab bar + small lettering · chrome grille with bars and the round emblem
  k.wire(CHROME, m(-0.5, 1.95, -0.02), m(0.5, 1.95, -0.02), 0.014);
  for (const u of [-0.5, 0.5]) k.wire(CHROME, m(u, 1.95, -0.02), m(u, 1.95, -0.075), 0.014);
  write(WHITE, "HINO", 0.055, -0.82, 1.89, -0.068, 0.3);
  write(RED, "500", 0.055, 0.84, 1.89, -0.068, 0.2);
  face(DARK, [[-0.8, 1.35, -0.046], [0.8, 1.35, -0.046], [0.9, 1.75, -0.046], [-0.9, 1.75, -0.046]], [0, 1.5, -1]);
  for (const y of [1.42, 1.53, 1.64]) solid(CHROME, -0.81 - (y - 1.36) * 0.22, 0.81 + (y - 1.36) * 0.22, y, y + 0.055, -0.05, -0.025, "FTD");
  lathe(CHROME, [0, 1.56, -0.05], 2, [[0.2, 0], [0.2, 0.035], [0.14, 0.045]], 12);
  lathe(DARK, [0, 1.56, -0.05], 2, [[0.14, 0.045], [0, 0.045]], 12, [0, 1.56, -1]);
  card(CHROME, -0.115, 0.115, 1.535, 1.585, 0);
  // bumper: chrome centre with bars and the plate, headlamps in the blue corners, purple bar with 11 round lamps, amber corner lamps
  card(CHROME, -0.62, 0.62, 0.8, 1.22, 0.003);
  for (const y of [0.9, 1.1]) card(DARK, -0.6, 0.6, y, y + 0.03, 0.006);
  solid(CHROME, -0.24, 0.24, 0.84, 1.06, 0, 0.02, "FLRTD");
  card(WHITE, -0.21, 0.21, 0.87, 1.03, 0.023);
  for (const s of [-1, 1]) {
    card(CHROME, s * 0.86 - 0.2, s * 0.86 + 0.2, 0.84, 1.02, 0.004);
    card(LENS, s * 0.83 - 0.14, s * 0.83 + 0.14, 0.87, 0.99, 0.007);
    card(ORANGE, s * 1.02 - 0.03, s * 1.02 + 0.03, 0.87, 0.99, 0.007);
    pane(ORANGE, s, -0.5, -0.24, 1.3, 1.42, 0.008);
  }
  solid(PURPLE, -1.1, 1.1, 0.53, 0.77, 0, 0.07, "FLRTD");
  for (let i = -5; i <= 5; i++) lamp(i * 0.195, 0.65, 0.07, 0.085, LENS);
  solid(CHROME, -1.14, 1.14, 0.44, 0.5, 0, 0.09, "FLRTD");
  solid(BLACK, -H, H, 0.36, 1.22, WB, WB + 0.01, "K");
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) lathe(WHITE, [s * 1.13, 1.3 + i * 0.105, -0.06], 1, [[0, -0.045], [0.045, 0], [0, 0.045]], 4); // bead strings down the cab corners
  // flag fans on the bumper corners
  for (const s of [-1, 1]) {
    const o = [s * 1.2, 1.24, -0.07];
    k.wire(CHROME, m(o[0], 1.1, o[2]), m(o[0], 1.3, o[2]), 0.012);
    [GREEN, YELLOW, RED, PINK].forEach((c, i) => {
      const tip = (deg) => [o[0] + s * 0.5 * Math.sin((deg * Math.PI) / 180), o[1] + 0.5 * Math.cos((deg * Math.PI) / 180), o[2] + 0.004 * i];
      const blade = [[o[0], o[1], o[2] + 0.004 * i], tip(4 + i * 19), tip(20 + i * 19)];
      face(c, blade, [0, 1.3, -3]);
      face(c, blade, [0, 1.3, 3]);
    });
  }

  // ---- sides: door glass in a black frame with reflections, quarter panel, door lines, grey swoosh, chrome handle, white / silver sweep over the black arch, steps, mirrors, ladder
  for (const s of [-1, 1]) {
    glassSide(BLACK, s, 2.12, EAVE - 0.03, -1.54, 0.004);
    for (const [w, wd] of [[-0.95, 0.16], [-1.2, 0.07]]) sp(WHITE, s, [[w, 2.2], [w - wd, 2.2], [w - wd + 0.22, 2.74], [w + 0.22, 2.74]], 0.011);
    pane(TEAL_D, s, -2.12, -1.68, 2.08, 2.82, 0.004); // quarter panel
    pane(TEAL, s, -2.07, -1.73, 2.14, 2.76, 0.008);
    pane(TEAL_D, s, -1.6, -1.585, 1.5, EAVE); // door, rear edge
    pane(TEAL_D, s, -0.46, -0.445, 1.5, BELT + 0.1); // door, front edge
    sp(SILVER, s, [[-0.36, 1.58], [-1.0, 1.62], [-1.12, 1.96], [-0.36, 1.98]], 0.006); // swoosh
    for (const y of [1.74, 1.9]) ms(CHROME, s, H, H + 0.03, y, y + 0.06, -1.5, -1.2, "FKOTD"); // handle
    // wheel arch: black well + flare, silver and white bands sweeping over it to the cab back
    const pt = (deg, r) => [AX_F + r * Math.cos((deg * Math.PI) / 180), R + r * Math.sin((deg * Math.PI) / 180)]; // [w, y]
    const arc = Array.from({ length: 13 }, (_, i) => pt(i * 15, 0.69));
    face(BLACK, arc.map(([w, y]) => [s * 0.85, y, w]), [0, R, AX_F]);
    for (let i = 0; i < 12; i++) {
      const [[w0, y0], [w1, y1]] = [arc[i], arc[i + 1]];
      face(BLACK, [[s * 0.85, y0, w0], [s * H, y0, w0], [s * H, y1, w1], [s * 0.85, y1, w1]], [s, R + 3 * (y0 - R), AX_F + 3 * (w0 - AX_F)]);
      const ring = (c, r0, r1, d) => face(c, [pt(i * 15, r0), pt(i * 15 + 15, r0), pt(i * 15 + 15, r1), pt(i * 15, r1)].map(([w, y]) => [s * (H + d), y, w]), [0, R, AX_F]);
      ring(BLACK, 0.69, 0.78, 0.012);
      if (i < 2 || i > 5) continue;
      ring(SILVER, 0.78, 0.9, 0.006);
      ring(WHITE, 0.9, 0.96, 0.006);
    }
    pane(SILVER, s, CAB + 0.02, AX_F, R + 0.78, R + 0.9, 0.006);
    pane(WHITE, s, CAB + 0.02, AX_F, R + 0.9, R + 0.96, 0.006);
    for (const y of [0.5, 0.86]) ms(SILVER, s, 0.9, H + 0.03, y, y + 0.03, CAB + 0.05, AX_F - 0.72, "TFKOD"); // steps
    // mirrors: chrome arm from the roof corner, big head + round wide-angle one below, ahead of the cab front
    const arm = [[1.15, 2.96, -0.55], [1.5, 2.9, 0.12], [1.5, 2.02, 0.12], [1.22, 1.96, -0.3]];
    for (let i = 0; i < 3; i++) k.wire(CHROME, m(s * arm[i][0], arm[i][1], arm[i][2]), m(s * arm[i + 1][0], arm[i + 1][1], arm[i + 1][2]), 0.018);
    ms(CHROME, s, 1.4, 1.6, 2.3, 2.82, 0.08, 0.17);
    ms(GLASS, s, 1.42, 1.58, 2.33, 2.79, 0.077, 0.1, "K");
    ms(CHROME, s, 1.41, 1.59, 2.04, 2.24, 0.08, 0.17);
    ms(GLASS, s, 1.43, 1.57, 2.06, 2.22, 0.077, 0.1, "K");
    // ladder in the gap behind the cab
    for (const w of [CAB + 0.06, BOX0 + 0.04]) k.wire(SILVER, m(s * 1.21, 1.24, w), m(s * 1.21, 3.3, w), 0.016);
    for (let y = 1.45; y < 3.3; y += 0.3) k.wire(SILVER, m(s * 1.21, y, CAB + 0.06), m(s * 1.21, y, BOX0 + 0.04), 0.014);
  }
}
