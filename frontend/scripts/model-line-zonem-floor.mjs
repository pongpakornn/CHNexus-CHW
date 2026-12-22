// Free floor beside ZONE M (F7, west of PM-110-09): white lanes BACK PLATE 640A, steel bins, tote stacks, measuring table, boards · drawn from นนท์'s photos (2026-12-17)
//   Plant axes (+X, +Z north). The photos look from the aisle (north) to the south: left = lower x.
import { kit } from "./model-line-edits.mjs";
import { steelBin } from "./model-line-zonem.mjs";
import { props } from "./model-line-props.mjs";

/** what stood here in the friend's file: three pale green bins, the pallet of green totes, the blue board beside column 7E */
export const DROP_M = [
  { area: "area_F7", mat: /./, box: [155.3, 159.6, -17.7, -16.5], n: 72 },
  { area: "area_F7", mat: /./, box: [162.6, 164, -17.6, -16.5], n: 139 },
  { area: "area_F7", mat: /./, box: [167.05, 167.85, -18.5, -16.4], n: 26 },
];

const [LINE, STEEL, SLATE, BLUE, PAPER] = ["#ecece6", "#5f666a", "#6f7f88", "#1f62c4", "#f1f3f2"];
const [GRANITE, DISC, HUB, WOOD, YELLOW, BLACK] = ["#1c1e21", "#a9b0b5", "#5b6268", "#b5682c", "#f2e03a", "#191a1c"];
const [X0, LANE, FRONT] = [157.75, 1.45, -17.15];
/** where each lane line ends: before the booth (z -24.1) and the light table (159.25, z -23) */
const LINE_END = [-23.95, -22.9, -24.9, -24.9, -24.9, -24.9, -24.9];

const around = (x, z, u, w) => [x - u, x + u, z - w, z + w];
const no = (n) => String(n).padStart(2, "0");
/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins · ids stay for ever, saved layouts use them */
export const MOVE = [
  // numbers of the bins and blocks = their place in these lists: add new ones at the end only
  ...[[158.475, -23.35], [158.475, -22.35], [158.475, -21.35], [159.925, -22.35], [159.925, -21.35], [159.925, -20.35], [159.925, -19.35], [161.375, -22.6], [162.825, -22.9], [162.825, -21.9], [161.9, -18.05], [163.35, -18.75]]
    .map(([x, z], i) => ({ id: `FX-MF-BIN-${no(i + 1)}`, name: `STEEL BIN ${no(i + 1)}`, th: `กระบะเหล็ก BACK PLATE ${i + 1}`, box: around(x, z, 0.72, 0.5), kind: "bin", maxLevels: 4 })),
  ...[...Array.from({ length: 7 }, (_, i) => [164.6, -18.75 - i * 0.76]), ...Array.from({ length: 4 }, (_, i) => [165.72, -20.6 - i * 0.76])]
    .map(([x, z], i) => ({ id: `FX-MF-TOTES-${no(i + 1)}`, name: `TOTE BLOCK ${no(i + 1)}`, th: `กองลังบนฐานเหล็ก ${i + 1}`, box: around(x, z, 0.46, 0.36) })),
  { id: "FX-MF-CONTROL-BOARD", name: "MEASURING TABLE AND BOARD", th: "โต๊ะแกรนิตและบอร์ดควบคุมการผลิต", box: [156.0, 157.5, -18.5, -16.8] },
  { id: "FX-MF-DISC-RACK", name: "DISC PICTURE RACK", th: "ชั้นฟ้าภาพจานตัวอย่าง", box: [156.25, 157.55, -19.8, -19.15] },
  { id: "FX-MF-CARD-BOARD", name: "CARD BOARD TROLLEY", th: "บอร์ดการ์ดบนรถเข็น", box: [166.5, 168.1, -20.25, -19.58] },
  { id: "FX-MF-KANBAN", name: "KANBAN POST BACK PLATE", th: "เสาคัมบัง BACK PLATE 640A", box: [167.2, 168.5, -18.65, -18.05] },
  { id: "FX-MF-PALLET-TRUCK", name: "PALLET TRUCK", th: "แฮนด์ลิฟท์", box: [164.15, 165.95, -17.92, -17.28] },
  // white lines of the BACK PLATE 640A bays = floor paint, every line a flat prop of its own (y: only what lies on the floor): LAYOUT drags them to fit the bins · the words on the floor stay
  ...LINE_END.map((z, i) => ({ id: `FX-MF-LINE-${no(i + 1)}`, name: `BAY LINE ${no(i + 1)}`, th: `เส้นขาวแบ่งช่อง BACK PLATE 640A เส้นที่ ${i + 1}`, box: [X0 + i * LANE - 0.04, X0 + i * LANE + 0.04, z - 0.01, FRONT + 0.04], y: [0, 0.06] })),
  ...Array.from({ length: 6 }, (_, i) => ({ id: `FX-MF-LINE-F${i + 1}`, name: `BAY FRONT LINE ${i + 1}`, th: `เส้นขาวหน้าช่อง BACK PLATE 640A ช่องที่ ${i + 1}`, box: [X0 + i * LANE + 0.03, X0 + (i + 1) * LANE - 0.03, FRONT - 0.04, FRONT + 0.04], y: [0, 0.06] })),
];

