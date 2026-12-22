// Floor between the fences of ZONE K and ZONE M (F6), drawn from นนท์'s photos and videos (2026-12-17): NBT pallets, tote pallet, NC / NG carts, plate slide, tool cart · used by model-line-edits.mjs; its things are also used by model-line-zonek.mjs (the final check station stands there)
//   x 143.6..147.4, z -25.6..-16.5 · the strip x 147.4..148.5 stays free to walk · one sees it from the aisle: left = low x.
import { kit } from "./model-line-edits.mjs";
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";

const [STEEL, DARK, BLACK, WRAP, METAL, EDGE] = ["#6f777a", "#3f4548", "#1d1f22", "#eceff0", "#c4c8cc", "#8b9095"];
const [BLUE, NAVY, YELLOW, AMBER, RED, WINE, LAMP, SHOE] = ["#1c4f8f", "#143a6b", "#f3cf1d", "#e8a013", "#b3202c", "#7c1a22", "#fdfdf6", "#6b4a35"];
const [PINK, IVORY, TEAL] = ["#f0a0b0", "#efcdb6", "#14664f"];

/** what can be moved in LAYOUT (model-line-move.mjs) */
export const MOVE = [
  { id: "FX-KM-TOTE-PALLET", name: "TOTE PALLET", th: "พาเลทกล่องลูกค้า", box: [145.9, 147.3, -21.2, -19.9], kind: "pallet", maxLevels: 4, decks: [0.13] },
  { id: "FX-KM-TOTE-RACK", name: "TOTE RACK", th: "ชั้นวางกล่องดำ", box: [143.6, 144.45, -22.05, -21.25] },
  { id: "FX-KM-NBT-STACK", name: "NBT PALLET 62 + 31", th: "พาเลทเหล็ก NBT ซ้อนกัน", box: [143.85, 145.45, -25.55, -24.35], kind: "nbt" },
  { id: "FX-KM-NBT-104", name: "NBT PALLET 104", th: "พาเลทเหล็ก NBT", box: [145.8, 147.4, -25.4, -24.2], kind: "nbt" },
  { id: "FX-KM-NBT-85", name: "NBT PALLET 85", th: "พาเลทเหล็ก NBT (เปล่า)", box: [145.8, 147.4, -24.05, -22.85], kind: "nbt", decks: [0.27] },
  { id: "FX-KM-NBT-67", name: "NBT PALLET 6 7", th: "พาเลทเหล็ก NBT (เปล่า)", box: [145.8, 147.4, -22.75, -21.55], kind: "nbt", decks: [0.27] },
  { id: "FX-KM-PLATE-SLIDE", name: "PLATE SLIDE", th: "รางวางจานเบรก", box: [144.75, 145.45, -21.8, -19.9], not: (p) => p.hi[1] < 0.141 },
  { id: "FX-KM-BLACK-TRAY", name: "BLACK TRAY", th: "ถาดดำใต้ราง", box: [144.8, 145.4, -20.8, -20.1], y: [0, 0.15] },
  { id: "FX-KM-CART-NG", name: "NG CART", th: "รถเข็นงาน NG", box: [143.6, 144.45, -21.15, -20.42] },
  { id: "FX-KM-CART-NC", name: "NC CART", th: "รถเข็นงาน NC", box: [143.6, 144.45, -20.44, -19.7] },
  { id: "FX-KM-TOOL-CART", name: "TOOL CART", th: "รถเข็นเครื่องมือ", box: [143.6, 144.4, -24.05, -23.2] },
];

export function zoneKM(far) {
  const k = kit();
  const P = props(k, far);
  alongFence(k, far, P);
  for (const [x, z, no, what, y] of [[146.6, -22.15, "6 7", "empty"], [146.6, -23.45, "85", "empty"], [146.6, -24.8, "104", "wrap"], [144.65, -24.95, "62", "wrap"], [144.65, -24.95, "31", "wrap", 0.74]]) nbt(k, far, P, x, z, no, what, y);
  totePallet(k, far, P, 146.6, -20.55);
  // painted places of the pallets
  for (const [z0, z1] of [[-21.45, -19.65], [-25.5, -21.45]]) k.frame("white", 145.75, 147.4, z0, z1, 0.05, 0.028);
  return k.out("area_F6_zone_km", true);
}

