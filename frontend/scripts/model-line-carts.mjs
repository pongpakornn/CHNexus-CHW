// Tugger train tools of the MODEL LINE toolbox (นนท์'s photo 157, 2026-12-20): green / black electric tow tractor "No.2" with an orange beacon,
//   seat + backrest, steering tiller, and blue steel cage carts (flat deck on castors, cages at both ends, A-frame tow bar + hitch). Carts are EMPTY:
//   boxes are dropped on the decks in the editor (meta decks). Parts in the format of model-line-equip.mjs ({ colour: [box [x0, y0, z0, x1, y1, z1] |
//   face [[x, y, z] x 3..n]] }), metres, Y up, front of the train = +Z, origin = middle of the floor print. Every face points outward (drawn single-sided).
//   cartTools() = rows for TOOLS of model-line-equip.mjs: [file, name, th, parts, stack, meta]. All carts have the same deck height CART.deck;
//   CART_DECKS(file) = the deck rectangles [x0, z0, x1, z1] of a row (tool axes), for an editor that only snaps boxes onto the carts.
import { letters } from "./model-line-equip.mjs";
import { props } from "./model-line-props.mjs";

const [GREEN, GREEN_DK, BLACK, SEAT, GREY, STEEL, TYRE, HUB] = ["#1f9a55", "#167a43", "#1e2023", "#2a2d31", "#3b3f44", "#6d7478", "#1a1b1d", "#8e9499"];
const [BLUE, BLUE_DK, DECK, ORANGE, LAMP, RED, WHITE] = ["#2463b5", "#174a8c", "#7d7a73", "#f08a1c", "#f4f1d6", "#c8312b", "#f2f3f0"];
/** cart sizes: deck long (z) x wide (x), deck top, cage height above the floor, tow bar reach in front of the deck */
export const CART = { long: 1.2, wide: 0.8, deck: 0.32, cage: 1.25, bar: 0.42 };
const TUG = { long: 1.45, wide: 0.8 };

function collect() {
  const parts = {};
  const add = (c, list) => (parts[c] ??= []).push(list);
  return { parts, quad: add, tri: add, box: (c, x0, x1, y0, y1, z0, z1) => add(c, [x0, y0, z0, x1, y1, z1]) };
}

/** wheel across x at (x, y, z): radius r, width w, n sides · tread + both caps, all outward */
function wheel(k, x, y, z, r, w, n = 12, col = TYRE) {
  const at = (i, u) => [x + u, y + r * Math.sin((i * 2 * Math.PI) / n), z + r * Math.cos((i * 2 * Math.PI) / n)];
  for (let i = 0; i < n; i++) k.quad(col, [at(i, -w / 2), at(i, w / 2), at(i + 1, w / 2), at(i + 1, -w / 2)]);
  for (const u of [-w / 2, w / 2]) k.quad(col, Array.from({ length: n }, (_, i) => at(u > 0 ? n - i : i, u)));
  for (const s of [-1, 1]) k.box(HUB, s > 0 ? x + w / 2 : x - w / 2 - 0.004, s > 0 ? x + w / 2 + 0.004 : x - w / 2, y - r * 0.4, y + r * 0.4, z - r * 0.4, z + r * 0.4);
}