export function zoneMFloor(far) {
  const k = kit();
  const P = props(k, far);
  floor(k, far);
  // open steel bins: the first two lanes full of discs
  for (const z of [-23.35, -22.35, -21.35]) steelBin(k, far, 158.475, z, { discs: true });
  for (const z of [-22.35, -21.35, -20.35, -19.35]) steelBin(k, far, 159.925, z, { discs: true });
  steelBin(k, far, 161.375, -22.6);
  steelBin(k, far, 162.825, -22.9);
  steelBin(k, far, 162.825, -21.9, { discs: true });
  steelBin(k, far, 161.9, -18.05, { casters: false });
  steelBin(k, far, 163.35, -18.75, { casters: false });
  totes(k, far, P);
  P.palletTruck(164.8, -17.6, "-x");
  controlBoard(k, far, P);
  discRack(k, far, P);
  cardBoard(k, far, P);
  P.kanbanPost(167.85, -18.35, "+z", { title: "KANBAN POST", sub: "BACK PLATE 640A", rows: 4, cols: 4 });
  return k.out("area_F7_zone_m_floor", true);
}

function floor(k, far) {
  const y = 0.03;
  // every line a piece of its own (FX-MF-LINE-*): the front pieces end 4 mm before the lane lines, so none shares a corner
  LINE_END.forEach((z, i) => k.strip(LINE, [X0 + i * LANE, FRONT + 0.035], [X0 + i * LANE, z], 0.07, y));
  for (let i = 0; i < 6; i++) k.strip(LINE, [X0 + i * LANE + 0.039, FRONT], [X0 + (i + 1) * LANE - 0.039, FRONT], 0.07, y);
  if (far) return;
  const { write } = props(k, false);
  ["LH", "LH", "RH", "RH"].forEach((side, i) => {
    const [x, flat] = [X0 + (i + 0.5) * LANE, (u, v) => [x + u, y, v]];
    [["BACK", 0.085, -16.965], ["PLATE", 0.085, -16.86], ["640A", 0.085, -16.755], [side, 0.115, -16.6], ["OUT", 0.115, -16.45]].forEach(([t, size, z]) => write(LINE, (u, v) => flat(u, z - v), t, size, 0, 0, 0));
  });
}

