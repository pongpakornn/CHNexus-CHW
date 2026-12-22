// Front of ZONE M (F6): slide -> spot welders -> rack -> PM-110-09 -> roller line along its north side -> green bin, and what stands round them · drawn from นนท์'s photos (2026-12-17)
//   Plant axes (+X, +Z north), aisle already wide (plantWiden.json). The way of the parts and the bin they fall into = entry "M" of src/app/(app)/model-line/zoneOut.json.
import fs from "node:fs";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

const { way: WAY, bin: BIN } = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8")).find((z) => z.zone === "M");

/** where PLAY lays the parts down, underside of the part (Frontend of PLAY has the same numbers) */
const JIG = [152.98, 0.92, -21.24];
const RACK = [[151.65, 0.8, -20.3], [151.65, 0.76, -19.45]];
/** everything round the line is placed for these: the line or the bin somewhere else = look at it again */
const PLAN = "[[151.65,0.98,-18.95],[151.65,0.92,-17.35],[154.5,0.84,-17.35]] 155.35 -16.65 0";

const [GREEN, GREEN2, INNER, WORN, RUST, STENCIL, CAST, TYRE] = ["#23755f", "#1a614e", "#15493b", "#93a09c", "#5a4a3d", "#d8dcd2", "#3b3836", "#191a1c"];
const [PIPE, PIPE_END, TRACK, WHEEL, CYAN, STEEL, DARK] = ["#e9e0c4", "#1d1f22", "#83898d", "#e3e6e8", "#6fb9c9", "#6d7a7f", "#2b2f33"];
const [BLUE, YELLOW, SHEET, PRINT, RED, DISC, DISC2, LIGHT] = ["#1d5bb5", "#ecd92f", "#f3f5f4", "#9aa5b2", "#b3242a", "#aeb4b9", "#83898f", "#fdfefb"];

/** green steel bin CHR PRODUCTION, 1.3 x 0.9 outside, inside 1.2 x 0.8, floor at y 0.24, rim at 0.78 · along = its long side · discs = full of pressed discs */
export function steelBin(k, far, x, z, { along = "x", casters = true, discs = false, y = 0 } = {}) {
  const { axes, card, face, flat, solid, write } = props(k, far);
  const m = axes(x, z, along === "x" ? "+z" : "+x", y);
  const back = axes(x, z, along === "x" ? "-z" : "-x", y);
  const [A, B, LOW, FLOOR, RIM] = [0.65, 0.45, 0.21, 0.24, 0.78];
  const ends = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  if (far) {
    solid(GREEN, m, -A, A, LOW, RIM, -B, B, "FKLR");
    flat(discs ? "#8d9397" : INNER, m, -A, A, discs ? RIM - 0.06 : RIM - 0.1, -B, B);
    for (const [s, t] of ends) solid(CAST, m, s * (A - 0.06) - 0.05, s * (A - 0.06) + 0.05, 0, LOW, t * (B - 0.06) - 0.05, t * (B - 0.06) + 0.05, "FL");
    return;
  }
  // sheets inside a frame of square tubes
  for (const t of [-1, 1]) {
    solid(GREEN, m, -A + 0.03, A - 0.03, LOW, RIM - 0.03, t < 0 ? -B + 0.006 : B - 0.02, t < 0 ? -B + 0.02 : B - 0.006, t < 0 ? "K" : "F");
    solid(GREEN, m, t < 0 ? -A + 0.006 : A - 0.02, t < 0 ? -A + 0.02 : A - 0.006, LOW, RIM - 0.03, -B + 0.03, B - 0.03, t < 0 ? "L" : "R");
    solid(GREEN2, m, -A + 0.03, A - 0.03, RIM - 0.04, RIM, t < 0 ? -B : B - 0.05, t < 0 ? -B + 0.05 : B, "FKD");
    flat(WORN, m, -A + 0.03, A - 0.03, RIM, t < 0 ? -B : B - 0.05, t < 0 ? -B + 0.05 : B);
    solid(GREEN2, m, t < 0 ? -A : A - 0.05, t < 0 ? -A + 0.05 : A, RIM - 0.04, RIM, -B + 0.05, B - 0.05, "LRD");
    flat(WORN, m, t < 0 ? -A : A - 0.05, t < 0 ? -A + 0.05 : A, RIM, -B + 0.05, B - 0.05);
    face(INNER, m, [[-A + 0.05, FLOOR, t * (B - 0.05)], [A - 0.05, FLOOR, t * (B - 0.05)], [A - 0.05, RIM - 0.04, t * (B - 0.05)], [-A + 0.05, RIM - 0.04, t * (B - 0.05)]]);
    face("#0f3a2e", m, [[t * (A - 0.05), FLOOR, -B + 0.05], [t * (A - 0.05), FLOOR, B - 0.05], [t * (A - 0.05), RIM - 0.04, B - 0.05], [t * (A - 0.05), RIM - 0.04, -B + 0.05]]);
  }
  flat("#4d4238", m, -A + 0.05, A - 0.05, FLOOR, -B + 0.05, B - 0.05);
  for (const [s, t] of ends) {
    const [u, w] = [s * (A - 0.028), t * (B - 0.028)];
    solid(GREEN2, m, u - 0.031, u + 0.031, LOW - 0.02, RIM + 0.07, w - 0.031, w + 0.031, "FKLR");
    flat(WORN, m, u - 0.031, u + 0.031, RIM + 0.07, w - 0.031, w + 0.031);
    if (!casters) { solid(CAST, m, u - 0.06, u + 0.06, 0, LOW - 0.02, w - 0.06, w + 0.06, "FKLRT"); continue; }
    const [o, i] = [[[-1, -1], [1, -1], [1, 1], [-1, 1]], 0.075];
    o.forEach(([a, b], n) => { const [c, d] = o[(n + 1) % 4]; face(CAST, m, [[u + a * i, 0.15, w + b * i], [u + c * i, 0.15, w + d * i], [u + c * 0.035, LOW - 0.01, w + d * 0.035], [u + a * 0.035, LOW - 0.01, w + b * 0.035]]); });
    const p = (n, v, r = 0.068) => [u - 0.02 + r * Math.cos((n * Math.PI) / 5), 0.068 + r * Math.sin((n * Math.PI) / 5), w + v];
    for (let n = 0; n < 10; n++) {
      face(TYRE, m, [p(n, -0.02), p(n + 1, -0.02), p(n + 1, 0.02), p(n, 0.02)]);
      for (const v of [-0.02, 0.02]) face(n % 5 ? "#2b2c2e" : "#55514c", m, [p(n, v), p(n + 1, v), [u - 0.02, 0.068, w + v]]);
    }
    for (const v of [-0.032, 0.032]) face(CAST, m, [[u - 0.045, 0.055, w + v], [u + 0.01, 0.055, w + v], [u + 0.04, 0.152, w + v], [u - 0.04, 0.152, w + v]]);
  }
  // paint: name, letter, yellow patch, label, scratches
  const rnd = (n) => { const q = Math.sin(x * 12.9 + z * 41.3 + n * 7.7) * 43758.5; return q - Math.floor(q); };
  for (const [n, f] of [m, back].entries()) {
    const w = B - 0.002;
    write(STENCIL, f, "CHR", 0.062, 0.06, 0.53, w);
    write(STENCIL, f, "PRODUCTION", 0.056, 0.06, 0.44, w, 0.44);
    write(STENCIL, f, "B", 0.13, 0.4, 0.5, w);
    card("#a8902c", f, -0.5, -0.35, 0.52, 0.64, w);
    for (let i = 0; i < 9; i++) { const [u, v, l] = [(rnd(i + n * 20) - 0.5) * 1.1, LOW + 0.03 + rnd(i + 40 + n * 20) * 0.46, 0.04 + rnd(i + 80) * 0.14]; card(RUST, f, u, u + l, v, v + 0.005 + rnd(i + 60) * 0.008, B - 0.003, 0.006); }
  }
  for (const d of along === "x" ? ["-x", "+x"] : ["-z", "+z"]) { const f = axes(x, z, d, y); card("#e2e5e0", f, -0.3, -0.18, 0.6, 0.69, A - 0.002); card("#e2e5e0", f, -0.28, -0.14, 0.5, 0.515, A - 0.002, -0.008); }
  if (!discs) return;
  // discs lying on each other like fallen dominoes, two rows
  const N = 12;
  flat("#3c4043", m, -A + 0.05, A - 0.05, 0.56, -B + 0.05, B - 0.05);
  for (const row of [-0.2, 0.2]) for (let i = 0; i < 7; i++) {
    const [cu, t] = [-0.42 + i * 0.14, 0.34 + rnd(i) * 0.14];
    const p = (n, r, up = 0) => { const a = (n * 2 * Math.PI) / N; return [cu + r * Math.cos(a) * Math.cos(t) - up * Math.sin(t), 0.655 + r * Math.cos(a) * Math.sin(t) + up * Math.cos(t), row + r * Math.sin(a)]; };
    for (let n = 0; n < N; n++) {
      face(n % 3 ? "#b4babf" : "#9aa1a7", m, [p(n, 0.18), p(n + 1, 0.18), p(n + 1, 0.085), p(n, 0.085)]);
      face("#7b8288", m, [p(n, 0.18, -0.016), p(n + 1, 0.18, -0.016), p(n + 1, 0.18), p(n, 0.18)]);
      face("#858c92", m, [p(n, 0.085), p(n + 1, 0.085), p(n + 1, 0.06, -0.012), p(n, 0.06, -0.012)]);
    }
  }
}

