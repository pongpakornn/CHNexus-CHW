// STORE MAT front (F8 coil store, north edge on the walkway south of the main aisle) · drawn from นนท์'s photo behind the 6-wheel truck (2026-12-19)
//   Plant metres of today, +X west, +Z north. The photo looks south: from east (left) to west (right) a coil on a teal stand with its "Coil" sign, coils on timber skids,
//   a rusty coil frame, the old guillotine shear (red / white post + chain in front, scrap bin under the blade, pallet of cut sheets) up to the column row at x 212.7.
//   The friend's 6 floor coils with posts and chains (x 205..210, z -21.6..-18.5, 2.5 m back from the front) go (DROP_MAT); their id FX-COIL-FLOOR-COILS-1 now holds the coils on skids.
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";

const [COIL, END, HOLE, TEAL, SKID, RUST, FRAME] = ["#b9bec2", "#a3a9ad", "#55595c", "#14a58a", "#b88a55", "#76583d", "#6f8661"];
const [SHEAR, SHEAR_DK, BLACK, RED, WHITE, SHEET, BIN] = ["#7b7258", "#4f4a3a", "#1d1f22", "#c4262c", "#f2f3f0", "#4a4f54", "#6b4a35"];
const [TAG, TAG_INK] = ["#d3302f", "#fafafa"]; // own colours: the barrier takes red / white / black parts
const FRONT = -15.95; // store line along the walkway (friend's floor line)

