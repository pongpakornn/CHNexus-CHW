// STORE-OUTS "STORE งานรอ COATING": pipe canopy at the white TPS wall in F4, drawn from นนท์'s photos (2026-12-17) · used by model-line-edits.mjs
//   Plant axes: +x = aisle side, x 79.2 = the wall, z -54.7 = door side (north), z -59.6 = road side (south).

import { letters } from "./model-line-equip.mjs";

/** clear plastic: a colour with 9 characters is baked as glass (kit().out of model-line-edits.mjs) */
const CLEAR = "#e6eef2ff";
const [GLINT, BLUE, DARK, LINE, RED] = ["#fbfdfd", "#1f4fa0", "#23272e", "#eeeeea", "#c8342c"];
const CLOTH = ["#efece3", "#e8e4d9", "#f3f1ea"];
const [WALL, MID, AISLE] = [79.28, 80.98, 82.4]; // pipe rows along z
const [SOUTH, NORTH] = [-59.3, -54.9];
const roof = (x) => 2.42 + (0.1 * (x - WALL)) / (AISLE - WALL); // falls a little to the wall
const SECOND = 2.12; // pipe the sheets hang on
const H = 0.205; // a tote in these photos: 8 of them + pallet = 1.75 m

/** pipes and plastic of the canopy stay where they are */
const canopyPart = (p) => /#(e6eef2|fbfdfd|efece3|e8e4d9|f3f1ea)/.test(p.mat) || (p.hi[1] > 1.7 && p.lo[2] > -54.9); // also its sheets over the door side
/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-COAT-LANES", name: "COATING LANES", th: "รางกล่องงานรอ COATING 3 แถว", box: [79.3, 80.94, -58.85, -54.5], y: [0, 2.05], not: canopyPart },
  { id: "FX-COAT-PALLET-1", name: "COATING PALLET 1", th: "พาเลทงานรอ COATING 1", box: [81.1, 82.36, -56.66, -55.48], y: [0, 2.05], not: canopyPart },
  { id: "FX-COAT-PALLET-2", name: "COATING PALLET 2", th: "พาเลทงานรอ COATING 2", box: [81.1, 82.36, -57.8, -56.67], y: [0, 2.05], not: canopyPart },
  { id: "FX-COAT-PALLET-3", name: "COATING PALLET 3", th: "พาเลทงานรอ COATING 3 เต็ม", box: [81.1, 82.38, -58.95, -57.81], y: [0, 2.05], not: canopyPart },
  { id: "FX-COAT-TOTES-1", name: "COATING TOTES 1", th: "กล่องแคลมป์มุมทางเดิน 1", box: [81.92, 82.36, -59.84, -59.17], y: [0, 1] },
  { id: "FX-COAT-TOTES-2", name: "COATING TOTES 2", th: "กล่องแคลมป์มุมทางเดิน 2", box: [81.46, 81.91, -59.76, -59.09], y: [0, 1] },
  { id: "FX-COAT-KANBAN", name: "KANBAN POST HANGER", th: "เสาคัมบัง COATING (HANGER)", box: [81.1, 82.36, -55.48, -54.96], y: [0, 2.15], not: canopyPart },
  { id: "FX-COAT-CANOPY", name: "COATING CANOPY", th: "เต็นท์ท่อ STORE งานรอ COATING พร้อมม่านและป้าย", box: [79.15, 82.55, -59.55, -54.55] }, // last: takes what the goods above left
];

export function coatingStore(k, far, P) {
  canopy(k, far, P);
  curtain(k, far, SOUTH - 0.035, 1.34, 25);
  curtain(k, far, NORTH + 0.035, SECOND - 0.05, 17); // ends at the second pipe on the door side
  signs(k, far, P);
  goods(k, far, P);
}

