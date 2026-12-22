// STORE-OUTS, north part: "Store - หลัง ZINC" frame with its roller racks, kanban post COATING, pallet waiting in the aisle · drawn from นนท์'s photos (2026-12-17)
//   Plant axes (+X west, +Z north), P = props() of model-line-props.mjs. The frame looks to the crossing (+Z), the racks behind it run along z.
import { letters } from "./model-line-equip.mjs";

const [GREY, RED, TITLE, INK, PEN, LINE] = ["#7f8a8e", "#8e2f33", "#2f6fba", "#33383e", "#3f7fb5", "#8d949c"];
const [SHEET, EDGE, TAPE, ROPE, TIE, ORANGE, SKY] = ["#a3a8ab", "#8b9194", "#b5aa8e", "#0c0d0e", "#cfc6ad", "#e8611f", "#9fd3e0"];
const [NORTH, SOUTH, HIGH, ROLLER, TOTE] = [-48.4, -51.2, 2, 0.22, 0.2];
const POSTS = [79.2, 80.13, 80.22, 81.2, 82.18];
/** [x, part name, part no., model] */
const SIGNS = [
  [79.42, "Pipe Water, By Pass", "16279-0Y020", "926F"],
  [79.89, "Pipe Water, By Pass No.2", "16279-0Z010-A", "NB"],
  [80.46, "Pipe Water, By Pass", "16268-0Y140", "926F"],
  [80.94, "STAY EGR PIPE", "2561-0E020", "GD"],
  [81.46, "Pipe Water, By Pass", "16268-0Y040", "112Y"],
  [81.93, "PIPE WATER BY PASS", "16268-0Y150-A", "112Y"],
];
const [GM, STM, TGT, PAK, HBT, CHI] = ["CHR-GM", "CHR-STM", "CHR-TGT", "CHR-PAK", "CHR-HBT", "CHI1-A"];
/** totes on the rollers: [x of the lane, z, names from the floor up, options] */
const ON_RACK = [
  [79.9, -48.85, [STM], { fill: "parts" }],
  [79.9, -49.55, ["", STM]],
  [79.9, -50.25, ["", STM, "", TGT, "", GM, "", GM]],
  [79.45, -50.85, ["", "", STM, "", GM, "", STM, ""]],
  [80.4825, -48.79, ["", STM, PAK, "CHR Production", STM, GM, ""], { white: [2, 3] }],
  [80.4825, -49.42, [STM, PAK, "", TGT, "", "Dummy Box", GM], { white: [1, 5] }],
  [80.4825, -50.05, ["", STM, PAK, "", STM, GM, GM], { white: [2], fill: "paper" }],
  [80.4825, -50.68, [HBT, PAK, "", "", STM, STM, STM], { white: [1] }],
  [80.9675, -48.79, [CHI]],
  [80.9675, -49.42, [CHI]],
  [80.9675, -50.1, ["", STM, STM], { fill: "paper" }],
  [81.9375, -48.82, [HBT, "", "", STM, STM, STM, STM]],
  [81.9375, -50.86, [STM], { fill: "paper" }],
];

