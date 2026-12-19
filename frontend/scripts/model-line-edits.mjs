// Changes นนท์ asked for on top of the friend's plant file (2026-12-16) · applied by model-line-lod.mjs to every new file before the shell GLBs are baked.
//   Fence + window + slide of the robot cell in F6: the places come from src/app/(app)/model-line/lineExit.json (the robot reads the same file).
//   Boxes = [x0, x1, z0, z1] in plant metres (+X west, +Z north). A part goes when it lies completely inside the box.
//   Boxes / pallets taken out here can be put back one by one: MASTER DATA > MODEL LINE > LAYOUT > toolbox (PALLET, BOX).
import fs from "node:fs";
import { C, letters, lin, rollerSlide, windowFence } from "./model-line-equip.mjs";
import { aisle } from "./model-line-aisle.mjs";
import { coatingStore } from "./model-line-coating.mjs";
import { facade, SILL } from "./model-line-facade.mjs";
import { DROP_P1, press1Front } from "./model-line-press1.mjs";
import { DROP_K, zoneK } from "./model-line-zonek.mjs";
import { press1Right } from "./model-line-press1-right.mjs";
import { press1Side } from "./model-line-press1-side.mjs";
import { props } from "./model-line-props.mjs";
import { widenRaw } from "./model-line-widen.mjs";
import { storeComponent, STORE_COMPONENT } from "./model-line-store.mjs";
import { zincStore } from "./model-line-zinc.mjs";
import { OPENINGS, zoneOut } from "./model-line-zonebc.mjs";
// these four import kit() from here: read their constants inside functions only, never at load
import { OPENINGS_J, zoneJ } from "./model-line-zonej.mjs";
import { zoneKM } from "./model-line-zonekm.mjs";
import { zoneM } from "./model-line-zonem.mjs";
import { backPlate } from "./model-line-backplate.mjs";
import { shipping } from "./model-line-shipping.mjs";
import { DROP_MAT, storeMat } from "./model-line-storemat.mjs";
import { DROP_F8, storeComponent as storeF8 } from "./model-line-store-component.mjs";
import { DROP_KAIZEN, kaizen } from "./model-line-kaizen.mjs";
import { DROP_STOP, MOVE as STOP_MOVE, stops } from "./model-line-stop.mjs";
import { storeSide } from "./model-line-store-side.mjs";
import { DROP_M, zoneMFloor } from "./model-line-zonem-floor.mjs";
// the same modules again, for their tables of what can be moved (MOVE, see model-line-move.mjs)
import * as tCoating from "./model-line-coating.mjs";
import * as tKaizen from "./model-line-kaizen.mjs";
import { MOVE_COIL, MOVE_EXIT, MOVE_MORE, MOVE_OUTS, MOVE_PLANT, MOVE_WIP } from "./model-line-move-stores.mjs";
import * as tMid from "./model-line-p200-mid.mjs";
import * as tNorth from "./model-line-p200-north.mjs";
import * as tSouth from "./model-line-p200-south.mjs";
import * as tYard from "./model-line-p200-yard.mjs";
import * as tPress1 from "./model-line-press1.mjs";
import * as tPress1Right from "./model-line-press1-right.mjs";
import * as tPress1Side from "./model-line-press1-side.mjs";
import * as tStore from "./model-line-store.mjs";
import * as tStoreSide from "./model-line-store-side.mjs";
import * as tZinc from "./model-line-zinc.mjs";
import * as tZoneBC from "./model-line-zonebc.mjs";
import * as tZoneJ from "./model-line-zonej.mjs";
import * as tZoneK from "./model-line-zonek.mjs";
import * as tZoneKM from "./model-line-zonekm.mjs";
import * as tZoneM from "./model-line-zonem.mjs";
import * as tBackPlate from "./model-line-backplate.mjs";
import * as tShipping from "./model-line-shipping.mjs";
import * as tStoreMat from "./model-line-storemat.mjs";
import * as tStoreF8 from "./model-line-store-component.mjs";
import * as tZoneMFloor from "./model-line-zonem-floor.mjs";

