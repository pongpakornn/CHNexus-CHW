// ISUZU FRR (FORWARD) 6-wheel box truck · นนท์'s 4-view sheet 142.webp (2026-12-19) · toolbox tool only
//   White tilt cab with black windscreen, big black mirrors on arms, grille + ISUZU letters, aero roof fairing;
//   ribbed white aluminium box with aluminium corner posts, a double side door on each side (hinges, lock bars, handles),
//   yellow reflective tape on the box edges, black side panels with red / white reflectors, rear swing doors, red / white rear bar, mud flaps.
//   Local axes from frame(): u = across, y = up, w = forward (w = 0 = front of the bumper).
//   Sizes: 7.7 m long, cab 2.08 m wide, box 5.65 x 2.3 m on a 1.02 m deck, top 3.28 m, wheelbase 4.3 m, tyres 0.86 m (they stand on y = 0).
import { frame } from "./model-line-veh-frame.mjs";
import { COL, vehParts } from "./model-line-veh-pickup.mjs";

const { WHITE, RIB, SHADE, BLACK, DARK, CHROME, ALU, GLASS, LAMP, AMBER, YELLOW, RED, INK } = COL;
const L = 7.7; // bumper to the rear doors
const [CAB, BOX0, AX_F, AX_R, R] = [-1.92, -2.02, -1.12, -5.42, 0.43]; // back of the cab, front of the box, front / rear axle, tyre radius
const [RAIL, DECK, TOP, HALF, CH] = [0.9, 1.02, 3.28, 1.15, 1.04]; // sub-frame bottom, box floor, box top, box half width, cab half width
const S = R / 0.5; // arcs below are drawn for a 0.5 m tyre
const BAR = 0.6; // bottom of the rear red / white bar

