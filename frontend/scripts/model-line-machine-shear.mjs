// SH-340-02 (F8 coil line): KOMATSU mechanical plate shear for the MODEL LINE page, built from boxes with kit() of model-line-edits.mjs.
//   node scripts/model-line-machine-shear.mjs [--out=<folder>]
//   writes public/model-line/KomatsuShear.glb (near: one node per colour, flat normals) + public/model-line/lod/KomatsuShear.glb
//   (far: ONE primitive, POSITION + COLOR_0, no normals, like model-line-lod.mjs bakes) · then copy b / w / d / h / tris into catalog.ts (SH-340-02)
// Same frame as the old file: metres, Y up, blade along X at z = 0, operator / feed table to +Z, drive (motor + flywheel) at -X / back,
// control box at +X front · footprint x -1.875..1.445, z -0.93..0.85, top 1.789.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { letters } from "./model-line-equip.mjs";
import { kit } from "./model-line-edits.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.argv.find((a) => a.startsWith("--out="))?.slice(6) ?? path.join(root, "public", "model-line");

// Komatsu ivory body, dark green accents, grey steel
const IV = "#e3dcc2", IV2 = "#cbc3a6", GR = "#2d5a44", GY = "#5c6367", ST = "#9aa0a6", BL = "#c9cdd1", BK = "#1c1d20";
const YE = "#f2b705", RE = "#c62828", WH = "#f4f4f2", MO = "#6f8796", RU = "#2a2c30";

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
const dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];

