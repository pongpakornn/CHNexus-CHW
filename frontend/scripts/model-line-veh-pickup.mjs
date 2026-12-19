// ISUZU D-MAX single cab with a tall white box canopy over the bed · นนท์'s 4-view sheet 141.webp (2026-12-19) · toolbox tool only
//   White pickup, aero cap over the cab roof up to the box top, orange corner + lime dash reflective tape round the box faces,
//   twin rear doors with hinges / lock bars / handles, red-white striped rear step bumper, tail lamps, silver steel rims with round holes.
//   Local axes from frame(): u = across, y = up, w = forward (w = 0 = front of the bumper). Sizes: 5.3 m long, 1.86 m wide, box top 2.52 m,
//   wheelbase 3.1 m, tyres 0.74 m (they stand on y = 0).
//   vehParts() = the helpers both new vehicles share (veh-truck-frr.mjs imports it): side boxes, flat cards, letters, lathe, loft, steel wheel, tape.
import { letters } from "./model-line-equip.mjs";
import { frame } from "./model-line-veh-frame.mjs";

// colours shared with the other trucks where they mean the same thing, so the kit merges them
export const COL = {
  WHITE: "#f2f3f0", RIB: "#d9dde0", SHADE: "#c4c9cc", GREY: "#9aa1a6", BLACK: "#1b1d20", DARK: "#2e3135", TYRE: "#2a2c2f", TREAD: "#3b3e42",
  GROOVE: "#161718", SILVER: "#cdd2d6", CHROME: "#dde1e4", ALU: "#aeb5ba", GLASS: "#1d2a33", LAMP: "#eceff1", AMBER: "#f28a1c",
  ORANGE: "#e8731c", YELLOW: "#efcd2b", RED: "#d3202a", INK: "#1b1e22", LIME: "#b6e02a",
};
const { WHITE, SHADE, GREY, BLACK, DARK, TYRE, TREAD, GROOVE, SILVER, CHROME, ALU, GLASS, LAMP, AMBER, ORANGE, RED, INK, LIME } = COL;

