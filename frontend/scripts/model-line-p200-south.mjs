// PRESS 1, row of PM-200-16: line of PM-200-16 at the south end (bay F2) · drawn from นนท์'s photos 96, 97 and video a (2026-12-17) · used by model-line-edits.mjs
//   +X = aisle side of the row, +Z = north. The press has its own button stand, lamp pole, sign and cabinet (catalog model): not drawn here.
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { barFence, frameFan, post, scannerStand, sheet } from "./model-line-p200-mid.mjs";
import { props } from "./model-line-props.mjs";

const [BLACK, IRON, STEEL, GREY, GREY2, CREAM, PAPER, INK] = ["#1a1c1e", "#33373a", "#8f9699", "#7a8387", "#667074", "#ddd8c6", "#f2f3f0", "#1a1c1f"];
const [RUSTRED, RUSTRED2, RUST, RUST2, YELLOW, RED, BLUE, PINK, LEMON] = ["#5b2320", "#743029", "#7c5f46", "#5f4a3a", "#e0a41c", "#b51f24", "#1f5fb8", "#eda3bd", "#e3e27a"];
const [COIL, COIL2, FACE, FACE2, STRAP, ORANGE, WEAR] = ["#8b9194", "#a3a9ac", "#777d80", "#676d70", "#1f2224", "#e0772a", "#4c5552"];
const noise = (...v) => { const s = Math.sin(v.reduce((t, n, i) => t + n * (12.99 + i * 41.3), 1.7)) * 43758.5; return s - Math.floor(s); };

/** bent tube through the points (hoses, cables) · 8 sides */
function tube(k, c, pts, r) {
  const path = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b, d, e] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    for (let n = 0; n < 5; n++) { const t = n / 5; path.push(b.map((v, q) => 0.5 * (2 * v + (d[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * d[q] - e[q]) * t * t + (3 * v - a[q] - 3 * d[q] + e[q]) * t ** 3))); }
  }
  path.push(pts.at(-1));
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const unit = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };
  let e = null;
  const rings = path.map((c0, i) => {
    const d = unit((path[i + 1] ?? c0).map((v, q) => v - (path[i - 1] ?? c0)[q]));
    const f = unit(cross(d, e ?? (Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])));
    e = cross(f, d);
    return Array.from({ length: 8 }, (_, n) => c0.map((v, q) => v + r * (e[q] * Math.cos((n * Math.PI) / 4) + f[q] * Math.sin((n * Math.PI) / 4))));
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let n = 0; n < 8; n++) k.quad(c, [rings[i][n], rings[i][(n + 1) % 8], rings[i + 1][(n + 1) % 8], rings[i + 1][n]]);
}

/** floor lines of the friend's plant that run through the press and the new things · every triangle of floor_lanes / web_M_LinePaint_Yellow inside a box goes */
export const DROP_P200S = [
  { box: [34.4, 38.6, -44.3, -44.1], tris: 2, m2: 0.405 },
  { box: [38.3, 42.22, -44.3, -42.9], tris: 8, m2: 0.535 },
];
/** PLAY: chute of PM-200-16 and the empty tote under it (inside bottom) */
export const CHUTE_16 = { top: [39.42, 1.12, -42.9], bottom: [40.6, 0.9, -42.66], tote: [40.75, 0.755, -42.62] };

/** what can be moved in LAYOUT (see model-line-move.mjs) · the board on the column stays */
export const MOVE = [
  { id: "FX-P16-POST", name: "PROGRESSIVE POST PM-200-16", th: "บอร์ดคัมบัง PM-200-16", box: [39.88, 40.68, -36.72, -36.1], not: (p) => p.lo[2] < -36.7 && p.hi[1] - p.lo[1] > 1.2 },
  { id: "FX-P16-TOTES-1", name: "TOTE STACK 1", th: "กองกล่องดำ 1", box: [37.38, 37.86, -36.63, -36.26] },
  { id: "FX-P16-TOTES-2", name: "TOTE STACK 2", th: "กองกล่องดำ 2", box: [37.87, 38.34, -36.63, -36.26] },
  { id: "FX-P16-DESK", name: "PAPER TABLE", th: "โต๊ะเอกสาร", box: [38.6, 39.22, -36.67, -36.24] },
  { id: "FX-P16-FENCE-N", name: "FENCE FEEDER NORTH", th: "รั้วฟีดเดอร์ ด้านเหนือ", box: [37.2, 40.85, -36.84, -36.66] },
  { id: "FX-P16-FENCE-W", name: "FENCE FEEDER BACK", th: "รั้วฟีดเดอร์ ด้านหลัง", box: [37.2, 37.4, -41.8, -36.74] },
  { id: "FX-P16-SCANNER", name: "SCANNER STAND", th: "ขาตั้งเครื่องสแกน", box: [40.68, 41.16, -40.06, -39.5] },
  { id: "FX-P16-FENCE-E", name: "FENCE + CHUTER K/B", th: "รั้วทางเดิน + ราง K/B", box: [40.64, 40.96, -39.48, -36.74] },
  { id: "FX-P16-CHUTE", name: "PART CHUTE", th: "รางชิ้นงานลงกล่อง", box: [39.36, 40.66, -43.02, -42.54], y: [0.86, 1.2] },
  { id: "FX-P16-PARTBOX", name: "RED BOX + 2 TOTES", th: "กระบะแดง + กล่องรับงาน", box: [40.42, 41.34, -43.0, -41.6] },
  { id: "FX-P16-PALLET", name: "TOTE PALLET", th: "พาเลทกล่องดำ", box: [41.02, 41.98, -44.52, -43.38] },
  { id: "FX-P16-TOTES-3", name: "TOTE STACK 3", th: "กองกล่องดำ 3", box: [41.17, 41.68, -44.91, -44.53] },
  { id: "FX-P16-SCRAP", name: "SCRAP BIN", th: "ถังเศษเหล็ก", box: [39.92, 40.85, -45.26, -44.31], y: [0, 1.2] },
  { id: "FX-P16-COIL-1", name: "COIL STAND", th: "แท่นวางคอยล์", box: [37.68, 39.02, -46.58, -44.42] },
  { id: "FX-P16-COIL-2", name: "COIL FRAME", th: "โครงเหล็กใส่คอยล์", box: [39.35, 40.65, -46.31, -45.33] },
  { id: "FX-P16-BIN-Y", name: "YELLOW BIN", th: "กระบะเหลือง", box: [36.74, 37.42, -45.34, -44.65] },
  { id: "FX-P16-BIN-R", name: "RED BIN", th: "กระบะแดงเล็ก", box: [36.74, 37.42, -46.03, -45.34] },
  { id: "FX-P16-FAN", name: "FAN", th: "พัดลม", box: [39.48, 40.1, -44.87, -44.03], y: [1.85, 2.6] },
  { id: "FX-P16-CABINET", name: "ELECTRIC CABINET", th: "ตู้ไฟข้างเครื่อง", box: [38.0, 39.6, -44.35, -44.06] },
];

