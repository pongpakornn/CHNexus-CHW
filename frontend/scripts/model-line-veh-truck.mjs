// 6-wheel truck ISUZU FORWARD FTR of CH.RADIATOR (white tilt cab + roof fairing, white ribbed aluminium box, black sub-frame + skirts)
//   CHR's own truck · restyled from นนท์'s 4-view sheet 168 (2026-12-20): big black windscreen, aluminium corner posts + door rails / hinges,
//   yellow reflective tape on the box edges, black side skirts with red / white reflectors, red / white rear bar, chrome-ish steel rims
//   Local axes: u = across (+u = +x when dir is "+z"), y = up from the floor, w = forward (to the cab). w = 0 is the front of the bumper.
//   Sizes: 8.45 m long, cab 2.35 m wide, box 6.3 x 2.5 m on a 1.18 m deck, top 3.63 m, wheelbase 5.0 m, tyres 1.0 m (they stand on y = 0).
import { letters } from "./model-line-equip.mjs";

const N = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] };
const [WHITE, RIB, SHADE, TAPE, YELLOW, RED, INK] = ["#f2f3f0", "#d9dde0", "#c4c9cc", "#f3a81c", "#efcd2b", "#d3202a", "#1b1e22"];
const [ALU, CHROME, BLACK, DARK, TYRE, TREAD, GLASS, LAMP, AMBER] = ["#b9c0c5", "#e6e9ec", "#1b1d20", "#2e3135", "#2a2c2f", "#3b3e42", "#14191d", "#eceff1", "#f28a1c"];

const L = 8.45; // bumper to rear doors
const [CAB, BOX0, AX_F, AX_R] = [-2.02, -2.12, -1.25, -6.25]; // back of the cab, front of the box, front / rear axle
const [RAIL, DECK, TOP, HALF] = [1.04, 1.18, 3.55, 1.25]; // black sub-frame bottom, box walls from the deck to the top, half width
const [SILVER, GROOVE] = ["#dde1e4", "#161718"]; // chrome-ish steel rim, tread groove / rim holes
const BAR = 0.72; // bottom of the red / white rear bar

