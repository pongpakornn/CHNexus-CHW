// Equipment of the MODEL LINE toolbox (MASTER DATA > MODEL LINE > LAYOUT): simple GLBs built from boxes, metres, Y up, origin = floor centre, front = +Z.
//   node scripts/model-line-equip.mjs   then   node scripts/model-line-lod.mjs  (far LODs)
//   then node scripts/model-line-thumb.mjs  (pictures of the toolbox list)
//   writes public/model-line/EQ_*.glb + src/app/(app)/model-line/equipment.json · a new tool = one more entry in TOOLS, or in model-line-tools.mjs when it stands in the plant already
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ShapeGeometry } from "three";
import { Font } from "three/examples/jsm/loaders/FontLoader.js";
import { TTFLoader } from "three/examples/jsm/loaders/TTFLoader.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXIT = JSON.parse(fs.readFileSync(path.join(root, "src/app/(app)/model-line/lineExit.json"), "utf8")); // window + slide of the robot cell in F6
const LEN = (EXIT.slide.to[2] - EXIT.slide.from[2]) / 2;
const FACES = [[[1, 0, 0], [1, 2, 6, 5]], [[-1, 0, 0], [0, 4, 7, 3]], [[0, 1, 0], [3, 7, 6, 2]], [[0, -1, 0], [0, 1, 5, 4]], [[0, 0, 1], [4, 5, 6, 7]], [[0, 0, -1], [0, 3, 2, 1]]];
export const C = { steel: "#59635f", rail: "#b9bdc2", wheel: "#f2f3f5", pipe: "#e9e0c4", joint: "#26282b", blue: "#1f4fa3", white: "#f5f6f8", pink: "#c9387a", yellow: "#f2b705", mesh: "#8a8f98", wall: "#e8eaee", column: "#9aa5b5", glass: "#9cc3dd", deck: "#9aa1aa", black: "#24262a", rim: "#3a3d43", floorWhite: "#ffffff" };