/** what can be moved in LAYOUT (model-line-move.mjs) · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-ZINC-RACK-1", name: "ROLLER RACK 79.6", th: "ชั้นรางกล่อง หลัง ZINC 1", box: [79.1, 80.18, -51.3, -48.2] },
  { id: "FX-ZINC-RACK-2", name: "ROLLER RACK 81.2", th: "ชั้นรางกล่อง หลัง ZINC 2", box: [80.18, 82.28, -51.3, -48.2] },
  { id: "FX-ZINC-TOTES-1", name: "TOTE STACK 1", th: "กล่องซ้อนบนพื้น 1", box: [80.45, 80.92, -52, -51.2] },
  { id: "FX-ZINC-TOTES-2", name: "TOTE STACK 2", th: "กล่องซ้อนบนพื้น 2", box: [80.85, 81.6, -51.72, -51.22] },
  { id: "FX-ZINC-TOTES-3", name: "TOTE STACK 3", th: "กล่องซ้อนบนพื้น 3", box: [81, 81.8, -52.2, -51.68] },
  { id: "FX-ZINC-KANBAN", name: "KANBAN POST COATING", th: "เสาคัมบัง COATING", box: [82.2, 83, -50.15, -48.85] },
  { id: "FX-ZINC-SHEET-PALLET", name: "SHEET METAL PALLET", th: "พาเลทแผ่นเหล็กห่อพลาสติก", box: [79.2, 80.55, -52.1, -51.35] },
  { id: "FX-ZINC-BLUE-PALLET", name: "BLUE TOTE PALLET", th: "พาเลทน้ำเงิน กล่องมัดรวม", box: [82.8, 84.2, -52.45, -50.85] },
  { id: "FX-ZINC-PALLET-TRUCK", name: "PALLET TRUCK", th: "แฮนด์ลิฟท์", box: [81.8, 83.8, -51, -50.2] },
];

export function zincStore(k, far, P) {
  const [z0, t] = [NORTH, 0.02];
  const tube = (x0, x1, y0, y1, a, b) => k.box(GREY, x0, x1, y0, y1, a, b);

  // frame to the crossing
  for (const x of POSTS) {
    tube(x - t, x + t, 0, HIGH, z0 - t, z0 + t);
    k.box(RED, x - t - 0.003, x + t + 0.003, 1.5, 1.54, z0 - t - 0.003, z0 + t + 0.003);
  }
  for (const [a, b] of [[POSTS[0], POSTS[1]], [POSTS[2], POSTS[3]], [POSTS[3], POSTS[4]]]) {
    for (const y of [HIGH - 0.04, 0.32, 0.17]) tube(a + t, b - t, y, y + 0.04, z0 - t, z0 + t);
    tube((a + b) / 2 - t, (a + b) / 2 + t, 0.21, 0.32, z0 - t, z0 + t);
  }
  // rails along the lanes, low posts at their south end
  for (const x of POSTS) {
    tube(x - t, x + t, 0, 0.5, SOUTH - t, SOUTH + t);
    for (const y of x === POSTS[3] ? [0.46] : [0.46, 0.165]) tube(x - t, x + t, y, y + 0.04, SOUTH + t, z0 - t);
  }
  P.lanes(79.222, 80.108, SOUTH + 0.03, z0 - 0.03, { n: 2, y: ROLLER, color: GREY, legs: false });
  P.lanes(80.242, 82.158, SOUTH + 0.03, z0 - 0.03, { n: 4, y: ROLLER, color: GREY, legs: false });

  // signs on hooks
  for (const [i, [x, name, no, model]] of SIGNS.entries()) {
    const [w, h, top, z] = [0.33, 0.37, HIGH - 0.095, z0 + (i % 2) * 0.006];
    P.hang(x, top, z, "+z", { w, h, arrow: true, picture: true });
    if (far) continue;
    /** u = left end of the text */
    const write = (c, str, size, u, y, width) => {
      const all = letters(str, size, width);
      const left = Math.min(...all.flat().map(([a]) => a));
      for (const q of all) k.tri(c, q.map(([a, b]) => [x + u + a - left, top - y + b, z + 0.009]));
    };
    const bar = (c, u0, u1, y, r = 0.0012) => k.quad(c, [[x + u0, top - y - r, z + 0.0085], [x + u1, top - y - r, z + 0.0085], [x + u1, top - y + r, z + 0.0085], [x + u0, top - y + r, z + 0.0085]]);
    write(TITLE, "Store - หลัง ZINC", 0.028, -0.125, 0.1, 0.25);
    for (const [n, text] of [name, no, model].entries()) {
      const y = 0.135 + n * 0.036;
      bar(LINE, -0.148, n === 1 ? -0.113 : -0.103, y - 0.006, 0.004);
      write(INK, text, 0.0155, -0.094, y, n ? 0.135 : 0.24);
    }
    for (const [text, value, y] of [["MAX.", "21", 0.178], ["MIN.", "7", 0.218]]) {
      write(INK, text, 0.017, 0.049, y);
      write(PEN, value, 0.02, 0.109, y);
      bar(LINE, 0.098, 0.15, y + 0.004, 0.001);
    }
    for (const y of [0.068, h - 0.014]) bar(LINE, -0.154, 0.154, y);
    // cord over the tube
    for (const u of [-0.099, 0.099]) {
      const ring = [[top - 0.01, z0 + 0.012], [HIGH - 0.03, z0 + 0.03], [HIGH + 0.012, z0 + 0.008], [HIGH + 0.004, z0 - 0.026], [HIGH - 0.06, z0 - 0.024], [top - 0.01, z0 - 0.008]];
      ring.slice(1).forEach(([y, v], n) => k.wire(TIE, [x + u, ring[n][0], ring[n][1]], [x + u + 0.004, y, v], 0.004));
    }
  }

  for (const [x, z, names, o] of ON_RACK) P.stack(x, z, ROLLER, names.length, { along: "z", h: TOTE, names, ...o });
  // on the floor at the south end of the racks
  P.stack(81.2, -51.48, 0, 9, { h: 0.22, names: [STM, "", "", "", "", "", TGT, TGT, ""] });
  P.stack(80.7, -51.59, 0, 8, { along: "z", h: TOTE, names: ["", "", STM, HBT, "", GM, HBT, PAK], white: [7] });
  P.stack(81.36, -51.93, 0, 2, { h: TOTE, fill: "parts" });

  P.kanbanPost(82.5, -49.5, "+x");

  // sheet metal in grey plastic on its pallet, just north of the door (leaf + frame end at z -52.05)
  const [sx, sz, sy] = [79.88, -51.71, P.pallet(79.88, -51.71, { w: 1.05, d: 0.5, kind: "wood" })];
  k.box(SHEET, sx - 0.6, sx + 0.6, sy + 0.003, sy + 0.06, sz - 0.3, sz + 0.3);
  if (!far) {
    k.box(EDGE, sx - 0.604, sx + 0.604, sy + 0.001, sy + 0.02, sz - 0.304, sz + 0.304); // folded edge of the plastic
    k.box(TAPE, sx + 0.1, sx + 0.2, sy - 0.01, sy + 0.064, sz - 0.307, sz + 0.307);
    k.box(TAPE, sx - 0.607, sx + 0.607, sy - 0.01, sy + 0.067, sz - 0.02, sz + 0.02);
  }

  // blue pallet in the aisle, three stacks tied together, hand pallet truck under the rack beside it
  const [bx, bz] = [83.5, -51.65];
  const by = P.pallet(bx, bz, { w: 1.15, d: 1.4, kind: "blue" });
  const tx = bx + 0.16;
  const top = by + 4 * TOTE;
  for (const [i, names] of [["", HBT, "", "CHR-SOR"], ["", STM, "", GM], [STM, "", GM, ""]].entries()) {
    const z = bz + (i - 1) * 0.405;
    P.stack(tx, z, by, 3, { h: TOTE, names, face: "-z" });
    P.stack(tx, z, by + 3 * TOTE, 1, { h: TOTE, names: [names[3]], white: i ? [] : [0], fill: "paper", face: "-z", tags: false });
    if (far) continue;
    const f = tx + 0.295; // the top totes carry an order card instead of the usual tags
    k.quad(ORANGE, [[f, top - 0.165, z + 0.02], [f, top - 0.172, z - 0.09], [f, top - 0.085, z - 0.095], [f, top - 0.078, z + 0.015]]);
    k.quad(SKY, [[f, top - 0.12, z + 0.1], [f, top - 0.1, z + 0.05], [f, top - 0.05, z + 0.07], [f, top - 0.07, z + 0.12]]);
  }
  if (!far) for (const [a, b] of [[[-0.62, 0.005], [0.62, 0.005]], [[-0.62, 0.005], [-0.64, -0.8]], [[0.62, 0.005], [0.64, -0.8]]]) k.wire(ROPE, [tx, top + a[1], bz + a[0]], [tx + 0.02, top + b[1], bz + b[0]], 0.005);
  P.palletTruck(82.68, -50.58, "-x");
}
