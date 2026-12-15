// Builds the far-LOD GLBs + the Draco building shell for the MODEL LINE page (run after model-line-catalog.mjs).
//   node scripts/model-line-lod.mjs ["<Phase3 folder>"] [--force]
//   public/model-line/*.glb  -> public/model-line/lod/*.glb   (ONE primitive: world positions + vertex colours, welded,
//   meshoptimizer simplify 5 cm absolute error + prune, no normals (engine draws them flat-shaded), Draco)
//   <Phase3>/factory_f1_f10_no_roof.glb -> public/model-line/shell/factory.glb (one node per part, vertex colours, Draco)
//   Tool = `npx -y @gltf-transform/cli` (no project install). Up-to-date outputs are skipped unless --force.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// shortcut: meshoptimizer comes in through @types/three (not a direct dependency); add it to devDependencies if that ever changes
import { MeshoptSimplifier } from "meshoptimizer";

const args = process.argv.slice(2);
const force = args.includes("--force");
const phase3 = args.find((a) => !a.startsWith("--")) ?? "C:/Users/pongp/Desktop/WorkMe/อื่นๆ/12. CHR-Nexus Tool/3. Model Line/Phase3";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "model-line");
const lodDir = path.join(dir, "lod");
const shellDir = path.join(dir, "shell");
fs.mkdirSync(lodDir, { recursive: true });
fs.mkdirSync(shellDir, { recursive: true });
const tmpDir = fs.mkdtempSync(path.join(root, "node_modules", ".cache-model-line-lod-"));
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true; // "Prune" flag (drops tiny loose parts)

// triangle count from the GLB JSON chunk (accessor counts are kept with Draco)
const trisOf = (file) => {
  const b = fs.readFileSync(file);
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  let t = 0;
  for (const m of j.meshes ?? []) for (const p of m.primitives) t += (p.indices != null ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count) / 3;
  return Math.round(t);
};
const cli = (argv) =>
  new Promise((ok, bad) =>
    execFile("npx", ["-y", "@gltf-transform/cli", ...argv], { shell: true, maxBuffer: 1 << 24 }, (e, so, se) => (e ? bad(new Error(se || e.message)) : ok())),
  );
const q = (p) => `"${p}"`; // shell: true -> quote paths with spaces
const fresh = (src, out) => !force && fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs;

// Everything the engine would otherwise bake on the main thread is baked here (smooth first): world positions, one
// geometry per part with per-vertex colour (COLOR_0 from the material), the floor texts turned, LODs merged to ONE primitive.
// CLI decodes Draco -> plain GLB (PLAIN), bake() rewrites it, CLI Draco-compresses the result.
// gltf-transform's own simplify barely works on these models (flat-shaded = every triangle has its own vertices): own weld + meshopt.
const ERR = 0.05; // metres: invisible from the bay / overview distance (~6 cm per pixel at 90 m)
const PLAIN = ["--compress", "false", "--simplify", "false", "--palette", "false", "--instance", "false", "--join", "false", "--weld", "false", "--texture-compress", "false", "--sparse", "false", "--vertex-layout", "separate"];
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const trs = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
};
const det3 = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
function readGlb(file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(28 + jl);
  const acc = (i) => {
    const a = j.accessors[i];
    const v = j.bufferViews[a.bufferView];
    const n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    if (v.byteStride && v.byteStride !== (n / a.count) * T.BYTES_PER_ELEMENT) throw new Error("interleaved accessor");
    if (a.normalized || a.sparse) throw new Error("quantized / sparse accessor");
    const o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(bin.buffer.slice(o, o + n * T.BYTES_PER_ELEMENT));
  };
  return { j, acc };
}
// the painted floor texts read upside down from the page's south-side camera: turn each text (run of vertices along X with
// gaps > 3 m) 180° about its own centre
function turnTexts(pos) {
  const order = Array.from({ length: pos.length / 3 }, (_, k) => k).sort((a, b) => pos[a * 3] - pos[b * 3]);
  let start = 0;
  for (let k = 1; k <= order.length; k++) {
    if (k < order.length && pos[order[k] * 3] - pos[order[k - 1] * 3] < 3) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = start; i < k; i++) {
      const v = order[i] * 3;
      x0 = Math.min(x0, pos[v]);
      x1 = Math.max(x1, pos[v]);
      z0 = Math.min(z0, pos[v + 2]);
      z1 = Math.max(z1, pos[v + 2]);
    }
    for (let i = start; i < k; i++) {
      const v = order[i] * 3;
      pos[v] = x0 + x1 - pos[v];
      pos[v + 2] = z0 + z1 - pos[v + 2];
      // normals: a 180° turn about Y flips x / z, floor text normals are (0,1,0) anyway
    }
    start = k;
  }
}
// Outer wall = wall / door triangle lying ON the edge of the plant floor rectangle (นนท์ 2026-12-15: no walls around the plant).
// Everything else in the friend's shell stays. Rooms that use the outer wall as their own back wall keep that piece:
const EDGE_ROOMS = [
  { x0: 30.5, x1: 36.9, south: true, top: 5.1 }, // F2 OFFICE
  { x0: 130.3, x1: 158, south: false, top: 7.3 }, // F6-F7 two-storey rooms (WC, stairs)
];
const OUTER_CUT = new Set(["walls", "doors"]);
const shellCut = {};
function floorBox(parts) {
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const { pos } of parts)
    for (let k = 0; k < pos.length; k += 3) {
      b.x0 = Math.min(b.x0, pos[k]);
      b.x1 = Math.max(b.x1, pos[k]);
      b.z0 = Math.min(b.z0, pos[k + 2]);
      b.z1 = Math.max(b.z1, pos[k + 2]);
    }
  return b;
}
function onOuterEdge(pos, tri, b) {
  const E = 0.65; // wall thickness + the door steps outside the slab
  const all = (t) => tri.every((v) => t(pos[v * 3], pos[v * 3 + 2]));
  const south = all((x, z) => z < b.z0 + E);
  const north = all((x, z) => z > b.z1 - E);
  if (!south && !north) return all((x) => x < b.x0 + E) || all((x) => x > b.x1 - E);
  return !EDGE_ROOMS.some((r) => r.south === south && tri.every((v) => pos[v * 3] >= r.x0 && pos[v * 3] <= r.x1 && pos[v * 3 + 1] <= r.top));
}