/** electric tow tractor, rear at z0, front at z0 + 1.45 · returns the hitch point z (behind the rear) */
export function tugger(k, z0 = 0) {
  const P = props(k, false);
  const [a, z1] = [TUG.wide / 2, z0 + TUG.long];
  // front body: black skirt, green hood, dark top, headlight, "No.2" on the skirt
  k.box(BLACK, -a, a, 0.07, 0.33, z0 + 0.8, z1);
  k.box(GREEN, -a, a, 0.33, 0.86, z0 + 0.82, z1 - 0.01);
  k.box(GREEN_DK, -a + 0.02, a - 0.02, 0.86, 0.9, z0 + 0.84, z1 - 0.03);
  k.box(GREY, -a + 0.04, a - 0.04, 0.9, 0.92, z0 + 0.86, z1 - 0.06);
  k.box(BLACK, -0.075, 0.075, 0.68, 0.8, z1 - 0.01, z1 + 0.01);
  k.box(LAMP, -0.055, 0.055, 0.7, 0.78, z1 + 0.01, z1 + 0.018);
  for (const t of letters("No.2", 0.11, 0.36)) k.tri(WHITE, t.map(([u, v]) => [u, 0.15 + v, z1 + 0.002]));
  for (const s of [-1, 1]) k.box(BLACK, s > 0 ? a : -a - 0.006, s > 0 ? a + 0.006 : -a, 0.45, 0.75, z0 + 0.95, z1 - 0.12); // dark side panels
  // operator step between the body and the seat unit
  k.box(GREY, -a + 0.03, a - 0.03, 0.07, 0.16, z0 + 0.3, z0 + 0.8);
  // seat unit at the rear: housing, cushion, tall backrest, beacon pole
  k.box(BLACK, -a, a, 0.07, 0.6, z0, z0 + 0.3);
  k.box(SEAT, -0.24, 0.24, 0.6, 0.68, z0 + 0.05, z0 + 0.36);
  k.box(SEAT, -0.24, 0.24, 0.68, 1.12, z0 + 0.01, z0 + 0.09);
  P.pipe([0.3, 0.6, z0 + 0.04], [0.3, 1.56, z0 + 0.04], 0.016, BLACK);
  k.box(BLACK, 0.255, 0.345, 1.56, 1.59, z0, z0 + 0.08);
  k.box(ORANGE, 0.265, 0.335, 1.59, 1.69, z0 + 0.005, z0 + 0.075);
  // steering tiller from the back of the hood, handle bar with red grip box
  P.pipe([0, 0.92, z0 + 0.95], [0, 1.14, z0 + 0.84], 0.028, BLACK);
  P.pipe([-0.17, 1.16, z0 + 0.82], [0.17, 1.16, z0 + 0.82], 0.02, BLACK);
  k.box(RED, -0.06, 0.06, 1.13, 1.2, z0 + 0.78, z0 + 0.86);
  // wheels: big pair under the hood, small pair under the seat
  for (const s of [-1, 1]) wheel(k, s * (a - 0.06), 0.13, z0 + 1.18, 0.13, 0.1);
  for (const s of [-1, 1]) wheel(k, s * (a - 0.06), 0.1, z0 + 0.15, 0.1, 0.08);
  // tow hitch
  k.box(STEEL, -0.06, 0.06, 0.2, 0.26, z0 - 0.12, z0);
  k.box(BLACK, -0.018, 0.018, 0.16, 0.3, z0 - 0.09, z0 - 0.055);
  return z0 - 0.09;
}

/** swivel castor under (x, z): plate, fork, wheel · top of the plate at 0.22 */
function castor(k, x, z) {
  k.box(BLUE_DK, x - 0.05, x + 0.05, 0.2, 0.22, z - 0.05, z + 0.05);
  k.box(STEEL, x - 0.02, x + 0.02, 0.17, 0.2, z - 0.02, z + 0.02);
  for (const s of [-1, 1]) k.box(STEEL, x + s * 0.03 - 0.004, x + s * 0.03 + 0.004, 0.08, 0.17, z - 0.015, z + 0.015);
  wheel(k, x, 0.08, z + 0.02, 0.08, 0.045);
}

/** blue cage cart, middle of the deck at zc · returns { front: end of the tow bar, hitch: hitch point behind } */
export function cageCart(k, zc = 0) {
  const P = props(k, false);
  const [a, b, d, t] = [CART.wide / 2, CART.long / 2, CART.deck, 0.04];
  // frame channels + deck plate
  for (const s of [-1, 1]) k.box(BLUE, s > 0 ? a - t : -a, s > 0 ? a : -a + t, d - 0.08, d - 0.015, zc - b, zc + b);
  for (const s of [-1, 1]) k.box(BLUE, -a + t, a - t, d - 0.08, d - 0.015, s > 0 ? zc + b - t : zc - b, s > 0 ? zc + b : zc - b + t);
  k.box(BLUE, -a + t, a - t, d - 0.07, d - 0.025, zc - 0.02, zc + 0.02);
  k.box(DECK, -a, a, d - 0.015, d, zc - b, zc + b);
  for (const x of [-a + 0.08, a - 0.08]) for (const z of [zc - b + 0.1, zc + b - 0.1]) { k.box(BLUE, x - 0.025, x + 0.025, 0.22, d - 0.08, z - 0.025, z + 0.025); castor(k, x, z); }
  // end cages: corner posts, top + middle rail, three bars
  for (const s of [-1, 1]) {
    const [z0, z1] = s > 0 ? [zc + b - t, zc + b] : [zc - b, zc - b + t];
    for (const x of [-a, a - t]) k.box(BLUE, x, x + t, d, CART.cage, z0, z1);
    for (const y of [0.78, CART.cage - 0.04]) k.box(BLUE, -a + t, a - t, y, y + 0.04, z0 + 0.005, z1 - 0.005);
    for (const x of [-0.2, 0, 0.2]) k.box(BLUE, x - 0.012, x + 0.012, d, CART.cage - 0.04, z0 + 0.01, z1 - 0.01);
  }
  // A-frame tow bar to the front with an eye, hitch behind
  const f = zc + b + CART.bar;
  for (const s of [-1, 1]) P.pipe([s * 0.22, d - 0.05, zc + b], [s * 0.02, 0.25, f - 0.06], 0.018, BLUE_DK);
  k.box(STEEL, -0.04, 0.04, 0.23, 0.27, f - 0.08, f);
  k.box(STEEL, -0.06, 0.06, d - 0.07, d - 0.03, zc - b - 0.1, zc - b);
  return { front: f, hitch: zc - b - 0.07 };
}

