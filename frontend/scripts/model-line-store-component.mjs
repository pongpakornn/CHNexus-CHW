// STORE COMPONENT PART + STORE PACKING mezzanine (F8 north: east wall x 188.7 .. column line x 200.75) · drawn from นนท์'s photos and the floor-plan board (2026-12-19)
//   NEW plant coordinates (main aisle already widened), +X west, +Z north · the company road (main aisle) runs south of z -8.12, the north wall is z 4.6.
//   The friend's deck, its columns, the orange railing and the loft carton pallets stay (FX-F8N-LOFT-PALLET); all below the deck and in front of it is drawn here.
//   Floor-plan board: ZONE A (A1-A57) front, B (B1-B68) middle, C (C1-C60) back, one wooden 3-level rack each (bottom / middle / top labels), RUNOUT along the back,
//   RECHECK east of ZONE A, COMPONENT placing area east, desks + CENTER along the road, INCOMING on the west side (customer part board fence, NG / NC boxes, lane).
import { kit } from "./model-line-edits.mjs";
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";
import { fan, lamp, table } from "./model-line-zonekm.mjs";

/** what stood here in the friend's file (plant-file coordinates: z 4.5 m south of today): every loose part under the deck level (top <= y), deck + its columns stay */
export const DROP_F8 = [
  { area: "area_F8_north_store", mat: /^(?!M_F8N_(Mezz|Deck)$)/, box: [188.77, 200.455, -12.95, -0.03], y: 2.695, n: 11853 },
  { area: "area_F8_north_store", mat: /^(?!M_F8N_(Mezz|Deck)$)/, box: [200.455, 201.76, -11.92, -2.1], y: 2.695, n: 2018 },
];

const [WOOD, WOOD2, POST, LBL_G, LBL_B, PAPER, INK] = ["#cdb68c", "#bba47a", "#d7c7a3", "#138a4a", "#1f5fbf", "#f3f4f1", "#1b1e22"];
const [KRAFT, BLUEBIN, BLACK, GREYBOX, BROWN, GREEN, RED, YELLOW] = [["#b98f5c", "#a87f4f", "#c69b66"], "#2a5fb7", "#1d1f22", "#8e9497", "#7c5a49", "#1f8a55", "#c4262c", "#efcd2b"];
const [FENCE, BOARD, STEEL, DARK, WHITE, ORANGE, FILM, BRICK] = ["#2f9467", "#1f5fc4", "#7d8588", "#2b2f33", "#f2f3f0", "#e8731c", "#e6edf1aa", "#8e4532"];
const BW = 1.26; // one rack bay = 3 label places

/** the three racks: west end, front face (looks south), labels of the bottom / middle / top level, colour of the label strip, ids of the three parts */
const ROWS = [
  { zone: "A", xW: 199.75, zF: -2.05, n: [21, 18, 18], first: [1, 22, 40], strip: LBL_G, ids: [1, 2, 3], parts: [3, 2, 2] },
  { zone: "B", xW: 199.75, zF: -0.05, n: [23, 21, 24], first: [1, 24, 45], strip: LBL_B, ids: [4, 5, 6], parts: [3, 3, 2] },
  { zone: "C", xW: 199.75, zF: 1.85, n: [21, 21, 18], first: [1, 22, 43], strip: LBL_G, ids: [7, 8, 9], parts: [3, 2, 2] },
];
const LEVELS = [0.12, 0.72, 1.32];
const D = 0.6; // rack depth
/** [bay from, bay to) of each part of a rack */
const parts = (r) => r.parts.map((n, i) => [r.parts.slice(0, i).reduce((a, b) => a + b, 0), r.parts.slice(0, i + 1).reduce((a, b) => a + b, 0)]);
const bayX = (r, b) => r.xW - b * BW;
const RUNOUT = [[189.7, 3.45], [190.95, 3.45], [192.85, 3.45], [194.05, 3.45], [195.25, 3.45], [196.85, 3.45], [198.05, 3.45], [199.25, 3.45], [189.85, 1.25], [189.85, 2.35]];
const LOFT = [[189.6, 3.3], [190.9, 3.3], [193.0, 3.3], [194.3, 3.3], [195.6, 3.3], [197.1, 3.3], [198.5, 3.3], [193.5, 0.9], [194.9, 0.9], [197.4, 0.9], [198.8, 0.9]];
const around = (x, z, a, b) => [x - a, x + a, z - b, z + b];