export function p200South(far) {
  const k = kit();
  const P = props(k, far);
  feederFence(k, far, P);
  pressFront(k, far, P);
  coilStand(k, far, P, 38.35, -45.5, { along: "z", mid: -0.28, coils: [{ o: 0.4, r: 0.62, w: 1.0, film: true }] });
  if (!far) k.box("#234f8c", 37.95, 38.02, 0.002, 0.07, -46.45, -45.75);
  coilFrame(k, far, P, 40.0, -45.82);
  for (const [z, c, c2] of [[-45.0, YELLOW, "#b98312"], [-45.68, RED, "#8c171b"]]) openBin(k, far, P, 37.08, z, 0.6, 0.6, 0.14, 0.62, c, c2);
  const f = floor(far);
  return [...k.out("area_F2_p200_south", true), ...f.out("floor_point_calls", true)];
}

/** what lies flat on the floor of the row and must stay to be seen: STOP marks, lines, foot plates, paint of p200-mid and p200-north · [x0, x1, z0, z1] */
const KEEP = [
  [42.42, 43.57, -42.54, -41.2], [42.42, 43.57, -18.0, -16.65], // STOP
  [41.98, 43.6, -46.72, -45.88], [41.98, 42.12, -47.9, -46.6], // blue walkway
  [42.16, 42.34, -44.8, -16], [38.3, 42.22, -43.15, -42.95], [34, 41.85, -16.25, -16], [40.7, 41.05, -39.62, -36.7], [39.9, 41.35, -42.0, -41.1], // lines, fence, spots from above
  [40.68, 42.12, -36.14, -35.28], [40.54, 41.9, -35.29, -34.51], [40.54, 41.9, -33.79, -33.64], [39.8, 40.7, -33.75, -31.7], [40.78, 41.22, -30.05, -29.42], [40.9, 41.1, -28.17, -27.97], [39.9, 41.12, -26.72, -26.15],
  [40.9, 42.0, -25.4, -25.3], [40.43, 42.0, -24.6, -24.5], [40.9, 41.0, -25.4, -24.5], [41.9, 42.0, -25.4, -24.5], [40.48, 42.16, -21.66, -21.54], [40.9, 42.16, -21.01, -20.89], [40.62, 41.01, -20.95, -15.85], [42.04, 42.16, -20.95, -16.9], [40.9, 42.16, -20.6, -18.95], [41.2, 41.78, -18.5, -17.4], [40.9, 42.16, -17.06, -16.94],
];
/** worn paint along the whole row A, B, C: dense before the three presses and at the south corner, thin in the aisle */
function rowWear(k) {
  const MID = [-43.4, -33.2, -23.4, -46.6];
  const worn = (x, z) => Math.max(...MID.map((m, i) => Math.exp(-(((z - m) / (i === 3 ? 1.3 : 2.4)) ** 2)))) * (x > 42.3 && z > -44.6 ? 0.4 : 1) + 0.1;
  const spot = (c, x, z, a, b, turn, y, n, seed) => {
    const ring = Array.from({ length: n }, (_, i) => {
      const [q, t] = [0.5 + noise(seed, i, 3) * 0.6, (i * 2 * Math.PI) / n];
      const [u, v] = [a * q * Math.cos(t), b * q * Math.sin(t)];
      return [x + u * Math.cos(turn) - v * Math.sin(turn), y, z + u * Math.sin(turn) + v * Math.cos(turn)];
    });
    const [xs, zs] = [0, 2].map((i) => ring.map((v) => v[i]));
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const edge = ring.some(([px, , pz]) => pz < -44.6 && Math.abs(px - 42.2 - (pz + 44.75) * 0.6) < 0.14) || (z0 < -46.5 && x0 < 41.2); // the cut corner
    if (x0 < 40 || x1 > 43.5 || z0 < -47 || z1 > -16 || edge || KEEP.some((b) => x0 < b[1] && x1 > b[0] && z0 < b[3] && z1 > b[2])) return false;
    for (let i = 0; i < n; i++) k.tri(c, [[x, y, z], ring[(i + 1) % n], ring[i]]);
    return true;
  };
  const big = [];
  for (let i = 0; i < 2600 && big.length < 260; i++) {
    const r = (n) => noise(i, n, 21);
    const [x, z] = [40.05 + r(1) * 3.4, -46.95 + r(2) * 30.9];
    if (r(3) > worn(x, z)) continue;
    const a = 0.05 + r(4) ** 1.8 * 0.42;
    if (spot(WEAR, x, z, a, a * (0.3 + r(5) * 0.5), 0.9 + r(6) * 1.3, 0.036, 12, i + 300)) big.push([x, z, a]);
  }
  // flakes gather round the bare places, some show the old light green under the paint
  for (let i = 0; i < 1900; i++) {
    const r = (n) => noise(i, n, 33);
    const [x, z, a] = big[Math.floor(r(1) * big.length)];
    const [d, t, f] = [a * 0.6 + r(2) ** 2 * 0.75, r(3) * 6.3, 0.008 + r(4) ** 3 * 0.05];
    const old = i % 9 === 0;
    spot(old ? "#7fb79b" : WEAR, x + d * Math.cos(t), z + d * Math.sin(t), f, f * (0.4 + r(5) * 0.5), r(6) * 3.1, old ? 0.041 : 0.036, 5, i + 2000);
  }
}
/** orange line of the whole row (over the cream one), south end with cut corners, worn paint */
function floor(far) {
  const k = kit();
  const way = [[42.25, -16.66], [42.25, -44.7], [41.1, -46.62], [37.0, -46.62], [36.62, -46.17], [36.62, -44.2], [34.45, -44.2]];
  for (let i = 1; i < way.length; i++) {
    const [[ax, az], [bx, bz]] = [way[i - 1], way[i]];
    const [dx, dz] = [bx - ax, bz - az].map((v) => (v * 0.02) / Math.hypot(bx - ax, bz - az)); // closes the outside of the corners
    k.strip(ORANGE, [ax - (i > 1 ? dx : 0), az - (i > 1 ? dz : 0)], [bx + dx, bz + dz], 0.11, 0.042 + (i % 2) * 0.0015);
  }
  if (far) return k;
  const inside = (x, z) => x < 42.15 && x > 36.75 && z > -46.46 && (z > -44.6 || x < 42.1 + (z + 44.6) * 0.62);
  const patch = (c, x, z, a, b, y, seed) => {
    const p = Array.from({ length: 13 }, (_, n) => { const [q, t] = [0.45 + noise(seed, n) * 0.7, (n * 2 * Math.PI) / 13]; return [x + a * q * Math.cos(t), y, z + b * q * Math.sin(t)]; });
    if (p.every((v) => inside(v[0], v[2]))) for (let n = 0; n < 13; n++) k.tri(c, [[x, y, z], p[(n + 1) % 13], p[n]]);
  };
  [[41.5, -42.9, 0.5, 0.3], [41.2, -43.2, 0.42, 0.25], [40.5, -43.6, 0.4, 0.3], [41.0, -45.3, 0.35, 0.22], [40.9, -45.0, 0.3, 0.4], [39.3, -44.9, 0.4, 0.5], [39.2, -45.6, 0.16, 0.5], [41.75, -45.05, 0.2, 0.14], [41.1, -45.9, 0.26, 0.12], [40.2, -41.3, 0.25, 0.16], [41.6, -41.2, 0.2, 0.1]].forEach(([x, z, a, b], i) => patch(WEAR, x, z, a, b, 0.036, i + 3));
  for (let i = 0; i < 120; i++) {
    const t = (n) => noise(i, n, 5);
    patch(WEAR, 39.1 + t(1) * 3, -46.4 + t(2) ** 0.8 * 5.6, 0.02 + t(3) ** 3 * 0.2, 0.015 + t(4) ** 3 * 0.14, 0.036, i + 40);
  }
  for (let i = 0; i < 26; i++) { const t = (n) => noise(i, n, 8); patch("#7fb79b", 40.6 + t(1) * 1.5, -46.3 + t(2) * 2, 0.012 + t(3) * 0.03, 0.012 + t(4) * 0.02, 0.041, i + 200); }
  rowWear(k);
  // yellow tape: place of the coil stand
  for (const x of [37.86, 38.84]) for (const z of [-46.5, -44.36]) {
    k.strip(YELLOW, [x - 0.09, z], [x + 0.09, z], 0.035, 0.048);
    k.strip(YELLOW, [x, z - 0.02], [x, z + (z < -45 ? 0.16 : -0.16)], 0.035, 0.0495);
  }
  return k;
}