/** tractor + `n` carts in a line (n = 0: tractor only) · centred on the floor print */
export function tuggerTrain(n) {
  const k = collect();
  let hitch = n < 0 ? 0 : tugger(k, 0);
  const decks = [];
  for (let i = 0; i < Math.abs(n); i++) {
    const zc = hitch - CART.bar - CART.long / 2 - 0.01; // tow bar eye on the hitch in front
    decks.push(zc);
    hitch = cageCart(k, zc).hitch;
  }
  return centre(k.parts, decks);
}

/** move the parts so the middle of the floor print is at x = z = 0 · deck rectangles moved along */
function centre(parts, decks) {
  const e = [1e9, -1e9, 1e9, -1e9];
  const each = (f) => { for (const list of Object.values(parts)) for (const p of list) if (Array.isArray(p[0])) p.forEach((q) => f(q, 0)); else { f(p, 0); f(p, 3); } };
  each((p, o) => { e[0] = Math.min(e[0], p[o]); e[1] = Math.max(e[1], p[o]); e[2] = Math.min(e[2], p[o + 2]); e[3] = Math.max(e[3], p[o + 2]); });
  const [dx, dz] = [(e[0] + e[1]) / 2, (e[2] + e[3]) / 2];
  each((p, o) => { p[o] -= dx; p[o + 2] -= dz; });
  const [a, b] = [CART.wide / 2, CART.long / 2];
  return { parts, decks: decks.map((z) => [-a - dx, z - b - dz, a - dx, z + b - dz].map((v) => Math.round(v * 1000) / 1000)) };
}

const ROWS = [
  ["EQ_Tugger1.glb", "TUGGER 1 CART", "รถลากไฟฟ้า + รถเข็นกรงเหล็กน้ำเงิน 1 คัน (เปล่า) วางกล่องบนรถเข็นได้", 1],
  ["EQ_Tugger2.glb", "TUGGER 2 CARTS", "รถลากไฟฟ้า + รถเข็นกรงเหล็กน้ำเงิน 2 คัน (เปล่า) วางกล่องบนรถเข็นได้", 2],
  ["EQ_Cart.glb", "CART", "รถเข็นกรงเหล็กน้ำเงิน 1 คัน (เปล่า) วางกล่องได้ ต่อพ่วงรถลากได้", -1],
];
/** deck rectangles [x0, z0, x1, z1] per tool file (same deck height CART.deck everywhere) */
export const CART_DECKS = Object.fromEntries(ROWS.map(([f, , , n]) => [f, tuggerTrain(n).decks]));

/** rows for TOOLS of model-line-equip.mjs: [file, name, th, parts, stack, meta] */
export function cartTools() {
  return ROWS.map(([file, name, th, n]) => [file, name, th, tuggerTrain(n).parts, undefined, { kind: "rack", decks: [CART.deck] }]);
}

// self-check: node scripts/model-line-carts.mjs -> tris + size per row, deck inside the print, no box drawn on a cart
if (process.argv[1]?.endsWith("model-line-carts.mjs")) {
  for (const [file, name, , parts] of cartTools()) {
    let tris = 0;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const list of Object.values(parts)) for (const p of list) {
      const pts = Array.isArray(p[0]) ? p : [p.slice(0, 3), p.slice(3)];
      tris += Array.isArray(p[0]) ? p.length - 2 : 12;
      for (const q of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
    }
    if (Math.abs(lo[0] + hi[0]) > 0.002 || Math.abs(lo[2] + hi[2]) > 0.002 || Math.abs(lo[1]) > 0.001) throw new Error(`${file}: origin must be the middle of the floor print`);
    if (CART_DECKS[file].some(([, z0, , z1]) => z0 < lo[2] || z1 > hi[2])) throw new Error(`${file}: deck outside the print`);
    console.log(`${file} ${name}: ${tris} tris, ${(hi[0] - lo[0]).toFixed(2)} x ${(hi[2] - lo[2]).toFixed(2)} x ${hi[1].toFixed(2)} m, decks ${JSON.stringify(CART_DECKS[file])}`);
  }
}
