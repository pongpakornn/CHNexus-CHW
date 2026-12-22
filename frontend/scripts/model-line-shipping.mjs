// SHIPPING AREA + 6-wheel truck bay (F8 / F9 north, between the store lane x 203.75 and x 236.5, main aisle south of z -8.07) · drawn from นนท์'s photos (2026-12-19)
//   Plant metres of today (aisle already wide), +X west, +Z north. Columns (friend's file): north row z 4.5..4.73 at x 200.87 / 206.75 / 212.7 / 218.75 / 224.75 / 230.75 / 236.75,
//   middle row z -1.72..-1.28 at x 212.62 / 224.87. The white square x 219.25..232.15, z -7.05..2.25 is the friend's (area_F9_storage): the pallet places are drawn inside it.
//   Truck door = the opening between the columns x 200.97 .. 206.54 (no wall round the plant: the wall pieces here are area_walls, the WALLS button hides them).
import { kit } from "./model-line-edits.mjs";
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";
import { fan, table } from "./model-line-zonekm.mjs";
import { forklift } from "./model-line-veh-forklift.mjs";
import { bluePalletStack, crateStack, crateTray, greenCrates, udCollar, wrappedPallet } from "./model-line-veh-loads.mjs";
import { craneTruck } from "./model-line-veh-crane.mjs"; // the CHR box truck (truckFtr, model-line-veh-truck.mjs) is kept but not parked here

const [WHITE, INK, BLACK, ORANGE, YELLOW, RED, BLUE, DARK, GREY] = ["#f2f3f0", "#1b1e22", "#1d1f22", "#e8731c", "#efcd2b", "#c4262c", "#1f5fc4", "#2b2f33", "#8e9497"];
const BAGS = [["THKB 3", "#e8e8e4", 0, 0], ["CHM", "#8a5bb5", 4, 0], ["ZF 1", "#d7b98c", 0, 1], ["TGT 08:10", "#8fd14f", 2, 1], ["TGT 13:00", "#f0a6c8", 3, 1], ["KYE 1", "#4fc3d9", 4, 1], ["KFTC", "#8fd14f", 2, 2], ["TTTC", "#9b6fc9", 4, 2]];
const SLOTS = [["THKB", "SUMMIT", "ASICO", "FSIS", "CHM"], ["JATH", "ZF", "TGT 08:10", "TGT 13:00", "KYE"], ["RING ZF", "HMMT", "AOYAMA", "GMCC", "TTTC"]];
const WALL_Z = 4.62;

/** pallet places in the white square: 7 across (x), rows south -> north, the aisle round the middle column (224.87, -1.5) stays free */
const COLS = [220.15, 221.95, 223.75, 225.55, 227.35, 229.15, 230.95];
const ROWS = [-6.15, -4.45, -2.75, -0.25, 1.35];
const PLACES = ROWS.flatMap((z, r) => COLS.map((x, c) => ({ no: r * COLS.length + c + 1, x, z })));
/** what stands on each place (by floor number), the rest is empty: crates = CHR-STM black crates (layers), tall = high black crate column with yellow tags, tray = open black crates (one layer, parts inside),
 *  purple / carton = film-wrapped pallet, green = green crates on wood, ud = UD TRUCKS wooden collar crate */
const LOAD = {
  1: ["carton"], 2: ["crates", 6], 3: ["tray"], 5: ["crates", 5], 6: ["purple"], 8: ["tall", 9], 9: ["crates", 3], 10: ["tall", 8], 11: ["tray"],
  13: ["purple"], 14: ["crates", 5], 15: ["tall", 9], 16: ["crates", 6], 18: ["tray"], 19: ["ud"], 20: ["green"], 21: ["green"], 22: ["crates", 4], 23: ["tall", 9],
  25: ["crates", 3], 26: ["ud"], 27: ["green"], 29: ["crates", 6], 30: ["tray"], 31: ["carton"], 33: ["crates", 4], 34: ["tall", 8],
};
const around = (x, z, a, b = a) => [x - a, x + a, z - b, z + b];
const KIND = { crates: "CHR-STM CRATES", tall: "TALL CRATE STACK", tray: "OPEN CRATE TRAYS", purple: "WRAPPED PALLET", carton: "CARTON PALLET", green: "GREEN CRATES", ud: "UD TRUCKS CRATE" };
const TH = { crates: "ลังดำ CHR-STM รอส่ง", tall: "กองลังดำสูง ป้ายเหลือง", tray: "ลังดำเปิดฝา ใส่ชิ้นงาน", purple: "พาเลทห่อฟิล์มม่วง", carton: "พาเลทกล่องกระดาษห่อฟิล์ม", green: "ลังเขียวบนพาเลทไม้", ud: "ลังไม้ UD TRUCKS" };

