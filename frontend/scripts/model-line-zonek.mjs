// Front of ZONE K (F6): new fence behind PM-110-03, rack the parts come out on, final check station along the press, from นนท์'s photos and video (2026-12-17) · used by model-line-edits.mjs
//   Plant metres after the widening of the main aisle. One sees it from the aisle (+Z): left = low x. PM-110-03 stands on x 139.99..141.88, z -18.9..-16.7 and is part of the fence line.
//   The arm of RB-340-101 reaches north to z -18.5 (x 138.6..139.6) and -18.99 (x 140): nothing of ours stands in there.
import fs from "node:fs";
import { kit } from "./model-line-edits.mjs";
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";
import { bag, disc, fan, lamp, nbt, table, tray, wheel } from "./model-line-zonekm.mjs";

/** old fence of the front and of both sides north of the new line: every loose part of node "fences" inside goes, 37 in all (9 of them mesh sheets) · [x0, x1, z0, z1] */
export const DROP_K = { n: 37, boxes: [[136.95, 143.43, -18.96, -16.2], [143.4, 143.5, -18.58, -16.2]] };

const { way: WAY, row: ROW } = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8")).find((z) => z.zone === "K");
const [SX, FROM, TO] = [WAY[0][0], WAY[0].slice(1), WAY[1].slice(1)];
const [PART, HALF] = [0.19, 0.215]; // half a part with a little air, half the bed
const [FENCE, EAST] = [-18.25, -18.6]; // z of the new fence west of the press / east of it, on the post that stands there
const GATE = [137.76, 138.44]; // posts of the opening for the rack
if (WAY.length !== 2 || WAY[1][0] !== SX || SX - HALF - 0.05 < GATE[0] + 0.03 || SX + HALF + 0.05 > GATE[1] - 0.03 || TO[1] + PART > -17.1 || FROM[1] - PART < -20 || ROW * 0.37 > TO[1] - FENCE + 0.4) throw new Error("ZONE K: the way of the parts (zoneOut.json) does not fit the gate or the station");

const [STEEL, DARK, BLACK, WHITE, PAPER, INK] = ["#6f777a", "#3f4548", "#1d1f22", "#f4f5f2", "#e8eef2", "#26282c"];
const [YELLOW, AMBER, RED, WINE, GREEN, FRAME, BLUE] = ["#f3cf1d", "#e08a12", "#8e1f28", "#641820", "#1f7a5a", "#e4bd00", "#1f72c9"];

/** what can be moved in LAYOUT (model-line-move.mjs) · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-K-ANDON", name: "ANDON POLE PM-110-03", th: "เสาไฟสัญญาณ PM-110-03", box: [139, 139.4, -18.235, -17.9] },
  { id: "FX-K-FENCE-W", name: "FENCE WEST OF THE PRESS", th: "รั้วตาข่าย + บอร์ด หน้าหุ่นยนต์", box: [137, 140, -19.02, -18.195], kind: "fence" },
  { id: "FX-K-FENCE-E", name: "FENCE EAST OF THE PRESS", th: "รั้วตาข่าย ข้างเครื่อง", box: [141.85, 143.5, -18.68, -18.52], kind: "fence" },
  { id: "FX-K-TOTE-RACK", name: "TOTE RACK", th: "ชั้นวางกล่องดำ", box: [137.07, 137.76, -18.235, -17.67] },
  { id: "FX-K-EXIT-RACK", name: "EXIT RACK", th: "รางชิ้นงานออก", box: [137.8, 138.41, -20, -17.1] },
  { id: "FX-K-RED-BIN", name: "RED BIN", th: "ถังแดง", box: [137.1, 137.74, -17.69, -17.36] },
  { id: "FX-K-NC-CART", name: "NC CART", th: "รถเข็นงาน NC", box: [137.08, 137.78, -17.35, -16.71] },
  { id: "FX-K-FAN-TROLLEY", name: "FAN TROLLEY", th: "รถเข็นพัดลม", box: [136.85, 137.85, -16.68, -15.9] },
  { id: "FX-K-TOTE-DOLLY", name: "TOTE DOLLY", th: "กล่องบนล้อเลื่อน", box: [139.22, 139.94, -18.2, -17.68] },
  { id: "FX-K-LAMP-1", name: "STATION LAMP", th: "โคมไฟเหนือโต๊ะ", box: [138.85, 140.12, -16.25, -15.85], y: [1.7, 2.06] },
  { id: "FX-K-FAN-1", name: "STATION FAN", th: "พัดลมเหนือโต๊ะ", box: [138.68, 139.28, -16.3, -15.82], y: [2.03, 2.6] },
  { id: "FX-K-LONG-TABLE", name: "ROLLER TABLE", th: "โต๊ะลูกกลิ้งยาว", box: [139.025, 141.08, -16.5, -15.6], y: [0, 1.02] },
  { id: "FX-K-FAN-POST", name: "BIG FAN POST", th: "เสาพัดลมใหญ่", box: [137.6, 138.52, -15.95, -15.2], not: (p) => p.lo[2] > -15.4 },
  { id: "FX-K-STATION", name: "SMALL TABLE + BOARD", th: "โต๊ะเล็ก กล่องแดง + บอร์ด", box: [137.65, 139.2, -16.5, -15.2], not: (p) => p.hi[0] < 138.22 && p.hi[1] > 0.05 },
  { id: "FX-K-LAMP-2", name: "BOARD LAMP", th: "โคมไฟบอร์ดเหลือง", box: [140.8, 142.2, -16.5, -16.28], y: [1.88, 2.06] },
  { id: "FX-K-FINAL-CHECK", name: "FINAL CHECK BOARD", th: "บอร์ด FINAL CHECK PACKING", box: [140.85, 142.1, -16.6, -16.48] },
  { id: "FX-K-SHELF-TABLE", name: "PACKING TABLE", th: "โต๊ะแพ็คงาน", box: [140.8, 142.02, -16.47, -15.3] },
  { id: "FX-K-BAGS", name: "WHITE SACKS", th: "ถุงขาว", box: [142.02, 142.78, -16.7, -15.9] },
  { id: "FX-K-NBT-136", name: "NBT PALLET 136", th: "พาเลทเหล็ก NBT (เปล่า)", box: [141.75, 143.35, -15.65, -14.45], kind: "nbt", decks: [0.27] },
  { id: "FX-K-CARRIER", name: "STEEL CARRIER", th: "ฐานเหล็กวางงาน", box: [136.85, 138.5, -15.45, -14.1] },
  { id: "FX-K-CABINET", name: "GREY CABINET", th: "ตู้ไฟสีเทา", box: [142.15, 142.78, -18.35, -17.74] },
];

export function zoneK(far) {
  const k = kit();
  const P = props(k, far);
  fence(k, far, P);
  rack(k, far, P);
  atFence(k, far, P);
  station(k, far, P);
  aisleSide(k, far, P);
  return k.out("area_F6_zone_k", true);
}

/** plant axes, for what looks to the aisle */
const g = (x, y, z) => [x, y, z];