/** pressed back plate · dir = where its face looks ("up" = it lies flat) */
export function disc(k, far, P, x, y, z, dir, { r = 0.19, color = METAL, edge = EDGE, deep = 0.025, n = 14 } = {}) {
  const m = dir === "up" ? (u, v, w) => [x + u, y + w, z - v] : ((q) => (u, v, w) => q(u, v, w))(P.axes(x, z, dir, y));
  if (far) n = 6;
  const at = (q, i, w) => { const t = (i * 2 * Math.PI) / n; return m(q * Math.cos(t), q * Math.sin(t), w); };
  for (let i = 0; i < n; i++) {
    if (!far) k.quad(edge, [at(r, i, 0), at(r, i + 1, 0), at(r, i + 1, deep), at(r, i, deep)]);
    if (far) k.tri(color, [m(0, 0, deep), at(r, i, deep), at(r, i + 1, deep)]);
    else {
      k.quad(color, [at(r * 0.8, i, deep * 0.5), at(r, i, deep), at(r, i + 1, deep), at(r * 0.8, i + 1, deep * 0.5)]);
      k.quad(color, [at(r * 0.28, i, deep * 0.9), at(r * 0.8, i, deep * 0.5), at(r * 0.8, i + 1, deep * 0.5), at(r * 0.28, i + 1, deep * 0.9)]);
      k.tri(BLACK, [m(0, 0, deep * 0.3), at(r * 0.28, i, deep * 0.3), at(r * 0.28, i + 1, deep * 0.3)]);
    }
  }
}

/** steel table: four legs, top, shelves at the heights `shelves` */
export function table(k, far, x0, x1, z0, z1, top, shelves, c = STEEL) {
  const t = 0.04;
  k.box(c, x0, x1, top - 0.03, top, z0, z1);
  for (const x of [x0, x1 - t]) for (const z of [z0, z1 - t]) k.box(c, x, x + t, 0, top - 0.03, z, z + t);
  for (const y of shelves) k.box(far ? c : "#7d8588", x0 + 0.01, x1 - 0.01, y - 0.025, y, z0 + 0.01, z1 - 0.01);
}
/** lamp bar along x, light side down */
export function lamp(k, far, x0, x1, y, z) {
  k.box("#9aa1a4", x0, x1, y, y + 0.05, z - 0.07, z + 0.07);
  if (!far) k.box(LAMP, x0 + 0.02, x1 - 0.02, y - 0.045, y - 0.003, z - 0.04, z + 0.04);
}
/** square factory fan in a frame, leaning by `lean` · (x, y, z) = its middle, dir = where it blows */
export function fan(k, far, P, x, y, z, dir, r, lean, frame = DARK) {
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  const q = P.axes(x, z, dir, y);
  const m = (u, v, w) => q(u, v * c - w * s, w * c + v * s);
  const R = r * 1.12;
  if (far) {
    P.solid(frame, m, -R, R, -R, R, -0.12, 0.12, "LRTD");
    return P.solid(BLACK, m, -R, R, -R, R, -0.12, 0.12, "FK");
  }
  for (const [a, b, e, f] of [[-R, R, R - 0.05, R], [-R, R, -R, -R + 0.05], [-R, -R + 0.05, -R + 0.05, R - 0.05], [R - 0.05, R, -R + 0.05, R - 0.05]]) P.solid(frame, m, a, b, e, f, -0.12, 0.12);
  const n = 16;
  const at = (t, i, w) => m(t * Math.cos((i * 2 * Math.PI) / n), t * Math.sin((i * 2 * Math.PI) / n), w);
  for (let i = 0; i < n; i++) k.quad(BLACK, [at(r, i, -0.1), at(r, i + 1, -0.1), at(r, i + 1, 0.1), at(r, i, 0.1)]);
  for (let i = 0; i < 5; i++) k.quad("#2b2e31", [at(r * 0.2, i * 3.2, 0.03), at(r * 0.9, i * 3.2 - 0.6, 0.04), at(r * 0.92, i * 3.2 + 1.1, -0.04), at(r * 0.2, i * 3.2 + 1.4, -0.03)]);
  for (const w of [0.115, -0.115]) {
    for (const t of [0.35, 0.65, 0.95]) for (let i = 0; i < n; i++) k.wire("#5b6165", at(r * t, i, w), at(r * t, i + 1, w), 0.004);
    for (let i = 0; i < 8; i++) k.wire("#5b6165", at(r * 0.12, i * 2, w), at(r, i * 2, w), 0.004);
  }
  P.solid(DARK, m, -r * 0.16, r * 0.16, -r * 0.16, r * 0.16, -0.2, 0.06);
}