/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-MAT-COIL-STAND", name: "COIL ON STAND", th: "ม้วนเหล็กบนแท่นวางสีเขียว พร้อมป้าย Coil", box: [204.9, 206.4, -17.65, -16.4] },
  { id: "FX-COIL-FLOOR-COILS-1", name: "COILS ON THE FLOOR", th: "ม้วนเหล็กวางพื้นบนไม้รอง", box: [204.9, 207.95, -19.3, -16.4] },
  { id: "FX-MAT-COIL-FRAME", name: "COIL FRAME", th: "โครงเหล็กวางม้วน (สนิม)", box: [207.95, 208.9, -17.65, -16.6] },
  { id: "FX-MAT-BARRIER", name: "POST AND CHAIN", th: "เสากั้นแดงขาว + โซ่กั้น หน้าเครื่องตัด", box: [208.9, 212.4, -17.6, -15.95], not: (p) => !/^NEW_(#c4262c|#f2f3f0|#1d1f22)$/.test(p.mat) }, // only the post and the chain links
  { id: "FX-MAT-SHEET-PALLET", name: "SHEET PALLET", th: "พาเลทไม้วางแผ่นเหล็กตัด", box: [210.3, 212.35, -17.15, -15.95] },
  { id: "FX-MAT-SCRAP-BIN", name: "SCRAP BIN", th: "กระบะเศษเหล็กใต้เครื่องตัด", box: [210.2, 212.0, -18.0, -17.15] },
  { id: "FX-MAT-SHEAR", name: "SHEAR MACHINE", th: "เครื่องตัดแผ่นเหล็ก (กิโยติน)", box: [208.9, 212.5, -19.45, -17.25] },
];
/** friend's floor coils, posts, chains and their orange frame (plant-file coordinates = today's south of the cut) */
export const DROP_MAT = [{ area: "area_F8_coil_store", mat: /./, box: [204.9, 210.1, -21.7, -18.4], n: 160 }];

export function storeMat(far) {
  const k = kit();
  const P = props(k, far);
  const { axes, card, write, pallet } = P;
  const blk = (c, x0, x1, y0, y1, z0, z1, s = "FKLRT") => P.solid(c, axes(0, 0, "+z"), x0, x1, y0, y1, z0, z1, s);
  const n = far ? 10 : 20;
  /** coil standing on edge, eye along z: centre (x, y, z), radii R / r, width w */
  const coil = (x, y, z, R, r, w) => {
    const at = (i, rad, zz) => [x + rad * Math.cos((i * 2 * Math.PI) / n), y + rad * Math.sin((i * 2 * Math.PI) / n), zz];
    const [z0, z1] = [z - w / 2, z + w / 2];
    for (let i = 0; i < n; i++) {
      k.quad(COIL, [at(i, R, z1), at(i, R, z0), at(i + 1, R, z0), at(i + 1, R, z1)]);
      k.quad(HOLE, [at(i, r, z0), at(i, r, z1), at(i + 1, r, z1), at(i + 1, r, z0)]);
      for (const [zz, s] of [[z1, 1], [z0, -1]]) k.quad(END, s > 0 ? [at(i, r, zz), at(i + 1, r, zz), at(i + 1, R, zz), at(i, R, zz)] : [at(i, R, zz), at(i + 1, R, zz), at(i + 1, r, zz), at(i, r, zz)]);
    }
    if (!far) for (const u of [-0.12, 0.12]) k.quad("#8d9397", [[x + u - 0.012, y + R + 0.003, z0], [x + u + 0.012, y + R + 0.003, z0], [x + u + 0.012, y + R + 0.003, z1], [x + u - 0.012, y + R + 0.003, z1]]); // straps over the top
  };
  const skids = (x, z, R, w) => { for (const s of [-1, 1]) blk(SKID, x - R - 0.12, x + R + 0.12, 0, 0.1, z + s * (w / 2 - 0.1) - 0.05, z + s * (w / 2 - 0.1) + 0.05); };
  /** chain that sags between two points, red / white links */
  const chain = (a, b, sag = 0.12) => {
    const m = far ? 3 : 8;
    const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < m; i++) k.wire(i % 2 ? WHITE : RED, p(i / m), p((i + 1) / m), 0.008);
  };

  // ---- floor: white place lines of the coils (open to the walkway)
  const paint = (x0, x1, z0, z1) => P.flat(WHITE, axes(0, 0, "+z"), x0, x1, 0.035, z0, z1);
  paint(204.95, 207.95, -19.35, -19.28);
  for (const x of [204.95, 206.42, 207.88]) paint(x, x + 0.07, -19.35, FRONT - 0.1);
  paint(208.92, 212.45, -19.5, -19.43);

  // ---- coil on the teal stand + "Coil" sign (east end)
  {
    const [x, z, R] = [205.65, -17.1, 0.6];
    for (const s of [-1, 1]) blk(TEAL, x + s * 0.42 - 0.04, x + s * 0.42 + 0.04, 0, 0.1, z - 0.48, z + 0.48); // floor rails
    for (const s of [-1, 1]) blk(TEAL, x - 0.5, x + 0.5, 0.1, 0.2, z + s * 0.3 - 0.04, z + s * 0.3 + 0.04); // cradle bars
    blk(TEAL, x - 0.55, x + 0.05, 0, 0.06, z + 0.48, z + 0.56); // front foot of the sign
    for (const u of [-0.55, -0.02]) blk(TEAL, x + u - 0.03, x + u + 0.03, 0, 1.02, z + 0.5, z + 0.55);
    coil(x, 0.2 + R, z, R, 0.24, 0.72);
    const m = axes(x - 0.27, z + 0.555, "+z");
    card(TEAL, m, -0.33, 0.33, 0.6, 1.08, 0);
    card("#e9f3e3", m, -0.3, 0.3, 0.63, 1.05, 0.004);
    if (!far) {
      card("#f4c430", m, -0.28, 0.28, 0.96, 1.03, 0.006);
      write(RED, m, "Coil", 0.05, 0, 0.975, 0.008, 0.25);
      for (const u of [-0.15, 0.06]) card(COIL, m, u - 0.08, u + 0.08, 0.72, 0.9, 0.006);
      card("#2f9a4e", m, -0.28, 0.28, 0.65, 0.69, 0.006);
    }
  }
  // ---- coils on timber skids: one beside it, two in the second row
  for (const [x, z, R, w] of [[207.15, -17.15, 0.64, 0.95], [205.65, -18.55, 0.6, 0.85], [207.15, -18.6, 0.62, 0.9]]) {
    skids(x, z, R, w);
    coil(x, 0.1 + R, z, R, 0.26, w);
  }

  // ---- rusty coil frame (faded green steel)
  {
    const [x0, x1, z0, z1] = [208.0, 208.85, -17.6, -16.7];
    for (const x of [x0, x1 - 0.06]) for (const z of [z0, z1 - 0.06]) blk(RUST, x, x + 0.06, 0, 1.58, z, z + 0.06);
    for (const y of [0.06, 0.32, 0.75, 1.0, 1.52]) {
      for (const z of [z0, z1 - 0.05]) blk(y === 0.75 ? RUST : FRAME, x0 + 0.06, x1 - 0.06, y, y + 0.06, z, z + 0.05);
      if (y !== 0.32) for (const x of [x0, x1 - 0.05]) blk(FRAME, x, x + 0.05, y, y + 0.06, z0 + 0.06, z1 - 0.06);
    }
  }

  // ---- old guillotine shear: two end housings, bed with holes, blade beam with gussets, hold-down rod, red tags
  {
    const [xa, xb, zf, zb] = [208.95, 212.4, -17.5, -19.35];
    for (const [x0, x1] of [[xa, xa + 0.36], [xb - 0.36, xb]]) {
      blk(SHEAR, x0, x1, 0.32, 1.95, zb, zf + 0.2);
      blk(BLACK, x0 - 0.02, x1 + 0.02, 0, 0.32, zb - 0.02, zf); // foot block
    }
    blk(SHEAR_DK, xa, xb, 0, 0.06, zb, zf + 0.25, "FKLRT");
    blk(SHEAR, xa + 0.36, xb - 0.36, 0.3, 0.95, -19.1, -17.98); // bed
    blk(SHEAR_DK, xa + 0.36, xb - 0.36, 0.95, 1.02, -18.05, -17.72); // table lip
    blk(SHEAR, xa + 0.36, xb - 0.36, 1.08, 1.72, -18.55, -18.1); // blade beam
    blk(SHEAR_DK, xa + 0.36, xb - 0.36, 1.02, 1.08, -18.2, -18.08); // blade
    blk(SHEAR, xa, xb, 1.72, 1.82, -18.75, -18.35); // top bar over both housings
    blk("#8a8270", xa - 0.05, xb + 0.05, 1.5, 1.55, -17.68, -17.62, "FKT"); // hold-down rod in front
    const f = axes(0, 0, "+z");
    for (let x = xa + 0.7; x < xb - 0.5; x += 0.72) P.face(SHEAR_DK, f, [[x - 0.25, 1.08, -18.095], [x + 0.25, 1.08, -18.095], [x, 1.62, -18.095]]); // gussets
    if (!far) {
      for (let x = xa + 0.7; x < xb - 0.5; x += 0.55) for (const y of [0.52, 0.72]) card("#2a2722", axes(x, -17.975, "+z"), -0.04, 0.04, y, y + 0.06, 0.002); // bolt holes of the bed
      for (const [x, y] of [[210.35, 1.38], [212.22, 1.2]]) {
        const m = axes(x, x > 212 ? zf + 0.205 : -18.095, "+z");
        card(TAG, m, -0.14, 0.14, y, y + 0.17, 0.004);
        write(TAG_INK, m, "ระวัง!", 0.04, 0, y + 0.1, 0.007, 0.24);
        write(TAG_INK, m, "อันตราย", 0.03, 0, y + 0.03, 0.007, 0.24);
      }
    }
  }
  // ---- rusty scrap bin under the blade, on two runners
  {
    const [x0, x1, z0, z1] = [210.3, 211.95, -17.95, -17.22];
    for (const z of [z0 + 0.08, z1 - 0.08]) blk(BLACK, x0, x1, 0, 0.12, z - 0.04, z + 0.04);
    blk(BIN, x0, x1, 0.12, 0.9, z0, z1, "FKLR");
    blk("#3a2a20", x0 + 0.03, x1 - 0.03, 0.3, 0.32, z0 + 0.03, z1 - 0.03, "T");
    blk("#5a3d2b", x0 - 0.02, x1 + 0.02, 0.86, 0.92, z1 - 0.03, z1 + 0.02); // rim
  }
  // ---- pallet of cut sheets at the walkway
  {
    const top = pallet(211.3, -16.62, { kind: "wood", w: 1.9, d: 1.0 });
    blk(SHEET, 210.48, 212.12, top, top + 0.03, -17.04, -16.22);
    blk("#5a6066", 210.55, 211.95, top + 0.03, top + 0.05, -17.0, -16.28);
  }
  // ---- red / white post on its black foot, chains to the shear and round the pallet
  {
    const [x, z, nn] = [209.75, -16.4, far ? 6 : 10];
    const at = (i, r, y) => [x + r * Math.cos((i * 2 * Math.PI) / nn), y, z + r * Math.sin((i * 2 * Math.PI) / nn)];
    for (let i = 0; i < nn; i++) {
      k.quad(BLACK, [at(i, 0.2, 0.0), at(i, 0.2, 0.05), at(i + 1, 0.2, 0.05), at(i + 1, 0.2, 0.0)]);
      k.tri(BLACK, [at(i, 0.2, 0.05), [x, 0.09, z], at(i + 1, 0.2, 0.05)]);
      for (let j = 0; j < 4; j++) k.quad(j % 2 ? WHITE : RED, [at(i, 0.055, 0.08 + j * 0.23), at(i, 0.055, 0.08 + (j + 1) * 0.23), at(i + 1, 0.055, 0.08 + (j + 1) * 0.23), at(i + 1, 0.055, 0.08 + j * 0.23)]);
    }
    chain([209.2, 0.95, -17.28], [x, 0.95, z]);
    chain([x, 0.95, z], [210.45, 0.32, -16.08], 0.06);
    chain([210.45, 0.32, -16.08], [212.3, 0.32, -16.08], 0.04);
  }
  return k.out("area_F8_coil_store", true);
}