/** bar fence round the feeder with what hangs on it and stands before it */
function feederFence(k, far, P) {
  barFence(k, far, P, [37.3, -36.75], [40.75, -36.75], 3);
  barFence(k, far, P, [37.3, -36.83], [37.3, -41.7], 4);
  barFence(k, far, P, [40.75, -36.83], [40.75, -39.3], 2, { gate: 0 });
  post(k, far, P, 40.28, -36.46, "+z", "PM-200-16");
  scannerStand(k, far, P, 40.92, -39.72, "+x");
  // field beside the gate: lists, CHUTER K/B, pockets
  const e = P.axes(40.785, -38.68, "+x");
  const tilted = (s) => (u, y, w) => e(u, y + u * s, w);
  P.card(BLUE, e, -0.42, -0.1, 0.98, 1.33, 0.004);
  P.card(PAPER, e, -0.405, -0.115, 0.995, 1.315, 0.009);
  sheet(far, P, e, 0.0, 0.93, 0.27, 0.34, 0.012, { board: true });
  const [up, low] = [tilted(-0.22), tilted(0.3)];
  P.solid(GREY, up, -0.52, 0.42, 0.66, 0.83, 0.02, 0.05, far ? "FT" : "FKLRTD");
  P.solid(GREY, low, -0.52, 0.5, 0.4, 0.43, 0.006, 0.13, far ? "FT" : "FKLRTD");
  P.solid(GREY2, low, -0.52, 0.5, 0.43, 0.54, 0.12, 0.138, far ? "F" : "FKLRT");
  for (const u of [0.42, 0.6]) {
    P.solid(BLUE, e, u, u + 0.17, 0.6, 0.8, 0.02, 0.1, far ? "F" : "FKLRD");
    if (!far) { P.card(PAPER, e, u + 0.015, u + 0.155, 0.645, 0.72, 0.104); P.flat("#123c78", e, u + 0.01, u + 0.16, 0.79, 0.03, 0.09); }
  }
  // two tall piles of totes beside the fence, kanban tags at the corner
  for (const [x, n, tag] of [[37.62, 9, LEMON], [38.1, 11, PINK]]) {
    const z = -36.45;
    P.stack(x, z, 0.14, n, { along: "x", w: 0.44, d: 0.32, h: 0.125, tags: false, fill: far ? "" : "parts" });
    k.box(IRON, x - 0.2, x + 0.2, 0.04, 0.136, z - 0.14, z + 0.14);
    if (far) continue;
    const m = P.axes(x, z, "+z");
    for (let i = 0; i < n; i++) {
      const y = 0.14 + i * 0.125;
      P.card(i % 4 === 2 ? "#cfdfe4" : "#d7d9d6", m, -0.13, 0.07, y + 0.018, y + 0.076, 0.148, (noise(i, x) - 0.5) * 0.012);
      P.card("#6f9fb5", m, -0.12, 0.02, y + 0.06, y + 0.068, 0.153);
      P.card(tag, m, 0.125, 0.19, y + 0.015, y + 0.085, 0.168, (noise(i, 4, x) - 0.5) * 0.02);
    }
  }
  if (far) return;
  P.write("#f4f5f2", up, "5 4 3 2 1", 0.045, 0.12, 0.775, 0.054, 0.4);
  P.card(PAPER, up, -0.36, 0.12, 0.67, 0.765, 0.056);
  P.write(INK, up, "CHUTER K/B", 0.045, -0.12, 0.71, 0.06, 0.42);
  P.write(INK, up, "PM-200-16", 0.022, -0.12, 0.68, 0.06);
  for (const [t, size, y, c] of [["Work Load PM-200-16", 0.024, 1.275, INK], ["กำลังผลิตชิ้นงาน", 0.032, 1.105, INK]]) P.write(c, e, t, size, -0.26, y, 0.013, 0.26);
  for (const [u, l, y] of [[-0.33, 0.14, 1.225], [-0.35, 0.18, 1.175], [-0.32, 0.12, 1.04]]) P.card("#4d69ad", e, u, u + l, y, y + 0.009, 0.013, 0.003); // handwriting
  for (const [u, t] of [[0.505, "รอผลิต"], [0.685, "สั่งผลิต"]]) P.write(INK, e, t, 0.036, u, 0.662, 0.108, 0.12);
  k.box("#b08a3c", 40.773, 40.8, 1.28, 1.34, -38.13, -38.0); // padlock and chain of the gate
  tube(k, "#8d7a4a", [[40.79, 1.3, -38.12], [40.83, 1.2, -38.1], [40.83, 1.18, -38.02], [40.79, 1.3, -37.99]], 0.006);
  // kanban cards in the upper chute, rods between both chutes
  for (let i = 0; i < 7; i++) P.solid(i % 3 ? "#2c5a43" : "#c9cfb4", up, 0.02 + i * 0.035, 0.045 + i * 0.035, 0.8, 0.9 + noise(i) * 0.04, 0.054, 0.1, "FKLRT");
  for (const u of [-0.3, 0.2]) P.solid(GREY2, e, u, u + 0.03, 0.46, 0.8, 0.0, 0.006, "FLR");
  // shelf table with papers and a clip board between the totes and the post
  k.box(GREY, 38.62, 39.2, 0.86, 0.88, -36.68, -36.28);
  for (const x of [38.65, 39.17]) for (const z of [-36.65, -36.31]) k.box(GREY2, x - 0.012, x + 0.012, 0.002, 0.86, z - 0.012, z + 0.012);
  for (let i = 0; i < 3; i++) k.box(i % 2 ? "#e2e4e0" : PAPER, 38.68 + i * 0.03, 38.95 + i * 0.02, 0.884 + i * 0.012, 0.892 + i * 0.012, -36.6, -36.38 + i * 0.01);
  k.box(BLACK, 39.04, 39.14, 0.882, 1.02, -36.56, -36.46);
  const n = P.axes(38.9, -36.72, "+z");
  sheet(far, P, P.axes(38.9, -36.27, "+z"), -0.2, 0.5, 0.3, 0.36, 0.006);
  sheet(far, P, n, -0.02, 0.94, 0.26, 0.33, 0.01);
  // gauge tools with yellow tags on the top rail
  for (let i = 0; i < 4; i++) {
    const u = -0.62 + i * 0.13;
    P.solid(i % 2 ? STEEL : GREY2, n, u - 0.035, u + 0.035, 1.16, 1.28, 0.012, 0.045, "FKLRTD");
    P.solid(IRON, n, u - 0.012, u + 0.012, 1.1, 1.16, 0.016, 0.034, "FLRD");
    P.card(i < 3 ? "#e8d23c" : "#c9ced0", n, u - 0.03, u + 0.035, 1.03, 1.095, 0.03, 0.006);
  }
}