/** same yellow frames and mesh as fences() of model-line-edits.mjs */
function fence(k, far) {
  const post = (x, z) => k.box(FRAME, x - 0.03, x + 0.03, 0, 2, z - 0.03, z + 0.03);
  const pane = ([x0, z0], [x1, z1], low = 0.15) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    const [ux, uz] = [(x1 - x0) / l, (z1 - z0) / l];
    const at = (t, y) => [x0 + ux * t, y, z0 + uz * t];
    const [a, b] = [0.03, l - 0.03]; // between the posts
    const bar = (y) => { const [p, q] = [at(a, y), at(b, y)]; k.box(FRAME, Math.min(p[0], q[0]) - Math.abs(uz) * 0.015, Math.max(p[0], q[0]) + Math.abs(uz) * 0.015, y - 0.015, y + 0.015, Math.min(p[2], q[2]) - Math.abs(ux) * 0.015, Math.max(p[2], q[2]) + Math.abs(ux) * 0.015); };
    for (const y of [low + 0.015, 1.985]) bar(y);
    if (low < 0.5) bar(1.02);
    const [px, py, r] = far ? [0.3, 0.45, 0.012] : [0.1, 0.15, 0.007];
    const n = Math.max(1, Math.round((b - a) / px)), m = Math.max(1, Math.round((1.97 - low) / py));
    for (let i = 1; i < n; i++) { const t = a + ((b - a) * i) / n; k.wire("eq_mesh", at(t, low + 0.02), at(t, 1.98), r); }
    for (let i = 1; i < m; i++) { const y = low + 0.03 + ((1.94 - low) * i) / m; k.wire("eq_mesh", at(a, y), at(b, y), r); }
  };
  const [W, E, PRESS] = [137.05, 143.45, [139.95, 141.93]];
  for (const x of [W, ...GATE, PRESS[0]]) post(x, FENCE);
  post(PRESS[1], EAST);
  pane([W, -18.98], [W, FENCE]);
  pane([W, FENCE], [GATE[0], FENCE]);
  pane([GATE[0], FENCE], [GATE[1], FENCE], 1.36); // over the rack
  pane([GATE[1], FENCE], [PRESS[0], FENCE]);
  pane([PRESS[1], EAST], [E, EAST]);
}

