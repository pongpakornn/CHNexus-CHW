// End of production line ZONE J (press PM-200-30, robot RB-340-83), drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   Plant metres, the viewer stands at the walkway (+Z) and looks to -Z; the cross aisle is at +X. Free floor: x 131.4..136, z -16.2..-13.35.
import fs from "node:fs";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

/** gate of the fence the slide comes through: [x0, x1, z of the fence] · its posts (132.53 / 134.09) stay */
export const OPENINGS_J = [[132.56, 134.06, -16.295]];
// way of the parts (underside) + the tote they fall into: PLAY reads the same file
const { way: WAY, bin: BIN } = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8")).find((z) => z.zone === "J");
const [SX, FROM, TO] = [WAY[0][0], WAY[0].slice(1), WAY[1].slice(1)];
const [BLUE, BOARD, PAPER, INK, YELLOW, RED, GREY, STEEL] = ["#2466c8", "#1f62b8", "#f3f4f1", "#1c1f24", "#f0cf28", "#b3202c", "#8c9599", "#6d7478"];
const [STAND, MESHY, WHITE, SILVER, DARKEN, ORANGE] = ["#1f6b45", "#2b2e31", "#f1f2ef", "#b4b9bd", "#3c4145", "#ee7a1c"];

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
  const slope = (FROM[0] - TO[0]) / (TO[1] - FROM[1]);
  const sy = (z) => TO[0] - (z - TO[1]) * slope; // underside of the parts
  const END = BIN.z - 0.49; // 3 cm over the rim of the tote
  const [za, hw] = [FROM[1], 0.23];
  face(BLUE, g, [[SX - hw, sy(END) - 0.004, END], [SX + hw, sy(END) - 0.004, END], [SX + hw, sy(za) - 0.004, za], [SX - hw, sy(za) - 0.004, za]]);
  face("#55616a", g, [[SX + hw, sy(END) - 0.016, END], [SX - hw, sy(END) - 0.016, END], [SX - hw, sy(za) - 0.016, za], [SX + hw, sy(za) - 0.016, za]]);
  face(SILVER, g, [[SX - hw, sy(END) - 0.05, END], [SX + hw, sy(END) - 0.05, END], [SX + hw, sy(END) - 0.004, END], [SX - hw, sy(END) - 0.004, END]]);
  for (const e of [-1, 1]) {
    const x = SX + e * (hw + 0.022);
    pipe([x, sy(za) + 0.012, za], [x, sy(END) + 0.012, END]);
    for (const z of [-15.36, -16.6]) {
      pipe([x, 0, z], [x, sy(z) - 0.02, z]);
      joint(x, sy(z) - 0.03, z);
      joint(x, 0.3, z);
    }
    pipe([x, 0.3, -16.6], [x, 0.3, -15.36]);
  }
  for (const z of [-15.36, -16.6]) for (const y of [0.3, sy(z) - 0.045]) pipe([SX - hw - 0.02, y, z], [SX + hw + 0.02, y, z]);

  // ---- steel table right of the slide, Q-Point board behind it
  const [T0, T1, TB, TF, TY] = [133.5, 134.14, -16.05, -15.45, 0.82];
  solid(STEEL, g, T0, T1, TY - 0.035, TY, TB, TF, "FKLRTD");
  solid(STEEL, g, T0, T1, 0.2, 0.22, TB, TF, "FLRTD");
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
    cloth("#85898b", "#909496", T0 + 0.02, T0 + 0.34, -15.75, 0.07, TY + 0.006);
    cloth("#a3536a", "#b06a7d", T0 + 0.3, T0 + 0.46, -15.85, 0.05, TY + 0.02);
    cloth("#353a4c", "#3f4458", T0 + 0.42, T1, -15.98, 0.09, TY + 0.006);
    cloth("#ddd8d2", "#c9c1bd", T0 + 0.46, T0 + 0.58, -15.6, 0.1, TY + 0.022);
    for (const [x, z, y, t] of [[T0 + 0.17, -15.62, 0.034, 0.5], [T0 + 0.17, -15.62, 0.046, 0.7], [T0 + 0.2, -15.88, 0.02, 2.4], [T0 + 0.47, -15.66, 0.05, 4]]) plate((u, v, o) => [x + u, TY + y + o, z - v], 0.145, t);
    // tape holder
    solid("#4fb0d0", g, 133.86, 134.04, TY + 0.02, TY + 0.06, -15.93, -15.85, "FKLRT");
    solid("#3d9dbd", g, 133.98, 134.04, TY + 0.06, TY + 0.11, -15.93, -15.85, "FKLRT");
    const ring = (i, r, z) => [133.92 + r * Math.cos((i * Math.PI) / 5), TY + 0.09 + r * Math.sin((i * Math.PI) / 5), z];
    for (let i = 0; i < 10; i++) { k.quad("#d8d2b0", [ring(i, 0.045, -15.875), ring(i + 1, 0.045, -15.875), ring(i + 1, 0.02, -15.875), ring(i, 0.02, -15.875)]); k.quad("#26292d", [ring(i, 0.045, -15.905), ring(i + 1, 0.045, -15.905), ring(i + 1, 0.045, -15.875), ring(i, 0.045, -15.875)]); }
    // shelf: carton, gloves, leaflets
    solid("#e9e9e6", g, 133.84, 134.02, 0.22, 0.3, -15.62, -15.48, "FKLRT");
    text(INK, g, "L", 0.03, 133.88, 0.245, -15.476);
    solid("#c5a94e", g, 134.03, 134.1, 0.22, 0.24, -15.66, -15.47, "FLRT");
    solid("#2f5ba8", g, 133.82, 133.94, 0.22, 0.46, -15.86, -15.68, "FKLRT");
    card("#e8e07a", g, 133.83, 133.91, 0.26, 0.44, -15.676);
    solid("#d8303a", g, 133.96, 134.02, 0.22, 0.36, -15.84, -15.7, "FKLRT");
  }
  // blue tote with rags
  tray("#2d62ad", "#1d4278", T0 + 0.02, T0 + 0.3, 0.22, 0.42, -15.98, -15.47);
  if (!far) for (const [c, x, z, r, y] of [["#e6e4e2", 0.1, -15.6, 0.09, 0.5], ["#4b2d45", 0.18, -15.72, 0.1, 0.52], ["#d9d6d4", 0.15, -15.87, 0.09, 0.49]]) {
    const q = (i) => [T0 + x + r * Math.cos(i * 1.05), 0.4, z + r * 1.1 * Math.sin(i * 1.05)];
    for (let i = 0; i < 6; i++) k.tri(c, [q(i), q(i + 1), [T0 + x + 0.01, y, z]]);
  }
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

  // ---- right bay: fan, grey chutes with the time tags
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
  // sloping chute: plate, time tags on its front edge, a part card on each tag
  const [C0, C1, CZ] = [134.2, 135.36, -15.72];
  const cy = (x) => 1.2 + (x - C0) * 0.24;
  const chute = (a, b, y, z, deep) => {
    face(GREY, g, [[a, y(a), z], [b, y(b), z], [b, y(b) + 0.03, z - deep], [a, y(a) + 0.03, z - deep]]);
    face("#767f84", g, [[b, y(b) - 0.004, z], [a, y(a) - 0.004, z], [a, y(a) + 0.026, z - deep], [b, y(b) + 0.026, z - deep]]);
    face("#9aa2a6", g, [[a, y(a) - 0.07, z + 0.002], [b, y(b) - 0.07, z + 0.002], [b, y(b), z + 0.002], [a, y(a), z + 0.002]]);
  };
  chute(C0, C1, cy, CZ, 0.3);
  chute(C0 - 0.02, C0 + 0.62, (x) => 0.98 + (x - C0) * 0.24, CZ + 0.02, 0.3);
  solid("#7f888c", g, C0 + 0.02, C0 + 0.06, 0, 1.2, CZ - 0.2, CZ - 0.16, far ? "FR" : "FKLR");
  solid("#7f888c", g, C1 - 0.06, C1 - 0.02, 0, 1.46, CZ - 0.2, CZ - 0.16, far ? "FR" : "FKLR");
  const tag = (x, y, t, green) => {
    const z = CZ + (y < 1.15 ? 0.03 : 0.01);
    const tilted = (u, v, w) => [x + u, y + v + u * 0.24, z + w];
    card("#17191b", tilted, -0.105, 0.105, -0.06, 0.004, 0);
    card(green ? "#6cc04a" : "#efdf2c", tilted, -0.098, 0.098, -0.053, -0.003, 0.004);
    text(INK, tilted, t, 0.026, 0, -0.041, 0.008, 0.18);
    if (far || y < 1.15) return;
    solid(DARKEN, tilted, -0.065, 0.065, 0.006, 0.1, -0.03, -0.01, "FKLRT");
    card("#b9d3bd", tilted, -0.058, 0.058, 0.012, 0.094, -0.006);
    card("#7fb07f", tilted, -0.058, 0.058, 0.078, 0.094, -0.003);
    plate((u, v, o) => tilted(u - 0.015, v + 0.045, o * 0.2 - 0.002), 0.03, 1, 8);
  };
  [["09.00-10.00"], ["10.00-11.00"], ["11.00-12.00"], ["13.00-14.00", true], ["14.00-15.00", true]].forEach(([t, green], i) => { const x = C0 + 0.12 + i * 0.226; tag(x, cy(x) - 0.004, t, green); });
  tag(C0 + 0.1, 1.0, "08.00-09.00");
  tag(C0 + 0.33, 1.055, "15.00-16.00", true);

  // ---- tote stacks: brown pallets; the big tote under the slide takes the parts
  const NAME = "CHR_PRODUCTION"; // "_" = plain hyphen of the stencil
  const some = (n, every = 2) => Array.from({ length: n }, (_, i) => (i % every ? "" : NAME));
  P.steelPallet(134.98, -15.0, { w: 1.46, d: 1.1 });
  const full = { along: "z", w: 1.04, d: 0.66, h: 0.19, face: "+x", cards: "sky" };
  P.stack(134.63, -15.0, 0.243, 5, { ...full, fill: "parts" });
  P.stack(135.33, -15.0, 0.243, 8, { ...full, green: true, names: some(8), fill: "paper" });
  if (!far) {
    // rope over the front of the high stack
    const top = 0.243 + 8 * 0.19;
    const rope = [[135.1, top + 0.01, -14.55], [135.0, top + 0.02, -14.47], [134.99, top - 0.12, -14.46], [135.02, top - 0.4, -14.45], [135.0, top - 0.62, -14.45], [135.03, top - 0.72, -14.45], [134.98, top - 0.72, -14.45], [135.0, top - 0.62, -14.45]];
    for (let i = 1; i < rope.length; i++) k.wire("#d9cfb8", rope[i - 1], rope[i], 0.006);
    for (let i = 0; i < 9; i++) { const q = (n) => [135.12 + 0.09 * Math.cos(n * 1.3), top + 0.012 + (n % 3) * 0.008, -14.55 + 0.05 * Math.sin(n * 1.9)]; k.wire("#d9cfb8", q(i), q(i + 1), 0.006); }
  }
  P.steelPallet(BIN.x + 0.06, BIN.z, { w: 1.24, d: 1.18 });
  const big = { along: "z", w: 1.04, d: 0.68, face: "+x", green: true, names: [NAME], cards: "yellow" };
  P.stack(BIN.x, BIN.z, 0.243, 1, { ...big, h: BIN.floor - 0.263 });
  P.stack(BIN.x, BIN.z, BIN.floor - 0.02, 1, { ...big, h: BIN.rim - BIN.floor + 0.02 }); // its floor lies 2 cm over its underside
  P.steelPallet(134.86, -13.91, { w: 1.24, d: 0.86, y: 0.15, rim: 0.05, post: 0, color: "#35302e" });

  // ---- EMPTY BOX rack: two lanes of wheels, portal with the sign at the walkway
  const [E0, E1, EB, EF, EY] = [131.42, 132.54, -15.5, -13.42, 0.24];
  const mid = (E0 + E1) / 2;
  P.lanes(E0 + 0.03, E1 - 0.03, EB, EF, { n: 2, y: EY, legs: false, color: "#8b9195" });
  for (const x of [E0, mid, E1]) {
    for (const z of [EB + 0.02, EF - 0.02]) { pipe([x, 0, z], [x, z > -14 && x !== mid ? 2.4 : 0.42, z]); joint(x, 0.12, z); joint(x, EY - 0.05, z); if (z < -14 || x === mid) joint(x, 0.42, z); }
    pipe([x, 0.42, EB + 0.02], [x, 0.42, EF - 0.02]);
  }
  for (const z of [EB + 0.02, EF - 0.02]) for (const y of [0.12, EY - 0.05]) pipe([E0, y, z], [E1, y, z]);
  pipe([E0, 2.4, EF - 0.02], [E1, 2.4, EF - 0.02]);
  for (const x of [E0, E1]) { joint(x, 2.4, EF - 0.02); if (!far) k.box("#c8342c", x - 0.023, x + 0.023, 1.5, 1.53, EF - 0.043, EF + 0.003); }
  const [B0, B1, BZ] = [mid - 0.22, mid + 0.22, EF + 0.005];
  solid(BOARD, g, B0, B1, 2.04, 2.36, BZ - 0.012, BZ, "FKLRTD");
  card("#e8edf2", g, B0 + 0.025, B1 - 0.025, 2.065, 2.3, BZ + 0.004);
  text("#1d3f7a", g, "EMPTY BOX", 0.055, mid, 2.21, BZ + 0.008, 0.36);
  fine("#245a49", g, mid - 0.085, mid + 0.085, 2.09, 2.165, BZ + 0.008);
  fine("#4f9a80", g, mid - 0.095, mid + 0.095, 2.165, 2.18, BZ + 0.008);
  fine("#0e2f26", g, mid - 0.035, mid + 0.035, 2.125, 2.145, BZ + 0.012);
  const empty = { along: "z", w: 0.82, d: 0.5, h: 0.19, face: "+x", cards: "yellow" };
  P.stack(mid - 0.275, -15.06, EY, 5, { ...empty, green: [1, 1, 0, 1, 1], names: some(5) });
  P.stack(mid + 0.275, -15.06, EY, 4, { ...empty, green: true, names: some(4), fill: "paper" });
  P.stack(mid + 0.275, -14.2, EY, 2, { ...empty, green: true, names: [NAME, NAME] });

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

  // orange edge of the place, worn: dashes (3 mm over the friend's yellow ones)
  if (!far) {
    k.dash(ORANGE, [135.93, -16.15], [135.93, -13.75], 0.07, 0.036, 0.3, 0.08);
    k.strip(ORANGE, [135.93, -13.75], [135.6, -13.42], 0.07, 0.036);
    k.dash(ORANGE, [135.6, -13.39], [131.45, -13.39], 0.07, 0.036, 0.35, 0.12);
  }
  return k.out("area_F5_zone_j", true);
}