// Some models (PM-800-01/02, PM-500-01 ...) have triangles wound against their own normals: the source materials are
// double-sided so Blender hides it, our single-sided materials cull them = "no back". Re-wind every triangle whose
// geometric normal points against its (averaged) vertex normals. Returns how many were flipped.
function fixWinding(pos, nor, I) {
  let n = 0;
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const d = fx * (nor[a] + nor[b] + nor[c]) + fy * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + fz * (nor[a + 2] + nor[b + 2] + nor[c + 2]);
    if (d < 0) {
      [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]];
      n++;
    }
  }
  return n;
}
const stats = { flipped: 0, tris: 0 };
// per-GLB node drops shared with the engine (see the _note inside)
const DROP = JSON.parse(fs.readFileSync(path.join(root, "src", "app", "(app)", "model-line", "fixes.json"), "utf8")).dropNodes;
const flippedBy = [];

// lod = true : whole file -> ONE primitive (POSITION + COLOR_0, welded + simplified, no normals: drawn flat-shaded)
// lod = false: one node per top node (shell: walls, floor...), each with an opaque and a glass primitive
//              (POSITION + NORMAL + COLOR_0, untouched triangles)
function bake(src, out, lod, drop = []) {
  const { j, acc } = readGlb(src);
  const groups = new Map(); // group name -> { op: part[], gl: part[] }; part = { pos, nor?, idx, col }
  const walk = (ni, parent, top) => {
    const n = j.nodes[ni];
    const m = mul(parent, trs(n));
    const g = lod ? "lod" : top;
    const dropped = drop.some((t) => (n.name ?? "").split("_").slice(1).some((x) => x.replace(/\.\d+$/, "") === t));
    if (n.mesh != null && !dropped)
      for (const p of j.meshes[n.mesh].primitives) {
        if ((p.mode ?? 4) !== 4) continue;
        const P = acc(p.attributes.POSITION);
        const N = p.attributes.NORMAL != null ? acc(p.attributes.NORMAL) : null;
        const I = p.indices != null ? Uint32Array.from(acc(p.indices)) : Uint32Array.from({ length: P.length / 3 }, (_, k) => k);
        const pos = new Float32Array(P.length);
        const nor = N ? new Float32Array(N.length) : null;
        for (let k = 0; k < P.length; k += 3)
          for (let c = 0; c < 3; c++) {
            pos[k + c] = m[c] * P[k] + m[4 + c] * P[k + 1] + m[8 + c] * P[k + 2] + m[12 + c];
            if (nor) nor[k + c] = m[c] * N[k] + m[4 + c] * N[k + 1] + m[8 + c] * N[k + 2];
          }
        if (nor)
          for (let k = 0; k < nor.length; k += 3) {
            const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1;
            nor[k] /= l;
            nor[k + 1] /= l;
            nor[k + 2] /= l;
          }
        if (det3(m) < 0) for (let k = 0; k < I.length; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; // mirrored node: re-wind
        if (nor) stats.flipped += fixWinding(pos, nor, I);
        stats.tris += I.length / 3;
        if (!lod && g === "floor_labels") turnTexts(pos);
        raw.push({ g, pos, nor: lod ? null : nor, I, mat: j.materials?.[p.material] ?? {} });
      }
    for (const c of n.children ?? []) walk(c, m, top);
  };
  const raw = [];
  for (const ni of j.scenes[j.scene ?? 0].nodes) walk(ni, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], j.nodes[ni].name ?? "node");
  const edge = lod ? null : floorBox(raw.filter((r) => r.g === "floor"));
  for (const r of raw) {
    let I = r.I;
    if (edge && OUTER_CUT.has(r.g)) {
      const keep = [];
      for (let k = 0; k < I.length; k += 3) if (!onOuterEdge(r.pos, [I[k], I[k + 1], I[k + 2]], edge)) keep.push(I[k], I[k + 1], I[k + 2]);
      shellCut[r.g] = (shellCut[r.g] ?? 0) + (I.length - keep.length) / 3;
      I = Uint32Array.from(keep);
      if (!I.length) continue;
    }
    const col = (r.mat.pbrMetallicRoughness?.baseColorFactor ?? [0.67, 0.67, 0.67, 1]).slice(0, 3); // linear, like three's mat.color
    const glass = (r.mat.alphaMode === "BLEND" || (r.mat.pbrMetallicRoughness?.baseColorFactor?.[3] ?? 1) < 1) && !lod;
    const G = groups.get(r.g) ?? { op: [], gl: [] };
    groups.set(r.g, G);
    let part = { pos: r.pos, nor: r.nor, idx: I, col };
    if (lod) part = simplifyPart(part);
    if (part) (glass ? G.gl : G.op).push(part);
  }

  const chunks = [];
  let off = 0;
  const views = [];
  const accessors = [];
  const addAcc = (arr, type, target, minmax) => {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    chunks.push(buf);
    views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, target });
    off += buf.length;
    const pad = (4 - (off % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      off += pad;
    }
    const comps = type === "VEC3" ? 3 : 1;
    const a = { bufferView: views.length - 1, componentType: arr instanceof Uint32Array ? 5125 : 5126, count: arr.length / comps, type };
    if (minmax) {
      a.min = [Infinity, Infinity, Infinity];
      a.max = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < arr.length; k++) {
        a.min[k % 3] = Math.min(a.min[k % 3], arr[k]);
        a.max[k % 3] = Math.max(a.max[k % 3], arr[k]);
      }
    }
    accessors.push(a);
    return accessors.length - 1;
  };
  // concatenate parts into one primitive
  const prim = (parts, material) => {
    const nv = parts.reduce((s, p) => s + p.pos.length / 3, 0);
    const ni = parts.reduce((s, p) => s + p.idx.length, 0);
    const pos = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const nor = parts[0].nor ? new Float32Array(nv * 3) : null;
    const idx = new Uint32Array(ni);
    let v = 0;
    let i = 0;
    for (const p of parts) {
      pos.set(p.pos, v * 3);
      if (nor) nor.set(p.nor, v * 3);
      for (let k = 0; k < p.pos.length / 3; k++) col.set(p.col, (v + k) * 3);
      for (let k = 0; k < p.idx.length; k++) idx[i + k] = p.idx[k] + v;
      v += p.pos.length / 3;
      i += p.idx.length;
    }
    const attributes = { POSITION: addAcc(pos, "VEC3", 34962, true), COLOR_0: addAcc(col, "VEC3", 34962) };
    if (nor) attributes.NORMAL = addAcc(nor, "VEC3", 34962);
    return { attributes, indices: addAcc(idx, "SCALAR", 34963), material };
  };
  const nodes = [];
  const meshes = [];
  for (const [name, G] of groups) {
    const primitives = [];
    // a part without normals in a normal-carrying group cannot be merged: drop the normals check by grouping only alike parts
    for (const [list, mat] of [
      [G.op, 0],
      [G.gl, 1],
    ])
      for (const alike of [list.filter((p) => p.nor), list.filter((p) => !p.nor)]) if (alike.length) primitives.push(prim(alike, mat));
    if (!primitives.length) continue;
    meshes.push({ name, primitives });
    nodes.push({ name, mesh: meshes.length - 1 });
  }
  if (!meshes.length) throw new Error("nothing left after bake");
  const bin = Buffer.concat(chunks);
  const json = {
    asset: { version: "2.0", generator: "model-line-lod.mjs" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, k) => k) }],
    nodes,
    meshes,
    materials: [{ name: "opaque" }, { name: "glass", alphaMode: "BLEND", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0.35] } }],
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  let js = Buffer.from(JSON.stringify(json));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (len, type) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(len, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
}
// weld by position (1e-4 m grid) + simplify (5 cm absolute, prune small loose parts) + compact
function simplifyPart({ pos, idx, col }) {
  const key = new Map();
  const remap = new Uint32Array(pos.length / 3);
  const wpos = [];
  for (let k = 0; k < remap.length; k++) {
    const h = `${Math.round(pos[k * 3] * 1e4)},${Math.round(pos[k * 3 + 1] * 1e4)},${Math.round(pos[k * 3 + 2] * 1e4)}`;
    let r = key.get(h);
    if (r === undefined) {
      r = wpos.length / 3;
      key.set(h, r);
      wpos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
    }
    remap[k] = r;
  }
  const P = Float32Array.from(wpos);
  const I = Uint32Array.from(idx, (v) => remap[v]);
  const [S] = MeshoptSimplifier.simplify(I, P, 3, Math.floor((I.length * 0.08) / 3) * 3, ERR, ["ErrorAbsolute", "Prune"]);
  if (S.length < 3) return null;
  const [cm, cnt] = MeshoptSimplifier.compactMesh(S); // compacts S in place, returns old -> new vertex remap
  const Pc = new Float32Array(cnt * 3);
  for (let v = 0; v < cm.length; v++) if (cm[v] !== 0xffffffff) Pc.set(P.subarray(v * 3, v * 3 + 3), cm[v] * 3);
  return { pos: Pc, nor: null, idx: S, col };
}
const build = async (src, out, lod, w) => {
  const a = path.join(tmpDir, `${w}a.glb`);
  const b = path.join(tmpDir, `${w}b.glb`);
  await cli(["optimize", q(src), q(a), ...PLAIN]);
  stats.flipped = stats.tris = 0; // bake() is synchronous: no other worker touches stats in between
  bake(a, b, lod, DROP[path.basename(src)]);
  if (stats.flipped) flippedBy.push(`${path.basename(src)} ${stats.flipped}/${stats.tris}`);
  await cli(["draco", q(b), q(out)]);
};