function canopy(k, far, P) {
  const zs = [SOUTH, -58.2, -57.1, -56, NORTH];
  for (const x of [WALL, AISLE]) for (const z of [SOUTH, NORTH]) P.pipe([x, 0, z], [x, roof(x), z]);
  for (const [x, z] of [[MID, -57.1], [WALL, -57.1]]) P.pipe([x, 0, z], [x, roof(x), z]);
  for (const x of [WALL, AISLE]) P.pipe([x, roof(x), SOUTH], [x, roof(x), NORTH]);
  for (const z of [SOUTH, NORTH]) {
    P.pipe([WALL, roof(WALL), z], [AISLE, roof(AISLE), z]);
    P.pipe([WALL, SECOND, z], [AISLE, SECOND, z]);
  }
  // cloth: from far away one closed box, so the outline stays a clean rectangle
  const [X0, X1, Z0, Z1] = [79.22, 82.5, SOUTH - 0.18, NORTH + 0.14];
  if (far) return k.box(CLOTH[0], X0, X1, 2.5, 2.58, Z0, Z1);
  for (const x of [80.13, MID]) P.pipe([x, roof(x), SOUTH], [x, roof(x), NORTH]);
  for (const z of zs.slice(1, 4)) P.pipe([WALL, roof(WALL), z], [AISLE, roof(AISLE), z]);
  for (const x of [WALL, AISLE]) for (const z of zs) P.joint(x, roof(x), z);
  for (const x of [WALL, AISLE]) for (const z of [SOUTH, NORTH]) P.joint(x, SECOND, z);
  P.joint(MID, roof(MID) - 0.01, -57.1);
  // near: closed sheet lying on the pipes, hangs 5 cm through between them
  const xs = [X0, 80.13, MID, X1];
  const ze = [Z0, ...zs.slice(1, 4), Z1];
  const N = 4;
  const at = (i, j, u, v, up) => {
    const x = xs[i] + (xs[i + 1] - xs[i]) * u;
    const deep = 0.045 + 0.018 * ((i * 2 + j * 3) % 4);
    return [x, roof(x) + 0.026 + up - deep * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), ze[j] + (ze[j + 1] - ze[j]) * v];
  };
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const c = CLOTH[(i + j * 2) % 3];
      for (let a = 0; a < N; a++)
        for (let b = 0; b < N; b++) {
          const p = [[a, b], [a, b + 1], [a + 1, b + 1], [a + 1, b]].map(([u, v]) => [u / N, v / N]);
          k.quad(CLOTH[0], p.map(([u, v]) => at(i, j, u, v, 0.03))); // one tone on top: patches look like shreds from above
          k.quad(c, p.map(([u, v]) => at(i, j, u, v, 0)).reverse());
        }
    }
  for (const [i, u] of [[0, 0], [2, 1]]) for (let j = 0; j < 4; j++) k.quad(CLOTH[0], [at(i, j, u, 0, 0), at(i, j, u, 1, 0), at(i, j, u, 1, 0.03), at(i, j, u, 0, 0.03)]);
  for (const [j, v] of [[0, 0], [3, 1]]) for (let i = 0; i < 3; i++) k.quad(CLOTH[0], [at(i, j, 0, v, 0), at(i, j, 1, v, 0), at(i, j, 1, v, 0.03), at(i, j, 0, v, 0.03)]);
  // low screen between the pallets and the lanes: pipe with clear plastic under it
  const [s0, s1, top] = [-58.1, -55.5, 1.16];
  P.pipe([MID, top, s0], [MID, top, s1]);
  for (const z of [s0, s1]) P.pipe([MID, 0, z], [MID, top, z]);
  for (let i = 0; i < 12; i++) {
    const [a, b] = [i, i + 1].map((n) => [MID + 0.03 + (n % 2) * 0.02, s0 + ((s1 - s0) * n) / 12]);
    k.quad(CLEAR, [[a[0], 0.14, a[1]], [b[0], 0.14, b[1]], [b[0], top + 0.02, b[1]], [a[0], top + 0.02, a[1]]]);
  }
  for (const n of [1, 4, 6, 9]) glint(k, GLINT, (t, y) => [MID + 0.055, y, s0 + 0.22 * n + t], top - 0.02, 0.8, 0.015, 0.05);
}

/** narrow fold that catches the light: p(t, y) = a point of the sheet */
const glint = (k, c, p, top, long, w, lean) => k.tri(c, [p(0, top), p(w, top - long * 0.35), p(lean, top - long)]);