/** parts: colour -> boxes [x0, y0, z0, x1, y1, z1] or flat faces [[x, y, z], ...] (3 or 4 corners, anti-clockwise seen from outside) */
const kit = () => {
  const parts = {};
  const box = (c, x0, y0, z0, x1, y1, z1) => (parts[c] ??= []).push([x0, y0, z0, x1, y1, z1]);
  const face = (c, pts) => (parts[c] ??= []).push(pts);
  return { parts, box, face, at: (c, x, y, z, w, h, d) => box(c, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2) };
};
let font;
/** real letters (Thai too) as flat triangles [[u, v] x 3], middle of the line at u = 0, foot of the letters at v = 0 · width = made smaller until it fits · Windows font, only read while building */
export function letters(str, size, width = Infinity) {
  font ??= new Font(new TTFLoader().parse(Uint8Array.from(fs.readFileSync(process.env.FONT ?? "C:/Windows/Fonts/leelawdb.ttf")).buffer));
  const g = new ShapeGeometry(font.generateShapes(str, size), 2);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const [k, mid, p] = [Math.min(1, width / (max.x - min.x)), (min.x + max.x) / 2, g.attributes.position];
  return Array.from({ length: g.index.count / 3 }, (_, t) => [0, 1, 2].map((i) => { const v = g.index.getX(t * 3 + i); return [(p.getX(v) - mid) * k, p.getY(v) * k]; }));
}
// "STM" as runs of a 5-row pixel font [row, from, to]
const STM = [[0, 0, 3], [1, 0, 1], [2, 0, 3], [3, 2, 3], [4, 0, 3], [0, 4, 7], [1, 5, 6], [2, 5, 6], [3, 5, 6], [4, 5, 6], [0, 8, 9], [0, 12, 13], [1, 8, 10], [1, 11, 13], [2, 8, 9], [2, 10, 11], [2, 12, 13], [3, 8, 9], [3, 12, 13], [4, 8, 9], [4, 12, 13]];
function sign(k, x, y, z) {
  k.at("blue", x, y, z, 0.44, 0.3, 0.02);
  k.at("white", x, y + 0.015, z + 0.006, 0.41, 0.27, 0.02);
  for (const [r, a, b] of STM) k.box("joint", x - 0.18 + a * 0.012, y + 0.24 - r * 0.012, z + 0.016, x - 0.18 + b * 0.012, y + 0.252 - r * 0.012, z + 0.02);
  k.at("pink", x + 0.1, y + 0.2, z + 0.016, 0.16, 0.04, 0.006);
  k.at("blue", x + 0.07, y + 0.05, z + 0.016, 0.2, 0.07, 0.006);
}
// empty flow rack as in นนท์'s picture: grey frame, white wheel lanes front to back, cream pipe on top with one sign per column of boxes
export function rollerRack(tiers, cols = 3, W = 1.92, D = 2.4) {
  const k = kit();
  const top = tiers === 1 ? 1.75 : 2.0;
  const levels = tiers === 1 ? [0.3] : [0.35, 1.05];
  for (const y of levels) {
    for (const z of [-D / 2 + 0.04, 0, D / 2 - 0.04]) k.at("steel", 0, y - 0.07, z, W, 0.06, 0.05);
    for (const x of [-W / 2 + 0.025, W / 2 - 0.025]) k.at("steel", x, y - 0.07, 0, 0.05, 0.12, D);
    for (let i = 0; i < cols * 2; i++) {
      const x = -W / 2 + (W / (cols * 2)) * (i + 0.5);
      for (const s of [-0.03, 0.03]) k.at("rail", x + s, y - 0.01, 0, 0.008, 0.045, D - 0.04);
      for (let z = -D / 2 + 0.08; z < D / 2 - 0.05; z += 0.1) k.at("wheel", x, y, z, 0.045, 0.045, 0.06);
    }
  }
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) {
    k.at("pipe", x, 0, z, 0.035, top, 0.035);
    k.at("joint", x, top - 0.03, z, 0.055, 0.06, 0.055);
    k.at("joint", x, 0, z, 0.055, 0.04, 0.055);
  }
  for (const z of [-D / 2, D / 2]) k.at("pipe", 0, top - 0.02, z, W, 0.035, 0.035);
  for (const x of [-W / 2, W / 2]) k.at("pipe", x, top - 0.02, 0, 0.035, 0.035, D);
  for (let i = 0; i < cols; i++) sign(k, -W / 2 + (W / cols) * (i + 0.5), top - 0.34, D / 2 + 0.02);
  return k.parts;
}
/** where boxes go on rollerRack(): lane tops (wheel top) + one rectangle per box column per level [x0, z0, x1, z1], levels in decks order
 *  0.44 wide = narrower than a box across (0.6) and than 2 boxes: the editor puts ONE column of boxes lengthwise in the middle of the lane */