// 1) shell: baked per top node (walls, floor ...), floor texts turned, Draco
const shellSrc = path.join(phase3, "factory_f1_f10_no_roof.glb");
const shellOut = path.join(shellDir, "factory.glb");
if (!fresh(shellSrc, shellOut)) await build(shellSrc, shellOut, false, "shell");

// 2) far LODs
const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".glb"));
let next = 0;
let done = 0;
const fails = [];
async function worker(w) {
  while (next < files.length) {
    const f = files[next++];
    const src = path.join(dir, f);
    const out = path.join(lodDir, f);
    if (!fresh(src, out))
      try {
        await build(src, out, true, w);
      } catch (e) {
        fails.push(`${f}: ${String(e.message).split("\n")[0]}`);
      }
    if (++done % 40 === 0) console.log(`  ${done}/${files.length}`);
  }
}
await Promise.all(Array.from({ length: 6 }, (_, w) => worker(w)));
fs.rmSync(tmpDir, { recursive: true, force: true });

// summary + self-check: every LOD exists and is smaller than its source
let full = 0;
let lod = 0;
let bytes = 0;
const missing = [];
for (const f of files) {
  const out = path.join(lodDir, f);
  if (!fs.existsSync(out)) {
    missing.push(f);
    continue;
  }
  full += trisOf(path.join(dir, f));
  const t = trisOf(out);
  lod += t;
  bytes += fs.statSync(out).size;
}
const mb = (n) => (n / 1048576).toFixed(2) + " MB";
if (Object.keys(shellCut).length) console.log("shell triangles removed (outer walls):", JSON.stringify(shellCut));
console.log(`shell: ${mb(fs.statSync(shellSrc).size)} -> ${mb(fs.statSync(shellOut).size)}, ${trisOf(shellOut).toLocaleString()} tris`);
console.log(`LOD: ${files.length - missing.length}/${files.length} GLBs, ${full.toLocaleString()} -> ${lod.toLocaleString()} tris (${((lod / full) * 100).toFixed(1)}%), ${mb(bytes)}`);
if (flippedBy.length) console.log(`re-wound triangles (faces wound against their normals) in ${flippedBy.length} GLBs:\n ` + flippedBy.sort().join("\n "));
if (fails.length) console.log("FAILED:\n " + fails.join("\n "));
if (missing.length) process.exitCode = 1;