/** discs and pieces of the roller line (the ROLLER LINE of the toolbox is built with them as well) */
export function rollers(k, far) {
  const { pipe, joint } = props(k, far);
  /** pressed part: ring + deeper middle with a hole · e, f = its plane */
  const disc = (c, r, e = [1, 0, 0], f = [0, 0, -1]) => {
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const N = far ? 6 : 16;
    const at = (i, q, up) => c.map((v, j) => v + q * r * (e[j] * Math.cos((i * 2 * Math.PI) / N) + f[j] * Math.sin((i * 2 * Math.PI) / N)) + up * n[j]);
    for (let i = 0; i < N; i++) {
      k.quad(i % 4 ? DISC : "#c3c8cc", [at(i, 1, 0), at(i + 1, 1, 0), at(i + 1, 0.62, 0.006), at(i, 0.62, 0.006)]);
      if (far) continue;
      k.quad(DISC2, [at(i, 0.62, 0.006), at(i + 1, 0.62, 0.006), at(i + 1, 0.56, 0.022), at(i, 0.56, 0.022)]);
      k.quad(i % 2 ? "#9da4a9" : DISC, [at(i, 0.56, 0.022), at(i + 1, 0.56, 0.022), at(i + 1, 0.26, 0.022), at(i, 0.26, 0.022)]);
      k.quad("#5d6368", [at(i, 1, -0.012), at(i + 1, 1, -0.012), at(i + 1, 1, 0), at(i, 1, 0)]);
    }
  };

  /** piece of the line from p to q (middle of the surface): tracks with white wheels between cream pipes · legs = where they stand, 0..1 · turn = from here on nothing stands above the rollers on the inside of the bend (PLAY parts of 0.3 m radius cut the corner) */
  function run(p, q, half, { legs = [0.03, 0.97], tracks = 4, slats = 0, turn = 1 } = {}) {
    const d = q.map((v, i) => v - p[i]);
    const len = Math.hypot(d[0], d[2]);
    const [a, b] = [d[0] / len, d[2] / len];
    const at = (t, v, up) => [p[0] + d[0] * t - b * v, p[1] + d[1] * t + up, p[2] + d[2] * t + a * v];
    if (far) k.quad(TRACK, [at(0, -half, 0), at(0, half, 0), at(1, half, 0), at(1, -half, 0)]);
    else {
      const wheel = (c, v0, v1, t, r) => { for (const e of [-1, 1]) k.quad(c, [at(t + (e * r) / len, v0, -r * 0.9), at(t + (e * r) / len, v1, -r * 0.9), at(t, v1, -0.002), at(t, v0, -0.002)]); };
      const t0 = slats / len;
      for (let i = 0; i < tracks; i++) {
        const v = -half + ((i + 0.5) * 2 * half) / tracks;
        for (const [v0, v1, u0, u1] of [[v - 0.032, v + 0.032, -0.026, -0.026], [v - 0.032, v - 0.032, -0.06, -0.012], [v + 0.032, v + 0.032, -0.06, -0.012]]) k.quad(TRACK, [at(t0, v0, u0), at(1, v0, u0), at(1, v1, u1), at(t0, v1, u1)]);
        for (let t = t0 + 0.035 / len; t < 1 - 0.02 / len; t += 0.07 / len) wheel(WHEEL, v - 0.022, v + 0.022, t, 0.019);
      }
      for (let t = 0.02 / len; t < t0; t += 0.052 / len) wheel(CYAN, -half + 0.02, half - 0.02, t, 0.023);
    }
    for (const e of [-1, 1]) {
      const v = e * (half + 0.025);
      const guide = e < 0 ? turn : 1;
      if (guide) pipe(at(0, v, 0.055), at(guide, v, 0.055));
      pipe(at(0, v, -0.1), at(1, v, -0.1));
      for (const t of legs) {
        const [x, y, z] = at(t, v, -0.1);
        const top = t <= guide ? y + 0.155 : y;
        pipe([x, 0, z], [x, top, z]);
        for (const h of new Set([top, y, 0.3])) joint(x, h, z);
      }
      if (!far) pipe([...at(legs[0], v, 0)].map((c, i) => (i === 1 ? 0.3 : c)), [...at(legs.at(-1), v, 0)].map((c, i) => (i === 1 ? 0.3 : c)));
    }
    for (const t of legs) {
      const [l, r] = [at(t, -half - 0.025, -0.1), at(t, half + 0.025, -0.1)];
      pipe(l, r);
      if (!far) pipe([l[0], 0.3, l[2]], [r[0], 0.3, r[2]]);
    }
  }
  return { disc, run };
}

/** white hose and its tray hang on the fence of the robot cell: they stay */
const duct = (p) => /#(eef0ee|c5cac9|79858a)/.test(p.mat);
/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-M-WELD-RINGS", name: "RING TOTE WELDER", th: "ลังแหวนระหว่างเครื่องเชื่อม", box: [152.45, 153.1, -21.86, -21.5], y: [0, 1] },
  { id: "FX-M-WELD-1", name: "WELDER 1 JIG", th: "จิ๊กและหัวเชื่อม เครื่องที่ 1", box: [152.45, 153.6, -21.45, -20.45] },
  { id: "FX-M-WELD-2", name: "WELDER 2 JIG", th: "จิ๊กและหัวเชื่อม เครื่องที่ 2", box: [152.45, 153.9, -22.35, -21.48] },
  { id: "FX-M-TOTE-RED", name: "RED TOTE UNDER RACK", th: "ลังแดงใต้ชั้นราง", box: [151.35, 151.95, -20.25, -19.45], y: [0, 0.3] },
  { id: "FX-M-RACK", name: "SLOPED ROLLER RACK", th: "ชั้นรางลาดรอเข้าเครื่องปั๊ม", box: [151.22, 152.08, -20.6, -19.17], y: [0, 1.15], kind: "rack", decks: [0.32, 0.74] },
  { id: "FX-M-JIG-STAND", name: "ROUND JIG STAND", th: "ขาตั้งจิ๊กกลม", box: [150.3, 151.12, -19.42, -18.6] },
  { id: "FX-M-SHELF", name: "SAMPLE PARTS SHELF", th: "ชั้นตัวอย่างชิ้นงาน", box: [152.65, 153.37, -18.56, -18.02] },
  { id: "FX-M-LAMP", name: "LINE LAMP", th: "โคมไฟเหนือรางลูกกลิ้ง", box: [152.65, 154.45, -17.96, -17.78] },
  { id: "FX-M-DRUM", name: "DRUM", th: "ถังใต้รางลูกกลิ้ง", box: [153.55, 153.95, -17.55, -17.15], y: [0, 0.46] },
  { id: "FX-M-ROLLER", name: "ROLLER LINE OUT", th: "รางลูกกลิ้งขาออกและบอร์ด Q-POINT", box: [150.7, 154.68, -19.2, -16.9] },
  { id: "FX-M-BIN", name: "STEEL BIN PARTS", th: "กระบะเหล็กรับชิ้นงาน", box: [154.6, 156.1, -17.2, -16.1], y: [0, 0.9], kind: "bin", maxLevels: 4 },
  { id: "FX-M-BIN-E1", name: "STEEL BIN EMPTY 1", th: "กระบะเหล็กเปล่า 1", box: [149.18, 150.68, -14.55, -13.45], kind: "bin", maxLevels: 4 },
  { id: "FX-M-BIN-E2", name: "STEEL BIN EMPTY 2", th: "กระบะเหล็กเปล่า 2", box: [149.06, 150.56, -15.75, -14.65], kind: "bin", maxLevels: 4 },
  { id: "FX-M-BIN-E3", name: "STEEL BIN EMPTY 3", th: "กระบะเหล็กเปล่า 3", box: [149.14, 150.64, -16.97, -15.87], kind: "bin", maxLevels: 4 },
  { id: "FX-M-BIN-E4", name: "STEEL BIN OLD", th: "กระบะเหล็กเก่าข้างโต๊ะ", box: [149.3, 150.72, -20.52, -19.48], y: [0, 0.9], kind: "bin", maxLevels: 4 },
  { id: "FX-M-RING-TABLE", name: "RING TABLE", th: "โต๊ะลังแหวน", box: [150.7, 151.18, -21.08, -20.2] },
  { id: "FX-M-FAN", name: "FAN POST", th: "เสาพัดลมและโคมไฟ", box: [149.75, 152.15, -20.2, -19.84] },
  { id: "FX-M-DISC-TABLE", name: "DISC TABLE", th: "โต๊ะวางจานท้ายราง", box: [150.98, 151.56, -21.75, -21.14] },
  { id: "FX-M-LABEL-TABLE", name: "LABEL BOX TABLE", th: "โต๊ะเขียวกล่องป้าย", box: [149.12, 150.45, -22.41, -21.66], y: [0, 0.95] },
  { id: "FX-M-CONTROL-BOARD", name: "PRODUCTION CONTROL BOARD", th: "บอร์ดควบคุมการผลิต", box: [149.0, 150.3, -22.48, -22.4], y: [0.98, 1.8] },
  { id: "FX-M-SIGN", name: "ZONE M SIGN", th: "ป้าย ZONE M และไฟเตือน", box: [148.85, 149.8, -23.05, -22.36], y: [1.9, 2.75], not: duct },
  { id: "FX-M-COUNTER", name: "COUNTER STAND", th: "ขาตั้งตัวนับ", box: [148.55, 149.1, -22.36, -21.88] },
  { id: "FX-M-PIPE-RACK", name: "PIPE RACK", th: "ชั้นท่อวางลังน้ำเงิน", box: [148.6, 149.02, -22.92, -22.44], y: [0, 1.15] },
  { id: "FX-M-WHITEBOARD", name: "WHITE BOARD", th: "ไวท์บอร์ดมุมรั้ว", box: [148.58, 148.98, -24.12, -22.98], y: [0, 2] },
  { id: "FX-M-FIXTURE-STAND", name: "FIXTURE STAND", th: "แท่นวางฟิกซ์เจอร์และสแกนเนอร์", box: [149.28, 149.9, -18.56, -18.04] },
  { id: "FX-M-NC-STAND", name: "NC / NG STAND", th: "ขาตั้งกล่องงาน NC / NG", box: [151.5, 152.4, -16.62, -15.98] },
  { id: "FX-M-TOOL-TABLE", name: "TOOL TABLE", th: "โต๊ะเครื่องมือข้างกระบะ", box: [154.96, 156.1, -19.14, -18.38] },
  { id: "FX-M-CART", name: "BOARD CART", th: "รถเข็นบอร์ดปลายราง", box: [155.1, 155.75, -17.98, -17.44], y: [0, 1.7] },
  { id: "FX-M-TREND-BOARD", name: "TREND BOARD", th: "บอร์ดกราฟริมทางเดิน", box: [156.5, 157.8, -16.66, -16.04] },
  { id: "FX-M-CABINET", name: "GREY CABINET", th: "ตู้ควบคุมสีเทาริมรั้ว", box: [154.3, 154.95, -22.4, -21.72] },
];

