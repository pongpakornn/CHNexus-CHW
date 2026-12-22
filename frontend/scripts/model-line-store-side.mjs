// STORE COMPONENT from its other side: all that stands behind the racks of model-line-store.mjs, seen from the walkway x 166.5 · drawn from นนท์'s photo (2026-12-17) · used by model-line-edits.mjs
//   NEW plant coordinates (main aisle already widened). One looks to +X: left = low z, every front is -x.
//   node scripts/model-line-store-side.mjs = self-check
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

/** west edge of the store beside the walkway, columns of that side [z], face of the walls */
const [EDGE, COLS, EAST, NORTH] = [166.82, [-7.5, -1.5, 4.5], 178.66, 4.44];
const [BLACK, DARK, WHITE, GALV, STEEL, GREY, WOOD, CREAM] = ["#1d1f22", "#141619", "#f4f5f2", "#9da5a8", "#4f595d", "#8a8f8e", "#c79d62", "#e9e0c4"];
const [GREEN, LID, TEAL, BROWN, BLUE, ORANGE, RED, YELLOW] = ["#0f7a43", "#aab0ae", "#0d6f5f", "#86604f", "#1f57b0", "#e2571f", "#cf2f2b", "#f0c21d"];
const [FILM, INK, PINK, LINE, EDGING] = ["#f3f6f8aa", "#1b1e22", "#e9b3c6", "#f2f2ee", "#e9791a"];

// ---- what can be moved in LAYOUT (format: model-line-move.mjs) · ids are never renamed
export const MOVE = [
  { id: "FX-STS-CLOTH", name: "CRATE OF CLOTH ROLLS", th: "ลังม้วนผ้า", box: [167.36, 168.33, -5.42, -4.4] },
  { id: "FX-STS-TOTES-1", name: "TOTES ON PALLET CHR-STM", th: "กล่องดำบนพาเลท CHR-STM", box: [168.65, 169.96, -5.4, -4.4] },
  { id: "FX-STS-TOTES-2", name: "BLACK TOTES", th: "กล่องดำ", box: [170.26, 170.94, -5.4, -4.4] },
  { id: "FX-STS-TOTES-3", name: "GREEN TOTES SMALL", th: "กล่องเขียวชุดเล็ก", box: [171.54, 172.26, -5.46, -4.54] },
  { id: "FX-STS-BOXES-1", name: "GREY BOXES WITH PARTS", th: "กล่องเทาใส่ชิ้นงาน", box: [167.36, 168.28, -4.42, -3.39] },
  { id: "FX-STS-BOXES-2", name: "BROWN TOTES", th: "กล่องน้ำตาล", box: [168.62, 169.66, -4.4, -3.39] },
  { id: "FX-STS-BOXES-3", name: "GREY TOTES 1", th: "กล่องเทา 1", box: [169.84, 170.45, -4.4, -3.39] },
  { id: "FX-STS-BOXES-4", name: "GREY TOTES 2", th: "กล่องเทา 2", box: [170.45, 171.06, -4.4, -3.39] },
  { id: "FX-STS-TOTES-4", name: "TOTES UNDER FILM", th: "กล่องดำพันฟิล์ม", box: [167.35, 168.64, -3.39, -2.39] },
  { id: "FX-STS-GREEN-1", name: "GREEN TOTES 1", th: "กล่องเขียว 1", box: [169.4, 170.075, -3.39, -2.4] },
  { id: "FX-STS-GREEN-2", name: "GREEN TOTES 2", th: "กล่องเขียว 2", box: [170.075, 170.725, -3.39, -2.4] },
  { id: "FX-STS-GREEN-3", name: "GREEN TOTES 3", th: "กล่องเขียว 3", box: [170.725, 171.42, -3.39, -2.4] },
  { id: "FX-STS-GREEN-4", name: "GREEN TOTES CHR", th: "กล่องเขียว CHR", box: [171.64, 172.56, -4.06, -2.74] },
  { id: "FX-STS-CRATE", name: "WOODEN CRATE", th: "ลังไม้", box: [174.1, 175.36, -4.78, -3.72] },
  { id: "FX-STS-WALLBOX", name: "GREEN BOXES AT THE WALL", th: "กล่องเขียวริมผนัง", box: [177.95, 178.7, -2.2, -1.33], y: [0, 2] },
  { id: "FX-STS-FILMPAL", name: "PALLET UNDER FILM", th: "พาเลทพันฟิล์ม", box: [167.4, 168.6, 0.77, 2.03] },
  { id: "FX-STS-FLATPAL", name: "EMPTY PALLET", th: "พาเลทเปล่า", box: [167.38, 168.53, -0.57, 0.53] },
  { id: "FX-STS-BLACK-1", name: "BLACK BOXES 1", th: "กล่องดำชุด 1", box: [168.76, 169.41, 0.58, 1.59] },
  { id: "FX-STS-BLACK-2", name: "BLACK BOXES 2", th: "กล่องดำชุด 2", box: [169.41, 170.06, 0.58, 1.59] },
  ...[0, 1, 2, 3].map((i) => ({ id: `FX-STS-WOOD-${i + 1}`, name: `WOODEN PALLETS ${i + 1}`, th: `กองพาเลทไม้ ${i + 1}`, box: i < 2 ? [169.72, 170.86, [-1.2, -0.34][i], [-0.34, 0.55][i]] : [170.84, 171.98, [-1.2, -0.34][i - 2], [-0.34, 0.55][i - 2]] })),
  // green drums on boards: 5 rows from the walkway, 4 deep
  ...Array.from({ length: 20 }, (_, n) => {
    const [i, j] = [Math.floor(n / 4), n % 4];
    return { id: `FX-STS-DRUMS-${i + 1}${"ABCD"[j]}`, name: `DRUMS ${i + 1}${"ABCD"[j]}`, th: `กองถังเขียว ${i + 1}${"ABCD"[j]}`, box: [172.75 + i * 0.98, 173.74 + i * 0.98, -1.29 + j * 0.98, -0.31 + j * 0.98], y: [0, 2.2] };
  }),
  { id: "FX-STS-DESK", name: "CLERK DESK", th: "โต๊ะเสมียน", box: [167.35, 168.07, -1.85, -0.65] },
  { id: "FX-STS-CHAIR", name: "CHAIR", th: "เก้าอี้", box: [168.2, 168.8, -1.58, -1] },
  { id: "FX-STS-POST-1", name: "RED WHITE POST 1", th: "เสาขาวแดง 1", box: [166.84, 167.12, -7.32, -6.6], y: [0, 1.2] },
  { id: "FX-STS-POST-2", name: "RED WHITE POST 2", th: "เสาขาวแดง 2", box: [166.84, 167.12, -1.32, -0.6], y: [0, 1.2] },
  { id: "FX-STS-LISTBOARD", name: "NARROW BOARD", th: "บอร์ดแคบ", box: [166.9, 167, -8.08, -7.74], y: [0, 1.8] },
  { id: "FX-STS-OLDCAB", name: "OLD CABINET", th: "ตู้เก่าท้ายแถว", box: [175.45, 176.25, 3.67, 4.45], y: [0, 2.05] },
  { id: "FX-STS-HEAD", name: "MACHINE HEAD", th: "หัวเครื่องเก่า", box: [168.6, 169.3, 3.5, 4.2], y: [0, 1.2] },
  { id: "FX-STS-RAIL", name: "PIPE GUARD", th: "ราวท่อกันชน", box: [168.28, 176.38, 3.2, 4.38], y: [0, 1] },
];
// ---- end of the table

