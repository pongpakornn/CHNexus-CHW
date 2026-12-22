// Toolbox items that look exactly like the ones standing in the plant: cut out of the zone modules, moved to the origin · used by model-line-equip.mjs (main)
//   All of them end up single-sided for the machine materials of the engine: closed and bulging parts face outwards, flat ones get a back.
import { kit, looseParts } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";
import { zoneOut } from "./model-line-zonebc.mjs";
import { zoneKM } from "./model-line-zonekm.mjs";
import { rollers, steelBin, zoneM } from "./model-line-zonem.mjs";

/** the L of 3.6 m that stood at ZONE M first: saved layouts have it like this */
function rollerLine() {
  const k = kit();
  const { pipe } = props(k, false);
  const { disc, run } = rollers(k, false);
  run([151.97, 0.71, -20.56], [151.97, 0.68, -19.62], 0.33, { legs: [0.05, 0.95] });
  run([151.85, 1.0001, -19.56], [151.85, 0.8592, -17.74], 0.33, { legs: [0.02, 0.5, 0.97], turn: 0.5 });
  const across = (x) => [x, 0.86 - (0.04 / 0.9) * (x - 151.85), -17.35];
  run(across(151.5), across(152.92), 0.33, { turn: 0, legs: [0.02, 0.93], slats: 0.62 });
  const [x, y, z] = across(151.49);
  pipe([x, y + 0.055, z - 0.355], [x, y + 0.055, z + 0.355]);
  for (const a of [-20.28, -19.86]) disc([151.97, 0.72 + (a + 20.56) * -0.03, a], 0.19);
  return k.out("line", true);
}

/** pieces -> colour -> triangles for glb() · box = [x0, x1, z0, z1], a part goes along when it lies completely inside · not = parts to leave there · low = what stays under it is paint on the floor · at = that point becomes the origin (default: middle of the box) */
function cut(pieces, [x0, x1, z0, z1], { not = () => false, at = [(x0 + x1) / 2, (z0 + z1) / 2], low = 0.04, least = 200 } = {}) {
  const parts = {};
  let n = 0;
  for (const r of pieces) {
    const color = r.mat.name.slice(4); // NEW_#rrggbb
    for (const p of looseParts(r)) {
      if (p.lo[0] < x0 || p.hi[0] > x1 || p.lo[2] < z0 || p.hi[2] > z1 || p.hi[1] < low || not(p, color)) continue;
      if (color[0] !== "#") throw new Error(`colour ${color}`);
      const tris = [];
      for (let i = 0; i < p.idx.length; i += 3) tris.push([0, 1, 2].map((v) => [0, 1, 2].map((c) => r.pos[p.idx[i + v] * 3 + c] - [at[0], 0, at[1]][c])));
      (parts[color] ??= []).push(...facing(tris));
    }
  }
  for (const list of Object.values(parts)) n += list.length;
  if (n < least) throw new Error(`only ${n} triangles found at ${[x0, x1, z0, z1]} (the zone module changed: update model-line-tools.mjs)`);
  return parts;
}
const flip = ([a, b, c]) => [a, c, b];
/** how far every face looks away from the middle of the group (metres, minus = wound the wrong way) */
function away(tris) {
  const mid = [0, 1, 2].map((c) => tris.flat().reduce((s, v) => s + v[c], 0) / tris.length / 3);
  return tris.map(([a, b, c]) => {
    const [u, w] = [b, c].map((q) => q.map((v, i) => v - a[i]));
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    return n.reduce((s, v, i) => s + v * (a[i] - mid[i]), 0) / (Math.hypot(...n) || 1);
  });
}
/** winding of one loose part: its boxes one by one (boxes that touch are one part), thin pipes and knobs outwards, the rest from both sides */
function facing(tris) {
  const out = [];
  let rest = [];
  for (let i = 0; i < tris.length; ) {
    const box = tris.slice(i, i + 12);
    const side = away(box);
    if (box.length === 12 && new Set(box.flat().map((v) => v.map((q) => q.toFixed(4)).join())).size === 8 && side.every((s) => Math.abs(s) > 1e-3)) {
      out.push(...box.map((t, n) => (side[n] > 0 ? t : flip(t))));
      i += 12;
    } else rest.push(tris[i++]);
  }
  if (!rest.length) return out;
  const size = [0, 1, 2].map((c) => Math.max(...rest.flat().map((v) => v[c])) - Math.min(...rest.flat().map((v) => v[c]))).sort((a, b) => a - b);
  const side = away(rest);
  const solid = size[1] < 0.08 && side.every((s) => Math.abs(s) > 0.0015);
  rest = solid ? rest.map((t, n) => (side[n] > 0 ? t : flip(t))) : [...rest, ...rest.map(flip)];
  return [...out, ...rest];
}