const slope = (FROM[0] - TO[0]) / (TO[1] - FROM[1]);
const under = (z) => TO[0] + (TO[1] - z) * slope; // underside of the parts
/** cream rack: rails that fall to the front, stop at the end */
function rack(k, far, P) {
  const [za, zb, x] = [FROM[1] - PART - 0.03, TO[1] + PART, SX];
  const [x0, x1] = [x - HALF, x + HALF];
  for (const u of far ? [-0.1, 0.1] : [-0.15, -0.05, 0.05, 0.15]) {
    const [w, y] = [far ? 0.05 : 0.014, (z) => under(z) - 0.003];
    k.quad("#efe8d2", [[x + u - w, y(za), za], [x + u - w, y(zb), zb], [x + u + w, y(zb), zb], [x + u + w, y(za), za]]);
    if (!far) for (const e of [-w, w]) k.quad("#cfc7ab", [[x + u + e, y(za), za], [x + u + e, y(zb), zb], [x + u + e, y(zb) - 0.025, zb], [x + u + e, y(za) - 0.025, za]]);
  }
  const front = FENCE + 0.06;
  for (const a of [x0, x1]) {
    P.pipe([a, under(za) + 0.005, za], [a, under(zb) + 0.005, zb + 0.015]);
    if (!far) P.pipe([a, under(front) + 0.09, front], [a, under(zb) + 0.09, zb + 0.015]);
    for (const z of [za, front, zb + 0.015]) {
      const up = z > FENCE ? 0.09 : 0;
      P.pipe([a, 0, z], [a, under(z) + up, z]);
      P.joint(a, under(z), z);
      if (up) { P.joint(a, under(z) + up, z); P.joint(a, 0.22, z); }
    }
    if (!far) P.pipe([a, 0.22, front], [a, 0.22, zb + 0.015]);
  }
  for (const z of [za, front, zb + 0.015]) P.pipe([x0, under(z) - 0.045, z], [x1, under(z) - 0.045, z]);
  P.pipe([x0, under(zb) + 0.035, zb + 0.015], [x1, under(zb) + 0.035, zb + 0.015]); // stop
  if (!far) for (const z of [front, zb + 0.015]) P.pipe([x0, 0.22, z], [x1, 0.22, z]);
}

/** paper with a few printed lines */
function sheet(k, far, P, x0, x1, y0, y1, z, c = PAPER) {
  P.card(c, g, x0, x1, y0, y1, z);
  if (!far) for (let i = 1; i < 6; i++) P.card(i === 1 ? STEEL : "#a8b3ba", g, x0 + 0.02, x1 - (i % 2 ? 0.02 : 0.06), y1 - (i * (y1 - y0)) / 6.4 - 0.007, y1 - (i * (y1 - y0)) / 6.4, z + 0.004);
}

/** open box of sheet steel */
const open4 = (k, c, [x0, x1, y0, y1, z0, z1], t = 0.02) => [[x0, x1, z0, z0 + t], [x0, x1, z1 - t, z1], [x0, x0 + t, z0 + t, z1 - t], [x1 - t, x1, z0 + t, z1 - t]].forEach(([a, b, e, f]) => k.box(c, a, b, y0, y1, e, f));