/** draws the truck into kit k · (x, z) = floor point under the middle of the front bumper, dir = where the cab looks */
export function truckFtr(k, { x = 205.15, z = 4.3, dir = "+z", far = false } = {}) {
  const [a, b] = N[dir];
  const m = (u, y, w) => [x + u * b + w * a, y, z - u * a + w * b];
  const sub = (v, p) => v.map((q, i) => q - p[i]);
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  /** polygon in local (u, y, w), turned so its front looks away from the local point `inside` */
  const face = (c, pts, inside) => {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const mid = pts.reduce((s, p) => s.map((v, i) => v + p[i] / pts.length), [0, 0, 0]);
    const q = n.reduce((s, v, i) => s + v * (mid[i] - inside[i]), 0) < 0 ? [...pts].reverse() : pts;
    if (q.length === 3) k.tri(c, q.map((p) => m(...p)));
    else if (q.length === 4) k.quad(c, q.map((p) => m(...p)));
    else for (let i = 1; i < q.length - 1; i++) k.tri(c, [q[0], q[i], q[i + 1]].map((p) => m(...p)));
  };
  /** box, only the sides named: Front bacK Left Right Top Down */
  const solid = (c, u0, u1, y0, y1, w0, w1, sides = "FKLRTD") => {
    const o = [(u0 + u1) / 2, (y0 + y1) / 2, (w0 + w1) / 2];
    const v = { F: [[u0, y0, w1], [u1, y0, w1], [u1, y1, w1], [u0, y1, w1]], K: [[u0, y0, w0], [u1, y0, w0], [u1, y1, w0], [u0, y1, w0]], L: [[u0, y0, w0], [u0, y0, w1], [u0, y1, w1], [u0, y1, w0]], R: [[u1, y0, w0], [u1, y0, w1], [u1, y1, w1], [u1, y1, w0]], T: [[u0, y1, w0], [u1, y1, w0], [u1, y1, w1], [u0, y1, w1]], D: [[u0, y0, w0], [u1, y0, w0], [u1, y0, w1], [u0, y0, w1]] };
    for (const s of sides) face(c, v[s], o);
  };
  /** the same box on side s (+1 / -1) of the truck, u from a0 to b0 away from the middle · sides: Outer Inner instead of Left Right */
  const ms = (c, s, a0, b0, y0, y1, w0, w1, sides = "FKOITD") => solid(c, s > 0 ? a0 : -b0, s > 0 ? b0 : -a0, y0, y1, w0, w1, sides.replace("O", s > 0 ? "R" : "L").replace("I", s > 0 ? "L" : "R"));
  /** flat panel frames: (s, y, d) = along the face to the viewer's right, up, out towards the viewer */
  const side = (s) => (p, y, d) => [s * (HALF + d), y, -p]; // box side, p = metres back from the bumper
  const sideAt = (s, u0) => (p, y, d) => [s * (u0 + d), y, s > 0 ? -p : p]; // s > 0: right = rear; s < 0: right = front
  const front = (s, y, d) => [s, y, d]; // d = w
  const back = (s, y, d) => [-s, y, -L - d];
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
  /** loft of rounded plans stacked in y: levels [y, wFront, wBack, halfWidth, cornerRadius], front corners rounded */
  const plan = ([y, wf, wb, h, r], n) => {
    const pts = [[-h, y, wb]];
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([-h + r - r * Math.cos(t), y, wf - r + r * Math.sin(t)]); }
    for (let i = 0; i <= n; i++) { const t = (Math.PI / 2) * (i / n); pts.push([h - r + r * Math.sin(t), y, wf - r + r * Math.cos(t)]); }
    pts.push([h, y, wb]);
    return pts;
  };
  /** color = colour or (level) => colour */
  const loft = (color, levels, n, cap) => {
    const rings = levels.map((l) => plan(l, n));
    const mid = [0, (levels[0][0] + levels.at(-1)[0]) / 2, (levels[0][1] + levels[0][2]) / 2];
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < rings[j].length - 1; i++) face(typeof color === "function" ? color(j) : color, [rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]], [0, mid[1], mid[2]]);
    if (cap) face(WHITE, rings.at(-1), [0, -9, mid[2]]);
  };

  // ---- wheels (photos of a painted steel rim): charcoal tyre with round sidewall + tread blocks, silver rim with lip, ring of round vent holes, raised dish with 5 lug bolts · twins at the rear = 6 wheels
  //      the segment count is a multiple of 4, so one corner of the tyre is straight down: the tyre stands on y = 0
  const wheel = (u, w, wid, kind) => {
    const s = Math.sign(u);
    const [o, i] = [u + (s * wid) / 2, u - (s * wid) / 2];
    const c = () => [u, 0.5, w]; // every face of the wheel looks away from its middle
    if (far) { lathe(TYRE, w, 0.5, [[0.33, o], [0.5, o], [0.5, i]], 8, c); lathe(SILVER, w, 0.5, [[0.33, o], [0, o - s * 0.05]], 8, c); return; }
    const n = 20;
    // sidewall bulge, shoulder lugs, two tread blocks split by a centre groove
    if (kind === "inner") { lathe((q, j) => (j >= 1 && j <= 3 && q % 2 ? TREAD : TYRE), w, 0.5, [[0.35, o], [0.45, o], [0.5, o - s * 0.06], [0.5, i + s * 0.06], [0.45, i]], n, c); return; }
    lathe((q, j) => (j === 5 ? GROOVE : j === 4 || j === 6 ? TREAD : j >= 2 && j <= 8 && (q + (j > 5 ? 1 : 0)) % 2 ? TREAD : TYRE), w, 0.5,
      [[0.35, o], [0.42, o], [0.47, o - s * 0.015], [0.5, o - s * 0.06], [0.5, u + s * 0.02], [0.485, u + s * 0.02], [0.485, u - s * 0.02], [0.5, u - s * 0.02], [0.5, i + s * 0.06], [0.46, i + s * 0.015], [0.42, i], [0.35, i]], n, c);
    // rim = same 20 sides as the tyre (no see-through sliver): bright outer lip, slope down into a recessed hole channel, raised dish with 5 nuts
    const f = o - s * (kind === "front" ? 0.07 : 0.12); // floor of the hole channel
    const g = f + s * 0.035; // raised dish
    lathe((q, j) => (j === 0 ? CHROME : j === 1 ? ALU : SILVER), w, 0.5, [[0.35, o], [0.335, o - s * 0.02], [0.325, f], [0.235, f], [0.215, g], [0.115, g], [0.1, g + s * 0.025], [0.06, g + s * 0.025]], n, c);
    lathe(GROOVE, w, 0.5, [[0.06, g + s * 0.025], [0, g + s * 0.015]], 8, c); // centre bore
    const hole = (rr, rad, t0, cnt, fu, k, ring) => { // round hole: dark disc, grey collar under it = reads as pressed into the steel
      for (let j = 0; j < cnt; j++) {
        const t = t0 + (j * 2 * Math.PI) / cnt;
        const [cy, cw] = [0.5 + rr * Math.sin(t), w + rr * Math.cos(t)];
        const disc = (col, r2, d) => face(col, Array.from({ length: k }, (_, e) => [fu + s * d, cy + r2 * Math.sin((e * 2 * Math.PI) / k), cw + r2 * Math.cos((e * 2 * Math.PI) / k)]), [f - s, cy, cw]);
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

  // ---- chassis: dark frame rails, fuel tank, battery box, air tank, mudguards + flaps
  solid(BLACK, -0.43, 0.43, 0.7, RAIL, -L + 0.15, -0.62, far ? "LRK" : "LRKD");
  if (!far) {
    solid(BLACK, -0.85, 0.85, 0.5, 1.0, CAB, -0.62, "LRDK"); // engine under the cab
    solid(DARK, 0.5, 1.1, 0.42, 0.96, -3.65, -2.45); // fuel tank
    for (const w of [-3.35, -2.75]) solid(ALU, 0.49, 1.112, 0.41, 0.97, w - 0.025, w + 0.025, "RT"); // its straps
    solid(DARK, -1.1, -0.55, 0.5, 0.96, -3.2, -2.45); // battery box
    lathe(DARK, -4.2, 0.6, [[0, -1.0], [0.13, -1.0], [0.13, -0.5], [0, -0.5]], 8, () => [-0.75, 0.6, -4.2]); // air tank
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) { // mudguard over the rear twins
        const at = (j) => { const t = ((15 + 25 * j) * Math.PI) / 180; return [0.5 + 0.56 * Math.sin(t), AX_R + 0.56 * Math.cos(t)]; };
        const [[y0, w0], [y1, w1]] = [at(i), at(i + 1)];
        face(BLACK, [[s * 0.62, y0, w0], [s * 1.24, y0, w0], [s * 1.24, y1, w1], [s * 0.62, y1, w1]], [s, 0.5, AX_R]);
      }
      for (let i = 0; i < 6; i++) { // flare lip over the twins + liner wall behind the inner tyre
        const at = (j, r) => { const t = ((15 + 25 * j) * Math.PI) / 180; return [0.5 + r * Math.sin(t), AX_R + r * Math.cos(t)]; };
        face(BLACK, [[s * 1.25, ...at(i, 0.56)], [s * 1.25, ...at(i + 1, 0.56)], [s * 1.25, ...at(i + 1, 0.7)], [s * 1.25, ...at(i, 0.7)]], [0, 0.5, AX_R]);
        face(BLACK, [[s * 1.24, ...at(i, 0.7)], [s * 1.25, ...at(i, 0.7)], [s * 1.25, ...at(i + 1, 0.7)], [s * 1.24, ...at(i + 1, 0.7)]], [s, 0.5, AX_R]);
      }
      face(BLACK, [[s * 0.6, 0.12, AX_R - 0.62], [s * 0.6, 0.12, AX_R + 0.62], [s * 0.6, 1.1, AX_R + 0.62], [s * 0.6, 1.1, AX_R - 0.62]], [0, 0.5, AX_R]);
      ms(BLACK, s, 0.64, 1.23, 0.2, 0.72, AX_R - 0.62, AX_R - 0.6, "FKOI"); // rear mud flap
      ms(BLACK, s, 0.86, 1.19, 0.18, 0.46, AX_F - 0.68, AX_F - 0.66, "FKOI"); // front mud flap
    }
  }

  // ---- side skirts: black boards under the box between the axles and behind the rear wheels, two rows of red / white reflectors
  for (const s of [-1, 1])
    for (const [w0, w1] of [[-2.3, AX_R + 0.7], [AX_R - 0.7, -L + 0.12]]) {
      ms(BLACK, s, 1.2, 1.22, 0.36, RAIL, w1, w0, far ? "O" : "OIFKD");
      const f = side(s);
      for (const y of far ? [0.6] : [0.47, 0.76]) {
        if (far) { card(RED, f, -w0 + 0.05, -w1 - 0.05, y, y + 0.09, -0.024); continue; }
        const n = Math.round((w0 - w1 - 0.1) / 0.28), st = (w0 - w1 - 0.1) / n;
        for (let i = 0; i < n; i++) card(i % 2 ? WHITE : RED, f, -w0 + 0.05 + i * st, -w0 + 0.05 + (i + 1) * st - 0.02, y, y + 0.09, -0.024);
      }
      if (!far) for (const w of [w0 - 0.04, w1 + 0.04]) ms(BLACK, s, 1.22, 1.235, 0.36, RAIL, w - 0.03, w + 0.03, "FKO"); // end posts
    }

  // ---- box body: white ribbed aluminium walls, black sub-frame, aluminium corner posts + top / floor rails + rear header, yellow tape on the edges,
  //      a narrow side door at each end of each side (hinges on the outer edge, two lock bars) so the CH.RADIATOR logo in the middle stays clear
  solid(WHITE, -HALF, HALF, DECK, TOP, -L, BOX0, "FKLRT");
  solid(BLACK, -HALF + 0.02, HALF - 0.02, RAIL, DECK, -L, BOX0, far ? "KLR" : "FKLRD");
  solid(ALU, -HALF - 0.015, HALF + 0.015, TOP - 0.02, TOP + 0.08, -L - 0.03, -L + 0.06, far ? "KT" : "KTLRF"); // rear header
  for (const s of [-1, 1]) {
    for (const [w0, w1] of [[-L - 0.015, -L + 0.08], [BOX0 - 0.08, BOX0 + 0.015]]) ms(ALU, s, HALF - 0.08, HALF + 0.03, DECK, TOP + 0.02, w0, w1, "FKOIT"); // corner posts
    ms(ALU, s, HALF - 0.04, HALF + 0.03, TOP - 0.05, TOP + 0.02, -L + 0.06, BOX0 - 0.08, "OT"); // top rail
    const f = side(s);
    for (const [y0, y1] of [[DECK + 0.07, DECK + 0.13], [TOP - 0.13, TOP - 0.07]]) card(TAPE, f, -BOX0 + 0.1, L - 0.1, y0, y1, 0.026); // tape top + bottom
    for (const [p0, p1] of [[-BOX0 + 0.1, -BOX0 + 0.16], [L - 0.16, L - 0.1]]) card(TAPE, f, p0, p1, DECK + 0.13, TOP - 0.13, 0.026); // tape front + rear edge
  }
  if (!far) {
    for (const s of [-1, 1]) {
      ms(ALU, s, HALF - 0.02, HALF + 0.03, DECK, DECK + 0.05, -L + 0.08, BOX0 - 0.08, "OT"); // floor rail
      for (let w = BOX0 - 0.42; w > -L + 0.3; w -= 0.4) { // ribs: shallow, slanted flanks
        const [o, i] = [s * (HALF + 0.022), s * HALF];
        face(RIB, [[o, DECK + 0.05, w - 0.02], [o, DECK + 0.05, w + 0.02], [o, TOP - 0.05, w + 0.02], [o, TOP - 0.05, w - 0.02]], [0, 2, w]);
        for (const e of [-1, 1]) face(RIB, [[o, DECK + 0.05, w + e * 0.02], [i, DECK + 0.05, w + e * 0.045], [i, TOP - 0.05, w + e * 0.045], [o, TOP - 0.05, w + e * 0.02]], [0, 2, w]);
      }
      // side doors: seal outline, 4 hinges on the outer edge, 2 lock bars with keepers + handle (handles point to the middle of the box)
      const [D0, D1] = [DECK + 0.16, TOP - 0.16];
      for (const [edge, inner, bars, e] of [[BOX0 - 0.17, -2.96, [-2.6, -2.84], -1], [-L + 0.17, -7.6, [-7.94, -7.7], 1]]) {
        const [p0, p1] = [Math.min(-edge, -inner), Math.max(-edge, -inner)];
        for (const [a0, a1, y0, y1] of [[p0, p1, D0, D0 + 0.015], [p0, p1, D1 - 0.015, D1], [p0, p0 + 0.015, D0, D1], [p1 - 0.015, p1, D0, D1]]) card(SHADE, side(s), a0, a1, y0, y1, 0.027);
        for (const t of [0.08, 0.36, 0.64, 0.92]) { const y = D0 + (D1 - D0) * t; ms(ALU, s, HALF + 0.02, HALF + 0.045, y - 0.03, y + 0.03, Math.min(edge, edge + e * 0.2), Math.max(edge, edge + e * 0.2), "OFKTD"); }
        for (const w of bars) {
          ms(ALU, s, HALF + 0.03, HALF + 0.05, D0 - 0.1, D1 + 0.1, w - 0.012, w + 0.012, "OFKT"); // lock bar
          for (const y of [D0 - 0.12, D1 + 0.06]) ms(ALU, s, HALF + 0.02, HALF + 0.06, y, y + 0.06, w - 0.04, w + 0.04, "OFKTD"); // keepers
          ms(ALU, s, HALF + 0.05, HALF + 0.07, 1.84, 1.88, Math.min(w, w + e * 0.2), Math.max(w, w + e * 0.2), "OFKTD"); // handle
        }
      }
      card(AMBER, side(s), -BOX0 + 0.25, -BOX0 + 0.35, TOP - 0.24, TOP - 0.19, 0.03); // top marker lamps
      card(RED, side(s), L - 0.35, L - 0.25, TOP - 0.24, TOP - 0.19, 0.03);
      const f = sideAt(s, HALF + 0.026);
      const mid = (-L + BOX0) / 2; // middle of the box (w)
      const p = s > 0 ? -mid : mid; // to the frame's along-coordinate
      write(RED, f, "CH.RADIATOR CO.,LTD.", 0.36, p, 2.55, 0, 4.6);
      write(INK, f, "02-738-881-6   www.ch.co.th", 0.16, p, 2.1, 0, 3.2);
    }
  }

  // ---- rear: two swing doors with a yellow tape frame, 4 hinges on each outer edge, two lock bars per door, header lamps,
  //      black bar with a red / white diagonal panel between the tail lamps, under-run bar, step, plate under the bar
  if (far) {
    card(SHADE, back, -0.012, 0.012, DECK, TOP, 0.003);
    solid(BLACK, -1.24, 1.24, BAR, BAR + 0.3, -L - 0.08, -L + 0.04, "KT");
    card(WHITE, back, -0.7, 0.7, BAR + 0.05, BAR + 0.25, 0.083);
    for (const u of [-0.98, 0.98]) card(RED, back, u - 0.2, u + 0.2, BAR + 0.05, BAR + 0.25, 0.083);
  } else {
    const [D0, D1] = [DECK + 0.02, TOP - 0.02];
    for (const s of [-1, 1]) {
      ms(WHITE, s, 0.012, 1.12, D0, D1, -L - 0.02, -L, "KOITD"); // door leaf, stands out of the frame
      for (const [u0, u1, y0, y1] of [[0.06, 1.0, D0 + 0.05, D0 + 0.11], [0.06, 1.0, D1 - 0.11, D1 - 0.05], [0.06, 0.12, D0 + 0.11, D1 - 0.11], [0.94, 1.0, D0 + 0.11, D1 - 0.11]]) card(TAPE, back, Math.min(-s * u0, -s * u1), Math.max(-s * u0, -s * u1), y0, y1, 0.023); // tape frame
      for (const t of [0.08, 0.36, 0.64, 0.92]) { // hinges: strap on the door + knuckle on the corner post
        const y = DECK + (TOP - DECK) * t;
        ms(ALU, s, 0.9, 1.16, y - 0.028, y + 0.028, -L - 0.035, -L - 0.02, "KITD");
        ms(ALU, s, 1.13, 1.2, y - 0.05, y + 0.05, -L - 0.05, -L - 0.012, "KOITD");
      }
      for (const u of [0.24, 0.64]) {
        ms(ALU, s, u - 0.013, u + 0.013, RAIL + 0.04, TOP - 0.02, -L - 0.055, -L - 0.03, "KOIT"); // lock bar
        for (const y of [RAIL + 0.04, TOP - 0.09]) ms(ALU, s, u - 0.04, u + 0.04, y, y + 0.06, -L - 0.062, -L - 0.02, "KOITD"); // keepers
        ms(ALU, s, u, u + 0.26, 1.6, 1.64, -L - 0.075, -L - 0.055, "KOITD"); // handle
        ms(DARK, s, u + 0.2, u + 0.3, 1.56, 1.68, -L - 0.066, -L - 0.02, "KOITD"); // its catch
      }
      for (const [c, u] of [[RED, 1.02], [AMBER, 0.86]]) card(c, back, -s * u - 0.05, -s * u + 0.05, TOP + 0.01, TOP + 0.05, 0.034); // marker lamps on the header
      // tail lamps behind a grille at each end of the bar
      card(BLACK, back, -s * 0.99 - 0.22, -s * 0.99 + 0.22, BAR + 0.04, BAR + 0.26, 0.083);
      card(RED, back, -s * 1.07 - 0.11, -s * 1.07 + 0.11, BAR + 0.07, BAR + 0.23, 0.086);
      card(AMBER, back, -s * 0.87 - 0.07, -s * 0.87 + 0.07, BAR + 0.07, BAR + 0.23, 0.086);
      for (const y of [0.11, 0.15, 0.19]) card(BLACK, back, -s * 0.99 - 0.2, -s * 0.99 + 0.2, BAR + y - 0.006, BAR + y + 0.006, 0.089);
      for (const u of [0.86, 0.94, 1.02, 1.1]) card(BLACK, back, -s * u - 0.006, -s * u + 0.006, BAR + 0.07, BAR + 0.23, 0.089);
      ms(BLACK, s, 0.4, 0.48, 0.42, BAR + 0.05, -L, -L + 0.08, "FKOI"); // hanger of the under-run bar
      card(LAMP, back, -s * 0.85 - 0.04, -s * 0.85 + 0.04, 0.43, 0.51, 0.023); // reflector
    }
    card(DARK, back, -0.012, 0.012, D0, D1, 0.004); // gap between the doors
    solid(BLACK, -1.24, 1.24, BAR, BAR + 0.3, -L - 0.08, -L + 0.04);
    card(WHITE, back, -0.72, 0.72, BAR + 0.04, BAR + 0.26, 0.084);
    for (let u = -0.72; u < 0.6; u += 0.16) face(RED, [[u, BAR + 0.04, -L - 0.087], [u + 0.08, BAR + 0.04, -L - 0.087], [u + 0.12, BAR + 0.26, -L - 0.087], [u + 0.04, BAR + 0.26, -L - 0.087]], [u, 1, 0]); // red / white diagonal
    solid(BLACK, -1.12, 1.12, 0.42, 0.52, -L - 0.02, -L + 0.08); // under-run bar
    card(YELLOW, back, -0.24, 0.24, 0.2, 0.37, 0.05); // plate under the bar
    write(INK, back, "83-8448", 0.08, 0, 0.245, 0.053, 0.42);
    solid(BLACK, -1.18, -0.72, 0.36, 0.4, -L - 0.09, -L + 0.06); // step
    for (const u of [-1.16, -0.74]) solid(BLACK, u - 0.02, u + 0.02, 0.4, BAR + 0.02, -L, -L + 0.04, "FKLR");
  }

  // ---- cab: rounded loft · panel, slanted windscreen, header · the roof fairing on top
  const levels = [[1.0, -0.02, CAB, 1.175, 0.18], [1.5, -0.02, CAB, 1.175, 0.2], [1.82, -0.05, CAB, 1.175, 0.22], [2.6, -0.33, CAB, 1.13, 0.26], [2.72, -0.42, CAB, 1.1, 0.28]];
  loft(WHITE, levels, far ? 1 : 4, true);
  solid(WHITE, -1.1, 1.1, 1.0, 2.72, CAB, CAB + 0.1, "K");
  {
    const steps = far ? 2 : 6;
    const lev = Array.from({ length: steps + 1 }, (_, i) => { const t = ((Math.PI / 2) * i) / steps; return [2.72 + 0.7 * Math.sin(t), -0.42 - 0.85 * (1 - Math.cos(t)), CAB, 1.08 - 0.07 * Math.sin(t), 0.28 - 0.14 * Math.sin(t)]; });
    loft(WHITE, lev, far ? 1 : 3, true);
    solid(WHITE, -1.01, 1.01, 2.72, 3.42, CAB, CAB + 0.1, "K");
    if (!far) for (const u of [-0.66, -0.33, 0, 0.33, 0.66]) solid(AMBER, u - 0.045, u + 0.045, 3.23, 3.28, -0.8, -0.71, "FLRTD"); // marker lamps on the fairing
  }
  // bumper: white with a black lip, black air intake with a step, headlamps in the corners, plate
  loft((j) => (j ? WHITE : BLACK), [[0.42, 0, AX_F + 0.63, 1.19, 0.16], [0.56, 0, AX_F + 0.63, 1.19, 0.16], [1.0, 0, AX_F + 0.63, 1.19, 0.16]], far ? 1 : 3, false);
  card(BLACK, front, -0.58, 0.58, 0.5, 0.9, 0.004);
  for (const s of [-1, 1]) {
    card(BLACK, front, s * 0.85 - 0.19, s * 0.85 + 0.19, 0.58, 0.96, 0.004);
    card(LAMP, front, s * 0.81 - 0.125, s * 0.81 + 0.125, 0.61, 0.93, 0.008);
    card(AMBER, front, s * 0.98 - 0.035, s * 0.98 + 0.035, 0.61, 0.93, 0.008);
  }
  card(DARK, front, -0.56, 0.56, 1.06, 1.46, -0.015); // grille opening
  // windscreen + side glass
  const slope = (y) => -0.05 - ((y - 1.82) / 0.78) * 0.28 + 0.008; // w of the windscreen at height y
  const hw = (y) => (y <= 1.82 ? 1.175 : 1.175 - ((y - 1.82) / 0.78) * 0.045); // half width of the cab at height y
  const pane = (c, s, w0, w1, y0, y1, d = 0.005) => face(c, [[s * (hw(y0) + d), y0, w0], [s * (hw(y0) + d), y0, w1], [s * (hw(y1) + d), y1, w1], [s * (hw(y1) + d), y1, w0]], [0, (y0 + y1) / 2, (w0 + w1) / 2]);
  const glassSide = (c, s, y0, y1, wb, d) => face(c, [[s * (hw(y0) + d), y0, wb], [s * (hw(y0) + d), y0, slope(y0) - 0.3], [s * (hw(y1) + d), y1, slope(y1) - 0.3], [s * (hw(y1) + d), y1, wb]], [0, 2.2, -0.9]); // front edge along the A-pillar
  face(GLASS, [[-1.0, 1.85, slope(1.85)], [1.0, 1.85, slope(1.85)], [0.94, 2.6, slope(2.6)], [-0.94, 2.6, slope(2.6)]], [0, 2.2, -1]);
  // black fender round the front wheel, step box behind it
  for (const s of [-1, 1]) {
    glassSide(GLASS, s, 1.86, 2.52, -1.4, 0.008);
    if (far) { ms(BLACK, s, 0.85, 1.2, 0.42, 1.0, AX_F - 0.66, CAB, "OF"); continue; }
    // fender: tunnel + wide flare lip round the wheel (from just below the axle over the top), closed by a dark liner wall behind the tyre
    const NA = 20, TA = -0.45, TB = Math.PI + 0.45;
    const pt = (i, r) => { const t = TA + ((TB - TA) * i) / NA; return [0.5 + r * Math.sin(t), AX_F + r * Math.cos(t)]; };
    for (let i = 0; i < NA; i++) {
      const [p0, p1] = [pt(i, 0.56), pt(i + 1, 0.56)];
      face(BLACK, [[s * 0.84, ...p0], [s * 1.22, ...p0], [s * 1.22, ...p1], [s * 0.84, ...p1]], [s, 0.5 + 9 * (p0[0] - 0.5), AX_F + 9 * (p0[1] - AX_F)]); // tunnel, faces the tyre
      face(BLACK, [[s * 1.22, ...p0], [s * 1.22, ...p1], [s * 1.22, ...pt(i + 1, 0.74)], [s * 1.22, ...pt(i, 0.74)]], [0, 0.5, AX_F]); // flare face
      face(BLACK, [[s * 1.2, ...pt(i, 0.74)], [s * 1.22, ...pt(i, 0.74)], [s * 1.22, ...pt(i + 1, 0.74)], [s * 1.2, ...pt(i + 1, 0.74)]], [s, 0.5, AX_F]); // lip edge
    }
    face(BLACK, [[s * 0.84, 0.2, AX_F - 0.64], [s * 0.84, 0.2, AX_F + 0.64], [s * 0.84, 1.1, AX_F + 0.64], [s * 0.84, 1.1, AX_F - 0.64]], [0, 0.5, AX_F]); // liner wall: nothing to see through behind the tyre
    ms(BLACK, s, 0.85, 1.2, 0.42, 1.0, AX_F - 0.7, CAB, "FKOD");
    for (const y of [0.52, 0.76]) ms(ALU, s, 0.9, 1.215, y, y + 0.03, AX_F - 0.68, CAB + 0.06, "TFKO"); // steps
    ms(BLACK, s, 0.85, 1.2, 0.5, 1.0, -0.62, AX_F + 0.6, "OK"); // fender in front of the wheel
  }
  if (far) return;
  // front: wiper cowl + wipers, grille slats, ISUZU, badges, cab / bumper gap, intake step, fog lamps, plate
  face(BLACK, [[-1.0, 1.82, slope(1.82)], [1.0, 1.82, slope(1.82)], [0.99, 1.865, slope(1.865) + 0.002], [-0.99, 1.865, slope(1.865) + 0.002]], [0, 2.2, -1]);
  for (const u of [-0.6, 0.25]) face(BLACK, [[u, 1.88, slope(1.88) + 0.006], [u + 0.55, 1.97, slope(1.97) + 0.006], [u + 0.55, 1.99, slope(1.99) + 0.006], [u, 1.9, slope(1.9) + 0.006]], [0, 2, -1]);
  for (const y of [1.12, 1.24, 1.36]) card(WHITE, front, -0.53, 0.53, y, y + 0.06, -0.011); // grille slats
  card(CHROME, front, -0.2, 0.2, 1.52, 1.57, -0.012);
  write(INK, front, "ISUZU", 0.11, 0, 1.62, -0.03, 0.46);
  write(INK, front, "FORWARD", 0.045, -0.62, 1.65, -0.03, 0.28);
  write(RED, front, "FTR 360", 0.045, 0.66, 1.65, -0.03, 0.26);
  card(BLACK, front, -1.02, 1.02, 0.985, 1.02, 0.004);
  solid(ALU, -0.5, 0.5, 0.84, 0.86, 0, 0.05, "TFLRD"); // step in the intake
  for (const u of [-0.42, 0.42]) card(LAMP, front, u - 0.08, u + 0.08, 0.445, 0.505, 0.004);
  card(YELLOW, front, -0.2, 0.2, 0.62, 0.76, 0.008);
  write(INK, front, "70-1446", 0.06, 0, 0.66, 0.011, 0.34);
  // side: black window frame, quarter window, door lines, handle, FTR badge, bus-style mirrors on black arms
  for (const s of [-1, 1]) {
    glassSide(BLACK, s, 1.83, 2.55, -1.92, 0.004);
    pane(GLASS, s, -1.88, -1.47, 1.9, 2.52, 0.008); // quarter window
    pane(SHADE, s, -1.46, -1.445, 1.0, 1.82); // door, rear edge
    pane(SHADE, s, -0.345, -0.33, 1.02, 1.82); // door, front edge
    pane(BLACK, s, -1.36, -1.18, 1.66, 1.71); // handle
    write(RED, sideAt(s, 1.182), "FTR", 0.075, s * 0.62, 1.54, 0, 0.22);
    k.wire(BLACK, m(s * 1.12, 2.66, -0.5), m(s * 1.4, 2.68, -0.08), 0.016);
    k.wire(BLACK, m(s * 1.4, 2.68, -0.08), m(s * 1.4, 1.84, -0.08), 0.016);
    k.wire(BLACK, m(s * 1.4, 1.84, -0.08), m(s * 1.17, 1.78, -0.32), 0.016);
    ms(BLACK, s, 1.33, 1.46, 2.06, 2.6, -0.14, -0.06); // main mirror
    ms(ALU, s, 1.345, 1.445, 2.09, 2.57, -0.143, -0.1, "K"); // its glass
    ms(BLACK, s, 1.34, 1.45, 1.86, 2.0, -0.14, -0.05); // wide-angle mirror below it
  }
}
