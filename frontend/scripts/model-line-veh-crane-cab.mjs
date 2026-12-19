// HINO 500 crane truck, part 1: cab, chassis, wheels (sizes TC in model-line-veh-crane.mjs) · from นนท์'s 4-view sheet (2026-12-19)
//   White standard cab with a flat face: big black windscreen, dark grille with the chrome HINO emblem, headlamps in a white / grey bumper,
//   4 green roof lamps, black mirror arms, orange door stripe · black rails, fuel tank, battery box · silver steel rims, singles front, twins rear.
//   Local axes from frame(): u = across, y = up, w = forward (w = 0 = front of the bumper). Stops at the cab back (TC.CAB); part 2 owns the rest.
import { letters } from "./model-line-equip.mjs";
import { TC } from "./model-line-veh-crane.mjs";

// colours shared with the ISUZU truck where they mean the same thing, so the kit merges them
const [WHITE, SHADE, GREY, GRILLE, BLACK, DARK, TYRE, TREAD, GROOVE, SILVER] = ["#f2f3f0", "#c4c9cc", "#9aa1a6", "#3a3e44", "#1b1d20", "#2e3135", "#2a2c2f", "#3b3e42", "#161718", "#cdd2d6"];
const [CHROME, ALU, GLASS, LAMP, AMBER, ORANGE, GREEN] = ["#dde1e4", "#aeb5ba", "#1d2a33", "#eceff1", "#f28a1c", "#e8731c", "#3fd14a"];

const FACE = -0.07; // cab face (w) below the windscreen; the bumper stands 7 cm out of it
const [SILL, BELT, TOP, ROOF] = [1.0, 1.8, 2.74, 2.95]; // cab bottom, windscreen bottom, windscreen top, roof
const HALF = 1.18; // cab half width up to the belt line
const wf = (y) => (y <= BELT ? FACE : FACE - ((y - BELT) / (TOP - BELT)) * 0.2); // w of the windscreen at height y
const hw = (y) => (y <= BELT ? HALF : HALF - ((y - BELT) / (TOP - BELT)) * 0.03); // half width of the cab at height y