/** open tray: outside walls, inside floor */
export function tray(k, far, x, y, z, w, d, h, c, fill = null) {
  const [x0, x1, z0, z1, t] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.015];
  if (far) return k.box(c, x0, x1, y, y + h, z0, z1);
  k.box(c, x0, x1, y, y + 0.02, z0, z1);
  for (const [a, b, e, f] of [[x0, x1, z0, z0 + t], [x0, x1, z1 - t, z1], [x0, x0 + t, z0 + t, z1 - t], [x1 - t, x1, z0 + t, z1 - t]]) k.box(c, a, b, y + 0.02, y + h, e, f);
  if (fill) k.box(fill, x0 + t, x1 - t, y + 0.02, y + h * 0.75, z0 + t, z1 - t);
}
/** full white sack, crumpled at the top */
export function bag(k, far, x, z, r, h) {
  const n = far ? 4 : 9;
  const rings = [[1, 0], [1.12, h * 0.3], [0.95, h * 0.7], [0.6, h * 0.88], [0.8, h]];
  const at = ([s, y], i, j) => { const t = (i * 2 * Math.PI) / n; const q = r * s * (1 + 0.12 * Math.sin(i * 2.7 + j * 1.9)); return [x + q * Math.cos(t), y + (j === 4 ? 0.05 * Math.sin(i * 3.1) : 0), z + q * Math.sin(t)]; };
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) k.quad((i + j) % 3 ? WRAP : "#d3d8da", [at(rings[j - 1], i, j - 1), at(rings[j - 1], (i + 1) % n, j - 1), at(rings[j], (i + 1) % n, j), at(rings[j], i, j)]);
  for (let i = 1; i < n - 1; i++) k.tri("#c9ced0", [at(rings[3], 0, 3), at(rings[3], i, 3), at(rings[3], i + 1, 3)]);
}

