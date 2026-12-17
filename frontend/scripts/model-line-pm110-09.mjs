// PM-110-09 (AMADA TORC-PAC 110 at the end of ZONE M): what the model of the plant file lacks, drawn from นนท์'s photos (2026-12-17)
//   node scripts/model-line-pm110-09.mjs [<folder with the original Press_PM_110_09.glb>]   then model-line-lod.mjs (far LOD) and model-line-thumb.mjs Press_PM_110_09
//   original GLB -> public/model-line/Press_PM_110_09.glb · run it again after model-line-catalog.mjs copied the original over it
//   Press axes: front = +Z, the side to the walkway (north in the plant) = +X. Slide, die, pivot and outer size stay (playData.json, pressRig.ts).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { letters } from "./model-line-equip.mjs";

const FILE = "Press_PM_110_09.glb";
const src = process.argv[2] ?? "C:/Users/pongp/Desktop/WorkMe/อื่นๆ/12. CHR-Nexus Tool/3. Model Line/Phase5/data/models";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "model-line", FILE);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pm11009-"));
const cli = (...a) => execFileSync("npx", ["-y", "@gltf-transform/cli", ...a.map((v) => `"${v}"`)], { shell: true });
cli("copy", path.join(src, FILE), path.join(tmp, "a.glb")); // takes Draco off
const raw = fs.readFileSync(path.join(tmp, "a.glb"));
const jl = raw.readUInt32LE(12);
const j = JSON.parse(raw.subarray(20, 20 + jl).toString());
if (j.nodes.some((n) => /_N[A-Z]\w+$/.test(n.name ?? ""))) throw new Error(`${src}: not the original, it has the added parts already`);

// ---- shapes: node name -> material + triangles
const nodes = new Map();
const tri = (name, mat, ...p) => { const n = nodes.get(name) ?? { mat, pos: [] }; nodes.set(name, n); n.pos.push(...p.flat()); };
const quad = (name, mat, a, b, c, d) => { tri(name, mat, a, b, c); tri(name, mat, a, c, d); };
const box = (name, mat, x0, x1, y0, y1, z0, z1) => {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  for (const f of [[1, 2, 6, 5], [0, 4, 7, 3], [3, 7, 6, 2], [0, 1, 5, 4], [4, 5, 6, 7], [0, 3, 2, 1]]) quad(name, mat, ...f.map((i) => v[i]));
};
/** (u to the right as one looks at it, y, w out of it) on the side to the walkway / on a front */
const side = (x, z = 0) => (u, y, w = 0) => [x + w, y, z - u];
const front = (z, x = 0) => (u, y, w = 0) => [x + u, y, z + w];
const card = (name, mat, m, u0, u1, y0, y1, w = 0) => quad(name, mat, m(u0, y0, w), m(u1, y0, w), m(u1, y1, w), m(u0, y1, w));
/** round plate, t thick, with a rim */
const disc = (name, mat, m, u, y, r, t, n = 18, w = 0) => {
  const p = (i, q) => m(u + r * Math.cos((i * 2 * Math.PI) / n), y + r * Math.sin((i * 2 * Math.PI) / n), q);
  for (let i = 0; i < n; i++) { tri(name, mat, m(u, y, w + t), p(i, w + t), p(i + 1, w + t)); quad(name, mat, p(i, w), p(i + 1, w), p(i + 1, w + t), p(i, w + t)); }
};
const text = (name, mat, m, str, size, u, y, w, width) => { for (const t of letters(str, size, width)) tri(name, mat, ...t.map(([a, b]) => m(u + a, y + b, w))); };
/** hose through points (Catmull-Rom), ends open · cut in short pieces (hairline gaps): too small for the far LOD, so it drops them */
const hose = (name, mat, pts, r, sides = 5, steps = 4) => {
  const line = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    for (let s = 0; s < steps; s++) { const t = s / steps; line.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
  }
  line.push(pts.at(-1));
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let e = [0.31, 0.2, 0.93];
  const rings = line.map((p, i) => {
    const t = unit((line[i + 1] ?? p).map((v, k) => v - (line[i - 1] ?? p)[k]));
    const f = unit(cross(t, e));
    e = cross(f, t); // carried along: the hose does not twist
    return Array.from({ length: sides }, (_, n) => { const [c, s] = [Math.cos((n * 2 * Math.PI) / sides), Math.sin((n * 2 * Math.PI) / sides)]; return p.map((v, k) => v + r * (f[k] * c + unit(e)[k] * s)); });
  });
  for (let i = 1; i < rings.length; i++) for (let n = 0; n < sides; n++) { const m = (n + 1) % sides; const cut = (a, b) => a.map((v, k) => v + (b[k] - v) * 0.005); quad(name, mat, rings[i - 1][n], rings[i - 1][m], cut(rings[i][m], rings[i - 1][m]), cut(rings[i][n], rings[i - 1][n])); }
};
/** frame with expanded metal, seen from both sides */
const meshed = (frame, wire, m, u0, u1, y0, y1, t = 0.022) => {
  const bar = (a, b, c, d) => { const v = [m(a, c, -t / 2), m(b, d, t / 2)]; box(frame, "orange", ...[0, 1, 2].flatMap((k) => [Math.min(v[0][k], v[1][k]), Math.max(v[0][k], v[1][k])])); };
  bar(u0, u0 + t, y0, y1); bar(u1 - t, u1, y0, y1); bar(u0 + t, u1 - t, y0, y0 + t); bar(u0 + t, u1 - t, y1 - t, y1);
  const [a, b, c, d] = [u0 + t, u1 - t, y0 + t, y1 - t];
  const g = 0.06;
  for (const e of [-1, 1]) for (let s = g / 2; s < b - a + d - c; s += g) {
    // diagonal u + y = s, cut to the frame
    const [p, q] = [Math.max(0, s - (d - c)), Math.min(b - a, s)];
    const at = (u, o, w) => m(e > 0 ? a + u : b - u, c + (s - u) + o, w);
    for (const f of [-1, 1]) {
      const l = [at(p, -0.006, f * 0.001), at(q, -0.006, f * 0.001), at(q, 0.006, f * 0.001), at(p, 0.006, f * 0.001)];
      quad(wire, "mesh_orange", ...(f * e > 0 ? l : l.reverse()));
    }
  }
};