export function shear(k, far = false) {
  const B = (c, x0, x1, y0, y1, z0, z1) => k.box(c, x0, x1, y0, y1, z0, z1);
  /** flat face (3 or 4 corners) turned so it faces away from `inside` */
  const face = (c, pts, inside) => {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const mid = pts.reduce((s, p) => s.map((v, i) => v + p[i] / pts.length), [0, 0, 0]);
    const p = dot(n, sub(mid, inside)) < 0 ? [...pts].reverse() : pts;
    if (p.length === 3) k.tri(c, p);
    else k.quad(c, p);
  };
  /** 8 corners in box order (x0y0z0, x1y0z0, x1y1z0, x0y1z0, then the same at z1) */
  const hexa = (c, v) => {
    const mid = v.reduce((s, p) => s.map((q, i) => q + p[i] / 8), [0, 0, 0]);
    for (const f of [[1, 2, 6, 5], [0, 4, 7, 3], [3, 7, 6, 2], [0, 1, 5, 4], [4, 5, 6, 7], [0, 3, 2, 1]]) face(c, f.map((i) => v[i]), mid);
  };
  /** n-sided round bar along axis ("x" | "y" | "z") from a0 to a1, centre (p, q) on the two other axes */
  const cyl = (c, axis, p, q, r, a0, a1, n = 12) => {
    const at = (a, t) => {
      const [u, w] = [p + r * Math.cos(t), q + r * Math.sin(t)];
      return axis === "x" ? [a, u, w] : axis === "y" ? [u, a, w] : [u, w, a];
    };
    const mid = (a) => (axis === "x" ? [a, p, q] : axis === "y" ? [p, a, q] : [p, q, a]);
    const c0 = mid((a0 + a1) / 2);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i * 2 * Math.PI) / n, ((i + 1) * 2 * Math.PI) / n];
      face(c, [at(a0, t0), at(a0, t1), at(a1, t1), at(a1, t0)], c0);
      for (const a of [a0, a1]) face(c, [mid(a), at(a, t0), at(a, t1)], c0);
    }
  };
  /** black diagonal stripes on a yellow band of a face looking to +z (or -x / +x with side) */
  const stripes = (x0, x1, y0, y1, z, w = 0.04) => {
    B(YE, x0, x1, y0, y1, z - 0.004, z);
    if (far) return;
    const h = y1 - y0, inside = [(x0 + x1) / 2, (y0 + y1) / 2, z - 1];
    if (x1 - x0 >= h)
      for (let a = x0; a + w + h <= x1; a += 2 * w) face(BK, [[a, y0, z + 0.001], [a + w, y0, z + 0.001], [a + w + h, y1, z + 0.001], [a + h, y1, z + 0.001]], inside);
    else {
      const d = x1 - x0;
      for (let b = y0; b + w + d <= y1; b += 2 * w) face(BK, [[x0, b, z + 0.001], [x1, b + d, z + 0.001], [x1, b + d + w, z + 0.001], [x0, b + w, z + 0.001]], inside);
    }
  };
  /** text on a plate looking to +z: middle at x, foot of the letters at y */
  const text = (c, str, size, width, x, y, z) => {
    if (far) return;
    for (const t of letters(str, size, width)) face(c, t.map(([u, v]) => [x + u, y + v, z]), [x, y, z - 1]);
  };

  // ---- base: plinth, bed, table, lower blade
  B(BK, -1.4, 1.4, 0, 0.06, -0.62, 0.58);
  for (const x of [-1.32, 1.32]) for (const z of [-0.55, 0.5]) B(RU, x - 0.07, x + 0.07, 0, 0.02, z - 0.07, z + 0.07); // anchor pads
  B(IV, -1.22, 1.22, 0.06, 0.78, -0.45, 0.42);
  B(GR, -1.22, 1.22, 0.06, 0.15, 0.42, 0.44); // toe band
  if (!far) for (const x of [-0.9, -0.45, 0, 0.45, 0.9]) B(IV2, x - 0.03, x + 0.03, 0.15, 0.76, 0.42, 0.45); // ribs of the bed
  B(IV2, -1.22, 1.22, 0.78, 0.86, -0.32, 0.46);
  B(ST, -1.21, 1.21, 0.86, 0.885, 0.02, 0.5); // front table
  B(ST, -1.21, 1.21, 0.86, 0.885, -0.3, -0.02);
  B(BL, -1.21, 1.21, 0.86, 0.89, -0.02, 0.02); // lower blade

  // ---- side housings (throat slot on the outer face), bolts, warning stripes, danger labels
  for (const [x0, x1, s] of [[-1.42, -1.22, -1], [1.22, 1.42, 1]]) {
    B(IV, x0, x1, 0.06, 1.6, -0.6, 0.55);
    const xo = s < 0 ? x0 : x1;
    B(BK, Math.min(xo, xo + s * 0.006), Math.max(xo, xo + s * 0.006), 0.86, 0.97, -0.42, 0.55);
    if (!far)
      for (const y of [0.25, 0.55, 1.15, 1.45]) for (const z of [-0.45, -0.15, 0.15, 0.42]) B(GY, Math.min(xo, xo + s * 0.015), Math.max(xo, xo + s * 0.015), y - 0.025, y + 0.025, z - 0.025, z + 0.025);
    stripes(x0 + 0.02, x1 - 0.02, 0.1, 0.78, 0.554);
    B(RE, x0 + 0.03, x1 - 0.03, 1.2, 1.34, 0.55, 0.553);
    if (!far) B(WH, x0 + 0.05, x1 - 0.05, 1.22, 1.27, 0.553, 0.555);
  }

  // ---- front support arms with T-slots, squaring arm with ruler
  for (const x of [-0.85, -0.28, 0.28, 0.85]) {
    const [a, b] = [x - 0.05, x + 0.05];
    hexa(IV2, [[a, 0.6, 0.42], [b, 0.6, 0.42], [b, 0.885, 0.42], [a, 0.885, 0.42], [a, 0.8, 0.85], [b, 0.8, 0.85], [b, 0.885, 0.85], [a, 0.885, 0.85]]);
    B(BK, x - 0.012, x + 0.012, 0.885, 0.888, 0.5, 0.85);
    if (!far) B(BK, x - 0.03, x + 0.03, 0.8, 0.885, 0.84, 0.851); // stop screw
  }
  B(ST, -1.21, -1.14, 0.885, 0.925, 0.02, 0.85);
  B(YE, -1.2, -1.15, 0.925, 0.927, 0.04, 0.84);
  if (!far) for (let z = 0.05; z < 0.84; z += 0.05) B(BK, -1.2, -1.18, 0.927, 0.928, z - 0.002, z + 0.002); // ruler marks

  // ---- ram, upper blade (raked), hold-down beam + cylinder row
  B(IV, -1.2, 1.2, 1.0, 1.58, -0.36, 0.05);
  B(GY, -1.2, 1.2, 0.97, 1.0, -0.1, 0.0);
  hexa(BL, [[-1.21, 0.94, -0.06], [1.21, 0.905, -0.06], [1.21, 0.97, -0.06], [-1.21, 0.97, -0.06], [-1.21, 0.94, -0.021], [1.21, 0.905, -0.021], [1.21, 0.97, -0.021], [-1.21, 0.97, -0.021]]);
  B(GR, -1.22, 1.22, 1.06, 1.16, 0.05, 0.2);
  for (let i = 0; i < 12; i++) {
    const x = -1.1 + i * 0.2;
    cyl(ST, "y", x, 0.125, 0.035, 0.92, 1.06, far ? 6 : 10);
    if (!far) B(BK, x - 0.04, x + 0.04, 0.895, 0.92, 0.09, 0.16);
  }

  // ---- finger guard: bars, bottom rail, striped top rail
  B(GY, -1.2, 1.2, 0.92, 0.935, 0.265, 0.29);
  if (!far) for (let x = -1.17; x <= 1.17; x += 0.06) B(GY, x - 0.005, x + 0.005, 0.935, 1.12, 0.272, 0.282);
  B(GY, -1.2, 1.2, 1.12, 1.16, 0.22, 0.296);
  stripes(-1.2, 1.2, 1.122, 1.158, 0.3);

  // ---- front cover with KOMATSU + machine number plates
  B(IV, -1.22, 1.22, 1.16, 1.6, 0.05, 0.22);
  B(GR, -0.55, 0.55, 1.36, 1.52, 0.22, 0.226);
  text(WH, "KOMATSU", 0.11, 0.98, 0, 1.39, 0.228);
  B(WH, 0.68, 1.12, 1.27, 1.4, 0.22, 0.226);
  text(BK, "SH-340-02", 0.06, 0.38, 0.9, 1.31, 0.228);
  B(RE, -1.12, -0.78, 1.27, 1.4, 0.22, 0.225);
  if (!far) {
    B(WH, -1.09, -0.81, 1.3, 1.37, 0.225, 0.226);
    text(RE, "DANGER", 0.04, 0.26, -0.95, 1.315, 0.227);
  }

  // ---- crown beam with green band
  B(IV, -1.42, 1.42, 1.6, 1.789, -0.6, 0.55);
  B(GR, -1.42, 1.42, 1.63, 1.67, 0.55, 0.556);

  // ---- back gauge + sheet chute
  for (const x of [-0.7, 0.7]) {
    B(GY, x - 0.04, x + 0.04, 0.8, 0.86, -0.88, -0.45);
    if (!far) cyl(ST, "z", x, 0.885, 0.016, -0.88, -0.45, 6); // lead screw
  }
  B(ST, -0.95, 0.95, 0.86, 0.96, -0.58, -0.52);
  B(GY, -0.95, 0.95, 0.96, 0.98, -0.6, -0.5);
  hexa(GY, [[-1.15, 0.78, -0.45], [1.15, 0.78, -0.45], [1.15, 0.8, -0.45], [-1.15, 0.8, -0.45], [-1.15, 0.42, -0.74], [1.15, 0.42, -0.74], [1.15, 0.44, -0.74], [-1.15, 0.44, -0.74]]);

  // ---- drive: crank cover, flywheel guard (-X), motor on a bracket behind, belt guard
  B(IV, -1.62, -1.42, 0.5, 1.65, -0.55, 0.15);
  cyl(GR, "x", 1.2, -0.3, 0.42, -1.86, -1.62, far ? 8 : 16);
  B(GR, -1.86, -1.62, 1.05, 1.45, -0.93, -0.3); // belt guard down to the motor pulley
  face(YE, [[-1.866, 1.42, -0.12], [-1.866, 1.3, -0.02], [-1.866, 1.3, -0.22]], [0, 1.3, -0.12]); // turning arrow
  B(GY, -1.62, -0.85, 1.0, 1.08, -0.93, -0.6);
  B(GR, -1.42, -1.22, 0.9, 1.08, -0.65, -0.6); // bracket to the housing
  cyl(MO, "x", 1.25, -0.75, 0.16, -1.6, -0.9, far ? 8 : 14);
  if (!far) for (const x of [-1.5, -1.4, -1.3, -1.2, -1.1, -1.0]) cyl(MO, "x", 1.25, -0.75, 0.172, x - 0.01, x + 0.01, 14); // cooling fins
  B(MO, -1.15, -1.0, 1.41, 1.5, -0.82, -0.68); // terminal box
  cyl(GY, "x", 1.25, -0.75, 0.05, -0.9, -0.84, 8); // fan cover hub

  // ---- control box (+X front) with buttons, foot pedal + cables
  const o = -0.12; // box below the SH-340-02 plate of the front cover
  B(GY, 1.3, 1.38, 0.06, 0.95 + o, 0.62, 0.7);
  B(IV, 1.12, 1.445, 0.95 + o, 1.5 + o, 0.56, 0.78);
  B(GR, 1.12, 1.445, 1.47 + o, 1.5 + o, 0.56, 0.785);
  if (!far) {
    B(WH, 1.15, 1.41, 1.38 + o, 1.45 + o, 0.78, 0.782);
    text(BK, "SH-340-02", 0.035, 0.24, 1.28, 1.4 + o, 0.783);
    cyl(GR, "z", 1.18, 1.3 + o, 0.018, 0.78, 0.8, 8);
    cyl(BK, "z", 1.25, 1.3 + o, 0.018, 0.78, 0.8, 8);
    cyl(WH, "z", 1.32, 1.3 + o, 0.012, 0.78, 0.795, 8);
    cyl(YE, "z", 1.37, 1.3 + o, 0.025, 0.78, 0.785, 8);
    cyl(RE, "z", 1.37, 1.3 + o, 0.035, 0.785, 0.81, 10); // emergency stop
    for (const [i, c] of [GR, RE, YE].entries()) cyl(c, "z", 1.18 + i * 0.07, 1.18 + o, 0.015, 0.78, 0.79, 8); // pilot lamps
    B(BK, 1.15, 1.25, 1.02 + o, 1.1 + o, 0.78, 0.79); // selector
    B(BK, 1.33, 1.37, 0.06, 0.95 + o, 0.7, 0.73); // conduit to the floor
  }
  B(YE, 0.4, 0.72, 0, 0.04, 0.55, 0.84); // pedal base
  B(YE, 0.4, 0.72, 0.04, 0.2, 0.55, 0.6); // hood
  for (const x of [0.4, 0.7]) B(YE, x, x + 0.02, 0.04, 0.2, 0.6, 0.78);
  hexa(BK, [[0.43, 0.05, 0.78], [0.69, 0.05, 0.78], [0.69, 0.07, 0.78], [0.43, 0.07, 0.78], [0.43, 0.1, 0.6], [0.69, 0.1, 0.6], [0.69, 0.12, 0.6], [0.43, 0.12, 0.6]]);
  if (!far) k.wire(BK, [0.56, 0.02, 0.55], [0.3, 0.02, 0.44], 0.012);
  return k;
}