/** open steel box with a rim and feet · y0 = lower side, top = upper edge */
function openBin(k, far, P, x, z, w, d, y0, top, c, c2, inside = top - 0.06) {
  const m = P.axes(x, z, "+x");
  const [a, b, t] = [d / 2, w / 2, 0.03]; // u runs along z
  P.solid(c, m, -a, a, y0, top, -b, b, "FKLR");
  P.flat(c2, m, -a + t, a - t, far ? inside : y0 + 0.04, -b + t, b - t);
  if (far) return;
  P.solid(c2, m, -a + t, a - t, y0 + 0.04, top, -b + t, b - t, "FKLR");
  for (const s of [-1, 1]) {
    P.flat(c, m, -a, a, top, s > 0 ? b - t : -b, s > 0 ? b : -b + t);
    P.flat(c, m, s > 0 ? a - t : -a, s > 0 ? a : -a + t, top, -b + t, b - t);
    for (const u of [-0.28, 0.28]) P.solid(c2, m, u * d - 0.015, u * d + 0.015, y0 + 0.02, top - 0.03, s > 0 ? b : -b - 0.012, s > 0 ? b + 0.012 : -b, s > 0 ? "FLRTD" : "KLRTD");
    for (const u of [-0.25, 0.25]) P.solid(IRON, m, u * d - 0.09, u * d + 0.09, y0 - 0.045, y0 - 0.004, s * (b - 0.05) - 0.03, s * (b - 0.05) + 0.03, "FKLRD");
    for (const e of [-1, 1]) {
      P.solid(c2, m, s * a - 0.025, s * a + 0.025, 0.05, top + 0.02, e * b - 0.025, e * b + 0.025, "FKLRT");
      P.solid(IRON, m, s * (a - 0.03) - 0.05, s * (a - 0.03) + 0.05, 0.002, 0.05, e * (b - 0.03) - 0.05, e * (b - 0.03) + 0.05, "FKLRT");
    }
  }
}