/** helpers on one frame() placement · far = cheap version */
export function vehParts({ face, solid }, far) {
  /** box on side s (+1 / -1), u from a0 to b0 away from the middle · sides: Outer Inner instead of Left Right */
  const ms = (c, s, a0, b0, y0, y1, w0, w1, sides = "FKOITD") => solid(c, s > 0 ? a0 : -b0, s > 0 ? b0 : -a0, y0, y1, w0, w1, sides.replace("O", s > 0 ? "R" : "L").replace("I", s > 0 ? "L" : "R"));
  /** flat panel frames (p, y, d): along the face, up, out towards the viewer */
  const sideP = (s, u0) => (p, y, d) => [s * (u0 + d), y, -p]; // p = metres back from the bumper
  const sideT = (s, u0) => (p, y, d) => [s * (u0 + d), y, s > 0 ? -p : p]; // reads left to right (letters)
  const backAt = (w0) => (p, y, d) => [-p, y, w0 - d];
  const frontAt = (w0) => (p, y, d) => [p, y, w0 + d];
  const card = (c, f, s0, s1, y0, y1, d = 0) => face(c, [f(s0, y0, d), f(s1, y0, d), f(s1, y1, d), f(s0, y1, d)], f((s0 + s1) / 2, (y0 + y1) / 2, d - 1));
  const write = (c, f, str, size, s, y, d, width) => letters(str, size, width).forEach((t) => face(c, t.map(([p, q]) => f(s + p, y + q, d)), f(s, y, d - 1)));
  /** solid of revolution round an axle across the vehicle at (w, y): profile [[radius, u], ...] · c = colour or (segment, band) => colour */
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
  /** loft of rounded plans stacked in y: levels [y, wFront, wBack, halfWidth, cornerRadius], front corners rounded, open at the back */
  const plan = ([y, wf, wb, h, r], n) => {
    const pts = [[-h, y, wb]];
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([-h + r - r * Math.cos(t), y, wf - r + r * Math.sin(t)]); }
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([h - r + r * Math.sin(t), y, wf - r + r * Math.cos(t)]); }
    pts.push([h, y, wb]);
    return pts;
  };
  /** color = colour or (band) => colour · cap = colour of the top lid or nothing */
  const loft = (color, levels, n, cap) => {
    const rings = levels.map((l) => plan(l, n));
    const mid = [0, (levels[0][0] + levels.at(-1)[0]) / 2, (levels[0][1] + levels[0][2]) / 2];
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < rings[j].length - 1; i++) face(typeof color === "function" ? color(j) : color, [rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]], [0, mid[1], mid[2]]);
    if (cap) face(cap, rings.at(-1), [0, -9, mid[2]]);
  };
  /** steel wheel (same look as the ISUZU / HINO trucks): tyre with tread blocks, silver rim with a ring of round holes, dish with 5 nuts
   *  R = tyre radius (stands on y = 0) · kind "front" = single, "rear" = outer twin (deeper dish), "inner" = inner twin (tyre only) */
  const wheel = (u, w, wid, kind, R) => {
    const s = Math.sign(u), S = R / 0.5; // profiles drawn for a 0.5 m tyre
    const [o, i] = [u + (s * wid) / 2, u - (s * wid) / 2];
    const c = () => [u, R, w]; // every face of the wheel looks away from its middle
    const turn = (col, prof, n) => lathe(col, w, R, prof.map(([r, v]) => [r * S, v]), n, c);
    if (far) { turn((q, j) => (j ? TYRE : SILVER), [[0, o + s * 0.01], [0.32, o], [0.5, i]], 8); return; }
    const n = 20; // multiple of 4: one corner straight down
    if (kind === "inner") { turn((q, j) => (j >= 1 && j <= 3 && q % 2 ? TREAD : TYRE), [[0.35, o], [0.45, o], [0.5, o - s * 0.05], [0.5, i + s * 0.05], [0.45, i]], n); return; }
    turn((q, j) => (j === 5 ? GROOVE : j === 4 || j === 6 ? TREAD : j >= 2 && j <= 8 && (q + (j > 5 ? 1 : 0)) % 2 ? TREAD : TYRE),
      [[0.35, o], [0.42, o], [0.47, o - s * 0.015], [0.5, o - s * 0.05], [0.5, u + s * 0.02], [0.485, u + s * 0.02], [0.485, u - s * 0.02], [0.5, u - s * 0.02], [0.5, i + s * 0.05], [0.46, i + s * 0.015], [0.42, i], [0.35, i]], n);
    const f = o - s * (kind === "rear" ? 0.1 : 0.06); // floor of the hole channel
    const g = f + s * 0.03; // raised dish
    turn((q, j) => (j === 0 ? CHROME : j === 1 ? ALU : SILVER), [[0.35, o], [0.335, o - s * 0.02], [0.325, f], [0.235, f], [0.215, g], [0.115, g], [0.1, g + s * 0.02], [0.06, g + s * 0.02]], n);
    turn(GROOVE, [[0.06, g + s * 0.02], [0, g + s * 0.012]], 8); // centre bore
    const hole = (rr, rad, t0, cnt, fu, kk, ring) => { // dark disc on a grey collar = pressed into the steel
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
  /** reflective tape round a panel (frame f, s0..s1 along, y0..y1 up): orange L at the corners, dashes of `dash` between */
  const tape = (f, s0, s1, y0, y1, d, dash = LIME, t = 0.05, arm = 0.3) => {
    for (const [a, b] of [[s0, s0 + arm], [s1 - arm, s1]]) for (const [c0, c1] of [[y0, y0 + t], [y1 - t, y1]]) card(ORANGE, f, a, b, c0, c1, d);
    for (const [a, b] of [[s0, s0 + t], [s1 - t, s1]]) for (const [c0, c1] of [[y0 + t, y0 + arm], [y1 - arm, y1 - t]]) card(ORANGE, f, a, b, c0, c1, d);
    if (far) return;
    const run = (from, to, at) => { const n = Math.max(1, Math.round((to - from) / 0.36)), st = (to - from) / n; for (let i = 0; i < n; i++) at(from + i * st + st * 0.25, from + i * st + st * 0.75); };
    for (const [c0, c1] of [[y0, y0 + t], [y1 - t, y1]]) run(s0 + arm, s1 - arm, (a, b) => card(dash, f, a, b, c0, c1, d));
    for (const [a, b] of [[s0, s0 + t], [s1 - t, s1]]) run(y0 + arm, y1 - arm, (c0, c1) => card(dash, f, a, b, c0, c1, d));
  };
  return { ms, sideP, sideT, backAt, frontAt, card, write, lathe, loft, wheel, tape };
}

const [R, AX_F, AX_R, RA] = [0.37, -0.92, -4.02, 0.45]; // tyre radius, front / rear axle, wheel arch radius
const [HW, BOT, BELT] = [0.93, 0.42, 1.08]; // body half width, sill, belt line (= bed rail top = box bottom)
const [CABB, BOX0, BOX1, BOXT, BOXH] = [-2.55, -2.62, -5.2, 2.52, 0.95]; // back of the cab, box front / rear / top / half width
const TAIL = -5.22; // tailgate face

/** draws the pickup into kit k · (x, z) = floor point under the middle of the front bumper, dir = where the cab looks */
export function pickup(k, { x = 0, z = 0, dir = "+z", far = false } = {}) {
  const g = frame(k, x, z, dir);
  const { face, solid } = g;
  const { ms, sideP, sideT, backAt, frontAt, card, write, wheel, tape } = vehParts(g, far);
  const front = frontAt(-0.02), back = backAt(TAIL), boxBack = backAt(BOX1 - 0.02);

  // ---- wheels: singles on all four corners
  for (const s of [-1, 1]) for (const w of [AX_F, AX_R]) wheel(s * 0.78, w, 0.235, "front", R);

  // ---- lower body: side skin cut round solid wheel arches, wheel tunnel + liner behind each tyre, floor
  const top = (w) => (w > -0.2 ? 0.95 : w > -1.3 ? 0.95 + ((-0.2 - w) / 1.1) * 0.13 : BELT); // hood line rises to the belt
  const NA = far ? 6 : 16;
  const arch = (ax) => Array.from({ length: NA + 1 }, (_, i) => { const t = (Math.PI * i) / NA; return [ax + RA * Math.cos(t), Math.max(BOT, R + RA * Math.sin(t))]; });
  const st = [[-0.2, BOT], ...arch(AX_F), [-1.8, BOT], [-2.4, BOT], [-3.0, BOT], ...arch(AX_R), [-4.9, BOT], [TAIL, BOT]];
  for (const s of [-1, 1]) {
    for (let i = 0; i < st.length - 1; i++) {
      const [[wa, ba], [wb, bb]] = [st[i], st[i + 1]];
      face(WHITE, [[s * HW, ba, wa], [s * HW, bb, wb], [s * HW, top(wb), wb], [s * HW, top(wa), wa]], [0, 0.8, (wa + wb) / 2]);
    }
    for (const ax of [AX_F, AX_R]) {
      const a = arch(ax);
      for (let i = 0; i < NA; i++) {
        const [[wa, ya], [wb, yb]] = [a[i], a[i + 1]];
        face(DARK, [[s * HW, ya, wa], [s * (HW - 0.3), ya, wa], [s * (HW - 0.3), yb, wb], [s * HW, yb, wb]], [s, R + 9 * (ya - R), ax + 9 * (wa - ax)]); // tunnel, faces the tyre
      }
      face(DARK, [[s * (HW - 0.3), R - 0.05, ax - RA], [s * (HW - 0.3), R - 0.05, ax + RA], [s * (HW - 0.3), R + RA, ax + RA], [s * (HW - 0.3), R + RA, ax - RA]], [0, R, ax]); // liner: nothing to see through
    }
    for (const [w0, w1] of [[-0.2, AX_F + RA], [AX_F - RA, AX_R + RA], [AX_R - RA, TAIL]]) ms(DARK, s, HW - 0.3, HW, BOT, BOT + 0.01, w1, w0, "D");
  }
  solid(DARK, -(HW - 0.3), HW - 0.3, BOT, BOT + 0.01, TAIL, -0.2, "D");
  solid(BLACK, -0.45, 0.45, 0.28, BOT, -4.9, -0.5, "LR"); // frame rails
  if (!far) solid(DARK, -0.5, 0.5, 0.25, 0.4, AX_R - 0.12, AX_R + 0.12, "FKLRD"); // rear axle

  // ---- front: bumper with chamfered corners, face + grille, hood
  {
    const [y0, y1, c] = [0.28, 0.55, WHITE];
    face(c, [[-0.72, y0, 0.03], [0.72, y0, 0.03], [0.72, y1, 0.03], [-0.72, y1, 0.03]], [0, 0.4, -1]);
    for (const s of [-1, 1]) {
      face(c, [[s * 0.72, y0, 0.03], [s * 0.92, y0, -0.25], [s * 0.92, y1, -0.25], [s * 0.72, y1, 0.03]], [0, 0.4, -1]);
      ms(c, s, 0.9, 0.92, y0, y1, AX_F + RA, -0.25, "O"); // bumper end down to the arch
    }
    face(c, [[-0.72, y1, 0.03], [0.72, y1, 0.03], [0.92, y1, -0.25], [-0.92, y1, -0.25]], [0, 0, -0.1]);
    face(DARK, [[-0.72, y0, 0.03], [0.72, y0, 0.03], [0.92, y0, -0.25], [-0.92, y0, -0.25]], [0, 1, -0.1]);
  }
  face(WHITE, [[-0.78, 0.55, -0.02], [0.78, 0.55, -0.02], [0.78, 0.95, -0.02], [-0.78, 0.95, -0.02]], [0, 0.7, -1]);
  for (const s of [-1, 1]) face(WHITE, [[s * 0.78, 0.55, -0.02], [s * HW, 0.55, -0.2], [s * HW, 0.95, -0.2], [s * 0.78, 0.95, -0.02]], [0, 0.7, -1]);
  face(WHITE, [[-0.78, 0.95, -0.02], [0.78, 0.95, -0.02], [HW, 0.95, -0.2], [HW, BELT, -1.3], [-HW, BELT, -1.3], [-HW, 0.95, -0.2]], [0, 0, -0.7]); // hood
  const fb = frontAt(0.03);
  card(DARK, front, -0.42, 0.42, 0.6, 0.9, 0.004); // grille
  card(CHROME, front, -0.44, 0.44, 0.76, 0.8, 0.008); // chrome bar
  for (const s of [-1, 1]) {
    card(BLACK, front, s * 0.47, s * 0.78, 0.77, 0.93, 0.004); // headlamp housing
    card(LAMP, front, s * 0.5, s * 0.74, 0.8, 0.9, 0.007);
    card(AMBER, front, s * 0.74, s * 0.77, 0.8, 0.9, 0.007);
    card(DARK, fb, s * 0.5, s * 0.7, 0.36, 0.5, 0.003); // lower intake
    card(LAMP, fb, s * 0.6, s * 0.68, 0.4, 0.46, 0.006); // fog lamp
  }
  card(DARK, fb, -0.72, 0.72, 0.28, 0.33, 0.003); // black lip
  if (!far) {
    for (const y of [0.66, 0.71, 0.85]) card(GREY, front, -0.4, 0.4, y, y + 0.015, 0.006); // grille slats
    write(INK, front, "ISUZU", 0.035, 0, 0.765, 0.012, 0.2);
    card(LAMP, fb, -0.2, 0.2, 0.37, 0.49, 0.005); // plate
    write(INK, fb, "1ฒค 4521", 0.04, 0, 0.41, 0.008, 0.34);
  }

  // ---- cab: windscreen, roof, back, sides with door glass in a black frame
  const pw = (y) => -1.3 - ((y - BELT) / 0.68) * 0.7; // A-pillar (w at height y)
  const gu = (y) => HW - ((y - BELT) / 0.7) * 0.15; // half width of the greenhouse at height y
  face(GLASS, [[-HW, BELT, -1.3], [HW, BELT, -1.3], [0.8, 1.76, -2.0], [-0.8, 1.76, -2.0]], [0, 1.2, -2.2]); // windscreen
  face(WHITE, [[-0.8, 1.76, -2.0], [0.8, 1.76, -2.0], [0.78, 1.78, -2.5], [-0.78, 1.78, -2.5]], [0, 0, -2.2]); // roof
  face(WHITE, [[-HW, BELT, CABB], [HW, BELT, CABB], [0.78, 1.78, -2.5], [-0.78, 1.78, -2.5]], [0, 1.3, -1.5]); // cab back
  for (const s of [-1, 1]) {
    face(WHITE, [[s * HW, BELT, -1.3], [s * HW, BELT, CABB], [s * 0.78, 1.78, -2.5], [s * 0.8, 1.76, -2.0]], [0, 1.3, -1.9]);
    const win = (c, y0, y1, wb, inset, d) => face(c, [[s * (gu(y0) + d), y0, pw(y0) - inset], [s * (gu(y0) + d), y0, wb], [s * (gu(y1) + d), y1, wb], [s * (gu(y1) + d), y1, pw(y1) - inset]], [0, 1.4, -1.9]);
    win(BLACK, 1.12, 1.73, -2.46, 0.03, 0.014);
    win(GLASS, 1.15, 1.7, -2.4, 0.08, 0.02);
    ms(BLACK, s, HW - 0.02, 1.12, 1.12, 1.27, -1.5, -1.38); // mirror
    ms(ALU, s, 0.97, 1.1, 1.14, 1.25, -1.505, -1.5, "K"); // its glass
  }
  if (!far) {
    face(GLASS, [[-0.55, 1.3, CABB - 0.004], [0.55, 1.3, CABB - 0.004], [0.5, 1.6, CABB + 0.12], [-0.5, 1.6, CABB + 0.12]], [0, 1.4, 0]); // rear window (behind the box gap)
    for (const s of [-1, 1]) {
      const sd = sideP(s, HW);
      card(SHADE, sd, 1.25, 1.265, BOT + 0.06, BELT - 0.02, 0.004); // door, front edge
      card(SHADE, sd, 2.44, 2.455, BOT + 0.06, BELT - 0.02, 0.004); // door, rear edge
      card(BLACK, sd, 2.12, 2.3, 0.97, 1.0, 0.006); // handle
      card(SHADE, sd, 0.3, 5.1, 0.8, 0.812, 0.003); // body crease
      write(RED, sideT(s, HW + 0.006), "D-MAX", 0.05, s * 1.75, 0.88, 0, 0.3);
    }
  }

  // ---- box canopy: white box on the bed rails, aluminium corner posts + rails, aero cap over the cab roof
  solid(WHITE, -BOXH, BOXH, BELT, BOXT, BOX1, BOX0, "FKLRT");
  for (const s of [-1, 1]) {
    for (const [w0, w1] of [[BOX1 - 0.02, BOX1 + 0.04], [BOX0 - 0.04, BOX0 + 0.01]]) ms(ALU, s, BOXH - 0.04, BOXH + 0.015, BELT, BOXT + 0.01, w0, w1, "FKOI");
    ms(ALU, s, BOXH - 0.03, BOXH + 0.015, BOXT - 0.05, BOXT + 0.02, BOX1 - 0.02, BOX0 + 0.01, "OTD"); // top rail
    ms(ALU, s, BOXH - 0.03, BOXH + 0.015, BELT, BELT + 0.05, BOX1 - 0.02, BOX0 + 0.01, "OT"); // bottom rail
    tape(sideP(s, BOXH), -BOX0 + 0.1, -BOX1 - 0.1, BELT + 0.09, BOXT - 0.09, 0.004);
    for (const w of [BOX0 - 0.1, BOX1 + 0.1]) ms(AMBER, s, BOXH - 0.12, BOXH - 0.04, BOXT + 0.02, BOXT + 0.07, w - 0.04, w + 0.04, "FKOIT"); // marker lamps
  }
  { // aero cap: rounded nose from the windscreen top up to the box top, narrower than the box
    const n = far ? 3 : 7, cu = 0.82;
    const P = Array.from({ length: n + 1 }, (_, i) => { const t = ((Math.PI / 2) * i) / n; return [1.78 + (BOXT - 1.78) * Math.sin(t), -2.02 + (BOX0 + 2.02) * (1 - Math.cos(t))]; });
    for (let i = 0; i < n; i++) face(WHITE, [[-cu, P[i][0], P[i][1]], [cu, P[i][0], P[i][1]], [cu, P[i + 1][0], P[i + 1][1]], [-cu, P[i + 1][0], P[i + 1][1]]], [0, 1.6, BOX0 - 0.6]);
    for (const s of [-1, 1]) face(WHITE, [[s * cu, 1.78, BOX0], ...P.map(([y, w]) => [s * cu, y, w])], [0, 2, -2.3]);
  }

  // ---- rear: twin doors with seals, hinges, lock bars + handles, tape · tailgate, tail lamps, striped step bumper, plate
  if (far) card(DARK, boxBack, -0.012, 0.012, BELT + 0.06, BOXT - 0.06, 0.003);
  else {
    const [D0, D1] = [BELT + 0.06, BOXT - 0.07];
    for (const s of [-1, 1]) {
      ms(WHITE, s, 0.012, 0.9, D0, D1, BOX1 - 0.02, BOX1, "KOITD"); // door leaf
      for (const y of [D0 + 0.25, (D0 + D1) / 2, D1 - 0.25]) ms(ALU, s, 0.8, 0.97, y - 0.025, y + 0.025, BOX1 - 0.035, BOX1 - 0.015, "KOITD"); // hinges
      ms(ALU, s, 0.1, 0.125, D0 - 0.02, D1 + 0.04, BOX1 - 0.05, BOX1 - 0.02, "KOIT"); // lock bar
      for (const y of [D0 - 0.02, D1 - 0.02]) ms(ALU, s, 0.08, 0.15, y, y + 0.06, BOX1 - 0.055, BOX1 - 0.02, "KOITD"); // its keepers
      ms(ALU, s, 0.11, 0.34, 1.62, 1.65, BOX1 - 0.07, BOX1 - 0.05, "KOITD"); // handle
      ms(DARK, s, 0.3, 0.38, 1.59, 1.68, BOX1 - 0.06, BOX1 - 0.02, "KOITD"); // handle catch
      for (let y = D0 + 0.35; y < D1 - 0.35; y += 0.36) card(LIME, boxBack, s * 0.03, s * 0.08, y, y + 0.18, 0.004); // dashes along the door gap
    }
    card(DARK, boxBack, -0.012, 0.012, D0, D1, 0.003);
    tape(boxBack, -0.9, 0.9, D0 + 0.02, D1 - 0.02, 0.004);
  }
  face(WHITE, [[-HW, BOT, TAIL], [HW, BOT, TAIL], [HW, BELT, TAIL], [-HW, BELT, TAIL]], [0, 0.7, 0]); // tailgate
  solid(GREY, -0.84, 0.84, 0.3, 0.46, TAIL - 0.14, TAIL, "KLRTD"); // step bumper
  for (const s of [-1, 1]) {
    card(RED, back, s * 0.75, s * 0.92, 0.7, 1.05, 0.004); // tail lamp
    card(LAMP, back, s * 0.77, s * 0.9, 0.84, 0.9, 0.007);
    card(RED, sideP(s, HW), -TAIL - 0.1, -TAIL, 0.7, 1.05, 0.004); // wraps round the corner
  }
  if (!far) {
    const w = TAIL - 0.146;
    face(WHITE, [[-0.8, 0.33, w], [0.8, 0.33, w], [0.8, 0.43, w], [-0.8, 0.43, w]], [0, 0.4, 0]);
    for (let u = -0.8; u < 0.72; u += 0.12) face(RED, [[u, 0.33, w - 0.003], [u + 0.06, 0.33, w - 0.003], [u + 0.08, 0.43, w - 0.003], [u + 0.02, 0.43, w - 0.003]], [u, 0.4, 0]); // red / white diagonal tape
    card(BLACK, back, -0.1, 0.1, 0.95, 0.99, 0.004); // tailgate handle
    card(LAMP, back, -0.17, 0.17, 0.5, 0.63, 0.004); // plate
    write(INK, back, "1ฒค 4521", 0.04, 0, 0.545, 0.007, 0.3);
    card(SHADE, back, -HW, HW, BELT - 0.04, BELT - 0.03, 0.003); // tailgate top line
  }
}