/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins · ids stay for ever, saved layouts use them */
export const MOVE = [
  ...PLACES.filter((p) => LOAD[p.no]).map((p) => ({ id: `FX-SHIP-PLACE-${p.no}`, name: `${KIND[LOAD[p.no][0]]} ${p.no}`, th: `${TH[LOAD[p.no][0]]} ช่อง ${p.no}`, box: around(p.x, p.z, 0.64) })),
  { id: "FX-SHIP-TRUCK", name: "6-WHEEL CRANE TRUCK", th: "รถหกล้อ HINO 500 ติดเครน UNIC บรรทุกคอยล์ จอดรับ / ส่งงาน", box: [203.65, 206.65, -4.3, 4.5] },
  { id: "FX-SHIP-FORKLIFT", name: "FORKLIFT 10", th: "รถโฟล์คลิฟท์ LPG เบอร์ 10", box: [216.7, 217.95, 0.6, 4.3] },
  { id: "FX-SHIP-PALLET-STACK", name: "BLUE PALLET STACK", th: "กองพาเลทฟ้า CHR1-A ข้างประตู", box: [201.1, 202.3, 3.2, 4.3] },
  // the desk sets are single things (one group each by default, LAYOUT can ungroup): what stands on / at a desk first, the desk itself takes the rest
  { id: "FX-SHIP-CHAIR-1", name: "SHIPPING CHAIR 1", th: "เก้าอี้โต๊ะคอมพิวเตอร์ จุดติดต่อรับ / ส่ง", box: [208.48, 209.12, 3.22, 3.88], group: "FX-SHIP-DESK-1" },
  { id: "FX-SHIP-CHAIR-2", name: "SHIPPING CHAIR 2", th: "เก้าอี้โต๊ะทำงาน จุดติดต่อรับ / ส่ง", box: [207.33, 207.97, 3.22, 3.88], group: "FX-SHIP-DESK-2" },
  { id: "FX-SHIP-MONITOR-1", name: "SHIPPING MONITOR", th: "จอคอมพิวเตอร์ + คีย์บอร์ด จุดติดต่อรับ / ส่ง", box: [208.56, 209.14, 4.02, 4.42], y: [0.77, 1.2], group: "FX-SHIP-DESK-1" },
  { id: "FX-SHIP-PC-1", name: "SHIPPING PC CASE", th: "เคสคอมพิวเตอร์ จุดติดต่อรับ / ส่ง", box: [209.16, 209.4, 4.02, 4.48], y: [0.77, 1.2], group: "FX-SHIP-DESK-1" },
  { id: "FX-SHIP-DESK-1", name: "SHIPPING DESK 1", th: "โต๊ะคอมพิวเตอร์จุดติดต่อรับ / ส่ง", box: [208.22, 209.43, 3.9, 4.56], group: "FX-SHIP-DESK-1" },
  { id: "FX-SHIP-DESK-2", name: "SHIPPING DESK 2", th: "โต๊ะทำงานจุดติดต่อรับ / ส่ง", box: [207.05, 208.22, 3.9, 4.56], group: "FX-SHIP-DESK-2" },
  { id: "FX-SHIP-CABINET", name: "DOCUMENT CABINET", th: "ตู้เอกสารเหล็กสีเทา", box: [209.43, 209.92, 3.9, 4.56] },
  { id: "FX-SHIP-BIN", name: "RED BIN", th: "ถังแดง", box: [209.95, 210.55, 3.75, 4.45] },
  // parking bays = floor paint as props of their own (y: only what lies flat on the floor), after the vehicles so they take nothing from them
  { id: "FX-SHIP-TRUCK-BAY", name: "TRUCK PARKING BAY", th: "ช่องจอดรถบรรทุก กรอบส้ม + ตัวอักษร TRUCK บนพื้น", box: [203.74, 206.56, -4.76, 4.51], y: [0, 0.06] },
  { id: "FX-SHIP-FORKLIFT-BAY", name: "FORKLIFT PARKING BAY", th: "ช่องจอดรถโฟล์คลิฟท์ กรอบเหลือง + ตัวอักษรบนพื้น", box: [216.49, 218.16, -0.36, 4.46], y: [0, 0.06] },
  { id: "FX-SHIP-HAZARD-BAND", name: "HAZARD BAND", th: "แถบพื้นส้มดำ เขตอันตรายข้างช่องจอดโฟล์คลิฟท์", box: [213.04, 216.06, -8.01, 4.51], y: [0, 0.06] },
];

