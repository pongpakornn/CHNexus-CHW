// ZONE B / ZONE C line ends (F5), drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   Plant metres. One looks at them from the walkway to -Z: left = low x, every front is +z.
//   The way of the parts and the bin / tote they fall into come from zoneOut.json (PLAY reads the same file).
import fs from "node:fs";
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";
import { steelBin as greenBin } from "./model-line-zonem.mjs";

const ZONES = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8"));
const [B, C] = ["B", "C"].map((n) => ZONES.find((z) => z.zone === n));
/** front face of the fence posts, top of the fence */
const [FENCE, TOP] = [-16.262, 2];
/** gate leaves that go [x0, x1, z of the fence]: between the posts, so the posts stay */
export const OPENINGS = [[120.74, 122.26, -16.295], [127.05, 128.6, -16.295]];

const [BLUE, WHITE, INK, GREY, ALU, GROOVE] = ["#1c5fb8", "#f6f7f5", "#1b1e22", "#8a979c", "#b4b9bd", "#5d6367"];
const [RED, RED_IN, RED_LIP, GREEN, TOTE, TOTE_LIP] = ["#7c1f23", "#561518", "#93302f", "#1f7a43", "#1d5f4c", "#267560"];
const JOINT = "#1d1f22";
const [CAST, BLACK, RUBBER, SHEET, EDGE, ORANGE, YELLOW] = ["#83888a", "#202327", "#26302d", "#a3abaf", "#8d969b", "#d9701c", "#eeb914"];
const [LINE, FLOOR, PRINT, TIME, NIGHT, AM] = ["#e9791a", "#efefe9", "#9aa3ad", "#f2a02c", "#4b9bd8", "#3f9d4a"];
const DAY = [["08:00-09:00", AM], ["09:00-10:00", AM], ["10:00-11:00", AM], ["11:00-12:00", AM], ["13:00-14:00", TIME], ["14:00-15:00", TIME], ["15:00-16:00", TIME], ["16:00-17:00", TIME]];
/** PPE signs · white shapes in a disc of radius 1 */
const PPE = [
  ["WEAR", "EARPLUGS", [[-0.55, 0.3, -0.35, 0.5, 0.5, 0.32, 0.5, 0.18], [0.36, -0.1, 0.5, -0.1, 0.5, 0.2, 0.36, 0.2], [-0.5, -0.18, 0.5, -0.05, 0.5, -0.2, -0.5, -0.33], [-0.5, -0.3, -0.36, -0.3, 0.3, -0.6, 0.3, -0.72]]],
  ["WEAR TACKLE", "HAND", [[-0.35, 0.65, 0.05, 0.7, 0.25, -0.1, -0.1, -0.15], [-0.06, -0.2, 0.26, -0.15, 0.35, -0.6, 0.05, -0.68]]],
  ["WEAR HAND", "PROTECTION", [[-0.5, 0.45, -0.1, 0.55, 0, -0.5, -0.45, -0.5], [0.08, 0.35, 0.5, 0.25, 0.45, -0.6, 0.08, -0.55], [-0.66, 0.1, -0.5, 0.2, -0.45, -0.2, -0.55, -0.2]]],
  ["WEAR FOOT", "PROTECTION", [[0, 0.6, 0.45, 0.6, 0.45, -0.3, 0, -0.3], [-0.5, -0.3, 0.45, -0.3, 0.45, -0.52, -0.5, -0.52], [-0.45, 0.35, -0.12, 0.35, -0.12, -0.2, -0.45, -0.2]]],
  ["WEAR HEAD", "PROTECTION", [[-0.5, 0.12, 0.5, 0.12, 0.28, 0.6, -0.28, 0.6], [-0.62, 0, 0.62, 0, 0.62, 0.1, -0.62, 0.1], [-0.36, -0.06, 0.36, -0.06, 0.2, -0.6, -0.2, -0.6]]],
];

// ---- what can be moved in LAYOUT (format: model-line-move.mjs) · ids are never renamed
export const MOVE = [
  { id: "FX-ZC-SIGN", name: "SIGN ZONE C", th: "ป้าย ZONE C", box: [118.35, 118.97, -16.83, -16.2], y: [1.98, 2.32] },
  { id: "FX-ZC-BOARDS", name: "WHITE BOARD", th: "บอร์ดขาว", box: [116.55, 118.17, -16.29, -15.82], y: [0, 1.85] },
  { id: "FX-ZC-TANK", name: "AIR TANK", th: "ถังลม", box: [118.15, 118.78, -16.27, -15.63], y: [0, 1.28] },
  { id: "FX-ZC-NOTICE", name: "NOTICE ZONE C", th: "บอร์ดแจ้งงาน ZONE C", box: [118.86, 119.36, -16.29, -16.19], y: [1.2, 1.97] },
  { id: "FX-ZC-CHUTER", name: "CHUTER K/B ZONE C", th: "ราง K/B ZONE C", box: [118.86, 120.64, -16.3, -16.08], y: [0.4, 1.52] },
  { id: "FX-ZC-BELT", name: "BELT CONVEYOR + CHUTE", th: "สายพาน + รางลง ZONE C", box: [120.42, 121.81, -17.6, -14.68], y: [0, 1.2] },
  { id: "FX-ZC-PARTTOTE", name: "TOTE UNDER THE CHUTE", th: "กล่องดำรับงาน ZONE C", box: [119.75, 120.5, -15.36, -14.5], y: [0, 0.6] },
  { id: "FX-ZC-ORANGEBOX", name: "ORANGE BOX", th: "กล่องส้ม", box: [119.28, 119.64, -14.44, -14.2], y: [0, 1.05] },
  { id: "FX-ZC-RACK", name: "PIPE RACK ZONE C", th: "ชั้นท่อ ZONE C", box: [117.97, 122.05, -15.56, -14.15] },
  { id: "FX-ZC-PPE", name: "PPE SIGNS", th: "ป้าย PPE", box: [121.48, 123.3, -16.29, -16.2], y: [1.99, 2.5] },
  { id: "FX-ZC-BUTTONS", name: "BUTTON BOX ZONE C", th: "กล่องปุ่มกด ZONE C", box: [122.2, 122.41, -16.33, -16.1], y: [1.1, 1.7] },
  { id: "FX-ZC-INFO", name: "INFO BOARD ZONE C", th: "บอร์ดข้อมูล ZONE C", box: [122.36, 123.36, -16.29, -16.09], y: [0.28, 1.75] },
  { id: "FX-ZC-TABLE", name: "GREEN TABLE", th: "โต๊ะเขียว", box: [122.14, 123.02, -15.98, -15.4], y: [0, 1] },
  { id: "FX-ZC-COUNTER", name: "COUNTER STAND ZONE C", th: "ขาตั้งตัวนับ ZONE C", box: [123.02, 123.57, -16.1, -15.75] },
  { id: "FX-ZC-GREENTOTES", name: "GREEN TOTES", th: "กล่องเขียวบนรถเข็น", box: [123.54, 124.3, -15.25, -14.65] },
  { id: "FX-ZB-SIGN", name: "SIGN ZONE B", th: "ป้าย ZONE B", box: [124.6, 125.39, -16.84, -16.2], y: [1.98, 2.32] },
  { id: "FX-ZB-COUNTER", name: "COUNTER STAND ZONE B", th: "ขาตั้งตัวนับ ZONE B", box: [124.91, 125.48, -15.92, -15.57] },
  { id: "FX-ZB-CHUTER", name: "CHUTER K/B ZONE B", th: "ราง K/B ZONE B", box: [124.88, 127.04, -16.3, -16.06], y: [0.7, 1.55] },
  { id: "FX-ZB-FAN", name: "WALL FAN", th: "พัดลมติดรั้ว", box: [126.1, 126.74, -16.3, -15.85], y: [1.4, 2.12] },
  { id: "FX-ZB-TABLE", name: "STEEL TABLE", th: "โต๊ะเหล็ก", box: [126.15, 127.03, -16, -15.4], y: [0, 1] },
  { id: "FX-ZB-SLIDE", name: "PART SLIDE ZONE B", th: "รางสไลด์ ZONE B", box: [126.94, 128.06, -17.6, -14.9], y: [0, 1.2] },
  { id: "FX-ZB-STEELBIN", name: "RED BIN ON WHEELS", th: "กระบะแดงมีล้อ", box: [126.94, 128.06, -15.2, -13.78], y: [0, 1] },
  { id: "FX-ZB-QPOINT", name: "Q-POINT SHEET", th: "ป้าย Q-POINT", box: [128.02, 128.62, -16.3, -16.22], y: [1.15, 1.55] },
  { id: "FX-ZB-NCSTAND", name: "NC AND NG BOXES", th: "กล่อง NC / NG", box: [128.7, 129.5, -16.05, -15.5] },
  { id: "FX-ZB-EMPTYRACK", name: "EMPTY BOX RACK", th: "ชั้นกล่องเปล่า", box: [129.52, 130.66, -15.95, -14.05] },
  { id: "FX-ZB-TROLLEY", name: "STEEL FRAME", th: "โครงเหล็กเปล่า", box: [125.08, 126.42, -15.07, -14.05] },
  { id: "FX-ZB-GREENBIN-1", name: "GREEN BIN WITH SHEETS", th: "กระบะเขียวใส่แผ่นงาน", box: [125.15, 126.64, -13.6, -12.5], kind: "bin", maxLevels: 4 },
  { id: "FX-ZB-GREENBIN-2", name: "GREEN BINS", th: "กระบะเขียว 2 ชั้น", box: [127.8, 128.9, -13.5, -12], kind: "bin", maxLevels: 2 },
  { id: "FX-ZB-PALLET", name: "STEEL PALLET", th: "พาเลทเหล็ก", box: [129.3, 130.7, -13.73, -12.27] },
];
// ---- end of the table

