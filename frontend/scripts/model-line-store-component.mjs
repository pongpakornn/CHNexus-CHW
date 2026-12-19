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
  ...ROWS.flatMap((r) => parts(r).map(([b0, b1], i) => ({ id: `FX-F8N-SHELF-${r.ids[i]}`, name: `ZONE ${r.zone} RACK ${i + 1}`, th: `ชั้นไม้ ZONE ${r.zone} ส่วนที่ ${i + 1}`, box: [bayX(r, b1) - 0.06, bayX(r, b0) + 0.06, r.zF - 0.4, r.zF + D + 0.35] }))),
  { id: "FX-F8N-BAG-RACK-1", name: "RECHECK TABLE", th: "โต๊ะ Recheck ชิ้นงาน (D4)", box: [189.1, 190.5, -2.4, -1.5] },
  { id: "FX-F8N-ROLL-RACK-1", name: "KANBAN IN OUT RACK", th: "ชั้นรางเอียง KANBAN IN / OUT", box: [194.3, 196.25, -7.8, -6.55] },
  { id: "FX-F8N-DESK-1", name: "STORE OFFICER DESK", th: "โต๊ะเจ้าหน้าที่ Store ควบคุมการนำจ่าย", box: [194.5, 196.05, -4.65, -2.95] },
  { id: "FX-F8N-DESK-2", name: "PC DESK", th: "โต๊ะคอมพิวเตอร์ข้างทางเข้า", box: [197.6, 198.9, -7.8, -6.3] },
  { id: "FX-F8N-BOX-PALLET-1", name: "FC-TEC CRATE PALLET", th: "พาเลทลัง THAI FC-TEC", box: [190.85, 192.05, -8.02, -6.82] },
  { id: "FX-F8N-BOX-PALLET-2", name: "FC-TEC CRATE STACKS", th: "กองลัง FCTEC-TSF", box: [190.85, 192.05, -6.8, -5.9] },
  { id: "FX-F8N-BOX-PALLET-3", name: "CHR CRATE PALLET", th: "พาเลทลังดำ CHR", box: [189.6, 190.8, -6.98, -5.85] },
  { id: "FX-F8N-BOX-PALLET-4", name: "BROWN CRATES AND BINS", th: "ลังน้ำตาลและกล่องฟ้า", box: [188.82, 189.6, -6.98, -5.85] },
  { id: "FX-F8N-ROLL-PALLET-1", name: "CENTER ROLLER TABLES", th: "Center นำจ่ายงาน (โต๊ะลูกกลิ้ง)", box: [196.35, 199.05, -4.6, -3.15] },
  { id: "FX-F8N-GREEN-BOXES-1", name: "CODE 81 CRATES", th: "ลังเขียว CODE 81 บนพาเลท", box: [201.05, 202.45, -7.02, -5.83] },
  { id: "FX-F8N-BLACK-BOXES-1", name: "INCOMING PALLETS", th: "พาเลทดำพื้นที่ INCOMING", box: [201.05, 202.45, -5.83, -2.48] },
  { id: "FX-F8N-SIGN-FENCE-1", name: "CUSTOMER PART BOARD", th: "รั้วบอร์ดชิ้นงานตัวอย่างลูกค้า", box: [200.28, 200.66, -7.4, -1.8] },
  { id: "FX-F8S-KANBAN-POST", name: "KANBAN POST", th: "เสาคัมบัง Component Part", box: [196.3, 197.6, -7.8, -6.9] },
  { id: "FX-F8S-LOT-SIZE-POST", name: "LOT SIZE POST", th: "บอร์ด LOT SIZE POST + โต๊ะตาชั่ง", box: [192.25, 194.25, -7.8, -6.7] },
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
  { id: "FX-F8N-FAN-FENCE-1", name: "STORE BOARD FENCE", th: "รั้วบอร์ด STORE COMPONENT PART + Plan การส่งงาน", box: [192.1, 200.5, -8.05, -5.85] },
];

let seed = 1;
const rnd = () => { const s = Math.sin(seed++ * 12.9898) * 43758.5453; return s - Math.floor(s); };