// ---- side to the walkway
const X = 0.45; // skin of the body
const wall = side(X);
// name plate AMADA: black arch with the red ball, "MADA", small line over it
box("NPlate", "paint_cream", X - 0.01, X + 0.014, 2.43, 2.69, -0.8, -0.14);
{
  const m = side(X + 0.014, -0.14);
  const [cx, cy, r, b] = [0.11, 2.535, 0.07, 0.026];
  const p = (a, q) => m(cx + q * Math.cos(a), cy + q * Math.sin(a), 0.006);
  for (let i = 0; i < 10; i++) { const [a, c] = [(i * Math.PI) / 10, ((i + 1) * Math.PI) / 10]; quad("NLogo", "black", p(a, r - b), p(a, r), p(c, r), p(c, r - b)); }
  for (const e of [-1, 1]) card("NLogo", "black", m, ...(e < 0 ? [cx - r, cx - r + b] : [cx + r - b, cx + r]), cy - 0.075, cy, 0.006);
  card("NLogo", "black", m, cx - r + b, cx + r - b, cy - 0.06, cy - 0.045, 0.006);
  disc("NLogoBall", "btn_red", m, cx, cy + 0.002, 0.038, 0.012, 14);
  text("NLogo", "black", m, "MADA", 0.105, 0.405, 2.463, 0.006, 0.4);
  text("NLogoSmall", "black", m, "MANUFACTURED BY", 0.032, 0.39, 2.638, 0.005, 0.42);
}
// round yellow badge, holes of the crane eyes, target sticker
disc("NBadge", "slide_col", wall, 0.47, 2.83, 0.075, 0.01, 20);
disc("NBadgeRing", "yellow", wall, 0.47, 2.83, 0.058, 0.014, 18);
text("NBadgeInk", "black", wall, "AMADA", 0.022, 0.47, 2.835, 0.018, 0.09);
card("NBadgeInk", "black", wall, 0.44, 0.5, 2.815, 2.822, 0.018);
for (const [z, y] of [[-0.02, 2.9], [-0.78, 2.88], [-0.25, 2.32]]) disc("NEye", "dark_panel", side(X, z), 0, y, 0.026, 0.004, 10);
disc("NSpot", "black", side(X, 0.3), 0, 1.76, 0.032, 0.004, 14);
disc("NSpotIn", "panel_white", side(X, 0.3), 0, 1.76, 0.022, 0.007, 12);
disc("NSpotDot", "black", side(X, 0.3), 0, 1.76, 0.01, 0.01, 8);
// duct along the crown, channel box under it, cables to the open box
box("NDuct", "paint_cream", X - 0.01, X + 0.06, 2.55, 2.63, -0.12, 0.62);
box("NChannel", "paint_cream", X - 0.01, X + 0.09, 1.98, 2.68, -0.12, 0.06);
box("NChannelLid", "panel_white", X + 0.09, X + 0.1, 2.0, 2.66, -0.105, 0.045);
for (const y of [2.04, 2.62]) box("NChannelClip", "chrome", X + 0.1, X + 0.106, y, y + 0.02, -0.03, -0.01);
hose("NCord", "panel_white", [[X + 0.02, 2.5, -0.12], [X + 0.03, 2.38, -0.19], [X + 0.02, 2.22, -0.15], [X + 0.02, 2.08, -0.12]], 0.013);
hose("NCable", "grey", [[X + 0.05, 2.1, 0.06], [X + 0.05, 2.02, 0.16], [X + 0.05, 2.06, 0.27], [X + 0.05, 2.0, 0.36]], 0.008);
hose("NCable", "black", [[X + 0.05, 2.16, 0.06], [X + 0.04, 2.2, 0.16], [X + 0.05, 2.12, 0.28], [X + 0.06, 2.1, 0.36]], 0.006);
// open square box beside the slide: brown inside, cream rim
{
  const m = front(0.668);
  card("NBoxInside", "dark_panel", m, 0.48, 0.7, 1.83, 2.09, 0.012);
  for (const [a, b, c, d] of [[0.45, 0.73, 1.8, 1.83], [0.45, 0.73, 2.09, 2.12], [0.45, 0.48, 1.83, 2.09], [0.7, 0.73, 1.83, 2.09]]) box("NBoxRim", "panel_white", a, b, c, d, 0.665, 0.7);
  box("NBoxShelf", "grey", 0.49, 0.69, 1.835, 1.85, 0.675, 0.695);
}
// control cabinet: cream, door to the walkway; its front is the orange strip with the knobs
const [K0, K1, KY0, KY1, KB, KF] = [X - 0.01, 0.8, 1.1, 2.02, -0.9, -0.26];
box("NCabinet", "paint_cream", K0, K1, KY0, KY1, KB, KF);
{
  const m = side(K1, KF);
  box("NDoor", "panel_white", K1, K1 + 0.018, KY0 + 0.03, KY1 - 0.03, KB + 0.03, KF - 0.03);
  box("NDoorLock", "chrome", K1 + 0.018, K1 + 0.034, 1.5, 1.62, KF - 0.1, KF - 0.075);
  for (const y of [1.2, 1.84]) box("NDoorHinge", "grey", K1 + 0.01, K1 + 0.026, y, y + 0.08, KB + 0.012, KB + 0.034);
  card("NPaper", "panel_white", m, 0.1, 0.22, 1.8, 1.95, 0.022);
  for (let i = 0; i < 5; i++) card("NPaperInk", "grey", m, 0.115, 0.205 - (i % 2) * 0.02, 1.825 + i * 0.023, 1.831 + i * 0.023, 0.025);
  const p = front(KF, (K0 + K1) / 2);
  const h = (K1 - K0) / 2;
  box("NPanel", "orange", K0 + 0.005, K1 - 0.005, KY0 + 0.01, KY1 - 0.01, KF, KF + 0.03);
  box("NPanelBox", "grey", K1 - 0.3, K1 - 0.04, KY0 + 0.03, KY0 + 0.24, KF + 0.03, KF + 0.06);
  card("NPanelSheet", "panel_white", p, -h + 0.05, -0.01, 1.4, 1.44, 0.034);
  // two columns of knobs, lamps between them
  const C = [["black", 0.024], ["btn_green", 0.018], ["black", 0.024], ["btn_red", 0.022], ["black", 0.02], ["amber", 0.016], ["black", 0.024], ["black", 0.02]];
  C.forEach(([c, r], i) => {
    const y = 1.94 - i * 0.068;
    for (const e of [-1, 1]) { const q = e < 0 ? [c, r] : C[(i * 3 + 2) % 8]; disc("NKnobRing", "chrome", p, e * 0.075, y, q[1] + 0.008, 0.034, 6); disc(`NKnob${q[0].replace(/\W/g, "")}`, q[0], p, e * 0.075, y, q[1], 0.026, 8, 0.034); }
    if (i % 2) disc("NKnobLamp", "panel_white", p, 0, y, 0.012, 0.04, 8);
  });
  box("NMeter", "dial_face", (K0 + K1) / 2 - 0.1, (K0 + K1) / 2 + 0.02, 1.3, 1.36, KF + 0.03, KF + 0.042);
}
// mesh guard at the bed: wing beside the slide (was a closed plate up to the open box) + two leaves along the bed
const TOP = 1.7;
meshed("GuardRFrame", "GuardRMesh", front(0.569), 0.42, 0.77, 1.0, TOP); // its front edge (z 0.58) is in playData.json
meshed("NGuardFrame", "NGuardMesh", side(0.76, 0.545), 0, 0.3, 1.0, TOP);
meshed("NGuardFrame", "NGuardMesh", side(0.76, 0.245), 0, 0.3, 1.0, TOP);
box("NGuardLock", "grey", 0.772, 0.79, 1.3, 1.38, 0.225, 0.265);
box("NGuardFoot", "orange", 0.44, 0.775, 0.93, 1.0, -0.06, 0.575);
// light curtain post in front of it: cream box, black strip with the orange eye to the slide
box("NCurtainArm", "grey", 0.6, 0.73, 0.9, 0.94, 0.86, 0.92);
box("NCurtainPost", "paint_cream", 0.67, 0.76, 0.84, 1.42, 0.83, 0.95);
box("NCurtainEye", "black", 0.655, 0.67, 0.87, 1.4, 0.855, 0.925);
box("NCurtainFace", "black", 0.69, 0.74, 0.87, 1.4, 0.95, 0.957);
for (const y of [0.87, 1.36]) box("NCurtainCap", "orange", 0.684, 0.746, y, y + 0.04, 0.95, 0.962);
// hoses: from the cabinet into the foot, air hoses at the bed, one loop hanging on the apron
for (let i = 0; i < 4; i++) hose("NHose", i === 2 ? "grey" : "black", [[0.56 + i * 0.05, 1.1, -0.42 - i * 0.1], [0.58 + i * 0.05, 0.9 - (i % 2) * 0.1, -0.4 - i * 0.07], [0.66 + (i % 2) * 0.05, 0.62, -0.3 - i * 0.05], [0.62, 0.36 - i * 0.04, -0.2 - i * 0.06], [0.57, 0.3 - i * 0.04, -0.2 - i * 0.06]], 0.013 - (i % 2) * 0.004);
hose("NAir", "slide_col", [[0.6, 0.92, -0.1], [0.68, 0.84, 0.02], [0.66, 0.76, 0.2], [0.69, 0.84, 0.4], [0.64, 0.9, 0.6]], 0.01);
hose("NAir2", "black", [[0.6, 0.88, 0.05], [0.67, 0.74, 0.12], [0.66, 0.68, 0.3], [0.66, 0.78, 0.5], [0.66, 0.88, 0.66]], 0.009);
hose("NLoop", "panel_white", Array.from({ length: 10 }, (_, i) => [0.67 + (i % 2) * 0.008, 0.8 + 0.085 * Math.cos(i * 0.785), 0.6 + 0.085 * Math.sin(i * 0.785)]), 0.008, 5, 2);
hose("NFloorHose", "grey", [[0.57, 0.12, 0.3], [0.74, 0.03, 0.4], [0.86, 0.016, 0.1], [0.8, 0.016, -0.3], [0.57, 0.05, -0.5]], 0.014);