/** draws the truck into kit k · (x, z) = floor point under the middle of the front bumper, dir = where the cab looks */
export function truckFrr(k, { x = 0, z = 0, dir = "+z", far = false } = {}) {
  const g = frame(k, x, z, dir);
  const { m, face, solid } = g;
  const { ms, sideP, sideT, backAt, frontAt, card, write, loft, wheel } = vehParts(g, far);
  const front = frontAt(0), back = backAt(-L);

  // ---- wheels: singles in front, twins at the rear = 6 wheels
  for (const s of [-1, 1]) {
    wheel(s * 0.93, AX_F, 0.28, "front", R);
    if (far) { wheel(s * 0.82, AX_R, 0.5, "rear", R); continue; }
    wheel(s * 0.69, AX_R, 0.24, "inner", R);
    wheel(s * 0.95, AX_R, 0.24, "rear", R);
  }

  // ---- chassis: black rails, engine under the cab, rear axle, mudguards over the twins, mud flaps
  solid(BLACK, -0.42, 0.42, 0.6, RAIL, -L + 0.15, -0.55, far ? "LRK" : "LRKD");
  if (!far) {
    solid(BLACK, -0.8, 0.8, 0.45, 0.95, CAB, -0.55, "LRDK"); // engine
    solid(BLACK, -0.42, 0.42, 0.34, 0.56, AX_R - 0.18, AX_R + 0.18, "FKTD"); // rear axle housing
    const at = (j, r) => { const t = ((15 + 25 * j) * Math.PI) / 180; return [R + r * S * Math.sin(t), AX_R + r * S * Math.cos(t)]; };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        face(BLACK, [[s * 0.55, ...at(i, 0.56)], [s * 1.1, ...at(i, 0.56)], [s * 1.1, ...at(i + 1, 0.56)], [s * 0.55, ...at(i + 1, 0.56)]], [s, R, AX_R]); // mudguard
        face(BLACK, [[s * 1.11, ...at(i, 0.56)], [s * 1.11, ...at(i + 1, 0.56)], [s * 1.11, ...at(i + 1, 0.68)], [s * 1.11, ...at(i, 0.68)]], [0, R, AX_R]); // flare lip
      }
      face(BLACK, [[s * 0.53, 0.1, AX_R - 0.55], [s * 0.53, 0.1, AX_R + 0.55], [s * 0.53, RAIL, AX_R + 0.55], [s * 0.53, RAIL, AX_R - 0.55]], [0, R, AX_R]); // liner behind the inner tyre
      ms(BLACK, s, 0.56, 1.1, 0.14, 0.64, AX_R - 0.57, AX_R - 0.55, "FKOI"); // rear mud flap
      ms(ALU, s, 0.58, 1.08, 0.59, 0.63, AX_R - 0.575, AX_R - 0.57, "K"); // its top strip
      ms(BLACK, s, 0.8, 1.06, 0.14, 0.38, AX_F - 0.56, AX_F - 0.54, "FKOI"); // front mud flap
    }
  }

  // ---- side panels: black boards between the axles and behind the rear wheels, two rows of red / white reflectors
  for (const s of [-1, 1])
    for (const [w0, w1] of [[CAB - 0.18, AX_R + 0.6], [AX_R - 0.6, -L + 0.12]]) {
      ms(BLACK, s, 1.09, 1.1, 0.34, RAIL, w1, w0, far ? "O" : "OIFK");
      const f = sideP(s, 1.1);
      for (const y of far ? [0.6] : [0.42, 0.72]) {
        if (far) { card(RED, f, -w0 + 0.05, -w1 - 0.05, y, y + 0.08, 0.006); continue; }
        const n = Math.round((w0 - w1 - 0.1) / 0.28), st = (w0 - w1 - 0.1) / n;
        for (let i = 0; i < n; i++) card(i % 2 ? WHITE : RED, f, -w0 + 0.05 + i * st, -w0 + 0.05 + (i + 1) * st - 0.02, y, y + 0.08, 0.006);
      }
      if (!far) for (const w of [w0 - 0.06, w1 + 0.06]) ms(BLACK, s, 1.1, 1.12, 0.34, RAIL, w - 0.03, w + 0.03, "FKO"); // end posts
    }

  // ---- box: white ribbed walls, black sub-frame, aluminium corner posts + top rail, yellow tape on the edges
  solid(WHITE, -HALF, HALF, DECK, TOP, -L, BOX0, "FKLRT");
  solid(BLACK, -HALF + 0.02, HALF - 0.02, RAIL, DECK, -L, BOX0, "FKLRD");
  for (const s of [-1, 1]) {
    for (const [w0, w1] of [[-L - 0.015, -L + 0.08], [BOX0 - 0.08, BOX0 + 0.015]]) ms(ALU, s, HALF - 0.08, HALF + 0.03, DECK, TOP + 0.02, w0, w1, "FKOI"); // corner posts
    ms(ALU, s, HALF - 0.04, HALF + 0.03, TOP - 0.05, TOP + 0.02, -L - 0.015, BOX0 + 0.015, "OTD"); // top rail
    ms(ALU, s, HALF - 0.02, HALF + 0.03, DECK, DECK + 0.05, -L, BOX0, "OT"); // floor rail
    const f = sideP(s, HALF);
    for (const [y0, y1] of [[DECK + 0.07, DECK + 0.12], [TOP - 0.12, TOP - 0.07]]) card(YELLOW, f, -BOX0 + 0.1, L - 0.1, y0, y1, 0.026); // tape top + bottom
    for (const [p0, p1] of [[-BOX0 + 0.1, -BOX0 + 0.15], [L - 0.15, L - 0.1]]) card(YELLOW, f, p0, p1, DECK + 0.12, TOP - 0.12, 0.026); // tape front + rear edge
    if (far) continue;
    for (let w = BOX0 - 0.35; w > -L + 0.25; w -= 0.3) { // ribs: shallow, slanted flanks
      const [o, i] = [s * (HALF + 0.02), s * HALF];
      face(RIB, [[o, DECK + 0.05, w - 0.02], [o, DECK + 0.05, w + 0.02], [o, TOP - 0.05, w + 0.02], [o, TOP - 0.05, w - 0.02]], [0, 2, w]);
      for (const e of [-1, 1]) face(RIB, [[o, DECK + 0.05, w + e * 0.02], [i, DECK + 0.05, w + e * 0.04], [i, TOP - 0.05, w + e * 0.04], [o, TOP - 0.05, w + e * 0.02]], [0, 2, w]);
    }
    // double side door in the middle of the box: seal outline, 4 hinges on each outer edge, 2 lock bars + handle per leaf
    const [S0, S1, Sm] = [-3.45, -6.25, -4.85];
    const [D0, D1] = [DECK + 0.14, TOP - 0.14];
    for (const [p0, p1, y0, y1] of [[-S0, -S1, D0, D0 + 0.015], [-S0, -S1, D1 - 0.015, D1], [-S0, -S0 + 0.015, D0, D1], [-S1 - 0.015, -S1, D0, D1], [-Sm - 0.008, -Sm + 0.008, D0, D1]]) card(SHADE, f, p0, p1, y0, y1, 0.027);
    for (const [edge, e] of [[S0, -1], [S1, 1]])
      for (const t of [0.1, 0.37, 0.63, 0.9]) { const y = D0 + (D1 - D0) * t; ms(ALU, s, HALF + 0.02, HALF + 0.045, y - 0.03, y + 0.03, Math.min(edge, edge + e * 0.22), Math.max(edge, edge + e * 0.22), "OFKTD"); }
    for (const w of [S0 - 0.3, Sm + 0.25, Sm - 0.25, S1 + 0.3]) {
      ms(ALU, s, HALF + 0.03, HALF + 0.05, D0 - 0.08, D1 + 0.08, w - 0.012, w + 0.012, "OFKT"); // lock bar
      for (const y of [D0 - 0.1, D1 + 0.04]) ms(ALU, s, HALF + 0.02, HALF + 0.06, y, y + 0.06, w - 0.04, w + 0.04, "OFKTD"); // keepers
      const h = w > Sm ? 1 : -1; // handle points away from the middle of the door
      ms(ALU, s, HALF + 0.05, HALF + 0.07, 1.86, 1.9, Math.min(w, w + h * 0.24), Math.max(w, w + h * 0.24), "OFKTD");
    }
    for (const w of [BOX0 - 0.2, -L + 0.2]) card(w > -3 ? AMBER : RED, f, -w - 0.05, -w + 0.05, TOP - 0.22, TOP - 0.17, 0.03); // top marker lamps
  }

  // ---- rear: two swing doors with seals, 4 hinges each, 2 lock bars per door, yellow tape frame, red / white bar with tail lamps, under-run bar, plate
  if (far) {
    card(DARK, back, -0.012, 0.012, DECK, TOP, 0.003);
    solid(BLACK, -1.1, 1.1, BAR, BAR + 0.28, -L - 0.08, -L + 0.04, "KT");
    for (const u of [-0.92, 0.92]) card(RED, back, u - 0.15, u + 0.15, BAR + 0.05, BAR + 0.23, 0.083);
  } else {
    const [D0, D1] = [DECK + 0.03, TOP - 0.03];
    for (const s of [-1, 1]) {
      ms(WHITE, s, 0.012, 1.05, D0, D1, -L - 0.02, -L, "KOITD"); // door leaf
      for (const [u0, u1, y0, y1] of [[0.06, 1.0, D0 + 0.05, D0 + 0.1], [0.06, 1.0, D1 - 0.1, D1 - 0.05], [0.06, 0.11, D0 + 0.1, D1 - 0.1], [0.95, 1.0, D0 + 0.1, D1 - 0.1]]) card(YELLOW, back, Math.min(s * u0, s * u1), Math.max(s * u0, s * u1), y0, y1, 0.023); // tape frame
      for (const t of [0.08, 0.36, 0.64, 0.92]) {
        const y = DECK + (TOP - DECK) * t;
        ms(ALU, s, 0.86, 1.1, y - 0.028, y + 0.028, -L - 0.035, -L - 0.02, "KITD"); // hinge strap
        ms(ALU, s, 1.08, 1.16, y - 0.05, y + 0.05, -L - 0.05, -L - 0.012, "KOITD"); // knuckle
      }
      for (const u of [0.2, 0.62]) {
        ms(ALU, s, u - 0.013, u + 0.013, RAIL + 0.04, TOP + 0.03, -L - 0.055, -L - 0.03, "KOIT"); // lock bar
        for (const y of [RAIL + 0.04, TOP - 0.04]) ms(ALU, s, u - 0.04, u + 0.04, y, y + 0.06, -L - 0.062, -L - 0.02, "KOITD"); // keepers
        ms(ALU, s, u, u + 0.26, 1.62, 1.66, -L - 0.075, -L - 0.055, "KOITD"); // handle
        ms(DARK, s, u + 0.2, u + 0.3, 1.58, 1.7, -L - 0.066, -L - 0.02, "KOITD"); // its catch
      }
      // tail lamps at the ends of the bar: red, amber, white
      card(BLACK, back, s * 0.92 - 0.19, s * 0.92 + 0.19, BAR + 0.03, BAR + 0.25, 0.083);
      card(RED, back, s * 0.99 - 0.08, s * 0.99 + 0.08, BAR + 0.06, BAR + 0.22, 0.086);
      card(AMBER, back, s * 0.85 - 0.05, s * 0.85 + 0.05, BAR + 0.06, BAR + 0.22, 0.086);
      ms(BLACK, s, 0.4, 0.48, 0.38, BAR + 0.05, -L, -L + 0.08, "FKOI"); // hanger of the under-run bar
      card(LAMP, back, s * 0.6 - 0.035, s * 0.6 + 0.035, 0.39, 0.46, 0.023); // reflector
    }
    card(DARK, back, -0.012, 0.012, D0, D1, 0.004); // gap between the doors
    solid(BLACK, -1.12, 1.12, BAR, BAR + 0.28, -L - 0.08, -L + 0.04);
    const w = -L - 0.084;
    face(WHITE, [[-0.7, BAR + 0.04, w], [0.7, BAR + 0.04, w], [0.7, BAR + 0.24, w], [-0.7, BAR + 0.24, w]], [0, 1, 0]);
    for (let u = -0.7; u < 0.58; u += 0.16) face(RED, [[u, BAR + 0.04, w - 0.003], [u + 0.08, BAR + 0.04, w - 0.003], [u + 0.12, BAR + 0.24, w - 0.003], [u + 0.04, BAR + 0.24, w - 0.003]], [u, 1, 0]); // red / white diagonal
    solid(BLACK, -1.08, 1.08, 0.38, 0.47, -L - 0.02, -L + 0.08); // under-run bar
    card(YELLOW, back, -0.22, 0.22, 0.2, 0.36, 0.05); // plate under the bar
    write(INK, back, "71-2354", 0.075, 0, 0.245, 0.053, 0.38);
  }

  // ---- cab: rounded loft · panel, slanted windscreen, header · aero roof fairing on top
  loft(WHITE, [[0.95, -0.02, CAB, CH, 0.16], [1.4, -0.02, CAB, CH, 0.18], [1.7, -0.05, CAB, CH, 0.2], [2.45, -0.3, CAB, CH - 0.04, 0.24], [2.56, -0.38, CAB, CH - 0.07, 0.26]], far ? 1 : 4, WHITE);
  solid(WHITE, -CH, CH, 0.95, 2.56, CAB, CAB + 0.1, "K");
  {
    const steps = far ? 2 : 6;
    const lev = Array.from({ length: steps + 1 }, (_, i) => { const t = ((Math.PI / 2) * i) / steps; return [2.56 + 0.62 * Math.sin(t), -0.38 - 0.72 * (1 - Math.cos(t)), CAB, CH - 0.07 - 0.06 * Math.sin(t), 0.26 - 0.12 * Math.sin(t)]; });
    loft(WHITE, lev, far ? 1 : 3, WHITE);
    solid(WHITE, -CH + 0.13, CH - 0.13, 2.56, 3.18, CAB, CAB + 0.1, "K");
    if (!far) for (const u of [-0.5, 0, 0.5]) solid(LAMP, u - 0.04, u + 0.04, 3.02, 3.06, -0.86, -0.78, "FLRTD"); // lamps on the fairing
  }
  // bumper: black lip, white body, headlamps in the corners
  loft((j) => (j ? WHITE : BLACK), [[0.38, 0, AX_F + 0.58, CH + 0.04, 0.15], [0.52, 0, AX_F + 0.58, CH + 0.04, 0.15], [0.95, 0, AX_F + 0.58, CH + 0.04, 0.15]], far ? 1 : 3, null);
  card(BLACK, front, -0.5, 0.5, 0.46, 0.82, 0.004);
  for (const s of [-1, 1]) {
    card(BLACK, front, s * 0.76 - 0.17, s * 0.76 + 0.17, 0.55, 0.9, 0.004);
    card(LAMP, front, s * 0.72 - 0.11, s * 0.72 + 0.11, 0.58, 0.87, 0.008);
    card(AMBER, front, s * 0.88 - 0.03, s * 0.88 + 0.03, 0.58, 0.87, 0.008);
  }
  card(DARK, front, -0.5, 0.5, 1.0, 1.38, -0.015); // grille opening
  const slope = (y) => -0.05 - ((y - 1.7) / 0.75) * 0.25 + 0.008; // w of the windscreen at height y
  const hw = (y) => (y <= 1.7 ? CH : CH - ((y - 1.7) / 0.75) * 0.04); // half width of the cab at height y
  const pane = (c, s, w0, w1, y0, y1, d = 0.005) => face(c, [[s * (hw(y0) + d), y0, w0], [s * (hw(y0) + d), y0, w1], [s * (hw(y1) + d), y1, w1], [s * (hw(y1) + d), y1, w0]], [0, (y0 + y1) / 2, (w0 + w1) / 2]);
  const glassSide = (c, s, y0, y1, wb, d) => face(c, [[s * (hw(y0) + d), y0, wb], [s * (hw(y0) + d), y0, slope(y0) - 0.28], [s * (hw(y1) + d), y1, slope(y1) - 0.28], [s * (hw(y1) + d), y1, wb]], [0, 2.1, -0.9]);
  face(GLASS, [[-0.88, 1.74, slope(1.74)], [0.88, 1.74, slope(1.74)], [0.83, 2.42, slope(2.42)], [-0.83, 2.42, slope(2.42)]], [0, 2.1, -1]); // windscreen
  // black fender round the front wheel, step box behind it
  for (const s of [-1, 1]) {
    glassSide(GLASS, s, 1.74, 2.38, -1.28, 0.008);
    if (far) { ms(BLACK, s, 0.76, 1.07, 0.4, 0.95, AX_F - 0.6, CAB, "OF"); continue; }
    const NA = 20, TA = -0.45, TB = Math.PI + 0.45;
    const pt = (i, r) => { const t = TA + ((TB - TA) * i) / NA; return [R + r * S * Math.sin(t), AX_F + r * S * Math.cos(t)]; };
    for (let i = 0; i < NA; i++) {
      const [p0, p1] = [pt(i, 0.56), pt(i + 1, 0.56)];
      face(BLACK, [[s * 0.76, ...p0], [s * 1.08, ...p0], [s * 1.08, ...p1], [s * 0.76, ...p1]], [s, R + 9 * (p0[0] - R), AX_F + 9 * (p0[1] - AX_F)]); // tunnel, faces the tyre
      face(BLACK, [[s * 1.08, ...p0], [s * 1.08, ...p1], [s * 1.08, ...pt(i + 1, 0.72)], [s * 1.08, ...pt(i, 0.72)]], [0, R, AX_F]); // flare face
      face(BLACK, [[s * 1.06, ...pt(i, 0.72)], [s * 1.08, ...pt(i, 0.72)], [s * 1.08, ...pt(i + 1, 0.72)], [s * 1.06, ...pt(i + 1, 0.72)]], [s, R, AX_F]); // lip edge
    }
    face(BLACK, [[s * 0.76, 0.18, AX_F - 0.56], [s * 0.76, 0.18, AX_F + 0.56], [s * 0.76, 0.95, AX_F + 0.56], [s * 0.76, 0.95, AX_F - 0.56]], [0, R, AX_F]); // liner wall
    ms(BLACK, s, 0.76, 1.07, 0.38, 0.95, AX_F - 0.62, CAB, "FKOD");
    for (const y of [0.46, 0.68]) ms(ALU, s, 0.8, 1.075, y, y + 0.03, AX_F - 0.6, CAB + 0.06, "TFKO"); // steps
    ms(BLACK, s, 0.76, 1.07, 0.45, 0.95, -0.55, AX_F + 0.52, "OK"); // fender in front of the wheel
  }
  if (far) return;
  // front: wiper cowl + wipers, grille slats, ISUZU, badges, cab / bumper gap, plate
  face(BLACK, [[-0.89, 1.7, slope(1.7)], [0.89, 1.7, slope(1.7)], [0.88, 1.745, slope(1.745) + 0.002], [-0.88, 1.745, slope(1.745) + 0.002]], [0, 2.1, -1]);
  for (const u of [-0.55, 0.2]) face(BLACK, [[u, 1.76, slope(1.76) + 0.006], [u + 0.5, 1.84, slope(1.84) + 0.006], [u + 0.5, 1.86, slope(1.86) + 0.006], [u, 1.78, slope(1.78) + 0.006]], [0, 2, -1]);
  for (const y of [1.06, 1.16, 1.26]) card(WHITE, front, -0.47, 0.47, y, y + 0.05, -0.011); // grille slats
  card(CHROME, front, -0.18, 0.18, 1.43, 1.47, -0.012);
  write(INK, front, "ISUZU", 0.1, 0, 1.5, -0.03, 0.42);
  write(INK, front, "FORWARD", 0.04, -0.56, 1.55, -0.03, 0.24);
  write(RED, front, "FRR 190", 0.04, 0.58, 1.55, -0.03, 0.24);
  card(BLACK, front, -0.9, 0.9, 0.93, 0.96, 0.004);
  card(YELLOW, front, -0.18, 0.18, 0.56, 0.69, 0.008);
  write(INK, front, "70-2851", 0.055, 0, 0.6, 0.011, 0.3);
  // side: black window frame, quarter window, door lines, handle, red FRR badge, big mirrors on black arms
  for (const s of [-1, 1]) {
    glassSide(BLACK, s, 1.71, 2.41, -1.8, 0.004);
    pane(GLASS, s, -1.76, -1.4, 1.78, 2.38, 0.008); // quarter window
    pane(SHADE, s, -1.38, -1.365, 0.97, 1.7); // door, rear edge
    pane(SHADE, s, -0.3, -0.285, 0.99, 1.7); // door, front edge
    pane(BLACK, s, -1.28, -1.12, 1.54, 1.59); // handle
    write(RED, sideT(s, CH + 0.007), "FRR", 0.07, s * 0.58, 1.42, 0, 0.2);
    k.wire(BLACK, m(s * 0.98, 2.5, -0.45), m(s * 1.28, 2.52, -0.06), 0.016);
    k.wire(BLACK, m(s * 1.28, 2.52, -0.06), m(s * 1.28, 1.72, -0.06), 0.016);
    k.wire(BLACK, m(s * 1.28, 1.72, -0.06), m(s * 1.05, 1.66, -0.3), 0.016);
    ms(BLACK, s, 1.21, 1.34, 1.94, 2.46, -0.12, -0.04); // main mirror
    ms(ALU, s, 1.225, 1.325, 1.97, 2.43, -0.123, -0.08, "K"); // its glass
    ms(BLACK, s, 1.22, 1.33, 1.76, 1.88, -0.12, -0.03); // wide-angle mirror below it
  }
}