/** in front of the new fence, from the corner to the aisle: totes on a pipe rack, red bin, NC cart, trolley with two fans · right of the rack: totes on a dolly, andon pole */
function atFence(k, far, P) {
  const zf = FENCE + 0.045;
  const [r0, r1, s0, s1] = [137.12, 137.7, -18.18, -17.72];
  for (const x of [r0, r1]) for (const z of [s0, s1]) P.pipe([x, 0, z], [x, 0.62, z]);
  for (const y of far ? [0.56] : [0.16, 0.56]) {
    for (const z of [s0, s1]) P.pipe([r0, y, z], [r1, y, z]);
    for (const x of [r0, r1]) { P.pipe([x, y, s0], [x, y, s1]); for (const z of [s0, s1]) P.joint(x, y, z); }
  }
  P.stack((r0 + r1) / 2, (s0 + s1) / 2, 0.58, 8, { h: 0.14, w: 0.52, d: 0.4, face: "+z", along: "x", names: ["CHR-TC", "CHR-STM", "CHR-STM", "CHR-TMAP", "CHR-STM", "CHR-TMAP", "CHR-STM", "CHR-TMAP"] });
  const red = [137.16, 137.68, 0.2, 0.62, -17.66, -17.38];
  open4(k, RED, red);
  k.box(far ? "#4a1015" : WINE, 137.18, 137.66, 0.2, far ? 0.56 : 0.24, -17.64, -17.4);
  for (const x of [137.16, 137.65]) for (const z of [-17.66, -17.41]) k.box(DARK, x, x + 0.03, 0, 0.2, z, z + 0.03);
  // orange steel cart with the NC label
  {
    const [x0, x1, z0, z1, t] = [137.14, 137.72, -17.31, -16.75, 0.02];
    open4(k, AMBER, [x0, x1, 0.2, 0.74, z0, z1]);
    k.box(far ? "#6b2a18" : "#a33a22", x0 + t, x1 - t, 0.2, far ? 0.68 : 0.24, z0 + t, z1 - t);
    k.box("#c47508", x0 - 0.01, x1 + 0.01, 0.14, 0.2, z0 - 0.01, z1 + 0.01);
    if (!far) {
      for (const [a, b, e, f] of [[x0 - 0.015, x1 + 0.015, z0 - 0.015, z0 + t], [x0 - 0.015, x1 + 0.015, z1 - t, z1 + 0.015], [x0 - 0.015, x0 + t, z0 + t, z1 - t], [x1 - t, x1 + 0.015, z0 + t, z1 - t]]) k.box("#c47508", a, b, 0.74, 0.76, e, f);
      for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [z0 + 0.08, z1 - 0.08]) { wheel(k, x, z, 0.06); k.box(DARK, x - 0.03, x + 0.03, 0.12, 0.14, z - 0.03, z + 0.03); }
      for (const [x, z] of [[137.36, -17.1], [137.5, -16.95]]) disc(k, far, P, x, 0.27 + (x - 137.36) * 0.3, z, "up", { r: 0.17 });
    }
    for (const dir of ["+z", "-x"]) { // seen from the aisle and from the lane
      const m = P.axes((x0 + x1) / 2, (z0 + z1) / 2, dir, 0), w = (dir === "+z" ? z1 - z0 : x1 - x0) / 2;
      P.card(YELLOW, m, -0.1, 0.1, 0.52, 0.64, w + 0.006);
      if (!far) P.write(BLACK, m, "NC", 0.075, 0, 0.543, w + 0.01, 0.15);
    }
  }
  // green trolley: frame with one fan low, a tall one on top
  const [x, z] = [137.4, -16.3];
  for (const u of [-0.25, 0.25]) k.box(GREEN, x - 0.36, x + 0.36, 0.14, 0.18, z + u - 0.02, z + u + 0.02);
  for (const u of [-0.34, 0, 0.34]) k.box(GREEN, x + u - 0.02, x + u + 0.02, u ? 0.14 : 0.18, u ? 0.18 : 0.22, z - 0.23, z + 0.23);
  for (const u of [-0.25, 0.25]) k.box(GREEN, x - 0.02, x + 0.02, 0.18, 1.6, z + u - 0.02, z + u + 0.02);
  for (const y of far ? [1.56] : [0.7, 1.56]) k.box(GREEN, x - 0.02, x + 0.02, y, y + 0.04, z - 0.23, z + 0.23);
  k.box(GREEN, x - 0.02, x + 0.02, 1.6, 2.1, z - 0.02, z + 0.02);
  fan(k, far, P, x + 0.02, 1.12, z, "+x", 0.18, 0, STEEL);
  fan(k, far, P, x, 2.44, z, "+x", 0.31, 0.4);
  if (!far) for (const a of [-0.28, 0.28]) for (const b of [-0.25, 0.25]) wheel(k, x + a, z + b, 0.065);

  // board with the red grid over the opening, name plate of PM-200-15 behind the corner
  const [b0, b1, y0, y1] = [137.8, 138.62, 1.34, 2.02];
  P.solid("#dfe3e6", g, b0, b1, y0, y1, zf - 0.012, zf + 0.006, "FKLRTD");
  if (far) P.card("#e3b6bd", g, b0 + 0.03, b1 - 0.03, y0 + 0.03, y1 - 0.08, zf + 0.012);
  else {
    P.card("#fbf6f6", g, b0 + 0.012, b1 - 0.012, y0 + 0.012, y1 - 0.012, zf + 0.01);
    const [l, t] = [y0 + 0.03, y1 - 0.06];
    for (let i = 0; i <= 12; i++) { const q = b0 + 0.04 + (i * (b1 - b0 - 0.07)) / 12; P.card("#c8323c", g, q - 0.002, q + 0.002, l, t, zf + 0.014); }
    for (let i = 0; i <= 11; i++) { const y = l + ((t - l) * i) / 11; P.card("#c8323c", g, b0 + 0.04, b1 - 0.03, y - 0.002, y + 0.002, zf + 0.018); }
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 5) % 3) { const q = b0 + 0.055 + (i * (b1 - b0 - 0.07)) / 12; P.card("#d2545c", g, q, q + 0.035, t - 0.04 - j * 0.053, t - 0.03 - j * 0.053, zf + 0.018); }
  }
  P.solid("#2a62a8", g, 137.12, 137.6, 1.84, 1.97, zf - 0.012, zf, "FKLRTD");
  P.card(WHITE, g, 137.135, 137.585, 1.855, 1.955, zf + 0.004);
  if (!far) P.write("#1c3f86", g, "PM-200-15", 0.06, 137.36, 1.878, zf + 0.008, 0.4);

  // black tray with a blue bottom under the rack
  tray(k, far, SX, 0.003, -17.5, 0.36, 0.46, 0.14, BLACK, "#2d6fc0");

  // totes on a green dolly between the rack and the press: in the photo behind the fence, but the arm swings there · four high, PLAY carries the parts over them at y 0.98
  const [dx, dz] = [139.58, -17.96];
  k.box(GREEN, dx - 0.28, dx + 0.28, 0.12, 0.16, dz - 0.21, dz + 0.21);
  if (!far) for (const a of [-0.22, 0.22]) for (const b of [-0.15, 0.15]) wheel(k, dx + a, dz + b, 0.055);
  P.stack(dx, dz, 0.165, 4, { h: 0.14, w: 0.52, d: 0.38, face: "+z", along: "x", names: ["CHR-STM", "", "CHR-TMAP", "CHR-STM"] });
  // andon pole, sign with the name of the press
  const [ax, az] = [139.2, zf + 0.01];
  P.pipe([ax, 0, az], [ax, 2.72, az], 0.016, "#8d9497");
  ["#1f8a55", "#e0b81c", "#cf2a2a"].forEach((c, i) => P.pipe([ax, 2.72 + i * 0.09, az], [ax, 2.8 + i * 0.09, az], 0.032, c));
  k.box("#1f62b8", ax - 0.17, ax + 0.17, 2.32, 2.62, az + 0.02, az + 0.2);
  if (!far) for (const dir of ["+z", "-x"]) {
    const [m, w] = [P.axes(ax, az + 0.11, dir, 0), dir === "+z" ? 0.09 : 0.17];
    const half = dir === "+z" ? 0.165 : 0.085;
    ["#e9d43a", "#cf2a2a", "#2f9e5a"].forEach((c, i) => P.card(c, m, -half, half, 2.325 + i * 0.06, 2.38 + i * 0.06, w + 0.004));
    P.write(WHITE, m, "PM-110-03", 0.05, 0, 2.54, w + 0.005, half * 1.8);
  }
}