/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins (the long fence last) · ids stay for ever: the FX-F8N ones were the friend's props here and now name what stands at their place */
export const MOVE = [
  ...ROWS.flatMap((r) => parts(r).map(([b0, b1], i) => ({ id: `FX-F8N-SHELF-${r.ids[i]}`, name: `ZONE ${r.zone} RACK ${i + 1}`, th: `ชั้นไม้ ZONE ${r.zone} ส่วนที่ ${i + 1}`, box: [bayX(r, b1) - 0.06, bayX(r, b0) + 0.06, r.zF - 0.4, r.zF + D + 0.35], kind: "rack", decks: [0.12, 0.72, 1.32] }))),
  { id: "FX-F8N-BAG-RACK-1", name: "RECHECK TABLE", th: "โต๊ะ Recheck ชิ้นงาน (D4)", box: [189.1, 190.5, -2.4, -1.5] },
  { id: "FX-F8N-ROLL-RACK-1", name: "IN OUT ROLLER RACK", th: "ชั้นรางลูกกลิ้ง IN / OUT (ทางเข้า Store)", box: [195.2, 197.2, -7.95, -6.87] },
  { id: "FX-F8N-DESK-1", name: "STORE OFFICER DESK", th: "โต๊ะเจ้าหน้าที่ Store ควบคุมการนำจ่าย", box: [194.5, 196.05, -4.65, -2.95] },
  { id: "FX-F8N-DESK-2", name: "PC DESK", th: "โต๊ะคอมพิวเตอร์ IPS ข้างทางเข้า", box: [197.3, 198.95, -8.0, -6.9] },
  { id: "FX-F8N-BOX-PALLET-1", name: "FC-TEC CRATE PALLET", th: "พาเลทลัง THAI FC-TEC", box: [190.85, 192.05, -8.02, -6.82] },
  { id: "FX-F8N-BOX-PALLET-2", name: "FC-TEC CRATE STACKS", th: "กองลัง FCTEC-TSF", box: [190.85, 192.05, -6.8, -5.9] },
  { id: "FX-F8N-BOX-PALLET-3", name: "CHR CRATE PALLET", th: "พาเลทลังดำ CHR", box: [189.6, 190.8, -6.98, -5.85] },
  { id: "FX-F8N-BOX-PALLET-4", name: "BROWN CRATES AND BINS", th: "ลังน้ำตาลและกล่องฟ้า", box: [188.82, 189.6, -6.98, -5.85] },
  { id: "FX-F8N-ROLL-PALLET-1", name: "CENTER ROLLER TABLES", th: "Center นำจ่ายงาน (โต๊ะลูกกลิ้ง)", box: [196.35, 199.05, -4.6, -3.15] },
  { id: "FX-F8N-GREEN-BOXES-1", name: "CODE 81 CRATES", th: "ลังเขียว CODE 81 บนพาเลท", box: [201.05, 202.45, -7.02, -5.83] },
  { id: "FX-F8N-BLACK-BOXES-1", name: "INCOMING PALLETS", th: "พาเลทดำพื้นที่ INCOMING", box: [201.05, 202.45, -5.83, -2.48] },
  { id: "FX-F8N-SIGN-FENCE-1", name: "LIMIT SAMPLE PARTS BOARD", th: "รั้วบอร์ด LIMIT SAMPLE PARTS ชิ้นงานตัวอย่างลูกค้า", box: [200.42, 200.66, -7.6, -1.8] },
  { id: "FX-F8S-KANBAN-POST", name: "KANBAN POST", th: "ตู้ Kanban Post ดำ / เขียว ข้างโต๊ะ PC", box: [199.25, 200.4, -7.4, -6.9] },
  { id: "FX-F8S-LOT-SIZE-POST", name: "LOT SIZE POST", th: "บอร์ด LOT SIZE POST + โต๊ะตาชั่ง", box: [192.25, 194.25, -7.2, -6.4] },
  { id: "FX-F8S-KANBAN-CABINET", name: "KANBAN CABINET", th: "ตู้ Kanban", box: [199.15, 200.3, -3.7, -2.85] },
  { id: "FX-F8S-QC-DESK", name: "QC INCOMING DESK", th: "โต๊ะทำงาน QC Incoming", box: [192.7, 194.35, -4.65, -2.95] },
  ...[[190.05, -4.6], [191.35, -4.6], [191.35, -3.4]].map(([x, z], i) => ({ id: `FX-F8S-COMP-PALLET-${i + 1}`, name: `COMPONENT PALLET ${i + 1}`, th: `พาเลทพื้นที่จัดวางชิ้นงาน Component ${i + 1}`, box: around(x, z, 0.6, 0.6) })),
  { id: "FX-F8S-CARTON-PALLET", name: "WRAPPED CARTON PALLET", th: "พาเลทกล่องห่อฟิล์ม", box: [189.15, 190.35, -8.02, -6.98] },
  { id: "FX-F8S-WH-PALLET", name: "W/H PALLET", th: "พาเลทฟ้า W/H + พาเลทไม้ห่อฟิล์ม", box: [200.96, 202.45, -2.52, -1.35] },
  { id: "FX-F8S-FIRE-GUARD", name: "FIRE EXTINGUISHER GUARD", th: "คอกกั้นถังดับเพลิง + ป้ายเสา", box: [200.96, 201.5, -8.0, -7.1] },
  ...RUNOUT.map(([x, z], i) => ({ id: `FX-F8S-RUNOUT-${i + 1}`, name: `RUNOUT PALLET ${i + 1}`, th: `พาเลทพื้นที่จัดเก็บ Runout ${i + 1}`, box: around(x, z, 0.6, 0.57) })),
  ...LOFT.map(([x, z], i) => ({ id: `FX-F8S-LOFT-STACK-${i + 1}`, name: `LOFT CARTON STACK ${i + 1}`, th: `กองกล่องกระดาษห่อฟิล์มบนชั้นลอย ${i + 1}`, box: around(x, z, 0.56, 0.56), y: [2.69, 4.6] })),
  { id: "FX-F8S-LOFT-SIGNS", name: "STORE PACKING SIGNS", th: "ป้าย STORE PACKING / CUSTOMER / ไฟไซเรน", box: [192.1, 200.32, -2.9, -2.55], y: [1.9, 4.2] },
  { id: "FX-F8S-STAIRS", name: "LOFT STAIRS", th: "บันไดขึ้นชั้นลอย", box: [200.22, 201.0, -1.45, 3.4] },
  // the fence set in front of the Store = single pieces (one group by default, LAYOUT can ungroup): boards / posters before the spans they hang on · the old id stays with the first span behind the PC desk
  ...[["IPS", 198.27, 198.74], ["SAFETY CULTURE", 197.79, 198.26], ["SAFETY GUIDERS", 197.31, 197.78]].map(([t, x0, x1], i) => ({ id: `FX-F8S-POSTER-${i + 1}`, name: `${t} POSTER`, th: `โปสเตอร์ ${t} บนรั้วหลังโต๊ะ PC`, box: [x0, x1, -6.9, -6.879], y: [0.65, 1.47], group: "FX-F8N-FAN-FENCE-1" })),
  ...[[198.8, 200.42], [197.23, 198.8]].map((x, i) => ({ id: `FX-F8S-BLUE-BOARD-${i + 1}`, name: `BLUE BOARD ${i + 1}`, th: `บอร์ดฟ้าเหนือรั้ว แผ่นที่ ${i + 1}`, box: [...x, -6.95, -6.84], y: [1.45, 2.45], group: "FX-F8N-FAN-FENCE-1" })),
  { id: "FX-F8S-CHANGING-BOARD", name: "CHANGING POINT BOARD", th: "บอร์ด CHANGING POINT MANAGEMENT", box: [192.28, 195.02, -7.97, -7.924], y: [0.5, 2.0], group: "FX-F8N-FAN-FENCE-1" },
  { id: "FX-F8S-MATERIAL-SIGN", name: "MATERIAL AREA SIGN", th: "ป้ายพื้นที่วางงาน MATERIAL, COMPONENT PART", box: [192.13, 192.172, -7.42, -6.48], y: [1.45, 2.02], group: "FX-F8N-FAN-FENCE-1" },
  { id: "FX-F8N-FAN-FENCE-1", name: "STORE FENCE BACK 1", th: "รั้วเขียวหลังโต๊ะ PC ช่วงที่ 1", box: [198.825, 200.45, -6.88, -6.82], kind: "fence", group: "FX-F8N-FAN-FENCE-1" },
  { id: "FX-F8S-FENCE-BACK-2", name: "STORE FENCE BACK 2", th: "รั้วเขียวหลังโต๊ะ PC ช่วงที่ 2", box: [197.2, 198.825, -6.88, -6.82], kind: "fence", group: "FX-F8N-FAN-FENCE-1" },
  { id: "FX-F8S-FENCE-FRONT-1", name: "STORE FENCE FRONT 1", th: "รั้วเขียวหน้า Store ช่วงที่ 1", box: [193.65, 195.15, -7.93, -7.87], kind: "fence", group: "FX-F8N-FAN-FENCE-1" },
  { id: "FX-F8S-FENCE-FRONT-2", name: "STORE FENCE FRONT 2", th: "รั้วเขียวหน้า Store ช่วงที่ 2", box: [192.17, 193.65, -7.93, -7.87], kind: "fence", group: "FX-F8N-FAN-FENCE-1" },
  { id: "FX-F8S-FENCE-SIDE-1", name: "STORE FENCE SIDE", th: "รั้วเขียวด้านข้าง Store", box: [192.17, 192.23, -7.9, -5.97], kind: "fence", group: "FX-F8N-FAN-FENCE-1" },
  // bays = floor paint as props of their own (y: only what lies flat on the floor), last so they take nothing from the things above
  { id: "FX-F8S-INCOMING-BAY", name: "INCOMING AREA BAY", th: "ช่อง INCOMING AREA กรอบขาว + ตัวอักษรบนพื้น", box: [200.99, 202.46, -7.06, -1.39], y: [0, 0.06] },
  { id: "FX-F8S-TRUCK-LANE", name: "TRUCK LANE LINES", th: "เส้นส้ม / ขาว ขอบช่องจอดรถบรรทุกฝั่ง INCOMING", box: [202.46, 202.66, -8.13, 4.46], y: [0, 0.06] },
];

let seed = 1;
const rnd = () => { const s = Math.sin(seed++ * 12.9898) * 43758.5453; return s - Math.floor(s); };