/** blocks of two stacks on a steel frame, short sides with the blue cards to the aisle */
function totes(k, far, P) {
  const H = 0.175;
  /** low = the four lowest totes (same colour) as one piece: rows in the back, nearly hidden by the ones in front */
  const block = (x, z, left, right, cards, low) => {
    const at = (i) => [x - 0.203 + i * 0.406, z];
    const base = { along: "z", tags: cards, cards: cards ? "sky" : "", fill: "paper", face: "+z" };
    if (far) return [left, right].forEach((mix, i) => P.stack(...at(i), 0, 1, { ...base, h: 0.148 + mix.length * H, green: mix.at(-1) === "g" }));
    for (const s of [-1, 1]) {
      k.box(STEEL, x + s * 0.4 - 0.02, x + s * 0.4 + 0.02, 0.1, 0.145, z - 0.31, z + 0.31);
      k.box(STEEL, x - 0.38, x + 0.38, 0.1, 0.14, z + s * 0.29 - 0.02, z + s * 0.29 + 0.02);
      for (const t of [-1, 1]) k.box(STEEL, x + s * 0.39 - 0.03, x + s * 0.39 + 0.03, 0, 0.1, z + t * 0.28 - 0.03, z + t * 0.28 + 0.03);
    }
    [left, right].forEach((mix, i) => {
      const n = low ? 4 : 0;
      const y = n ? P.stack(...at(i), 0.148, 1, { ...base, fill: "", h: n * H, green: mix[0] === "g" }) : 0.148;
      P.stack(...at(i), y, mix.length - n, { ...base, h: H, green: [...mix.slice(n)].map((c) => c === "g") });
    });
    if (!cards) return;
    const [a, b, y] = [0.412, 0.306, 0.148 + 6.3 * H]; // string round the block
    const ring = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y + 0.01, z + b], [x - a, y, z + b]];
    ring.forEach((p, i) => k.wire(LINE, p, ring[(i + 1) % 4], 0.004));
  };
  // g = green, b = black, from the bottom
  [["bbbggggg", "gggggggg"], ["gggggggg", "bbbbbbbb"], ["gggggggg", "gggggggg"], ["bbbbbbbg", "bbbbbbbb"], ["gggggggb", "gggggggg"], ["bbbbbggg", "bbbbbggb"], ["bbbbbbbb", "bbbbbbbb"]]
    .forEach(([l, r], i) => block(164.6, -18.75 - i * 0.76, l, r, i < 2, i > 2));
  [["ggggggg", "bbbbbbb"], ["bbbbbbb", "bbbbbbb"], ["ggggggg", "ggggggg"], ["bbbbbbg", "bbbbbbb"]].forEach(([l, r], i) => block(165.72, -20.6 - i * 0.76, l, r, false, i > 1));
}

/** PRODUCTION CONTROL BOARD (looks to +x) with the granite table and the lamp portal in front of it */
function controlBoard(k, far, P) {
  const m = P.axes(156.3, -17.7, "+x");
  P.solid(BLUE, m, -0.65, 0.65, 0.95, 1.95, -0.02, 0, "FKLRTD");
  for (const u of [-0.62, 0.62]) P.solid(STEEL, m, u - 0.015, u + 0.015, 0.06, 0.95, -0.025, 0.005, "FKLR");
  for (const u of [-0.62, 0.62]) P.solid(STEEL, m, u - 0.02, u + 0.02, 0.02, 0.06, -0.24, 0.16, "FKLRT");
  P.card(YELLOW, m, -0.4, 0.4, 1.82, 1.92, 0.004);
  if (!far) P.write(BLACK, m, "PRODUCTION CONTROL BOARD", 0.055, 0, 1.845, 0.007, 0.74);
  for (let i = 0; i < 6; i++) {
    const [u, y] = [-0.6 + (i % 3) * 0.41, i < 3 ? 1.42 : 1.0];
    P.card(PAPER, m, u, u + 0.37, y, y + 0.31, 0.004);
    if (far) continue;
    P.card(PAPER, m, u + 0.07, u + 0.3, y + 0.33, y + 0.36, 0.004);
    for (let n = 0; n < 5; n++) P.card("#9aa7b4", m, u + 0.03, u + 0.34 - ((i + n) % 3) * 0.05, y + 0.05 + n * 0.05, y + 0.058 + n * 0.05, 0.007);
  }
  // table: black stone on blue-grey legs
  const [x0, x1, z0, z1] = [156.5, 157.45, -18.45, -17];
  k.box(GRANITE, x0, x1, 0.79, 0.94, z0, z1);
  for (const x of [x0 + 0.14, x1 - 0.14]) {
    for (const z of [z0 + 0.14, z1 - 0.14]) k.box(SLATE, x - 0.04, x + 0.04, 0, 0.79, z - 0.04, z + 0.04);
    k.box(SLATE, x - 0.025, x + 0.025, 0.3, 0.36, z0 + 0.18, z1 - 0.18);
  }
  for (const z of [z0 + 0.14, z1 - 0.14]) k.box(SLATE, x0 + 0.18, x1 - 0.18, 0.22, 0.29, z - 0.02, z + 0.02);
  // portal: foot on the floor, post, arm over the table, lamp along it
  const [px, pz, top] = [156.42, -17.5, 2.08];
  P.pipe([px, 0.03, pz], [px, top, pz]);
  P.pipe([px, top, pz], [157.3, top, pz]);
  const foot = [[px, 0.03, -18.2], [157.25, 0.03, -18.2], [157.25, 0.03, -16.9], [px, 0.03, -16.9]];
  foot.forEach((p, i) => P.pipe(p, foot[(i + 1) % 4]));
  k.box("#f3f1e6", 157.27, 157.35, top - 0.07, top - 0.02, -18.15, -16.95);
  if (far) return;
  for (const p of [...foot, [px, top, pz], [157.3, top, pz]]) P.joint(...p);
  k.box("#ffffff", 157.285, 157.335, top - 0.085, top - 0.073, -18.1, -17);
  const y = 0.943;
  const gauge = (x, z) => {
    k.box("#d8dcde", x - 0.07, x + 0.07, y, y + 0.045, z - 0.05, z + 0.05);
    for (const s of [-0.025, 0.025]) k.box("#c2c8cc", x + s - 0.009, x + s + 0.009, y + 0.045, y + 0.42, z - 0.009, z + 0.009);
    k.box("#c2c8cc", x - 0.035, x + 0.035, y + 0.42, y + 0.435, z - 0.012, z + 0.012);
    k.box("#3c434b", x - 0.04, x + 0.04, y + 0.2, y + 0.28, z - 0.02, z + 0.03);
    k.box("#8d949a", x + 0.04, x + 0.19, y + 0.215, y + 0.228, z, z + 0.012);
    disc(k, x, z + 0.034, y + 0.24, 0.034, "#e9ecec");
  };
  gauge(156.9, -17.5);
  gauge(157.02, -17.98);
  P.flat("#e8d86a", P.axes(157.22, -17.45, "+z"), -0.12, 0.12, y + 0.003, -0.16, 0.16);
  P.flat("#f7f8f8", P.axes(157.23, -17.47, "+z"), -0.11, 0.11, y + 0.008, -0.15, 0.15);
  k.box("#d9b92e", 156.66, 156.84, y, y + 0.025, -18.25, -18.02); // cloth
  ring(k, 156.64, -17.2, y, 0.065, 0, 0.03, "#3a3d41");
  ring(k, 156.68, -17.82, y, 0.075, 0, 0.05, "#4a3b35");
  for (const [x, z, h] of [[156.6, -17.45, 0.08], [156.66, -17.6, 0.12], [156.58, -17.7, 0.05]]) k.box("#3b3836", x - 0.03, x + 0.03, y, y + h, z - 0.03, z + 0.03);
  k.box("#cfe3ea", 156.56, 156.62, y, y + 0.19, -18.02, -17.96); // water bottle
  k.box("#3f7fc0", 156.575, 156.605, y + 0.19, y + 0.215, -18.005, -17.975);
}