/** along the fence of ZONE K, NC / NG carts, tote rack, slide with plates, tool cart */
function alongFence(k, far, P) {
  for (const [z, c, name] of [[-20.1, AMBER, "NC"], [-20.78, WINE, "NG"]]) {
    const [x0, x1, z0, z1] = [143.68, 144.36, z - 0.3, z + 0.3];
    for (const [a, b, e, f] of [[x0, x1, z0, z0 + 0.02], [x0, x1, z1 - 0.02, z1], [x0, x0 + 0.02, z0, z1], [x1 - 0.02, x1, z0, z1]]) k.box(c, a, b, 0.24, 0.82, e, f);
    k.box(c, x0, x1, 0.14, 0.24, z0, z1);
    if (far) continue;
    k.box("#3a2a12", x0 + 0.02, x1 - 0.02, 0.5, 0.52, z0 + 0.02, z1 - 0.02);
    for (const x of [x0 + 0.08, x1 - 0.08]) for (const q of [z0 + 0.08, z1 - 0.08]) wheel(k, x, q, 0.065);
    k.box(YELLOW, x1, x1 + 0.005, 0.6, 0.71, z - 0.1, z + 0.1);
    for (const t of letters(name, 0.06)) k.tri(BLACK, t.map(([u, v]) => [x1 + 0.009, 0.627 + v, z - u]));
  }
  // cream pipe rack with black totes
  const [r0, r1, s0, s1] = [143.68, 144.38, -21.95, -21.35];
  for (const x of [r0, r1]) for (const z of [s0, s1]) P.pipe([x, 0, z], [x, 0.62, z]);
  for (const y of far ? [0.58] : [0.16, 0.58]) {
    for (const z of [s0, s1]) P.pipe([r0, y, z], [r1, y, z]);
    for (const x of [r0, r1]) P.pipe([x, y, s0], [x, y, s1]);
  }
  P.stack((r0 + r1) / 2, (s0 + s1) / 2, 0.61, 7, { h: 0.14, w: 0.6, d: 0.42, face: "+x", along: "z", names: ["CHR-STM", "CHR-TGT", "", "CHR-TMAP", "CHR-STM", "CHR-STM", "CHR-STM"] });
  // slide of cream pipes with finished plates, black tray below it
  const [g0, g1, h0, h1] = [144.85, 145.33, -21.7, -20.0];
  for (const x of [g0, g1]) {
    for (const [z, y] of [[h0, 0.98], [h1, 0.84]]) { P.pipe([x, 0, z], [x, y + 0.06, z]); P.joint(x, y, z); P.joint(x, 0.2, z); }
    if (!far) P.pipe([x, 0.98, h0], [x, 0.84, h1]);
    P.pipe([x, 1.04, h0], [x, 0.9, h1]);
    if (!far) P.pipe([x, 0.2, h0], [x, 0.2, h1]);
  }
  if (!far) for (const z of [h0, h1]) P.pipe([g0, 0.2, z], [g1, 0.2, z]);
  const n = far ? 1 : 26;
  for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + (far ? 1 : 0.55)) / n]; const at = (t, x) => [x, 0.97 - 0.14 * t, h0 + (h1 - h0) * t]; k.quad("#aeb3b5", [at(a, g0), at(b, g0), at(b, g1), at(a, g1)]); }
  for (const t of [0.35, 0.6, 0.86]) disc(k, far, P, (g0 + g1) / 2, 0.985 - 0.14 * t, h0 + (h1 - h0) * t, "up", { r: 0.185 });
  tray(k, far, 145.1, 0.005, -20.45, 0.4, 0.55, 0.13, BLACK, "#2d6fc0");
  // red tool cart with the yellow drawer table
  const [c0, c1, d0, d1] = [143.72, 144.3, -23.95, -23.3];
  k.box("#b99a6b", c0 - 0.02, c1 + 0.02, 0.86, 0.885, d0 - 0.02, d1 + 0.02);
  k.box(YELLOW, c0, c1, 0.72, 0.86, d0, d1);
  k.box(RED, c0 + 0.03, c1 - 0.03, 0.14, 0.46, d0 + 0.03, d1 - 0.03);
  for (const a of [c0 + 0.01, c1 - 0.04]) for (const b of [d0 + 0.01, d1 - 0.04]) k.box(DARK, a, a + 0.03, 0, 0.72, b, b + 0.03);
}
export const wheel = (k, x, z, r) => {
  const n = 8;
  const at = (i, s) => [x + r * Math.cos((i * 2 * Math.PI) / n), r + r * Math.sin((i * 2 * Math.PI) / n), z + s * 0.018];
  for (let i = 0; i < n; i++) k.quad(BLACK, [at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)]);
  for (const s of [-1, 1]) for (let i = 1; i < n - 1; i++) k.tri("#4a4e52", [at(0, s), at(i, s), at(i + 1, s)]);
};