export function zoneOut(k, far) {
  const { stack, pipe, joint } = props(k, far);
  const sides = (c, a, b) => { for (let i = 0; i < a.length; i++) { const n = (i + 1) % a.length; k.quad(c, [a[i], a[n], b[n], b[i]]); } };
  /** lift(x, z) = how much higher that corner is: sloping rails, chutes and slides */
  const box = (c, x0, x1, y0, y1, z0, z1, lift) => {
    if (!lift) return k.box(c, x0, x1, y0, y1, z0, z1);
    const [a, b] = [y0, y1].map((y) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [x, y + lift(x, z), z]));
    k.quad(c, a);
    k.quad(c, b);
    sides(c, a, b);
  };
  const card = (c, x0, x1, y0, y1, z, lift = () => 0) => k.quad(c, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x, y + lift(x), z]));
  /** small things: only near */
  const mark = (...a) => !far && card(...a);
  const write = (c, str, size, x, y, z, width, lift = () => 0) => !far && letters(str, size, width).forEach((t) => k.tri(c, t.map(([a, b]) => [x + a, y + b + lift(x + a), z])));
  /** cylinder with ends, a and b on one axis */
  const tube = (c, a, b, r, n = 12) => {
    const m = far ? 6 : n;
    const ax = [0, 1, 2].findIndex((i) => a[i] !== b[i]);
    const ring = (o) => Array.from({ length: m }, (_, i) => { const q = [...o]; q[(ax + 1) % 3] += r * Math.cos((i * 2 * Math.PI) / m); q[(ax + 2) % 3] += r * Math.sin((i * 2 * Math.PI) / m); return q; });
    const [p, q] = [ring(a), ring(b)];
    sides(c, p, q);
    for (const [o, s] of [[a, p], [b, q]]) s.forEach((v, i) => k.tri(c, [o, v, s[(i + 1) % m]]));
  };
  const disc = (c, x, y, z, r, n = 20) => { for (let i = 0; i < n; i++) k.tri(c, [[x, y, z], ...[i, i + 1].map((j) => [x + r * Math.cos((j * 2 * Math.PI) / n), y + r * Math.sin((j * 2 * Math.PI) / n), z])]); };
  /** two ends in order, for things mirrored by a direction e = -1 / 1 */
  const span = (a, b) => (a < b ? [a, b] : [b, a]);
  /** open box with walls one sees from both sides */
  const crate = (c, inner, x0, x1, y0, y1, z0, z1, lift) => {
    if (far) return box(c, x0, x1, y0, y1, z0, z1, lift);
    const t = 0.015;
    box(c, x0, x1, y0, y1, z0, z0 + t, lift);
    box(c, x0, x1, y0, y1, z1 - t, z1, lift);
    box(c, x0, x0 + t, y0, y1, z0 + t, z1 - t, lift);
    box(c, x1 - t, x1, y0, y1, z0 + t, z1 - t, lift);
    box(inner, x0 + t, x1 - t, y0 + 0.004, y0 + 0.016, z0 + t, z1 - t, lift);
  };
  /** upright aluminium profile: grooves on the sides one sees */
  const post = (x, y0, y1, z, s = 0.04) => {
    const h = s / 2;
    k.box(ALU, x - h, x + h, y0, y1, z - h, z + h);
    if (far) return;
    card(GROOVE, x - 0.006, x + 0.006, y0 + 0.01, y1 - 0.01, z + h + 0.003);
    for (const e of [-1, 1]) k.quad(GROOVE, [[y0, -0.006], [y0, 0.006], [y1, 0.006], [y1, -0.006]].map(([y, w]) => [x + e * (h + 0.005), y, z + w]));
  };
  /** sheet of paper with a coloured head and lines of print */
  const paper = (x0, x1, y0, y1, z, { c = WHITE, head = "", rows = 0, cols = 1 } = {}) => {
    card(c, x0, x1, y0, y1, z);
    if (far) return;
    const [w, h] = [x1 - x0, y1 - y0];
    if (head) card(head, x0 + w * 0.06, x1 - w * 0.06, y1 - h * 0.13, y1 - h * 0.05, z + 0.004);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const y = y1 - h * (0.22 + (r * 0.72) / rows);
      card(PRINT, x0 + w * (0.07 + (q * 0.88) / cols), x0 + w * (0.07 + ((q + 0.82 - (r % 3) * 0.07) * 0.88) / cols), y - Math.min(0.008, (h * 0.3) / rows), y, z + 0.004);
    }
  };

  /** blue plate with a white field on the corner of the fence: one to the walkway, one to the side (-x) */
  const zoneSign = (text, x, side) => {
    const [w, h, y] = [0.5, 0.27, TOP + 0.005];
    const z1 = FENCE - 0.03;
    k.box(BLUE, x, x + w, y, y + h, FENCE - 0.012, FENCE);
    k.box(BLUE, side, side + 0.012, y, y + h, z1 - w, z1);
    for (const on of [(u, q, o) => [x + w / 2 + u, y + q, FENCE + o], (u, q, o) => [side - o, y + q, z1 - w / 2 + u]]) {
      const a = w / 2 - 0.03;
      k.quad(WHITE, [on(-a, 0.035, 0.006), on(a, 0.035, 0.006), on(a, h - 0.035, 0.006), on(-a, h - 0.035, 0.006)]);
      if (!far) for (const t of letters(text, 0.115, w - 0.1)) k.tri(INK, t.map(([u, q]) => on(u, 0.085 + q, 0.012)));
    }
  };

  /** sloping channel of grey sheet for the kanban cards · ends = [x, y of the lower edge] · tags stand along the upper edge from x = tx */
  const CHUTE = FENCE + 0.13;
  function chute([x0, y0], [x1, y1], tx, tags) {
    const lift = (x) => ((y1 - y0) * (x - x0)) / (x1 - x0);
    box(GREY, x0, x1, y0, y0 + 0.17, CHUTE - 0.012, CHUTE, lift);
    if (far) return lift;
    box(GREY, x0, x1, y0, y0 + 0.012, CHUTE - 0.1, CHUTE - 0.012, lift);
    box("#6f7c81", x0, x1, y0, y0 + 0.215, CHUTE - 0.11, CHUTE - 0.1, lift);
    tags.forEach(([time, c], i) => {
      const x = tx + i * 0.142;
      card(c, x, x + 0.136, y0 + 0.174, y0 + 0.212, CHUTE - 0.094, lift);
      write(INK, time, 0.021, x + 0.068, y0 + 0.185, CHUTE - 0.09, 0.124, lift);
    });
    return lift;
  }
  function chutePlate(x, y, lines, lift) {
    card(WHITE, x - 0.25, x + 0.25, y, y + 0.13, CHUTE + 0.005, lift);
    lines.forEach(([t, size, c], i) => write(c, t, size, x, y + 0.072 - i * 0.048, CHUTE + 0.01, 0.46, lift));
  }
  const strap = (x, y0, y1) => !far && k.box(GREY, x, x + 0.05, y0, y1, CHUTE - 0.125, CHUTE - 0.113);

  /** counter box of the line on an aluminium stand, papers and signal tower · pole = x of the tower beside the middle */
  function counter(x, z, pole) {
    for (const e of [-0.18, 0.18]) {
      for (const v of far ? [0] : [-0.09, 0.09]) post(x + e, 0.03, 1.16, z + v);
      if (!far) k.box(ALU, x + e - 0.018, x + e + 0.018, 0, 0.03, z - 0.14, z + 0.14);
    }
    for (const y of far ? [] : [0.1, 0.62]) k.box(ALU, x - 0.16, x + 0.16, y, y + 0.035, z - 0.105, z - 0.075);
    k.box(BLACK, x - 0.23, x + 0.23, 1.16, 1.42, z - 0.1, z + 0.1);
    paper(x - 0.25, x + 0.24, 0.79, 1.1, z + 0.122, { rows: 7, cols: 5 });
    card(WHITE, x - 0.16, x + 0.17, 0.6, 1.13, z + 0.137);
    const at = (y) => [x + pole, y, z - 0.02];
    tube(ALU, at(1.416), at(1.804), 0.011, 8);
    tube("#e6e0cf", at(1.8), at(1.87), 0.028);
    ["#1f8a55", "#e58a1d", "#cf2a2a"].forEach((c, i) => tube(c, at(1.866 + i * 0.065), at(1.93 + i * 0.065), 0.027));
    if (far) return;
    // table of the day: four blocks of cells under coloured heads
    ["#e07a35", "#d8397f", "#2f9e74", "#b9c23a"].forEach((c, i) => {
      const y = 1.1 - i * 0.125;
      card(c, x - 0.145, x + 0.155, y - 0.012, y, z + 0.142);
      for (let r = 0; r < 4; r++) for (let q = 0; q < 3; q++) card(r % 2 ? PRINT : "#c98f9b", x - 0.14 + q * 0.1, x - 0.06 + q * 0.1, y - 0.036 - r * 0.022, y - 0.026 - r * 0.022, z + 0.142);
    });
    [BLUE, "#cf2a2a", BLUE, NIGHT].forEach((c, i) => card(c, x - 0.24, x - 0.18, 1.06 - i * 0.06, 1.08 - i * 0.06, z + 0.13));
    // front of the box: breaker, relay, lamp-green display
    const f = z + 0.104;
    k.box("#3a3e44", x - 0.215, x + 0.215, 1.175, 1.405, f - 0.004, f);
    k.box("#c9cbc8", x - 0.19, x - 0.13, 1.23, 1.34, f, f + 0.026);
    k.box("#a9adab", x - 0.125, x - 0.085, 1.21, 1.35, f, f + 0.02);
    k.box("#14171a", x - 0.06, x + 0.12, 1.24, 1.33, f, f + 0.016);
    card("#c8ea3c", x - 0.02, x + 0.08, 1.262, 1.308, f + 0.02);
    card("#4d6a1a", x - 0.012, x + 0.07, 1.286, 1.291, f + 0.024);
    for (let i = 0; i < 6; i++) card("#8e959b", x - 0.05 + i * 0.03, x - 0.035 + i * 0.03, 1.345, 1.352, f + 0.004);
    for (let i = 0; i < 4; i++) card("#b9bec3", x + 0.14 + i * 0.015, x + 0.147 + i * 0.015, 1.24, 1.34, f + 0.004);
    card(WHITE, x - 0.205, x - 0.165, 1.185, 1.222, f + 0.004);
    // sheet that explains the colours of the tower
    const u = x + pole + (pole > 0 ? -0.1 : 0.12);
    k.box(BLUE, u - 0.12, u + 0.12, 1.48, 1.66, z - 0.003, z + 0.003);
    paper(u - 0.11, u + 0.11, 1.49, 1.65, z + 0.008, { rows: 5 });
    ["#cf2a2a", "#e58a1d", "#1f8a55"].forEach((c, i) => card(c, u - 0.1, u - 0.08, 1.61 - i * 0.035, 1.63 - i * 0.035, z + 0.016));
  }

  /** dark red bin on a frame with small wheels: the parts of ZONE B fall in here · rot is 90 degrees: long side along z */
  function steelBin({ x, z, rim, floor }) {
    const [a, b, t] = [0.5, 0.6, 0.02];
    const [y0, y1] = [floor - 0.02, rim - 0.03];
    if (far) { // closed block with a dark hollow
      k.box(RED, x - a, x + a, y0, rim, z - b, z + b);
      k.quad(RED_IN, [[x - 0.45, rim + 0.012, z - 0.55], [x + 0.45, rim + 0.012, z - 0.55], [x + 0.45, rim + 0.012, z + 0.55], [x - 0.45, rim + 0.012, z + 0.55]]);
      return k.box(RED, x - a + 0.04, x + a - 0.04, 0, 0.13, z - b + 0.04, z + b - 0.04);
    }
    k.box(RED_IN, x - a + t, x + a - t, y0, floor, z - b + t, z + b - t);
    for (const e of [-1, 1]) {
      k.box(RED, ...span(x + e * a, x + e * (a - t)), y0, y1, z - b, z + b);
      k.box(RED, x - a + t, x + a - t, y0, y1, ...span(z + e * b, z + e * (b - t)));
      k.box(RED_LIP, ...span(x + e * (a + 0.012), x + e * (a - t)), y1, rim, z - b - 0.012, z + b + 0.012);
      k.box(RED_LIP, x - a + t, x + a - t, y1, rim, ...span(z + e * (b + 0.012), z + e * (b - t)));
      const leg = x + e * (a - 0.02);
      k.box(RED, leg - 0.02, leg + 0.02, 0.09, 0.13, z - b, z + b);
      k.box(RED, x - a + 0.04, x + a - 0.04, 0.09, 0.13, ...span(z + e * b, z + e * (b - 0.04)));
      for (const s of [-1, 1]) {
        k.box(RED, leg - 0.02, leg + 0.02, 0.13, y0, ...span(z + s * b, z + s * (b - 0.04)));
        const [cx, cz] = [x + e * (a - 0.06), z + s * (b - 0.1)];
        tube(BLACK, [cx - 0.015, 0.045, cz], [cx + 0.015, 0.045, cz], 0.045);
      }
      // darker skin inside, angles at the corners
      const [u, v] = [x + e * (a - t - 0.004), z + e * (b - t - 0.004)];
      k.quad(RED_IN, [[u, floor, z - b + t], [u, floor, z + b - t], [u, y1, z + b - t], [u, y1, z - b + t]]);
      k.quad(RED_IN, [[x - a + t, floor, v], [x + a - t, floor, v], [x + a - t, y1, v], [x - a + t, y1, v]]);
      for (const s of [-1, 1]) {
        const [cx, cz] = [x + e * (a + 0.005), z + s * (b + 0.005)];
        k.box(RED_LIP, ...span(cx, cx - e * 0.035), y0, y1, ...span(cz, cz - s * 0.005));
        k.box(RED_LIP, ...span(cx, cx - e * 0.005), y0, y1, ...span(cz - s * 0.005, cz - s * 0.035));
      }
    }
    for (const [u, y, w] of [[-0.31, 0.42, 0.16], [0.08, 0.35, 0.22], [0.2, 0.6, 0.1], [-0.12, 0.66, 0.13]]) mark("#5f1a1c", x + u, x + u + w, y, y + 0.014, z + b + 0.004, (p) => (p - x - u) * 0.25);
  }

  /** straight sheet slide along z, from the robot to just over the rim */
  function straightSlide({ way: [[x, ya, za], [, yb, zb]], bin }) {
    const [a, b, w] = [za - 0.15, bin.z - 0.55, 0.26];
    const lift = (_, z) => ya - 0.004 + ((yb - ya) * (z - za)) / (zb - za);
    const legs = [a + 0.12, FENCE + 0.2, bin.z - 0.72];
    box(SHEET, x - w, x + w, -0.012, 0, a, b, lift);
    for (const e of [-1, 1]) {
      box(SHEET, ...span(x + e * w, x + e * (w + 0.008)), -0.05, 0.07, a, b, lift);
      if (!far) box(EDGE, ...span(x + e * w, x + e * (w + 0.03)), 0.07, 0.08, a, b, lift);
      for (const z of legs) post(x + e * (w - 0.03), 0, lift(0, z) - 0.02, z, 0.035);
      if (!far) box("#7f888d", x + e * 0.12 - 0.015, x + e * 0.12 + 0.015, -0.035, -0.014, a + 0.02, b - 0.02, lift);
    }
    if (!far) for (const z of legs) for (const y of [0.22, lift(0, z) - 0.07]) k.box(ALU, x - w + 0.05, x + w - 0.05, y, y + 0.03, z - 0.012, z + 0.012);
  }

  /** belt conveyor out of the opening; rods at its end turn the part to the left onto a short narrow chute down to the tote · way = robot, turn on the belt, left edge of the belt, end of the chute */
  function beltAndChute({ way: [[x, y, za], [, , zt], [xs, ys], [xc, yc]] }) {
    const [a, w, zb] = [za - 0.15, 0.3, zt + 0.17];
    const legs = [a + 0.15, FENCE + 0.16, zb - 0.1];
    k.box(RUBBER, x - w, x + w, y - 0.012, y, a, zb);
    k.box("#1d2523", x - w + 0.004, x + w - 0.004, y - 0.092, y - 0.08, a, zb);
    for (const z of far ? [] : [a, zb]) tube(RUBBER, [x - w, y - 0.046, z], [x + w, y - 0.046, z], 0.046, 18);
    k.box(ALU, x - w + 0.01, x + w - 0.01, y - 0.06, y - 0.02, a + 0.06, zb - 0.06);
    for (const e of [-1, 1]) {
      const [near, skin] = [span(x + e * (w + 0.006), x + e * (w + 0.042)), x + e * (w + 0.045)];
      k.box(ALU, ...near, y - 0.1, y - 0.018, a + 0.02, zb + 0.03);
      k.box(ALU, ...near, 0.22, 0.255, FENCE + 0.18, zb - 0.12);
      for (const z of legs) {
        const u = x + e * (w + 0.024);
        post(u, 0.03, y - 0.1, z, 0.036);
        if (!far) k.box(BLACK, u - 0.022, u + 0.022, 0, 0.03, z - 0.022, z + 0.022);
      }
      if (far) continue;
      for (const q of [-0.082, -0.046]) k.quad(GROOVE, [[skin, y + q, a + 0.03], [skin, y + q, zb + 0.02], [skin, y + q + 0.012, zb + 0.02], [skin, y + q + 0.012, a + 0.03]]);
      k.box("#8b9196", ...span(x + e * (w + 0.004), x + e * (w + 0.048)), y - 0.104, y - 0.014, zb + 0.03, zb + 0.036); // end plate with its screws
      for (const q of [-0.085, -0.06, -0.034]) card(BLACK, x + e * (w + 0.024) - 0.006, x + e * (w + 0.024) + 0.006, y + q, y + q + 0.012, zb + 0.04);
    }
    if (!far) for (const z of legs) k.box(ALU, x - w, x + w, 0.22, 0.255, z - 0.015, z + 0.015);
    // red chute under the belt, red + yellow box on the floor below
    const fall = (_, z) => 0.42 + (z - zb + 0.56) * 0.9;
    box(RED, x - 0.06, x + 0.2, 0, 0.015, zb - 0.56, zb - 0.06, fall);
    if (!far) for (const e of [-0.06, 0.192]) box(RED, x + e, x + e + 0.008, 0.015, 0.07, zb - 0.56, zb - 0.06, fall);
    crate("#9c2326", "#4a1416", x - 0.27, x + 0.27, 0.06, 0.36, zb - 0.72, zb - 0.14);
    crate(YELLOW, "#8f7516", x - 0.27, x + 0.27, 0.06, 0.44, zb - 1.26, zb - 0.76);

    // chute: the part lies on the edges of the channel, so it may be wider than the channel
    const lift = (u) => ys - 0.004 + ((u - xs) * (ys - yc)) / (xs - xc);
    const [l, r, n, f] = [xc - 0.07, x - w - 0.05, zt - 0.1, zt + 0.1];
    box(SHEET, l, r, -0.052, -0.045, n, f, lift);
    for (const z of [n, f - 0.006]) box(EDGE, l, r, -0.045, 0, z, z + 0.006, lift);
    if (far) return;
    box(CAST, r - 0.16, r + 0.004, -0.085, -0.052, zt - 0.02, zt + 0.02, lift); // bracket to the end of the belt
    k.box(ALU, r - 0.1, r - 0.06, 0.62, lift(r - 0.08) - 0.05, n - 0.05, n - 0.02);
    tube(BLACK, [r - 0.22, lift(r - 0.22) - 0.03, n - 0.05], [r - 0.22, lift(r - 0.22) - 0.03, n - 0.004], 0.03);
    // rods that turn the part: along the right side, across the corner, along the left side up to the turn
    const [rod, up, right, left] = ["#34383b", y + 0.03, x + w - 0.05, x - w + 0.045];
    const line = [[right, zt - 0.95], [right, zt - 0.11], [x - 0.07, zt + 0.23]];
    for (let i = 1; i < 3; i++) pipe([line[i - 1][0], up, line[i - 1][1]], [line[i][0], up, line[i][1]], 0.006, rod);
    pipe([left, up, zt - 1.2], [left, up, zt - 0.34], 0.006, rod);
    for (const [u, z, e] of [[right, zt - 0.8, 1], [right, zt - 0.2, 1], [left, zt - 1.05, -1], [left, zt - 0.42, -1]]) {
      const o = x + e * (w + 0.055);
      k.box(BLACK, o - 0.009, o + 0.009, y - 0.08, up + 0.035, z - 0.012, z + 0.012);
      pipe([o, up + 0.014, z], [u, up + 0.014, z], 0.006, rod);
      k.box(BLACK, u - 0.012, u + 0.012, up - 0.012, up + 0.026, z - 0.012, z + 0.012);
    }
    k.box(BLACK, x - 0.095, x - 0.065, y - 0.06, up + 0.02, zt + 0.222, zt + 0.24);
  }

  /** grey button box on a fence post */
  function buttons(x, y) {
    const f = FENCE + 0.1;
    k.box(CAST, x - 0.1, x + 0.1, y, y + 0.26, FENCE + 0.004, f);
    if (far) return;
    k.box("#24282c", x - 0.035, x + 0.045, y + 0.17, y + 0.21, f, f + 0.004);
    k.box("#6c7173", x - 0.092, x + 0.092, y + 0.125, y + 0.129, f, f + 0.005);
    tube(BLACK, [x - 0.04, y + 0.075, f - 0.004], [x - 0.04, y + 0.075, f + 0.02], 0.022);
    k.box(WHITE, x - 0.043, x - 0.037, y + 0.06, y + 0.09, f + 0.02, f + 0.03);
    tube("#e4bd2c", [x + 0.045, y + 0.075, f - 0.004], [x + 0.045, y + 0.075, f + 0.028], 0.025);
    pipe([x + 0.05, y, FENCE + 0.03], [x + 0.05, 0.3, FENCE + 0.03], 0.008, "#d88a1d");
  }

  function ppeSigns(x0) {
    const [w, h, y] = [0.31, 0.46, TOP + 0.01];
    PPE.forEach(([a, b, icon], i) => {
      const x = x0 + i * 0.35 + w / 2;
      k.box(WHITE, x - w / 2, x + w / 2, y, y + h, FENCE - 0.012, FENCE);
      if (far) return card(BLUE, x - 0.11, x + 0.11, y + 0.06, y + h - 0.06, FENCE + 0.012);
      disc(BLUE, x, y + 0.305, FENCE + 0.005, 0.128);
      for (const g of icon) k.quad(WHITE, [0, 2, 4, 6].map((n) => [x + g[n] * 0.122, y + 0.305 + g[n + 1] * 0.122, FENCE + 0.01]));
      card(BLUE, x - 0.14, x + 0.14, y + 0.015, y + 0.15, FENCE + 0.005);
      [a, b].forEach((t, n) => write(WHITE, t, 0.03, x, y + 0.092 - n * 0.048, FENCE + 0.01, 0.25));
    });
  }

  /** sloping rail with a row of dark wheels */
  function rail(x0, x1, z, lift) {
    box("#4d5257", x0, x1, -0.045, -0.018, z - 0.028, z + 0.028, lift);
    if (far) return;
    for (let x = x0 + 0.04; x < x1 - 0.03; x += 0.056) for (const e of [-1, 1]) k.quad(e > 0 ? "#9ba1a5" : "#777d81", [[x + e * 0.022, -0.018, z - 0.02], [x + e * 0.022, -0.018, z + 0.02], [x, 0, z + 0.02], [x, 0, z - 0.02]].map(([u, y, v]) => [u, y + lift(u), v]));
  }

  /** ZONE C: rack of cream pipes, two bays · upper rails fall to the right, the lower ones (empty totes) back to the left · the right bay holds the tote, its middle stays free: the parts fall through there */
  function pipeRack(x0, xm, x1, z0, z1) {
    const between = (p, q) => (x) => p + ((q - p) * (x - x0)) / (xm - x0);
    const [top, guard, up, low] = [between(1.08, 0.94), between(0.98, 0.84), between(0.86, 0.69), between(0.34, 0.46)];
    const xp = xm + 0.075; // the second post of the middle
    const run = (f, a, b, z, r) => pipe([a, f(a), z], [b, f(b), z], r);
    /** black sleeves round the pipes: on a post, and at both ends of a pipe (two of them = an elbow) */
    const knots = (x, z, ...ys) => !far && ys.forEach((y) => pipe([x, y - 0.034, z], [x, y + 0.034, z], 0.027, JOINT));
    const path = (...p) => {
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]];
        const part = (t) => a.map((v, c) => v + (b[c] - v) * t);
        const t = Math.min(0.3, 0.055 / Math.hypot(...b.map((v, c) => v - a[c])));
        pipe(a, b);
        if (far) continue;
        pipe(a, part(t), 0.026, JOINT);
        pipe(part(1 - t), b, 0.026, JOINT);
      }
      if (!far) for (const [x, y, z] of [p[0], p.at(-1)]) k.box(JOINT, x - 0.011, x + 0.011, y - 0.011, y + 0.011, z - 0.011, z + 0.011); // closes the open ends
    };
    /** small black stop wheel on a lever */
    const wheel = (x, y, z) => { tube(BLACK, [x, y, z - 0.014], [x, y, z + 0.014], 0.04); tube(CAST, [x, y, z + 0.01], [x, y, z + 0.02], 0.014, 8); };

    // posts
    for (const [x, z, h] of [[x0, z0, 1.1], [x0, z1, 1.08], [xm, z1, 0.66], [xp, z1, 1], [xm, z0, 0.98], [x1, z0, 0.98], [x1, z1, 1]]) {
      pipe([x, 0, z], [x, h, z]);
      knots(x, z, h, 0.14);
    }
    // left bay
    path([x0, 1.08, z1], [xm - 0.06, top(xm - 0.06), z1]);
    path([x0, 1.1, z0], [x1, 0.98, z0]);
    run(guard, x0, xm - 0.02, z1 + 0.036);
    run(guard, x0, xm, z0);
    run((x) => low(x) + 0.07, x0, xm, z1);
    run((x) => low(x) + 0.07, x0, x1, z0);
    for (const z of [z0, z1]) pipe([x0, 0.14, z], [z === z0 ? x1 : xm, 0.14, z]);
    for (const y of far ? [1.08, 0.14] : [0.8, low(x0) - 0.065, 0.14]) pipe([x0, y, z0], [x0, y, z1]);
    for (const z of [z0 + 0.13, z1 - 0.14]) {
      rail(x0 + 0.02, z < -15 ? x1 - 0.1 : xm - 0.03, z, up);
      rail(x0 + 0.02, z < -15 ? x1 - 0.1 : xm - 0.03, z, low);
    }
    // black tote on the upper rails
    const [a, b, s] = [x0 + 0.74, x0 + 1.38, (x) => up(x) + 0.004];
    crate("#26292d", "#141619", a, b, 0, 0.235, z0 + 0.05, z1 - 0.07, s);
    // right bay: what one sees at the front + the end towards the belt
    path([xm, 0.62, z1], [x1, 0.6, z1]);
    path([xm, 0.16, z1 + 0.03], [x1, 0.14, z1 + 0.03]);
    path([x1, 0.6, z0], [x1, 0.6, z1]);
    if (far) return;
    for (const z of [z0 + 0.038, z1 - 0.09]) box("#33363b", a - 0.012, b + 0.012, 0.2, 0.239, z, z + 0.032, s);
    for (const x of [a - 0.012, b - 0.02]) box("#33363b", x, x + 0.032, 0.2, 0.239, z0 + 0.07, z1 - 0.09, s);
    box("#33363b", a + 0.14, b - 0.14, 0.1, 0.14, z1 - 0.07, z1 - 0.062, s);
    run((x) => guard(x) - 0.048, x0 + 0.03, xm - 0.02, z1 + 0.044);
    knots(x0, z1, guard(x0), 0.8, low(x0) + 0.07, low(x0) - 0.065);
    knots(x0, z0, guard(x0), 0.8, low(x0) + 0.07, low(x0) - 0.065);
    knots(xm, z1, 0.62, 0.5, 0.36);
    knots(xp, z1, 0.84, 0.76, 0.62, 0.5, 0.36, 0.14);
    knots(x1, z1, 0.6, 0.36);
    knots(x1, z0, 0.84, 0.6, 0.36);
    for (const y of [up(xm) - 0.065, low(xm) - 0.065]) pipe([xm, y, z0], [xm, y, z1]);
    const mid = x0 + 0.72; // stub of the lower frame
    path([mid, 0.14, z1], [mid, low(mid) - 0.05, z1], [mid, low(mid) - 0.05, z0]);
    path([xm - 0.05, guard(xm - 0.05), z1 + 0.036], [xm, guard(xm) - 0.01, z1]);
    // bow over the tote with a loose end, and the one that goes on to the back
    const bow = xm - 0.42;
    path([bow, top(bow), z1], [bow, top(bow) + 0.13, z1], [xm - 0.06, 1.1, z1 - 0.3], [xp + 0.4, 1.04, z0 + 0.12]);
    path([xm - 0.06, 1.1, z1 - 0.3], [xm - 0.06, 0.93, z1 - 0.3]);
    // lever on the middle post
    path([xp, 1, z1], [xp + 0.02, 1.02, z1 + 0.045], [xp + 0.13, 0.85, z1 + 0.06], [xp + 0.03, 0.79, z1 + 0.09]);
    // post inside, the bow from the right front post to it, the long one to the back
    const xi = xp + 0.1;
    pipe([xi, 0.5, z1 - 0.18], [xi, 1.06, z1 - 0.18]);
    path([x1, 1, z1], [xi, 1.03, z1 - 0.18]);
    path([xi, 0.72, z1 - 0.18], [xi, 0.84, z0], [x1 + 0.42, 0.8, z0]);
    path([xi, 0.5, z1 - 0.18], [xi - 0.02, 0.5, z1 - 0.02]);
    pipe([xp + 0.2, 1.02, z1 - 0.12], [xp + 0.13, 0.9, z1 - 0.06]);
    // second line of the front with short stubs, all in front of the falling part
    path([xp, 0.5, z1 - 0.05], [xp + 0.2, 0.48, z1 - 0.08], [x1, 0.48, z1 - 0.05]);
    for (const u of [0.16, 0.3, 0.52, 0.6]) path([xp + u, 0.6, z1 - 0.04], [xp + u, 0.48, z1 - 0.06]);
    path([xp + 0.08, 0.36, z1 - 0.1], [xp + 0.3, 0.35, z1 - 0.12]);
    // lever with its flat bar down into the tote
    k.box("#2f3337", xp + 0.345, xp + 0.372, 0.12, 0.66, z1 + 0.022, z1 + 0.03);
    path([xp + 0.2, 0.655, z1 + 0.04], [xp + 0.44, 0.64, z1 + 0.04]);
    wheel(xp + 0.36, 0.72, z1 + 0.05);
    wheel(xp - 0.11, 0.74, z1 + 0.06);
    wheel(xm - 0.3, top(xm - 0.3) + 0.055, z1 + 0.02);
    wheel(xp + 0.3, 1.1, z0 + 0.2);
    // end: stubs under the pipe, small frame on to the belt
    for (const v of [0.14, 0.22, 0.6, 0.7]) path([x1, 0.6, z1 - v], [x1, 0.45, z1 - v]);
    const o = x1 + 0.2;
    for (const z of [z1 - 0.26, z0 + 0.12]) { pipe([o, 0.05, z], [o, 0.56, z]); path([x1, 0.36, z === z0 + 0.12 ? z0 : z1], [o, 0.36, z]); }
    path([o, 0.54, z1 - 0.26], [o, 0.54, z0 + 0.12]);
    path([x1, 0.6, z1 - 0.3], [o + 0.12, 0.57, z1 - 0.34]);
    path([x1, 0.14, z1], [x1 + 0.02, 0.14, z1 - 0.2]);
    // round red number
    const [nx, ny] = [bow - 0.2, top(bow - 0.2) - 0.05];
    disc("#c9424a", nx, ny, z1 + 0.062, 0.045, 16);
    write(WHITE, "6", 0.05, nx, ny - 0.025, z1 + 0.067);
  }
  /** pipes, clamps and cable that stick out of the rack under the end of the belt, grey control box hanging on them · (x, z) = corner of the rack */
  function loosePipes(x, z) {
    const p = (u, y, v) => [x + u, y, z + v];
    pipe(p(0.1, 0.47, 0), p(1.42, 0.41, -0.02));
    if (far) return k.box(CAST, x + 0.1, x + 0.34, 0.08, 0.28, z + 0.07, z + 0.27);
    pipe(p(0.12, 0.425, -0.03), p(1.24, 0.365, -0.03));
    pipe(p(0.06, 0.52, -0.035), p(1.2, 0.455, -0.05), 0.013, "#2b2f32");
    pipe(p(0.12, 0.505, 0.005), p(1.16, 0.45, 0), 0.01, "#4a4f52");
    for (const [a, b] of [[0.31, 0.26], [0.27, 0.3]]) pipe(p(b, a - 0.03, 0.035), p(0.78, a + 0.05, 0.02));
    for (const [u, y] of [[0.5, 0.435], [0.8, 0.385], [1.02, 0.41]]) k.box(JOINT, x + u - 0.022, x + u + 0.022, y - 0.06, y + 0.055, z - 0.06, z + 0.028);
    const cable = [[0.5, 0.48, 0.03], [0.46, 0.34, 0.05], [0.36, 0.27, 0.07], [0.42, 0.36, 0.07], [0.6, 0.35, 0.06], [0.82, 0.33, 0.06], [1, 0.36, 0.05], [1.12, 0.45, 0.03]];
    for (let i = 1; i < cable.length; i++) k.wire("#c9ccc4", p(...cable[i - 1]), p(...cable[i]), 0.006);
    // box turned about two axes
    const [c, s, ct, st] = [Math.cos(0.5), Math.sin(0.5), Math.cos(0.55), Math.sin(0.55)];
    const at = (u, y, v) => { const [m, q] = [u * ct - y * st, u * st + y * ct]; return p(0.2 + m * c + v * s, 0.215 - q, 0.2 - m * s + v * c); };
    const cube = (col, u, h0, h1, v) => { const [a, b] = [h0, h1].map((h) => [at(-u, h, -v), at(u, h, -v), at(u, h, v), at(-u, h, v)]); k.quad(col, a); k.quad(col, b); sides(col, a, b); };
    cube("#7c8081", 0.13, -0.05, 0.09, 0.085);
    cube("#6b6f70", 0.134, -0.085, -0.052, 0.089);
    pipe(p(0.2, 0.3, 0.16), p(0.16, 0.44, 0.02), 0.014, BLACK);
  }
  /** green tote on the floor inside the right bay: here the parts of the line fall in · hx, hz = inside, half */
  function partTote({ x, z, rim, floor, hx, hz }) {
    const [a, b] = [hx + 0.02, hz + 0.02];
    if (far) { k.box(TOTE, x - a, x + a, 0, rim, z - b, z + b); return k.quad("#123c30", [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([u, v]) => [x + u, rim + 0.012, z + v])); }
    for (const e of [-1, 1]) {
      k.box(TOTE, ...span(x + e * a, x + e * hx), 0.004, rim, z - b, z + b);
      k.box(TOTE, x - hx, x + hx, 0.004, rim, ...span(z + e * b, z + e * hz));
      // lip, foot and ribs outside
      for (const [y0, y1, o, c] of [[rim - 0.03, rim + 0.002, 0.014, TOTE_LIP], [rim - 0.075, rim - 0.062, 0.01, TOTE_LIP], [0.012, 0.03, 0.006, "#184f3f"]]) {
        k.box(c, ...span(x + e * a, x + e * (a + o)), y0, y1, z - b - o, z + b + o);
        k.box(c, x - a, x + a, y0, y1, ...span(z + e * b, z + e * (b + o)));
      }
      for (const v of [-0.4, -0.2, 0.2, 0.4]) k.box("#184f3f", ...span(x + e * a, x + e * (a + 0.008)), 0.03, rim - 0.075, z + v * b * 2 - 0.008, z + v * b * 2 + 0.008);
      k.box("#184f3f", x - 0.15, x + 0.15, 0.09, 0.15, ...span(z + e * b, z + e * (b + 0.01)));
    }
    k.box("#123c30", x - hx, x + hx, 0.004, floor, z - hz, z + hz);
    k.quad("#20508f", [[0.02, 0.06], [hx - 0.02, 0.04], [hx - 0.03, hz - 0.04], [0.03, hz - 0.02]].map(([u, v]) => [x + u, floor + 0.004, z + v])); // blue sheet on its floor
    for (const tr of letters("CHR-PRODUCTION", 0.055, 0.36)) k.tri("#dfe7df", tr.map(([u, v]) => [x + a + 0.004, 0.09 + v, z - u]));
  }
  /** tapered box of orange sheet, leaning at the front of the rack · o = how far its foot stands to the right */
  function orangeBox(x, z) {
    const ring = (y, w, d, o) => [[x - w + o, y, z], [x + w + o, y, z], [x + w + o, y, z + d], [x - w + o, y, z + d]];
    const [a, b] = [ring(0.12, 0.085, 0.13, 0.07), ring(0.92, 0.105, 0.17, 0)];
    sides(ORANGE, a, b);
    k.quad(ORANGE, a);
    if (far) return k.quad(ORANGE, b);
    k.quad("#5f3212", ring(0.88, 0.096, 0.16, 0.002).map(([u, y, v]) => [u, y, v + 0.004]));
    k.box("#b35f1c", x - 0.04, x + 0.04, 0.88, 0.98, z - 0.012, z - 0.004);
    for (const [y, w] of [[0.3, 0.05], [0.55, 0.09]]) card("#b85d17", x - w / 2 + 0.03, x + w / 2 + 0.03, y, y + 0.012, z + 0.172);
  }


  function greenTable(x0, x1, z0, z1) {
    const [y, t] = [0.78, 0.035];
    k.box("#d5d8d4", x0, x1, y - 0.004, y, z0, z1);
    k.box(GREEN, x0 - 0.006, x1 + 0.006, y - 0.04, y - 0.004, z0 - 0.006, z1 + 0.006);
    for (const x of [x0, x1 - t]) {
      for (const z of [z0, z1 - t]) k.box(GREEN, x, x + t, 0, y - 0.04, z, z + t);
      k.box(GREEN, x + 0.005, x + t - 0.005, 0.14, 0.17, z0 + t, z1 - t);
    }
    k.box(GREEN, x0 + t, x1 - t, 0.14, 0.17, z0 + 0.005, z0 + t - 0.005);
    k.box("#1a6a3a", x0 + 0.01, x0 + 0.018, 0.5, y - 0.04, z0 + t, z1 - t);
    if (far) return k.box(RED, x0 + 0.1, x1 - 0.12, y, y + 0.12, z0 + 0.12, z1 - 0.12);
    // gauges: base plates with a red block + a pressed part, small clamps, blue tape holder
    const [gx, gz] = [x0 + 0.08, z0 + 0.1];
    k.box("#2c2f33", gx, gx + 0.34, y, y + 0.022, gz, gz + 0.26);
    k.box("#a82b2b", gx + 0.03, gx + 0.31, y + 0.022, y + 0.08, gz + 0.06, gz + 0.2);
    k.box("#b32f2e", gx + 0.04, gx + 0.14, y + 0.08, y + 0.12, gz + 0.08, gz + 0.18);
    k.box("#c9ced2", gx + 0.15, gx + 0.25, y + 0.08, y + 0.13, gz + 0.1, gz + 0.16);
    box("#dde1e4", gx + 0.06, gx + 0.28, y + 0.125, y + 0.14, gz + 0.085, gz + 0.175, (x) => (x - gx - 0.06) * 0.12);
    for (const u of [0.02, 0.32]) k.wire(ALU, [gx + u, y + 0.05, gz + 0.02], [gx + u, y + 0.05, gz + 0.24], 0.006);
    k.box("#2c2f33", gx + 0.4, gx + 0.64, y, y + 0.02, gz - 0.02, gz + 0.2);
    for (const [u, v, h, c] of [[0.43, 0.03, 0.06, "#d7a91e"], [0.5, 0.08, 0.11, "#7d8489"], [0.57, 0.02, 0.05, "#d7a91e"], [0.6, 0.12, 0.07, "#7d8489"]]) k.box(c, gx + u, gx + u + 0.035, y + 0.02, y + 0.02 + h, gz + v, gz + v + 0.05);
    k.box("#1f6fc0", gx + 0.3, gx + 0.46, y, y + 0.05, gz + 0.27, gz + 0.33);
    tube("#1f6fc0", [gx + 0.41, y + 0.07, gz + 0.275], [gx + 0.41, y + 0.07, gz + 0.325], 0.05);
    tube("#e8eaea", [gx + 0.41, y + 0.07, gz + 0.321], [gx + 0.41, y + 0.07, gz + 0.331], 0.03);
  }

  function infoBoard(x0, x1) {
    const [z, y0, y1, w] = [FENCE + 0.02, 0.7, 1.44, (x1 - x0) / 2];
    k.box(BLUE, x0, x1, y0, y1, z - 0.012, z);
    [["ใบบันทึกการผลิต", { rows: 7, cols: 2 }], ["ใบตรวจสอบเครื่องจักร", { c: "#e3ee92" }]].forEach(([t, o], i) => {
      const [a, b] = [x0 + i * w + 0.05, x0 + (i + 1) * w - 0.05];
      mark(WHITE, a + 0.04, b - 0.04, y1 - 0.075, y1 - 0.035, z + 0.004);
      write("#b53a34", t, 0.024, (a + b) / 2, y1 - 0.064, z + 0.008, b - a - 0.1);
      paper(a, b, y1 - 0.37, y1 - 0.11, z + 0.008, o);
      if (!far) k.box("#b9bdc0", (a + b) / 2 - 0.06, (a + b) / 2 + 0.06, y1 - 0.125, y1 - 0.1, z + 0.012, z + 0.024);
    });
    ["บันทึกการ SET-UP DIE", "ประจำเครื่อง ZONE C"].forEach((t, i) => write("#4b5a1d", t, 0.028, x0 + w * 1.5, y1 - 0.2 - i * 0.06, z + 0.013, w - 0.15));
    paper(x0 + 0.05, x0 + w - 0.06, y0 + 0.02, y0 + 0.27, z + 0.008);
    write(BLUE, "Q-Point", 0.032, x0 + w / 2, y0 + 0.225, z + 0.013);
    for (let i = 0; i < 3; i++) mark(i % 2 ? "#e08a8a" : "#7fb59a", x0 + 0.08 + i * 0.11, x0 + 0.16 + i * 0.11, y0 + 0.08, y0 + 0.17, z + 0.013);
    paper(x0 + w - 0.02, x1 - 0.03, y0 - 0.06, y0 + 0.3, z + 0.014, { head: INK, rows: 10 });
    // yellow tray with sheets, left of the board
    const t = x0 - 0.17;
    k.box(YELLOW, t, t + 0.16, 0.97, 1.12, z, z + 0.1);
    card("#2a5cc0", t + 0.015, t + 0.145, 1.0, 1.08, z + 0.108);
    mark(WHITE, t + 0.01, t + 0.14, 1.08, 1.2, z + 0.06, (x) => (x - t) * 0.5);
  }

  function greenTotes(x, z) {
    const [a, b, h, n] = [0.3, 0.2, 0.2, 7];
    k.box(CAST, x - 0.34, x + 0.34, 0.16, 0.2, z - 0.26, z + 0.26);
    for (const e of [-1, 1]) {
      for (const s of far ? [] : [-1, 1]) tube(BLACK, [x + e * 0.27 - 0.018, 0.065, z + s * 0.19], [x + e * 0.27 + 0.018, 0.065, z + s * 0.19], 0.065);
      pipe([x + e * 0.32, 0.2, z + 0.24], [x + e * 0.32, 0.92, z + 0.24], 0.016, CAST);
    }
    pipe([x - 0.32, 0.92, z + 0.24], [x + 0.32, 0.92, z + 0.24], 0.018, "#3f6f94");
    if (far) return k.box(TOTE, x - a, x + a, 0.2, 0.2 + n * h, z - b, z + b);
    k.box(CAST, x - 0.31, x + 0.31, 0.62, 0.74, z + 0.232, z + 0.24);
    k.box("#2f8f73", x - 0.18, x + 0.2, 0.625, 0.735, z + 0.24, z + 0.244);
    write("#14493a", "STORE-STM", 0.06, x + 0.01, 0.655, z + 0.249, 0.34);
    for (let i = 0; i < n; i++) {
      const y = 0.204 + i * h;
      const body = [x - a + 0.015, x + a - 0.015, y, y + h - 0.03, z - b + 0.015, z + b - 0.015];
      if (i < n - 1) k.box(TOTE, ...body);
      else crate(TOTE, "#123c30", ...body);
      for (const e of [-1, 1]) {
        k.box(TOTE_LIP, x - a, x + a, y + h - 0.045, y + h - 0.008, ...span(z + e * b, z + e * (b - 0.035)));
        k.box(TOTE_LIP, ...span(x + e * a, x + e * (a - 0.035)), y + h - 0.045, y + h - 0.008, z - b + 0.035, z + b - 0.035);
        for (const u of [0.2, 0.275]) k.box("#184f3f", x + e * u - 0.006, x + e * u + 0.006, y + 0.01, y + h - 0.05, z + b - 0.015, z + b - 0.006);
      }
      write("#dfe7df", "CHR-PRODUCTION", 0.045, x, y + 0.065, z + b - 0.008, 0.34);
    }
  }

  function roundFan(x, y, z, r) {
    tube("#9aa0a3", [x, y, z - 0.16], [x, y, z - 0.024], 0.075);
    k.box(CAST, x - 0.03, x + 0.03, y - 0.34, y - 0.04, z - 0.12, z - 0.08);
    k.box(CAST, x - 0.03, x + 0.03, y - 0.36, y - 0.34, FENCE, z - 0.08);
    if (far) return tube("#5b6165", [x, y, z - 0.02], [x, y, z + 0.08], r);
    const [GUARD, n] = ["#5d6468", 24];
    const on = (i, q, w) => [x + q * Math.cos((i * 2 * Math.PI) / n), y + q * Math.sin((i * 2 * Math.PI) / n), w];
    for (let i = 0; i < n; i++) {
      for (const w of [z - 0.02, z + 0.08]) k.wire("#4e5458", on(i, r, w), on(i + 1, r, w), 0.006);
      for (const q of [0.4, 0.75]) k.wire(GUARD, on(i, r * q, z + 0.11), on(i + 1, r * q, z + 0.11), 0.003);
    }
    for (let s = 0; s < n; s += 0.5) {
      k.wire(GUARD, on(s, 0.05, z + 0.11), on(s, r * 0.75, z + 0.11), 0.0022);
      k.wire(GUARD, on(s, r * 0.75, z + 0.11), on(s, r, z + 0.08), 0.0022);
    }
    for (let b = 0; b < 4; b++) for (let i = 0; i < 3; i++) {
      const [s, w] = [b * 6 + i * 1.5, z + 0.01 + i * 0.015];
      k.quad("#3a3f43", [on(s, 0.05, w), on(s + 1.5, 0.05, w + 0.015), on(s + 1.8, r * 0.88, w + 0.015), on(s + 0.3, r * 0.88, w)]);
    }
    tube("#c9cdd0", [x, y, z + 0.05], [x, y, z + 0.12], 0.045);
  }

  function steelTable(x0, x1, z0, z1) {
    const [y, t, LEG] = [0.82, 0.035, "#5f8577"];
    k.box("#a5adaf", x0, x1, y - 0.03, y, z0, z1);
    k.box("#6f7678", x0 + 0.01, x1 - 0.01, 0.18, 0.2, z0 + 0.01, z1 - 0.01);
    for (const x of [x0, x1 - t]) for (const z of [z0, z1 - t]) k.box(LEG, x, x + t, 0, y - 0.03, z, z + t);
    const [c, f] = [(x0 + x1) / 2 + 0.08, z1 - 0.16];
    k.box("#b98a52", x0 + 0.25, x1 - 0.1, 0.2, 0.36, z0 + 0.12, f);
    k.box(WHITE, x0 + 0.1, x0 + 0.22, 0.2, 0.42, z1 - 0.28, z1 - 0.17);
    if (far) return;
    k.box("#8c6535", x0 + 0.27, x1 - 0.12, 0.36, 0.366, z0 + 0.14, f - 0.02);
    for (const [u, v] of [[0, 0.02], [-0.018, -0.01], [0.018, -0.01]]) disc("#a32b22", c + u, 0.3 + v, f + 0.004, 0.014, 10);
    card("#6a4a24", c - 0.12, c + 0.12, 0.225, 0.245, f + 0.004);
    for (const [a, b] of [[0.34, 0.39], [0.3, 0.308], [0.32, 0.328], [0.25, 0.258]]) card("#cf2f2f", x0 + 0.11, x0 + 0.21, a, b, z1 - 0.166);
    // green tape holder
    const g = x0 + 0.16;
    k.box("#57b947", g, g + 0.14, y, y + 0.05, z1 - 0.2, z1 - 0.14);
    box("#57b947", g, g + 0.07, y + 0.05, y + 0.1, z1 - 0.19, z1 - 0.15, (x) => (g + 0.07 - x) * 0.3);
    tube("#e9ece6", [g + 0.045, y + 0.08, z1 - 0.204], [g + 0.045, y + 0.08, z1 - 0.136], 0.04);
  }

  /** hood over the opening: white lamp on top, blue sheet leaning out */
  function hood(x0, x1) {
    const [z, y] = [FENCE + 0.004, 1.94];
    const [a, b] = [x0 + 0.02, x1 - 0.05];
    k.box("#e7e9e8", x0, x1, y, y + 0.06, z, z + 0.34);
    k.quad("#3f6fc4", [[a, y, z + 0.32], [b, y, z + 0.32], [b, y - 0.25, z + 0.38], [a, y - 0.25, z + 0.38]]);
    for (const x of [a, b]) k.tri("#3560b0", [[x, y, z + 0.02], [x, y, z + 0.32], [x, y - 0.25, z + 0.38]]);
    if (far) return;
    k.box("#f7f8f4", x0 + 0.2, x1 - 0.2, y - 0.04, y - 0.004, z + 0.12, z + 0.2);
    for (const x of [x0 + 0.1, x1 - 0.1]) k.box(CAST, x - 0.012, x + 0.012, y + 0.06, y + 0.08, z, z + 0.3);
  }

  /** yellow NC box over the red NG box on a green stand */
  function ncStand(x0, x1, z0, z1) {
    for (const x of [x0, x1 - 0.03]) {
      for (const [z, h] of [[z0, 0.72], [z1 - 0.03, 0.5]]) k.box(GREEN, x, x + 0.03, 0, h, z, z + 0.03);
      for (const y of [0.16, 0.5]) k.box(GREEN, x, x + 0.03, y, y + 0.03, z0 + 0.03, z1 - 0.03);
    }
    for (const y of [0.16, 0.5]) for (const z of [z0, z1 - 0.03]) k.box(GREEN, x0 + 0.03, x1 - 0.03, y, y + 0.03, z, z + 0.03);
    for (const [c, inner, y, z, m, plate, ink, big, small] of [
      ["#b32428", "#5d1517", 0.194, z1 + 0.04, (x0 + x1) / 2 - 0.06, WHITE, "#b32428", "ชิ้นงาน NG Mark", "สีแดง ทิ้งที่ Box แดง"],
      [YELLOW, "#8f7516", 0.534, z1 + 0.004, (x0 + x1) / 2, "#f3ee35", INK, "ชิ้นงาน NC", "รอสถานะ NC"],
    ]) {
      const [a, b] = [x0 + 0.035, x1 - 0.035]; // between the back posts
      crate(c, inner, a, b, y, y + 0.2, z - 0.34, z);
      k.box(c, a, b, y + 0.2, y + 0.26, z - 0.34, z - 0.325);
      card(plate, m - 0.2, m + 0.2, y + 0.025, y + 0.175, z + 0.005);
      write(INK, big, 0.05, m, y + 0.11, z + 0.01, 0.36);
      write(ink, small, 0.036, m, y + 0.045, z + 0.01, 0.34);
    }
  }

  /** flat grey steel pallet: corner posts, bell feet, name on the front beam */
  function steelPallet(x, z, w, d) {
    const [c, foot, y, a, b] = ["#66737b", "#75828a", 0.28, w / 2, d / 2];
    k.box("#8b98a0", x - a + 0.04, x + a - 0.04, y - 0.012, y, z - b + 0.04, z + b - 0.04);
    for (const e of [-1, 1]) {
      k.box(c, x - a, x + a, y - 0.08, y + 0.004, ...span(z + e * b, z + e * (b - 0.04)));
      k.box(c, ...span(x + e * a, x + e * (a - 0.04)), y - 0.08, y + 0.004, z - b + 0.04, z + b - 0.04);
      for (const s of [-1, 1]) {
        const [cx, cz] = [x + e * (a - 0.025), z + s * (b - 0.025)];
        k.box(c, cx - 0.032, cx + 0.032, 0.11, y + 0.07, cz - 0.032, cz + 0.032);
        const at = (r, h) => [[cx - r, h, cz - r], [cx + r, h, cz - r], [cx + r, h, cz + r], [cx - r, h, cz + r]];
        sides(foot, at(0.085, 0.02), at(0.036, 0.12));
        if (!far) k.box(foot, cx - 0.095, cx + 0.095, 0, 0.02, cz - 0.095, cz + 0.095);
      }
    }
    write(WHITE, "PRESS 1", 0.055, x + 0.08, y - 0.066, z + b + 0.005);
    if (!far) for (const [u, v, l] of [[-0.3, -0.2, 0.5], [-0.1, 0.1, 0.36], [0.05, -0.35, 0.3], [-0.42, 0.3, 0.44]]) k.strip("#a4b0b6", [x + u, z + v], [x + u + l, z + v + 0.04], 0.012, y + 0.004);
  }

  /** empty dark steel frame, waits for a bin: square tubes on bell feet, pins at the corners */
  function trolley(x, z, w, d) {
    const [c, a, b] = ["#3d4345", w / 2, d / 2];
    for (const e of [-1, 1]) {
      k.box(c, x - a, x + a, 0.21, 0.27, ...span(z + e * b, z + e * (b - 0.06)));
      k.box(c, ...span(x + e * a, x + e * (a - 0.06)), 0.21, 0.27, z - b + 0.06, z + b - 0.06);
      for (const s of [-1, 1]) {
        const [cx, cz] = [x + e * (a - 0.035), z + s * (b - 0.035)];
        if (far) { k.box(c, cx - 0.04, cx + 0.04, 0, 0.21, cz - 0.04, cz + 0.04); continue; }
        k.box("#4b5254", cx - 0.042, cx + 0.042, 0.14, 0.38, cz - 0.042, cz + 0.042);
        const at = (o, h) => [[cx - o, h, cz - o], [cx + o, h, cz - o], [cx + o, h, cz + o], [cx - o, h, cz + o]];
        sides("#4b5254", at(0.085, 0.02), at(0.045, 0.14));
        k.box("#2c3133", cx - 0.09, cx + 0.09, 0, 0.02, cz - 0.09, cz + 0.09);
      }
    }
    if (far) return;
    k.box(c, x + 0.1, x + 0.15, 0.215, 0.262, z - b + 0.06, z + b - 0.06);
    k.box(c, x - a + 0.06, x + 0.1, 0.22, 0.255, z - 0.02, z + 0.02);
  }

  /** three rows of arc shaped sheets in a green bin, one behind the other along x */
  function arcSheets(x, z) {
    if (far) return;
    [[-0.262, 0.705, -0.02], [0, 0.735, 0.03], [0.262, 0.7, 0]].forEach(([v, y, o]) => {
      const [x0, n, m, d] = [x + o - 0.54, 36, 8, 0.03];
      const arc = (u, q) => Array.from({ length: m + 1 }, (_, i) => [u, y + q * Math.sin((i * Math.PI) / m), z + v + q * Math.cos((i * Math.PI) / m)]);
      const skin = (c, a, b) => { for (let i = 0; i < m; i++) k.quad(c, [a[i], a[i + 1], b[i + 1], b[i]]); };
      for (let i = 0; i < n; i++) skin(i % 3 ? "#b9bfc3" : "#989fa4", arc(x0 + i * d, 0.128), arc(x0 + (i + 1) * d, 0.118));
      for (const u of [x0, x0 + n * d]) { // the open end: edge of the last sheet, dark behind it
        skin("#d3d8da", arc(u, u === x0 ? 0.128 : 0.118), arc(u, 0.095));
        skin("#5a6166", arc(u, 0.095), arc(u, 0));
      }
      k.box("#6a7175", x0, x0 + n * d, y - 0.3, y, z + v - 0.125, z + v + 0.125);
    });
  }

  /** two lanes of white rollers for empty totes, portal with the sign at the walkway */
  function emptyBoxRack(x0, x1, z0, z1) {
    const [y, high, xm, zm] = [0.34, 2.38, (x0 + x1) / 2, (z0 + z1) / 2];
    const side = y + 0.26;
    for (const x of [x0, xm, x1]) {
      const inner = x === xm;
      for (const z of [z0, zm, z1]) {
        pipe([x, 0, z], [x, inner ? y + 0.1 : z === z1 ? high : side, z]);
        for (const h of [y - 0.065, 0.17]) joint(x, h, z);
        if (!inner) joint(x, side, z);
      }
      pipe([x, y - 0.065, z0], [x, y - 0.065, z1]);
      if (!inner) pipe([x, side, z0], [x, side, z1]);
    }
    for (const z of [z0, zm, z1]) for (const h of [y - 0.065, 0.17]) pipe([x0, h, z], [x1, h, z]);
    pipe([x0, high, z1], [x1, high, z1], 0.022);
    joint(x0, high, z1);
    joint(x1, high, z1);
    if (!far) for (const [x, c] of [[x0, "#e2b92b"], [x1, "#c9302e"]]) tube(c, [x, 1.7, z1], [x, 1.74, z1], 0.024, 8); // tape marks
    const lanes = [(x0 + xm) / 2, (xm + x1) / 2];
    for (const c of lanes) for (const u of [c - 0.13, c + 0.13]) {
      k.box("#8d9397", u - 0.032, u + 0.032, y - 0.04, y - 0.014, z0 + 0.03, z1 - 0.03);
      if (!far) for (let z = z0 + 0.07; z < z1 - 0.05; z += 0.06) for (const s of [-1, 1]) k.quad(s > 0 ? "#f1f2f0" : "#d5d8d8", [[u - 0.027, y - 0.014, z + s * 0.024], [u + 0.027, y - 0.014, z + s * 0.024], [u + 0.027, y, z], [u - 0.027, y, z]]);
    }
    const [s, g] = ["CHR-STM", "CHR-GM"];
    stack(lanes[0], z1 - 1.12, y, 7, { along: "z", names: [s], face: "+z" });
    stack(lanes[1], z1 - 0.66, y, 7, { along: "z", names: ["", s, s, g, s, g, s], face: "+z" });
    // sign under the beam with the picture of a tote
    const [w, f, v] = [0.3, z1 + 0.03, high - 0.36];
    k.box(BLUE, xm - w, xm + w, high - 0.41, high - 0.05, f, f + 0.008);
    card(WHITE, xm - w + 0.03, xm + w - 0.03, high - 0.385, high - 0.12, f + 0.014);
    if (far) return;
    write(INK, "EMPTY BOX", 0.07, xm, high - 0.21, f + 0.019, 0.46);
    k.quad("#4a5056", [[xm - 0.07, v + 0.02, f + 0.019], [xm + 0.07, v + 0.02, f + 0.019], [xm + 0.045, v + 0.11, f + 0.019], [xm - 0.045, v + 0.11, f + 0.019]]);
    card("#24282c", xm - 0.07, xm + 0.07, v - 0.015, v + 0.02, f + 0.019);
    for (const e of [-0.15, 0.15]) k.box(CAST, xm + e - 0.004, xm + e + 0.004, high - 0.052, high + 0.03, f, f + 0.006);
  }

  /** big white board on legs + air tank, left of ZONE C in front of the neighbour's fence */
  function boardAndTank(x0, x1, z, tx) {
    k.box(BLUE, x0, x1, 0.5, 1.8, z - 0.02, z);
    card(WHITE, x0 + 0.025, x1 - 0.025, 0.74, 1.74, z + 0.006);
    for (const x of [x0 + 0.05, x1 - 0.05]) { k.box("#3b4046", x - 0.018, x + 0.018, 0.03, 0.5, z - 0.018, z + 0.016); k.box("#3b4046", x - 0.018, x + 0.018, 0, 0.03, z - 0.12, z + 0.25); }
    const tz = FENCE + 0.31;
    const PAINT = "#41606f";
    const [r, m] = [0.27, far ? 8 : 24];
    const ring = (q, y) => Array.from({ length: m }, (_, i) => [tx + q * Math.cos((i * 2 * Math.PI) / m), y, tz + q * Math.sin((i * 2 * Math.PI) / m)]);
    const skin = [[0.2, 0.1], [r, 0.16], [r, 1.08], ...(far ? [[0.16, 1.2]] : [[0.262, 1.12], [0.235, 1.16], [0.17, 1.2], [0.08, 1.222]])].map(([q, y]) => ring(q, y));
    for (let i = 1; i < skin.length; i++) sides(PAINT, skin[i - 1], skin[i]);
    skin.at(-1).forEach((p, i, l) => k.tri(PAINT, [[tx, 1.225, tz], p, l[(i + 1) % m]]));
    for (const e of far ? [] : [-1, 1]) k.box("#2c4452", tx + e * 0.16 - 0.02, tx + e * 0.16 + 0.02, 0, 0.13, tz - 0.02, tz + 0.02);
    if (far) return;
    tube("#385462", [tx, 1.075, tz], [tx, 1.085, tz], r + 0.004, 24); // weld seam
    tube("#8d9498", [tx + 0.24, 0.98, tz + 0.15], [tx + 0.24, 0.98, tz + 0.18], 0.035); // gauge
    disc(WHITE, tx + 0.24, 0.98, tz + 0.184, 0.028, 12);
    const [f, w] = [z + 0.01, x1 - x0 - 0.05];
    const cols = [0, 0.3, 0.48, 0.66, 0.83, 1];
    for (const q of cols) card("#d04a78", x0 + 0.025 + w * q - 0.003, x0 + 0.025 + w * q + 0.003, 0.74, 1.74, f);
    for (const y of [0.74, 1.08, 1.4, 1.7, 1.735]) card("#d04a78", x0 + 0.025, x1 - 0.025, y, y + 0.006, f + 0.004);
    // rests of tape where cards were
    for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) { const [x, y, q] = [x0 + 0.05 + w * cols[i], 0.79 + j * 0.102, (j * 37 + i * 13) % 7]; card(q % 3 ? "#c9a063" : "#ddd3ae", x + q * 0.012, x + 0.04 + q * 0.018, y, y + (q % 2 ? 0.02 : 0.012), f); }
  }

  /** top rail of an opening · low = mesh stays above that height: a part on the belt fits under it */
  function header([x0, x1, z], low) {
    const [a, b] = [x0 + 0.02, x1 - 0.02];
    for (const y of low ? [low, TOP - 0.03] : [TOP - 0.03]) k.box("yellow", a, b, y, y + 0.03, z - 0.015, z + 0.015);
    if (far || !low) return;
    for (let x = x0 + 0.12; x < b; x += 0.1) k.wire("eq_mesh", [x, low + 0.03, z], [x, TOP - 0.03, z]);
    for (let y = low + 0.15; y < TOP - 0.06; y += 0.15) k.wire("eq_mesh", [a, y, z], [b, y, z]);
  }

  /* ---------- ZONE C ---------- */
  zoneSign("ZONE : C", 118.43, 118.4);
  const n = FENCE + 0.016; // notice panel
  k.box(BLUE, 118.9, 119.32, 1.22, 1.94, n - 0.01, n);
  paper(118.93, 119.29, 1.64, 1.91, n + 0.006, { head: "#79b8dd", rows: 7, cols: 4 });
  card(WHITE, 118.93, 119.27, 1.42, 1.61, n + 0.006);
  write(BLUE, "กำลังผลิตชิ้นงาน", 0.036, 119.1, 1.535, n + 0.011, 0.3);
  write(BLUE, "GUIDE CABLE-640A", 0.036, 119.1, 1.46, n + 0.011, 0.31);
  card(WHITE, 118.97, 119.23, 1.25, 1.39, n + 0.006);
  write("#a03a6a", "Work Load Zone C", 0.025, 119.1, 1.35, n + 0.011, 0.23);
  write(INK, "3.79", 0.032, 119.1, 1.295, n + 0.011);
  // the straps of the chutes stand in front of them: 23 % and 75 % of the length
  chutePlate(119.78, 1.0, [["CHUTER K/B", 0.048, INK], ["ZONE (C)", 0.03, INK]], chute([118.98, 0.95], [120.6, 1.3], 119.42, DAY));
  chute([119.02, 0.8], [120.6, 0.47], 120.15, ["17:15-18:00", "18:00-19:00", "19:00-20:00"].map((t) => [t, TIME]));
  for (const [x, y0, y1] of far ? [] : [[119.34, 0.86, 1.07], [120.24, 0.68, 1.27]]) k.box("#7f8f95", x, x + 0.055, y0, y1, CHUTE + 0.004, CHUTE + 0.016);
  boardAndTank(116.6, 118.12, FENCE + 0.14, 118.46);
  const [end, near] = [C.bin.x + 0.4, C.bin.z + 0.47]; // right front corner of the rack: the tote stands in its right bay
  pipeRack(end - 2.5, end - 0.78, end, near - 0.94, near);
  partTote(C.bin);
  orangeBox(end - 1.1, near + 0.075);
  loosePipes(end, near - 0.2);
  header(OPENINGS[0], 1.46);
  beltAndChute(C);
  // yellow corner marks on the floor [x, z, arm to x, arm to z]
  for (const [x, z, u, v] of [[120.75, -14.02, -1, -1], [121.85, -14.3, 1, -1], [122.35, -14.85, 1, -1], [122, -13.85, -1, -1], [119.75, -13.9, 1, 1]]) {
    k.box(YELLOW, ...span(x, x + u * 0.16), 0.03, 0.034, ...span(z, z + v * 0.05));
    k.box(YELLOW, ...span(x, x + u * 0.05), 0.03, 0.034, ...span(z + v * 0.05, z + v * 0.16));
  }
  buttons(122.28, 1.36);
  infoBoard(122.42, 123.3);
  k.box("#eef0ee", 122.4, 123.26, 1.6, 1.64, FENCE + 0.004, FENCE + 0.06); // lamp over the board
  mark(NIGHT, 122.41, 123.25, 1.61, 1.63, FENCE + 0.065);
  greenTable(122.2, 122.98, -15.92, -15.46);
  ppeSigns(121.52);
  counter(123.3, -15.93, 0.18);
  greenTotes(123.92, -14.95);

  /* ---------- ZONE B ---------- */
  zoneSign("ZONE : B", 124.84, 124.66);
  counter(125.2, -15.75, -0.1);
  chutePlate(125.95, 1.32, [["CHUTER K/B", 0.048, INK], ["Press#2, Zone B", 0.032, BLUE]], chute([124.92, 1.3], [127, 1.02], 126.55, ["16:00-17:00", "17:15-18:00", "18:00-19:00"].map((t) => [t, NIGHT])));
  chute([124.92, 0.78], [127, 0.9], 125.5, [...DAY.slice(3), ["17:15-18:00", NIGHT]]);
  strap(126.2, 0.88, 1.5);
  roundFan(126.42, 1.82, -16.02, 0.25);
  k.box("#a9b0b2", 125.78, 125.98, 1.84, 2.1, FENCE + 0.004, FENCE + 0.02); // plate at the top rail
  steelTable(126.2, 126.98, -15.95, -15.45);
  header(OPENINGS[1]);
  hood(126.98, 128.7);
  straightSlide(B);
  steelBin(B.bin);
  k.box(BLUE, 128.06, 128.5, 1.18, 1.52, FENCE - 0.01, FENCE); // Q-Point sheet under the hood
  k.box(CAST, 128.06, 128.6, 1.5, 1.51, FENCE - 0.02, FENCE - 0.01); // its bar to the post
  paper(128.07, 128.49, 1.19, 1.49, FENCE + 0.006);
  write(BLUE, "Q-Point", 0.032, 128.28, 1.45, FENCE + 0.011);
  for (const [u, y, w] of [[0.03, 1.36, 0.08], [0.03, 1.28, 0.08], [0.03, 1.21, 0.1], [0.15, 1.21, 0.1], [0.28, 1.21, 0.1], [0.31, 1.34, 0.08]]) mark("#d8545a", 128.07 + u, 128.07 + u + w, y, y + 0.05, FENCE + 0.011);
  mark("#a9b7c4", 128.2, 128.36, 1.29, 1.4, FENCE + 0.011);
  for (const y of far ? [] : [1, 1.25]) { // sockets on the post
    k.box("#e3e4e0", 128.62, 128.72, y, y + 0.14, FENCE + 0.004, FENCE + 0.06);
    k.box(INK, 128.65, 128.69, y + 0.05, y + 0.09, FENCE + 0.06, FENCE + 0.064);
  }
  ncStand(128.76, 129.46, -16, -15.6);
  emptyBoxRack(129.58, 130.58, -15.85, -14.17);
  k.frame(FLOOR, 129.5, 130.66, -15.99, -14.06, 0.06, 0.036);
  // on the floor, about 0.7 m to walk between the groups
  trolley(125.75, -14.55, 1.1, 0.8);
  greenBin(k, far, 125.9, -13.05, { casters: false, discs: far });
  arcSheets(125.9, -13.05);
  for (const y of [0, 0.85]) greenBin(k, far, 128.35, -12.75, { along: "z", casters: false, y });
  steelPallet(130, -13, 1.12, 1.2);
  k.frame(FLOOR, 129.33, 130.65, -13.7, -12.3, 0.06, 0.036);
  // orange line around the working area, beside the grey road · 14 mm over the one along the cell
  const turn = [[124.42, -18.4], [124.42, -12.75], [125.25, -11.92], [130.4, -11.92], [130.76, -12.28], [130.76, -16.3]];
  for (let i = 1; i < turn.length; i++) k.strip(LINE, turn[i - 1], turn[i], 0.08, 0.044);
  return k.out("area_F5_zone_out", true);
}