/** what stands before the press, between its opening (free up to x 40.4) and the orange line */
function pressFront(k, far, P) {
  const [X, Z] = [40.86, -42.3];
  openBin(k, far, P, X, Z, 0.8, 1.3, 0.1, 0.68, RUSTRED, RUSTRED2, 0.66);
  if (!far) {
    const m = P.axes(X, Z, "+x");
    for (const y of [0.2, 0.62]) P.solid(RUSTRED2, m, -0.62, 0.62, y, y + 0.035, 0.402, 0.414, "FTDLR");
    for (const u of [-0.52, 0, 0.5]) P.solid(BLACK, m, u - 0.02, u + 0.02, 0.682, 0.712, -0.4, 0.4, "FKLRTD"); // bars that carry the totes
    P.solid(BLACK, m, -0.48, -0.02, 0.682, 0.712, -0.3, -0.27, "FKTD");
  }
  // totes on the box: the one under the chute stays empty (PLAY fills it)
  for (const [z, full] of [[CHUTE_16.tote[2], false], [-42.02, true]]) P.stack(40.8, z, 0.716, 1, { along: "z", w: 0.48, d: 0.36, h: 0.14, tags: false, fill: full ? "parts" : "" });
  if (!far) {
    for (let i = 0; i < 12; i++) { const [a, b, c] = [(noise(i, 1) - 0.5) * 0.24, (noise(i, 2) - 0.5) * 0.36, 0.03 + noise(i, 3) * 0.05]; k.tri(i % 3 ? "#e6eaec" : "#c3cacd", [[40.8 + a - c, 0.79, -42.02 + b], [40.8 + a, 0.83 + c * 0.6, -42.02 + b + c * 0.3], [40.8 + a + c, 0.79, -42.02 + b - c]]); }
    const b = P.axes(X + 0.418, -42.78, "+x");
    P.solid("#e9edef", b, -0.07, 0.07, 0.12, 0.62, 0.002, 0.03, "FKLRTD"); // white bags at the corner
    P.face("#cdd4d8", b, [[0.07, 0.2, 0.012], [0.17, 0.16, 0.04], [0.12, 0.6, 0.02], [0.07, 0.62, 0.012]]);
    P.face("#f4f6f7", b, [[-0.06, 0.62, 0.034], [0.1, 0.62, 0.034], [0.06, 0.7, 0.01], [-0.02, 0.7, 0.01]]);
  }
  // chute from the die to the tote
  const [t, b] = [CHUTE_16.top, CHUTE_16.bottom];
  const l = Math.hypot(b[0] - t[0], b[2] - t[2]);
  const c = (u, y, w) => [t[0] + (b[0] - t[0]) * w - ((b[2] - t[2]) / l) * u, t[1] + (b[1] - t[1]) * w + y, t[2] + (b[2] - t[2]) * w + ((b[0] - t[0]) / l) * u];
  P.solid("#9fa6a9", c, -0.08, 0.08, -0.008, 0, 0, 1, far ? "T" : "FKLRTD");
  for (const s of [-1, 1]) P.solid(GREY, c, s * 0.08 - 0.004, s * 0.08 + 0.004, 0.0, 0.05, 0, 1, far ? "L" : "FKLRT");
  if (!far) P.solid(YELLOW, c, -0.086, 0.086, -0.012, 0.054, 0.92, 0.985, "LRD");

  // steel pallet with feet: a tall and a low pile of totes, one more pile on the floor beside it
  const top = P.steelPallet(41.5, -43.95, { w: 0.82, d: 1.0, y: 0.22, post: 0.06, rim: 0.01, color: "#4b5052" });
  if (!far) P.flat("#5d6263", P.axes(41.5, -43.95, "+z"), -0.38, 0.38, top + 0.016, -0.47, 0.47); // worn grey sheet
  const NAMES = ["CHR-TGT", "CHR-TGT", "CHR-TGT", "CHI1-CHI2", "CHR-TGT", "CHR-TGT", "CHR-GM", "CHI1-CHI2", "CHR-STM", "CHR-TGT"];
  for (const [x, z, y, n, fill] of [[41.33, -44.2, top + 0.014, 10, "parts"], [41.63, -43.84, top + 0.014, 4, "paper"], [41.42, -44.72, 0.002, 6, ""]]) {
    P.stack(x, z, y, n, { along: "x", w: 0.46, d: 0.34, h: 0.12, tags: false, fill: far ? "" : fill });
    if (far) continue;
    const [e, s] = [P.axes(x, z, "+x"), P.axes(x, z, "-z")];
    for (let i = 0; i < n; i++) {
      const q = y + i * 0.12;
      const name = n === 6 ? ["", "CHR-HMMT", "CHI1-A", "", "CHR-TGT", ""][i] : NAMES[i];
      if (name) P.write("#dfe2de", e, name, 0.038, (noise(i, x) - 0.5) * 0.03, q + 0.026, 0.226, 0.22);
      // card pocket: a frame of wire with or without its card, yellow kanban at the corner
      const u = (noise(i, 2, x) - 0.5) * 0.02;
      const tilt = (noise(i, 3, x) - 0.5) * 0.01;
      for (const [u0, u1, v0, v1] of [[-0.09, 0.07, 0.016, 0.023], [-0.09, 0.07, 0.062, 0.069], [-0.09, -0.083, 0.023, 0.062], [0.063, 0.07, 0.023, 0.062]]) P.card("#b4b8b6", s, u + u0, u + u1, q + v0, q + v1, 0.156, tilt);
      if (i % 3) P.card("#d9dbd6", s, u - 0.08, u + 0.05, q + 0.025, q + 0.06, 0.153, tilt);
      if (n > 6 || i > 1) P.card(LEMON, s, 0.145, 0.205, q + 0.016, q + 0.075, 0.158 + noise(i, 5) * 0.004, (noise(i, 4, x) - 0.5) * 0.014);
    }
  }
  if (!far) { k.box("#b58a55", 41.22, 41.36, top + 0.014, top + 0.1, -43.7, -43.58); k.box("#e0772a", 41.24, 41.3, top + 0.1, top + 0.13, -43.67, -43.6); k.box(PAPER, 41.31, 41.35, top + 0.1, top + 0.17, -43.66, -43.62); }
  // scrap bin with shavings at the corner of the press
  openBin(k, far, P, 40.38, -44.78, 0.84, 0.86, 0.1, 0.78, "#3a3f41", "#26292b", 0.7);
  if (!far) {
    k.quad("#5c6164", [[40.0, 0.62, -45.17], [40.0, 0.62, -44.39], [40.76, 0.62, -44.39], [40.76, 0.62, -45.17]]);
    for (let i = 0; i < 110; i++) { // curled shavings
      const r = (n) => noise(i, n, 11);
      const [x, z, a, q, w] = [40.08 + r(1) * 0.6, -45.08 + r(2) * 0.6, r(3) * 6.3, 0.016 + r(4) * 0.02, 0.008 + r(5) * 0.012];
      const h = 0.66 + (0.1 - Math.hypot(x - 40.38, z + 44.78) * 0.16) * (0.4 + r(6));
      const at = (t, e) => [x + q * Math.cos(t) * Math.cos(a) + e * Math.sin(a), h + q * Math.sin(t) + t * 0.002, z + q * Math.cos(t) * Math.sin(a) - e * Math.cos(a)];
      for (let t = 0; t < 5; t++) k.quad(["#c9ced1", "#9aa1a4", "#7c8386"][i % 3], [at(t, -w), at(t + 1, -w), at(t + 1, w), at(t, w)]);
    }
    for (let i = 0; i < 90; i++) {
      const r = (n) => noise(i, n, 9);
      const [x, z, a, s] = [40.06 + r(1) * 0.64, -45.11 + r(2) * 0.66, r(3) * 6.3, 0.03 + r(4) * 0.05];
      const h = 0.63 + (0.1 - Math.hypot(x - 40.38, z + 44.78) * 0.16) * (0.5 + r(5));
      k.tri(["#b9bfc2", "#8d9497", "#d6dadc"][i % 3], [[x - s * Math.cos(a), h, z - s * Math.sin(a)], [x + s * Math.cos(a), h + 0.01, z + s * Math.sin(a)], [x + s * 0.4 * Math.sin(a), h + 0.035, z - s * 0.4 * Math.cos(a)]]);
    }
  }

  // board on an arm at the column: press section 1, production department 1
  const v = P.axes(36.9, -42.62, "+x");
  P.solid("#1d4f8f", v, -0.34, 0.34, 1.86, 2.36, -0.012, 0.004, far ? "FK" : "FKLRTD");
  P.card(PAPER, v, -0.31, 0.31, 1.885, 2.3, 0.009);
  if (!far) {
    for (const [u0, u1, y0, y1] of [[-0.295, 0.295, 1.9, 1.905], [-0.295, 0.295, 2.28, 2.285], [-0.295, -0.29, 1.905, 2.28], [0.29, 0.295, 1.905, 2.28]]) P.card("#d8a3a0", v, u0, u1, y0, y1, 0.013);
    for (const [t, y] of [["หน่วยงานปั๊ม 1", 2.18], ["แผนกผลิต 1", 2.075], ["ฝ่ายผลิตและบริหารคุณภาพ", 1.965]]) P.write("#2b3f73", v, t, 0.055, 0, y, 0.013, 0.54);
    P.pipe([36.9, 2.44, -42.22], [36.9, 2.44, -43.02], 0.012, "#b08a5a");
    for (const z of [-42.4, -42.84]) k.wire("#e6e7e2", [36.9, 2.44, z], [36.896, 2.36, z], 0.006);
  }

  // on the south side of the press: electric cabinet, small box with lamps, fan on an arm
  const s = P.axes(0, 0, "-z"); // u = -x, out = -z
  P.solid(CREAM, s, -38.5, -38.02, 0.95, 1.85, 44.075, 44.3, far ? "FLRT" : "FKLRTD");
  if (!far) {
    P.solid("#c4beaa", s, -38.47, -38.05, 0.98, 1.82, 44.3, 44.308, "FLRTD");
    P.solid(GREY2, s, -38.12, -38.09, 1.34, 1.44, 44.308, 44.33, "FKLRTD");
    P.card(PAPER, s, -38.4, -38.24, 1.06, 1.11, 44.312);
    for (let i = 0; i < 3; i++) P.card(i ? "#4b5155" : RED, s, -38.14, -38.1, 1.56 + i * 0.06, 1.59 + i * 0.06, 44.312);
    P.solid(CREAM, s, -39.58, -39.3, 0.86, 1.12, 44.1, 44.2, "FKLRTD");
    P.face(YELLOW, s, [[-39.5, 0.94, 44.204], [-39.38, 0.94, 44.204], [-39.44, 1.04, 44.204]]);
    for (const [u, c2] of [[-39.55, "#35d06a"], [-39.55, "#2c9a58"]].map(([u0, c0], i) => [u0 + i * 0.05, c0])) P.card(c2, s, u, u + 0.025, 1.07, 1.095, 44.204);
    for (const [u, y, w, h] of [[-39.28, 1.22, 0.1, 0.16], [-39.16, 1.6, 0.16, 0.22], [-38.96, 1.6, 0.13, 0.17]]) sheet(far, P, s, u, y, w, h, 44.1);
    tube(k, BLACK, [[39.5, 0.86, -44.15], [39.5, 0.72, -44.17], [39.4, 0.64, -44.2], [39.1, 0.72, -44.24], [38.8, 0.66, -44.25], [38.5, 0.74, -44.24], [38.45, 0.95, -44.2]], 0.014);
    tube(k, BLACK, [[39.46, 0.86, -44.15], [39.45, 0.66, -44.18], [39.3, 0.56, -44.22], [38.7, 0.58, -44.25], [38.4, 0.8, -44.22], [38.4, 0.95, -44.2]], 0.012);
    tube(k, BLACK, [[38.12, 0.95, -44.2], [38.1, 0.6, -44.24], [38.2, 0.4, -44.26], [38.28, 0.6, -44.22], [38.24, 0.95, -44.2]], 0.018);
    tube(k, BLACK, [[39.98, 2.24, -44.44], [39.9, 2.42, -44.3], [39.75, 2.5, -44.15], [39.5, 2.46, -44.1]], 0.012); // cable of the fan
    for (const x of [38.14, 38.38]) for (const y of [0.97, 1.8]) k.box(GREY2, x - 0.012, x + 0.012, y, y + 0.024, -44.318, -44.309);
    // air hoses and a small chute on the press table
    const HOSE = "#8a5a34";
    tube(k, HOSE, [[39.2, 1.14, -43.3], [39.35, 1.26, -43.5], [39.55, 1.1, -43.7], [39.66, 0.8, -43.8], [39.6, 0.6, -43.9]], 0.009);
    tube(k, HOSE, [[39.2, 1.13, -43.2], [39.4, 1.2, -43.55], [39.58, 1.0, -43.8], [39.7, 0.7, -43.86], [39.66, 0.42, -43.8]], 0.009);
    tube(k, "#d8cfb4", [[39.45, 0.98, -43.7], [39.62, 1.02, -43.76], [39.74, 0.84, -43.82], [39.7, 0.5, -43.95]], 0.008);
    k.box(IRON, 39.5, 39.6, 0.82, 0.9, -43.84, -43.72);
    k.box("#e6e7e2", 39.7, 39.73, 2.28, 2.31, -44.5, -44.05);
    k.box("#e6e7e2", 39.7, 39.73, 2.0, 2.03, -44.5, -44.05);
  }
  frameFan(k, far, P, 39.98, 2.2, -44.5, "+x", { s: 0.33, bracket: 0.26 });
}