function writeGlb(file, prims) {
  const json = { asset: { version: "2.0", generator: "model-line-machine-shear.mjs" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
  const bins = [];
  let off = 0;
  const add = (arr, type, target, extra = {}) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, target });
    off += b.length;
    bins.push(b);
    return json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: arr instanceof Float32Array ? 5126 : 5125, count: arr.length / (type === "VEC3" ? 3 : 1), type, ...extra }) - 1;
  };
  for (const { name, mat, P, N, Col, I } of prims) {
    const min = [0, 1, 2].map((a) => Math.min(...P.filter((_, i) => i % 3 === a))), max = [0, 1, 2].map((a) => Math.max(...P.filter((_, i) => i % 3 === a)));
    const attributes = { POSITION: add(Float32Array.from(P), "VEC3", 34962, { min, max }) };
    if (N) attributes.NORMAL = add(Float32Array.from(N), "VEC3", 34962);
    if (Col) attributes.COLOR_0 = add(Float32Array.from(Col), "VEC3", 34962);
    json.materials.push(mat);
    json.meshes.push({ name, primitives: [{ attributes, indices: add(Uint32Array.from(I), "SCALAR", 34963), material: json.materials.length - 1 }] });
    json.scenes[0].nodes.push(json.nodes.push({ name, mesh: json.meshes.length - 1 }) - 1);
  }
  json.buffers.push({ byteLength: off });
  const js = Buffer.from(JSON.stringify(json));
  const pad = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20), bh = Buffer.alloc(8);
  head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + pad.length + off, 8); head.writeUInt32LE(pad.length, 12); head.write("JSON", 16);
  bh.writeUInt32LE(off, 0); bh.write("BIN\0", 4);
  fs.writeFileSync(file, Buffer.concat([head, pad, bh, ...bins]));
}