export function storeSide(far) {
  const k = kit();
  const { axes, face, card, write, pipe, joint } = props(k, far);
  /** far: without the side that lies on something */
  const box = (c, x0, x1, y0, y1, z0, z1) => {
    if (!far || y0 > 1.9) return k.box(c, x0, x1, y0, y1, z0, z1);
    const [a, b] = [y0, y1].map((y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
    k.quad(c, b);
    for (let i = 0; i < 4; i++) k.quad(c, [a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]]);
  };
  /** axes of a front to the walkway: u = to the right (+z), w = out of the front (-x) */
  const front = (x, z) => axes(x, z, "-x");
  const text = (c, m, str, size, u, y, w, width) => !far && write(c, m, str, size, u, y, w, width);
  const cylinder = (c, a, b, r, n = 12) => {
    const m = far ? 6 : n;
    const ax = [0, 1, 2].findIndex((i) => a[i] !== b[i]);
    const ring = (o) => Array.from({ length: m }, (_, i) => { const q = [...o]; q[(ax + 1) % 3] += r * Math.cos((i * 2 * Math.PI) / m); q[(ax + 2) % 3] += r * Math.sin((i * 2 * Math.PI) / m); return q; });
    const [p, q] = [ring(a), ring(b)];
    p.forEach((v, i) => k.quad(c, [v, p[(i + 1) % m], q[(i + 1) % m], q[i]]));
    for (const [o, s] of far ? [[b, q]] : [[a, p], [b, q]]) s.forEach((v, i) => k.tri(c, [o, v, s[(i + 1) % m]]));
  };

  /** pile of equal boxes at (x, z) · w along x, d along z · rim = colour of the lip, label = card on the front, film = wrapped from that box on */
  function pile(x, z, y, n, [w, d, h], c, { rim = c, label = "", mark = "", film = n, inside = DARK } = {}) {
    const [a, b, top] = [w / 2, d / 2, y + n * h];
    if (far) return box(c, x - a, x + a, y, top, z - b, z + b);
    for (let i = 0; i < n; i++) {
      const q = y + i * h;
      box(c, x - a + 0.015, x + a - 0.015, q, q + h - 0.045, z - b + 0.015, z + b - 0.015);
      box(rim, x - a, x + a, q + h - 0.045, q + h - 0.006, z - b, z + b);
      if (label) card(label, front(x, z), b * (i % 2 ? 0.1 : 0.2), b * 0.78, q + h * 0.2, q + h * 0.62, a - 0.011);
      if (mark && i % 2) text(LINE, front(x, z), mark, h * 0.3, -b * 0.25, q + h * 0.28, a - 0.01, d * 0.5);
    }
    k.quad(inside, [[x - a + 0.03, top, z - b + 0.03], [x + a - 0.03, top, z - b + 0.03], [x + a - 0.03, top, z + b - 0.03], [x - a + 0.03, top, z + b - 0.03]]);
    if (film < n) wrap(x - a, x + a, y + film * h, top, z - b, z + b);
  }
  /** plastic film round a group, with its folds */
  function wrap(x0, x1, y0, y1, z0, z1) {
    if (far) return;
    box(FILM, x0 - 0.012, x1 + 0.012, y0 + 0.006, y1 + 0.012, z0 - 0.012, z1 + 0.012);
    const at = (p, q) => [x0 + (x1 - x0) * p, y1 + 0.018, z0 + (z1 - z0) * q];
    for (const [p, q, r, s] of [[0.1, 0.1, 0.5, 0.3], [0.2, 0.7, 0.7, 0.45], [0.55, 0.15, 0.9, 0.5], [0.3, 0.9, 0.95, 0.75]]) k.wire("#dfe4e7", at(p, q), at(r, s), 0.005);
    for (const [q, r] of [[0.15, 0.4], [0.5, 0.35], [0.7, 0.9]]) k.wire("#dfe4e7", [x0 - 0.018, y1 - 0.03, z0 + (z1 - z0) * q], [x0 - 0.018, y0 + (y1 - y0) * 0.3, z0 + (z1 - z0) * r], 0.005);
  }
  function pallet(x, z, w, d, c = WOOD, y = 0) {
    for (const e of far ? [0] : [-1, 0, 1]) box(c, x - w / 2, x + w / 2, y, y + 0.1, z + e * (d / 2 - 0.05) - (far ? d / 2 : 0.05), z + e * (d / 2 - 0.05) + (far ? d / 2 : 0.05));
    const n = far ? 0 : 7;
    for (let i = 0; i < n; i++) { const o = x - w / 2 + (i * (w - 0.1)) / (n - 1); box(i % 3 ? c : "#b88d54", o, o + 0.1, y + 0.1, y + 0.135, z - d / 2, z + d / 2); }
  }

  /* ---------- bays beside the racks, from the walkway to the wall ---------- */
  const BAYS = [-4.9, -3.9, -2.9];
  // 1: rolls of white cloth in a rusty steel crate
  {
    const [x0, x1, z0, z1] = [167.42, 168.28, BAYS[0] - 0.46, BAYS[0] + 0.46];
    for (const x of far ? [] : [x0, x1 - 0.04]) for (const z of [z0, z1 - 0.04]) box("#7d4a38", x, x + 0.04, 0, 0.62, z, z + 0.04);
    for (const y of far ? [] : [0.1, 0.34, 0.52]) {
      for (const x of [x0 + 0.004, x1 - 0.032]) box("#7d4a38", x, x + 0.028, y, y + 0.035, z0 + 0.04, z1 - 0.04);
      for (const z of [z0 + 0.004, z1 - 0.032]) box("#7d4a38", x0 + 0.04, x1 - 0.04, y, y + 0.035, z, z + 0.028);
    }
    if (!far) for (let i = 1; i < 5; i++) pipe([x0 + 0.018, 0.12, z0 + i * 0.184], [x0 + 0.018, 0.54, z0 + i * 0.184], 0.012, CREAM);
    if (far) for (const [c, y, t] of [["#7d4a38", 0, 0.4], ["#e6e6e1", 0.4, 0.8]]) box(c, x0, x1, y, t, z0, z1);
    else for (const [n, y] of [[4, 0.25], [4, 0.43], [3, 0.6], [2, 0.76]]) for (let i = 0; i < n; i++) {
      const x = (x0 + x1) / 2 + (i - (n - 1) / 2) * 0.19;
      cylinder((i + n) % 2 ? "#eceae4" : "#dcdcd7", [x, y, z0 + 0.06], [x, y, z1 - 0.06], 0.094, 10);
    }
    card("#e6a33a", front(x0, BAYS[0]), -0.02, 0.14, 0.36, 0.45, 0.012);
  }
  const [a, b] = [0.29, 0.21];
  pallet(169.3, BAYS[0], 1.2, 0.9);
  for (const e of [-1, 1]) for (const s of [-1, 1]) pile(169.3 + e * a, BAYS[0] + s * 0.222, 0.14, 6, [0.57, 0.43, 0.2], BLACK, { rim: "#2b2f33", mark: "CHR-STM" });
  wrap(168.725, 169.875, 0.94, 1.34, BAYS[0] - 0.437, BAYS[0] + 0.437);
  for (const s of [-1, 1]) pile(170.6, BAYS[0] + s * 0.222, 0, 4 - s, [0.57, 0.43, 0.2], BLACK, { rim: "#2b2f33" });
  pile(171.9, BAYS[0] - 0.1, 0, 5, [0.6, 0.8, 0.2], TEAL, { rim: "#12826f", mark: "CHR" });

  // 2: grey boxes with parts, brown totes
  pallet(167.82, BAYS[1], 0.8, 0.94);
  for (const e of [-1, 1]) for (const s of [-1, 0, 1]) pile(167.82 + e * 0.19, BAYS[1] + s * 0.3, 0.14, 3, [0.37, 0.29, 0.13], "#868d90", { rim: "#a5abad", label: "#d9dcda", inside: "#c4c8c8" });
  wrap(167.43, 168.21, 0.14, 0.53, BAYS[1] - 0.45, BAYS[1] + 0.45);
  for (const e of [-1, 1]) for (const s of [-1, 0, 1]) pile(169.15 + e * 0.23, BAYS[1] + s * 0.31, 0, s === 1 && e < 0 ? 4 : 5, [0.45, 0.3, 0.19], BROWN, { rim: "#9b7362", inside: "#d4cdc6" });
  if (!far) for (const s of [-0.3, 0.02, 0.31]) k.wire("#d8cba8", [168.68, 0.1, BAYS[1] + s], [168.68, 0.96, BAYS[1] + s + 0.05], 0.006); // strings
  for (const [x, n] of [[170.15, 4], [170.75, 6]]) for (const s of [-1, 1]) pile(x, BAYS[1] + s * 0.235, 0, n, [0.5, 0.45, 0.15], "#7c8487", { rim: "#9aa1a3", film: n - 2 });

  // 3: black totes under film in front, the green ones behind
  pallet(168, BAYS[2], 1.16, 0.92, "#25282b");
  for (const e of [-1, 1]) for (const s of [-1, 1]) pile(168 + e * a, BAYS[2] + s * 0.228, 0.14, 7, [0.57, 0.445, 0.19], BLACK, { rim: "#2f3338", label: PINK });
  wrap(167.425, 168.575, 0.9, 1.47, BAYS[2] - 0.45, BAYS[2] + 0.45);
  for (const [x, l, r] of [[169.75, 7, 6], [170.4, 8, 7], [171.05, 9, 9]]) [l, r].forEach((n, s) => pile(x, BAYS[2] + (s ? b + 0.02 : -b - 0.02), 0, n, [0.62, 0.44, 0.2], TEAL, { rim: "#12826f", label: s ? "#dfe3df" : "", mark: s ? "" : "CHR" }));
  for (const s of [-1, 1]) pile(172.1, -3.4 + s * 0.31, 0, 9, [0.8, 0.6, 0.2], TEAL, { rim: "#12826f", mark: "CHR" });

  // wooden crate, green boxes at the wall beside the STOCK boards
  box("#d8b98b", 174.2, 175.3, 0.1, 1.12, -4.7, -3.8);
  if (!far) {
    for (const z of [-4.72, -4.29, -3.86]) box("#c39c68", 174.18, 174.2, 0.04, 1.14, z, z + 0.08);
    for (const y of [0.1, 1.05]) box("#b98f5a", 174.165, 174.18, y, y + 0.08, -4.72, -3.78);
    box("#b98f5a", 174.2, 175.3, 0, 0.1, -4.7, -4.6);
    box("#b98f5a", 174.2, 175.3, 0, 0.1, -3.9, -3.8);
  }
  for (const y of far ? [0] : [0, 0.64, 1.28]) box("#0d7a5b", 178, EAST - 0.03, y, far ? 1.9 : y + 0.62, -2.15, -1.38);
  card("#cfe0d8", front(178, -1.76), 0.1, 0.28, 1.5, 1.7, 0.004);

  /* ---------- rivet drums, three on each other ---------- */
  const drum = (x, z, y, top) => {
    const [r, h, N] = [0.45, 0.56, 12];
    const p = (n, t, q = r) => [x + q * Math.cos((n * 2 * Math.PI) / N), t, z + q * Math.sin((n * 2 * Math.PI) / N)];
    for (let n = 0; n < N; n++) {
      face(GREEN, (...v) => v, [p(n, y), p(n + 1, y), p(n + 1, y + h), p(n, y + h)]);
      face(LID, (...v) => v, [p(n, y + h - 0.05, r + 0.012), p(n + 1, y + h - 0.05, r + 0.012), p(n + 1, y + h + 0.006, r + 0.012), p(n, y + h + 0.006, r + 0.012)]);
      if (top) face(n % 4 ? "#8d9693" : "#a1a8a5", (...v) => v, [p(n, y + h), p(n + 1, y + h), [x, y + h, z]]);
    }
    for (const e of [-0.4, 0.4]) { // straps
      const s = r * Math.sqrt(1 - e * e) + 0.016;
      for (const q of [-1, 1]) {
        k.quad(BLACK, [[x - q * s, y, z + e * r - 0.02], [x - q * s, y, z + e * r + 0.02], [x - q * s, y + h + 0.012, z + e * r + 0.02], [x - q * s, y + h + 0.012, z + e * r - 0.02]]);
      }
      if (top) k.quad(BLACK, [[x - s, y + h + 0.012, z + e * r - 0.02], [x + s, y + h + 0.012, z + e * r - 0.02], [x + s, y + h + 0.012, z + e * r + 0.02], [x - s, y + h + 0.012, z + e * r + 0.02]]);
    }
    card(WHITE, front(x, z), -0.08, 0.1, y + h - 0.14, y + h - 0.03, r + 0.018);
  };
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const [x, z] = [173.25 + i * 0.98, -0.8 + j * 0.98];
    const n = !i && !j ? 1 : !i && j === 3 ? 2 : 3;
    if (far) { cylinder(GREEN, [x, 0.1, z], [x, 0.1 + n * 0.67, z], 0.45); continue; }
    for (let t = 0; t < n; t++) {
      for (const e of [-0.32, 0.32]) box(WOOD, x - 0.46, x + 0.46, t * 0.67, t * 0.67 + 0.09, z + e - 0.05, z + e + 0.05);
      drum(x, z, t * 0.67 + 0.09, t === n - 1);
    }
  }
  /** little tent card on a pile */
  const tent = (c, x, y, z) => {
    if (far) return;
    for (const s of [-1, 1]) k.quad(c, [[x + s * 0.05, y, z - 0.13], [x + s * 0.05, y, z + 0.13], [x, y + 0.17, z + 0.13], [x, y + 0.17, z - 0.13]]);
    k.quad(WHITE, [[x - 0.047, y + 0.03, z - 0.1], [x - 0.047, y + 0.03, z + 0.1], [x - 0.018, y + 0.13, z + 0.1], [x - 0.018, y + 0.13, z - 0.1]]);
  };
  tent(BLUE, 173.2, 0.67, -0.8);

  /* ---------- flat packs on wood ---------- */
  for (const [x, z, n] of [[170.3, -0.75, 3], [170.3, 0.1, 4], [171.4, -0.75, 4], [171.4, 0.1, 4]]) {
    if (far) { box("#a98a63", x - 0.52, x + 0.52, 0, n * 0.27, z - 0.4, z + 0.4); continue; }
    for (let i = 0; i < n; i++) {
      const [y, o] = [i * 0.27, (i % 2) * 0.03];
      for (const e of [-0.3, 0, 0.3]) box(WOOD, x - 0.52 + o, x + 0.5 + o, y, y + 0.09, z + e - 0.045, z + e + 0.045);
      box("#8f7350", x - 0.5 + o, x + 0.49 + o, y + 0.09, y + 0.25, z - 0.385, z + 0.385);
      box("#d3c19c", x - 0.515 + o, x + 0.505 + o, y + 0.25, y + 0.268, z - 0.4, z + 0.4);
      card(WHITE, front(x - 0.5 + o, z), -0.2, 0.08, y + 0.13, y + 0.22, 0.004);
    }
  }
  tent(YELLOW, 170.2, 0.815, -0.75);

  /* ---------- right of the column ---------- */
  for (const [x, z, n, c] of [[169.1, 0.85, 7, BLACK], [169.1, 1.32, 7, BLACK], [169.72, 0.85, 8, BLACK], [169.72, 1.32, 7, "#1d4a3a"]]) pile(x, z, 0.02, n, [0.58, 0.44, 0.135], c, { rim: "#33383c", label: "#c9d2b4" });
  pallet(167.95, -0.02, 1.05, 1, "#a9834f");
  pallet(168, 1.4, 1.1, 1.16);
  for (let i = 0; i < 3; i++) for (const e of [-1, 1]) for (const t of [0, 1]) {
    const [x, z, y] = [168 + e * 0.262, 1.4 + (i - 1) * 0.375, 0.14 + t * 0.47];
    if (far) { if (!i && e < 0 && !t) box(BLUE, 167.48, 168.52, 0.14, 1.06, 0.84, 1.96); continue; }
    box(BLUE, x - 0.25, x + 0.25, y, y + 0.42, z - 0.175, z + 0.175);
    box(t ? "#c9cdc8" : "#2c67c0", x - 0.257, x + 0.257, y + 0.42, y + 0.45, z - 0.183, z + 0.183);
    if (t) k.quad("#173f80", [[x - 0.22, y + 0.454, z - 0.15], [x + 0.22, y + 0.454, z - 0.15], [x + 0.22, y + 0.454, z + 0.15], [x - 0.22, y + 0.454, z + 0.15]]);
    if (t && e < 0) { card(YELLOW, front(x, z), 0.09, 0.125, y + 0.06, y + 0.4, 0.254); card(WHITE, front(x, z), -0.09, 0, y + 0.22, y + 0.31, 0.254); }
  }
  wrap(167.48, 168.52, 0.15, 0.6, 0.845, 1.955);

  /* ---------- desk, chair and monitor behind the column ---------- */
  box(GREY, 167.4, 168.02, 0.72, 0.75, -1.8, -0.7);
  for (const z of [-1.76, -1.1]) box("#7c8382", 167.44, 167.98, 0.04, 0.72, z, z + 0.36);
  box("#757c7b", 167.46, 167.48, 0.2, 0.72, -1.4, -1.1);
  if (!far) {
    for (const z of [-1.76, -1.1]) for (const y of [0.3, 0.52]) card("#5f6665", front(167.44, z + 0.18), -0.17, 0.17, y, y + 0.008, 0.004);
    box(BLACK, 167.66, 167.8, 0.75, 0.77, -1.5, -1.26);
    box(BLACK, 167.72, 167.75, 0.77, 0.9, -1.4, -1.36);
    box(BLACK, 167.7, 167.735, 0.88, 1.2, -1.66, -1.1); // monitor: one sees its back, the clerk sits inside
    k.quad("#5c86b8", [[167.74, 0.9, -1.64], [167.74, 0.9, -1.12], [167.74, 1.18, -1.12], [167.74, 1.18, -1.64]]);
    box("#2b62b4", 167.48, 167.62, 0.75, 0.87, -1.04, -0.82);
    box(YELLOW, 167.5, 167.6, 0.87, 0.92, -1.02, -0.84);
    cylinder("#e8e8e4", [167.84, 0.75, -0.82], [167.84, 0.93, -0.82], 0.035, 8);
    // chair
    box(BLACK, 168.28, 168.72, 0.44, 0.52, -1.5, -1.06);
    box(BLACK, 168.7, 168.76, 0.6, 1.02, -1.48, -1.08);
    box(STEEL, 168.73, 168.755, 0.46, 0.62, -1.3, -1.26);
    cylinder(STEEL, [168.5, 0.08, -1.28], [168.5, 0.44, -1.28], 0.025, 8);
    for (const [x, z] of [[0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]]) pipe([168.5, 0.09, -1.28], [168.5 + x, 0.05, -1.28 + z], 0.018, BLACK);
  }

  /* ---------- at the columns ---------- */
  /** red and white post on a foot, chain to the column */
  const barrier = (x, z, to) => {
    if (far) return box(RED, x - 0.04, x + 0.04, 0, 0.8, z - 0.04, z + 0.04);
    box("#5d6467", x - 0.09, x + 0.09, 0, 0.03, z - 0.09, z + 0.09);
    cylinder(WHITE, [x, 0.03, z], [x, 0.36, z], 0.04, 8);
    cylinder(RED, [x, 0.36, z], [x, 0.78, z], 0.04, 8);
    cylinder(WHITE, [x, 0.78, z], [x, 0.82, z], 0.041, 8);
    const sag = (t) => [x, 0.74 - 0.5 * t * (1 - t) * 2 + t * 0.3, z + (to - z) * t];
    for (let i = 0; i < 6; i++) k.wire(i % 2 ? RED : WHITE, sag(i / 6), sag((i + 1) / 6), 0.009);
  };
  barrier(166.97, -6.75, COLS[0] + 0.23);
  barrier(166.97, -0.75, COLS[1] + 0.23);
  // column at the corner: switch box, papers, list
  const c0 = front(EDGE, COLS[0]);
  card(WHITE, c0, -0.18, 0.16, 1.56, 1.8, 0.008);
  card(WHITE, c0, -0.16, 0.14, 0.98, 1.24, 0.008);
  card("#eef3e6", c0, -0.18, 0.18, 0.42, 0.92, 0.012);
  if (!far) {
    box("#d2a52a", EDGE - 0.05, EDGE, 1.3, 1.42, COLS[0] - 0.08, COLS[0] + 0.02);
    card("#3f9d6a", c0, -0.18, 0.18, 0.88, 0.92, 0.016);
    for (let i = 0; i < 9; i++) for (const u of [-0.15, -0.04, 0.07]) card(i % 4 ? "#b9c4ba" : "#d68b9b", c0, u, u + 0.09, 0.47 + i * 0.042, 0.485 + i * 0.042, 0.016);
    for (let i = 0; i < 4; i++) { card("#9aa5b2", c0, -0.14, 0.1 - (i % 2) * 0.06, 1.6 + i * 0.045, 1.608 + i * 0.045, 0.012); card("#9aa5b2", c0, -0.12, 0.1, 1.02 + i * 0.045, 1.028 + i * 0.045, 0.012); }
  }
  // tall narrow board left of it
  box(CREAM, 166.95, 166.97, 0, 1.75, -8.06, -8.04);
  box("#e9ebe4", 166.94, 166.96, 0.35, 1.7, -8.03, -7.76);
  if (!far) { const m = front(166.94, -7.895); card(RED, m, -0.12, 0.12, 1.58, 1.67, 0.004); for (let i = 0; i < 6; i++) { card("#3c8f5c", m, -0.12, -0.05, 0.45 + i * 0.18, 0.53 + i * 0.18, 0.004); card("#8fa39a", m, -0.02, 0.12, 0.47 + i * 0.18, 0.485 + i * 0.18, 0.004); } }
  // screen on an arm
  const tv = front(167.1, -6.6);
  box(STEEL, 167.02, 167.2, 2, 2.06, -7.4, -7.34);
  box(STEEL, 167.155, 167.2, 2, 2.06, -7.34, -6.6);
  box("#17191c", 167.1, 167.15, 1.72, 2.4, -7.2, -6);
  card("#e9ecef", tv, -0.38, 0.58, 1.75, 2.35, 0.004);
  card("#272b31", tv, -0.58, -0.38, 1.75, 2.35, 0.004);
  if (!far) {
    card(RED, tv, -0.57, -0.4, 2.08, 2.11, 0.008);
    card("#3a3f7a", tv, -0.02, 0.55, 2.16, 2.18, 0.008);
    [["#8a5fc4", -0.0], ["#3aa27a", 0.12], ["#4b7fd0", 0.24], ["#e58a3a", 0.36]].forEach(([c, u]) => card(c, tv, u, u + 0.1, 2.23, 2.26, 0.008));
    card("#9aa1a8", tv, -0.3, -0.16, 1.96, 2.04, 0.008);
    for (const [u, v, y] of [[-0.1, 0.12, 2.01], [-0.1, 0.2, 1.96], [-0.35, 0.02, 1.82], [0.08, 0.5, 1.82]]) card("#4a5058", tv, u, v, y, y + 0.018, 0.008);
    text(INK, tv, "40", 0.07, 0.42, 1.96, 0.008);
  }
  // direction, forklift and speed signs left of the column, over head height
  const s0 = front(166.9, -8.1);
  for (const u of [-0.34, 0.33]) pipe([166.91, 3.32, -8.1 + u], [166.91, 2.1, -8.1 + u], 0.008, STEEL);
  pipe([166.91, 3.32, -8.46], [166.91, 3.32, -7.72], 0.014, STEEL);
  const ARROW = { up: [[-0.03, 0], [0.03, 0], [0.03, 0.06], [-0.03, 0.06], [-0.065, 0.06], [0.065, 0.06], [0, 0.12]], left: [[0.06, 0.03], [0.06, 0.08], [0, 0.08], [0, 0.03], [0, -0.005], [0, 0.115], [-0.07, 0.055]] };
  [[-0.35, 2.86, "up", "ZONE", "STORE COMPONENT PART"], [0.01, 2.86, "left", "", ""], [-0.35, 2.6, "left", "ZONE", "ROBOT ASSEMBLY WELDING"], [0.01, 2.6, "left", "", "MAINTENANCE"]].forEach(([u, y, dir, big, small]) => {
    card(YELLOW, s0, u, u + 0.34, y, y + 0.25, 0.008);
    card(WHITE, s0, u + 0.008, u + 0.332, y + 0.008, y + 0.236, 0.012);
    if (far) return;
    const A = ARROW[dir].map(([p, q]) => [u + 0.17 + p, y + 0.115 + q * 0.9, 0.016]);
    face(INK, s0, A.slice(0, 4));
    face(INK, s0, A.slice(4));
    if (big) text(INK, s0, big, 0.045, u + 0.17, y + 0.062, 0.016);
    if (small) text(INK, s0, small, 0.026, u + 0.17, y + 0.024, 0.016, 0.3);
    else card("#59615d", s0, u + 0.05, u + 0.29, y + 0.03, y + 0.042, 0.016); // not readable in the photo
  });
  card(YELLOW, s0, -0.3, -0.06, 2.26, 2.57, 0.008);
  card(WHITE, s0, 0.06, 0.3, 2.26, 2.57, 0.008);
  if (!far) {
    face(INK, s0, [[-0.27, 2.36, 0.012], [-0.09, 2.36, 0.012], [-0.18, 2.54, 0.012]]);
    face(YELLOW, s0, [[-0.245, 2.373, 0.016], [-0.115, 2.373, 0.016], [-0.18, 2.515, 0.016]]);
    for (const [u, v, y, t] of [[-0.215, -0.17, 2.385, 2.42], [-0.17, -0.145, 2.385, 2.45]]) card(INK, s0, u, v, y, t, 0.02);
    card(INK, s0, -0.27, -0.09, 2.29, 2.31, 0.012);
    const disc = (c, r, o) => { for (let i = 0; i < 16; i++) face(c, s0, [[0.18, 2.46, o], ...[i, i + 1].map((n) => [0.18 + r * Math.cos((n * Math.PI) / 8), 2.46 + r * Math.sin((n * Math.PI) / 8), o])]); };
    disc(RED, 0.09, 0.012);
    disc(WHITE, 0.068, 0.016);
    text(INK, s0, "10", 0.07, 0.18, 2.435, 0.02);
    card(RED, s0, 0.08, 0.28, 2.28, 2.35, 0.012);
    text(WHITE, s0, "SPEED LIMIT", 0.025, 0.18, 2.302, 0.016, 0.18);
  }

  /* ---------- over head: pipes from column to column with the hanging signs, big duct ---------- */
  for (const [z0, z1] of [[COLS[0] + 0.22, COLS[1] - 0.22], [COLS[1] + 0.22, COLS[2] - 0.11]]) {
    pipe([166.88, 4.62, z0], [166.88, 4.62, z1], 0.035, "#b3b8b6");
    if (!far) pipe([167, 4.74, z0], [167, 4.74, z1], 0.025, "#8b9294");
    box("#6a7376", 166.86, 167.02, 4.86, 4.94, z0, z1);
    if (!far) for (let z = z0 + 0.5; z < z1; z += 1.2) box(STEEL, 166.84, 167.04, 4.55, 4.86, z, z + 0.04);
  }
  const hang = (z, w, y0, y1) => { for (const e of far ? [] : [-1, 1]) pipe([166.8, y1, z + e * (w / 2 - 0.05)], [166.8, 4.6, z + e * (w / 2 - 0.05)], 0.006, STEEL); return [front(166.79, z), w / 2, y0, y1]; };
  /** arrow down with IN or OUT */
  const arrow = (z, c, edge, str, ink) => {
    const [m] = hang(z, 0.4, 3.75, 4.3);
    for (const [col, o, g] of [[edge, 0, 0.015], [c, 0.006, 0]]) {
      face(col, m, [[-0.17 - g, 3.98, o], [0.17 + g, 3.98, o], [0.17 + g, 4.3 + g, o], [-0.17 - g, 4.3 + g, o]]);
      face(col, m, [[-0.33 - g * 2, 4.02 + g, o + 0.001], [0.33 + g * 2, 4.02 + g, o + 0.001], [0, 3.74 - g, o + 0.001]].map(([u, y, w]) => [u, y, w + (o ? 0.003 : 0.002)]));
    }
    text(ink, m, str, str === "IN" ? 0.22 : 0.15, 0, 4.06, 0.014);
  };
  arrow(-3.9, "#7fd9b4", "#4fb98e", "IN", "#2a6fb0");
  arrow(1.1, "#f3c3c3", "#e2a1a1", "OUT", "#d98a8a");
  {
    const [m, w, y0, y1] = hang(-1.6, 1.2, 3.86, 4.28);
    card("#2fae5f", m, -w, w, y0, y1, 0.002);
    card("#8fd3ea", m, -w + 0.03, w - 0.03, y0 + 0.03, y1 - 0.03, 0.006);
    card("#c6ebf2", m, -w + 0.03, w - 0.03, y0 + 0.03, y0 + 0.14, 0.01);
    text("#174a86", m, "STORE COMPONENT / จ้างทำ", 0.12, 0, y0 + 0.16, 0.014, 1.1);
  }
  {
    const [m, w, y0, y1] = hang(-0.45, 0.46, 3.84, 4.28);
    card("#f3f4f1", m, -w, w, y0, y1, 0.002);
    card(BLUE, m, -w, w, y1 - 0.03, y1, 0.006);
    text("#23407a", m, "TERMINAL", 0.065, 0, y1 - 0.15, 0.006, 0.38);
    if (!far) for (const [q, l] of [[0.2, 0.12], [0.14, 0.17], [0.08, 0.15]]) card("#59615d", m, -l, l, y0 + q, y0 + q + 0.016, 0.006);
  }
  /** green way out · running man, door, arrow */
  const exit = (m, w, h, y, thai) => {
    card("#0c8a4d", m, -w / 2, w / 2, y, y + h, 0);
    if (far) return;
    const px = (u0, u1, q0, q1) => card(WHITE, m, -w / 2 + u0 * h, -w / 2 + u1 * h, y + q0 * h, y + q1 * h, 0.005);
    px(0.1, 0.16, 0.12, 0.88); px(0.16, 0.6, 0.82, 0.88); px(0.36, 0.5, 0.62, 0.76); px(0.3, 0.46, 0.36, 0.6); px(0.2, 0.3, 0.46, 0.54); px(0.46, 0.6, 0.44, 0.52); px(0.24, 0.34, 0.14, 0.36); px(0.42, 0.52, 0.2, 0.36); px(0.52, 0.62, 0.14, 0.22);
    text(WHITE, m, "EXIT", h * 0.3, h * 0.2, y + h * 0.54, 0.005, w - h * 1.1);
    text(WHITE, m, thai, h * 0.2, h * 0.2, y + h * 0.2, 0.005, w - h * 1.1);
  };
  for (const z of far ? [] : [-8.5, -7.95]) pipe([166.88, 3.86, z], [166.88, 4.2, z], 0.007, STEEL);
  pipe([166.88, 4.2, -8.65], [166.88, 4.2, COLS[0] - 0.22], 0.014, STEEL);
  exit(front(166.87, -8.2), 0.8, 0.42, 3.44, "ทางออกหนีไฟ");
  exit(axes(168.1, NORTH - 0.01, "-z"), 0.6, 0.3, 2.1, "ทางออก");

  // duct along the wall of the STOCK boards, ends in a bend to the roof
  {
    const [x, y, r, N] = [178, 4.95, 0.42, far ? 6 : 14];
    const way = [[-12.6, 0], [-2.3, 0], ...(far ? [[-1.4, 0.9]] : [1, 2, 3, 4].map((i) => [-2.3 + 0.9 * Math.sin((i * Math.PI) / 8), 0.9 * (1 - Math.cos((i * Math.PI) / 8))])), [-1.4, 3.4]];
    const ring = ([z, up], i) => {
      const [p, q] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [tz, ty] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      return Array.from({ length: N }, (_, n) => { const [c, s] = [Math.cos((n * 2 * Math.PI) / N) * r, Math.sin((n * 2 * Math.PI) / N) * r]; return [x + c, y + up + s * tz, z - s * ty]; });
    };
    const rings = way.map(ring);
    for (let i = 1; i < rings.length; i++) for (let n = 0; n < N; n++) k.quad(GALV, [rings[i - 1][n], rings[i - 1][(n + 1) % N], rings[i][(n + 1) % N], rings[i][n]]);
    cylinder(GALV, [x, y, -12.62], [x, y, -12.6], r, N);
    if (!far) {
      for (let z = -12.5; z < -2.4; z += 0.9) for (let n = 0; n < N; n++) { const at = (m, o) => [x + (r + 0.01) * Math.cos((m * 2 * Math.PI) / N), y + (r + 0.01) * Math.sin((m * 2 * Math.PI) / N), z + o]; k.quad("#868f93", [at(n, 0), at(n + 1, 0), at(n + 1, 0.04), at(n, 0.04)]); }
      for (const [i, z] of [-11.6, -10, -8.4, -6.8, -5.2, -3.6].entries()) {
        cylinder("#8c9599", [x - 0.56, y - 0.06, z], [x - 0.36, y - 0.06, z], 0.14, 12);
        if (i % 2) cylinder("#16181a", [x - 0.568, y - 0.06, z], [x - 0.565, y - 0.06, z], 0.11, 12); // open mouth
      }
      for (const z of [-12, -9.5, -7, -4.6, -2.5]) pipe([x, y + r, z], [x, y + r + 1.2, z], 0.012, STEEL);
    }
  }

  /* ---------- north wall: electric cabinets of the plant file + what is missing there ---------- */
  box("#6f7674", 175.5, 176.2, 0.06, 1.98, 3.72, 4.42); // older, darker one at the end
  box("#4a5150", 175.52, 176.18, 0, 0.06, 3.75, 4.4);
  box("#7d8482", 172.75, 173.3, 2.205, 2.3, 4.02, 4.36); // hood on the row
  if (!far) {
    const m = axes(175.85, 3.72, "-z");
    card("#1c2022", m, -0.3, 0.3, 1.86, 1.93, 0.004);
    card("#33393a", m, -0.12, 0.06, 1.0, 1.24, 0.006);
    for (const y of [0.5, 0.9, 1.5]) card("#565d5b", m, -0.32, 0.32, y, y + 0.01, 0.004);
    for (const y of [0.2, 0.26, 0.32, 0.38]) card("#4a5150", m, -0.2, 0.2, y, y + 0.02, 0.004);
    for (const [c, u] of [[RED, -0.2], ["#2f9e5a", -0.12], [YELLOW, -0.04]]) card(c, m, u, u + 0.04, 1.62, 1.66, 0.006);
    card("#dfe3e0", m, 0.08, 0.22, 1.58, 1.7, 0.006);
  }
  // orange column with its bracket, dark one beside it
  box(ORANGE, 172.05, 172.5, 2.21, 7.2, 4.02, 4.4);
  box("#c94716", 171.8, 172.8, 5.2, 5.3, 3.94, 4.42);
  box("#c94716", 171.98, 172.57, 7.2, 7.3, 3.9, 4.42);
  box("#343a3d", 171.68, 171.92, 2.21, 9.6, 4.12, 4.4);
  // guard of cream pipe with dark bands in front
  const guard = (p, n = 2) => {
    for (let i = 1; i < p.length; i++) {
      const [q, o] = [p[i - 1], p[i]];
      for (const y of n === 2 ? [0.5, 0.95] : [0.95]) {
        pipe([q[0], y, q[1]], [o[0], y, o[1]], 0.024, CREAM);
        if (!far) for (const t of [0.25, 0.6]) { const f = (s) => [q[0] + (o[0] - q[0]) * s, y, q[1] + (o[1] - q[1]) * s]; pipe(f(t), f(t + 0.12), 0.028, "#5a4340"); }
      }
    }
    for (const [x, z] of p) { pipe([x, 0, z], [x, 0.97, z], 0.024, CREAM); joint(x, 0.95, z); }
  };
  guard([[176.3, 3.28], [174.4, 3.28], [172.5, 3.28], [170.6, 3.28]]);
  guard([[170.6, 3.28], [169.5, 3.28], [168.35, 3.28], [168.35, 4.3]]);
  // grey machine head with a round top behind it
  {
    const [x, z] = [168.95, 3.85];
    box("#7b8385", x - 0.28, x + 0.28, 0, 0.16, z - 0.26, z + 0.26);
    box(GALV, x - 0.13, x + 0.13, 0.16, 0.95, z - 0.19, z + 0.19);
    cylinder(GALV, [x - 0.13, 0.95, z], [x + 0.13, 0.95, z], 0.19, 14);
    if (!far) { box("#d6d9d6", x - 0.16, x - 0.13, 0.3, 0.5, z - 0.12, z + 0.12); box("#d6d9d6", x - 0.16, x - 0.13, 0.56, 0.74, z - 0.12, z + 0.12); cylinder("#4c5355", [x - 0.14, 0.95, z], [x - 0.135, 0.95, z], 0.11, 12); }
  }
  box("#c9c5b4", 167.35, 167.7, 1.2, 1.65, 4.3, NORTH);
  if (!far) {
    const m = axes(167.525, 4.3, "-z");
    face(YELLOW, m, [[-0.1, 1.34, 0.004], [0.1, 1.34, 0.004], [0, 1.52, 0.004]]);
    face(INK, m, [[0.02, 1.48, 0.008], [-0.03, 1.415, 0.008], [0.015, 1.42, 0.008], [-0.015, 1.355, 0.008]].slice(0, 3));
    face(INK, m, [[0.03, 1.425, 0.008], [-0.015, 1.425, 0.008], [-0.01, 1.355, 0.008]]);
    for (const q of [0, 0.06, 0.12]) pipe([167.72, 1.25 + q, 4.4], [168.3 - q, 0.5 + q * 2, 4.41], 0.008, "#d9d6cc");
  }

  /* ---------- floor ---------- */
  const line = (x0, z0, x1, z1) => k.strip(LINE, [x0, z0], [x1, z1], 0.06, 0.03);
  const orange = (x0, z0, x1, z1) => k.strip(EDGING, [x0, z0], [x1, z1], 0.07, 0.036);
  for (const z of [-5.4, -4.4, -3.4, -2.4]) line(167.24, z, z === -5.4 || z === -2.4 ? 173.6 : 169.6, z);
  line(167.24, -5.37, 167.24, -2.43);
  for (const [z, l] of [[-0.6, 2.2], [0.62, 2.2], [2.12, 2.6], [3.05, 2.6]]) line(167.24, z, 167.24 + l, z);
  line(167.24, -1.9, 167.24, 4.2);
  orange(167.13, -5.48, 167.13, -2.32);
  orange(167.13, -5.48, 169.2, -5.48);
  orange(167.13, -2.32, 168.9, -2.32);
  orange(167.13, -1.98, 167.13, 4.2);
  return k.out("area_F7_store_side", true);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const [far, most] of [[false, 26000], [true, 1500]]) {
    let n = 0;
    for (const { pos, I } of storeSide(far)) {
      n += I.length / 3;
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = pos.slice(i, i + 3);
        if (![x, y, z].every(Number.isFinite)) throw new Error("not a number");
        if (y < 2.05 && (x < 166.74 || z < -8.08)) throw new Error(`stands on the walkway: ${[x, y, z]}`);
        if (x > 178.68 || z > 4.45) throw new Error(`goes into the wall: ${[x, y, z]}`);
      }
    }
    if (n > most) throw new Error(`${n} triangles, far = ${far}`);
    console.log(far ? "far" : "near", n, "triangles");
  }
}