export function storeComponent(far) {
  seed = 1;
  const k = kit();
  const P = props(k, far);
  const W = kit(); // walls, wall boxes: stay where they are
  const PW = props(W, far);
  const { axes, card, solid, write, pipe, pallet, hang, kanbanPost, flat } = P;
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

  // ---- front row along the road: fence with the boards, inside it the work places of the floor-plan board
  const ZF = -7.9;
  const bars = (ax, az, bx, bz, y1 = 1.5) => {
    const l = Math.hypot(bx - ax, bz - az);
    const at = (t) => [ax + ((bx - ax) * t) / l, az + ((bz - az) * t) / l];
    const bar = (t, s, y0, y, c = FENCE) => { const [x, z] = at(t); blk(c, x - s, x + s, y0, y, z - s, z + s, "FKLR"); };
    for (const y of [0.12, y1]) { const [x0, z0] = at(0); const [x1, z1] = at(l); blk(FENCE, Math.min(x0, x1) - 0.02, Math.max(x0, x1) + 0.02, y - 0.04, y, Math.min(z0, z1) - 0.02, Math.max(z0, z1) + 0.02, "FKLRT"); }
    const posts = Math.max(1, Math.round(l / 1.3));
    for (let i = 0; i <= posts; i++) bar((i * l) / posts, 0.025, 0, y1 + 0.02, "#26845a");
    for (let t = 0.13, i = 0; t < l - 0.06; t += 0.13, i++) if (!far || i % 3 === 0) bar(t, 0.015, 0.08, y1 - 0.04);
  };
  bars(198.85, ZF, 192.2, ZF);
  bars(200.45, ZF, 199.95, ZF);
  bars(192.2, ZF, 192.2, -6.0);
  // big blue boards above the fence, the green boards on it (they look to the road)
  const f = axes(195.5, ZF - 0.03, "-z");
  for (const [u0, u1] of [[-3.25, 0.0], [0.05, 3.3]]) { solid(BOARD, f, u0, u1, 1.55, 2.75, -0.01, 0.01, "FKLRT"); if (!far) for (const u of [u0 + 0.02, u1 - 0.02]) card("#7a5a3a", f, u - 0.02, u + 0.02, 1.55, 2.75, 0.012); }
  const green = (u0, u1, y0, y1, title, cols, rows, size = 0.06) => {
    solid("#1f9a52", f, u0, u1, y0, y1, -0.005, 0.02, "FLRT");
    card(WHITE, f, u0 + 0.06, u1 - 0.06, y1 - 0.16, y1 - 0.04, 0.023);
    if (far) return;
    write(INK, f, title, size, (u0 + u1) / 2, y1 - 0.135, 0.026, u1 - u0 - 0.16);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const [a, b] = [u0 + 0.08 + (c * (u1 - u0 - 0.16)) / cols, u0 + 0.04 + ((c + 1) * (u1 - u0 - 0.16)) / cols];
      const [e, g] = [y0 + 0.06 + (r * (y1 - y0 - 0.3)) / rows, y0 + 0.02 + ((r + 1) * (y1 - y0 - 0.3)) / rows];
      card(PAPER, f, a, b, e, g, 0.023);
      card(r ? "#9aa3a8" : "#c9545a", f, a + 0.03, b - 0.03, g - 0.05, g - 0.03, 0.026);
    }
  };
  green(-3.25, 0.0, 0.35, 1.75, "PLAN การส่งงาน COMPONENT PART", 4, 2, 0.1);
  green(0.2, 1.45, 0.45, 1.6, "STORE COMPONENT PART BOARD", 2, 2);
  solid(BOARD, f, 1.55, 2.25, 0.55, 1.5, -0.005, 0.02, "FLRT");
  if (!far) { card(PAPER, f, 1.6, 2.2, 1.36, 1.46, 0.023); write(INK, f, "STORE AREA", 0.045, 1.9, 1.39, 0.026, 0.55); card(PAPER, f, 1.62, 2.18, 0.62, 1.3, 0.023); }
  // SAFETY CULTURE posters at the gate
  for (const [u0, title] of [[2.45, "SAFETY CULTURE"], [2.95, "Q-POINT"]]) {
    card("#f6f3e6", f, u0, u0 + 0.42, 0.5, 1.1, 0.012);
    card(u0 > 2.5 ? "#d14a4a" : "#2f7fc4", f, u0 + 0.03, u0 + 0.39, 0.98, 1.06, 0.015);
    if (!far) { write(WHITE, f, title, 0.03, u0 + 0.21, 0.99, 0.018, 0.34); card("#f0c93a", f, u0 + 0.06, u0 + 0.36, 0.6, 0.9, 0.015); }
  }
  // fence beside the material area: CHANGING POINT board and the sign of the area (look east)
  const e = axes(192.17, -6.95, "-x");
  solid("#1f9a52", e, -0.85, 0.85, 0.35, 1.45, -0.005, 0.02, "FLRT");
  card(WHITE, e, -0.8, 0.8, 1.29, 1.41, 0.023);
  if (!far) { write(INK, e, "CHANGING POINT MANAGEMENT", 0.05, 0, 1.31, 0.026, 1.5); for (let i = 0; i < 4; i++) card(PAPER, e, -0.78 + i * 0.4, -0.45 + i * 0.4, 0.5, 1.2, 0.023); }
  plate(e, -0.45, 0.45, 1.62, 2.0, 0.02, PAPER, "#2f7fc4", "พื้นที่วางงาน MATERIAL, COMPONENT PART", INK, 0.05);
  for (const u of [-0.4, 0.4]) card(DARK, e, u - 0.01, u + 0.01, 1.48, 1.62, 0.015);

  // PC desk at the gate: monitor, tower, keyboard, chair
  table(k, far, 197.7, 198.8, -7.75, -7.15, 0.74, [], "#a8a9a4");
  blk(DARK, 198.1, 198.62, 0.86, 1.18, -7.62, -7.58);
  if (!far) { card("#3b6f9e", axes(198.36, -7.58, "+z"), -0.24, 0.24, 0.88, 1.16, 0.003); blk(DARK, 198.33, 198.39, 0.74, 0.86, -7.62, -7.56); blk("#3a3d41", 198.05, 198.55, 0.74, 0.76, -7.45, -7.3); }
  blk(BLACK, 197.75, 197.95, 0, 0.44, -7.7, -7.25);
  const chair = (x, z, dir) => {
    const m = axes(x, z, dir);
    solid(BLACK, m, -0.03, 0.03, 0.05, 0.44, -0.03, 0.03, "FKLR");
    solid(BLACK, m, -0.24, 0.24, 0.44, 0.5, -0.22, 0.24);
    solid(BLACK, m, -0.22, 0.22, 0.5, 0.98, -0.28, -0.22);
    if (!far) for (let i = 0; i < 5; i++) { const t = (i * 2 * Math.PI) / 5; pipe(m(0, 0.05, 0), m(0.25 * Math.cos(t), 0.03, 0.25 * Math.sin(t)), 0.012, DARK); }
  };
  chair(198.25, -6.7, "-z");
  kanbanPost(196.95, -7.35, "+z", { title: "KANBAN POST", sub: "COMPONENT PART", rows: 5, cols: 6 });

  // KANBAN IN / OUT: green rack with two sloped roller tiers, three lanes, looks inside (north)
  {
    const m = axes(195.27, -7.17, "+z");
    for (const u of [-0.92, 0.92]) for (const w of [-0.52, 0.52]) solid("#1f8a55", m, u - 0.02, u + 0.02, 0, 1.75, w - 0.02, w + 0.02, "FKLR");
    for (const [y0, y1, label] of [[0.95, 0.7, "KANBAN IN"], [1.55, 1.3, "KANBAN OUT"]]) {
      const s = (w) => y0 + ((y1 - y0) * (w + 0.5)) / 1.0;
      for (const w of [-0.5, 0.5]) solid("#1f8a55", m, -0.92, 0.92, s(w) - 0.05, s(w), w - 0.02, w + 0.02, "FKT");
      for (let i = 0; i < 3; i++) {
        const u = -0.9 + (i + 0.5) * 0.6;
        P.face(far ? "#a4aaad" : "#5f666a", m, [[u - 0.27, s(-0.5), -0.5], [u + 0.27, s(-0.5), -0.5], [u + 0.27, s(0.5), 0.5], [u - 0.27, s(0.5), 0.5]]);
        if (!far) for (const q of [-0.12, 0.12]) for (let w = -0.45; w < 0.45; w += 0.1) P.face("#dfe2e4", m, [[u + q - 0.025, s(w) + 0.012, w], [u + q + 0.025, s(w) + 0.012, w], [u + q + 0.025, s(w + 0.05) + 0.012, w + 0.05], [u + q - 0.025, s(w + 0.05) + 0.012, w + 0.05]]);
        if (i !== 1) { const w = i ? -0.25 : 0.1; blk(BLACK, ...[m(u - 0.18, 0, 0)[0], m(u + 0.18, 0, 0)[0]].sort((a, b) => a - b), s(w) + 0.02, s(w) + 0.16, m(0, 0, w - 0.12)[2], m(0, 0, w + 0.12)[2]); }
      }
      card(ORANGE, m, -0.5, 0.5, y1 - 0.12, y1 - 0.02, 0.535);
      if (!far) write(INK, m, label, 0.05, 0, y1 - 0.1, 0.538, 0.9);
    }
  }

  // LOT SIZE POST: blue slot board on a blue table, pigeonholes below, scale on a green table beside it (look inside)
  {
    const m = axes(193.55, -7.5, "+z");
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
      blk("#b0402e", 193.3, 193.36, 0.78, 0.92, -7.4, -7.34); // glue bottle
      cartons(193.9, -7.38, 0.78, 0.26, 0.22, 0.17);
    }
    table(k, far, 192.3, 192.85, -7.7, -7.15, 0.74, [0.25], "#2f8f5c");
    blk("#e3ddc9", 192.38, 192.78, 0.74, 0.8, -7.62, -7.25);
    blk("#cfc7ad", 192.42, 192.74, 0.8, 0.82, -7.55, -7.3);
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
    for (const [u, v, n] of [[-0.27, -0.27, 6], [0.27, -0.27, 6], [-0.27, 0.22, 5], [0.27, 0.22, 4]]) for (let j = 0; j < n; j++) crate(GREYBOX, "#767c80", 191.45 + u, -7.42 + v, top + j * 0.13, 0.52, 0.44, 0.13, j === n - 1 ? PAPER : null);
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

  // ---- west side: customer part board on the fence (looks west), INCOMING area with NG / NC boxes, the lane with orange edges
  bars(200.45, -7.35, 200.45, -1.85);
  {
    const m = axes(200.47, -4.6, "+x");
    const NAMES = [["HONDA", "GM", "ZF", "JTEKT", "CHM", "THKB", "STEEL & PIPE"], ["TGT", "VOLVO", "TOYOTOMI", "KUBOTA", "NISSAN", "TBKK", "LIMIT SAMPLE PARTS"]];
    [[-2.65, -0.05], [0.05, 2.65]].forEach(([u0, u1], p) => {
      solid(BOARD, m, u0, u1, 1.0, 2.45, 0.0, 0.03, "FLRT");
      if (!far) card("#e8d25a", m, u0, u1, 1.6, 1.61, 0.032);
      NAMES[p].forEach((name, i) => {
        const [u, y] = [u0 + 0.35 + (i % 4) * ((u1 - u0 - 0.5) / 3.6), i < 4 ? 2.2 : 1.42];
        plate(m, u - 0.26, u + 0.26, y, y + 0.13, 0.033, WHITE, "#d0442a", name, INK, 0.05);
        if (!far) for (let t = 0; t < 4; t++) for (let s = 0; s < 3; s++) card(s % 2 ? YELLOW : "#e5533d", m, u - 0.28 + s * 0.19, u - 0.12 + s * 0.19, y - 0.18 - t * 0.12, y - 0.08 - t * 0.12, 0.034);
      });
    });
    for (const [u0, c] of [[-2.2, "#f4f4ee"], [-1.6, "#eaf3fb"], [1.9, "#f4f4ee"]]) { card(c, m, u0, u0 + 0.5, 0.35, 0.95, 0.03); card(c === "#eaf3fb" ? "#2f7fc4" : "#e5533d", m, u0 + 0.02, u0 + 0.48, 0.87, 0.93, 0.033); }
  }
  frame(WHITE, 201.0, 202.45, -7.05, -1.4);
  if (!far) floorText(WHITE, "INCOMING AREA", 0.16, 202.3, -4.6, "e", 2.4);
  paint("#c9a422", 201.0, 202.45, -1.35, -0.15);
  paint("#9e2424", 201.0, 202.45, -0.1, 1.5);
  frame(WHITE, 201.0, 202.45, -1.35, -0.15);
  frame(WHITE, 201.0, 202.45, -0.1, 1.5);
  if (!far) { floorText(WHITE, "NC", 0.3, 202.15, -0.75, "e"); floorText(WHITE, "NG", 0.4, 202.1, 0.7, "e"); }
  paint("#1f56b6", 202.55, 203.75, ZF - 0.22, 4.45, 0.033);
  for (const x of [202.55, 203.65]) paint(ORANGE, x, x + 0.1, ZF - 0.22, 4.45, 0.036);
  paint(ORANGE, 188.78, 203.75, -8.17, -8.07, 0.036);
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
  plate(axes(200.98, -1.58, "+x"), -0.2, 0.2, 1.55, 1.95, 0.002, YELLOW, INK, "จุดจอดรถ เช็คงาน INCOMING", INK, 0.03);
  // red / white guard round the two extinguishers on the column, signs above them
  for (const z of [-7.93, -7.2]) for (let j = 0; j < 6; j++) blk(j % 2 ? WHITE : RED, 201.4, 201.46, j * 0.27, (j + 1) * 0.27, z, z + 0.06, "FKLR");
  for (const y of [0.9, 1.6]) for (const z of [-7.93, -7.2]) blk(RED, 200.98, 201.46, y - 0.04, y, z, z + 0.05, "FKLRT");
  blk(RED, 201.4, 201.46, 1.56, 1.62, -7.93, -7.14, "FKLRT");
  const c = axes(200.98, -7.58, "+x");
  plate(c, -0.2, 0.2, 1.7, 1.95, 0.002, RED, RED, "FIRE EXTINGUISHER", WHITE, 0.03);
  plate(c, -0.21, 0.21, 2.15, 2.55, 0.002, WHITE, "#1f8a4c", "STORE COMPONENT PART", INK, 0.035);
  plate(c, -0.18, 0.18, 2.62, 3.04, 0.002, "#2f7fc4", "#f2f3f0", "INCOMING AREA", YELLOW, 0.035);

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