const EXIT = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/lineExit.json", import.meta.url), "utf8"));
const TOTES = /^M_(F5N_(Tote|CardGrey|Tag|TextWorn|News|BoxParts)|STM_Box(Parts|Green|Black))/;
const STM_BOXES = /^M_STM_(BoxBlack|BoxParts|StickerGreen|LabelYellow)$/;
export const DROP = [
  { area: "area_F9_STM_line", mat: /^(?!M_STM_LineWhite$)/, box: [227.95, 230.97, -17.7, -16.3] }, // pallet + box stack beside STAGING: only the white squares stay
  { area: "area_F9_STM_line", mat: STM_BOXES, box: [227.1, 232.1, -49.5, -18.9] }, // boxes on the racks, both sides of the conveyor
  { area: "area_F9_STM_line", mat: STM_BOXES, box: [233.2, 237, -49.5, -20.3] },
  { area: "area_F9_STM_line", mat: STM_BOXES, box: [232.5, 233.06, -45.7, -19.1] }, // boxes on the conveyor: the engine moves real ones there (conveyor.json)
  { area: "area_F9_storage", mat: /./, box: [219.3, 232.2, -11.6, -2.3] }, // 35 pallets north of the STM line
  { area: "area_F7", mat: /./, box: STORE_COMPONENT }, // coils, crates and bins at the north end of F7: STORE COMPONENT stands there now
  { area: "area_F5_north_store", mat: TOTES, box: [106.7, 121, -12.8, 0.1] }, // STORE-WIP: racks stay, boxes go
  { area: "area_F5_north_store", mat: /^M_F5N_TarpTan$/, box: [106, 121, -13, 0.2] }, // second skin on the blue sheet: the two flickered through each other
  { area: "area_F8_coil_store", mat: /^M_EDL_PipeGreen$/, box: [205, 211.6, -35.6, -23] }, // round pipes -> square steel (below)
  { area: "area_F4_gate_tents", mat: /./, box: [78.9, 82.5, -59.9, -48.2] }, // STORE-OUTS: both white cloths with all below them -> area_F4_store_outs (storeOuts)
  ...[[3.4, 3.95], [-64, -63.4]].map(([z0, z1]) => ({ area: "site_Site", mat: /^web_road_line$/, box: [-60, 270, z0, z1] })), // thin centre dashes: replaced by the wide ones in roads()
];
/** labels, papers and cards stuck on a part that went */
const RIDER = /Text|Paper|Sheet|Sticker|Label|Card|Tag|News|Parts|SignWhite/;
/** a piece of rack copied and squeezed into a gap · to = [x0, x1, z0, z1] of the copy */
/** desk, chair and fan behind STORE COMPONENT: storeSide() draws what stands there now */
const DROP_SIDE = { area: "area_F7", mat: /./, box: [167.3, 169.8, -1.6, -0.3], n: 107 };
export const COPY = [
  { area: "area_F9_STM_line", from: [227.85, 231.9, -26.46, -25.24], to: [227.85, 231.9, -22.85, -22.06] }, // missing bay: the row now ends level with the row opposite
];

const COLOR = { white: [0.7, 0.7, 0.67], steel: [0.012, 0.235, 0.12], sign: [0.95, 0.95, 0.95], orange: [0.92, 0.24, 0.012], asphalt: [0.035, 0.036, 0.04], line: [0.95, 0.95, 0.95], yellow: [0.95, 0.6, 0.02], verge: [0.2, 0.36, 0.12], alu: [0.5, 0.5, 0.52], green: [0.02, 0.35, 0.13], kerb: [0.6, 0.6, 0.58] };
const FACES = [[1, 2, 6, 5], [0, 4, 7, 3], [3, 7, 6, 2], [0, 1, 5, 4], [4, 5, 6, 7], [0, 3, 2, 1]];
/** three corners on one line (letters() gives some): nothing to see */
const empty = (a, b, c) => {
  const [u, v] = [b, c].map((p) => p.map((q, i) => q - a[i]));
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 2e-9;
};
export function kit() {
  const parts = new Map();
  const quad = (c, list) => {
    const p = parts.get(c) ?? { pos: [], I: [] };
    parts.set(c, p);
    const s = p.pos.length / 3;
    p.pos.push(...list.flat());
    if (!empty(list[0], list[1], list[2])) p.I.push(s, s + 1, s + 2);
    if (!empty(list[0], list[2], list[3])) p.I.push(s, s + 2, s + 3);
  };
  /** round-ish wire from a to b: three sides, no ends */
  const wire = (c, a, b, r = 0.007) => {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [n, m] = l > 1e-4 ? [[(b[2] - a[2]) / l, 0, (a[0] - b[0]) / l], [0, 1, 0]] : [[1, 0, 0], [0, 0, 1]];
    const at = (p, i) => p.map((v, k) => v + r * (n[k] * Math.cos((i * 2 * Math.PI) / 3) + m[k] * Math.sin((i * 2 * Math.PI) / 3)));
    for (let i = 0; i < 3; i++) quad(c, [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)]);
  };
  const tri = (c, list) => quad(c, [...list, list[2]]); // its second half is empty
  /** parts of model-line-equip.mjs, moved to (x, z) */
  const put = (list, x, z) => {
    for (const [c, all] of Object.entries(list))
      for (const p of all)
        if (Array.isArray(p[0])) quad(`eq_${c}`, p.map((v) => [v[0] + x, v[1], v[2] + z]));
        else box(`eq_${c}`, p[0] + x, p[3] + x, p[1], p[4], p[2] + z, p[5] + z);
  };
  const box = (c, x0, x1, y0, y1, z0, z1) => {
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const f of FACES) quad(c, f.map((i) => v[i]));
  };
  /** flat strip on the floor from a to b */
  const strip = (c, [ax, az], [bx, bz], w, y) => {
    const l = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [((bz - az) / l) * (w / 2), (-(bx - ax) / l) * (w / 2)];
    quad(c, [[ax - nx, y, az - nz], [ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz]]);
  };
  const dash = (c, [ax, az], [bx, bz], w, y, on, off) => {
    const l = Math.hypot(bx - ax, bz - az);
    const at = (t) => [ax + ((bx - ax) * t) / l, az + ((bz - az) * t) / l];
    for (let t = 0; t < l; t += on + off) strip(c, at(t), at(Math.min(l, t + on)), w, y);
  };
  const frame = (c, x0, x1, z0, z1, w, y) => {
    strip(c, [x0 - w / 2, z0], [x1 + w / 2, z0], w, y);
    strip(c, [x0 - w / 2, z1], [x1 + w / 2, z1], w, y);
    strip(c, [x0, z0 + w / 2], [x0, z1 - w / 2], w, y);
    strip(c, [x1, z0 + w / 2], [x1, z1 - w / 2], w, y);
  };
  /** exact = keep every box (thin rails and wires would be simplified away) · eq_ = a colour of the toolbox, #rrggbb = itself, #rrggbbaa = see-through (the page draws all of it at 35 %) */
  const out = (g, exact = false) => [...parts].map(([c, p]) => {
    const pos = Float32Array.from(p.pos);
    return { g, pos, nor: null, exact, I: Uint32Array.from(p.I), mat: { name: `NEW_${c}`, pbrMetallicRoughness: { baseColorFactor: [...(c[0] === "#" ? lin(c) : c.startsWith("eq_") ? lin(C[c.slice(3)]) : COLOR[c]), c[0] === "#" && c.length === 9 ? 0.35 : 1] } } };
  });
  return { quad, tri, wire, put, box, strip, dash, frame, out };
}