/** steel coil lying on its side · axis along x or z, (x, y, z) = middle, film = wrapped with plastic */
export function coil(k, far, P, x, y, z, along, r, w, film = false) {
  const n = far ? 8 : 36;
  const at = (i, q, o) => { const [a, b] = [q * Math.cos((i * 2 * Math.PI) / n), q * Math.sin((i * 2 * Math.PI) / n)]; return along === "x" ? [x + o, y + b, z + a] : [x + a, y + b, z + o]; };
  const hole = r * 0.42;
  for (let i = 0; i < n; i++) {
    k.quad(i % 9 === 3 || i % 7 === 2 ? COIL2 : COIL, [at(i, r, -w / 2), at(i + 1, r, -w / 2), at(i + 1, r, w / 2), at(i, r, w / 2)]);
    for (const s of [-1, 1]) {
      k.quad(i % 6 < 2 ? FACE2 : FACE, [at(i, hole, (s * w) / 2), at(i + 1, hole, (s * w) / 2), at(i + 1, r, (s * w) / 2), at(i, r, (s * w) / 2)]);
      if (!far) for (const q of [0.62, 0.8]) k.quad("#6a7073", [at(i, r * q, s * (w / 2 + 0.004)), at(i + 1, r * q, s * (w / 2 + 0.004)), at(i + 1, r * q + 0.006, s * (w / 2 + 0.004)), at(i, r * q + 0.006, s * (w / 2 + 0.004))]);
    }
    if (far) continue;
    k.quad("#4b5053", [at(i, hole, -w / 2), at(i + 1, hole, -w / 2), at(i + 1, hole, w / 2), at(i, hole, w / 2)]);
    const bands = Math.max(1, Math.round(w / 0.25));
    for (let b = 0; b < bands; b++) { const o = -w / 2 + ((b + 0.5) * w) / bands; k.quad(STRAP, [at(i, r + 0.005, o - 0.012), at(i + 1, r + 0.005, o - 0.012), at(i + 1, r + 0.005, o + 0.012), at(i, r + 0.005, o + 0.012)]); }
  }
  if (far) return;
  const label = (c, t, o, a, b, q = 0.01) => { for (let i = 0; i < 2; i++) k.quad(c, [at(t + (a * i) / 2, r + q, o), at(t + (a * (i + 1)) / 2, r + q, o), at(t + (a * (i + 1)) / 2, r + q, o + b), at(t + (a * i) / 2, r + q, o + b)]); };
  label(LEMON, n * 0.11, -w * 0.2, n * 0.032, 0.08);
  label(PAPER, n * 0.11, -w * 0.2 + 0.085, n * 0.045, 0.08);
  if (!film) return;
  label(PAPER, n * 0.2, w * 0.05, n * 0.02, 0.16);
  label(LEMON, n * 0.1, w * 0.24, n * 0.04, 0.08);
  label(PAPER, n * 0.1, w * 0.24 + 0.085, n * 0.05, 0.08);
  const ink = (o0) => (u, y, q) => at(n * 0.175 + (y * n) / (2 * Math.PI * r), r + q, o0 - u);
  for (const o of [w * 0.25, -w * 0.12]) {
    P.write("#2a49a8", ink(o), "380", 0.085, 0, 0, 0.012);
    for (const e of [-1, 1]) P.card("#2a49a8", ink(o), e * 0.1 - 0.02, e * 0.1 + 0.02, 0.03, 0.038, 0.012);
  }
  P.write("#b3262c", ink(-w * 0.2), "S", 0.05, 0, -0.13, 0.012);
  for (let i = 0; i < n; i++) { // film: only the side one sees, the hole stays open
    k.quad("#f3f6f830", [at(i, r + 0.018, -w / 2 - 0.02), at(i + 1, r + 0.018, -w / 2 - 0.02), at(i + 1, r + 0.018, w / 2 + 0.02), at(i, r + 0.018, w / 2 + 0.02)]);
  }
  // folds of the film: light streaks over the coil and out of its hole
  for (let i = 0; i < 60; i++) {
    const [t, o, e] = [noise(i, 1) * n, (noise(i, 2) - 0.5) * w * 0.8, (noise(i, 3) - 0.5) * 0.3];
    k.wire("#e9edef", at(t, r + 0.022, o), at(t + 1.2, r + 0.026, Math.max(-w / 2, Math.min(w / 2, o + e))), 0.004);
    if (i % 2) for (const s of [-1, 1]) k.wire("#dfe4e6", at(t, hole, s * (w / 2 + 0.008)), at(t + 0.8, r, s * (w / 2 + 0.008)), 0.004);
  }
}