export function shipping(far) {
  const k = kit();
  const P = props(k, far);
  const W = kit(); // walls, columns, what hangs from the roof: stays
  const PW = props(W, far);
  const I = P.axes(0, 0, "+z");
  const blk = (c, x0, x1, y0, y1, z0, z1, s = "FKLRT", Q = P) => Q.solid(c, Q.axes(0, 0, "+z"), x0, x1, y0, y1, z0, z1, s);
  const paint = (c, x0, x1, z0, z1, y = 0.035) => P.flat(c, I, x0, x1, y, z0, z1);
  const frame = (c, x0, x1, z0, z1, w = 0.07) => { paint(c, x0, x1, z0, z0 + w, 0.037); paint(c, x0, x1, z1 - w, z1, 0.037); paint(c, x0, x0 + w, z0, z1, 0.037); paint(c, x1 - w, x1, z0, z1, 0.037); };
  /** flat text on the floor, read from the south */
  const floorText = (c, str, size, x, z) => { for (const t of letters(str, size)) k.tri(c, t.map(([u, v]) => [x - u, 0.042, z + v])); };

  // ---- floor: orange parking box from the door, black / orange hatched band, numbered pallet places
  frame(ORANGE, 203.75, 206.55, -4.75, 4.5, 0.12); // FX-SHIP-TRUCK-BAY
  if (!far) floorText(WHITE, "TRUCK", 0.32, 205.15, -4.62);
  frame(YELLOW, 216.5, 218.15, -0.35, 4.45, 0.1); // FX-SHIP-FORKLIFT-BAY, text in front of the fork tips
  if (!far) { floorText(WHITE, "FORKLIFT", 0.2, 217.325, 0.2); floorText(WHITE, "PARKING", 0.2, 217.325, -0.12); }
  {
    const [a0, a1, b0, b1] = [[213.05, 4.5], [216.05, 4.5], [213.05, -8.0], [216.05, -8.0]]; // wall end, aisle end: square to the walls (it leaned 0.95 m to the west, 2026-12-20) = FX-SHIP-HAZARD-BAND
    const at = (s, t) => { const f = s / 12.5; const [p, q] = [[a0[0] + (b0[0] - a0[0]) * f, a0[1] + (b0[1] - a0[1]) * f], [a1[0] + (b1[0] - a1[0]) * f, a1[1] + (b1[1] - a1[1]) * f]]; return [p[0] + (q[0] - p[0]) * t, 0.034, p[1] + (q[1] - p[1]) * t]; };
    // stripes at 45 degrees: each parallelogram (s, t) cut at both ends of the band (s = 0 and 12.5), then laid down as a fan
    const cut = (poly, keep, edge) => poly.flatMap((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const out = keep(p) ? [p] : [];
      if (keep(p) !== keep(q)) { const f = (edge - p[0]) / (q[0] - p[0]); out.push([edge, p[1] + (q[1] - p[1]) * f]); }
      return out;
    });
    // black and orange side by side in one layer (no orange sheet under the black: the two flickered from far away)
    for (let s = -3.75; s < 12.5; s += 0.75)
      for (const [c, s0, s1] of [[BLACK, s, s + 0.38], [ORANGE, s + 0.38, s + 0.75]]) {
        const poly = cut(cut([[s0, 0], [s1, 0], [s1 + 3, 1], [s0 + 3, 1]], (p) => p[0] >= 0, 0), (p) => p[0] <= 12.5, 12.5);
        const pts = poly.map(([u, t]) => at(u, t));
        for (let i = 1; i < pts.length - 1; i++) k.tri(c, [pts[0], pts[i], pts[i + 1]]);
      }
  }
  for (const p of PLACES) {
    frame(WHITE, p.x - 0.65, p.x + 0.65, p.z - 0.65, p.z + 0.65);
    if (!far) floorText(WHITE, `${p.no}`, 0.22, p.x, p.z - 0.95);
  }

  // ---- what stands on the places (labels to -z = the aisle / viewer), shared drawings in model-line-veh-loads.mjs
  const DRAW = {
    crates: (o, n) => crateStack(k, { ...o, tiers: n }),
    tall: (o, n) => crateStack(k, { ...o, tiers: n, yellow: 1 }),
    tray: (o) => crateTray(k, o),
    purple: (o) => wrappedPallet(k, { ...o, colour: "purple" }),
    carton: (o) => wrappedPallet(k, { ...o, colour: "carton" }),
    green: (o) => greenCrates(k, o),
    ud: (o) => udCollar(k, o),
  };
  for (const p of PLACES) {
    const load = LOAD[p.no];
    if (load) DRAW[load[0]]({ x: p.x, z: p.z, far }, load[1]);
  }

  // ---- blue CHR1-A pallets stacked beside the door
  bluePalletStack(k, { x: 201.7, z: 3.75, far });

  // ---- 6-wheel truck ISUZU FORWARD FTR backed in through the door (cab at the door, north), forklift 10 parked by the wall, forks south
  craneTruck(k, { x: 205.15, z: 4.3, dir: "+z", far });
  forklift(k, { x: 217.32, z: 2.45, dir: "-z", far });

  // ---- office corner at the door: two desks with chairs + PC, grey cabinet, red bin (desk / chair / monitor / PC case = props of their own, see MOVE)
  const chair = (x, z) => {
    for (let i = 0; i < 5; i++) { const t = (i * 2 * Math.PI) / 5; P.pipe([x, 0.08, z], [x + 0.28 * Math.cos(t), 0.04, z + 0.28 * Math.sin(t)], 0.015, BLACK); }
    P.pipe([x, 0.08, z], [x, 0.45, z], 0.025, GREY);
    blk(BLACK, x - 0.23, x + 0.23, 0.45, 0.52, z - 0.22, z + 0.22);
    blk(BLACK, x - 0.2, x + 0.2, 0.6, 1.0, z - 0.25, z - 0.2); // back to the room: one sits facing the desk (north)
    P.pipe([x, 0.5, z - 0.22], [x, 0.62, z - 0.22], 0.015, GREY);
  };
  table(k, far, 207.1, 208.2, 3.95, 4.5, 0.76, [0.2], "#4a4c4e");
  table(k, far, 208.25, 209.4, 3.95, 4.5, 0.76, [0.2], "#4a4c4e");
  for (const [x0, x1] of [[207.12, 208.18], [208.27, 209.38]]) blk("#e9ece6", x0, x1, 0.76, 0.78, 3.97, 4.48, "T");
  blk(DARK, 208.6, 209.1, 0.8, 1.15, 4.3, 4.34); // screen
  if (!far) { blk("#203040", 208.62, 209.08, 0.82, 1.13, 4.295, 4.3, "K"); blk(DARK, 208.82, 208.88, 0.78, 0.8, 4.25, 4.38); blk(DARK, 209.2, 209.36, 0.78, 1.15, 4.05, 4.45); blk("#c9ccc6", 208.6, 209.0, 0.78, 0.8, 4.05, 4.2); blk(WHITE, 207.3, 207.6, 0.78, 0.9, 4.2, 4.4); }
  chair(207.65, 3.55);
  chair(208.8, 3.55);
  blk(GREY, 209.47, 209.88, 0, 0.95, 4.0, 4.5);
  if (!far) for (const y of [0.3, 0.6]) blk("#747a7e", 209.5, 209.85, y, y + 0.02, 3.995, 4.0, "K");
  {
    const [x, z, n] = [210.25, 4.1, far ? 6 : 12];
    const at = (i, r, y) => [x + r * Math.cos((i * 2 * Math.PI) / n), y, z + r * Math.sin((i * 2 * Math.PI) / n)];
    for (let i = 0; i < n; i++) k.quad(RED, [at(i, 0.23, 0), at(i + 1, 0.23, 0), at(i + 1, 0.27, 0.7), at(i, 0.27, 0.7)]);
    if (!far) for (let i = 0; i < n; i++) k.quad("#8f1b1f", [at(i, 0.27, 0.7), at(i + 1, 0.27, 0.7), at(i + 1, 0.24, 0.66), at(i, 0.24, 0.66)]);
  }

  // ---- walls (stay): door posts with yellow / black guards + EXIT signs, the wall over the door, white louvre wall with boards and exhaust fans
  const guard = (x0, x1, z0, z1) => { for (let j = 0; j < 8; j++) blk(j % 2 ? BLACK : YELLOW, x0, x1, j * 0.2, (j + 1) * 0.2, z0, z1, "FKLR", PW); };
  guard(200.72, 201.02, 4.23, 4.77);
  guard(206.49, 207.02, 4.45, 4.78);
  const exit = (x, y, z) => { const m = PW.axes(x, z, "-z"); PW.card("#13894a", m, -0.17, 0.17, y, y + 0.17, 0); PW.card(WHITE, m, -0.15, 0.15, y + 0.02, y + 0.15, 0.002); if (!far) { PW.write("#13894a", m, "EXIT", 0.06, 0.03, y + 0.03, 0.004, 0.18); PW.write("#13894a", m, "ทางออก", 0.04, 0.03, y + 0.1, 0.004, 0.18); } };
  exit(200.87, 2.6, 4.225);
  exit(207.35, 2.85, WALL_Z - 0.01);
  W.quad("#c8cbc6", [[200.97, 4.6, WALL_Z], [206.54, 4.6, WALL_Z], [206.54, 5.7, WALL_Z], [200.97, 5.7, WALL_Z]]); // over the door
  W.quad("#7d8285", [[200.97, 4.6, WALL_Z - 0.3], [206.54, 4.6, WALL_Z - 0.3], [206.54, 4.6, WALL_Z], [200.97, 4.6, WALL_Z]]);
  const [w0, w1] = [206.97, 236.54];
  const wall = (c, y0, y1, z = WALL_Z, a = w0, b = w1) => W.quad(c, [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]]);
  wall("#eef0ec", 0, 3.3);
  if (!far) for (let y = 0.12; y < 3.25; y += 0.11) wall("#c9ccc8", y, y + 0.025, WALL_Z - 0.004, 212.85); // white louvre east of the office bay
  // office bay: perforated breeze-block band over the board (dark holes, light web)
  wall(far ? "#b4b7b3" : "#7c8185", 2.05, 2.75, WALL_Z - 0.002, w0, 212.6);
  if (!far) {
    for (let y = 2.05; y < 2.76; y += 0.14) wall("#e2e4e0", y - 0.025, y + 0.025, WALL_Z - 0.003, w0, 212.6);
    for (let x = w0; x < 212.61; x += 0.28) W.quad("#e2e4e0", [[x - 0.04, 2.05, WALL_Z - 0.003], [x + 0.04, 2.05, WALL_Z - 0.003], [x + 0.04, 2.75, WALL_Z - 0.003], [x - 0.04, 2.75, WALL_Z - 0.003]]);
  }
  wall("#b4b7b1", 3.3, 3.75);
  wall("#9fa39d", 3.75, 5.7);
  // big exhaust fans, one per bay between the columns
  for (const x of [209.7, 215.7, 221.75, 227.75, 233.65]) {
    const m = PW.axes(x, WALL_Z - 0.005, "-z");
    PW.card("#5d6266", m, -0.65, 0.65, 4.05, 5.35, 0);
    const n = far ? 8 : 16;
    const at = (i, r) => m(r * Math.cos((i * 2 * Math.PI) / n), 4.7 + r * Math.sin((i * 2 * Math.PI) / n), 0.01);
    for (let i = 0; i < n; i++) W.tri("#dfe4e6", [m(0, 4.7, 0.008), at(i, 0.55), at(i + 1, 0.55)]);
    if (!far) for (let i = 0; i < 3; i++) { const t = (i * 2 * Math.PI) / 3; W.tri("#3d4246", [m(0, 4.7, 0.015), m(0.5 * Math.cos(t), 4.7 + 0.5 * Math.sin(t), 0.015), m(0.5 * Math.cos(t + 0.5), 4.7 + 0.5 * Math.sin(t + 0.5), 0.015)]); }
  }
  // blue document boards on the back wall of the square
  const board = (x0, x1, y0, y1, title, rows, cols) => {
    const m = PW.axes((x0 + x1) / 2, WALL_Z - 0.005, "-z");
    const a = (x1 - x0) / 2;
    PW.card(BLUE, m, -a, a, y0, y1, 0);
    PW.card(YELLOW, m, -a * 0.5, a * 0.5, y1 - 0.1, y1 - 0.03, 0.003);
    if (far) return;
    if (title) PW.write(INK, m, title, 0.04, 0, y1 - 0.085, 0.005, a);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const [u, y] = [-a + 0.08 + (c * (2 * a - 0.16)) / cols, y1 - 0.18 - (r * (y1 - y0 - 0.25)) / rows];
      PW.card(WHITE, m, u, u + ((2 * a - 0.16) / cols) * 0.8, y - ((y1 - y0 - 0.25) / rows) * 0.75, y, 0.004);
    }
  };
  board(219.6, 222.9, 1.0, 2.2, "FINISH GOOD CONTROL BOARD DELIVERY", 6, 6);
  board(223.4, 225.2, 1.1, 2.1, "", 3, 4);
  board(225.6, 228.4, 1.0, 2.2, "DELIVERY CONTROL", 4, 5);
  board(229.0, 232.0, 1.0, 2.2, "PACKING STANDARD", 4, 6);
  board(213.2, 216.2, 1.0, 2.1, "", 0, 0);

  // office board "จุดติดต่อ รับ/ส่ง": customer pockets with bags (west part), PDS / INVOICE pockets + title (east part), red clock above
  {
    const m = PW.axes(209.6, WALL_Z - 0.005, "-z"); // u > 0 = east (door side)
    PW.card(BLUE, m, -2.3, 2.3, 1.0, 2.05, 0);
    if (!far) {
      PW.card(WHITE, m, -1.6, -1.0, 1.96, 2.03, 0.003);
      PW.write(INK, m, "กระเป๋า PDS/INVOICE", 0.035, -1.3, 1.975, 0.006, 0.55);
      SLOTS.forEach((row, r) => row.forEach((name, c) => {
        const [u, y] = [-2.15 + c * 0.42, 1.86 - r * 0.32];
        PW.card(YELLOW, m, u, u + 0.3, y, y + 0.05, 0.003);
        PW.write(INK, m, name, 0.025, u + 0.15, y + 0.012, 0.006, 0.28);
        for (const v of [y - 0.27]) PW.card("#d6dbe0", m, u - 0.04, u + 0.36, v, v + 0.005, 0.003);
      }));
    }
    for (const [name, c, col, row] of BAGS) {
      const [u, y] = [-2.15 + col * 0.42, 1.86 - row * 0.32 - 0.04];
      PW.card(c, m, u - 0.02, u + 0.32, y - 0.2, y, 0.01);
      if (!far) { PW.card(WHITE, m, u + 0.04, u + 0.26, y - 0.15, y - 0.06, 0.013); PW.write(INK, m, name, 0.03, u + 0.15, y - 0.12, 0.016, 0.2); }
    }
    if (!far) {
      PW.card(WHITE, m, 0.0, 0.5, 1.88, 1.94, 0.003);
      PW.write(INK, m, "คลัง PDS/INVOICE", 0.03, 0.25, 1.895, 0.006, 0.46);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) PW.card("#c6d4de", m, -0.25 + c * 0.13, -0.17 + c * 0.13, 1.3 + r * 0.25, 1.5 + r * 0.25, 0.01);
      PW.card(WHITE, m, 0.65, 1.55, 1.7, 1.98, 0.003);
      PW.write("#1d4fa8", m, "จุดติดต่อ รับ/ส่ง", 0.06, 1.1, 1.86, 0.006, 0.85);
      PW.write("#1d4fa8", m, "หน่วยจัดส่งและคลังสินค้า", 0.05, 1.1, 1.74, 0.006, 0.85);
      PW.card(WHITE, m, 1.6, 2.25, 1.35, 1.98, 0.003);
      PW.write(RED, m, "CH", 0.1, 1.72, 1.84, 0.006, 0.15);
      PW.write("#1d4fa8", m, "SAFETY CULTURE", 0.03, 1.95, 1.62, 0.006, 0.55);
      for (const [u0, u1] of [[0.6, 0.95], [1.05, 1.45]]) PW.card(WHITE, m, u0, u1, 1.15, 1.55, 0.006);
    }
    const c = PW.axes(208.4, WALL_Z - 0.01, "-z");
    PW.solid(BLACK, c, -0.3, 0.3, 2.2, 2.4, 0, 0.08, "FLRTD");
    if (!far) PW.write("#ff3b2f", c, "16:38:49", 0.12, 0, 2.245, 0.085, 0.54);
    fan(W, far, PW, 207.25, 2.45, 4.2, "-z", 0.28, 0.25);
  }

  // ---- LANE 1..5 call boards hanging over the east side of the square (look east), SHIPPING AREA sign under them
  {
    const x = 218.75;
    blk("#59635f", x - 0.08, x + 0.08, 5.2, 5.4, -7.0, 4.5, "FKLRTD", PW);
    for (const z of [-7.0, -1.25, 4.4]) blk("#59635f", x - 0.03, x + 0.03, 5.4, 6.9, z - 0.03, z + 0.03, "FKLR", PW);
    const LIGHTS = ["#3dff7a", "#3dff7a", "#ff3b3b", "#3dff7a", "#3d8bff", "#3dff7a", "#3dff7a", "#3dff7a", "#3d8bff"];
    [-5.6, -3.5, -1.4, 0.7, 2.8].forEach((z, i) => {
      const m = PW.axes(x - 0.09, z, "-x");
      for (const e of [-0.35, 0.35]) blk(DARK, x - 0.1, x - 0.08, 5.1, 5.2, z + e - 0.01, z + e + 0.01, "FKLR", PW);
      PW.solid("#4a1c1e", m, -0.55, 0.55, 4.05, 5.1, -0.06, 0.0, "FKLRTD");
      PW.card(WHITE, m, -0.25, 0.25, 4.92, 5.06, 0.003);
      if (!far) PW.write(INK, m, `LANE ${i + 1}`, 0.08, 0, 4.95, 0.006, 0.45);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const [u, y] = [-0.25 + c * 0.25, 4.72 - r * 0.22];
        PW.card(LIGHTS[(r * 3 + c + i * 2) % 9], m, u - 0.07, u + 0.07, y - 0.06, y + 0.06, 0.004);
        if (!far) PW.card(WHITE, m, -0.52, -0.38, y - 0.04, y + 0.04, 0.004);
      }
      if (!far) for (const u of [-0.3, 0, 0.3]) PW.card(WHITE, m, u - 0.1, u + 0.1, 4.1, 4.18, 0.004);
    });
    PW.hang(x - 0.09, 3.95, -0.35, "-x", { w: 1.7, h: 0.34, edge: "#1d62bd", lines: [["SHIPPING AREA", 0.17]] });
    for (const e of [-0.6, 0.6]) blk(DARK, x - 0.1, x - 0.08, 3.98, 5.2, -0.35 + e - 0.008, -0.35 + e + 0.008, "FKLR", PW);
  }
  return [...k.out("area_F9_shipping", true), ...W.out("area_walls", true)];
}