/** blue steel pallet "NBT 4x4", 1.36 x 0.98, name to the aisle · what = wrap (full, under white foil) | discs (open foil, rows of rings look over the rim) | empty */
export function nbt(k, far, P, x, z, no, what, y = 0) {
  const [x0, x1, z0, z1] = [x - 0.68, x + 0.68, z - 0.49, z + 0.49];
  const [deck, high] = [y + 0.27, y + 0.66];
  if (far) {
    k.box(BLUE, x0 + 0.005, x1 - 0.005, y + 0.06, high, z0 + 0.005, z1 - 0.005);
    if (what === "wrap") k.box(WRAP, x0 + 0.06, x1 - 0.06, high, high + 0.07, z0 + 0.06, z1 - 0.06);
    else k.quad("#5a4337", [[x0 + 0.05, high + 0.01, z0 + 0.05], [x0 + 0.05, high + 0.01, z1 - 0.05], [x1 - 0.05, high + 0.01, z1 - 0.05], [x1 - 0.05, high + 0.01, z0 + 0.05]]);
    if (what === "discs") for (const dx of [-0.43, 0, 0.43]) k.box(METAL, x + dx - 0.17, x + dx + 0.17, high, high + 0.28, z0 + 0.12, z1 - 0.1);
    return;
  }
  for (const a of [x0, x1 - 0.05]) for (const b of [z0, z1 - 0.05]) {
    k.box(NAVY, a, a + 0.05, y + 0.05, high + 0.09, b, b + 0.05);
    k.box(SHOE, a - 0.02, a + 0.07, y, y + 0.06, b - 0.02, b + 0.07);
  }
  k.box(what === "empty" ? "#5a4337" : NAVY, x0 + 0.02, x1 - 0.02, deck - 0.05, deck, z0 + 0.02, z1 - 0.02);
  k.box(BLUE, x0 + 0.05, x1 - 0.05, deck - 0.07, high, z1 - 0.035, z1 - 0.005);
  k.box(BLUE, x0 + 0.05, x1 - 0.05, deck - 0.07, high + (what === "empty" ? 0.06 : 0), z0 + 0.005, z0 + 0.035);
  for (const a of [x0 + 0.005, x1 - 0.035]) {
    if (what === "empty") for (const b of [deck + 0.08, deck + 0.2, deck + 0.32]) k.box(BLUE, a, a + 0.03, b, b + 0.05, z0 + 0.05, z1 - 0.05);
    else k.box(BLUE, a, a + 0.03, deck - 0.07, high, z0 + 0.05, z1 - 0.05);
  }
  for (const a of [x - 0.2, x + 0.17]) k.box(NAVY, a, a + 0.03, y + 0.08, deck - 0.07, z1 - 0.06, z1 - 0.03); // fork guides
  if (no) {
    for (const [str, size, v] of [["NBT", 0.085, 0.27], ["4x4", 0.07, 0.15], [`No.${no}`, 0.08, 0.02]]) for (const t of letters(str, size)) k.tri("#d7dde2", t.map(([u, w]) => [x - 0.42 + u, deck - 0.04 + v + w, z1 + 0.003]));
    for (const [a, w] of [[x - 0.22, 0.09], [x + 0.44, 0.14]]) k.box("#e9e6d2", a, a + w, high - 0.1, high - 0.03, z1 - 0.005, z1 + 0.003);
    for (const [a, b, w] of [[x - 0.05, 0.2, 0.22], [x + 0.2, 0.12, 0.3], [x + 0.02, 0.07, 0.15]]) k.box("#b9c3cc", a, a + w, deck + b, deck + b + 0.008, z1 - 0.005, z1 + 0.001); // scratches
  }
  if (what === "wrap") {
    // foil over four rows of plates: ribs across, falls over the rim at the right side
    const [n, m] = [12, 6];
    const bump = (i, j) => high + (j === 0 || j === n ? -0.02 : 0.05 + 0.03 * Math.abs(Math.sin((j * Math.PI) / 3))) + 0.008 * Math.sin(i * 2.1 + j);
    const at = (i, j) => [x0 + 0.04 + ((x1 - x0 - 0.08) * i) / m, bump(i, j), z0 + 0.04 + ((z1 - z0 - 0.08) * j) / n];
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) k.quad((i + j) % 2 ? WRAP : "#e2e6e8", [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]);
    for (const s of [0, m]) for (let j = 0; j < n; j++) {
      const [a, b] = [at(s, j), at(s, j + 1)];
      const out = (p) => [p[0] + (s ? 0.06 : -0.06), deck - 0.06 + 0.03 * Math.sin(p[2] * 17), p[2]];
      k.quad(j % 3 ? WRAP : "#d9dee0", [a, b, out(b), out(a)]);
    }
  }
  if (what !== "discs") return;
  // crumpled foil hanging over the rim, three rows of standing plates
  const n = 18;
  for (const s of [z1 + 0.012, z0 - 0.012]) for (let i = 0; i < n; i++) {
    const at = (j, low) => [x0 + ((x1 - x0) * j) / n, low ? high - 0.1 + 0.03 * Math.sin(j * 2.3) : high + 0.1 + 0.03 * Math.sin(j * 1.7), s + 0.012 * (j % 2)];
    k.quad(i % 3 ? "#dfe5e7ff" : "#f2f5f6ff", [at(i, 1), at(i + 1, 1), at(i + 1, 0), at(i, 0)]);
  }
  for (const dx of [-0.43, 0, 0.43]) for (let i = 0; i < 9; i++) disc(k, far, P, x + dx, deck + 0.36, z0 + 0.12 + i * 0.085, "+z", { r: 0.195, n: 12, deep: 0.035 });
}