const ZS = -16.1; // middle of the table row, right at the press
/** along the press: frame with boards + small table with the red box, long table with rollers (PLAY lays the parts on it), shelf table with the yellow board */
function station(k, far, P) {
  const [z0, z1] = [ZS - 0.32, ZS + 0.32];
  // 1 small table, dark red box that slopes to the aisle
  const [a0, a1] = [138.38, 139.0];
  table(k, far, a0, a1, z0, z1, 0.9, [0.2]);
  const prof = [[0.8, z0 + 0.1], [0.64, z1 - 0.02], [0.6, z1 + 0.4], [0.3, z1 + 0.4], [0.3, z1 - 0.02], [0.66, z0 + 0.1]];
  const at = (i, s) => [s ? a1 - 0.07 : a0 + 0.07, ...prof[i]];
  for (let i = 0; i < 5; i++) k.quad(i === 2 ? "#7a1b23" : i === 1 ? WINE : RED, [at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1)]);
  for (const s of [0, 1]) { k.quad(WINE, [at(1, s), at(2, s), at(3, s), at(4, s)]); k.quad(WINE, [at(0, s), at(1, s), at(4, s), at(5, s)]); }
  if (!far) {
    k.box("#4d3f58", a0 + 0.12, a1 - 0.16, 0.903, 0.93, z0 + 0.1, z1 - 0.12); // cloth
    k.box("#2f3a55", a0 + 0.08, a0 + 0.4, 0.203, 0.3, ZS - 0.16, ZS + 0.12); // clothes and a flask on the shelf
    k.box("#8b8f96", a0 + 0.12, a0 + 0.34, 0.3, 0.35, ZS - 0.1, ZS + 0.08);
    P.pipe([a1 - 0.16, 0.2, ZS], [a1 - 0.16, 0.42, ZS], 0.04, BLACK);
  }
  // grey frame: white board above, papers below, sockets and cable down its left post
  const zf = z1 + 0.03;
  for (const x of [a0 - 0.03, a1 - 0.005]) k.box(DARK, x, x + 0.035, 0, 2.04, zf - 0.018, zf + 0.017);
  k.box(DARK, a0, a1, 2.005, 2.04, zf - 0.015, zf + 0.015);
  k.box("#cdd5dc", a0 + 0.01, a1 - 0.008, 1.58, 1.99, zf - 0.01, zf + 0.01);
  k.box(STEEL, a0 + 0.01, a1 - 0.008, 1.13, 1.53, zf - 0.01, zf + 0.01);
  sheet(k, far, P, a0 + 0.09, a0 + 0.46, 1.2, 1.46, zf + 0.015);
  if (!far) {
    for (const y of [1.7, 1.77, 1.84]) P.card("#9fb0bf", g, a0 + 0.06, a1 - 0.12, y, y + 0.006, zf + 0.014);
    for (const y of [1.2, 1.4]) { k.box(WHITE, a0 - 0.1, a0 - 0.032, y, y + 0.12, zf - 0.02, zf + 0.03); k.box(BLACK, a0 - 0.085, a0 - 0.05, y + 0.03, y + 0.08, zf + 0.03, zf + 0.034); }
    cable(k, BLACK, [[a0 - 0.065, 1.2, zf + 0.01], [a0 - 0.1, 0.7, zf + 0.03], [a0 - 0.05, 0.1, zf + 0.02], [138.2, 0.02, -15.3], [137.7, 0.02, -15.25], [137.1, 0.02, -15.5], [137.0, 0.02, -15.9], [137.38, 0.14, -16.06]], 0.011);
  }
  // paper box and pen holder on the post
  k.box(YELLOW, a1 + 0.035, a1 + 0.15, 1.36, 1.6, zf - 0.06, zf + 0.02);
  if (!far) {
    P.card(WHITE, g, a1 + 0.055, a1 + 0.13, 1.44, 1.54, zf + 0.024);
    k.box("#e0a51c", a1 + 0.035, a1 + 0.12, 1.08, 1.2, zf - 0.04, zf + 0.02);
    ["#2f6fb5", "#b3202c", BLACK].forEach((c, i) => k.box(c, a1 + 0.05 + i * 0.024, a1 + 0.06 + i * 0.024, 1.2, 1.26, zf - 0.02, zf - 0.01));
  }
  // fan on its back, lamp with the blue cover over the gap between the two tables
  fan(k, far, P, a1 - 0.02, 2.3, ZS + 0.1, "+z", 0.22, 0, STEEL);
  lamp(k, far, a1 - 0.12, a1 + 1.0, 1.95, ZS + 0.1);
  k.box(BLUE, a1 - 0.02, a1 + 0.5, 1.72, 1.89, ZS + 0.18, ZS + 0.19);

  // 2 long table: cream frame, rollers along it (top y 0.92), three gauges hang in front
  const [b0, b1, top] = [a1 + 0.09, 141.0, 0.9];
  const [zi, zo] = [z0 + 0.05, z1 - 0.03];
  for (const x of [b0, (b0 + b1) / 2, b1]) for (const z of [zi, zo]) if (!far || x !== (b0 + b1) / 2) { P.pipe([x, 0, z], [x, top, z], 0.017, "#8d9497"); P.joint(x, 0.15, z); }
  for (const z of [zi, zo]) for (const y of far ? [top] : [0.15, 0.66, top]) P.pipe([b0 - 0.05, y, z], [b1 + 0.05, y, z], 0.017, y === top ? undefined : "#8d9497");
  if (!far) for (const x of [b0, b1]) for (const y of [0.15, top]) P.pipe([x, y - 0.004, zi], [x, y - 0.004, zo], 0.017, "#8d9497");
  if (far) k.box("#b9bebf", b0, b1, top - 0.02, top + 0.01, zi + 0.03, zo - 0.03);
  else for (let i = 1; i < 8; i++) { const z = zi + ((zo - zi) * i) / 8; P.pipe([b0 - 0.02, top + 0.005, z], [b1 + 0.02, top + 0.005, z], 0.014, i % 2 ? "#f1f1ec" : "#d5d8d6"); }
  k.box(BLACK, b0 + 0.02, b0 + 1.32, 0.67, 0.86, zo + 0.02, zo + 0.028);
  for (const [u, c, e] of [[0.22, RED, WINE], [0.67, RED, WINE], [1.12, INK, BLACK]]) {
    disc(k, far, P, b0 + u, 0.64, zo + 0.03, "+z", { r: 0.2, color: c, edge: e });
    if (far) continue;
    for (let i = 0; i < 4; i++) { const t = 0.785 + (i * Math.PI) / 2; const [x, y] = [b0 + u + 0.12 * Math.cos(t), 0.64 + 0.12 * Math.sin(t)]; P.card(c === RED ? "#4f1219" : "#4a4e52", g, x - 0.018, x + 0.018, y - 0.018, y + 0.018, zo + 0.058); }
    P.card(WHITE, g, b0 + u - 0.06, b0 + u + 0.06, 0.865, 0.892, zo + 0.032);
  }
  if (!far) P.card("#d8413c", g, b0 + 1.09, b0 + 1.17, 0.66, 0.75, zo + 0.063);
  // white sheet from under the table down to the floor
  const [c0, c1, n] = [b0 + 0.95, b0 + 1.72, far ? 1 : 9];
  const fold = (i, y) => [c0 + ((c1 - c0) * i) / n, y, zo - 0.035 + (far ? 0 : 0.022 * Math.sin(i * 2.4) * (1 - y * 0.6))];
  for (let i = 0; i < n; i++) k.quad(i % 2 ? "#eceeec" : "#dfe2e0", [fold(i, 0.12), fold(i + 1, 0.12), fold(i + 1, 0.64), fold(i, 0.64)]);

  // 3 shelf table: grinder, tray with the CHR-TC name, blue tray
  const [d0, d1] = [141.12, 141.98];
  table(k, far, d0, d1, z0, z1, 0.86, [0.2, 0.53]);
  tray(k, far, d0 + 0.26, 0.535, ZS + 0.02, 0.36, 0.42, 0.14, BLACK);
  tray(k, far, d0 + 0.65, 0.535, ZS + 0.02, 0.34, 0.42, 0.15, "#1c3f95");
  tray(k, far, d0 + 0.36, 0.205, ZS + 0.04, 0.52, 0.4, 0.18, BLACK);
  k.box(BLACK, d1 - 0.26, d1 - 0.08, 0.863, 0.95, ZS - 0.02, ZS + 0.1);
  if (!far) {
    P.write(WHITE, g, "CHR-TC", 0.06, d0 + 0.36, 0.265, ZS + 0.244, 0.3);
    P.pipe([d0 + 0.3, 0.91, ZS + 0.02], [d0 + 0.56, 0.91, ZS - 0.08], 0.032, GREEN); // grinder
    P.pipe([d0 + 0.56, 0.91, ZS - 0.08], [d0 + 0.64, 0.91, ZS - 0.11], 0.045, STEEL);
    disc(k, far, P, d0 + 0.62, 0.866, ZS - 0.1, "up", { r: 0.06, color: DARK, edge: BLACK, deep: 0.02 });
    // air hose: from the table down to the floor and back up to the press
    cable(k, "#d9d6c4", [[d0 + 0.3, 0.91, ZS + 0.02], [d0 + 0.1, 0.89, ZS + 0.1], [d0 - 0.06, 0.89, z1 + 0.04], [d0 - 0.02, 0.6, z1 + 0.12], [d0 - 0.1, 0.25, z1 + 0.16], [d0 - 0.26, 0.04, z1 + 0.18], [d0 - 0.48, 0.04, z1 + 0.14], [d0 - 0.58, 0.25, z1 + 0.06]], 0.011);
    cable(k, "#e9e6da", [[141.98, 1.62, -16.62], [142.25, 1.5, -16.5], [142.5, 1.48, -16.9], [142.72, 1.62, -17.5]], 0.012);
  }
  // yellow board at the side of the press + its lamp
  const [y0, y1, zb] = [1.0, 1.8, z0 - 0.1];
  for (const x of [d0 - 0.12, d1 - 0.07]) k.box(STEEL, x, x + 0.035, 0, 2.02, zb - 0.045, zb - 0.01);
  k.box(YELLOW, d0 - 0.2, d1 + 0.04, y0, y1, zb - 0.008, zb + 0.008);
  lamp(k, far, d0 - 0.22, d1 + 0.12, 1.96, zb + 0.14);
  for (const [r, low, high] of [[0, 1.4, 1.65], [1, 1.04, 1.36]])
    for (let i = 0; i < (far ? 1 : 3); i++) {
      const x = d0 - 0.16 + i * 0.335;
      P.card(PAPER, g, x, x + (far ? 0.98 : 0.31), low, high, zb + 0.013);
      if (far) continue;
      P.card(r ? "#54606a" : "#7c8a94", g, x + 0.04, x + 0.14, high - 0.15, high - 0.04, zb + 0.017);
      P.card(i === 1 ? "#c46a5a" : "#8fb0c4", g, x + 0.17, x + 0.27, high - 0.15, high - 0.04, zb + 0.017);
      for (const y of [0.03, 0.055, 0.08]) P.card("#a8b3ba", g, x + 0.03, x + 0.28, low + y, low + y + 0.01, zb + 0.017);
    }
  if (!far) for (const t of letters("FINAL CHECK PACKING", 0.065, 0.95)) k.tri("#6d5a0a", t.map(([u, v]) => [(d0 + d1) / 2 - 0.08 + u, 1.695 + v, zb + 0.013]));
  // white sacks right of it
  for (const [x, z, h, w] of [[142.2, -16.15, 0.6, 0.15], [142.36, -16.45, 0.5, 0.16], [142.55, -16.15, 0.36, 0.15]]) bag(k, far, x, z, w, h);
}