/** coil stand of round tubes: two long ones that carry the coils, cross tubes, posts at both ends · (x, z) = middle, o = offset of a coil along the axis, mid = offset of one more pair of posts */
export function coilStand(k, far, P, x, z, { along = "x", color = "#2c5c4c", coils = [], len = 2.1, mid = null, half = 0.36, h = 0.95 } = {}) {
  const m = (o, y, c) => (along === "x" ? [x + o, y, z + c] : [x + c, y, z + o]);
  const R = 0.055;
  const ends = [-len / 2 + 0.08, len / 2 - 0.08];
  for (const c of [-half, half]) {
    P.pipe(m(-len / 2, 0.09, c), m(len / 2, 0.09, c), R, color);
    for (const o of far ? ends : [...ends, ...(mid === null ? [] : [mid])]) {
      P.pipe(m(o, 0.02, c), m(o, h, c), R, color);
      if (far) continue;
      const [a, b, y] = [0.04, 0.04, h - 0.004];
      k.quad("#5f8d7d", [m(o - a, y, c - b), m(o - a, y, c + b), m(o + a, y, c + b), m(o + a, y, c - b)]);
      P.pipe(m(o, 0.3, c), m(o + (o > 0 ? -0.2 : 0.2) * (o === mid ? -1 : 1), 0.1, c), 0.025, color); // brace
    }
  }
  for (const o of ends) P.pipe(m(o, 0.085, -half), m(o, 0.085, half), R * 0.9, color);
  for (const { o, r, w, film } of coils) { const [cx, , cz] = m(o, 0, 0); coil(k, far, P, cx, 0.09 + Math.sqrt((r + R + 0.004) ** 2 - half ** 2), cz, along, r, w, film); }
}