export function rollerLanes(tiers, cols = 3, W = 1.92, D = 2.4) {
  const levels = tiers === 1 ? [0.3] : [0.35, 1.05];
  const r = (v) => Math.round(v * 1000) / 1000;
  const lane = (i) => { const x = -W / 2 + (W / cols) * (i + 0.5); return [r(x - 0.22), r(-D / 2 + 0.02), r(x + 0.22), r(D / 2 - 0.02)]; };
  return { decks: levels.map((y) => r(y + 0.045)), deckAreas: levels.flatMap(() => Array.from({ length: cols }, (_, i) => lane(i))) };
}
function shelf() {
  const k = kit();
  for (const x of [-0.98, 0.98]) for (const z of [-0.38, 0.38]) k.at("blue", x, 0, z, 0.05, 1.5, 0.05);
  for (const y of [0.35, 1.15]) {
    k.at("deck", 0, y, 0, 1.96, 0.03, 0.8);
    for (const z of [-0.38, 0.38]) k.at("blue", 0, y - 0.08, z, 1.96, 0.08, 0.04);
  }
  return k.parts;
}
function fence() {
  const k = kit();
  for (const x of [-0.97, 0.97]) {
    k.at("yellow", x, 0, 0, 0.06, 2, 0.06);
    k.at("yellow", x, 0, 0, 0.16, 0.012, 0.16);
  }
  for (const y of [0.12, 1.0, 1.92]) k.at("yellow", 0, y, 0, 1.9, 0.04, 0.04);
  for (let x = -0.9; x <= 0.91; x += 0.1) k.at("mesh", x, 0.12, 0, 0.012, 1.82, 0.012);
  for (let y = 0.25; y < 1.9; y += 0.15) k.at("mesh", 0, y, 0, 1.9, 0.012, 0.012);
  return k.parts;
}
/** mesh between two posts with a framed window in it, along X at z = 0 · win: x = middle, w = width, y0 / y1 = opening (lineExit.json) */
export function windowFence(west, east, win) {
  const k = kit();
  const [j0, j1] = [win.x - win.w / 2 - 0.03, win.x + win.w / 2 + 0.03];
  const mesh = (x0, x1, y0, y1) => {
    for (let x = x0 + 0.1; x < x1 - 0.04; x += 0.1) k.box("mesh", x - 0.006, y0, -0.006, x + 0.006, y1, 0.006);
    for (let y = y0 + 0.13; y < y1 - 0.04; y += 0.15) k.box("mesh", x0, y, -0.006, x1, y + 0.012, 0.006);
  };
  for (const x of [west, j0, j1, east]) {
    k.at("yellow", x, 0, 0, 0.06, 2, 0.06);
    k.at("yellow", x, 0.03, 0, 0.14, 0.015, 0.14);
  }
  for (const [x0, x1] of [[west, j0], [j1, east]]) {
    for (const y of [0.12, 1, 1.92]) k.box("yellow", x0, y, -0.02, x1, y + 0.04, 0.02);
    mesh(x0 + 0.03, x1 - 0.03, 0.12, 1.94);
  }
  for (const y of [0.12, 1.92]) k.box("yellow", j0, y, -0.02, j1, y + 0.04, 0.02);
  for (const [y0, y1] of [[win.y0 - 0.06, win.y0], [win.y1, win.y1 + 0.06]]) k.box("yellow", j0, y0, -0.04, j1, y1, 0.04);
  mesh(j0 + 0.03, j1 - 0.03, 0.12, win.y0 - 0.06);
  mesh(j0 + 0.03, j1 - 0.03, win.y1 + 0.06, 1.94);
  return k.parts;
}
/** slide: rollers between two side guides, 0.38 m longer than the way of the part at both ends · from / to = [x, y = surface, z] (lineExit.json) */
export function rollerSlide({ from, to, w }) {
  const k = kit();
  const fall = (to[1] - from[1]) / (to[2] - from[2]);
  const at = (z) => from[1] + (z - from[2]) * fall; // surface
  const [a, b, x0, x1] = [from[2] - 0.38, to[2] + 0.38, from[0] - w / 2, from[0] + w / 2];
  for (const [u0, u1] of [[x0, x0 + 0.03], [x1 - 0.03, x1]]) {
    const [lo, hi] = [-0.09, 0.07];
    const v = [[u0, at(a) + lo, a], [u1, at(a) + lo, a], [u1, at(a) + hi, a], [u0, at(a) + hi, a], [u0, at(b) + lo, b], [u1, at(b) + lo, b], [u1, at(b) + hi, b], [u0, at(b) + hi, b]];
    for (const [, f] of FACES) k.face("steel", f.map((i) => v[i]));
  }
  const R = 0.024;
  for (let z = a + 0.05; z < b - 0.03; z += 0.075)
    for (let i = 0; i < 8; i++) {
      const p = [i, i + 1].map((n) => [at(z) - R + R * Math.cos((n * Math.PI) / 4), z + R * Math.sin((n * Math.PI) / 4)]);
      k.face("wheel", [[x0 + 0.03, ...p[0]], [x0 + 0.03, ...p[1]], [x1 - 0.03, ...p[1]], [x1 - 0.03, ...p[0]]]);
    }
  k.box("yellow", x0, at(b) - 0.09, b, x1, at(b) + 0.07, b + 0.03); // stop
  for (const z of [a + 0.08, from[2] + 0.45, b - 0.1]) {
    for (const x of [x0 + 0.02, x1 - 0.02]) {
      k.box("steel", x - 0.02, 0.02, z - 0.02, x + 0.02, at(z) - 0.06, z + 0.02);
      k.at("joint", x, 0.02, z, 0.08, 0.015, 0.08);
    }
    k.box("steel", x0 + 0.04, 0.3, z - 0.015, x1 - 0.04, 0.34, z + 0.015);
  }
  return k.parts;
}
// door 1 m, as high as the fence: it stands in line with it
function fenceDoor() {
  const k = kit();
  for (const x of [-0.47, 0.47]) {
    k.at("yellow", x, 0, 0, 0.06, 2, 0.06);
    k.at("yellow", x, 0, 0, 0.16, 0.012, 0.16);
  }
  for (const x of [-0.4, 0.4]) k.at("yellow", x, 0.1, 0, 0.04, 1.86, 0.04); // leaf
  for (const y of [0.1, 1.0, 1.92]) k.at("yellow", 0, y, 0, 0.76, 0.04, 0.04);
  for (let x = -0.3; x <= 0.31; x += 0.1) k.at("mesh", x, 0.14, 0, 0.012, 1.78, 0.012);
  for (let y = 0.25; y < 1.9; y += 0.15) k.at("mesh", 0, y, 0, 0.76, 0.012, 0.012);
  for (const y of [0.3, 1.0, 1.65]) k.at("joint", -0.43, y, 0.025, 0.07, 0.1, 0.03); // hinges
  for (const s of [-1, 1]) {
    k.at("joint", 0.4, 0.98, s * 0.026, 0.05, 0.18, 0.012); // lock plate + lever, both sides
    k.at("joint", 0.4, 1.06, s * 0.05, 0.02, 0.02, 0.04);
    k.at("joint", 0.34, 1.06, s * 0.07, 0.14, 0.02, 0.015);
  }
  return k.parts;
}
function column() {
  const k = kit();
  k.at("column", 0, 0, 0, 0.4, 0.03, 0.4);
  for (const z of [-0.14, 0.14]) k.at("column", 0, 0, z, 0.3, 8, 0.02);
  k.at("column", 0, 0, 0, 0.02, 8, 0.28);
  return k.parts;
}
// office room 4 x 3 m without a roof: the inside stays visible from above · door in the front
function office() {
  const k = kit();
  const W = 4, D = 3, H = 2.6, t = 0.1;
  k.box("wall", -W / 2, 0, -D / 2, W / 2, H, -D / 2 + t);
  for (const x of [-W / 2, W / 2 - t]) {
    k.box("wall", x, 0, -D / 2 + t, x + t, 1, D / 2 - t);
    k.box("glass", x + 0.03, 1, -D / 2 + t, x + t - 0.03, 2.2, D / 2 - t);
    k.box("wall", x, 2.2, -D / 2 + t, x + t, H, D / 2 - t);
  }
  k.box("wall", -W / 2, 0, D / 2 - t, 0.8, 1, D / 2);
  k.box("glass", -W / 2 + t, 1, D / 2 - t + 0.03, 0.8, 2.2, D / 2 - 0.03);
  k.box("wall", -W / 2, 2.2, D / 2 - t, W / 2, H, D / 2);
  k.box("wall", W / 2 - 0.3, 0, D / 2 - t, W / 2, 2.2, D / 2);
  k.box("column", 0.8, 0, D / 2 - t, 0.88, 2.2, D / 2);
  k.box("blue", 0.88, 0, D / 2 - 0.07, W / 2 - 0.3, 2.1, D / 2 - 0.03);
  return k.parts;
}