/** polyline of a hose */
const cable = (k, c, pts, r) => pts.slice(1).forEach((p, i) => k.wire(c, pts[i], p, r));

/** dark steel carrier left of the fan post, turned a little: frame on four bell feet, plate with folded-up edges on it · 1.2 m stay free to the rack of ZONE J */
function carrier(k, far, P) {
  const [a, b, c, s] = [0.62, 0.35, Math.cos(0.42), Math.sin(0.42)];
  const m = (u, y, v) => [137.66 + u * c + v * s, y, -14.8 - u * s + v * c];
  const [SIDE, TOP, EDGE] = ["#26352f", "#4d544f", "#34463e"];
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const [u, v] = [i * (a - 0.07), j * (b - 0.06)];
    P.solid(SIDE, m, u - 0.035, u + 0.035, far ? 0 : 0.07, 0.3, v - 0.035, v + 0.035, "FKLR");
    if (far) continue;
    const ring = (q, y) => [[u - q, y, v + q], [u + q, y, v + q], [u + q, y, v - q], [u - q, y, v - q]];
    const [low, high] = [ring(0.075, 0.01), ring(0.036, 0.08)];
    for (let n = 0; n < 4; n++) P.face(SIDE, m, [low[n], low[(n + 1) % 4], high[(n + 1) % 4], high[n]]);
  }
  P.solid(SIDE, m, -a, a, 0.12, 0.2, -b, b);
  P.solid(EDGE, m, -a - 0.02, a + 0.02, 0.3, 0.35, -b - 0.02, b + 0.02);
  P.flat(TOP, m, -a, a, 0.353, -b, b);
  // edges: high at the back and the right, low in front and at the left
  for (const [u0, u1, v0, v1, h] of [[-a - 0.02, a + 0.02, -b - 0.02, -b, 0.41], [a, a + 0.02, -b, b + 0.02, 0.41], [-a - 0.02, a, b, b + 0.02, 0.37], [-a - 0.02, -a, -b, b, 0.37]]) P.solid(EDGE, m, u0, u1, 0.35, h, v0, v1, "FKLRT");
  if (far) return;
  for (const [u, v, w] of [[-0.3, 0.1, 0.5], [0.1, -0.12, 0.35], [0.2, 0.2, 0.3]]) P.flat("#69706a", m, u - w / 2, u + w / 2, 0.357, v - 0.02, v + 0.02); // worn bright
}