/** g = { k, m, face, solid } from frame() */
export function craneCab({ k, m, face, solid }, far) {
  const { CAB, AX_F, AX_R, R } = TC; // read here: TC's module imports this one (cycle)
  // ---- helpers (same as the ISUZU truck, on the shared frame)
  /** box on side s (+1 / -1), u from a0 to b0 away from the middle · sides: Outer Inner instead of Left Right */
  const ms = (c, s, a0, b0, y0, y1, w0, w1, sides = "FKOITD") => solid(c, s > 0 ? a0 : -b0, s > 0 ? b0 : -a0, y0, y1, w0, w1, sides.replace("O", s > 0 ? "R" : "L").replace("I", s > 0 ? "L" : "R"));
  /** flat panel frames: (s, y, d) = along the face to the viewer's right, up, out towards the viewer */
  const front = (s, y, d) => [s, y, d];
  const card = (c, f, s0, s1, y0, y1, d = 0) => face(c, [f(s0, y0, d), f(s1, y0, d), f(s1, y1, d), f(s0, y1, d)], f((s0 + s1) / 2, (y0 + y1) / 2, d - 1));
  const write = (c, f, str, size, s, y, d, width) => letters(str, size, width).forEach((t) => face(c, t.map(([p, q]) => f(s + p, y + q, d)), f(s, y, d - 1)));
  /** solid of revolution round an axle across the truck at (w, y): profile [[radius, u], ...] · c = colour or (segment, band) => colour */
  const lathe = (c, w, y, prof, n, inside) => {
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i * 2 * Math.PI) / n, ((i + 1) * 2 * Math.PI) / n];
      for (let j = 0; j < prof.length - 1; j++) {
        const [[r0, u0], [r1, u1]] = [prof[j], prof[j + 1]];
        const pts = [[u0, y + r0 * Math.sin(t0), w + r0 * Math.cos(t0)], [u0, y + r0 * Math.sin(t1), w + r0 * Math.cos(t1)], [u1, y + r1 * Math.sin(t1), w + r1 * Math.cos(t1)], [u1, y + r1 * Math.sin(t0), w + r1 * Math.cos(t0)]];
        if (r0 < 1e-6) pts.splice(0, 1);
        else if (r1 < 1e-6) pts.splice(2, 1);
        face(typeof c === "function" ? c(i, j) : c, pts, inside(pts));
      }
    }
  };
  /** disc / ring in a vertical plane: (s, y, d) frame f, centre (cs, cy), radii r0 < r1 (r0 = 0: disc), n sides */
  const ring = (c, f, cs, cy, r0, r1, n, d) => {
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i * 2 * Math.PI) / n, ((i + 1) * 2 * Math.PI) / n];
      const p = (r, t) => f(cs + r * Math.cos(t), cy + r * Math.sin(t), d);
      face(c, r0 ? [p(r0, t0), p(r1, t0), p(r1, t1), p(r0, t1)] : [f(cs, cy, d), p(r1, t0), p(r1, t1)], f(cs, cy, d - 1));
    }
  };
  /** rounded plan at height y: front corners rounded with radius r, open at the back */
  const plan = ([y, w0, w1, h, r], n) => {
    const pts = [[-h, y, w1]];
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([-h + r - r * Math.cos(t), y, w0 - r + r * Math.sin(t)]); }
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([h - r + r * Math.sin(t), y, w0 - r + r * Math.cos(t)]); }
    pts.push([h, y, w1]);
    return pts;
  };
  /** loft of plans stacked in y: levels [y, wFront, wBack, halfWidth, cornerRadius] · color = colour or (band) => colour */
  const loft = (color, levels, n, cap) => {
    const rings = levels.map((l) => plan(l, n));
    const mid = [0, (levels[0][0] + levels.at(-1)[0]) / 2, (levels[0][1] + levels[0][2]) / 2];
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < rings[j].length - 1; i++) face(typeof color === "function" ? color(j) : color, [rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]], [0, mid[1], mid[2]]);
    if (cap) face(cap, rings.at(-1), [0, -9, mid[2]]);
  };

  // ---- wheels (copied from the ISUZU truck): charcoal tyre with tread blocks, silver steel rim with a ring of round holes, dish with 5 nuts
  //      the segment count is a multiple of 4, so one corner of the tyre is straight down: the tyre stands on y = 0
  const S = R / 0.5; // profiles below are drawn for a 0.5 m tyre
  const wheel = (u, w, wid, kind) => {
    const s = Math.sign(u);
    const [o, i] = [u + (s * wid) / 2, u - (s * wid) / 2];
    const c = () => [u, R, w]; // every face of the wheel looks away from its middle
    const turn = (col, prof, n) => lathe(col, w, R, prof.map(([r, v]) => [r * S, v]), n, c);
    if (far) { turn((q, j) => (j ? TYRE : SILVER), [[0, o + s * 0.01], [0.32, o], [0.5, i]], 8); return; }
    const n = 20;
    if (kind === "inner") { turn((q, j) => (j >= 1 && j <= 3 && q % 2 ? TREAD : TYRE), [[0.35, o], [0.45, o], [0.5, o - s * 0.06], [0.5, i + s * 0.06], [0.45, i]], n); return; }
    turn((q, j) => (j === 5 ? GROOVE : j === 4 || j === 6 ? TREAD : j >= 2 && j <= 8 && (q + (j > 5 ? 1 : 0)) % 2 ? TREAD : TYRE),
      [[0.35, o], [0.42, o], [0.47, o - s * 0.015], [0.5, o - s * 0.06], [0.5, u + s * 0.02], [0.485, u + s * 0.02], [0.485, u - s * 0.02], [0.5, u - s * 0.02], [0.5, i + s * 0.06], [0.46, i + s * 0.015], [0.42, i], [0.35, i]], n);
    // rim = same 20 sides as the tyre (no see-through sliver): bright outer lip, slope down into a recessed hole channel, raised dish with 5 nuts
    const f = o - s * (kind === "front" ? 0.07 : 0.12); // floor of the hole channel
    const g = f + s * 0.035; // raised dish
    turn((q, j) => (j === 0 ? CHROME : j === 1 ? ALU : SILVER), [[0.35, o], [0.335, o - s * 0.02], [0.325, f], [0.235, f], [0.215, g], [0.115, g], [0.1, g + s * 0.025], [0.06, g + s * 0.025]], n);
    turn(GROOVE, [[0.06, g + s * 0.025], [0, g + s * 0.015]], 8); // centre bore
    const hole = (rr, rad, t0, cnt, fu, kk, ring) => { // round hole: dark disc, grey collar under it = reads as pressed into the steel
      for (let j = 0; j < cnt; j++) {
        const t = t0 + (j * 2 * Math.PI) / cnt;
        const [cy, cw] = [R + rr * S * Math.sin(t), w + rr * S * Math.cos(t)];
        const disc = (col, r2, d) => face(col, Array.from({ length: kk }, (_, e) => [fu + s * d, cy + r2 * S * Math.sin((e * 2 * Math.PI) / kk), cw + r2 * S * Math.cos((e * 2 * Math.PI) / kk)]), [f - s, cy, cw]);
        if (ring) disc(ALU, ring, 0.002);
        disc(GROOVE, rad, 0.004);
      }
    };
    hole(0.28, 0.037, 0.157, 10, f, 10, 0.047);
    hole(0.155, 0.018, 0.3, 5, g, 6, 0);
  };
  for (const s of [-1, 1]) {
    wheel(s * 1.02, AX_F, 0.32, "front");
    if (far) { wheel(s * 0.95, AX_R, 0.58, "rear"); continue; }
    wheel(s * 0.78, AX_R, 0.28, "inner");
    wheel(s * 1.09, AX_R, 0.28, "rear");
  }

  // ---- chassis: black rails over the full length, engine under the cab, fuel tank, battery box, air tank, rear mudguards + flaps
  solid(BLACK, -0.43, 0.43, TC.FRAME[0], TC.FRAME[1], -TC.L + 0.12, -0.62, far ? "LRK" : "LRKD");
  if (!far) {
    solid(BLACK, -0.85, 0.85, 0.5, SILL, CAB, -0.62, "LRDK"); // engine under the cab
    solid(DARK, -0.5, 0.5, 0.42, 0.72, -2.3, -1.6, "LRDK"); // gearbox
    solid(DARK, -1.08, -0.5, 0.4, 0.92, -3.95, -2.95); // fuel tank
    for (const w of [-3.7, -3.2]) solid(ALU, -1.092, -0.49, 0.39, 0.93, w - 0.025, w + 0.025, "LT"); // its straps
    solid(GREY, -1.0, -0.86, 0.92, 0.97, -3.55, -3.35, "LRFKT"); // filler cap
    solid(BLACK, 0.5, 1.06, 0.46, 0.92, -3.75, -2.95); // battery box
    solid(DARK, 0.52, 1.075, 0.88, 0.94, -3.73, -2.97, "RTFK"); // its lid
    lathe(DARK, -4.6, 0.62, [[0, 0.5], [0.13, 0.5], [0.13, 1.0], [0, 1.0]], 8, () => [0.75, 0.62, -4.6]); // air tank
    for (const w of [-4.75, -4.45]) ms(BLACK, 1, 0.43, 0.52, 0.6, TC.FRAME[0], w - 0.02, w + 0.02, "FKOI"); // its hangers
    solid(BLACK, -0.43, 0.43, 0.4, 0.62, AX_R - 0.2, AX_R + 0.2, "FKTD"); // rear axle housing
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) { // mudguard over the rear twins
        const at = (j) => { const t = ((15 + 25 * j) * Math.PI) / 180; return [R + 0.56 * S * Math.sin(t), AX_R + 0.56 * S * Math.cos(t)]; };
        const [[y0, w0], [y1, w1]] = [at(i), at(i + 1)];
        face(BLACK, [[s * 0.62, y0, w0], [s * 1.24, y0, w0], [s * 1.24, y1, w1], [s * 0.62, y1, w1]], [s, R, AX_R]);
      }
      for (let i = 0; i < 6; i++) { // flare lip over the twins + liner wall behind the inner tyre
        const at = (j, r) => { const t = ((15 + 25 * j) * Math.PI) / 180; return [R + r * S * Math.sin(t), AX_R + r * S * Math.cos(t)]; };
        face(BLACK, [[s * 1.25, ...at(i, 0.56)], [s * 1.25, ...at(i + 1, 0.56)], [s * 1.25, ...at(i + 1, 0.7)], [s * 1.25, ...at(i, 0.7)]], [0, R, AX_R]);
        face(BLACK, [[s * 1.24, ...at(i, 0.7)], [s * 1.25, ...at(i, 0.7)], [s * 1.25, ...at(i + 1, 0.7)], [s * 1.24, ...at(i + 1, 0.7)]], [s, R, AX_R]);
      }
      face(BLACK, [[s * 0.6, 0.12, AX_R - 0.62], [s * 0.6, 0.12, AX_R + 0.62], [s * 0.6, 1.1, AX_R + 0.62], [s * 0.6, 1.1, AX_R - 0.62]], [0, R, AX_R]);
      ms(BLACK, s, 0.64, 1.23, 0.16, 0.74, AX_R - 0.64, AX_R - 0.61, "FKOI"); // rear mud flap
      ms(ALU, s, 0.66, 1.21, 0.68, 0.72, AX_R - 0.645, AX_R - 0.64, "K"); // its top strip
      ms(BLACK, s, 0.88, 1.17, 0.16, 0.42, AX_F - 0.64, AX_F - 0.62, "FKOI"); // front mud flap
    }
  }

  // ---- cab shell: rounded loft · flat face, slightly sloped windscreen, rounded roof edge
  loft(WHITE, [[SILL, FACE, CAB, HALF, 0.15], [BELT, FACE, CAB, HALF, 0.15], [TOP, wf(TOP), CAB, hw(TOP), 0.18], [ROOF - 0.05, wf(TOP) - 0.08, CAB, hw(TOP) - 0.03, 0.22], [ROOF, wf(TOP) - 0.18, CAB, hw(TOP) - 0.08, 0.26]], far ? 1 : 4, WHITE);
  solid(WHITE, -HALF, HALF, SILL, ROOF, CAB, CAB + 0.1, "K");
  if (!far) face(GLASS, [[-0.45, 2.15, CAB - 0.004], [0.45, 2.15, CAB - 0.004], [0.45, 2.55, CAB - 0.004], [-0.45, 2.55, CAB - 0.004]], [0, 2.3, 0]); // rear window
  // bumper: grey lower lip, white body, sticks out of the face
  loft((j) => (j ? WHITE : GREY), [[0.4, 0, AX_F + 0.62, 1.19, 0.14], [0.56, 0, AX_F + 0.62, 1.19, 0.14], [SILL - 0.02, -0.01, AX_F + 0.62, 1.19, 0.14]], far ? 1 : 3, WHITE);
  // windscreen in a black surround
  const screen = (c, y0, y1, u0, u1, d) => face(c, [[-u0, y0, wf(y0) + d], [u0, y0, wf(y0) + d], [u1, y1, wf(y1) + d], [-u1, y1, wf(y1) + d]], [0, 2.2, -1]);
  screen(BLACK, BELT - 0.03, TOP, 1.1, 1.07, 0.004);
  screen(GLASS, BELT + 0.02, TOP - 0.06, 1.04, 1.0, 0.008);
  card(GRILLE, front, -0.78, 0.78, 0.98, 1.44, FACE + 0.004); // dark grille panel (trapezoid below)
  // black fender round the front wheel, step box behind it
  for (const s of [-1, 1]) {
    if (far) {
      ms(BLACK, s, 0.85, 1.2, 0.4, SILL, AX_F - 0.62, CAB, "OF");
      face(GLASS, [[s * (hw(BELT + 0.05) + 0.006), BELT + 0.05, wf(BELT + 0.05) - 0.24], [s * (hw(2.62) + 0.006), 2.62, wf(2.62) - 0.24], [s * (hw(2.62) + 0.006), 2.62, -1.85], [s * (hw(BELT + 0.05) + 0.006), BELT + 0.05, -1.85]], [0, 2, -1]);
      continue;
    }
    // fender: tunnel + wide flare lip round the wheel (from just below the axle over the top), closed by a dark liner wall behind the tyre
    const NA = 20, TA = -0.45, TB = Math.PI + 0.45;
    const pt = (i, r) => { const t = TA + ((TB - TA) * i) / NA; return [R + r * S * Math.sin(t), AX_F + r * S * Math.cos(t)]; };
    for (let i = 0; i < NA; i++) {
      const [p0, p1] = [pt(i, 0.56), pt(i + 1, 0.56)];
      face(BLACK, [[s * 0.84, ...p0], [s * 1.22, ...p0], [s * 1.22, ...p1], [s * 0.84, ...p1]], [s, R + 9 * (p0[0] - R), AX_F + 9 * (p0[1] - AX_F)]); // tunnel, faces the tyre
      face(BLACK, [[s * 1.22, ...p0], [s * 1.22, ...p1], [s * 1.22, ...pt(i + 1, 0.74)], [s * 1.22, ...pt(i, 0.74)]], [0, R, AX_F]); // flare face
      face(BLACK, [[s * 1.2, ...pt(i, 0.74)], [s * 1.22, ...pt(i, 0.74)], [s * 1.22, ...pt(i + 1, 0.74)], [s * 1.2, ...pt(i + 1, 0.74)]], [s, R, AX_F]); // lip edge
    }
    face(BLACK, [[s * 0.84, 0.2, AX_F - 0.64], [s * 0.84, 0.2, AX_F + 0.64], [s * 0.84, 1.1, AX_F + 0.64], [s * 0.84, 1.1, AX_F - 0.64]], [0, R, AX_F]); // liner wall: nothing to see through behind the tyre
    ms(BLACK, s, 0.85, 1.19, 0.4, SILL, AX_F - 0.62, CAB, "FKOD"); // step box
    for (const y of [0.5, 0.76]) ms(ALU, s, 0.9, 1.205, y, y + 0.03, AX_F - 0.6, CAB + 0.04, "TFKO"); // steps
  }
  if (far) {
    card(GREY, front, -0.5, 0.5, 0.62, 0.8, 0.004);
    for (const u of [-0.75, -0.25, 0.25, 0.75]) solid(GREEN, u - 0.05, u + 0.05, ROOF, ROOF + 0.06, -0.5, -0.4, "FT");
    return;
  }

  // ---- face: grille slots + chrome strip, HINO emblem, badges, cab / bumper gap, wipers
  const fd = FACE + 0.008;
  for (const [y, h] of [[1.06, 0.07], [1.18, 0.07], [1.3, 0.07]]) { card(BLACK, front, -0.7, -0.17, y, y + h, fd); card(BLACK, front, 0.17, 0.7, y, y + h, fd); }
  card(CHROME, front, -0.76, 0.76, 1.39, 1.42, fd);
  for (const s of [-1, 1]) card(CHROME, front, s > 0 ? 0.13 : -0.7, s > 0 ? 0.7 : -0.13, 1.255, 1.27, fd + 0.002); // chrome bar through the emblem
  for (const s of [-1, 1]) face(WHITE, [[s * 0.78, 0.98, fd], [s * 0.78, 1.2, fd], [s * 0.66, 0.98, fd]], [0, 1, -1]); // trims the panel into a trapezoid
  ring(CHROME, front, 0, 1.22, 0.1, 0.13, 16, fd + 0.004);
  ring(GRILLE, front, 0, 1.22, 0, 0.1, 12, fd + 0.002);
  write(CHROME, front, "H", 0.12, 0, 1.17, fd + 0.006, 0.12);
  write(GRILLE, front, "HINO", 0.07, -0.74, 1.5, FACE + 0.006, 0.26);
  write(GRILLE, front, "500", 0.08, 0.74, 1.5, FACE + 0.006, 0.2);
  card(BLACK, front, -1.06, 1.06, SILL - 0.02, SILL + 0.01, FACE + 0.003); // gap above the bumper
  card(BLACK, front, -0.55, 0.55, 1.62, 1.66, FACE + 0.004); // vent slot under the windscreen
  for (const u of [-0.75, 0.05]) face(BLACK, [[u, BELT + 0.05, wf(BELT + 0.05) + 0.012], [u + 0.62, BELT + 0.16, wf(BELT + 0.16) + 0.012], [u + 0.62, BELT + 0.18, wf(BELT + 0.18) + 0.012], [u, BELT + 0.07, wf(BELT + 0.07) + 0.012]], [0, 2, -1]); // wipers
  // bumper: headlamps in black housings at the corners (clear lens, chrome projector, amber corner), black intake between, fog lamps, plate
  for (const s of [-1, 1]) {
    card(BLACK, front, s * 0.83 - 0.27, s * 0.83 + 0.27, 0.62, 0.82, 0.004);
    card(LAMP, front, s * 0.78 - 0.17, s * 0.78 + 0.17, 0.65, 0.79, 0.008);
    ring(CHROME, front, s * 0.72, 0.72, 0.035, 0.055, 10, 0.011);
    card(AMBER, front, s * 1.02 - 0.055, s * 1.02 + 0.055, 0.65, 0.79, 0.008);
    card(GRILLE, front, s * 0.82 - 0.12, s * 0.82 + 0.12, 0.47, 0.55, 0.004); // fog lamp bezel
    card(LAMP, front, s * 0.82 - 0.08, s * 0.82 + 0.08, 0.485, 0.535, 0.008);
    face(AMBER, [[s * 1.19, 0.68, -0.18], [s * 1.19, 0.76, -0.18], [s * 1.19, 0.76, -0.3], [s * 1.19, 0.68, -0.3]].map(([u, y, w]) => [u + s * 0.004, y, w]), [0, 0.7, -0.24]); // side repeater
  }
  card(BLACK, front, -0.52, 0.52, 0.64, 0.8, 0.004); // intake
  for (const y of [0.68, 0.72, 0.76]) card(GRILLE, front, -0.5, 0.5, y, y + 0.015, 0.008);
  for (const u of [-0.35, -0.2, 0.2, 0.35]) card(BLACK, front, u - 0.04, u + 0.04, 0.44, 0.46, 0.004); // slots in the lip
  card(WHITE, front, -0.21, 0.21, 0.47, 0.58, 0.008); // plate

  // ---- roof: black bar with 4 green marker lamps
  k.wire(BLACK, m(-0.95, ROOF + 0.03, -0.45), m(0.95, ROOF + 0.03, -0.45), 0.018);
  for (const u of [-0.75, -0.25, 0.25, 0.75]) {
    solid(BLACK, u - 0.03, u + 0.03, ROOF, ROOF + 0.04, -0.48, -0.42, "FKLR"); // post
    solid(GREEN, u - 0.07, u + 0.07, ROOF + 0.04, ROOF + 0.14, -0.51, -0.39, "FKLRT");
    solid(BLACK, u - 0.075, u + 0.075, ROOF + 0.04, ROOF + 0.06, -0.515, -0.385, "FKLR"); // lamp base
  }

  // ---- sides: window frames, door + quarter glass, door lines, handle, orange stripe, marker lamp, mirrors on black arms
  const pane = (c, s, w0, w1, y0, y1, d = 0.005) => face(c, [[s * (hw(y0) + d), y0, w0], [s * (hw(y0) + d), y0, w1], [s * (hw(y1) + d), y1, w1], [s * (hw(y1) + d), y1, w0]], [0, (y0 + y1) / 2, (w0 + w1) / 2]);
  const slant = (c, s, y0, y1, wb, gap, d) => face(c, [[s * (hw(y0) + d), y0, wb], [s * (hw(y0) + d), y0, wf(y0) - gap], [s * (hw(y1) + d), y1, wf(y1) - gap], [s * (hw(y1) + d), y1, wb]], [0, 2.2, -1]); // front edge along the A-pillar
  for (const s of [-1, 1]) {
    slant(BLACK, s, BELT + 0.02, TOP - 0.06, -1.9, 0.2, 0.004); // window surround
    slant(GLASS, s, BELT + 0.06, TOP - 0.1, -1.36, 0.24, 0.008); // door window
    pane(GLASS, s, -1.86, -1.46, BELT + 0.1, TOP - 0.1, 0.008); // quarter window
    pane(SHADE, s, -1.44, -1.425, SILL + 0.02, BELT); // door, rear edge
    pane(SHADE, s, wf(BELT) - 0.23, wf(BELT) - 0.215, SILL + 0.15, BELT); // door, front edge
    pane(SHADE, s, -1.44, wf(BELT) - 0.215, SILL + 0.14, SILL + 0.155); // door, bottom edge
    face(SHADE, [[s * (HALF + 0.005), 1.5, -0.45], [s * (HALF + 0.005), 1.36, -1.3], [s * (HALF + 0.005), 1.375, -1.3], [s * (HALF + 0.005), 1.515, -0.45]], [0, 1.4, -0.9]); // door crease
    pane(BLACK, s, -1.36, -1.2, 1.6, 1.64, 0.01); // handle
    face(ORANGE, [[s * (HALF + 0.007), 1.22, -0.35], [s * (HALF + 0.007), 1.27, CAB + 0.02], [s * (HALF + 0.007), 1.3, CAB + 0.02], [s * (HALF + 0.007), 1.25, -0.35]], [0, 1.2, -1]); // pin stripe, rising to the back
    face(GREY, [[s * (HALF + 0.007), 1.25, -0.35], [s * (HALF + 0.007), 1.29, CAB + 0.02], [s * (HALF + 0.007), 1.3, CAB + 0.02], [s * (HALF + 0.007), 1.26, -0.35]], [0, 1.2, -1]); // its thin second line
    pane(AMBER, s, -0.3, -0.18, 1.08, 1.16, 0.008); // marker lamp at the front corner
    // mirror: arm from the A-pillar out and forward, big mirror + wide-angle below
    const pillar = [s * (hw(2.5) - 0.02), 2.5, wf(2.5) - 0.12];
    k.wire(BLACK, m(...pillar), m(s * 1.42, 2.62, -0.05), 0.016);
    k.wire(BLACK, m(s * 1.42, 2.62, -0.05), m(s * 1.42, 1.86, -0.05), 0.016);
    k.wire(BLACK, m(s * 1.42, 1.86, -0.05), m(s * (HALF - 0.02), 1.86, wf(1.86) - 0.2), 0.016);
    ms(BLACK, s, 1.33, 1.47, 2.08, 2.58, -0.11, -0.02); // main mirror
    ms(ALU, s, 1.345, 1.455, 2.11, 2.55, -0.113, -0.09, "K"); // its glass
    ms(BLACK, s, 1.34, 1.46, 1.88, 2.02, -0.1, -0.01); // wide-angle mirror
    ms(ALU, s, 1.35, 1.45, 1.9, 2.0, -0.103, -0.08, "K");
  }
  // kerb mirror: hangs in front of the windscreen top on the left (kerb) side
  k.wire(BLACK, m(0.9, ROOF - 0.02, wf(TOP) - 0.12), m(0.74, ROOF - 0.02, 0.12), 0.012);
  k.wire(BLACK, m(0.74, ROOF - 0.02, 0.12), m(0.74, 2.7, 0.12), 0.012);
  solid(BLACK, 0.63, 0.85, 2.54, 2.72, 0.06, 0.12);
  solid(ALU, 0.645, 0.835, 2.555, 2.705, 0.04, 0.06, "K");
}