/** wooden pallet with two columns of pink / white / green totes of the customer, foil around the upper half */
function totePallet(k, far, P, x, z) {
  const y = P.pallet(x, z, { w: 1.2, d: 1.1, kind: "wood" });
  const [A, B, H] = [[TEAL, TEAL, IVORY, PINK, TEAL, PINK, IVORY], [IVORY, IVORY, IVORY, IVORY, IVORY, PINK, IVORY], 0.205];
  for (const [cx, w, rows] of [[x - 0.21, 0.66, A], [x + 0.34, 0.42, B]])
    for (const dz of [-0.25, 0.25]) {
      rows.forEach((c, i) => {
        const [b, x0, x1, z0, z1] = [y + i * H, cx - w / 2, cx + w / 2, z + dz - 0.24, z + dz + 0.24];
        if (far) return c !== rows[i - 1] && k.box(c, x0, x1, b, y + H * (rows.findIndex((q, j) => j > i && q !== c) + 1 || rows.length + 1) - H, z0, z1);
        const last = i === rows.length - 1;
        k.box(c, x0 + 0.015, x1 - 0.015, b, b + (last ? 0.05 : H - 0.035), z0 + 0.015, z1 - 0.015);
        for (const [a, e, f, g] of [[x0, x1, z0, z0 + 0.02], [x0, x1, z1 - 0.02, z1], [x0, x0 + 0.02, z0 + 0.02, z1 - 0.02], [x1 - 0.02, x1, z0 + 0.02, z1 - 0.02]]) {
          k.box(c, a, e, b + H - 0.04, b + H - 0.004, f, g);
          if (last) k.box(c, Math.max(a, x0 + 0.015), Math.min(e, x1 - 0.015), b + 0.05, b + H - 0.04, Math.max(f, z0 + 0.015), Math.min(g, z1 - 0.015)); // the top one is open
        }
        if (dz > 0) {
          for (const u of w > 0.5 ? [-0.3, -0.14, 0.14, 0.3] : [-0.17, 0.17]) k.box(c, cx + u - 0.008, cx + u + 0.008, b, b + H - 0.04, z1 - 0.015, z1 - 0.003);
          const name = c === TEAL ? "CAP1-A" : "CHAI";
          if (i !== 2 || w < 0.5) for (const t of letters(name, 0.055, 0.22)) k.tri(c === TEAL ? "#dfe7e2" : "#33509a", t.map(([u, v]) => [cx + u, b + 0.06 + v, z1 - 0.008]));
        }
      });
    }
  if (far) return;
  const [x0, x1, z0, z1, f0, f1] = [x - 0.555, x + 0.565, z - 0.505, z + 0.505, y + 3.9 * H, y + 6 * H];
  const ring = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  ring.forEach((p, i) => { const q = ring[(i + 1) % 4]; k.quad("#e6eef2ff", [[p[0], f0, p[1]], [q[0], f0 + 0.03, q[1]], [q[0], f1 + 0.03, q[1]], [p[0], f1, p[1]]]); });
}