/** post with the big fan, carrier beside it, blue bin for the rings, cabinets at the column */
function aisleSide(k, far, P) {
  const [x, z] = [138.06, -15.62];
  k.box(STEEL, x - 0.035, x + 0.035, 0.012, 2.75, z - 0.035, z + 0.035);
  k.box(STEEL, x - 0.11, x + 0.11, 0, 0.012, z - 0.11, z + 0.11);
  fan(k, far, P, x, 3.1, z, "+z", 0.36, 0.3);
  for (const u of [-0.42, 0.39]) k.box(DARK, x + u, x + u + 0.03, 2.72, 3.1, z - 0.02, z + 0.02);
  k.box(DARK, x - 0.42, x + 0.42, 2.7, 2.74, z - 0.02, z + 0.02);

  carrier(k, far, P);
  nbt(k, far, P, 142.55, -15.05, "136", "open"); // no rings in it: PLAY fills it
  if (!far) { P.card(WHITE, g, 142.5, 142.66, 0.5, 0.58, -14.552); P.write(BLACK, g, "242", 0.055, 142.58, 0.513, -14.548, 0.12); }

  // grey cabinet beside the press, box with the warning sign on the column (x 142.82..143.02, z -18.22..-17.78)
  k.box("#9aa19f", 142.2, 142.76, 0.1, 1.95, -18.3, -17.8);
  k.box(DARK, 142.22, 142.74, 0, 0.1, -18.28, -17.82);
  k.box("#8d9492", 142.74, 143.1, 1.2, 1.8, -17.755, -17.57);
  const [wx, wy, wz] = [142.92, 1.5, -17.565];
  k.tri(YELLOW, [[wx - 0.13, wy - 0.1, wz], [wx + 0.13, wy - 0.1, wz], [wx, wy + 0.13, wz]]);
  if (far) return;
  k.quad(BLACK, [[wx + 0.025, wy + 0.07, wz + 0.004], [wx - 0.03, wy - 0.01, wz + 0.004], [wx - 0.005, wy - 0.01, wz + 0.004], [wx + 0.01, wy + 0.01, wz + 0.004]]);
  k.tri(BLACK, [[wx + 0.03, wy + 0.01, wz + 0.004], [wx - 0.005, wy + 0.01, wz + 0.004], [wx - 0.02, wy - 0.07, wz + 0.004]]);
  for (let i = 0; i < 5; i++) P.card("#5f6664", g, 142.3, 142.6, 0.3 + i * 0.05, 0.315 + i * 0.05, -17.796);
  P.card(WHITE, g, 142.34, 142.5, 1.6, 1.68, -17.796);
  for (const [a, c] of [[142.56, "#2f9e5a"], [142.62, "#cf2a2a"]]) k.box(c, a, a + 0.03, 1.6, 1.63, -17.8, -17.785);
  k.box(BLACK, 142.7, 142.725, 0.95, 1.1, -17.8, -17.775);
}