// white square on the floor, measured from the STAGING squares beside the STM line: 1.36 x 1.30 m outside, line 7 cm
//   top 35 mm: above every painted line of the plant (21-30 mm), so it never flickers with one
function floorFrame() {
  const k = kit();
  const W = 1.36, D = 1.3, l = 0.07, h = 0.035;
  for (const z of [-D / 2 + l / 2, D / 2 - l / 2]) k.at("floorWhite", 0, 0, z, W, h, l);
  for (const x of [-W / 2 + l / 2, W / 2 - l / 2]) k.at("floorWhite", x, 0, 0, l, h, D - 2 * l);
  return k.parts;
}

// file, name, th, parts, stack = height the next item lies on it
const TOOLS = [
  ["EQ_RollerRack1.glb", "ROLLER RACK", "ชั้นลูกกลิ้งเปล่า 1 ชั้น + ป้าย STM", rollerRack(1), undefined, { kind: "rack", ...rollerLanes(1) }],
  ["EQ_RollerRack2.glb", "ROLLER RACK 2F", "ชั้นลูกกลิ้งเปล่า 2 ชั้น + ป้าย STM", rollerRack(2), undefined, { kind: "rack", ...rollerLanes(2) }],
  ["EQ_RollerRack1L.glb", "ROLLER RACK 1L", "ชั้นลูกกลิ้งเปล่า 1 ชั้น 1 แถว + ป้าย STM", rollerRack(1, 1, 0.64), undefined, { kind: "rack", ...rollerLanes(1, 1, 0.64) }],
  ["EQ_Shelf2.glb", "SHELF 2F", "ชั้นวางเหล็กเปล่า 2 ชั้น", shelf()],
  ["EQ_Fence2m.glb", "FENCE", "รั้วตาข่าย ยาว 2 เมตร", fence()],
  ["EQ_FenceWindow.glb", "FENCE WINDOW", "รั้วตาข่าย ยาว 2 เมตร มีช่องหน้าต่างสำหรับสไลด์", windowFence(-0.97, 0.97, { ...EXIT.window, x: 0 })],
  ["EQ_FenceDoor.glb", "FENCE DOOR", "ประตูรั้วตาข่าย กว้าง 1 เมตร", fenceDoor()],
  ["EQ_Slide.glb", "SLIDE", "สไลด์ลูกกลิ้งลาดเอียง สอดผ่านช่องหน้าต่างรั้วได้", rollerSlide({ from: [0, EXIT.slide.from[1], -LEN], to: [0, EXIT.slide.to[1], LEN], w: EXIT.slide.w })],
  ["EQ_Column.glb", "COLUMN", "เสาเหล็ก สูง 8 เมตร", column()],
  ["EQ_Office.glb", "OFFICE ROOM", "ห้องออฟฟิศ 4 × 3 เมตร", office()],
  ["EQ_Pallet.glb", "PALLET", "พาเลทพลาสติกดำ 1.2 × 0.8 เมตร วางกล่องได้ 4 ตั้ง ตั้งละ 5 ใบ", [], 0.15],
  ["EQ_Box.glb", "BOX", "กล่องดำ 1 ใบ 60 × 40 ซม.", [], 0.28],
  ["EQ_BoxStack.glb", "BOX STACK", "กล่องดำซ้อน 5 ใบ", [], 1.4],
  ["EQ_TruckIsuzu.glb", "TRUCK ISUZU BOX", "รถหกล้อตู้ทึบ ISUZU FTR CH.RADIATOR", []],
  ["EQ_TruckCrane.glb", "TRUCK CRANE", "รถหกล้อ HINO 500 ติดเครน UNIC บรรทุกคอยล์", []],
  ["EQ_Truck10.glb", "TRUCK 10-WHEEL", "รถสิบล้อแต่ง ตู้ลาย", []],
  ["EQ_TruckFrr.glb", "TRUCK ISUZU FRR", "รถหกล้อตู้ทึบ ISUZU FRR สีขาว", []],
  ["EQ_Pickup.glb", "PICKUP BOX", "รถกระบะ ISUZU D-MAX ตู้ทึบ", []],
  ["EQ_Forklift.glb", "FORKLIFT", "รถโฟล์คลิฟท์ LPG 2.5 ตัน มี WI + โซ่กั้น", []],
  ["EQ_BinB.glb", "BIN CHR PRODUCTION B", "ถังเหล็กเขียว CHR PRODUCTION B มีงาน 200 ชิ้น", [], 0.78],
  ["EQ_WhiteFrame.glb", "WHITE FRAME", "กรอบขาวบนพื้น 1.36 × 1.30 เมตร", floorFrame(), undefined, { scale: true }],
];