export function zoneM(far) {
  if (`${JSON.stringify(WAY)} ${BIN.x} ${BIN.z} ${BIN.rot}` !== PLAN) throw new Error("ZONE M: way or bin in zoneOut.json moved: check what stands round them in model-line-zonem.mjs");
  const k = kit();
  const P = props(k, far);
  const { pipe, joint, axes, card, solid, write } = P;
  const { disc, run } = rollers(k, far);
  const front = (x, z) => axes(x, z, "+z");
  const tube = (c, x, z, y0, y1, r = 0.018) => k.box(c, x - r, x + r, y0, y1, z - r, z + r);
  const [W0, W1, W2] = WAY;
  // rack: parts from the welder wait here for the press · red and white pipe over it
  const rack = (z) => [RACK[0][0], RACK[0][1] + ((RACK[1][1] - RACK[0][1]) / (RACK[1][2] - RACK[0][2])) * (z - RACK[0][2]), z];
  run(rack(-20.53), rack(-19.2), 0.33, { legs: [0.04, 0.96] });
  const [h0, h1] = [RACK[0][0] - 0.355, RACK[0][0] + 0.355];
  for (const x of [h0, h1]) { pipe([x, rack(-20.05)[1] + 0.055, -20.05], [x, 1.08, -20.05]); joint(x, 1.08, -20.05); }
  for (let i = 0; i < (far ? 1 : 7); i++) { const l = (h1 - h0 - 0.05) / (far ? 1 : 7); k.box(i % 2 ? SHEET : RED, h0 + 0.025 + i * l, h0 + 0.025 + (i + 1) * l, 1.06, 1.098, -20.069, -20.031); }
  // out: along the front, round the corner over light blue rollers, down along the north side to the bin
  const along = (z) => [W0[0], W0[1] + ((W1[1] - W0[1]) / (W1[2] - W0[2])) * (z - W0[2]), z];
  const across = (x) => [x, W1[1] + ((W2[1] - W1[1]) / (W2[0] - W1[0])) * (x - W1[0]), W2[2]];
  run(along(-19.16), along(W2[2] - 0.39), 0.33, { legs: [0.02, 0.5, 0.97], turn: 0.5 });
  run(across(W0[0] - 0.35), across(153), 0.33, { turn: 0, legs: [0.02, 0.62], slats: 1.05 });
  run(across(153), across(W2[0] + 0.1), 0.33, { legs: [0.03, 0.97] });
  const [a, c] = [across(W0[0] - 0.36), 0.355];
  pipe([a[0], a[1] + 0.055, a[2] - c], [a[0], a[1] + 0.055, a[2] + c]); // outside of the bend

  // the bin the parts fall into, three empty ones waiting on the left, an old one by the tables
  /** n silver rings standing in a tote one behind the other · at(across, up, along) = point round the middle of the first one */
  const hoops = (n, step, r, at) => {
    const G = far ? 6 : 14;
    for (let j = 0; j < n; j++) {
      const lean = 0.15 + (j % 4) * 0.05;
      const p = (i, q, w) => { const v = q * Math.cos((i * 2 * Math.PI) / G); return at(q * Math.sin((i * 2 * Math.PI) / G), v * Math.cos(lean), j * step + v * Math.sin(lean) + w); };
      for (let i = 0; i < G; i++) { k.quad(i % 4 ? "#9ba1a6" : "#d0d4d7", [p(i, r, 0), p(i + 1, r, 0), p(i + 1, r, 0.02), p(i, r, 0.02)]); if (!far) k.quad("#6c7278", [p(i, r, 0), p(i + 1, r, 0), p(i + 1, r - 0.017, 0), p(i, r - 0.017, 0)]); }
    }
  };
  steelBin(k, far, BIN.x, BIN.z);
  steelBin(k, far, 149.93, -14);
  steelBin(k, far, 149.82, -15.2);
  steelBin(k, far, 149.9, -16.42);
  steelBin(k, far, 150.02, -20, { casters: false });
  welders();

  /** sheet of paper on a board: frame, title line, print · kind = table, bars, photos */
  const paper = (m, u0, u1, y0, y1, w, kind) => {
    card(SHEET, m, u0, u1, y0, y1, w);
    if (far) return;
    const [l, h] = [u1 - u0, y1 - y0];
    card("#5f7fb0", m, u0 + l * 0.2, u1 - l * 0.2, y1 - h * 0.11, y1 - h * 0.06, w + 0.003);
    if (kind === 1) for (const a of [0.12, 0.52]) for (const b of [0.1, 0.46]) card(a + b > 0.7 ? "#8d6a4e" : "#56626c", m, u0 + l * a, u0 + l * (a + 0.34), y0 + h * b, y0 + h * (b + 0.3), w + 0.003);
    else if (kind === 2) for (let i = 0; i < 6; i++) card(i % 3 ? "#4f86c9" : "#d2503f", m, u0 + l * (0.12 + i * 0.13), u0 + l * (0.2 + i * 0.13), y0 + h * 0.12, y0 + h * (0.3 + ((i * 7) % 5) * 0.1), w + 0.003);
    else for (let i = 0; i < 6; i++) card(i ? PRINT : "#c9474a", m, u0 + l * 0.08, u1 - l * (0.08 + ((i * 3) % 4) * 0.06), y1 - h * (0.26 + i * 0.11), y1 - h * (0.225 + i * 0.11), w + 0.003);
  };

  // Q-POINT board at the corner of the line
  const q = front(151, -18.02);
  solid(BLUE, q, -0.22, 0.22, 0.66, 1.24, -0.008, 0.008);
  card(SHEET, q, -0.19, 0.19, 0.93, 1.21, 0.012);
  if (!far) {
    card("#14171b", q, -0.19, 0.19, 1.165, 1.21, 0.015);
    write(YELLOW, q, "Q-POINT", 0.028, -0.05, 1.175, 0.018);
    card(RED, q, 0.06, 0.18, 1.17, 1.205, 0.018);
    for (const [u, y, c] of [[-0.13, 1.05, "#3f474f"], [0, 1.05, "#59636b"], [0.12, 1.05, "#3d6ea8"], [-0.13, 0.95, "#6a7279"], [0, 0.95, "#a5502f"], [0.12, 0.95, "#48525b"]]) card(c, q, u - 0.05, u + 0.05, y, y + 0.08, 0.015);
    for (const u of [-0.13, 0, 0.12]) card(RED, q, u - 0.05, u + 0.05, 1.035, 1.044, 0.015);
  }
  for (const y of [0.74, 0.9]) pipe([151.21, y, -18.0], [151.34, y, -18.0]);

  // NC / NG stand: yellow box on the step behind, dark red one in front
  const [nx, nz] = [151.95, -16.3];
  const open = (c, dark, x0, x1, y0, y1, z0, z1) => {
    solid(c, front(0, 0), x0, x1, y0, y1, z0, z1, "FKLR");
    k.quad(dark, [[x0, y1 - 0.03, z1], [x1, y1 - 0.03, z1], [x1, y1 - 0.03, z0], [x0, y1 - 0.03, z0]]);
    if (far) return;
    for (const [a, b, e, f] of [[x0 - 0.004, x1 + 0.004, z1 - 0.012, z1 + 0.004], [x0 - 0.004, x1 + 0.004, z0 - 0.004, z0 + 0.012], [x0 - 0.004, x0 + 0.012, z0 + 0.012, z1 - 0.012], [x1 - 0.012, x1 + 0.004, z0 + 0.012, z1 - 0.012]]) k.box(dark, a, b, y1 - 0.012, y1 + 0.006, e, f);
  };
  for (const x of [nx - 0.36, nx + 0.36]) {
    tube(GREEN2, x, nz - 0.24, 0, 0.5, 0.014); // thinner than the rails: no two colours on one plane
    tube(GREEN2, x, nz, 0.24, 0.5, 0.014);
    tube(GREEN2, x, nz + 0.24, 0, 0.24, 0.014);
    for (const [y, z1] of [[0.5, nz + 0.018], [0.24, nz + 0.258]]) k.box(GREEN, x - 0.018, x + 0.018, y - 0.002, y + 0.03, nz - 0.258, z1);
  }
  for (const [y, z] of [[0.5, nz - 0.24], [0.5, nz], [0.24, nz + 0.24], [0.24, nz - 0.24]]) k.box(GREEN, nx - 0.342, nx + 0.342, y, y + 0.028, z - 0.017, z + 0.017);
  open("#c2a21f", "#4a3f1c", nx - 0.35, nx + 0.35, 0.532, 0.73, nz - 0.235, nz - 0.01);
  open("#7a1c26", "#33151a", nx - 0.33, nx + 0.37, 0.272, 0.47, nz + 0.02, nz + 0.225);
  disc([nx + 0.02, 0.8, nz - 0.125], 0.15, [0.98, 0.12, 0.1], [-0.12, 0.66, -0.74]);
  const label = front(nx, nz);
  card(YELLOW, label, -0.1, 0.14, 0.585, 0.71, -0.004);
  card(SHEET, label, 0.02, 0.17, 0.345, 0.425, 0.231);
  if (!far) {
    write("#16181b", label, "ชิ้นงาน NC", 0.036, 0.02, 0.655, 0, 0.2);
    write("#16181b", label, "NC PART", 0.03, 0.02, 0.6, 0, 0.2);
    write("#16181b", label, "NG PART", 0.02, 0.095, 0.392, 0.234);
    write("#16181b", label, "DAY SHIFT", 0.02, 0.095, 0.36, 0.234);
  }

  // drum under the line
  const [dx, dz, R, D] = [153.75, -17.35, 0.16, far ? 8 : 18];
  const rim = (i, y, r = R) => [dx + r * Math.cos((i * 2 * Math.PI) / D), y, dz + r * Math.sin((i * 2 * Math.PI) / D)];
  for (let i = 0; i < D; i++) {
    for (const [c, y0, y1] of far ? [["#39474c", 0, 0.42]] : [["#1b2226", 0, 0.1], ["#56666a", 0.1, 0.2], ["#1f272b", 0.2, 0.26], ["#56666a", 0.26, 0.42]]) k.quad(c, [rim(i, y0), rim(i + 1, y0), rim(i + 1, y1), rim(i, y1)]);
    k.tri("#16191b", [rim(i, 0.37), rim(i + 1, 0.37), [dx, 0.37, dz]]);
    if (!far) for (const y of [0.4, 0.28, 0.1]) k.quad("#8c989b", [rim(i, y, R + 0.007), rim(i + 1, y, R + 0.007), rim(i + 1, y + 0.016, R + 0.007), rim(i, y + 0.016, R + 0.007)]);
  }
  if (!far) card(SHEET, axes(dx, dz, "+z"), -0.06, 0.05, 0.12, 0.19, R + 0.004);

  /** steel table on four legs · [x0, x1], [z0, z1], height */
  const table = (c, top, [x0, x1], [z0, z1], h, shelf) => {
    k.box(top, x0, x1, h - 0.035, h, z0, z1);
    for (const x of [x0 + 0.03, x1 - 0.03]) for (const z of [z0 + 0.03, z1 - 0.03]) tube(c, x, z, 0, h - 0.035, 0.02);
    for (const z of [z0 + 0.03, z1 - 0.03]) k.box(c, x0 + 0.05, x1 - 0.05, h - 0.075, h - 0.036, z - 0.015, z + 0.015);
    for (const x of [x0 + 0.03, x1 - 0.03]) k.box(c, x - 0.015, x + 0.015, 0.16, 0.19, z0 + 0.05, z1 - 0.05);
    if (shelf) k.box(c, x0 + 0.015, x1 - 0.015, 0.19, 0.205, z0 + 0.015, z1 - 0.015);
  };

  // table with tools beside the bin: tote, checking jig with lamp, tilted grey chutes with yellow tags, red box below
  const [tx, tz] = [0.6, -1.42]; // behind the column
  table(STEEL, DARK, [154.42 + tx, 155.44 + tx], [-17.66 + tz, -17.02 + tz], 0.74, true);
  k.box(RED, 154.55 + tx, 154.95 + tx, 0.208, 0.4, -17.5 + tz, -17.16 + tz);
  P.stack(154.75 + tx, -17.47 + tz, 0.742, 1, { w: 0.56, d: 0.34, h: 0.22, tags: false });
  k.box("#2e4f86", 154.56 + tx, 154.82 + tx, 0.742, 0.8, -17.25 + tz, -17.08 + tz);
  k.box("#8a959c", 154.6 + tx, 154.78 + tx, 0.8, 0.83, -17.22 + tz, -17.11 + tz);
  k.box("#d8642a", 154.96 + tx, 155.02 + tx, 0.742, 0.82, -17.14 + tz, -17.08 + tz);
  for (const [i, x] of [155.14, 155.34].entries()) {
    const m = (u, y, w) => [x + tx + u, 0.8 + y + w * 0.42, -17.36 + tz - w];
    k.quad("#78868b", [m(-0.09, 0, -0.26), m(0.09, 0, -0.26), m(0.09, 0, 0.24), m(-0.09, 0, 0.24)]);
    for (const e of [-0.09, 0.09]) k.quad("#8b999d", [m(e, 0, -0.26), m(e, 0, 0.24), m(e, 0.12, 0.24), m(e, 0.12, -0.26)]);
    k.quad("#6b797e", [m(-0.09, 0, -0.26), m(0.09, 0, -0.26), m(0.09, 0.12, -0.26), m(-0.09, 0.12, -0.26)]);
    if (far) continue;
    for (const v of [0.14, -0.04]) k.quad(v > 0 ? YELLOW : i ? "#bcdde0" : YELLOW, [m(-0.093, 0.02, v - 0.06), m(-0.093, 0.02, v + 0.05), m(-0.093, 0.1, v + 0.05), m(-0.093, 0.1, v - 0.06)]);
    k.quad(i ? "#bcdde0" : YELLOW, [m(-0.06, 0.025, -0.263), m(0.06, 0.025, -0.263), m(0.06, 0.1, -0.263), m(-0.06, 0.1, -0.263)]);
    k.quad("#191b1d", [m(-0.07, 0.05, 0.02), m(0.07, 0.05, 0.02), m(0.07, 0.1, 0.2), m(-0.07, 0.1, 0.2)]);
  }

  /** lamp bar with a glowing tube */
  const lamp = (x0, x1, y, z) => {
    k.box("#d5d8d8", x0, x1, y, y + 0.04, z - 0.045, z + 0.045);
    k.box(LIGHT, x0 + 0.04, x1 - 0.04, y - 0.03, y - 0.002, z - 0.018, z + 0.018);
  };
  // over the end of the line: one post at the pipes, one beside the table
  for (const x of [152.72, 154.36]) tube(x < 153 ? PIPE : STEEL, x, -17.86, 0, 1.78);
  lamp(152.74, 154.34, 1.74, -17.86);
  cart();
  bigBoard();

  /** square fan in a frame, looks to the north · (x, y) = middle */
  const fan = (x, y, z, s, frame, blade) => {
    const m = front(x, z);
    solid(frame, m, -s, s, y - s, y + s, -0.1, -0.02, "FKLRTD");
    const N = far ? 8 : 20;
    const p = (i, r, w) => [r * Math.cos((i * 2 * Math.PI) / N), y + r * Math.sin((i * 2 * Math.PI) / N), w];
    for (let i = 0; i < N; i++) k.tri("#15171a", [p(i, s * 0.86, -0.016), p(i + 1, s * 0.86, -0.016), [0, y, -0.016]].map((v) => m(...v)));
    if (far) return;
    for (let b = 0; b < 5; b++) { const t = b * 4; k.quad(blade, [p(t, s * 0.16, -0.008), p(t + 0.6, s * 0.78, -0.002), p(t + 2.2, s * 0.74, -0.01), p(t + 1.6, s * 0.16, -0.01)].map((v) => m(...v))); }
    for (const r of [0.84, 0.6, 0.36]) for (let i = 0; i < N; i++) k.quad("#4b5156", [p(i, s * r, 0.02), p(i + 1, s * r, 0.02), p(i + 1, s * (r - 0.025), 0.02), p(i, s * (r - 0.025), 0.02)].map((v) => m(...v)));
    for (let i = 0; i < N; i += 2) k.wire("#4b5156", m(...p(i, s * 0.14, 0.02)), m(...p(i, s * 0.84, 0.02)), 0.003);
    for (let i = 0; i < N; i++) k.tri("#33383c", [p(i, s * 0.14, 0.024), p(i + 1, s * 0.14, 0.024), [0, y, 0.024]].map((v) => m(...v)));
  };
  // fan on a cream post beside the slide, lamp under its arm
  const [fx, fz] = [151.16, -20.05];
  tube(PIPE, fx, fz, 0, 2.32, 0.03);
  k.box(PIPE, fx - 0.09, fx + 0.09, 0, 0.012, fz - 0.09, fz + 0.09);
  k.box(PIPE, 149.8, 152.1, 2.32, 2.37, fz - 0.025, fz + 0.025);
  for (const e of [-1, 1]) { const [a, b] = [[fx + e * 0.03, 1.94], [fx + e * 0.4, 2.32]]; k.quad(PIPE, [[a[0], a[1], fz + 0.015], [a[0], a[1] + 0.06, fz + 0.015], [b[0], b[1], fz + 0.015], [b[0] - e * 0.06, b[1], fz + 0.015]]); }
  for (const x of [150.04, 150.96]) tube(PIPE, x, fz, 2.37, 3.3, 0.022);
  k.box(PIPE, 150.018, 150.982, 3.3, 3.344, fz - 0.022, fz + 0.022);
  fan(150.5, 2.86, fz + 0.14, 0.4, "#555c60", "#6b5f5a");
  lamp(149.85, 150.95, 2.2, fz);
  k.box("#d9d6c8", fx - 0.06, fx + 0.06, 1.28, 1.62, fz + 0.032, fz + 0.11); // switch box on the post
  if (!far) for (const [y, c] of [[1.54, "#2c9c54"], [1.46, RED], [1.38, "#22262a"]]) k.box(c, fx - 0.018, fx + 0.018, y, y + 0.036, fz + 0.11, fz + 0.125);
  // fan on the building column 7D
  for (const y of [2.72, 3.22]) k.box(STEEL, 154.74, 155.13, y, y + 0.04, -17.775, -17.66);
  fan(154.935, 2.99, -17.54, 0.36, "#3b3f43", "#6f7577");

  // fence of the robot cell: name of the zone, production board, white hose on its tray
  const F = -22.44;
  const s = front(149.35, F);
  solid(BLUE, s, -0.27, 0.27, 2.02, 2.24, -0.012, 0.004);
  card(SHEET, s, -0.245, 0.245, 2.045, 2.215, 0.008);
  if (!far) write("#16181b", s, "ZONE : M", 0.08, 0, 2.09, 0.011, 0.44);
  const s2 = axes(149.02, -22.72, "-x"); // the other side of the corner
  solid(BLUE, s2, -0.27, 0.27, 2.02, 2.24, -0.012, 0.004);
  card(SHEET, s2, -0.245, 0.245, 2.045, 2.215, 0.008);
  if (!far) write("#16181b", s2, "ZONE : M", 0.08, 0, 2.09, 0.011, 0.44);
  // red beacon on its arm, small tower lamp beside the sign
  const round = (c, x, z, r, y0, y1) => { const N = far ? 6 : 12, p = (i, y) => [x + r * Math.cos((i * 2 * Math.PI) / N), y, z + r * Math.sin((i * 2 * Math.PI) / N)]; for (let i = 0; i < N; i++) { k.quad(c, [p(i, y0), p(i + 1, y0), p(i + 1, y1), p(i, y1)]); k.tri(c, [p(i, y1), p(i + 1, y1), [x, y1, z]]); } };
  tube(DARK, 149.0, F - 0.02, 1.98, 2.5, 0.02);
  for (const [r, y0, y1, c] of [[0.075, 2.5, 2.54, DARK], [0.062, 2.54, 2.7, "#d8232a"]]) round(c, 149, F - 0.02, r, y0, y1);
  for (const [i, c] of ["#e7e9e6", "#2c9c54", "#d8a21c", "#d8232a"].entries()) round(c, 149.68, F + 0.03, 0.026, 2 + i * 0.07, 2.07 + i * 0.07);
  const b = front(149.66, F);
  solid(BLUE, b, -0.58, 0.58, 1.02, 1.74, -0.012, 0.004);
  card(YELLOW, b, -0.3, 0.3, 1.69, 1.73, 0.008);
  if (!far) write("#20242a", b, "PRODUCTION CONTROL BOARD", 0.026, 0, 1.699, 0.011, 0.56);
  for (let i = 0; i < 6; i++) {
    const [u, y] = [-0.56 + (i % 3) * 0.377, i < 3 ? 1.375 : 1.04];
    paper(b, u, u + 0.365, y, y + 0.27, 0.008, [1, 0, 1, 2, 0, 0][i]);
    if (!far) card(YELLOW, b, u + 0.1, u + 0.265, y + 0.28, y + 0.298, 0.008);
  }
  k.box("#79858a", 149, 152.8, 2.3, 2.34, F - 0.1, F + 0.08);
  for (const x of [149.0, 151.4]) tube("#79858a", x + 0.02, F + 0.02, 1.98, 2.3, 0.015);
  const [H, hr] = [far ? 4 : 8, 0.065];
  for (let x = 149, i = 0; x < 152.76; x += far ? 3.8 : 0.05, i++) {
    const r = i % 2 && !far ? hr : hr - 0.009;
    const p = (n, u) => [u, 2.407 + r * Math.sin((n * 2 * Math.PI) / H), F - 0.01 + r * Math.cos((n * 2 * Math.PI) / H)];
    for (let n = 0; n < H; n++) if (far || n < 5 || n === 7) k.quad(i % 2 ? "#eef0ee" : "#c5cac9", [p(n, x), p(n, x + (far ? 3.8 : 0.05)), p(n + 1, x + (far ? 3.8 : 0.05)), p(n + 1, x)]);
  }

  // second hose: from the duct above down to the welders in a loose bend
  if (!far) {
    const way = [[152.74, 2.41], [153.0, 2.3], [153.26, 2.22], [153.5, 2.32], [153.62, 2.6], [153.68, 3], [153.76, 3.5]];
    const dots = [];
    for (let i = 1; i < way.length; i++) for (let t = 0; t < 7; t++) dots.push([0, 1].map((c) => way[i - 1][c] + ((way[i][c] - way[i - 1][c]) * t) / 7));
    const p = (j, n) => {
      const [[x, y], [u, v]] = [dots[j], dots[Math.min(j + 1, dots.length - 1)].map((q, c) => q - dots[Math.max(j - 1, 0)][c])];
      const [l, r, w] = [Math.hypot(u, v), j % 2 ? hr : hr - 0.009, (n * 2 * Math.PI) / H];
      return [x - (v / l) * r * Math.sin(w), y + (u / l) * r * Math.sin(w), F - 0.01 + r * Math.cos(w)];
    };
    for (let j = 0; j < dots.length - 1; j++) for (let n = 0; n < H; n++) k.quad(j % 2 ? "#eef0ee" : "#c5cac9", [p(j, n), p(j + 1, n), p(j + 1, n + 1), p(j, n + 1)]);
  }

  // in front of the board: green table with the four label boxes and discs, two more on its shelf
  table(GREEN2, GREEN, [149.2, 150.38], [-22.36, -21.72], 0.78, true);
  for (let i = 0; i < 4; i++) {
    const x = 149.25 + i * 0.27;
    k.box("#dfb91f", x, x + 0.24, 0.783, 0.86, -22.34, -22.16);
    if (!far) card(SHEET, front(x + 0.12, -22.16), -0.09, 0.09, 0.8, 0.835, 0.003);
  }
  for (const [x, z, y] of [[149.45, -21.92, 0.8], [149.83, -21.95, 0.8], [150.18, -21.97, 0.8], [149.5, -22, 0.222], [150.05, -22.06, 0.222]]) disc([x, y, z], 0.17);
  // dark table at the end of the slide: stack of four
  table(DARK, "#31373b", [151.02, 151.52], [-21.7, -21.18], 0.76);
  for (let i = 0; i < (far ? 1 : 4); i++) disc([151.27, 0.775 + (far ? 0.12 : i * 0.04), -21.44], 0.2);
  // high stand with fixtures and the scanner
  table("#6f7b80", DARK, [149.35, 149.85], [-18.5, -18.12], 1.02);
  if (!far) {
    for (const [x, z, c] of [[149.43, -18.4, PIPE_END], [149.55, -18.22, STEEL], [149.68, -18.4, PIPE_END], [149.78, -18.24, STEEL]]) { k.box(c, x - 0.04, x + 0.04, 1.022, 1.07, z - 0.035, z + 0.035); k.box(c, x - 0.018, x + 0.018, 1.07, 1.12, z - 0.015, z + 0.015); }
    for (let i = 0; i < 2; i++) k.box(i ? "#3f9fc4" : PIPE_END, 149.5 + i * 0.14, 149.6 + i * 0.14, 1.022, 1.06, -18.33 + i * 0.05, -18.27 + i * 0.05);
    k.wire(SHEET, [149.36, 1.03, -18.14], [149.33, 0.8, -18.1], 0.005);
  }
  corner();
  shelf();
  jigTable();
  ringTable();
  // plywood sheet in front of the legs at the corner of the line
  k.box("#a97c58", 151.37, 151.83, 0.14, 0.78, -16.972, -16.958);
  if (!far) for (const [x, y, l] of [[151.42, 0.68, 0.3], [151.5, 0.47, 0.26], [151.4, 0.3, 0.2]]) card("#8f6443", front(0, 0), x, x + l, y, y + 0.012, -16.954);

  /** round dark blue plate with eight clamps on a steel stand, east of the rack */
  function jigTable() {
    const [x, z, y, N] = [150.72, -19, 0.86, far ? 6 : 16];
    const p = (i, r, h) => [x + r * Math.cos((i * 2 * Math.PI) / N), h, z + r * Math.sin((i * 2 * Math.PI) / N)];
    for (let i = 0; i < N; i++) { k.tri("#2a394e", [p(i, 0.35, y), p(i + 1, 0.35, y), [x, y, z]]); k.quad("#1a2433", [p(i, 0.35, y - 0.025), p(i + 1, 0.35, y - 0.025), p(i + 1, 0.35, y), p(i, 0.35, y)]); }
    for (const u of [-0.21, 0.21]) for (const w of [-0.21, 0.21]) tube("#59666b", x + u, z + w, 0, y - 0.026, 0.018);
    for (const w of [-0.21, 0.21]) k.box("#59666b", x - 0.19, x + 0.19, 0.2, 0.23, z + w - 0.014, z + w + 0.014);
    for (const u of [-0.21, 0.21]) k.box("#59666b", x + u - 0.014, x + u + 0.014, 0.2, 0.23, z - 0.19, z + 0.19);
    if (far) return;
    const top = front(x, z);
    for (let i = 0; i < 8; i++) {
      const [c, n] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      const m = (u, h, w) => [x + c * (0.26 + w) - n * u, y + h, z + n * (0.26 + w) + c * u]; // w = outwards
      solid("#1c2736", m, -0.045, 0.045, 0.004, 0.028, -0.045, 0.045, "FKLRT");
      solid(i % 3 ? "#5d4335" : "#1c2736", m, -0.028, 0.028, 0.028, 0.08, -0.005, 0.035, "FKLRT");
    }
    solid("#8d9397", top, -0.02, 0.02, 0.004, 0.014, -0.02, 0.02, "FKLRT");
    for (const [u, w, l] of [[-0.1, 0.07, 0.07], [-0.04, 0.1, 0.06], [0.05, -0.1, 0.08]]) P.flat("#7c8794", top, u, u + l, y + 0.004, w, w + 0.006);
  }

  /** green tote full of rings on a low steel table, east of the slide */
  function ringTable() {
    const [x, z] = [150.94, -20.64];
    table("#4f6b60", "#5d7168", [x - 0.2, x + 0.2], [z - 0.4, z + 0.4], 0.6, true);
    P.stack(x, z, 0.602, 1, { along: "z", w: 0.74, d: 0.36, h: 0.2, tags: false, green: true });
    hoops(far ? 3 : 18, far ? 0.2 : 0.034, 0.155, (a, up, w) => [x + a, 0.8 + up, z - 0.3 + w]);
  }

  /** corner outside the fence: alu stand with the black counter and the list, white board on a pipe stand, pipe rack with a blue tote */
  function corner() {
    const m = front(148.83, -22.12);
    for (const u of [-0.17, 0.17]) { solid("#b4b9bb", m, u - 0.02, u + 0.02, 0, 1.36, -0.02, 0.02, "FKLR"); solid("#b4b9bb", m, u - 0.03, u + 0.03, 0, 0.04, -0.2, 0.2, "FKLRT"); }
    solid("#b4b9bb", m, -0.15, 0.15, 0.3, 0.34, -0.02, 0.02, "FKTD");
    solid("#17191b", m, -0.24, 0.24, 1.36, 1.66, -0.07, 0.07);
    card("#33ff3d", m, -0.03, 0.09, 1.48, 1.535, 0.074);
    paper(m, -0.18, 0.18, 0.78, 1.32, 0.03, 0);
    if (!far) {
      card("#4a4f53", m, -0.2, -0.1, 1.42, 1.6, 0.074);
      for (const [u, c] of [[-0.23, "#5aa7d8"], [0.19, "#d8dde0"]]) card(c, m, u, u + 0.05, 0.95, 1.3, 0.027);
    }
    const w = axes(148.8, -23.55, "-x");
    for (const u of [-0.5, 0.5]) { pipe(w(u, 0.06, 0), w(u, 1.92, 0)); pipe(w(u, 0.06, -0.12), w(u, 0.06, 0.16)); joint(...w(u, 1.92, 0)); joint(...w(u, 0.06, 0)); }
    for (const y of [0.4, 1.92]) pipe(w(-0.5, y, 0), w(0.5, y, 0));
    solid("#c3c8ca", w, -0.48, 0.48, 0.82, 1.82, 0.022, 0.036);
    card("#eef1f0", w, -0.46, 0.46, 0.84, 1.8, 0.04);
    if (!far) {
      for (let i = 1; i < 7; i++) card("#8fa0b4", w, -0.46 + i * 0.131, -0.456 + i * 0.131, 0.84, 1.8, 0.043);
      card("#8fa0b4", w, -0.46, 0.46, 1.68, 1.686, 0.043);
      for (let i = 0; i < 9; i++) card("#4d6da0", w, -0.44 + (i % 5) * 0.17, -0.36 + (i % 5) * 0.17, 1.72 - Math.floor(i / 5) * 0.09, 1.732 - Math.floor(i / 5) * 0.09, 0.043);
    }
    if (far) return;
    const t = "#70777a";
    for (const x of [148.66, 148.96]) for (const z of [-22.86, -22.5]) tube(t, x, z, 0, 0.94, 0.014);
    for (const y of [0.22, 0.6, 0.92]) { for (const z of [-22.86, -22.5]) k.box(t, 148.674, 148.946, y, y + 0.02, z - 0.01, z + 0.01); for (const x of [148.66, 148.96]) k.box(t, x - 0.01, x + 0.01, y, y + 0.02, -22.846, -22.514); }
    k.box("#274f96", 148.68, 148.94, 0.942, 1.04, -22.84, -22.52);
    k.box("#e6e8e6", 148.72, 148.9, 1.04, 1.08, -22.78, -22.6);
  }

  /** two spot welders side by side: double cylinders, hoses and electrodes in front of the machines SW-340-38 (A1 A2) and SW-340-58 (B1 B2), round jigs, panels, tote of rings */
  function welders() {
    const cyl = (c, x, z, r, y0, y1, top = c) => {
      const N = far ? 5 : 12;
      const p = (i, y) => [x + r * Math.cos((i * 2 * Math.PI) / N), y, z + r * Math.sin((i * 2 * Math.PI) / N)];
      for (let i = 0; i < N; i++) { k.quad(c, [p(i, y0), p(i + 1, y0), p(i + 1, y1), p(i, y1)]); if (top) k.tri(top, [p(i, y1), p(i + 1, y1), [x, y1, z]]); if (top && y0 > 0.1) k.tri(c, [p(i, y0), p(i + 1, y0), [x, y0, z]]); }
    };
    for (const [zc, name] of [[JIG[2], "A"], [-22.12, "B"]]) {
      const X = JIG[0] + 0.14;
      k.box("#1b1e20", X + 0.07, X + 0.19, 1.38, 1.8, zc - 0.17, zc + 0.17);
      k.box("#1b1e20", X - 0.075, X + 0.07, 1.765, 1.8, zc - 0.17, zc + 0.17);
      for (const e of [-1, 1]) {
        const z = zc + e * 0.08;
        cyl("#b9bec1", X, z, 0.06, 1.42, 1.764);
        cyl("#8d9397", X, z, 0.016, 1.28, 1.42, "");
        k.box("#24282b", X - 0.055, X + 0.055, 1.22, 1.29, z - 0.06, z + 0.06);
        cyl("#8a6a3c", X, z, 0.022, 1.15, 1.22);
        cyl("#b07a3e", X, z, 0.011, 1.11, 1.15);
        if (far) continue;
        cyl("#2a2e31", X, z, 0.066, 1.4, 1.43);
        const tag = axes(X - 0.055, z, "-x");
        card(YELLOW, tag, -0.045, 0.045, 1.235, 1.277, 0.003);
        write("#16181b", tag, name + (e < 0 ? 1 : 2), 0.026, 0, 1.243, 0.006);
        // cream hoses: over the top down to the foot of the cylinder, and from the electrode back
        const hose = (p, r) => { for (let i = 1; i < p.length; i++) k.wire("#e3d9b4", p[i - 1], p[i], r); };
        hose([[X + 0.13, 1.8, z], [X + 0.1, 1.9, z], [X + 0.02, 1.93, z + e * 0.02], [X - 0.06, 1.87, z + e * 0.03], [X - 0.085, 1.72, z + e * 0.03], [X - 0.085, 1.5, z + e * 0.03], [X - 0.06, 1.455, z + e * 0.02]], 0.011);
        hose([[X, 1.19, z + e * 0.022], [X + 0.03, 1.11, z + e * 0.09], [X + 0.1, 1.08, z + e * 0.1], [X + 0.18, 1.15, z + e * 0.06]], 0.009);
      }
      // jig on its post, brown casting and levelling plate below
      const [jx, y] = [JIG[0], JIG[1]];
      cyl("#6b7175", jx, zc, 0.045, 0.19, y - 0.06, "");
      cyl("#3d4347", jx, zc, 0.11, y - 0.06, y - 0.03);
      if (name === "A") cyl("#a9afb3", jx, zc, 0.17, y - 0.03, y - 0.004, "#868d92");
      else {
        for (let i = 0; i < 3; i++) { const [c, s] = [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)]; k.strip("#8d9499", [jx - c * 0.19, zc - s * 0.19], [jx + c * 0.19, zc + s * 0.19], 0.05, y - 0.008 - i * 0.004); }
        const N = far ? 6 : 16, p = (i, r) => [jx + r * Math.cos((i * 2 * Math.PI) / N), y, zc + r * Math.sin((i * 2 * Math.PI) / N)];
        for (let i = 0; i < N; i++) k.quad("#b4babe", [p(i, 0.19), p(i + 1, 0.19), p(i + 1, 0.155), p(i, 0.155)]);
      }
      k.box("#cdc5b0", jx - 0.2, jx + 0.2, 0.1, 0.13, zc - 0.17, zc + 0.17);
      k.box("#5d5348", jx - 0.07, jx + 0.07, 0.13, 0.19, zc - 0.07, zc + 0.07);
      // cream foot: two upright sheets with a slanted edge
      if (!far) for (const z of [zc - 0.12, zc + 0.12]) for (const e of [-0.006, 0.006]) k.quad("#d6cfba", [[jx - 0.17, 0.13, z + e], [jx + 0.18, 0.13, z + e], [jx + 0.18, 0.4, z + e], [jx + 0.06, 0.4, z + e]]);
      if (!far) for (const z of [zc - 0.12, zc + 0.12]) k.quad("#bdb59f", [[jx - 0.17, 0.13, z - 0.006], [jx - 0.17, 0.13, z + 0.006], [jx + 0.06, 0.4, z + 0.006], [jx + 0.06, 0.4, z - 0.006]]);
      if (!far) for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) cyl("#8d9397", jx + u * 0.16, zc + v * 0.13, 0.022, 0, 0.1, "");
    }
    // panels look to who stands at the slide
    const panel = (x, z, w, y0, y1, title) => {
      const m = axes(x, z, "-x");
      solid("#d3d1c6", m, -w / 2, w / 2, y0, y1, -0.13, 0);
      tube("#c9c7bd", x + 0.07, z, 0, y0, 0.03);
      k.box("#c9c7bd", x - 0.03, x + 0.17, 0, 0.014, z - 0.1, z + 0.1);
      if (title) { card(SHEET, m, -0.12, 0.12, y1 - 0.09, y1 - 0.03, 0.003); if (!far) write("#16181b", m, title, 0.03, 0, y1 - 0.074, 0.006, 0.21); }
      const t = y1 - (title ? 0.12 : 0.03);
      card("#22262a", m, -w / 2 + 0.03, w / 2 - 0.03, y0 + 0.13, t, 0.003);
      card(title ? "#3c2f33" : "#d8eef2", m, -w / 2 + 0.05, w / 2 - 0.05, y0 + 0.15, t - 0.02, 0.006);
      if (far) return;
      if (!title) for (let i = 0; i < 9; i++) card(["#3f78d0", "#55c46a", "#e8574a"][(i * 2 + (i > 4 ? 1 : 0)) % 3], m, -0.09 + (i % 3) * 0.065, -0.04 + (i % 3) * 0.065, y0 + 0.17 + Math.floor(i / 3) * 0.045, y0 + 0.2 + Math.floor(i / 3) * 0.045, 0.009);
      for (const [i, c] of ["#1d1f22", "#e07a1c", "#2c9c54", "#1d1f22", RED].entries()) solid(c, m, -0.115 + i * 0.053, -0.085 + i * 0.053, y0 + 0.05, y0 + 0.08, 0, 0.018, "FLRTD");
    };
    panel(153.02, -20.75, 0.31, 1.2, 1.54);
    panel(153.1, -21.69, 0.34, 1.28, 1.86, "SPOT WELDER");
    // green tote full of rings on a frame between the welders
    const [rx, rz] = [152.8, -21.68];
    const [l, r, t, u] = [rx - 0.25, rx + 0.2, rz - 0.135, rz + 0.135];
    for (const x of [l, r]) for (const z of [t, u]) { pipe([x, 0, z], [x, 0.575, z]); for (const y of [0.26, 0.54]) joint(x, y, z); }
    for (const y of [0.26, 0.54]) { for (const z of [t, u]) pipe([l, y, z], [r, y, z]); if (!far) for (const x of [l, r]) pipe([x, y, t], [x, y, u]); }
    P.stack(rx, rz, 0.58, 1, { w: 0.56, d: 0.32, h: 0.2, tags: false, green: true });
    hoops(far ? 2 : 10, far ? 0.3 : 0.045, 0.145, (a, up, w) => [rx - 0.22 + w, 0.79 + up, rz + a]);
    // two-hand buttons in front of the jigs, lower than the way of the parts: yellow post at A, cream one at B
    for (const [z, c, foot] of [[JIG[2] + 0.06, "#d9a11c", "#a8843a"], [-22.18, "#d3cdb8", "#c4bda6"]]) {
      const x = 152.6;
      k.box(foot, x - 0.1, x + 0.1, 0, 0.014, z - 0.1, z + 0.1);
      k.box(c, x - 0.03, x + 0.03, 0.014, 0.7, z - 0.035, z + 0.035);
      k.box("#c9c8bf", x - 0.05, x + 0.05, 0.7, 0.78, z - 0.12, z + 0.12);
      if (far) continue;
      for (const e of [-1, 1]) { const q = axes(x, z + e * 0.036, e > 0 ? "+z" : "-z"); P.face(c, q, [[-0.028, 0.014, 0], [0.09 * e, 0.014, 0.004], [-0.028, 0.16, 0]]); }
      for (const [e, b, h] of [[-0.085, "#1fa356", 0.014], [0.085, "#1fa356", 0.014], [0, RED, 0.026]]) { cyl("#22262a", x, z + e, 0.019, 0.78, 0.786); cyl(b, x, z + e, 0.015, 0.786, 0.786 + h); }
      k.wire("#22262a", [x + 0.05, 0.73, z], [x + 0.14, 0.3, z], 0.006);
      k.wire("#22262a", [x + 0.14, 0.3, z], [JIG[0] - 0.16, 0.175, z], 0.006);
    }
    // control cabinets of both welders with their blue labels, clear of the posts of the panels
    for (const [x, z, w, d, y0, y1, name] of [[153.25, -20.65, 0.27, 0.28, 0.32, 1.14, "SW-340-59"], [153.42, -21.69, 0.28, 0.42, 0.06, 1.27, "SW-340-60"]]) {
      const m = axes(x, z, "-x");
      solid("#cfcbb8", m, -w / 2, w / 2, y0, y1, -d, 0);
      for (const a of [-1, 1]) for (const b of [0.03, d - 0.03]) k.box("#6b7175", x + b - 0.015, x + b + 0.015, 0, y0, z + a * (w / 2 - 0.03) - 0.015, z + a * (w / 2 - 0.03) + 0.015);
      card("#9fdcec", m, -0.045, 0.13, y1 - 0.2, y1 - 0.09, 0.004);
      if (far) continue;
      write("#16181b", m, name, 0.03, 0.043, y1 - 0.145, 0.007, 0.155);
      for (const q of [0.162, 0.178]) card("#5f7f8c", m, -0.03, 0.08, y1 - q, y1 - q + 0.006, 0.007);
      card("#a5a291", m, 0.1, 0.112, y0 + 0.3, y0 + 0.42, 0.004);
    }
    // grey cabinet at the fence, wine red tote with rings under the rack
    const e = axes(154.38, -22.06, "-x");
    solid("#c8c9c2", e, -0.28, 0.28, 0.06, 1.75, -0.5, 0, "FKLRT");
    card("#9ea39f", e, 0.2, 0.22, 0.8, 1, 0.004);
    card(YELLOW, e, -0.06, 0.04, 1.4, 1.5, 0.004);
    k.box("#5f1720", 151.4, 151.9, 0, 0.2, -20.2, -19.5);
    k.quad("#2a1013", [[151.42, 0.203, -19.52], [151.88, 0.203, -19.52], [151.88, 0.203, -20.18], [151.42, 0.203, -20.18]]);
    if (!far) for (let i = 0; i < 3; i++) disc([151.6 + i * 0.05, 0.21 + i * 0.016, -19.72 - i * 0.13], 0.15);
  }

  /** inside of the bend: grey shelf with black totes and the board SAMPLE PARTS on its side to the front of the press */
  function shelf() {
    const [x0, x1, z0, z1] = [152.72, 153.32, -18.5, -18.08];
    for (const x of [x0 + 0.02, x1 - 0.02]) for (const z of [z0 + 0.02, z1 - 0.02]) tube("#78858a", x, z, 0, 1.1, 0.018);
    for (const y of [0.3, 0.72, 1.08]) k.box("#8a979c", x0, x1, y, y + 0.025, z0, z1);
    for (const y of [0.326, 0.746]) P.stack((x0 + x1) / 2, (z0 + z1) / 2, y, 1, { w: 0.54, d: 0.36, h: 0.2, tags: false });
    const m = axes(x0 - 0.01, (z0 + z1) / 2, "-x");
    solid(BLUE, m, -0.22, 0.22, 1.02, 1.36, -0.012, 0.004);
    card(YELLOW, m, -0.16, 0.16, 1.295, 1.34, 0.008);
    if (!far) write("#16181b", m, "SAMPLE PARTS", 0.028, 0, 1.306, 0.011, 0.29);
    for (const [u, c] of [[-0.1, "#7fd0a0"], [0.1, "#d86a6a"]]) { card(c, m, u - 0.08, u + 0.08, 1.06, 1.26, 0.008); card(BLUE, m, u - 0.07, u + 0.07, 1.07, 1.25, 0.011); if (!far) card("#4b5156", m, u - 0.035, u + 0.035, 1.11, 1.2, 0.014); }
  }

  /** trolley with the blue board at the end of the line */
  function cart() {
    const [x, z] = [155.42, -17.72];
    for (const u of [-0.25, 0.25]) for (const w of [-0.17, 0.17]) { tube("#545c60", x + u, z + w, 0.1, w < 0 ? 1.42 : 0.9, 0.013); k.box(TYRE, x + u - 0.02, x + u + 0.02, 0, 0.1, z + w - 0.045, z + w + 0.045); }
    for (const y of [0.25, 0.86]) k.box("#3a4145", x - 0.27, x + 0.27, y, y + 0.02, z - 0.19, z + 0.19);
    P.stack(x, z + 0.01, 0.881, 1, { w: 0.48, d: 0.3, h: 0.14, tags: false });
    const m = front(x, z - 0.155);
    solid(BLUE, m, -0.24, 0.24, 1.08, 1.62, -0.012, 0.004);
    for (const [u, y, n] of [[-0.21, 1.36, 1], [0.01, 1.36, 2], [-0.21, 1.11, 0], [0.01, 1.11, 1]]) paper(m, u, u + 0.2, y, y + 0.23, 0.008, n);
  }

  /** white board with the red grid on a pipe stand, looks to the aisle */
  function bigBoard() {
    const m = front(157.15, -16.35);
    for (const u of [-0.55, 0.55]) { pipe(m(u, 0.03, 0), m(u, 1.98, 0)); pipe(m(u, 0.03, -0.25), m(u, 0.03, 0.25)); for (const y of [0.03, 0.75, 1.98]) joint(...m(u, y, 0)); }
    for (const y of [0.75, 1.98]) pipe(m(-0.55, y, 0), m(0.55, y, 0));
    solid("#c3c8ca", m, -0.6, 0.6, 1.08, 1.92, 0.022, 0.036);
    card("#f6f7f5", m, -0.58, 0.58, 1.1, 1.9, 0.04);
    solid(BLUE, m, -0.5, 0.5, 0.8, 1.04, 0.022, 0.03);
    card("#e6dc6a", m, -0.46, 0, 0.81, 1.03, 0.034);
    card("#9ec6e6", m, 0.03, 0.46, 0.81, 1.03, 0.034);
    if (far) return;
    for (let i = 0; i <= 12; i++) card("#c8394a", m, -0.5 + i * 0.087, -0.495 + i * 0.087, 1.13, 1.84, 0.044);
    for (let i = 0; i <= 10; i++) card("#c8394a", m, -0.5, 0.549, 1.13 + i * 0.07, 1.135 + i * 0.07, 0.047);
    for (let i = 0; i < 8; i++) card(["#e0574a", "#58a868", "#e8c94a", "#5a8fd0"][i % 4], m, -0.565, -0.51, 1.14 + i * 0.087, 1.2 + i * 0.087, 0.044);
    for (let i = 0; i < 10; i++) card("#44597a", m, -0.48 + i * 0.087, -0.45 + i * 0.087, 1.58 + (i % 3) * 0.07, 1.595 + (i % 3) * 0.07, 0.044);
  }

  // yellow corners on the floor: places of the stand and of the bin
  if (!far) for (const [x0, x1, z0, z1] of [[151.48, 152.42, -16.64, -15.94], [154.58, 156.12, -17.18, -16.12]])
    for (const [x, u] of [[x0, 1], [x1, -1]]) for (const [z, w] of [[z0, 1], [z1, -1]]) {
      const [a, c] = [(p, t) => [x + u * p, 0.031, z + w * t], "#e8d32c"];
      k.quad(c, [a(0, 0), a(0.12, 0), a(0.12, 0.045), a(0, 0.045)]);
      k.quad(c, [a(0, 0.045), a(0.045, 0.045), a(0.045, 0.12), a(0, 0.12)]);
    }
  return k.out("area_F6_zone_m", true);
}