/** clear sheet along x from the roof pipe down to y1, in folds · its glints are opaque, so it still reads as plastic where glass is thin */
function curtain(k, far, z, y1, folds) {
  const [x0, x1] = [WALL + 0.03, AISLE - 0.03];
  const n = far ? 1 : folds * 2;
  const p = (i, low) => {
    const x = x0 + ((x1 - x0) * i) / n;
    const out = far ? 0 : (i % 2 ? 1 : -1) * (low ? 0.035 : 0.012) * (0.6 + ((i * 7) % 5) / 6);
    return [x, low ? y1 + (far ? 0 : 0.025 * Math.sin(i * 1.3)) : roof(x), z + out];
  };
  for (let i = 0; i < n; i++) k.quad(CLEAR, [p(i, 1), p(i + 1, 1), p(i + 1, 0), p(i, 0)]);
  if (far) return;
  const tall = roof(x0) - y1;
  for (let i = 0; i < folds; i++) {
    const x = x0 + 0.04 + ((x1 - x0 - 0.1) * i) / folds;
    const r = (m) => ((i * m) % 11) / 11;
    for (const side of [-0.05, 0.05]) {
      const p = (t, y) => [x + t, y, z + side];
      glint(k, CLEAR, p, roof(x) - 0.01, (0.5 + 0.48 * r(7)) * tall, 0.05 + 0.04 * r(3), 0.08 * r(6) - 0.04);
      if (i % 2) glint(k, GLINT, p, roof(x) - 0.02, (0.35 + 0.5 * r(5)) * tall, 0.012 + 0.012 * r(4), 0.05 * r(6));
      else if (i % 3) glint(k, GLINT, p, y1 + 0.42 * tall, 0.36 * tall, 0.01 + 0.01 * r(4), 0.04 * r(8) - 0.02);
    }
  }
}

function signs(k, far, P) {
  const front = AISLE + 0.04;
  P.hang(front, 2.5, -57.05, "+x", { w: 0.6, h: 0.46, arrow: true, lines: [["STORE งานรอ", 0.075, "#1b7a48"], ["COATING", 0.07, "#1b7a48"], ["(PAK,SOR,SAG,VVP,JPP)", 0.03, "#2b3a33"]] });
  for (const [z, n] of [[-55.75, "71133-0K020"], [-56.12, "71132-0K010"]])
    P.hang(front, 2.49, z, "+x", { w: 0.28, h: 0.28, edge: "#1f8a50", picture: true, lines: [["PLATE FR END", 0.026, "#1b7a48"], [n, 0.022, "#2b3a33"]] });
  // door side: three sheets on the second pipe, blue from behind
  const back = (c, x, y, z, w, h) => !far && k.box(c, x - w / 2, x + w / 2, y - h, y, z, z + 0.006);
  for (const x of [79.62, 80.2, 80.8]) {
    P.hang(x, SECOND - 0.025, NORTH + 0.04, "+z", { w: 0.25, h: 0.28, picture: true, lines: [["CLAMP PIPE", 0.026, "#1d62bd"], ["17576-0E010", 0.022, "#2b3a33"]] });
    back(BLUE, x, SECOND - 0.025, NORTH + 0.028, 0.25, 0.28);
  }
  // road side: OUT / IN, each with the sheet of its part
  const z = SOUTH - 0.09;
  for (const [x, t, c] of [[82.2, "OUT", "#b9c0c4"], [81.5, "IN", "#1d78b8"], [80.42, "IN", "#1d78b8"]]) {
    P.hang(x, SECOND - 0.03, z, "-z", { w: 0.3, h: 0.24, edge: LINE, lines: [[t, 0.12, c]] });
    back(DARK, x, SECOND - 0.03, z + 0.007, 0.3, 0.24);
  }
  for (const [x, n] of [[81.8, "17576-0E010"], [80.71, "17576-0E020"], [79.8, "17576-0E030"]]) {
    P.hang(x, SECOND - 0.03, z - 0.02, "-z", { w: 0.28, h: 0.26, picture: true, lines: [["CLAMP PIPE", 0.03, "#1d62bd"], [n, 0.024, "#2b3a33"]] });
    back(DARK, x, SECOND - 0.03, z - 0.013, 0.28, 0.26);
  }
  if (far) return [[0.22, 0.14], [0.17, 0.25]].forEach(([w, y]) => k.quad("#1b7a48", [[front + 0.02, 2.42 - y, -57.05 + w], [front + 0.02, 2.42 - y, -57.05 - w], [front + 0.02, 2.49 - y, -57.05 - w], [front + 0.02, 2.49 - y, -57.05 + w]])); // the two green lines of the big sign
  const disc = (x, y, z, r, to) => { for (let i = 0; i < 12; i++) k.tri(RED, [[x, y, z], ...[i, i + 1].map((n) => { const [c, s] = [r * Math.cos((n * Math.PI) / 6), r * Math.sin((n * Math.PI) / 6)]; return to === "x" ? [x, y + c, z + s] : [x + c, y + s, z]; })]); };
  disc(MID + 0.03, 1.62, -57.1, 0.05, "x");
  disc(80.94, SECOND - 0.09, NORTH + 0.06, 0.05, "z");
}

