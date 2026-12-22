// Front of the TPS building at STORE-OUTS (F4) as in นนท์'s photos (2026-12-17): window frames, frosted panes, door, signs, fans · used by editShell() of model-line-edits.mjs
//   Goes to the node "buildings" of factory.glb: near and far view share it and the BUILDINGS button hides it with the walls. The wall looks to +X, its face is x = 78.95.
//   Layers on it at least 6 mm apart: Draco rounds this node to 2 mm (128 m long, 16 bits: see build() of model-line-lod.mjs).
import { letters } from "./model-line-equip.mjs";

const [ALU, FROST, RED, WHITE, WALL, BLUE, INK, CREAM] = ["#bfc4c2", "#cdd9d5", "#b3202c", "#f4f5f2", "#f7f7f5", "#1d4f9c", "#1d1f22", "#d6d0b4"];
const TINT = "#101614aa"; // see-through: the friend's panes alone are much paler than the photos
export const SILL = 0.95; // the photos: a hand above the second tote, the friend's file had 1.30
/** z of the door posts and of the wall between door and windows */
const DOOR = [-54.01, -52.09];

export function facade(k) {
  /** box on the wall, without the back nobody sees */
  const box = (c, z0, z1, y0, y1, x1, x0 = 78.9) => {
    sheet(c, z0, z1, y0, y1, x1);
    k.quad(c, [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]);
    k.quad(c, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    k.quad(c, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    k.quad(c, [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]);
  };
  /** flat sheet that looks to the aisle */
  const sheet = (c, z0, z1, y0, y1, x) => k.quad(c, [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]]);
  const glass = (z0, z1, y0, y1) => [0, 0.012].forEach((d) => sheet(TINT, z0, z1, y0, y1, 78.965 + d));
  const write = (c, str, size, z, y, x, width) => letters(str, size, width).forEach((t) => k.tri(c, t.map(([u, v]) => [x, y + v, z - u])));
  /** frame of one row of windows: n equal panes, rails at the heights ys */
  function windows(z0, z1, n, ys) {
    const [a, b] = [ys[0], ys[ys.length - 1]];
    glass(z0, z1, a, b);
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      box(ALU, z - 0.03, z + 0.03, a, b, 79.0);
    }
    for (const y of ys) box(ALU, z0 - 0.03, z1 + 0.03, y - 0.03, y + 0.03, 79.005);
  }
  const ring = (c, y, z, r0, r1, x, n = 12) => {
    const at = (r, i) => [x, y + r * Math.sin((i * 2 * Math.PI) / n), z - r * Math.cos((i * 2 * Math.PI) / n)];
    for (let i = 0; i < n; i++) k.quad(c, [at(r0, i), at(r1, i), at(r1, i + 1), at(r0, i + 1)]);
  };
  /** round cream fan built into the glass */
  function fan(y, z) {
    ring(INK, y, z, 0, 0.17, 79.01);
    ring(CREAM, y, z, 0.13, 0.18, 79.024);
    ring(CREAM, y, z, 0, 0.05, 79.024);
    for (const a of [0.5, 2.6, 4.7]) {
      const [s, c] = [Math.sin(a), Math.cos(a)];
      k.quad(CREAM, [[0.04, -0.025], [0.14, -0.025], [0.14, 0.025], [0.04, 0.025]].map(([u, v]) => [79.017, y + u * s + v * c, z - (u * c - v * s)]));
    }
  }

  // second floor: two groups of five, white band above them
  box(WALL, -60.09, -48.41, 6.42, 6.806, 78.97);
  for (const [a, b] of [[-60.06, -54.44], [-54.06, -48.44]]) windows(a, b, 5, [4.83, 6.4]);
  fan(6.62, -59.5);

  // ground floor: three panes north of the door, five south of it, the last one closed
  windows(-51.73, -48.42, 3, [SILL, 2.24, 3.27]);
  windows(-59.86, -54.48, 5, [SILL, 2.24, 3.27]);
  for (const [a, b, top] of [[-51.7, -48.45, 1.52], [-56.6, -54.51, 1.52]]) sheet(FROST, a, b, SILL + 0.03, top, 78.985);
  sheet("#56625f", -59.83, -58.82, 2.27, 3.24, 78.985);
  fan(2.86, -59.3);
  // white posts between and beside the windows: they hide the ends of the friend's blue-grey frames
  for (const [a, b] of [[-52.05, -51.76], [-54.45, -54.05], [-48.39, -48.28], [-59.97, -59.89]]) box(WALL, a, b, 0, 3.32, 79.0);

  // door: two glass leaves, window above
  const mid = (DOOR[0] + DOOR[1]) / 2;
  glass(...DOOR, 2.24, 3.27);
  glass(...DOOR, 0.06, 2.24);
  for (const z of [DOOR[0], DOOR[1]]) box(ALU, z - 0.04, z + 0.04, 0, 3.3, 79.005);
  for (const y of [2.24, 3.27]) box(ALU, DOOR[0], DOOR[1], y - 0.04, y + 0.03, 79.0);
  box(ALU, mid - 0.02, mid + 0.02, 2.27, 3.24, 79.0);
  box(ALU, mid - 0.055, mid + 0.055, 0, 2.2, 78.995);
  box(ALU, DOOR[0], DOOR[1], 0.02, 0.08, 78.995);
  box(INK, mid - 0.004, mid + 0.004, 0.02, 2.2, 79.001); // gap between the leaves
  for (const z of [mid - 0.03, mid + 0.03]) box("#6f7573", z - 0.012, z + 0.012, 1.0, 1.28, 79.01);
  const [n0, n1] = [mid + 0.055, DOOR[1] - 0.04]; // north leaf
  sheet(FROST, n0, n1, 0.62, 1.5, 78.984);
  sheet(RED, n0, n1, 1.24, 1.295, 78.992);
  sheet(RED, DOOR[0] + 0.04, mid - 0.055, 1.24, 1.295, 78.992);

  // signs on the door
  const card = (c, z, w, y0, y1, edge) => {
    if (edge) sheet(edge, z - w / 2 - 0.008, z + w / 2 + 0.008, y0 - 0.008, y1 + 0.008, 78.993);
    sheet(c, z - w / 2, z + w / 2, y0, y1, 79.0);
  };
  const no = mid + 0.36;
  card(WHITE, no, 0.22, 1.52, 1.84);
  sheet("#d1273a", no - 0.1, no + 0.1, 1.53, 1.655, 79.006);
  write(WHITE, "ห้ามถ่ายรูป และ วีดีโอ", 0.03, no, 1.6, 79.012, 0.18);
  sheet(WHITE, no - 0.08, no + 0.08, 1.56, 1.572, 79.012); // print nobody can read = a bar
  for (const z of [no - 0.05, no + 0.05]) {
    ring(INK, 1.75, z, 0.037, 0.045, 79.006);
    sheet(INK, z - 0.024, z + 0.024, 1.733, 1.763, 79.006);
    sheet(INK, z - 0.01, z + 0.01, 1.763, 1.774, 79.006);
  }
  card(WHITE, mid + 0.15, 0.17, 1.6, 1.75, "#8fb0d6");
  sheet(BLUE, mid + 0.085, mid + 0.215, 1.722, 1.736, 79.006);
  for (const y of [1.69, 1.655, 1.625]) sheet("#9aa3ab", mid + 0.085, mid + 0.2, y, y + 0.012, 79.006);
  card(WHITE, mid + 0.27, 0.38, 1.33, 1.425, "#5a6fa8");
  write(BLUE, "ผู้ไม่มีส่วนเกี่ยวข้องห้ามเข้า", 0.042, mid + 0.27, 1.36, 79.006, 0.35);
  card("#d8bd45", mid + 0.13, 0.08, 1.12, 1.2);
  card("#8b7f6a", DOOR[0] + 0.2, 0.13, 1.17, 1.48);
  box(BLUE, mid - 0.53, mid + 0.53, 2.2, 2.35, 79.02, 79.0);
  sheet(WHITE, mid - 0.515, mid + 0.515, 2.215, 2.335, 79.026);
  write(BLUE, "CNC TURRET PUNCH PRESS", 0.07, mid, 2.242, 79.032, 0.95);
}
