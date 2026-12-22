// End of production line ZONE J (press PM-200-30, robot RB-340-83), drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   Plant metres, the viewer stands at the walkway (+Z) and looks to -Z; the cross aisle is at +X. Free floor: x 130.9..136.3, z -16.2..-12 (main aisle widened, plantWiden.json: written in the NEW coordinates).
import fs from "node:fs";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

/** gate of the fence the rack comes through: [x0, x1, z of the fence] · its posts (132.53 / 134.09) stay */
export const OPENINGS_J = [[132.56, 134.06, -16.295]];
// way of the parts (underside), its end = middle of the first part that waits at the stop: PLAY reads the same file
const { way: WAY } = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8")).find((z) => z.zone === "J");
const [SX, FROM, TO] = [WAY[0][0], WAY[0].slice(1), WAY[1].slice(1)];
/** half the biggest part of this line (21.3 cm) with a little air, half the bed */
const [PART, HALF] = [0.225, 0.27];
if (WAY.length !== 2 || WAY[1][0] !== SX || SX - HALF - 0.05 < OPENINGS_J[0][0] || SX + HALF + 0.05 > 133.54 || TO[1] + PART > -14.4) throw new Error("ZONE J: the way of the parts (zoneOut.json) does not fit the gate, the table or the rack");
const [BLUE, BOARD, PAPER, INK, YELLOW, RED] = ["#2466c8", "#1f62b8", "#f3f4f1", "#1c1f24", "#f0cf28", "#b3202c"];
const [STAND, MESHY, WHITE, DARKEN, ORANGE] = ["#1f6b45", "#2b2e31", "#f1f2ef", "#3c4145", "#ee7a1c"];