/** F8 coil store: two-storey rack of square steel as in นนท์'s photo (deep beam along the aisle, flat channel posts standing on it) */
function coilRacks() {
  const k = kit();
  const bays = [-35.5, -32.4, -29.3, -26.2, -23.1];
  for (const x0 of [205.11, 207.96, 210.36]) {
    const x1 = x0 + 1.13;
    for (const [x, s] of [[x0, -1], [x1, 1]]) {
      k.box("steel", x - 0.05, x + 0.05, 0.02, 0.12, -35.57, -23.03); // floor beam
      k.box("steel", x - 0.05, x + 0.05, 1.17, 1.33, -35.57, -23.03); // deep beam between the storeys
      for (const z of bays) {
        k.box("steel", x - 0.06, x + 0.06, 0.12, 1.17, z - 0.07, z + 0.07);
        // upper post = channel: web to the aisle + two flanges
        k.box("steel", x + s * 0.05 - 0.01, x + s * 0.05 + 0.01, 1.33, 2.38, z - 0.1, z + 0.1);
        for (const f of [-0.09, 0.09]) k.box("steel", x - 0.05, x + 0.05, 1.33, 2.38, z + f - 0.01, z + f + 0.01);
      }
      for (const z of bays.slice(0, 4)) k.box("sign", x + s * 0.05 - 0.006, x + s * 0.05 + 0.006, 1.19, 1.31, z + 1.4, z + 1.7); // location plate of the bay
    }
    for (const z of bays) for (const y of [0.02, 1.2]) k.box("steel", x0 + 0.05, x1 - 0.05, y, y + 0.1, z - 0.05, z + 0.05);
    for (const x of [x0 + 0.295, x0 + 0.835]) for (const y of [0.16, 1.33]) k.box("steel", x - 0.04, x + 0.04, y, y + 0.09, -35.57, -23.03); // rails the coils lie on
  }
  return k.out("area_F8_coil_store");
}
/** STORE-WIP floor + KANBAN board as in นนท์'s videos */
function storeWip() {
  const k = kit();
  for (const [x0, x1] of [[117.69, 118.89], [115.76, 116.92], [113.39, 114.59], [108.93, 110.75]]) {
    const [a, b, n, s] = [x0 - 0.12, x1 + 0.12, -1.1, -12.5];
    for (const x of [a, b]) k.dash("orange", [x, n], [x, s], 0.06, 0.028, 0.3, 0.12);
    k.strip("orange", [a, s], [a + 0.35, s - 0.4], 0.06, 0.028); // cut corners at the walkway
    k.strip("orange", [b, s], [b - 0.35, s - 0.4], 0.06, 0.028);
    k.strip("orange", [a + 0.35, s - 0.4], [b - 0.35, s - 0.4], 0.06, 0.028);
  }
  for (const z of [-10.75, -9.65]) k.box("alu", 106.86, 106.9, 0.02, 1.95, z - 0.02, z + 0.02);
  k.box("alu", 106.86, 106.91, 1.05, 1.95, -10.77, -9.63);
  k.box("sign", 106.9, 106.92, 1.08, 1.92, -10.73, -9.67);
  k.box("green", 106.92, 106.93, 1.68, 1.86, -10.25, -10.15);
  return k.out("area_F5_north_store");
}
/** STORE-OUTS (F4, beside the TPS building) from นนท์'s photos: store after ZINC + canopy of the parts waiting for COATING */
function storeOuts(far) {
  const k = kit();
  const P = props(k, far);
  zincStore(k, far, P);
  coatingStore(k, far, P);
  return k.out("area_F4_store_outs", true);
}
/** F6: mesh fence between the robot cell and the press outside, window with a yellow frame and the slide through it */
function robotExit() {
  const k = kit();
  k.put(windowFence(149.05, 154.96, EXIT.window), 0, EXIT.window.z);
  const { steel, wheel, yellow, ...rest } = rollerSlide(EXIT.slide);
  k.put({ ...rest, rim: [...steel, ...yellow], steel: wheel }, 0, 0); // all dark steel in the photo, unlike EQ_Slide of the part list
  return k.out("area_F6_robot_exit", true);
}
/** guard fences: the friend's see-through sheets become wire mesh, his yellow frames stay (+ one bar half way up) and come over from factory.glb, so a run moves as a whole (MOVE_MORE) · both filled by editShell() */
const panes = [];
const frames = [];
function fences(far) {
  if (!panes.length) throw new Error("no fence panes: bake factory.glb first");
  return [["area_F5_fences", true], ["area_F6_fences", false]].flatMap(([area, f5]) => {
    const mine = (x, z) => f5 === (x < (z > -17 ? 132.6 : 130.8)); // the run at z -16.3 ends at 132.5
    const k = kit();
    const [px, py, r] = far ? [0.3, 0.45, 0.012] : [0.1, 0.15, 0.007]; // from far away every third wire, a bit thicker
    for (const { a, b, y0, y1 } of panes.filter((p) => mine((p.a[0] + p.b[0]) / 2, p.a[1]))) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const at = (t, y) => [a[0] + ((b[0] - a[0]) * t) / l, y, a[1] + ((b[1] - a[1]) * t) / l];
      const n = Math.max(1, Math.round(l / px));
      for (let i = 1; i < n; i++) k.wire("eq_mesh", at((l * i) / n, y0 - 0.01), at((l * i) / n, y1 + 0.01), r);
      const m = Math.max(1, Math.round((y1 - y0) / py));
      for (let i = 1; i < m; i++) k.wire("eq_mesh", at(0, y0 + ((y1 - y0) * i) / m), at(l, y0 + ((y1 - y0) * i) / m), r);
      if (y1 - y0 > 1.5 && l > 0.6) k.wire("yellow", at(0, 1.02), at(l, 1.02), 0.022);
    }
    const own = frames.map((r) => ({ ...r, g: area, exact: true, I: Uint32Array.from(looseParts(r).filter((p) => mine((p.lo[0] + p.hi[0]) / 2, p.lo[2])).flatMap((p) => p.idx)) }));
    return [...k.out(area, true), ...own];
  });
}
/** cream floor lines that are orange in the photos: [x0, x1, z0, z1, m² of line in there = self-check, colour (default: orange, "" = the line goes)] */
const ORANGE = [
  [166.75, 178.86, -12.62, -12.51, 1.22], // walkway in front of STORE COMPONENT, both sides
  [166.75, 178.86, -13.32, -13.21, 1.09],
  // STORE-OUTS: whole lines from corner to corner, never a part of one
  [41.99, 82.3, -59.62, -46.59, 5.43], // along the store, round the corner and along the walkway
  [41.99, 82.3, -46.01, -45.89, 4.02], // other side of the walkway
  [85.04, 85.16, -59.52, -46.59, 1.29], // main aisle, both sides
  [85.74, 85.86, -57.4, -39.99, 1.75],
  // road of PRESS 1 has its own orange edges: the old line 0.3 m beside it goes, the corner at its north end stays cream
  [60.74, 60.86, -42.61, -16.615, 2.6, ""],
  [49.4, 58, -44.9, -23.7, 2.69, ""], // loop round AMINO where crates and dies stand on it
];
/** cream line round the row of PM-200-16: its north end with the cut corners, p200-north draws what is there now */
const DROP_P200N = { box: [33.85, 42.4, -16.72, -16.05], tris: 6, m2: 0.868 };
/** convex polygon cut at c = at (c: 0 = x, 2 = z) -> [part above, part below] */
const split = (poly, c, at) => [1, -1].map((s) => poly.flatMap((p, i) => {
  const q = poly[(i + 1) % poly.length];
  const [a, b] = [s * (p[c] - at), s * (q[c] - at)];
  const on = a >= 0 ? [p] : [];
  return a * b < 0 ? [...on, p.map((v, n) => v + ((q[n] - v) * a) / (a - b))] : on;
}));
function orangeEdges(raw) {
  const r = raw.find((p) => p.g === "floor_lanes" && p.mat.name === "web_M_LinePaint_Yellow");
  const keep = [];
  const add = { orange: [], cream: [] };
  const drops = [...DROP_P1, ...tSouth.DROP_P200S, DROP_P200N];
  const gone = drops.map(() => [0, 0]); // triangles, m²
  const area = (a, b, c) => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
  const found = ORANGE.map(() => 0);
  const fan = (list, poly) => {
    for (let i = 2; i < poly.length; i++) list.push(poly[0], poly[i - 1], poly[i]);
  };
  for (let k = 0; k < r.I.length; k += 3) {
    let t = [...r.I.slice(k, k + 3)].map((v) => [r.pos[v * 3], r.pos[v * 3 + 1], r.pos[v * 3 + 2]]);
    const d = drops.findIndex(({ box: [x0, x1, z0, z1] }) => t.every(([x, , z]) => x > x0 && x < x1 && z > z0 && z < z1));
    if (d >= 0) {
      gone[d][0]++;
      gone[d][1] += area(...t);
      continue;
    }
    const i = ORANGE.findIndex(([x0, x1, z0, z1]) => [[0, x0, x1], [2, z0, z1]].every(([c, a, b]) => Math.max(...t.map((v) => v[c])) > a && Math.min(...t.map((v) => v[c])) < b));
    if (i < 0) {
      keep.push(...r.I.slice(k, k + 3));
      continue;
    }
    const [x0, x1, z0, z1] = ORANGE[i];
    for (const [c, at, inner] of [[0, x0, 0], [0, x1, 1], [2, z0, 0], [2, z1, 1]]) {
      const halves = split(t, c, at);
      fan(add.cream, halves[1 - inner]);
      t = halves[inner];
    }
    for (let n = 2; n < t.length; n++) found[i] += area(t[0], t[n - 1], t[n]);
    if (ORANGE[i][5] !== "") fan(add.orange, t);
  }
  drops.forEach(({ box, tris, m2 }, i) => {
    if (gone[i][0] !== tris || Math.abs(gone[i][1] - m2) > 0.005) throw new Error(`floor line ${box}: ${gone[i][0]} triangles ${gone[i][1].toFixed(3)} m2, not ${tris} / ${m2} (the plant file changed: update the drops of model-line-press1 / p200-south / edits.mjs)`);
  });
  ORANGE.forEach((o, i) => {
    if (Math.abs(found[i] - o[4]) > 0.05) throw new Error(`orange floor line ${i}: ${found[i].toFixed(2)} m2, not ${o[4]} (the plant file changed: update model-line-edits.mjs)`);
  });
  add.orange = add.orange.map(([x, y, z]) => [x > 81.7 && x < 82.3 && z < -46.59 ? x + 0.3 : x, y, z]); // STORE-OUTS reaches a bit further out than the friend's line
  r.I = Uint32Array.from(keep);
  for (const [c, v] of Object.entries(add))
    raw.push({ g: "floor_lanes", pos: Float32Array.from(v.flat()), nor: Float32Array.from(v.flatMap(() => [0, 1, 0])), I: Uint32Array.from(v, (_, i) => i), mat: c === "cream" ? r.mat : { name: `NEW_${c}`, pbrMetallicRoughness: { baseColorFactor: [...COLOR.orange, 1] } } });
}
/** front of the TPS building: lower windows, the rest is drawn by model-line-facade.mjs · white X on the floor before its door */
function buildingFront(raw) {
  let n = 0;
  for (const r of raw.filter((p) => p.g === "doors" || p.g === "walls")) {
    const keep = [];
    for (const p of looseParts(r)) {
      const here = p.lo[0] > 78.74 && p.hi[0] < 78.97 && p.lo[2] > -60 && p.hi[2] < -48.2;
      if (here && p.hi[2] - p.lo[2] < 0.1 && Math.abs(p.lo[1] - 1.3) < 0.01) n++; // the friend's two window posts
      else keep.push(...p.idx);
      if (here && p.hi[2] - p.lo[2] > 1)
        for (const v of new Set(p.idx))
          if (Math.abs(r.pos[v * 3 + 1] - 1.275) < 0.03) {
            r.pos[v * 3 + 1] -= 1.3 - SILL;
            n++;
          }
    }
    r.I = Uint32Array.from(keep);
  }
  if (n !== 102) throw new Error("windows of the TPS building not found (the plant file changed: update model-line-edits.mjs)");
  const [k, floor] = [kit(), kit()];
  facade(k);
  for (const [a, b] of [[[79.15, -54.45], [82.4, -52.3]], [[79.15, -52.3], [82.4, -54.45]]]) floor.strip("sign", a, b, 0.1, 0.036);
  for (const p of [...k.out("buildings"), ...floor.out("floor_lanes")]) {
    // the shell is drawn from one side with smooth normals: every face brings its own
    const s = p.g === "floor_lanes" ? -1 : 1; // strip() winds downwards
    const nor = new Float32Array(p.pos.length);
    for (let t = 0; t < p.I.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((i) => p.pos.slice(p.I[t + i] * 3, p.I[t + i] * 3 + 3));
      const [u, v] = [b, c].map((q) => [0, 1, 2].map((i) => q[i] - a[i]));
      const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = s * Math.hypot(...m) || 1;
      for (let i = 0; i < 3; i++) nor.set(m.map((q) => q / l), p.I[t + i] * 3);
      if (s < 0) [p.I[t + 1], p.I[t + 2]] = [p.I[t + 2], p.I[t + 1]];
    }
    raw.push({ ...p, nor });
  }
}
/** factory.glb: the fence round the press outside the robot cell of F6 goes (x 149..155, north of the window) and the gate leaves where the parts of ZONE B / C / J come out, the sheets of all others become mesh */
/** Old yellow line z -16.11 under the tables of ZONE K and the bins of ZONE M: ends at x 155.7 (north side + corner of the outline x 137.1..171.25) */
const LINE_K = { x: 155.7, x1: 170.75, z0: -16.22, z1: -16.11, y: 0.03 };
function cutLineK(raw) {
  const r = raw.find((p) => p.g === "floor_lanes" && p.mat.name === "web_M_LinePaint_Yellow");
  const keep = [];
  let n = 0;
  for (let k = 0; k < (r?.I.length ?? 0); k += 3) {
    const t = [r.I[k], r.I[k + 1], r.I[k + 2]];
    const on = t.every((v) => r.pos[v * 3] > 137.09 && r.pos[v * 3] < 170.76 && r.pos[v * 3 + 2] > -16.67 && r.pos[v * 3 + 2] < -16.1) && t.some((v) => r.pos[v * 3] < 138);
    if (on) n++;
    else keep.push(...t);
  }
  if (n !== 4) throw new Error(`floor line of ZONE K: ${n} triangles, not 4 (the plant file changed: update model-line-edits.mjs)`);
  r.I = Uint32Array.from(keep);
  const { x, x1, z0, z1, y } = LINE_K;
  raw.push({ ...r, pos: Float32Array.from([x, y, z1, x1, y, z1, x1, y, z0, x, y, z0]), nor: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), I: Uint32Array.from([0, 1, 2, 0, 2, 3]) });
}
/** floor letters of FACTORY 3 that reach onto the road of PRESS 1 */
const DROP_LABEL = { box: [50, 58.2, -32.3, -30.3], n: 7 };
function dropLabel(raw) {
  let n = 0;
  for (const r of raw.filter((p) => p.g === "floor_labels")) {
    const keep = looseParts(r).filter((p) => !inside(p, DROP_LABEL.box) || !++n);
    r.I = Uint32Array.from(keep.flatMap((p) => p.idx));
  }
  if (n !== DROP_LABEL.n) throw new Error(`floor label of FACTORY 3: ${n} letters, not ${DROP_LABEL.n} (the plant file changed: update model-line-edits.mjs)`);
}
export function editShell(raw) {
  panes.length = frames.length = 0;
  const Z = EXIT.window.z;
  const gates = [...OPENINGS, ...OPENINGS_J];
  let gone = 0;
  let leaf = 0;
  let oldK = 0;
  for (const r of raw.filter((p) => p.g === "fences")) {
    const keep = [];
    for (const p of looseParts(r)) {
      if (DROP_K.boxes.some(([x0, x1, z0, z1]) => p.lo[0] >= x0 && p.hi[0] <= x1 && p.lo[2] >= z0 && p.hi[2] <= z1)) {
        oldK++;
        continue;
      }
      if (gates.some(([x0, x1, z]) => p.lo[0] > x0 && p.hi[0] < x1 && Math.abs((p.lo[2] + p.hi[2]) / 2 - z) < 0.1)) {
        leaf++;
        continue;
      }
      if (p.lo[0] > 148.9 && p.hi[0] < 155.1 && p.hi[2] > Z && p.hi[2] < -16.2) {
        if (p.hi[1] - p.lo[1] > 1.9 || p.lo[2] > Z - 0.1) {
          gone++;
          continue;
        }
        for (const v of p.idx) r.pos[v * 3 + 2] = Math.min(r.pos[v * 3 + 2], Z); // rail or sheet that goes on behind the divider: ends there
      }
      if (r.mat.name !== "web_zone_fence_mesh") keep.push(...p.idx);
      else {
        // the two ends of the sheet, also when it stands across a corner
        const v = p.idx.map((i) => [r.pos[i * 3], r.pos[i * 3 + 2]]);
        const far = (o) => v.reduce((m, q) => (Math.hypot(q[0] - o[0], q[1] - o[1]) > Math.hypot(m[0] - o[0], m[1] - o[1]) ? q : m));
        const a = far(v[0]);
        panes.push({ a, b: far(a), y0: p.lo[1], y1: p.hi[1] });
      }
    }
    if (keep.length) frames.push({ ...r, pos: r.pos.slice(), nor: null, I: Uint32Array.from(keep) }); // pos: the plant file is widened in place
    r.I = new Uint32Array(0);
  }
  cutLineK(raw);
  dropLabel(raw);
  orangeEdges(raw);
  buildingFront(raw);
  if (oldK !== DROP_K.n) throw new Error(`old front fence of ZONE K: ${oldK} parts, not ${DROP_K.n} (the plant file changed: update model-line-zonek.mjs)`);
  if (leaf !== gates.length * 7) throw new Error(`gate leaves of ZONE B / C / J: ${leaf} parts, not ${gates.length * 7} (the plant file changed: update model-line-edits.mjs)`);
  if (!gone || !panes.length) throw new Error("fences not found (the plant file changed: update model-line-edits.mjs)");
  console.log(`fences: ${gone} parts of the F6 press cell + ${leaf} of the gates out, ${panes.length} sheets -> mesh`);
}
/** "CHR" on both long sides of the black boxes that stay in the plant, in place of the stickers there */
function nameBoxes(area, pieces, keep, far) {
  const bodies = pieces.flatMap((r, i) => (r.mat.name === "M_STM_BoxBlack" ? keep[i] : [])).filter((p) => p.idx.length === 36 && Math.abs(p.hi[0] - p.lo[0] + p.hi[2] - p.lo[2] - 1) < 0.03 && p.hi[1] - p.lo[1] > 0.14);
  const k = kit();
  const chr = far ? [] : letters("CHR", 0.095);
  for (const b of bodies) {
    const [l, n] = b.hi[0] - b.lo[0] > b.hi[2] - b.lo[2] ? [0, 2] : [2, 0]; // long axis, across
    const mid = (b.lo[l] + b.hi[l]) / 2;
    pieces.forEach((r, i) => {
      if (/Label|Text|Paper/.test(r.mat.name ?? "")) keep[i] = keep[i].filter((p) => !(p.hi[n] - p.lo[n] < 0.01 && p.lo[l] > b.lo[l] && p.hi[l] < b.hi[l] && p.lo[1] > b.lo[1] && p.hi[1] < b.hi[1] + 0.02 && Math.min(Math.abs(p.lo[n] - b.lo[n]), Math.abs(p.hi[n] - b.hi[n])) < 0.02));
    });
    for (const s of [1, -1]) {
      const face = (s > 0 ? b.hi[n] : b.lo[n]) + s * 0.006;
      for (const t of chr) k.tri("sign", t.map(([u, v]) => (l === 0 ? [mid + s * u, b.lo[1] + 0.035 + v, face] : [face, b.lo[1] + 0.035 + v, mid - s * u])));
    }
  }
  return k.out(area, true);
}
/** roads: edge lines on the ring road inside the fence + the public road in front of the two gates (width is an estimate) */
function roads() {
  const k = kit();
  const Y = 0.07; // high enough to never flicker with the road from far away
  for (const z of [0.55, 6.8]) k.strip("line", [-59.6, z], [267.6, z], 0.3, Y);
  for (const z of [-60.6, -66.85]) k.strip("line", [-59.6, z], [267.6, z], 0.3, Y);
  for (const z of [3.67, -63.72]) k.dash("line", [-57, z], [267, z], 0.35, Y, 4, 4); // centre line
  k.box("asphalt", -74, -60.9, -0.16, -0.07, -130, 50);
  for (const [z0, z1] of [[-67.22, -60.22], [0.17, 7.17]]) k.box("asphalt", -60.9, -59.9, -0.16, -0.07, z0, z1); // gates
  for (const x of [-73.6, -61.4]) k.strip("line", [x, -130], [x, 50], 0.3, 0.02);
  k.dash("yellow", [-67.5, -130], [-67.5, 50], 0.35, 0.02, 4, 4);
  k.box("kerb", -74.3, -74, -0.12, 0.06, -130, 50);
  k.box("verge", -80, -74.3, -0.14, -0.02, -130, 50);
  return k.out("site_Site");
}
/** what can be moved of the plant file itself and of the things drawn in here, in the coordinates of today */
const moves = (...list) => () => list.flatMap((m) => m.MOVE ?? []);
/** modules: draw(far) -> pieces, MOVE() = their table · old = drawn in the coordinates of the plant file: widened together with it (all DROP / COPY / ORANGE boxes are in those too), the others in those of today (aisle already wide) */
export const MODULES = {
  edits: { MOVE: () => [...MOVE_WIP, ...MOVE_COIL, ...MOVE_PLANT, ...MOVE_EXIT, ...MOVE_OUTS, ...MOVE_MORE] },
  "store-outs": { old: true, draw: storeOuts, MOVE: moves(tZinc, tCoating) },
  store: { old: true, draw: (far) => storeComponent(kit(), far), MOVE: moves(tStore) },
  zonebc: { draw: (far) => zoneOut(kit(), far), MOVE: moves(tZoneBC) },
  zonej: { draw: zoneJ, MOVE: moves(tZoneJ) },
  zonem: { draw: zoneM, MOVE: moves(tZoneM) },
  "zonem-floor": { draw: zoneMFloor, MOVE: moves(tZoneMFloor) },
  backplate: { draw: backPlate, MOVE: moves(tBackPlate) },
  "store-component": { draw: storeF8, MOVE: moves(tStoreF8) },
  shipping: { draw: shipping, MOVE: moves(tShipping) },
  storemat: { draw: storeMat, MOVE: moves(tStoreMat) },
  zonekm: { draw: zoneKM, MOVE: moves(tZoneKM) },
  press1: { draw: press1Front, MOVE: moves(tPress1) },
  "press1-side": { draw: press1Side, MOVE: moves(tPress1Side) },
  "press1-right": { draw: press1Right, MOVE: moves(tPress1Right) },
  aisle: { draw: aisle, MOVE: () => [] },
  zonek: { draw: zoneK, MOVE: moves(tZoneK) },
  "store-side": { draw: storeSide, MOVE: moves(tStoreSide) },
  kaizen: { draw: kaizen, MOVE: moves(tKaizen) },
  "p200-mid": { draw: (far) => tMid.p200Mid(far), MOVE: moves(tMid) },
  "p200-north": { draw: (far) => tNorth.p200North(far), MOVE: moves(tNorth) },
  "p200-south": { draw: (far) => tSouth.p200South(far), MOVE: moves(tSouth) },
  "p200-yard": { draw: (far) => tYard.p200Yard(far), MOVE: moves(tYard) },
  stop: { draw: stops, MOVE: () => STOP_MOVE },
};
const drawn = (far, old) => Object.entries(MODULES).filter(([, m]) => m.draw && !!m.old === old).flatMap(([from, m]) => m.draw(far).map((p) => ({ ...p, from })));
export const ADD = { extras: (far) => {
  const k = kit();
  k.frame("white", 219.3, 232.1, -11.5, -2.3, 0.1, 0.028);
  return [...k.out("area_F9_storage"), ...coilRacks(), ...storeWip(), ...robotExit(), ...fences(far), ...drawn(far, true)];
}, site: roads };
export const ADD_WIDE = { extras: (far) => drawn(far, false) };
/** darker road so it stands out from the pale ground */
export const RECOLOR = { web_asphalt: COLOR.asphalt };