function main() {
  // near: one node per colour, every triangle its own 3 vertices + flat normal (like model-line-equip.mjs)
  const near = shear(kit()).out("KomatsuShear").map(({ pos, I, mat }) => {
    const P = [], N = [];
    for (let i = 0; i < I.length; i += 3) {
      const v = [I[i], I[i + 1], I[i + 2]].map((j) => [pos[3 * j], pos[3 * j + 1], pos[3 * j + 2]]);
      const n = cross(sub(v[1], v[0]), sub(v[2], v[0])), l = Math.hypot(...n);
      for (const p of v) { P.push(...p); N.push(...n.map((x) => x / l)); }
    }
    const name = `KS_${mat.name.slice(5)}`; // NEW_#rrggbb -> KS_rrggbb
    return { name, mat: { name, pbrMetallicRoughness: { baseColorFactor: mat.pbrMetallicRoughness.baseColorFactor, metallicFactor: 0.1, roughnessFactor: 0.7 } }, P, N, I: Array.from({ length: P.length / 3 }, (_, i) => i) };
  });
  // far: ONE primitive, world positions + vertex colours, no normals (what model-line-lod.mjs bakes for the engine)
  const P = [], Col = [], I = [];
  for (const { pos, I: idx, mat } of shear(kit(), true).out("lod")) {
    const s = P.length / 3, c = mat.pbrMetallicRoughness.baseColorFactor.slice(0, 3);
    P.push(...pos);
    for (let i = 0; i < pos.length / 3; i++) Col.push(...c);
    I.push(...Array.from(idx, (j) => j + s));
  }
  const tris = near.reduce((t, p) => t + p.I.length / 3, 0), farTris = I.length / 3;
  const all = near.flatMap((p) => p.P);
  const b = [0, 1, 2, 0, 1, 2].map((a, i) => Math.round((i < 3 ? Math.min : Math.max)(...all.filter((_, j) => j % 3 === a)) * 1000) / 1000);
  // self-check: same footprint as the old SH-340-02 (catalog row) and a sane triangle budget
  const OLD = [-1.875, 0, -0.93, 1.445, 1.789, 0.85];
  if (b.some((v, i) => Math.abs(v - OLD[i]) > 0.06)) throw new Error(`footprint moved: ${b} vs ${OLD}`);
  if (tris > 15000 || farTris > tris / 3) throw new Error(`too many triangles: ${tris} near / ${farTris} far`);
  fs.mkdirSync(path.join(outDir, "lod"), { recursive: true });
  // Draco like every catalog machine (the page and robotLine.test.ts read them that way)
  const tmp = path.join(os.tmpdir(), "KomatsuShear-raw.glb");
  writeGlb(tmp, near);
  execFileSync("npx", ["-y", "@gltf-transform/cli", "draco", `"${tmp}"`, `"${path.join(outDir, "KomatsuShear.glb")}"`], { shell: true });
  writeGlb(path.join(outDir, "lod", "KomatsuShear.glb"), [{ name: "lod", mat: { name: "opaque", pbrMetallicRoughness: {} }, P, Col, I }]);
  const r = (v) => Math.round(v * 1000) / 1000;
  console.log(JSON.stringify({ b, w: r(b[3] - b[0]), d: r(b[5] - b[2]), h: r(b[4] - b[1]), tris, farTris }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