/** small coil in a rusty steel frame */
function coilFrame(k, far, P, x, z) {
  const m = P.axes(x, z, "-z");
  const [a, b, H] = [0.58, 0.42, 1.02];
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    P.solid(RUST, m, s * a - 0.03, s * a + 0.03, 0.03, H, e * b - 0.03, e * b + 0.03, far ? "FKLR" : "FKLRT");
    if (!far) { P.solid(IRON, m, s * a - 0.05, s * a + 0.05, 0.002, 0.03, e * b - 0.05, e * b + 0.05, "FKLRT"); P.solid("#4d6a58", m, s * a - 0.018, s * a + 0.018, H, H + 0.07, e * b - 0.018, e * b + 0.018, "FKLRT"); }
  }
  for (const y of far ? [0.1, 0.92] : [0.1, 0.5, 0.92]) for (const s of [-1, 1]) {
    P.solid(y === 0.5 ? RUST2 : RUST, m, -a + 0.03, a - 0.03, y, y + 0.05, s * b - 0.022, s * b + 0.022, far ? "FK" : "FKTD");
    P.solid(y === 0.5 ? RUST2 : RUST, m, s * a - 0.022, s * a + 0.022, y, y + 0.05, -b + 0.03, b - 0.03, far ? "LR" : "LRTD");
  }
  if (!far) for (const u of [-0.24, 0.24]) P.solid("#a98a5c", m, u - 0.05, u + 0.05, 0.1, 0.15, -b + 0.024, b - 0.024, "FKLRT");
  coil(k, far, P, x, 0.15 + Math.sqrt(0.4 ** 2 - 0.2 ** 2) + 0.03, z, "z", 0.4, 0.34);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const [far, most] of [[false, 42000], [true, 1000]]) {
    let n = 0;
    for (const { pos, I } of p200South(far)) {
      n += I.length / 3;
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = pos.slice(i, i + 3);
        if (![x, y, z].every(Number.isFinite)) throw new Error("not a number");
        if (y > 0.06 && (x > 42.18 || z < -46.9 || x < 36.7 || z > -36.1)) throw new Error(`outside of line A: ${[x, y, z]}`);
      }
    }
    if (n > most) throw new Error(`${n} triangles, far = ${far}`);
    console.log(far ? "far" : "near", n, "triangles");
  }
}