/** the green bin of ZONE M on the footprint of the toolbox: 1.2 x 1.0 m, floor 0.16, rim 0.85, caps 0.95 (PLAY and the saved layouts count on them) */
const BIN = 0.95;
function bin() {
  const k = kit();
  steelBin(k, false, 0, 0);
  const pieces = k.out("bin", true);
  const steps = [[0.19, 0.12], [0.21, 0.125], [0.24, 0.16], [0.78, 0.85], [0.85, BIN]]; // height there -> here
  const lift = (y) => {
    const i = Math.max(1, steps.findIndex(([a]) => y <= a + 1e-6));
    const [[a, b], [c, d]] = [steps[i - 1], steps[i]];
    return b + ((y - a) / (c - a)) * (d - b);
  };
  const wheels = /#(3b3836|191a1c|2b2c2e|55514c)$/i, letters = /#d8dcd2$/i;
  for (const { pos, mat } of pieces)
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = pos.slice(i, i + 3);
      if (wheels.test(mat.name)) {
        // lower castors, still round, under the posts
        const [cx, cz] = [Math.sign(x) * 0.622, Math.sign(z) * 0.422];
        pos.set([Math.sign(x) * 0.548 + (x - cx) * 0.58, y * 0.6, Math.sign(z) * 0.456 + (z - cz) * 0.58], i);
      } else pos.set([x * (0.6 / 0.653), letters.test(mat.name) ? y + 0.07 : lift(y), z * (0.5 / 0.453)], i);
    }
  return cut(pieces, [-0.7, 0.7, -0.6, 0.6]);
}

// file, name, th, parts, stack = height the next item lies on it
export function plantTools() {
  const [m, km] = [zoneM(false), zoneKM(false)];
  const bc = zoneOut(kit(), false);
  return [
    ["EQ_SteelBin.glb", "STEEL BIN", "ถังเหล็กเขียว 1.2 × 1.0 เมตร มีล้อ วางซ้อนกันได้", bin(), BIN],
    ["EQ_NbtPallet.glb", "NBT PALLET", "พาเลทเหล็กน้ำเงิน NBT 4x4 1.4 × 1.0 เมตร วางซ้อนกันได้", cut(km, [145.85, 147.35, -22.67, -21.6], { at: [146.6, -22.15], not: (p, c) => c === "#d7dde2" && p.hi[1] < 0.34 }), 0.75], // without the number of that one
    ["EQ_PipeSlide.glb", "PIPE SLIDE", "รางลูกกลิ้งท่อครีม มีแผ่นงาน 3 แผ่น + ถาดล่าง", cut(km, [144.81, 145.37, -21.74, -19.96])],
    ["EQ_ScreenStand.glb", "SCREEN STAND", "กล่องดำมีจอบนขาตั้งอลูมิเนียม + ไฟสัญญาณ", cut(bc, [124.9, 125.5, -16, -15.5], { at: [125.2, -15.75], low: 0.029 })],
    ["EQ_RollerLine.glb", "ROLLER LINE", "ไลน์รางล้อท่อครีม ตัว L ยาว 3.6 เมตร (ZONE M)", cut(rollerLine(), [151.38, 152.95, -20.64, -16.95])],
    ["EQ_NcStand.glb", "NC / NG STAND", "แท่นกล่อง NC เหลือง + NG แดง บนขาเขียว", cut(m, [151.4, 152.5, -16.58, -16])],
  ];
}