// ---- front: fluorescent lamp over the slide, coil under the bed
box("NFrontLamp", "grey", -0.42, 0.42, 2.19, 2.235, 0.86, 0.94);
box("NFrontLampTube", "panel_white", -0.4, 0.4, 2.155, 2.19, 0.875, 0.925);
for (const x of [-0.42, 0.4]) { box("NFrontLampEnd", "panel_white", x, x + 0.02, 2.15, 2.24, 0.855, 0.945); box("NFrontLampArm", "grey", x, x + 0.02, 2.235, 2.42, 0.89, 0.91); box("NFrontLampArm", "grey", x, x + 0.02, 2.4, 2.42, 0.69, 0.91); }
// the foot is open between its legs
card("NFootHole", "dark_panel", front(0.67), -0.3, 0.3, 0.02, 0.37, 0.004);
for (const e of [-1, 1]) { const m = front(0.67); tri("NFootLeg", "paint_cream", ...(e < 0 ? [m(-0.3, 0.02, 0.008), m(-0.24, 0.37, 0.008), m(-0.3, 0.37, 0.008)] : [m(0.3, 0.02, 0.008), m(0.3, 0.37, 0.008), m(0.24, 0.37, 0.008)])); disc("NFootBolt", "grey", m, e * 0.45, 0.16, 0.022, 0.014, 6); }
for (let i = 0; i < 5; i++) hose("NCoil", i % 2 ? "grey" : "panel_white", [[-0.2, 0.085 + i * 0.044, 0.62], ...Array.from({ length: 9 }, (_, n) => [-0.2 * Math.cos((n * Math.PI) / 8), 0.085 + i * 0.044, 0.67 + 0.15 * Math.sin((n * Math.PI) / 8)]), [0.2, 0.085 + i * 0.044, 0.62]], 0.021, 6, 1);
for (const x of [-0.215, 0.195]) box("NCoilPost", "paint_cream", x, x + 0.02, 0.03, 0.36, 0.8, 0.82);
for (const y of [0.04, 0.31]) box("NCoilPost", "paint_cream", -0.195, 0.195, y, y + 0.02, 0.825, 0.84);