export function storeComponent(far) {
  seed = 1;
  const k = kit();
  const P = props(k, far);
  const W = kit(); // walls, wall boxes: stay where they are
  const PW = props(W, far);
  const { axes, card, solid, write, pipe, pallet, hang, flat } = P;
  const I = axes(0, 0, "+z");
  const blk = (c, x0, x1, y0, y1, z0, z1, s = "FKLRT") => solid(c, I, x0, x1, y0, y1, z0, z1, s);
  /** flat paint / text on the floor: dir = where the reader looks (n: from the south, e: from the west) */
  const paint = (c, x0, x1, z0, z1, y = 0.035) => flat(c, I, x0, x1, y, z0, z1);
  const floorText = (c, str, size, x, z, dir, width = Infinity) => {
    const map = dir === "n" ? (u, v) => [x - u, 0.042, z + v] : dir === "s" ? (u, v) => [x + u, 0.042, z - v] : (u, v) => [x - v, 0.042, z - u];
    for (const t of letters(str, size, width)) k.tri(c, t.map(([u, v]) => map(u, v)));
  };
  const frame = (c, x0, x1, z0, z1, w = 0.06) => { paint(c, x0, x1, z0, z0 + w, 0.037); paint(c, x0, x1, z1 - w, z1, 0.037); paint(c, x0, x0 + w, z0, z1, 0.037); paint(c, x1 - w, x1, z0, z1, 0.037); };
  /** plate with a coloured border and a title: (x, z) = middle of its foot line, looks to dir */
  const plate = (m, u0, u1, y0, y1, w, bg, edge, text, ink, size) => {
    card(edge, m, u0, u1, y0, y1, w);
    card(bg, m, u0 + 0.02, u1 - 0.02, y0 + 0.02, y1 - 0.02, w + 0.003);
    if (!far && text) write(ink, m, text, size, (u0 + u1) / 2, (y0 + y1) / 2 - size * 0.35, w + 0.006, u1 - u0 - 0.08);
  };
  const crate = (c, rim, x, z, y, w, d, h, label = PAPER) => {
    blk(c, x - w / 2, x + w / 2, y, y + h - 0.012, z - d / 2, z + d / 2, far ? "FKLR" : "FKLRT");
    blk(rim, x - w / 2 - 0.006, x + w / 2 + 0.006, y + h - 0.025, y + h, z - d / 2 - 0.006, z + d / 2 + 0.006, far ? "T" : "FKLRT");
    if (!far && label) card(label, axes(x, z, "-z"), -w * 0.22, w * 0.12, y + h * 0.3, y + h * 0.7, d / 2 + 0.004);
  };
  const cartons = (x, z, y, w, d, h, wrap = false) => {
    blk(KRAFT[0], x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2);
    if (!far) for (let t = y + 0.3; t < y + h - 0.05; t += 0.3) blk(KRAFT[1], x - w / 2 - 0.004, x + w / 2 + 0.004, t, t + 0.012, z - d / 2 - 0.004, z + d / 2 + 0.004, "FKLR");
    if (wrap) blk(FILM, x - w / 2 - 0.015, x + w / 2 + 0.015, y - 0.02, y + h + 0.015, z - d / 2 - 0.015, z + d / 2 + 0.015);
  };

  // ---- the three wooden racks under the deck (labels A1 .. on the west end, like the board seen from the road)
  for (const r of ROWS) {
    const [z0, z1] = [r.zF, r.zF + D];
    for (const [b0, b1] of parts(r)) {
      const [xa, xb] = [bayX(r, b1) + 0.004, bayX(r, b0) - 0.004]; // a hair apart: the parts stay loose from each other
      for (let b = b0; b <= b1; b++) for (const z of [z0 + 0.03, z1 - 0.03]) blk(POST, bayX(r, b) - 0.03, bayX(r, b) + 0.03, 0, 1.9, z - 0.03, z + 0.03, "FKLRT");
      for (const y of [...LEVELS, 1.88]) for (const z of [z0, z1 - 0.045]) blk(WOOD, xa, xb, y - 0.07, y, z, z + 0.045, "FKT");
      LEVELS.forEach((y, lv) => {
        flat(WOOD2, I, xa, xb, y - 0.012, z0 + 0.045, z1 - 0.045);
        card(r.strip, axes((xa + xb) / 2, z0, "-z"), -(xb - xa) / 2, (xb - xa) / 2, y - 0.07, y - 0.005, 0.003);
        const top = lv === 2 ? 0.62 : 0.5;
        if (far) return blk(KRAFT[lv % 3], xa + 0.04, xb - 0.04, y, y + top * 0.7, z0 + 0.08, z1 - 0.08, "FKT");
        for (let s = b0 * 3; s < b1 * 3; s++) {
          const no = r.first[lv] + s;
          if (s >= r.n[lv]) continue;
          const x = r.xW - (s + 0.5) * (BW / 3);
          const m = axes(x, z0, "-z");
          card(PAPER, m, -0.19, -0.1, y - 0.062, y - 0.012, 0.006);
          if (s % 3 === 0) write(INK, m, `${r.zone}${no}`, 0.035, -0.145, y - 0.05, 0.009, 0.085);
          const kind = Math.floor(rnd() * 7);
          const zc = (z0 + z1) / 2;
          if (kind < 3) { const h = 0.18 + rnd() * (top - 0.22); blk(KRAFT[kind], x - 0.17, x + 0.17, y, y + h, zc - 0.22, zc + 0.22); card(PAPER, m, -0.08, 0.06, y + h * 0.4, y + h * 0.75, z0 - zc + 0.226); }
          else if (kind === 3) crate(BLUEBIN, "#1f4c95", x, zc, y, 0.36, 0.48, 0.2);
          else if (kind === 4) { crate(BLACK, "#2c2f33", x, zc, y, 0.36, 0.48, 0.22); if (lv < 2) crate(BLACK, "#2c2f33", x, zc, y + 0.22, 0.36, 0.48, 0.22); }
          else if (kind === 5) crate(GREYBOX, "#767c80", x, zc, y, 0.36, 0.48, 0.16, null);
        }
      });
      // tube light over the aisle in front, the zone sign on the west part
      lamp(k, far, xa + 0.15, xb - 0.15, 2.48, r.zF - 0.25);
      if (b0 === 0) hang(r.xW - 0.45, 2.5, r.zF - 0.1, "-z", { w: 0.5, h: 0.38, edge: "#1f8a4c", lines: [[`ZONE ${r.zone}`, 0.09, "#1d62bd"], [`${r.zone}1-${r.zone}${r.first[2] + r.n[2] - 1}`, 0.07, "#1d62bd"]] });
    }
  }

  // ---- RUNOUT pallets along the back and the east end, RECHECK table (D4), COMPONENT placing area under the east wing of the deck
  RUNOUT.forEach(([x, z], i) => {
    const top = pallet(x, z, { kind: "wood", w: 1.1, d: 1.05 });
    if (i % 3 === 1) for (const [u, v] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) for (let j = 0; j < 3; j++) crate(j % 2 ? GREYBOX : "#7f868a", "#6b7175", x + u, z + v, top + j * 0.15, 0.5, 0.38, 0.15, j === 2 ? PAPER : null);
    else cartons(x, z, top, 1.0, 0.95, 0.5 + (i % 4) * 0.22, i % 2 === 0);
  });
  paint(YELLOW, 189.0, 190.75, -2.45, -0.95);
  if (!far) floorText(INK, "RECHECK", 0.18, 189.88, -1.02, "n", 1.5);
  table(k, far, 189.2, 190.4, -2.28, -1.65, 0.78, [0.25]);
  if (!far) { cartons(189.5, -1.97, 0.78, 0.4, 0.32, 0.25); crate(BLUEBIN, "#1f4c95", 190.05, -1.97, 0.78, 0.4, 0.3, 0.18); }
  paint(YELLOW, 189.0, 191.95, -5.65, -2.85);
  frame(WHITE, 189.1, 189.95, -3.45, -2.92, 0.04);
  frame(WHITE, 190.05, 190.9, -3.45, -2.92, 0.04);
  if (!far) floorText(INK, "COMPONENT", 0.2, 190.5, -5.5, "n", 2.4);
  [[190.05, -4.6], [191.35, -4.6], [191.35, -3.4]].forEach(([x, z], i) => {
    const top = pallet(x, z, { kind: "wood", w: 1.1, d: 1.0 });
    if (i === 0) for (let j = 0; j < 6; j++) blk(j % 2 ? "#9aa1a5" : "#848b8f", x - 0.5, x + 0.5, top + j * 0.06, top + j * 0.06 + 0.05, z - 0.42 + j * 0.02, z + 0.38 - j * 0.02); // steel strips waiting to be cut
    else cartons(x, z, top, 1.0, 0.9, i === 1 ? 0.7 : 1.05, i === 2);
  });

  // ---- front along the walkway (photos 111-114, west -> east): KANBAN POST cabinet + PC desk under the blue boards, the grey IN / OUT roller rack (the way in),
  //      CHANGING POINT MANAGEMENT board on the green fence, tote / crate pallets at the brick wall
  const [ZF, ZB] = [-7.9, -6.85]; // front fence line, fence set back behind the desk
  /** green bar fence, every span a prop of its own (MOVE): its rails end 3 mm before the next span and it has a post just inside each end, so two posts stand side by side */
  const bars = (ax, az, bx, bz, y1 = 1.5) => {
    const l = Math.hypot(bx - ax, bz - az);
    const at = (t) => [ax + ((bx - ax) * t) / l, az + ((bz - az) * t) / l];
    const bar = (t, s, y0, y, c = FENCE) => { const [x, z] = at(t); blk(c, x - s, x + s, y0, y, z - s, z + s, "FKLR"); };
    const wide = (a, b) => (Math.abs(a - b) < 1e-6 ? 0.02 : 0); // only across the fence
    const n = Math.max(1, Math.round(l / 1.3));
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i * l) / n, ((i + 1) * l) / n];
      for (const y of [0.12, y1]) { const [x0, z0] = at(t0 + 0.003); const [x1, z1] = at(t1 - 0.003); blk(FENCE, Math.min(x0, x1) - wide(x0, x1), Math.max(x0, x1) + wide(x0, x1), y - 0.04, y, Math.min(z0, z1) - wide(z0, z1), Math.max(z0, z1) + wide(z0, z1), "FKLRT"); }
      for (const t of [t0 + 0.028, t1 - 0.028]) bar(t, 0.025, 0, y1 + 0.02, "#26845a");
      for (let t = t0 + 0.13, j = 0; t < t1 - 0.1; t += 0.13, j++) if (!far || j % 3 === 0) bar(t, 0.015, 0.08, y1 - 0.04);
    }
  };
  bars(195.1, ZF, 192.2, ZF, 1.0);
  bars(200.4, ZB, 197.25, ZB);
  bars(192.2, ZF, 192.2, -6.0);
  // blue boards on the set-back fence, IPS / safety posters behind the desk (look to the walkway)
  const f = axes(198.825, ZB - 0.02, "-z");
  for (const [u0, u1] of [[-1.55, 0.0], [0.05, 1.55]]) { solid(BOARD, f, u0, u1, 1.6, 2.4, -0.01, 0.01, "FKLRT"); if (!far) for (const u of [u0 + 0.02, u1 - 0.02]) card("#7a5a3a", f, u - 0.02, u + 0.02, 1.6, 2.4, 0.012); }
  for (const [u0, u1] of [[-1.5, 0.02], [0.03, 1.5]]) solid("#e8dfb8", f, u0, u1, 1.5, 1.6, -0.01, 0.06, "FLRT"); // the ledge in two: each half goes with its board
  for (const [u0, head, title] of [[0.1, "#c4262c", "IPS"], [0.58, "#1f8a55", "SAFETY CULTURE"], [1.06, "#2f7fc4", "SAFETY GUIDERS"]]) {
    card("#f6f3e6", f, u0, u0 + 0.44, 0.7, 1.45, 0.012);
    card(head, f, u0 + 0.03, u0 + 0.41, 1.33, 1.42, 0.015);
    if (far) continue;
    write(WHITE, f, title, 0.03, u0 + 0.22, 1.355, 0.018, 0.36);
    card("#a9cf8e", f, u0 + 0.07, u0 + 0.37, 0.95, 1.27, 0.015);
    for (let i = 0; i < 3; i++) card("#b9bdc2", f, u0 + 0.06, u0 + 0.38, 0.8 + i * 0.045, 0.815 + i * 0.045, 0.015);
  }
  // KANBAN POST cabinet: two black units, a green card in each slot band
  for (const x of [199.55, 200.1]) {
    const m = axes(x, -7.12, "-z");
    solid(BLACK, m, -0.26, 0.26, 0, 1.85, -0.2, 0.2, "FKLRT");
    solid("#26845a", m, -0.27, 0.27, 1.85, 1.89, -0.21, 0.21, "FKLRT");
    for (let i = 0; i < 5; i++) card("#2fb35a", m, -0.02, 0.22, 0.2 + i * 0.33, 0.44 + i * 0.33, 0.203);
    if (!far) for (let i = 0; i < 11; i++) card("#4a4f55", m, -0.24, -0.04, 0.12 + i * 0.155, 0.135 + i * 0.155, 0.203);
  }
  // PC desk: white top, wide monitor + tower, the chair on the walkway side
  table(k, far, 197.45, 198.85, -7.5, -6.95, 0.74, [], "#a8a9a4");
  if (!far) flat("#ecebe6", I, 197.46, 198.84, 0.741, -7.49, -6.96);
  blk(DARK, 197.78, 198.36, 0.86, 1.22, -7.12, -7.08);
  card("#e7eef4", axes(198.07, -7.12, "-z"), -0.27, 0.27, 0.88, 1.2, 0.003);
  if (!far) { card("#c94a48", axes(198.07, -7.12, "-z"), -0.27, 0.27, 1.16, 1.2, 0.005); card("#7ea6c9", axes(198.07, -7.12, "-z"), -0.05, 0.22, 0.92, 1.1, 0.005); blk(DARK, 198.04, 198.1, 0.74, 0.86, -7.1, -7.04); blk("#3a3d41", 197.85, 198.3, 0.74, 0.755, -7.38, -7.25); }
  blk(BLACK, 197.5, 197.7, 0.74, 1.16, -7.3, -6.98);
  const chair = (x, z, dir) => {
    const m = axes(x, z, dir);
    solid(BLACK, m, -0.03, 0.03, 0.05, 0.44, -0.03, 0.03, "FKLR");
    solid(BLACK, m, -0.24, 0.24, 0.44, 0.5, -0.22, 0.24);
    solid(BLACK, m, -0.22, 0.22, 0.5, 0.98, -0.28, -0.22);
    if (!far) for (let i = 0; i < 5; i++) { const t = (i * 2 * Math.PI) / 5; pipe(m(0, 0.05, 0), m(0.25 * Math.cos(t), 0.03, 0.25 * Math.sin(t)), 0.012, DARK); }
  };
  chair(198.05, -7.7, "+z");

  // IN / OUT: grey roller rack, three slanted tiers (IN on top, OUT twice below), three lanes, labels to the walkway, green rails on top
  {
    const m = axes(196.2, -7.37, "-z");
    for (const u of [-0.92, 0.92]) for (const w of [-0.45, 0.45]) solid("#6f777b", m, u - 0.022, u + 0.022, 0, 1.72, w - 0.022, w + 0.022, "FKLRT");
    for (const [yb, yf, label] of [[1.48, 1.2, "IN"], [0.98, 0.72, "OUT"], [0.42, 0.16, "OUT"]]) {
      const s = (w) => yb + ((yf - yb) * (w + 0.5)) / 1.0;
      for (const w of [-0.47, 0.47]) solid("#6f777b", m, -0.92, 0.92, s(w) - 0.05, s(w), w - 0.022, w + 0.022, "FKT");
      for (let i = 0; i < 3; i++) {
        const u = -0.9 + (i + 0.5) * 0.6;
        for (const q of [-0.16, 0.16]) P.face("#8d9599", m, [[u + q - 0.06, s(-0.47), -0.47], [u + q + 0.06, s(-0.47), -0.47], [u + q + 0.06, s(0.47), 0.47], [u + q - 0.06, s(0.47), 0.47]]);
        if (!far) for (const q of [-0.16, 0.16]) for (let w = -0.42; w < 0.42; w += 0.09) P.face("#c7ccce", m, [[u + q - 0.05, s(w) + 0.012, w], [u + q + 0.05, s(w) + 0.012, w], [u + q + 0.05, s(w + 0.035) + 0.012, w + 0.035], [u + q - 0.05, s(w + 0.035) + 0.012, w + 0.035]]);
        card("#cfe3f3", m, u - 0.13, u + 0.13, yf - 0.16, yf - 0.06, 0.495);
        if (!far) { card(WHITE, m, u - 0.12, u + 0.12, yf - 0.15, yf - 0.1, 0.497); write("#1b2a4a", m, label, 0.045, u, yf - 0.145, 0.499, 0.22); }
      }
    }
    for (const u of [-0.85, 0.85]) pipe(m(u, 1.72, 0.45), m(u, 2.1, -0.45), 0.03, "#1f8a55");
    pipe(m(-0.85, 2.1, -0.45), m(0.85, 2.1, -0.45), 0.025, "#1f8a55");
    // green crates in the east lane of the middle tier, a grey tote on the top tier
    for (let j = 0; j < 2; j++) crate(GREEN, "#1a6f46", 195.6, -7.42, 0.86 + j * 0.15, 0.46, 0.36, 0.15, j ? PAPER : null);
    crate(GREYBOX, "#767c80", 196.8, -7.22, 1.42, 0.44, 0.34, 0.14, null);
  }

  // CHANGING POINT MANAGEMENT: green board on the front fence, 4 x 3 cells of papers, the title strip on top
  {
    const m = axes(193.65, ZF - 0.03, "-z");
    solid("#1f9a52", m, -1.35, 1.35, 0.55, 1.95, -0.005, 0.02, "FLRT");
    card(WHITE, m, -0.6, 0.6, 1.83, 1.92, 0.023);
    if (!far) {
      write(INK, m, "CHANGING POINT MANAGEMENT", 0.045, 0, 1.85, 0.026, 1.1);
      for (const u of [-0.65, 0, 0.65]) card("#8fd17e", m, u - 0.008, u + 0.008, 0.6, 1.8, 0.023);
      for (const y of [1.0, 1.4]) card("#8fd17e", m, -1.3, 1.3, y - 0.008, y + 0.008, 0.023);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
        const [u0, y0] = [-1.3 + c * 0.65, 0.6 + r * 0.4];
        card(PAPER, m, u0 + 0.06, u0 + 0.06 + 0.42 + ((c + r) % 2) * 0.08, y0 + 0.05, y0 + 0.3, 0.025);
        card("#f4f4ee", m, u0 + 0.2, u0 + 0.45, y0 + 0.33, y0 + 0.37, 0.025);
        if ((c * 3 + r) % 3 === 0) for (let i = 0; i < 3; i++) card("#9aa3a8", m, u0 + 0.1, u0 + 0.4, y0 + 0.1 + i * 0.06, y0 + 0.11 + i * 0.06, 0.027);
      }
      ["#2f7fc4", "#2f7fc4", "#c4262c", YELLOW, "#2f9a5c", "#c4262c"].forEach((c, i) => card(c, m, -1.25 + i * 0.07, -1.19 + i * 0.07, 1.72, 1.78, 0.027));
    }
  }
  // the old sign of the material area on the side fence (looks east)
  const e = axes(192.17, -6.95, "-x");
  plate(e, -0.45, 0.45, 1.62, 2.0, 0.02, PAPER, "#2f7fc4", "พื้นที่วางงาน MATERIAL, COMPONENT PART", INK, 0.05);
  for (const u of [-0.4, 0.4]) card(DARK, e, u - 0.01, u + 0.01, 1.48, 1.62, 0.015);

  // LOT SIZE POST behind the CHANGING POINT board: blue slot board on a blue table, pigeonholes below, scale on a green table beside it (look inside)
  {
    const m = axes(193.55, -6.9, "+z");
    for (const u of [-0.58, 0.58]) for (const w of [-0.22, 0.22]) pipe(m(u, 0, w), m(u, 0.72, w), 0.02, "#d9dcd8");
    solid(BOARD, m, -0.62, 0.62, 0.72, 0.78, -0.26, 0.26);
    solid(BOARD, m, -0.6, 0.6, 0.3, 0.7, -0.24, 0.24, "FLR");
    solid(BOARD, m, -0.6, 0.6, 0.78, 2.12, -0.26, -0.2);
    card(YELLOW, m, -0.22, 0.22, 1.9, 2.07, -0.195);
    if (!far) {
      write(INK, m, "LOT SIZE POST", 0.05, 0, 1.99, -0.19, 0.4);
      write(INK, m, "COMPONENT PART", 0.03, 0, 1.93, -0.19, 0.4);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
        const [u0, y0] = [-0.55 + c * 0.37, 0.88 + r * 0.2];
        card(["#f1d58a", "#f2b3c8", "#9fd1e8", "#b8dd8a"][(r + c) % 4], m, u0, u0 + 0.34, y0 + 0.13, y0 + 0.17, -0.195);
        card("#ece3c8", m, u0, u0 + 0.34, y0, y0 + 0.12, -0.195);
        for (let s = 0; s < 8; s++) card("#c9c6c2", m, u0 + 0.02 + s * 0.04, u0 + 0.045 + s * 0.04, y0 + 0.01, y0 + 0.1, -0.19);
      }
      for (let s = 0; s < 10; s++) card("#ece3c8", m, -0.58 + s * 0.12, -0.48 + s * 0.12, 0.34, 0.66, 0.243);
      blk("#b0402e", 193.3, 193.36, 0.78, 0.92, -6.8, -6.74); // glue bottle
      cartons(193.9, -6.78, 0.78, 0.26, 0.22, 0.17);
    }
    table(k, far, 192.3, 192.85, -7.1, -6.55, 0.74, [0.25], "#2f8f5c");
    blk("#e3ddc9", 192.38, 192.78, 0.74, 0.8, -7.02, -6.65);
    blk("#cfc7ad", 192.42, 192.74, 0.8, 0.82, -6.95, -6.7);
  }

  // desks of the store officer and of QC Incoming, kanban cabinet, CENTER roller tables (row 2)
  for (const [x0, sign] of [[194.6, "STORE"], [192.8, "QC INCOMING"]]) {
    table(k, far, x0, x0 + 1.3, -4.35, -3.65, 0.74, [], "#a8a9a4");
    blk(DARK, x0 + 0.45, x0 + 0.95, 0.86, 1.16, -4.28, -4.24);
    blk(DARK, x0 + 0.67, x0 + 0.73, 0.74, 0.86, -4.28, -4.22);
    if (!far) { for (let i = 0; i < 3; i++) flat(PAPER, I, x0 + 0.05 + i * 0.08, x0 + 0.33 + i * 0.08, 0.745 + i * 0.004, -4.2, -3.85); blk("#3a3d41", x0 + 0.45, x0 + 0.95, 0.74, 0.76, -4.1, -3.95); }
    plate(axes(x0 + 0.65, -4.33, "-z"), -0.32, 0.32, 1.2, 1.38, 0.0, PAPER, "#1f8a4c", sign, INK, 0.05);
    chair(x0 + 0.7, -3.3, "-z");
  }
  {
    const m = axes(199.72, -3.3, "-z");
    solid("#a9afb1", m, -0.45, 0.45, 0, 1.85, -0.22, 0.22);
    for (const u of [-0.43, 0]) { card("#1f9a52", m, u, u + 0.43, 0.05, 1.8, 0.223); card("#b9bfc1", m, u + 0.03, u + 0.4, 0.08, 1.77, 0.226); }
    if (!far) { card(PAPER, m, -0.3, 0.3, 1.55, 1.7, 0.23); write(INK, m, "KANBAN", 0.06, 0, 1.6, 0.233, 0.5); for (let i = 0; i < 6; i++) card(["#f0dc3c", "#ea9ac4", "#4fa98a"][i % 3], m, -0.38 + i * 0.13, -0.29 + i * 0.13, 0.9, 1.0, 0.229); }
  }
  for (const x of [197.05, 198.35]) {
    const m = axes(x, -3.85, "-z");
    for (const u of [-0.58, 0.58]) for (const w of [-0.3, 0.3]) solid("#1f8a55", m, u - 0.02, u + 0.02, 0, 0.72, w - 0.02, w + 0.02, "FKLR");
    for (const w of [-0.32, 0.32]) solid("#1f8a55", m, -0.6, 0.6, 0.66, 0.74, w - 0.02, w + 0.02, "FKT");
    flat(far ? "#a4aaad" : "#5f666a", m, -0.58, 0.58, 0.72, -0.3, 0.3);
    if (!far) for (let u = -0.55; u < 0.56; u += 0.07) solid("#dfe2e4", m, u - 0.015, u + 0.015, 0.72, 0.745, -0.3, 0.3, "T");
    for (const u of [-0.3, 0.28]) cartons(x + u, -3.85, 0.745, 0.42, 0.4, 0.22 + (u > 0 ? 0.12 : 0));
  }

  // material / component area at the east end: FC-TEC crates, black CHR crates, brown crates, blue bins, wrapped cartons
  {
    let top = pallet(191.45, -7.42, { kind: "wood", w: 1.1, d: 1.1 });
    for (const [u, v, n] of [[-0.27, -0.27, 8], [0.27, -0.27, 7], [-0.27, 0.22, 8], [0.27, 0.22, 6]]) for (let j = 0; j < n; j++) crate(j % 3 ? GREYBOX : "#848a8d", "#6b7175", 191.45 + u, -7.42 + v, top + j * 0.13, 0.52, 0.44, 0.13, PAPER);
    for (const [x, n] of [[191.2, 9], [191.75, 8]]) for (let j = 0; j < n; j++) crate("#9aa0a3", "#80868a", x, -6.38, j * 0.15, 0.52, 0.38, 0.15, j % 2 ? null : PAPER);
    if (!far) for (const [x, n] of [[191.2, 9], [191.75, 8]]) for (let j = 0; j < n; j += 2) write("#24479a", axes(x, -6.57, "-z"), j % 4 ? "FCTEC-TSF" : "THAI FC-TEC", 0.045, 0, j * 0.15 + 0.04, 0.0, 0.46);
    top = pallet(190.2, -6.42, { kind: "wood", w: 1.1, d: 1.05 });
    for (const [u, n, name] of [[-0.27, 8, "CHR-TGT"], [0.27, 7, "CHR-GM"]]) for (let j = 0; j < n; j++) { crate(BLACK, "#2c2f33", 190.2 + u, -6.42, top + j * 0.17, 0.52, 0.9, 0.17, null); if (!far && j % 2) write(WHITE, axes(190.2 + u, -6.87, "-z"), name, 0.045, 0, top + j * 0.17 + 0.05, 0.003, 0.44); }
    for (let j = 0; j < 9; j++) crate(BROWN, "#6a4b3c", 189.2, -6.25, j * 0.18, 0.55, 0.38, 0.18, j % 3 ? null : PAPER);
    for (let j = 0; j < 3; j++) crate(BLUEBIN, "#1f4c95", 189.2, -6.72, j * 0.2, 0.55, 0.42, 0.2);
    top = pallet(189.75, -7.48, { kind: "wood", w: 1.1, d: 0.95 });
    for (const [u, v] of [[-0.27, -0.22], [0.27, -0.22], [-0.27, 0.22], [0.27, 0.22]]) for (let j = 0; j < 3; j++) blk(KRAFT[(j + (u > 0 ? 1 : 0)) % 3], 189.75 + u - 0.25, 189.75 + u + 0.25, top + j * 0.2, top + j * 0.2 + 0.19, -7.48 + v - 0.2, -7.48 + v + 0.2);
    blk(FILM, 189.17, 190.33, top - 0.02, top + 0.62, -7.93, -7.03);
  }

  // ---- west side: LIMIT SAMPLE PARTS board on the fence (looks west to the 6-wheel bay, photos 107 / 110), INCOMING area with NG / NC boxes
  bars(200.45, -7.5, 200.45, -1.85);
  {
    const m = axes(200.47, -4.6, "+x"); // u runs south
    // two blue boards: customer headers in rows, below them columns of sample cards on red / yellow strips
    const HEAD = [{ 8: ["CHM", "GM", "ZF", "TRCK"], 4: ["NISSAN", "KUBOTA", "STEEL & PIPE"] }, { 8: ["TGT", "VOLVO"] }];
    [[-2.65, -0.05], [0.05, 2.3]].forEach(([u0, u1], p) => {
      solid(BOARD, m, u0, u1, 1.0, 2.45, 0.0, 0.03, "FLRT");
      if (far) return;
      for (const u of [u0, u1 - 0.025]) card("#d7dde2", m, u, u + 0.025, 1.0, 2.45, 0.032);
      const cols = Math.floor((u1 - u0 - 0.1) / 0.165);
      for (let r = 0; r < 9; r++) {
        const y = 1.06 + r * 0.15;
        const names = HEAD[p][r];
        if (names) { names.forEach((name, i) => { const u = u0 + ((i + 0.5) * (u1 - u0)) / names.length; plate(m, u - 0.22, u + 0.22, y, y + 0.11, 0.033, WHITE, "#d0442a", name, INK, 0.045); }); continue; }
        for (let c = 0; c < cols; c++) {
          const u = u0 + 0.08 + c * 0.165;
          card((c + p) % 3 === 1 ? YELLOW : "#d8473a", m, u, u + 0.13, y - 0.005, y + 0.135, 0.033);
          if (rnd() < 0.12) continue;
          card(PAPER, m, u + 0.015, u + 0.115, y + 0.01, y + 0.12, 0.036);
          card(["#8d939a", "#6f757b", "#b0b5ba"][c % 3], m, u + 0.035, u + 0.095, y + 0.035, y + 0.085, 0.039);
        }
      }
    });
    plate(m, -1.75, -0.85, 2.4, 2.53, 0.04, WHITE, "#d8b23a", "LIMIT SAMPLE PARTS", "#1d4fa8", 0.045);
    // papers taped on the fence below, the small TBKK board, STORE COMPONENT PART sign + INCOMING AREA poster at the south end
    for (const [u0, c] of [[-2.4, "#f4f4ee"], [-1.85, "#eaf3fb"], [-1.3, "#f4f4ee"], [0.4, "#f4f4ee"], [0.95, "#eaf3fb"]]) { card(c, m, u0, u0 + 0.42, 0.4, 0.95, 0.03); card(c === "#eaf3fb" ? "#2f7fc4" : "#e5533d", m, u0 + 0.02, u0 + 0.4, 0.87, 0.93, 0.033); }
    solid(BOARD, m, 1.8, 2.28, 0.62, 0.96, 0.0, 0.03, "FLRT");
    plate(m, 1.86, 2.1, 0.86, 0.94, 0.034, WHITE, INK, "TBKK", INK, 0.04);
    card(WHITE, m, 2.13, 2.25, 0.87, 0.93, 0.034);
    if (!far) { write("#1d4fa8", m, "NEW", 0.025, 2.19, 0.885, 0.037, 0.1); for (let i = 0; i < 6; i++) card(i % 2 ? YELLOW : "#d8473a", m, 1.85 + i * 0.07, 1.91 + i * 0.07, 0.66, 0.82, 0.034); }
    plate(m, 2.34, 2.88, 1.52, 1.86, 0.035, WHITE, "#1f8a4c", "STORE COMPONENT PART", "#8a2a2a", 0.035);
    if (!far) write("#1f8a4c", m, "พื้นที่ตรวจสอบ", 0.035, 2.61, 1.74, 0.041, 0.4);
    plate(m, 2.42, 2.8, 1.08, 1.47, 0.035, "#eef3f8", "#2f7fc4", "INCOMING AREA", "#1d4fa8", 0.04);
    if (!far) card(YELLOW, m, 2.47, 2.75, 1.13, 1.2, 0.041);
  }
  frame(WHITE, 201.0, 202.45, -7.05, -1.4);
  if (!far) floorText(WHITE, "INCOMING AREA", 0.16, 202.3, -4.6, "e", 2.4);
  paint("#c9a422", 201.0, 202.45, -1.35, -0.15);
  paint("#9e2424", 201.0, 202.45, -0.1, 1.5);
  frame(WHITE, 201.0, 202.45, -1.35, -0.15);
  frame(WHITE, 201.0, 202.45, -0.1, 1.5);
  if (!far) { floorText(WHITE, "NC", 0.3, 202.15, -0.75, "e"); floorText(WHITE, "NG", 0.4, 202.1, 0.7, "e"); }
  // green lane to the 6-wheel bay (photo 107): orange edge line + a white line on the INCOMING side, orange + white along the walkway in front
  paint(ORANGE, 202.55, 202.65, ZF - 0.22, 4.45, 0.036);
  paint(WHITE, 202.47, 202.51, ZF - 0.05, 4.45, 0.036);
  paint(ORANGE, 188.78, 203.75, -8.17, -8.07, 0.036);
  paint(WHITE, 188.78, 202.51, -8.04, -8.0, 0.036);
  frame(WHITE, 197.3, 200.42, -7.98, -6.92, 0.05);
  frame(WHITE, 195.2, 197.2, -7.98, -6.92, 0.05);
  if (!far) floorText(WHITE, "STOP", 0.32, 201.75, -8.35, "s");
  // CODE 81 crates on a black pallet, black pallets of the incoming row, W/H pallet with a wrapped wooden one
  let top = pallet(201.72, -6.42, { kind: "black", w: 1.1, d: 1.1 });
  for (const [x, z, n] of [[201.45, -6.72, 9], [201.98, -6.72, 5], [201.45, -6.3, 4], [201.98, -6.3, 4], [201.98, -6.0, 3]]) for (let j = 0; j < n; j++) {
    crate(GREEN, "#1a6f46", x, z, top + j * 0.13, 0.5, 0.3, 0.13, null);
    if (!far && j === n - 1) { card(PAPER, axes(x, z - 0.15, "-z"), 0.05, 0.2, top + j * 0.13 + 0.03, top + j * 0.13 + 0.1, 0.004); card("#c93b2b", axes(x, z - 0.15, "-z"), -0.18, -0.03, top + j * 0.13 + 0.03, top + j * 0.13 + 0.1, 0.004); }
  }
  for (const z of [-5.25, -4.13, -3.03]) pallet(201.72, z, { kind: "black", w: 1.1, d: 1.08 });
  crate(BLACK, "#2c2f33", 201.4, -5.45, 0.14, 0.5, 0.36, 0.2, PAPER);
  top = pallet(201.72, -1.95, { kind: "blue", w: 1.1, d: 1.1 });
  if (!far) write(YELLOW, axes(202.28, -1.95, "+x"), "W/H", 0.07, 0, 0.03, 0.003, 0.3);
  top = pallet(201.65, -1.95, { kind: "wood", w: 1.1, d: 1.0, y: top });
  blk(FILM, 201.08, 202.22, top - 0.14, top + 0.05, -2.47, -1.43);
  // red / white guard round the two extinguishers on the column, signs above them
  for (const z of [-7.93, -7.2]) for (let j = 0; j < 6; j++) blk(j % 2 ? WHITE : RED, 201.4, 201.46, j * 0.27, (j + 1) * 0.27, z, z + 0.06, "FKLR");
  for (const y of [0.9, 1.6]) for (const z of [-7.93, -7.2]) blk(RED, 200.98, 201.46, y - 0.04, y, z, z + 0.05, "FKLRT");
  blk(RED, 201.4, 201.46, 1.56, 1.62, -7.93, -7.14, "FKLRT");
  const c = axes(200.98, -7.58, "+x");
  // photo 111: FIRE EXTINGUISHER sign with the red arrow on top, two checklists, the yellow cart-parking sign
  plate(c, -0.2, 0.2, 2.75, 3.25, 0.002, WHITE, "#d9dcd8", "", INK, 0.03);
  card(RED, c, -0.17, 0.17, 3.02, 3.22, 0.006);
  if (!far) write(WHITE, c, "FIRE EXTINGUISHER", 0.028, 0, 3.08, 0.009, 0.32);
  P.face(RED, c, [[-0.1, 2.97, 0.006], [0.1, 2.97, 0.006], [0, 2.8, 0.006]]);
  card(RED, c, -0.04, 0.04, 2.93, 2.99, 0.006);
  card(PAPER, c, -0.15, 0.07, 1.98, 2.17, 0.004);
  card(PAPER, c, -0.2, 0.12, 1.66, 1.92, 0.004);
  if (!far) for (let i = 0; i < 5; i++) card("#9aa3a8", c, -0.17, 0.09, 1.7 + i * 0.04, 1.71 + i * 0.04, 0.007);
  plate(c, 0.06, 0.24, 1.98, 2.17, 0.004, YELLOW, "#c9a422", "จุดจอดรถเข็นงาน INCOMING", INK, 0.022);

  // ---- loft: film-wrapped flat carton stacks at the back, signs on the railing, red beacon, stairs at the west end
  LOFT.forEach(([x, z], i) => {
    const y = pallet(x, z, { kind: "wood", w: 1.0, d: 1.0, y: 2.7 });
    const h = 0.7 + ((i * 7) % 5) * 0.18;
    blk(KRAFT[i % 3], x - 0.48, x + 0.48, y, y + h, z - 0.48, z + 0.48);
    if (!far) for (let t = y + 0.06; t < y + h; t += 0.09) blk(KRAFT[(i + 1) % 3], x - 0.483, x + 0.483, t, t + 0.012, z - 0.483, z + 0.483, "FKLR");
    blk(FILM, x - 0.5, x + 0.5, y - 0.05, y + h + 0.02, z - 0.5, z + 0.5);
  });
  const rail = axes(196.0, -2.72, "-z");
  plate(rail, -0.8, 0.8, 3.0, 3.34, 0.0, WHITE, "#1f8a4c", "STORE PACKING", "#1d4fa8", 0.15);
  // IN -> OUT sign and two no-smoking signs on the railing (photos 110 / 113)
  plate(rail, -2.75, -1.95, 3.02, 3.3, 0.0, WHITE, "#c9ced2", "", INK, 0.1);
  card("#2f7fc4", rail, -2.4, -2.22, 3.12, 3.2, 0.005);
  P.face("#2f7fc4", rail, [[-2.22, 3.07, 0.005], [-2.22, 3.25, 0.005], [-2.12, 3.16, 0.005]]);
  if (!far) { write("#2f7fc4", rail, "IN", 0.09, -2.56, 3.12, 0.006, 0.2); write("#1d4fa8", rail, "OUT", 0.09, -2.0, 3.12, 0.006, 0.22); }
  for (const u of [-3.35, -3.05]) {
    plate(rail, u - 0.13, u + 0.13, 2.98, 3.36, 0.0, WHITE, RED, "", INK, 0.03);
    card(RED, rail, u - 0.1, u + 0.1, 3.0, 3.06, 0.005);
    if (far) continue;
    for (const [a, b, p, q] of [[-0.08, 0.08, 3.29, 3.31], [-0.08, 0.08, 3.12, 3.14]]) card(RED, rail, u + a, u + b, p, q, 0.005);
    for (const s of [-0.08, 0.06]) card(RED, rail, u + s, u + s + 0.02, 3.12, 3.31, 0.005);
    P.face(RED, rail, [[u - 0.07, 3.14, 0.006], [u - 0.05, 3.13, 0.006], [u + 0.07, 3.29, 0.006], [u + 0.05, 3.3, 0.006]]);
  }
  hang(195.9, 2.45, -2.75, "-z", { w: 0.6, h: 0.24, edge: "#c9ced2", lines: [["CUSTOMER : TGT", 0.07]] });
  hang(193.2, 2.45, -2.75, "-z", { w: 0.6, h: 0.24, edge: "#c9ced2", lines: [["CUSTOMER : GM", 0.07]] });
  const warn = axes(194.4, -2.76, "-z");
  card(WHITE, warn, -0.16, 0.16, 2.05, 2.5, 0.0);
  P.face(YELLOW, warn, [[-0.12, 2.22, 0.003], [0.12, 2.22, 0.003], [0, 2.45, 0.003]]);
  card(YELLOW, warn, -0.13, 0.13, 2.08, 2.18, 0.003);
  blk(DARK, 200.12, 200.26, 3.6, 3.66, -2.74, -2.6);
  for (let i = 0; i < 8; i++) { const [a, b] = [(i * Math.PI) / 4, ((i + 1) * Math.PI) / 4]; k.quad(RED, [[200.19 + 0.06 * Math.cos(a), 3.66, -2.67 + 0.06 * Math.sin(a)], [200.19 + 0.06 * Math.cos(b), 3.66, -2.67 + 0.06 * Math.sin(b)], [200.19 + 0.05 * Math.cos(b), 3.84, -2.67 + 0.05 * Math.sin(b)], [200.19 + 0.05 * Math.cos(a), 3.84, -2.67 + 0.05 * Math.sin(a)]]); }
  blk("#e04a3a", 200.15, 200.23, 3.84, 3.88, -2.71, -2.63);
  {
    const [z0, z1, x0, x1, n] = [-1.3, 2.55, 200.26, 200.96, 14];
    const [rise, run] = [2.69 / n, (z1 - z0) / n];
    for (let i = 0; i < n; i++) blk("#8d9496", x0 + 0.04, x1 - 0.04, (i + 1) * rise - 0.03, (i + 1) * rise, z0 + i * run, z0 + (i + 1) * run + 0.02, far ? "FT" : "FKLRT");
    for (const x of [x0 + 0.02, x1 - 0.02]) k.quad(STEEL, [[x, 0, z0 - 0.05], [x, 0, z0 + 0.25], [x, 2.69, z1], [x, 2.69 - 0.3, z1 - 0.15]]);
    blk("#8d9496", x0, x1, 2.65, 2.69, z1, 3.3);
    for (const x of [x0 + 0.02, x1 - 0.02]) { pipe([x, 0.9, z0], [x, 3.59, z1], 0.022, ORANGE); pipe([x, 0, z0], [x, 0.9, z0], 0.022, ORANGE); }
    pipe([x1 - 0.02, 3.59, z1], [x1 - 0.02, 3.59, 3.3], 0.022, ORANGE);
    pipe([x1 - 0.02, 2.69, 3.3], [x1 - 0.02, 3.59, 3.3], 0.022, ORANGE);
  }

  // ---- walls (stay): red brick vent wall at the back under the deck, grey wall above it, electric box, wall fan and the yellow check sign at the east wall
  const Z = 4.62;
  W.quad(BRICK, [[188.76, 0, Z], [200.77, 0, Z], [200.77, 2.57, Z], [188.76, 2.57, Z]]);
  if (!far) for (let x = 188.95; x < 200.6; x += 0.25) for (let y = 0.3; y < 2.45; y += 0.2) W.quad("#2a1712", [[x, y, Z - 0.004], [x + 0.12, y, Z - 0.004], [x + 0.12, y + 0.09, Z - 0.004], [x, y + 0.09, Z - 0.004]]);
  W.quad("#b4b7b1", [[188.76, 2.7, Z], [200.77, 2.7, Z], [200.77, 5.7, Z], [188.76, 5.7, Z]]);
  if (!far) for (let y = 3.2; y < 5.7; y += 0.5) W.quad("#9ea29c", [[188.76, y, Z - 0.004], [200.77, y, Z - 0.004], [200.77, y + 0.03, Z - 0.004], [188.76, y + 0.03, Z - 0.004]]);
  // east wall at the front (photo 114): white plinth, brown breeze-block wall up to the deck
  const XE = 188.765;
  W.quad("#e4e2dc", [[XE, 0, -3.0], [XE, 0, -8.0], [XE, 0.9, -8.0], [XE, 0.9, -3.0]]);
  W.quad(BRICK, [[XE, 0.9, -3.0], [XE, 0.9, -8.0], [XE, 2.6, -8.0], [XE, 2.6, -3.0]]);
  if (!far) for (let z = -7.9; z < -3.1; z += 0.25) for (let y = 1.0; y < 2.5; y += 0.2) W.quad("#2a1712", [[XE + 0.004, y, z + 0.12], [XE + 0.004, y, z], [XE + 0.004, y + 0.09, z], [XE + 0.004, y + 0.09, z + 0.12]]);
  const ew = PW.axes(188.78, -5.0, "+x");
  PW.solid("#c3c7c4", ew, -0.3, 0.3, 1.25, 1.95, 0, 0.2);
  if (!far) { PW.card("#a7acaa", ew, -0.27, 0.27, 1.28, 1.92, 0.203); PW.card(YELLOW, ew, -0.06, 0.06, 1.75, 1.85, 0.206); PW.solid(DARK, ew, -0.02, 0.02, 1.95, 2.6, 0.05, 0.09, "FLR"); }
  fan(W, far, PW, 189.0, 2.25, -6.35, "+x", 0.3, 0.25);
  PW.solid(DARK, PW.axes(188.78, -6.35, "+x"), -0.05, 0.05, 2.0, 2.3, 0, 0.12, "FLRT");
  const ys = PW.axes(188.78, -7.5, "+x");
  PW.card(YELLOW, ys, -0.2, 0.2, 1.45, 1.8, 0.002);
  if (!far) PW.write(INK, ys, "จุดตรวจเช็ค INCOMING", 0.035, 0, 1.6, 0.005, 0.36);
  return [...k.out("area_F8_store_component", true), ...W.out("area_walls", true)];
}