/** flat round plate standing up, looks to +z */
function disc(k, x, z, y, r, c, inner = 0) {
  for (let i = 0; i < 12; i++) {
    const p = (n, q) => [x + q * Math.cos((n * Math.PI) / 6), y + q * Math.sin((n * Math.PI) / 6), z];
    if (inner) k.quad(c, [p(i, r), p(i + 1, r), p(i + 1, inner), p(i, inner)]);
    else k.tri(c, [p(i, r), p(i + 1, r), [x, y, z]]);
  }
}
/** lying ring (inner = 0: plate) */
function ring(k, x, z, y, r, inner, h, c) {
  const p = (n, q, v) => [x + q * Math.cos((n * Math.PI) / 8), v, z - q * Math.sin((n * Math.PI) / 8)];
  for (let i = 0; i < 16; i++) {
    k.quad(c, [p(i, r, y), p(i + 1, r, y), p(i + 1, r, y + h), p(i, r, y + h)]);
    if (inner) k.quad(c, [p(i, r, y + h), p(i + 1, r, y + h), p(i + 1, inner, y + h), p(i, inner, y + h)]);
    else k.tri(c, [p(i, r, y + h), p(i + 1, r, y + h), [x, y + h, z]]);
  }
}

/** blue rack with the pictures of the discs, looks to the aisle */
function discRack(k, far, P) {
  const [x0, x1, z0, z1] = [156.3, 157.5, -19.75, -19.2];
  for (const x of [x0 + 0.025, x1 - 0.025]) for (const z of [z0 + 0.025, z1 - 0.025]) k.box(SLATE, x - 0.025, x + 0.025, 0, 0.8, z - 0.025, z + 0.025);
  k.box(SLATE, x0 + 0.05, x1 - 0.05, 0.2, 0.24, z0, z1);
  k.box(BLUE, x0, x1, 0.8, 0.83, z0, z1);
  k.box(BLUE, x0, x1, 0.83, 1.65, z0, z0 + 0.03);
  const m = P.axes((x0 + x1) / 2, z0 + 0.03, "+z");
  for (const y of [0.86, 1.27]) {
    P.card(PAPER, m, 0.33, 0.57, y + 0.02, y + 0.3, 0.004);
    if (far) continue;
    for (const [a, b] of [[-0.58, -0.17], [-0.14, 0.29], [0.33, 0.57]]) P.card(PAPER, m, a, b, y + 0.335, y + 0.365, 0.004);
    for (const u of [-0.155, 0.31]) P.card("#5d93dd", m, u - 0.006, u + 0.006, y, y + 0.37, 0.003);
    for (let n = 0; n < 4; n++) P.card("#a3afba", m, 0.36, 0.54 - (n % 2) * 0.05, y + 0.07 + n * 0.05, y + 0.078 + n * 0.05, 0.007);
    P.card("#8e979e", m, 0.04, 0.1, y + 0.13, y + 0.3, 0.006);
  }
  for (const [i, x] of [x0 + 0.27, x0 + 0.86].entries()) {
    k.box(WOOD, x - 0.18, x + 0.18, 0.833, 0.875, z1 - 0.39, z1 - 0.03);
    if (far) continue;
    ring(k, x, z1 - 0.21, 0.876, 0.165, 0.05, 0.035, DISC);
    ring(k, x, z1 - 0.21, 0.876, 0.085, 0.045, 0.05, HUB);
    const y = i ? 1.04 : 1.45; // picture discs hang on the left, one per row
    disc(k, x0 + 0.225, z0 + 0.04, y, 0.15, DISC, 0.045);
    disc(k, x0 + 0.225, z0 + 0.044, y, 0.085, HUB, 0.04);
  }
}