function goods(k, far, P) {
  const tags = { h: H, tags: true };
  // three lanes along the wall, totes end to end
  const y = P.lanes(79.36, 80.9, -58.75, -54.55, { n: 3 });
  const NAMES = ["CHR-STM", "CHR-SOR", "", "CHR-GM", "CHR-HATC", "", "CHR-GM", "CHR-SOR", "CHR-GM"];
  const list = (n, from) => Array.from({ length: n }, (_, i) => NAMES[(i + from) % NAMES.length]);
  const lanes = [
    [80.643, -55.3, [8, 8, 7, 8, 7]],
    [80.13, -55.75, [8, 8, 7, 7]],
    [79.617, -55.1, [7, 8, 8, 8, 8]],
  ];
  lanes.forEach(([x, z, high], l) => high.forEach((n, i) => P.stack(x, z - i * 0.625, y, n, { ...tags, along: "z", face: "+x", names: l ? (i === high.length - 1 ? list(n, i) : []) : list(n, i * 2), white: [1, 4, 7], fill: i % 2 ? "parts" : "paper" })));

  // pallet beside the kanban post: totes on its back half, the front stays free
  let t = P.pallet(81.75, -56.05, { w: 1.1, d: 1.1 });
  P.stack(81.93, -56.18, t, 4, { ...tags, along: "z", face: "+x", names: ["CHR-STM", "", "CHR-HBT", ""] });
  P.stack(81.5, -56.22, t, 5, { ...tags, along: "z", face: "+x", names: ["", "", "CHR-GM", "CHR-SOR", "CHR-M"] });
  // empty pallet with one high stack at the back
  t = P.pallet(81.75, -57.25, { w: 1.1, d: 1.05 });
  P.stack(81.42, -57.43, t, 7, { ...tags, along: "z", face: "+x", names: ["CHR-HMMT", "", "CHR-STM", "CHR-SOR", "", "CHR-HBT", ""], white: [3] });
  // full pallet, 8 high: long sides to the aisle in the north row, to the road in the south row
  t = P.pallet(81.75, -58.35, { w: 1.2, d: 1.02 });
  const full = ["", "CHR-HBT", "", "CHR-STM", "", "CHR-HATC", "CHR-STM", "CHR-PAK"];
  for (const x of [82.145, 81.74, 81.335]) P.stack(x, -58.14, t, 8, { ...tags, along: "z", face: "+x", names: x > 82 ? full : [], white: [5, 7] });
  P.stack(82.045, -58.65, t, 8, { ...tags, along: "x", face: "-z", names: ["", "CHR-GM", "", "CHR-STM", "CHR-GM", "", "", "CHR-TGT"] });
  P.stack(81.435, -58.65, t, 8, { ...tags, along: "x", face: "-z", names: ["CHR-PROD", "", "", "", "CHR-STM", "CHR-HBT", "", ""] });
  if (!far) {
    // the corner stack shows its names on the short side to the aisle too
    for (const [i, name] of [[1, "CHR-GM"], [3, "CHR-STM"], [4, "CHR-GM"], [7, "CHR-TGT"]]) for (const p of letters(name, 0.04, 0.25)) k.tri(LINE, p.map(([u, v]) => [82.331, t + i * H + 0.1 + v, -58.65 - u]));
    // string around the full pallet
    const [x0, x1, z0, z1, ys] = [81.125, 82.357, -58.862, -57.828, t + 6.45 * H];
    const ring = [[x0, ys, z0], [x1, ys - 0.02, z0], [x1, ys, z1], [x0, ys, z1]];
    ring.forEach((p, i) => k.wire("#c9b48a", p, ring[(i + 1) % 4], 0.004));
    // white square painted on the floor for the free place
    k.strip(LINE, [81.1, -56.67], [82.36, -56.67], 0.05, 0.03);
    k.strip(LINE, [82.335, -56.645], [82.335, -55.5], 0.05, 0.03);
  }
  // loose totes with clamps at the corner, short side to the road
  P.stack(82.14, -59.5, 0, 3, { ...tags, along: "z", face: "-z", h: 0.22, names: ["CHR-STM", "CHR-STM", ""], fill: "parts" });
  P.stack(81.69, -59.42, 0, 2, { ...tags, along: "z", face: "-z", h: 0.22, names: ["", "CHR-GM"], fill: "parts" });

  P.kanbanPost(81.72, -55.24, "+z", { title: "KANBAN POST", sub: "COATING (HANGER, CLAMP PIPE)" });
  P.leaningPallet(81.45, -54.72, { dir: "+z" });
}