// ---- into the file: the old white column with the yellow lid + its lamps stood where the guard is, the closed guard plate is replaced
const GONE = /_(LampColumn|LampBtn(\.\d+)?|GuardR(Mesh|Post|Rail)(\.\d+)?)$/;
const top = j.nodes.findIndex((n) => n.name === "model");
const gone = new Set(j.nodes.flatMap((n, i) => (GONE.test(n.name ?? "") ? [i] : [])));
if (gone.size !== 9 || top < 0) throw new Error(`the original has changed: ${gone.size} of 9 old parts found`);
j.nodes[top].children = j.nodes[top].children.filter((i) => !gone.has(i));
const bin = [Buffer.from(raw.subarray(28 + jl, 28 + jl + raw.readUInt32LE(20 + jl)))];
let size = bin[0].length;
const put = (a, type, extra = {}) => {
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  j.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length });
  bin.push(b);
  size += b.length;
  return j.accessors.push({ bufferView: j.bufferViews.length - 1, componentType: 5126, count: a.length / 3, type, ...extra }) - 1;
};
let added = 0;
const B = [-0.87, 0, -0.93, 1.2, 3.55, 1.1]; // size of the original = catalog.ts
for (const [name, { mat, pos }] of nodes) {
  const material = j.materials.findIndex((m) => m.name === mat);
  if (material < 0) throw new Error("no material " + mat);
  const P = Float32Array.from(pos);
  const N = new Float32Array(P.length);
  const [min, max] = [[9, 9, 9], [-9, -9, -9]];
  for (let i = 0; i < P.length; i += 9) {
    const [a, b] = [1, 2].map((t) => [0, 1, 2].map((c) => P[i + t * 3 + c] - P[i + c]));
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(...n) || 1;
    for (let t = 0; t < 9; t++) N[i + t] = n[t % 3] / l;
  }
  P.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
  if (P.some((v) => !Number.isFinite(v)) || min.some((v, c) => v < B[c] - 0.001) || max.some((v, c) => v > B[c + 3] + 0.001)) throw new Error(`${name} sticks out of the machine: ${min} .. ${max}`);
  added += P.length / 9;
  const mesh = j.meshes.push({ name: `PM11009_${name}`, primitives: [{ attributes: { POSITION: put(P, "VEC3", { min, max }), NORMAL: put(N, "VEC3") }, material, mode: 4 }] }) - 1;
  j.nodes[top].children.push(j.nodes.push({ name: `PM11009_${name}`, mesh }) - 1);
}
if (added > 6000) throw new Error(`${added} triangles added, at most 6000`);
j.buffers = [{ byteLength: size }];
const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
const [J, D] = [pad(Buffer.from(JSON.stringify(j)), 32), pad(Buffer.concat(bin), 0)];
const head = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(t, 4, "latin1"); return b; };
const start = Buffer.alloc(12);
start.write("glTF", 0, "latin1");
start.writeUInt32LE(2, 4);
start.writeUInt32LE(28 + J.length + D.length, 8);
fs.writeFileSync(path.join(tmp, "b.glb"), Buffer.concat([start, head(J.length, "JSON"), J, head(D.length, "BIN\0"), D]));
cli("prune", path.join(tmp, "b.glb"), path.join(tmp, "c.glb")); // the old parts go out of the file too
cli("weld", path.join(tmp, "c.glb"), path.join(tmp, "d.glb"));
cli("draco", path.join(tmp, "d.glb"), out);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${FILE}: ${added} triangles added in ${nodes.size} nodes, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