/** long card board on a steel trolley with the red clock, behind column 7E */
function cardBoard(k, far, P) {
  const m = P.axes(167.3, -19.85, "+z");
  const [W, Y0, Y1] = [0.75, 0.8, 1.75];
  P.solid(BLUE, m, -W, W, Y0, Y1, -0.12, 0, "FKLRTD");
  for (const u of [-W + 0.06, W - 0.06]) for (const w of [-0.3, 0.18]) {
    P.solid(STEEL, m, u - 0.02, u + 0.02, 0.1, w < 0 ? Y0 : Y0 - 0.06, w - 0.02, w + 0.02, "FKLRT");
    P.solid(BLACK, m, u - 0.02, u + 0.02, 0, 0.1, w - 0.045, w + 0.045, "FKLRT");
  }
  for (const w of [-0.3, 0.18]) P.solid(STEEL, m, -W + 0.08, W - 0.08, 0.16, 0.2, w - 0.015, w + 0.015, "FKTD");
  P.solid(STEEL, m, -W, W, Y0 - 0.06, Y0 - 0.02, -0.32, 0.2, "FKLRTD");
  // rows of cards behind white strips, papers on the right
  for (let r = 0; r < 6; r++) {
    const y = Y0 + 0.05 + r * 0.137;
    P.card("#a98c55", m, -0.68, 0.36, y, y + 0.1, 0.004);
    P.card(PAPER, m, -0.68, 0.36, y + 0.1, y + 0.128, 0.004);
    if (far) continue;
    for (let i = 0; i < 12; i++) P.card((i + r) % 4 ? "#8a7040" : "#5e4c2e", m, -0.67 + i * 0.087, -0.664 + i * 0.087, y, y + 0.1, 0.007);
    P.card(["#f2c53a", "#58b7a0", PAPER][r % 3], m, -0.735, -0.695, y + 0.02, y + 0.1, 0.004);
  }
  for (let r = 0; r < 3; r++) {
    const y = Y0 + 0.04 + r * 0.3;
    P.card(PAPER, m, 0.42, 0.7, y, y + 0.26, 0.004);
    if (!far) for (let n = 0; n < 4; n++) P.card("#9fb0c0", m, 0.45, 0.66 - (n % 2) * 0.06, y + 0.05 + n * 0.05, y + 0.06 + n * 0.05, 0.007);
  }
  P.solid(BLACK, m, -0.3, 0.12, Y1, Y1 + 0.13, -0.1, -0.02, "FKLRT");
  if (!far) P.write("#ff3326", m, "10:39:01", 0.07, -0.09, Y1 + 0.03, -0.016, 0.36);
}