/** connected parts of one piece: index list + bounds */
export function looseParts({ pos, I }) {
  const key = new Map();
  const par = Array.from({ length: pos.length / 3 }, (_, v) => {
    const h = [0, 1, 2].map((c) => Math.round(pos[v * 3 + c] * 1e3)).join();
    return key.get(h) ?? (key.set(h, v), v);
  });
  const find = (v) => {
    while (par[v] !== v) v = par[v] = par[par[v]];
    return v;
  };
  for (let k = 0; k < I.length; k += 3) {
    par[find(I[k])] = find(I[k + 1]);
    par[find(I[k + 1])] = find(I[k + 2]);
  }
  const by = new Map();
  for (let k = 0; k < I.length; k++) {
    const r = find(I[k]);
    const p = by.get(r) ?? { idx: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    by.set(r, p);
    p.idx.push(I[k]);
    for (let c = 0; c < 3; c++) {
      p.lo[c] = Math.min(p.lo[c], pos[I[k] * 3 + c]);
      p.hi[c] = Math.max(p.hi[c], pos[I[k] * 3 + c]);
    }
  }
  return [...by.values()];
}
const inside = (p, [x0, x1, z0, z1]) => p.lo[0] >= x0 && p.hi[0] <= x1 && p.lo[2] >= z0 && p.hi[2] <= z1;

/** raw = pieces { g: node, pos, nor, I, mat } of one file, changed in place · far = the light copy for the overview · machines, follows: see widenRaw() */
/** the 16 tanks of the ED line are one welded shell: cut where one ends and the next starts, so each is a prop of its own (FX-ED-TANK) */
function cutTanks(raw) {
  for (const r of raw.filter((p) => p.g === "area_F10_ED_line" && /^M_EDL_Tank(Steel|Rim)$/.test(p.mat.name ?? ""))) {
    const by = new Map([[-1, []]]);
    for (let k = 0; k < r.I.length; k += 3) {
      const t = [r.I[k], r.I[k + 1], r.I[k + 2]];
      const n = t.every((v) => r.pos[v * 3] > 255.7 && r.pos[v * 3] < 257.7) ? Math.floor((t.reduce((z, v) => z + r.pos[v * 3 + 2], 0) / 3 + 51.2) / 1.9) : -1;
      (by.get(n) ?? by.set(n, []).get(n)).push(...t);
    }
    for (const [n, idx] of by) {
      if (n < 0) r.I = Uint32Array.from(idx);
      else raw.push({ ...r, I: Uint32Array.from(idx) });
    }
  }
}
export function applyEdits(file, raw, far = false, machines = [], follows = new Set()) {
  const log = [];
  for (const r of raw) if (RECOLOR[r.mat.name]) r.mat = { ...r.mat, pbrMetallicRoughness: { baseColorFactor: [...RECOLOR[r.mat.name], 1] } };
  const drops = [...DROP, ...DROP_M, ...DROP_KAIZEN, ...DROP_STOP, ...DROP_F8, ...DROP_MAT, DROP_SIDE];
  for (const area of new Set([...drops, ...COPY].map((e) => e.area))) {
    const pieces = raw.filter((r) => r.g === area);
    if (!pieces.length) continue;
    const loose = pieces.map((r) => looseParts(r));
    const gone = []; // bounds of what went
    const cut = new Set();
    for (const e of drops.filter((d) => d.area === area)) {
      let n = 0;
      pieces.forEach((r, i) => e.mat.test(r.mat.name ?? "") && loose[i].forEach((p) => inside(p, e.box) && !(p.hi[1] > (e.y ?? Infinity)) && !cut.has(p) && (cut.add(p), gone.push(p), n++)));
      log.push(`${area} ${e.mat}: ${n} parts`);
      if (!n || (e.n && n !== e.n)) throw new Error(`edit finds ${n} parts: ${area} ${e.mat} ${e.box} (the plant file changed: update model-line-edits.mjs)`);
    }
    // riders: look up the removed parts by 1 m floor cell
    const G = 0.04;
    const cells = new Map();
    for (const p of gone) for (let x = Math.floor(p.lo[0] - G); x <= Math.floor(p.hi[0] + G); x++) for (let z = Math.floor(p.lo[2] - G); z <= Math.floor(p.hi[2] + G); z++) (cells.get(`${x},${z}`) ?? cells.set(`${x},${z}`, []).get(`${x},${z}`)).push(p);
    pieces.forEach((r, i) => {
      if (!RIDER.test(r.mat.name ?? "")) return;
      for (const p of loose[i]) {
        if (cut.has(p) || Math.max(...[0, 1, 2].map((c) => p.hi[c] - p.lo[c])) > 0.8) continue;
        const near = cells.get(`${Math.floor((p.lo[0] + p.hi[0]) / 2)},${Math.floor((p.lo[2] + p.hi[2]) / 2)}`) ?? [];
        if (near.some((q) => [0, 1, 2].every((c) => { const m = (p.lo[c] + p.hi[c]) / 2; return m >= q.lo[c] - G && m <= q.hi[c] + G; }))) cut.add(p);
      }
    });
    const keep = loose.map((l) => l.filter((p) => !cut.has(p)));
    for (const e of COPY.filter((d) => d.area === area)) {
      let n = 0;
      pieces.forEach((r, i) => {
        const idx = keep[i].filter((p) => inside(p, e.from)).flatMap((p) => p.idx);
        if (!idx.length) return;
        n++;
        const pos = new Float32Array(idx.length * 3);
        idx.forEach((v, k) => {
          const [x, y, z] = [r.pos[v * 3], r.pos[v * 3 + 1], r.pos[v * 3 + 2]];
          pos.set([e.to[0] + ((x - e.from[0]) / (e.from[1] - e.from[0])) * (e.to[1] - e.to[0]), y, e.to[2] + ((z - e.from[2]) / (e.from[3] - e.from[2])) * (e.to[3] - e.to[2])], k * 3);
        });
        raw.push({ ...r, pos, nor: null, I: Uint32Array.from(idx, (_, k) => k) });
      });
      if (!n) throw new Error(`copy finds nothing: ${area} ${e.from}`);
    }
    if (area === "area_F9_STM_line") raw.push(...nameBoxes(area, pieces, keep, far));
    pieces.forEach((r, i) => (r.I = Uint32Array.from(keep[i].flatMap((p) => p.idx))));
  }
  raw.push(...(ADD[file]?.(far) ?? []));
  widenRaw(file, raw, looseParts, machines, follows);
  raw.push(...(ADD_WIDE[file]?.(far) ?? []));
  if (file === "extras") cutTanks(raw);
  if (log.length) console.log(`edits in ${file}:\n  ` + log.join("\n  "));
}