/** what can be moved in LAYOUT (model-line-move.mjs) · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-J-WHITEBOARD", name: "WHITEBOARD", th: "กระดานขาวตารางแดง", box: [131.4, 132.46, -16.3, -16.12], y: [1.19, 2.02] },
  { id: "FX-J-BOARD-BLUE", name: "BLUE BOARD", th: "บอร์ดน้ำเงินติดเอกสาร", box: [131.4, 132.46, -16.3, -16.12], y: [0.64, 1.19] },
  { id: "FX-J-NC-NG", name: "NC / NG BOXES", th: "กล่องงาน NC / NG", box: [131.45, 132.43, -16.2, -15.75] },
  { id: "FX-J-GATE", name: "GATE COVER", th: "ตะแกรงเหนือช่องทางออก", box: [132.33, 134.25, -16.35, -15.95], y: [1.34, 2.3] },
  { id: "FX-J-EXIT-RACK", name: "EXIT RACK", th: "รางชิ้นงานออก", box: [132.83, 133.545, -17.7, -14.35] },
  { id: "FX-J-Q-POINT", name: "Q-POINT BOARD", th: "บอร์ด Q-POINT", box: [133.55, 134.1, -16.06, -15.975], y: [0.8, 1.65] },
  { id: "FX-J-TABLE", name: "WORK TABLE", th: "โต๊ะตรวจงาน", box: [133.55, 134.22, -16, -14.95], y: [0, 1.1] },
  { id: "FX-J-FAN", name: "FAN", th: "พัดลมตั้งพื้น", box: [134.3, 135, -16.3, -15.7], not: (p) => p.lo[2] > -15.9 && p.hi[1] < 1.6 },
  { id: "FX-J-CHUTER", name: "CHUTER K/B", th: "รางใส่คัมบัง", box: [134.15, 135.5, -16.05, -15.6] },
  { id: "FX-J-TOTE-PALLET", name: "TOTE PALLET", th: "พาเลทกล่องเขียว / ดำ", box: [134.2, 135.85, -15.52, -14.3], kind: "pallet", maxLevels: 4, decks: [0.13] },
  { id: "FX-J-STEEL-PALLET", name: "STEEL PALLET", th: "พาเลทเหล็กเปล่า", box: [134.1, 135.6, -13.36, -12.2] },
  { id: "FX-J-EMPTY-BOX", name: "EMPTY BOX RACK", th: "ชั้นกล่องเปล่า", box: [131.9, 133.2, -14.1, -11.97] },
  { id: "FX-J-STEEL-BIN", name: "STEEL BIN", th: "ถังเศษเหล็กดำ", box: [130.9, 131.85, -13.6, -12.2] },
  { id: "FX-J-SIGN", name: "ZONE SIGN", th: "ป้าย ZONE : J", box: [135.1, 136.22, -17.18, -16.14], y: [2, 2.42] },
  { id: "FX-J-DELAY", name: "DELAY K/B", th: "กล่องคัมบังล่าช้า", box: [135.35, 135.86, -16.25, -16.14], y: [0.7, 1.4] },
  { id: "FX-J-BOARD-1", name: "NOTICE BOARD 1", th: "บอร์ดเอกสาร 1", box: [136.04, 136.14, -16.97, -16.57], y: [0.93, 1.94] },
  { id: "FX-J-BOARD-2", name: "NOTICE BOARD 2", th: "บอร์ดเอกสาร 2", box: [136.04, 136.14, -17.97, -17.55], y: [0.93, 1.94] },
  { id: "FX-J-SAMPLE-1", name: "SAMPLE BOARD 1", th: "บอร์ดชิ้นงานตัวอย่าง 1", box: [136.04, 136.14, -17.51, -16.99], y: [1.18, 1.66] },
  { id: "FX-J-SAMPLE-2", name: "SAMPLE BOARD 2", th: "บอร์ดชิ้นงานตัวอย่าง 2", box: [136.04, 136.14, -17.51, -16.99], y: [0.7, 1.18] },
  { id: "FX-J-SAMPLE-3", name: "SAMPLE BOARD 3", th: "บอร์ดชิ้นงานตัวอย่าง 3", box: [136.04, 136.14, -18.53, -18.01], y: [1.18, 1.66] },
  { id: "FX-J-SAMPLE-4", name: "SAMPLE BOARD 4", th: "บอร์ดชิ้นงานตัวอย่าง 4", box: [136.04, 136.14, -18.53, -18.01], y: [0.7, 1.18] },
];

export function zoneJ(far) {
  const k = kit();
  const P = props(k, far);
  const { axes, face, card, flat, solid, write, pipe, joint } = P;
  /** plant axes, for things that look to the walkway */
  const g = (x, y, z) => [x, y, z];
  const text = (...a) => !far && write(...a);
  const fine = (...a) => !far && card(...a);
  const tray = (c, inner, x0, x1, y0, y1, z0, z1, floor = 0.02) => {
    solid(c, g, x0, x1, y0, y1, z0, z1, "FKLR");
    if (far) return flat(inner, g, x0, x1, y1, z0, z1);
    const t = 0.02;
    solid(inner, g, x0 + t, x1 - t, y0 + floor, y1, z0 + t, z1 - t, "FKLR");
    flat(inner, g, x0 + t, x1 - t, y0 + floor, z0 + t, z1 - t);
    for (const [a, b, d, e] of [[x0, x1, z0, z0 + t], [x0, x1, z1 - t, z1], [x0, x0 + t, z0 + t, z1 - t], [x1 - t, x1, z0 + t, z1 - t]]) flat(c, g, a, b, y1, d, e);
  };
  /** perforated round plate (cover of a disc brake) lying on or standing in m: at(u, v, lift) */
  const plate = (at, r, turn = 0, n = 18) => {
    const p = (i, q, o = 0) => at(q * Math.cos((i * 2 * Math.PI) / n + turn), q * Math.sin((i * 2 * Math.PI) / n + turn), o);
    const last = n - 3; // a piece is cut out, as in the photo
    for (let i = 0; i < last; i++) {
      k.quad(i % 2 ? "#c2c7ca" : "#b3b9bd", [p(i, r), p(i + 1, r), p(i + 1, r * 0.48), p(i, r * 0.48)]);
      if (!far) k.quad("#7d8488", [p(i, r * 0.48), p(i + 1, r * 0.48), p(i + 1, r * 0.42, -0.008), p(i, r * 0.42, -0.008)]);
      if (!far && i % 5 < 3) k.quad("#33383b", [p(i + 0.3, r * 0.9, 0.003), p(i + 0.6, r * 0.9, 0.003), p(i + 0.6, r * 0.64, 0.003), p(i + 0.3, r * 0.64, 0.003)]);
    }
  };

  // ---- left bay: whiteboard with the red grid, blue board with papers, NC / NG boxes
  const [W0, W1, WZ] = [131.46, 132.42, -16.215];
  solid("#dfe3e6", g, W0, W1, 1.2, 1.98, WZ - 0.02, WZ, "FKLRTD");
  card("#fbfcfb", g, W0 + 0.012, W1 - 0.012, 1.212, 1.968, WZ + 0.004);
  if (far) card("#d8a3ad", g, W0 + 0.1, W1 - 0.1, 1.28, 1.88, WZ + 0.012);
  else {
    const [a, b, t, l] = [W0 + 0.06, W1 - 0.03, 1.88, 1.265];
    for (let i = 0; i <= 12; i++) { const x = a + ((b - a) * i) / 12; card("#b5213f", g, x - 0.002, x + 0.002, l, t, WZ + 0.007); }
    for (let i = 0; i <= 12; i++) { const y = l + ((t - l) * i) / 12; card("#b5213f", g, a, b, y - 0.002, y + 0.002, WZ + 0.01); }
    card("#3d3f8e", g, W0 + 0.02, W1 - 0.02, 1.9, 1.91, WZ + 0.007);
    ["#e8a93c", "#57a27c", "#8d78bb", "#d67a9b", "#4f9ac2", "#5aa05a"].forEach((c, i) => card(c, g, W0 + 0.02, W0 + 0.05, t - 0.045 - i * 0.1, t - 0.006 - i * 0.1, WZ + 0.007));
    ["#57a27c", "#e58fb0", "#e6d65a", "#cfd3d6", "#8dc3dd", "#b5213f"].forEach((c, i) => card(c, g, W0 + 0.16 + i * 0.12, W0 + 0.24 + i * 0.12, 1.222, 1.246, WZ + 0.007));
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 5) % 4) { const [x, y] = [a + ((b - a) * (i + 0.28)) / 12, t - 0.036 - j * 0.051]; card("#41454c", g, x, x + 0.03, y, y + 0.006, WZ + 0.007, ((i + j) % 3) * 0.003); }
  }
  solid(BOARD, g, W0 - 0.02, W1 - 0.02, 0.66, 1.17, WZ - 0.015, WZ + 0.005, "FKLRTD");
  const sheet = (x0, x1, y0, y1, z, tilt = 0, c = PAPER) => {
    card(c, g, x0, x1, y0, y1, z, tilt);
    for (let i = 1; i < 6 && !far; i++) card(i === 1 ? "#6f7780" : "#b3b8be", g, x0 + 0.015, x1 - (i % 2 ? 0.015 : 0.05), y1 - i * ((y1 - y0) / 6.4) - 0.006, y1 - i * ((y1 - y0) / 6.4), z + 0.003, tilt);
  };
  [[0.03, 0.91], [0.235, 0.91], [0.44, 0.91], [0.05, 0.69], [0.26, 0.69]].forEach(([u, y], i) => {
    sheet(W0 + u, W0 + u + 0.18, y, y + 0.19, WZ + 0.009);
    if (i < 3) fine(PAPER, g, W0 + u + 0.04, W0 + u + 0.14, y + 0.205, y + 0.23, WZ + 0.009);
  });
  if (!far) [["#c9774f", 0.06, 0.95], ["#5c8e63", 0.12, 0.97], ["#7fb6d4", 0.48, 0.96]].forEach(([c, u, y]) => card(c, g, W0 + u, W0 + u + 0.05, y, y + 0.05, WZ + 0.015));
  solid(BOARD, g, W0 + 0.68, W1 - 0.04, 0.98, 1.14, WZ, WZ + 0.05, "FLRT");
  fine(YELLOW, g, W0 + 0.71, W1 - 0.07, 1.06, 1.11, WZ + 0.054);
  // clip board hanging over the corner
  solid("#3a66b8", g, W0 + 0.5, W0 + 0.88, 0.66, 0.92, WZ + 0.03, WZ + 0.04, "FLRTD");
  sheet(W0 + 0.515, W0 + 0.865, 0.675, 0.895, WZ + 0.045, -0.012);
  fine("#b99b55", g, W0 + 0.66, W0 + 0.72, 0.885, 0.925, WZ + 0.05);
  // stand with the two open boxes
  const [N0, N1, NB, NF] = [131.5, 132.38, -16.16, -15.8];
  for (const x of [N0, N1 - 0.035]) for (const z of [NB, NF - 0.035]) solid(STAND, g, x, x + 0.035, 0, z > NB + 0.1 ? 0.14 : 0.36, z, z + 0.035, far ? "FR" : "FKLR");
  for (const y of [0.1, 0.33]) solid(STAND, g, N0, N1, y, y + 0.03, y > 0.2 ? NB : NF - 0.035, y > 0.2 ? NB + 0.035 : NF, "FKTD");
  tray("#d9ab1a", "#8f721a", N0 + 0.05, N1 - 0.05, 0.37, 0.58, NB, NF - 0.1);
  tray("#a01d28", "#641219", N0 + 0.05, N1 - 0.05, 0.135, 0.32, NB + 0.04, NF);
  card("#f7e32b", g, N0 + 0.2, N1 - 0.2, 0.41, 0.54, NF - 0.096);
  text("#2a2d31", g, "ชิ้นงาน NC", 0.04, (N0 + N1) / 2, 0.485, NF - 0.092, 0.42);
  text("#2a2d31", g, "รอตรวจสอบ", 0.03, (N0 + N1) / 2, 0.43, NF - 0.092, 0.36);
  card(PAPER, g, N0 + 0.12, N0 + 0.5, 0.16, 0.27, NF + 0.004);
  text(RED, g, "ชิ้นงาน NG", 0.034, N0 + 0.31, 0.22, NF + 0.008, 0.32);
  text(INK, g, "ทิ้งที่ BOX แดง", 0.024, N0 + 0.31, 0.175, NF + 0.008, 0.34);
  card("#efe9d2", g, N1 - 0.34, N1 - 0.08, 0.255, 0.3, NF + 0.004);
  text(INK, g, "NG PART", 0.028, N1 - 0.21, 0.265, NF + 0.008, 0.22);

  // ---- opening: lamps with the grey plate, slide
  for (const x of [132.6, 134.02]) solid("#9fb0ac", g, x - 0.015, x + 0.015, 1.9, 2.2, -16.25, -16.22, far ? "FR" : "FKLRT");
  for (const [a, b] of [[132.38, 132.72], [133.86, 134.2]]) { solid("#dfe3e4", g, a, b, 2.12, 2.17, -16.18, -16.06, "FKLRTD"); solid("#fffef2", g, a + 0.015, b - 0.015, 2.09, 2.12, -16.15, -16.09, "FKLRD"); }
  face("#8b8783", g, [[132.62, 2.07, -16.0], [133.86, 2.07, -16.0], [133.96, 2.26, -16.2], [132.66, 2.26, -16.2]]);
  face("#8b8783", g, [[133.86, 2.065, -16.004], [132.62, 2.065, -16.004], [132.66, 2.255, -16.204], [133.96, 2.255, -16.204]]);
  // yellow frame with mesh that closes the gate over the parts
  for (const y of [1.36, 1.93]) solid("#e0a020", g, 132.56, 134.06, y, y + 0.035, -16.31, -16.28, far ? "F" : "FKTD");
  if (!far) {
    solid("#e0a020", g, 133.3, 133.33, 1.395, 1.93, -16.31, -16.28, "FKLR");
    for (let x = 132.62; x < 134.05; x += 0.07) k.wire("#8a8f98", [x, 1.395, -16.295], [x, 1.93, -16.295], 0.003);
    for (let y = 1.45; y < 1.92; y += 0.07) k.wire("#8a8f98", [132.56, y, -16.295], [134.06, y, -16.295], 0.003);
    sheet(132.86, 133.08, 1.5, 1.62, -16.27);
    sheet(132.88, 133.04, 1.66, 1.74, -16.27);
  }

  // ---- rack the parts come out on: cream pipes, sloping bed with a blue sheet, stop at its front end, CHAI-A tray below
  const slope = (FROM[0] - TO[0]) / (TO[1] - FROM[1]);
  const sy = (z) => TO[0] - (z - TO[1]) * slope; // underside of the parts
  const [za, zb] = [FROM[1] - 0.25, TO[1] + PART];
  const bed = (c, x0, x1, low) => face(c, g, [[x0, sy(zb) - low, zb], [x1, sy(zb) - low, zb], [x1, sy(za) - low, za], [x0, sy(za) - low, za]]);
  bed(BLUE, SX - HALF, SX + HALF, 0.016);
  if (!far) for (const u of [-0.16, 0, 0.16]) { // rails the parts slide on
    face("#e9e0c4", g, [[SX + u - 0.014, sy(zb) - 0.012, zb], [SX + u, sy(zb) - 0.002, zb], [SX + u, sy(za) - 0.002, za], [SX + u - 0.014, sy(za) - 0.012, za]]);
    face("#d8cfb2", g, [[SX + u, sy(zb) - 0.002, zb], [SX + u + 0.014, sy(zb) - 0.012, zb], [SX + u + 0.014, sy(za) - 0.012, za], [SX + u, sy(za) - 0.002, za]]);
  }
  const LEGS = [zb + 0.02, -16.12, za + 0.02];
  for (const e of [-1, 1]) {
    const x = SX + e * (HALF + 0.022);
    pipe([x, sy(za) + 0.012, za], [x, sy(zb) + 0.012, zb + 0.02]);
    pipe([x, sy(-16.12) + 0.1, -16.12], [x, sy(zb) + 0.1, zb + 0.02], 0.014);
    for (const z of LEGS) {
      const up = z > -16.5 ? 0.1 : 0;
      pipe([x, 0, z], [x, sy(z) + up, z]);
      joint(x, sy(z) + 0.01, z);
      if (up) joint(x, sy(z) + up, z);
      if (up) joint(x, 0.2 + (z - zb) * -0.06, z);
    }
    pipe([x, 0.2, zb + 0.02], [x, 0.29, -16.12]);
  }
  for (const z of LEGS) pipe([SX - HALF - 0.02, sy(z) - 0.045, z], [SX + HALF + 0.02, sy(z) - 0.045, z]);
  pipe([SX - HALF - 0.02, sy(zb) + 0.035, zb + 0.02], [SX + HALF + 0.02, sy(zb) + 0.035, zb + 0.02]); // the stop
  for (const z of [zb + 0.02, zb - 0.42, -16.12]) { const y = 0.2 + (zb + 0.02 - z) * 0.054; pipe([SX - HALF - 0.02, y, z], [SX + HALF + 0.02, y, z]); }
  tray("#2d62ad", "#1d4278", SX - 0.25, SX + 0.25, 0.235, 0.42, zb - 0.45, zb - 0.06);
  card("#e8edf2", g, SX - 0.22, SX + 0.01, 0.29, 0.35, zb - 0.056);
  text("#1d3f7a", g, "CHAI-A", 0.045, SX - 0.105, 0.303, zb - 0.052, 0.18);
  /** crumpled cloth: a hump on y with its middle at (x, z) */
  const rag = (c, d, x, z, r, y, up) => {
    const q = (i) => { const s = r * (1 + (i % 2 ? 0.16 : -0.1)); return [x + s * Math.cos(i * 0.9), y + (i % 3) * 0.008, z + s * 0.85 * Math.sin(i * 0.9)]; };
    const n = far ? 3 : 7;
    for (let i = 0; i < n; i++) k.tri(i % 2 ? c : d, [q((i * 7) / n), q(((i + 1) % n) * 7 / n), [x + r * 0.15, y + up, z]]);
  };
  rag("#2fb58e", "#279c7a", SX + 0.12, zb - 0.2, 0.12, 0.37, 0.12);
  rag("#6a4a78", "#573c66", SX - 0.1, zb - 0.27, 0.13, 0.36, 0.11);
  if (!far) {
    face("#2fb58e", g, [[SX + 0.08, 0.28, zb - 0.052], [SX + 0.22, 0.26, zb - 0.052], [SX + 0.2, 0.43, zb - 0.056], [SX + 0.07, 0.43, zb - 0.056]]);
    face("#279c7a", g, [[SX + 0.07, 0.43, zb - 0.056], [SX + 0.2, 0.43, zb - 0.056], [SX + 0.19, 0.4, zb - 0.16], [SX + 0.08, 0.4, zb - 0.16]]);
  }

  // ---- grey table right of the rack, Q-Point board behind it
  const [T0, T1, TB, TF, TY] = [133.56, 134.2, -15.97, -15.02, 0.82];
  solid("#7d868a", g, T0, T1, TY - 0.035, TY, TB, TF, "FKLRTD");
  solid("#8d969a", g, T0 + 0.004, T1 - 0.004, 0.2, 0.22, TB, TF - 0.004, "FLRTD");
  for (const x of [T0, T1 - 0.035]) for (const z of [TB, TF - 0.035]) solid("#5b6266", g, x, x + 0.035, 0, TY - 0.035, z, z + 0.035, far ? "FR" : "FKLR");
  if (!far) {
    // cloths: creased patches hanging over the front edge
    const cloth = (c, d, x0, x1, z0, hang, y) => {
      const n = 5;
      const w = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const [a, b, u, v] = [x0 + i * w, x0 + (i + 1) * w, (i % 2) * 0.006, ((i + 1) % 2) * 0.006];
        face(i % 2 ? c : d, g, [[a, y + u, TF + 0.01], [b, y + v, TF + 0.01], [b, y + v, z0], [a, y + u, z0]]);
        face(i % 2 ? d : c, g, [[a, y - hang - u * 2, TF + 0.014 + u], [b, y - hang - v * 2, TF + 0.014 + v], [b, y + v, TF + 0.01], [a, y + u, TF + 0.01]]);
      }
    };
    cloth("#85898b", "#909496", T0 + 0.02, T0 + 0.3, TF - 0.4, 0.07, TY + 0.006);
    cloth("#353a4c", "#3f4458", T0 + 0.27, T1 - 0.01, TF - 0.62, 0.1, TY + 0.02);
    cloth("#a3536a", "#b06a7d", T0 + 0.4, T0 + 0.52, TF - 0.25, 0.06, TY + 0.034);
    for (const [u, v, y, t] of [[0.16, -0.14, 0.03, 0.5], [0.2, -0.17, 0.042, 1.7], [0.17, -0.45, 0.022, 2.4], [0.24, -0.5, 0.034, 0.2], [0.2, -0.76, 0.012, 3.1], [0.44, -0.32, 0.05, 4], [0.46, -0.36, 0.062, 5.2], [0.4, -0.6, 0.048, 1]]) plate((a, b, o) => [T0 + u + a, TY + y + o, TF + v - b], 0.145, t);
    const round = (c, x, z, r, y0, y1, top = c, n = 10) => { const p = (i, y) => [x + r * Math.cos((i * 2 * Math.PI) / n), y, z + r * Math.sin((i * 2 * Math.PI) / n)]; for (let i = 0; i < n; i++) { k.quad(c, [p(i + 1, y0), p(i, y0), p(i, y1), p(i + 1, y1)]); k.tri(top, [p(i + 1, y1), p(i, y1), [x, y1, z]]); } };
    round("#a7adb1", T0 + 0.5, TF - 0.12, 0.07, TY + 0.036, TY + 0.1, "#d3d7d9", 14); // roll of wire
    // spray bottle
    round("#2f93b5", T0 + 0.55, TF - 0.72, 0.035, TY + 0.02, TY + 0.15);
    round("#e6eaec", T0 + 0.55, TF - 0.72, 0.014, TY + 0.15, TY + 0.19, "#e6eaec", 6);
    solid("#1f6f92", g, T0 + 0.49, T0 + 0.57, TY + 0.19, TY + 0.22, TF - 0.735, TF - 0.705, "FKLRTD");
    // tape holder
    solid("#4fb0d0", g, T0 + 0.32, T0 + 0.46, TY + 0.02, TY + 0.06, TF - 0.82, TF - 0.74, "FKLRT");
    // shelf: white box, gloves, leaflets
    solid("#e9e9e6", g, T0 + 0.3, T0 + 0.52, 0.22, 0.32, TF - 0.26, TF - 0.06, "FKLRT");
    text(INK, g, "L", 0.03, T0 + 0.36, 0.255, TF - 0.056);
    solid("#c5a94e", g, T0 + 0.54, T0 + 0.62, 0.22, 0.25, TF - 0.24, TF - 0.04, "FLRT");
    solid("#2f5ba8", g, T0 + 0.3, T0 + 0.42, 0.22, 0.5, TF - 0.46, TF - 0.3, "FKLRT");
    card("#e8e07a", g, T0 + 0.315, T0 + 0.405, 0.26, 0.46, TF - 0.296);
    solid("#d8303a", g, T0 + 0.45, T0 + 0.52, 0.22, 0.36, TF - 0.46, TF - 0.3, "FKLRT");
  }
  // blue tote with rags
  tray("#2d62ad", "#1d4278", T0 + 0.02, T0 + 0.28, 0.22, 0.42, TF - 0.68, TF - 0.1);
  rag("#e6e4e2", "#d2cfcc", T0 + 0.14, TF - 0.25, 0.1, 0.39, 0.1);
  rag("#4b2d45", "#5a3853", T0 + 0.16, TF - 0.5, 0.11, 0.39, 0.12);
  const [Q0, Q1, QZ] = [133.58, 134.04, -16.0];
  solid(BOARD, g, Q0, Q1, TY + 0.002, 1.62, QZ - 0.02, QZ, "FKLRT");
  fine("#e6d640", g, Q0 + 0.14, Q1 - 0.14, 1.585, 1.612, QZ + 0.004);
  text("#1f62b8", g, "Q Point", 0.018, (Q0 + Q1) / 2, 1.59, QZ + 0.008);
  card(PAPER, g, Q0 + 0.08, Q1 - 0.08, 1.3, 1.56, QZ + 0.004, 0.004);
  text("#1f62b8", g, "Q-Point", 0.026, (Q0 + Q1) / 2 - 0.02, 1.522, QZ + 0.008);
  if (!far) for (let i = 0; i < 12; i++) { const [x, y] = [Q0 + 0.095 + (i % 4) * 0.069, 1.456 - Math.floor(i / 4) * 0.062]; card("#c43a3f", g, x, x + 0.066, y, y + 0.058, QZ + 0.008); card(["#7c6a58", "#b79a6d", "#55636b", "#9aa5a0"][(i * 5) % 4], g, x + 0.006, x + 0.06, y + 0.006, y + 0.052, QZ + 0.011); }
  card(PAPER, g, Q0 + 0.05, Q1 - 0.1, 1.05, 1.27, QZ + 0.004, -0.004);
  [["หยุด → การปฏิบัติงาน", "#c33a36", 1.195], ["เรียก → หัวหน้างาน", "#cf9a2a", 1.14], ["รอ → การแก้ไข", "#3f8f55", 1.085]].forEach(([t, c, y]) => {
    // the arrow is not in the font: drawn between the two words
    const [a, b] = t.split(" → ");
    text(c, g, a, 0.024, Q0 + 0.105, y, QZ + 0.008, 0.08);
    text(c, g, b, 0.022, Q0 + 0.265, y, QZ + 0.008, 0.16);
    fine(c, g, Q0 + 0.152, Q0 + 0.175, y + 0.008, y + 0.012, QZ + 0.008);
  });
  fine("#8fcfe2", g, Q1 - 0.085, Q1 - 0.015, 1.02, 1.2, QZ + 0.006, 0.006);

  // ---- right bay: fan, CHUTER K/B (card goes up the upper lane, comes back down the lower one)
  const c = [134.66, 1.93, -15.93];
  const [ct, st] = [Math.cos(0.42), Math.sin(0.42)]; // looks to the table
  const f = (u, v, w = 0) => [c[0] + u * ct - w * st, c[1] + v, c[2] + u * st + w * ct];
  const around = (n, r, w, i) => f(r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n), w);
  const R = 0.29;
  solid("#e3e4df", g, 134.72, 134.79, 0.03, 1.8, -16.16, -16.09, far ? "FLR" : "FKLR");
  solid("#e3e4df", g, 134.57, 134.94, 0, 0.04, -16.2, -15.9, "FLRT");
  const hub = (c0, r, w0, w1, n = far ? 6 : 12) => { for (let i = 0; i < n; i++) { k.quad(c0, [around(n, r, w1, i), around(n, r, w1, i + 1), around(n, r, w0, i + 1), around(n, r, w0, i)]); k.tri(c0, [around(n, r, w1, i), around(n, r, w1, i + 1), f(0, 0, w1)]); } };
  for (let b = 0; b < 3; b++) for (let i = 0; i < (far ? 1 : 4); i++) {
    const s = far ? 1.1 : 0.28;
    const at = (a, r) => { const t = b * 2.094 + a; return f(r * Math.cos(t), r * Math.sin(t), -0.02 + a * 0.05); };
    k.quad(i % 2 ? "#dfe2e0" : "#eceeeb", [at(i * s, 0.06), at(i * s, 0.25), at((i + 1) * s, 0.25), at((i + 1) * s, 0.06)]);
  }
  hub(WHITE, 0.065, -0.03, 0.05);
  hub("#e9eae6", 0.085, -0.3, -0.09);
  for (const w of far ? [0] : [0.07, 0, -0.08]) { const [n, r] = [far ? 10 : 24, w ? R * 0.93 : R]; for (let i = 0; i < n; i++) k.quad(w ? MESHY : WHITE, [around(n, r, w + 0.008, i), around(n, r, w + 0.008, i + 1), around(n, r + 0.006, w - 0.008, i + 1), around(n, r + 0.006, w - 0.008, i)]); }
  if (!far) for (const w of [0.085, -0.085]) {
    for (let i = 0; i < 28; i++) k.wire(MESHY, around(28, 0.06, w, i), around(28, R, 0, i), 0.0018);
    for (const r of [0.13, 0.21]) for (let i = 0; i < 20; i++) k.wire(MESHY, around(20, r, w * (1.1 - r * 2), i), around(20, r, w * (1.1 - r * 2), i + 1), 0.0018);
  }
  const [C0, C1, CZ] = [134.2, 135.4, -15.74];
  const up = (x) => 1.34 + (x - C0) * 0.13;
  const down = (x) => 1.16 - (x - C0) * 0.2;
  for (const [y, c0, c1] of [[up, "#8f999e", "#a9b2b6"], [down, "#869095", "#a2abaf"]]) {
    const e = y === up ? 0.15 : 0.13;
    face(c0, g, [[C0, y(C0) - e, CZ], [C1, y(C1) - e, CZ], [C1, y(C1), CZ], [C0, y(C0), CZ]]); // side one looks at
    face("#6f787d", g, [[C1, y(C1) - e, CZ - 0.2], [C0, y(C0) - e, CZ - 0.2], [C0, y(C0), CZ - 0.2], [C1, y(C1), CZ - 0.2]]);
    face(c1, g, [[C0, y(C0) - 0.02, CZ], [C1, y(C1) - 0.02, CZ], [C1, y(C1) - 0.02, CZ - 0.2], [C0, y(C0) - 0.02, CZ - 0.2]]);
    face("#6f787d", g, [[C0, y(C0) - e, CZ - 0.2], [C1, y(C1) - e, CZ - 0.2], [C1, y(C1) - e, CZ], [C0, y(C0) - e, CZ]]);
    for (const x of [C0, C1]) face("#7c868b", g, [[x, y(x) - e, CZ - 0.2], [x, y(x) - e, CZ], [x, y(x), CZ], [x, y(x), CZ - 0.2]]);
  }
  for (const u of [0.26, 0.82]) solid("#98a1a5", g, C0 + u, C0 + u + 0.08, down(C0 + u + 0.08) - 0.005, up(C0 + u) - 0.145, CZ - 0.02, CZ - 0.006, "FKLR");
  for (const u of [0.04, C1 - C0 - 0.08]) solid("#7f888c", g, C0 + u, C0 + u + 0.04, 0, up(C0 + u) - 0.15, CZ - 0.26, CZ - 0.22, far ? "FR" : "FKLR");
  const on = (y, x) => { const t = y === up ? 0.13 : -0.2; return (u, v, w) => [x + u, y(x) + v + u * t, CZ + w]; };
  const sign = on(up, C0 + 0.48);
  card("#f7f7f5", sign, -0.23, 0.23, -0.15, 0.02, 0.005);
  text("#a3542c", sign, "CHUTER K/B", 0.055, 0, -0.058, 0.009, 0.4);
  text("#a3542c", sign, "ZONE J", 0.05, 0, -0.132, 0.009, 0.3);
  const tag = (y, u, t, c0, part) => {
    const m = on(y, C0 + u);
    card("#17191b", m, -0.095, 0.095, -0.058, -0.004, 0.012);
    card(c0, m, -0.088, 0.088, -0.052, -0.01, 0.016);
    text(INK, m, t, 0.024, 0, -0.041, 0.02, 0.16);
    if (far || !part) return;
    solid(DARKEN, m, -0.09, 0.09, 0, 0.1, -0.05, -0.02, "FKLRT");
    card("#b9d3bd", m, -0.08, 0.08, 0.01, 0.09, -0.016);
    card("#7fb07f", m, -0.08, 0.08, 0.072, 0.09, -0.012);
    plate((a, b, o) => m(a - 0.015, b + 0.04, o * 0.2 - 0.011), 0.03, 1, 8);
  };
  [[0.8, "13.00-14.00"], [0.995, "14.00-15.00"]].forEach(([u, t]) => tag(up, u, t, "#6cc04a", true));
  for (const u of [0.36, 0.56]) if (!far) { const m = on(up, C0 + u); solid("#2f7d5a", m, -0.085, 0.085, 0.022, 0.11, -0.05, -0.02, "FKLRT"); card("#b9d3bd", m, -0.075, 0.075, 0.032, 0.1, -0.016); }
  [[0.13, "08.00-09.00", "#efdf2c"], [0.45, "10.00-11.00", "#efdf2c"], [0.66, "11.00-12.00", "#5aa5d6"], [1.0, "15.00-16.00", "#5aa5d6"]].forEach(([u, t, c0]) => tag(down, u, t, c0));
  card("#f0e03a", g, C1 - 0.02, C1 + 0.14, 0.74, 0.86, -16.2);
  fine("#2a2d31", g, C1, C1 + 0.12, 0.8, 0.81, -16.196);

  // ---- low dark pallet before it with a green and a black tote lined with newspaper
  const NAME = "CHR_PRODUCTION"; // "_" = plain hyphen of the stencil
  const all = (n) => Array(n).fill(NAME);
  P.steelPallet(135.02, -14.92, { w: 1.44, d: 1.02, y: 0.2, rim: 0.03, post: 0.07, color: "#2f2b2a" });
  const lined = { along: "z", w: 0.8, d: 0.56, h: 0.19, face: "+z", fill: "paper", cards: "yellow" };
  P.stack(134.7, -14.9, 0.203, 1, { ...lined, green: true });
  P.stack(135.34, -14.9, 0.203, 1, lined);

  // ---- EMPTY BOX rack at the orange line: two lanes of wheels, tall posts at the road, totes on the half at the press
  const [E0, E1, EB, EF, EY] = [132.0, 133.08, -14.02, -12.06, 0.26];
  const mid = (E0 + E1) / 2;
  P.lanes(E0 + 0.03, E1 - 0.03, EB, EF, { n: 2, y: EY, legs: false, color: "#8b9195" });
  for (const x of [E0, E1]) {
    for (const z of [EB + 0.02, (EB + EF) / 2, EF - 0.02]) { pipe([x, 0, z], [x, z > EF - 0.1 ? 2.4 : z < EB + 0.1 ? 0.42 : 0.12, z]); joint(x, 0.12, z); if (z !== (EB + EF) / 2) joint(x, 0.42, z); }
    for (const y of [0.12, 0.42]) pipe([x, y, EB + 0.02], [x, y, EF - 0.02]);
    joint(x, 2.4, EF - 0.02);
    if (!far) k.box("#c8342c", x - 0.023, x + 0.023, 1.5, 1.53, EF - 0.043, EF + 0.003);
  }
  for (const z of [EB + 0.02, EF - 0.02]) for (const y of [0.12, EY - 0.05]) pipe([E0, y, z], [E1, y, z]);
  pipe([E0, 2.4, EF - 0.02], [E1, 2.4, EF - 0.02]);
  const [B0, B1, BZ] = [mid - 0.22, mid + 0.22, EF + 0.005];
  solid(BOARD, g, B0, B1, 2.04, 2.36, BZ - 0.012, BZ, "FKLRTD");
  card("#e8edf2", g, B0 + 0.025, B1 - 0.025, 2.065, 2.3, BZ + 0.004);
  text("#1d3f7a", g, "EMPTY BOX", 0.055, mid, 2.21, BZ + 0.008, 0.36);
  fine("#245a49", g, mid - 0.085, mid + 0.085, 2.09, 2.165, BZ + 0.008);
  fine("#4f9a80", g, mid - 0.095, mid + 0.095, 2.165, 2.18, BZ + 0.008);
  fine("#0e2f26", g, mid - 0.035, mid + 0.035, 2.125, 2.145, BZ + 0.012);
  const empty = { along: "z", w: 0.6, d: 0.46, h: 0.19, cards: "yellow" };
  const [lane, back, front] = [0.258, -13.68, -13.05];
  P.stack(mid - lane, back, EY, 5, { ...empty, face: "-x", names: all(5), green: [1, 1, 1, 0, 1], fill: "paper" });
  P.stack(mid - lane, front, EY, 6, { ...empty, face: "-x", names: all(6), green: [1, 0, 1, 0, 0, 1] });
  P.stack(mid + lane, back, EY, 5, { ...empty, face: "+x", names: all(5), green: true, fill: "paper" });
  P.stack(mid + lane, front, EY, 5, { ...empty, face: "+x", names: all(5), green: [0, 1, 1, 1, 1] });

  // ---- rusty flat pallet in the front corner
  P.steelPallet(134.85, -12.78, { w: 1.3, d: 0.95, y: 0.22, rim: 0.045, post: 0, color: "#35302e" });
  if (!far) [["#8a5a34", 0.12, 0.05, 0.3, 0], ["#b06a2e", 0.2, 0.02, 0.17, 1], ["#7a5138", -0.3, -0.16, 0.16, 2], ["#c27a34", 0.24, 0.05, 0.08, 3]].forEach(([c0, u, v, r, i]) => {
    const p = (n) => { const s = r * (n % 2 ? 1 : 0.72); return [134.85 + u + s * Math.cos(n * 0.785), 0.238 + i * 0.003, -12.78 + v + s * 0.7 * Math.sin(n * 0.785)]; };
    for (let n = 0; n < 8; n++) k.tri(c0, [p(n + 1), p(n), [134.85 + u, 0.238 + i * 0.003, -12.78 + v]]);
  });

  // ---- black steel bin with the silver arcs that are left over
  const [S0, S1, SB, SF, SY] = [130.98, 131.76, -13.5, -12.3, 0.62];
  tray("#2b2623", "#4b4f52", S0, S1, 0.14, SY, SB, SF, SY - 0.14 - 0.12);
  solid("#1b1816", g, S0, S1, 0.1, 0.14, SB, SF, "FKLRD");
  for (const x of [S0, S1]) for (const z of [SB, SF]) solid("#1d1a18", g, x - 0.03, x + 0.03, 0, SY + 0.07, z - 0.03, z + 0.03, far ? "FLR" : "FKLRT");
  if (far) flat("#a9aeb2", g, S0 + 0.05, S1 - 0.05, SY + 0.02, SB + 0.05, SF - 0.05);
  else for (let i = 0; i < 96; i++) {
    const rnd = (q) => { const s = Math.sin(i * 12.99 + q * 41.3 + 1.7) * 43758.5; return s - Math.floor(s); };
    const [r, from, turn] = [0.13 + rnd(1) * 0.04, rnd(2) * 6.28, 1.7 + rnd(3) * 1.1];
    const [x, z, y] = [S0 + 0.2 + (((i * 7) % 12) / 11) * (S1 - S0 - 0.4) + (rnd(4) - 0.5) * 0.03, SB + 0.2 + (((i * 5) % 16) / 15) * (SF - SB - 0.4) + (rnd(5) - 0.5) * 0.03, SY - 0.1 + i * 0.0021];
    const [a, b] = [(rnd(6) - 0.5) * 0.5, (rnd(7) - 0.5) * 0.5]; // lies askew
    const p = (n, q, o) => { const t = from + (turn * n) / 5, [u, v] = [q * Math.cos(t), q * Math.sin(t)]; return [x + u, y + Math.max(-0.02, u * a + v * b) + o, z + v]; };
    for (let n = 0; n < 5; n++) {
      k.quad(i % 3 ? "#c9cdd0" : "#aeb4b8", [p(n, r, 0), p(n + 1, r, 0), p(n + 1, r - 0.03, 0.016), p(n, r - 0.03, 0.016)]);
      k.quad(i % 2 ? "#8b9297" : "#dfe2e4", [p(n, r - 0.03, 0.016), p(n + 1, r - 0.03, 0.016), p(n + 1, r - 0.055, 0.002), p(n, r - 0.055, 0.002)]);
    }
  }

  // ---- corner at the cross aisle: ZONE : J on two sides, DELAY K/B, boards on the first panels
  const side = axes(136.16, -16.5, "+x"); // u runs to -Z
  for (const [m, u0, u1] of [[(u, y, w) => [135.66 + u, y, -16.2 + w], -0.5, 0.5], [side, -0.3, 0.62]]) {
    solid(BLUE, m, u0, u1, 2.03, 2.38, -0.02, 0, "FKLRTD");
    card("#fbfcfb", m, u0 + 0.05, u1 - 0.05, 2.08, 2.33, 0.004);
    text(INK, m, "ZONE : J", 0.15, (u0 + u1) / 2, 2.14, 0.008, u1 - u0 - 0.16);
  }
  solid("#1b1d20", g, 135.55, 135.82, 1.12, 1.36, -16.22, -16.19, "FKLRT");
  card("#e0525c", g, 135.57, 135.8, 1.14, 1.34, -16.186);
  text(INK, g, "DELAY", 0.05, 135.685, 1.255, -16.182, 0.19);
  text(INK, g, "K/B", 0.05, 135.685, 1.17, -16.182, 0.19);
  const s = axes(136.085, -16.52, "+x");
  solid(BOARD, s, 0.08, 0.42, 0.95, 1.92, -0.008, 0.004, "FKLRTD");
  const note = (u0, u1, y0, y1, w, lines) => { card(PAPER, s, u0, u1, y0, y1, w); for (let i = 1; i < lines && !far; i++) card("#a9afb6", s, u0 + 0.02, u1 - 0.02, y1 - i * ((y1 - y0) / lines) - 0.004, y1 - i * ((y1 - y0) / lines), w + 0.003); };
  note(0.11, 0.39, 1.7, 1.9, 0.008, 5);
  note(0.11, 0.39, 1.42, 1.67, 0.008, 6);
  note(0.11, 0.39, 1.24, 1.39, 0.008, 4);
  note(0.11, 0.35, 0.98, 1.21, 0.008, 6);
  [[0.5, 1.2], [0.5, 0.72], [1.52, 1.2], [1.52, 0.72]].forEach(([u, y], i) => {
    solid("#dcb821", s, u, u + 0.46, y, y + 0.44, -0.008, 0.004, "FKLRTD");
    plate((a, b, o) => s(u + 0.23 + a, y + 0.22 + b, 0.012 + o), 0.175, i * 1.7);
    fine(PAPER, s, u + 0.03, u + 0.15, y + 0.395, y + 0.425, 0.008);
  });
  solid(BOARD, s, 1.06, 1.42, 0.95, 1.6, -0.008, 0.004, "FKLRTD");
  note(1.1, 1.38, 1.3, 1.56, 0.008, 6);
  note(1.1, 1.38, 1.0, 1.26, 0.008, 6);

  // orange edge of the place at the road and the cross aisle (3 mm over the friend's yellow lines), dashed beside the gate
  k.strip(ORANGE, [130.95, -11.9], [135.42, -11.9], 0.1, 0.036);
  k.strip(ORANGE, [135.4, -11.9], [135.95, -12.45], 0.1, 0.039);
  k.strip(ORANGE, [135.95, -12.43], [135.95, -14.2], 0.1, 0.036);
  if (far) k.strip(ORANGE, [135.95, -14.2], [135.95, -16.15], 0.06, 0.036);
  else k.dash(ORANGE, [135.95, -14.28], [135.95, -16.15], 0.1, 0.036, 0.22, 0.1);
  return k.out("area_F5_zone_j", true);
}