// toolbox group of every row (PLAN-model-line-flex4.md) · a row's own meta.cat wins · not listed = OTHER
const CAT = Object.fromEntries(Object.entries({
  PALLET: "Pallet WoodPallet NbtPallet NbtPalletEmpty BlankFrame BlankFrameEmpty CagePallet CagePalletEmpty",
  BOX: "Box BoxStack", BIN: "BinB SteelBin",
  RACK: "Shelf2 ShelfRack RollerConveyor WireRackCastor ScreenStand NcStand",
  SLIDE: "RollerRack1 RollerRack2 RollerRack1L Slide PipeSlide PlateSlideEmpty RollerLine",
  CART: "Tugger1 Tugger2 Cart", VEHICLE: "TruckIsuzu TruckCrane Truck10 TruckFrr Pickup Forklift",
  FENCE: "Fence2m FenceWindow FenceDoor PipeRailSpan", MARK: "StopMark WhiteFrame",
  OFFICE: "Office Desk Chair PcCase Monitor TvStand TvWall", STRUCTURE: "Column",
}).flatMap(([c, l]) => l.split(" ").map((f) => [`EQ_${f}.glb`, c])));
export const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
function glb(parts) {
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
  const bins = [];
  let off = 0, tris = 0;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const add = (arr, type, target, extra = {}) => {
    const b = Buffer.from(arr.buffer);
    json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, target });
    off += b.length;
    bins.push(b);
    return json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: arr instanceof Float32Array ? 5126 : 5125, count: arr.length / ({ VEC3: 3, VEC2: 2 }[type] ?? 1), type, ...extra }) - 1;
  };
  for (const [c, list] of Object.entries(parts)) {
    const P = [], N = [], I = [], UV = []; // UV only matters on "label" quads: the engine draws runtime text there
    for (const p of list) {
      if (Array.isArray(p[0])) {
        const [a, b, d] = p;
        const [u, w] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]];
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const [l, s] = [Math.hypot(...n), P.length / 3];
        p.forEach((q, i) => { P.push(...q); N.push(...n.map((x) => x / l)); UV.push(...[[0, 1], [1, 1], [1, 0], [0, 0]][i % 4]); });
        for (let i = 2; i < p.length; i++) I.push(s, s + i - 1, s + i);
        continue;
      }
      const [x0, y0, z0, x1, y1, z1] = p;
      if (x0 >= x1 || y0 >= y1 || z0 >= z1) throw new Error(`empty box in ${c}`);
      const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      for (const [n, q] of FACES) {
        const s = P.length / 3;
        for (const i of q) { P.push(...v[i]); N.push(...n); UV.push(0, 0); }
        I.push(s, s + 1, s + 2, s, s + 2, s + 3);
      }
    }
    const min = [0, 1, 2].map((a) => Math.min(...P.filter((_, i) => i % 3 === a))), max = [0, 1, 2].map((a) => Math.max(...P.filter((_, i) => i % 3 === a)));
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], min[a]); hi[a] = Math.max(hi[a], max[a]); }
    tris += I.length / 3;
    json.materials.push({ name: c, pbrMetallicRoughness: { baseColorFactor: [...lin(C[c] ?? (c === "label" ? "#ffffff" : c)), c === "glass" ? 0.35 : 1], metallicFactor: 0.1, roughnessFactor: 0.7 }, ...(c === "glass" ? { alphaMode: "BLEND" } : {}) });
    json.meshes.push({ primitives: [{ attributes: { POSITION: add(Float32Array.from(P), "VEC3", 34962, { min, max }), NORMAL: add(Float32Array.from(N), "VEC3", 34962), ...(c === "label" && { TEXCOORD_0: add(Float32Array.from(UV), "VEC2", 34962) }) }, indices: add(Uint32Array.from(I), "SCALAR", 34963), material: json.materials.length - 1 }] });
    json.scenes[0].nodes.push(json.nodes.push({ name: c === "label" || c === "labelText" ? c : `EQ_${c}`, mesh: json.meshes.length - 1 }) - 1);
  }
  json.buffers.push({ byteLength: off });
  const js = Buffer.from(JSON.stringify(json));
  const pad = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20), bh = Buffer.alloc(8);
  head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + pad.length + off, 8); head.writeUInt32LE(pad.length, 12); head.write("JSON", 16);
  bh.writeUInt32LE(off, 0); bh.write("BIN\0", 4);
  return { bin: Buffer.concat([head, pad, bh, ...bins]), b: [...lo, ...hi].map((v) => Math.round(v * 1000) / 1000), tris };
}
async function main() {
  const { plantTools } = await import("./model-line-tools.mjs"); // here and not on top: the zone modules import this file
  const carts = await import("./model-line-carts.mjs");
  TOOLS.splice(-1, 0, ...plantTools(), ...(await import("./model-line-office.mjs")).officeTools(), ...(await import("./model-line-racks.mjs")).rackTools(), ...(await import("./model-line-pallets2.mjs")).pallet2Tools(), ...carts.cartTools().map((r) => { r[5] = { ...r[5], deckAreas: carts.CART_DECKS[r[0]] }; return r; })); // deckAreas = where on the item boxes may land [x0,z0,x1,z1]
  const { toolParts } = await import("./model-line-veh-loads.mjs"); // same pallet / crate as the shipping loads (veh-loads imports props -> this file)
  for (const [f, kind] of [["EQ_Box.glb", "box"], ["EQ_BoxStack.glb", "boxStack"]]) TOOLS.find((t) => t[0] === f)[3] = toolParts(kind);
  const box = await import("./model-line-box.mjs");
  Object.assign(C, box.TOOL_COLORS); // label plate = box colour so the baked CHR still reads; the engine swaps in its own text material
  const meta = (f, m, parts) => { const t = TOOLS.find((r) => r[0] === f); t[5] = m; if (parts) t[3] = parts; };
  meta("EQ_Pallet.glb", box.BLACK_PALLET_META, box.blackPalletParts());
  meta("EQ_Box.glb", box.BOX_META);
  meta("EQ_BoxStack.glb", { tint: true, label: "box" });
  // trucks = the same models as in the plant, drawn with the real kit and turned into triangles · cab looks to +z, middle of the truck at 0
  const { kit } = await import("./model-line-edits.mjs");
  const trucks = { "EQ_TruckIsuzu.glb": [(await import("./model-line-veh-truck.mjs")).truckFtr, 8.45], "EQ_TruckCrane.glb": [(await import("./model-line-veh-crane.mjs")).craneTruck, 8.4], "EQ_Truck10.glb": [(await import("./model-line-veh-truck10.mjs")).truck10, 9.6],
    "EQ_TruckFrr.glb": [(await import("./model-line-veh-truck-frr.mjs")).truckFrr], "EQ_Pickup.glb": [(await import("./model-line-veh-pickup.mjs")).pickup],
    "EQ_Forklift.glb": [(await import("./model-line-veh-forklift.mjs")).forklift] };
  const bin = await import("./model-line-bin.mjs");
  meta("EQ_BinB.glb", bin.BIN_B_META, bin.binParts());
  for (const [f, [draw, len]] of Object.entries(trucks)) {
    const k = kit();
    draw(k, { x: 0, z: len ? len / 2 : 0, dir: "+z" });
    const parts = {};
    const out = k.out("tool");
    // no len = put the middle of the model's floor print at 0, wherever the draw function keeps its origin
    const ext = [1e9, -1e9, 1e9, -1e9];
    if (!len) for (const { pos } of out) for (let i = 0; i < pos.length; i += 3) { ext[0] = Math.min(ext[0], pos[i]); ext[1] = Math.max(ext[1], pos[i]); ext[2] = Math.min(ext[2], pos[i + 2]); ext[3] = Math.max(ext[3], pos[i + 2]); }
    const [dx, dz] = len ? [0, 0] : [(ext[0] + ext[1]) / 2, (ext[2] + ext[3]) / 2];
    for (const { pos, I, mat } of out) {
      const list = (parts[mat.name.slice(4, 11)] ??= []);
      for (let i = 0; i < I.length; i += 3) list.push([I[i], I[i + 1], I[i + 2]].map((j) => [pos[3 * j] - dx, pos[3 * j + 1], pos[3 * j + 2] - dz]));
    }
    TOOLS.find((t) => t[0] === f)[3] = parts;
  }
  meta("EQ_StopMark.glb", { ...TOOLS.find((r) => r[0] === "EQ_StopMark.glb")[5], scale: true });
  const out = TOOLS.map(([file, name, th, parts, stack, meta]) => {
    const g = glb(parts);
    fs.writeFileSync(path.join(root, "public/model-line", file), g.bin);
    return { file, name, th, b: g.b, tris: g.tris, stack, cat: CAT[file] ?? "OTHER", ...meta }; // meta = kind / maxLevels / decks / tint / label (PLAN-model-line-flex2.md)
  });
  fs.writeFileSync(path.join(root, "src/app/(app)/model-line/equipment.json"), "[\n" + out.map((o) => "  " + JSON.stringify(o)).join(",\n") + "\n]\n");
  console.table(out.map(({ file, b, tris }) => ({ file, size: [b[3] - b[0], b[5] - b[2], b[4] - b[1]].map((v) => v.toFixed(2)).join(" x "), tris })));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(); // model-line-edits.mjs takes the rack and the colours from here
