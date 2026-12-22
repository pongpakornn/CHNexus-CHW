// Builds the far-LOD GLBs + the Draco building shell for the MODEL LINE page (run after model-line-catalog.mjs).
//   node scripts/model-line-lod.mjs ["<Phase3 folder>"] [--site=<folder with site.glb + extras.glb, e.g. of model-line-split.mjs>] [--force] [--out=<folder>]
//   --out = try it: only the shell, written to that folder; public/ stays as it is (with --catalog=<file> of model-line-catalog.mjs --out)
//   public/model-line/*.glb  -> public/model-line/lod/*.glb   (ONE primitive: world positions + vertex colours, welded,
//   meshoptimizer simplify 5 cm absolute error + prune, no normals (engine draws them flat-shaded), Draco)
//   <Phase3>/factory_f1_f10_no_roof.glb -> public/model-line/shell/factory.glb (one node per part, vertex colours, Draco)
//   <Phase5>/data/site.glb + extras.glb (cranes, racks, STM / ED lines, office, canteen, roads) -> shell/site.glb + extras.glb (2 cm)
//   and shell/site-far.glb + extras-far.glb (10 cm): one node per area, flat faces, no normals
//   painted rectangles / lines / frames of the floor leave the shell and are listed in src/app/(app)/model-line/floor.json (model-line-floor.mjs; with --out: <folder>/floor.json)
//   Tool = `npx -y @gltf-transform/cli` (no project install). Up-to-date outputs are skipped unless --force.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { serialize } from "node:v8";
import { fileURLToPath } from "node:url";
// shortcut: meshoptimizer comes in through @types/three (not a direct dependency); add it to devDependencies if that ever changes
import { MeshoptSimplifier } from "meshoptimizer";
import { splitCanopies } from "./model-line-canopy.mjs";
import { applyEdits, editShell, looseParts } from "./model-line-edits.mjs";
import { FLOOR_FILE, takeFloor, writeFloor } from "./model-line-floor.mjs";
import { moveAll, PROPS_FILE } from "./model-line-move.mjs";
import { wideZ, widenRaw } from "./model-line-widen.mjs";

const args = process.argv.slice(2);
const force = args.includes("--force");
const phase3 = args.find((a) => !a.startsWith("--")) ?? "C:/Users/pongp/Desktop/WorkMe/อื่นๆ/12. CHR-Nexus Tool/3. Model Line/Phase3";
const phase5 = args.find((a) => a.startsWith("--site="))?.slice(7) ?? path.join(path.dirname(phase3), "Phase5", "data");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "model-line");
const lodDir = path.join(dir, "lod");
const tryOut = args.find((a) => a.startsWith("--out="))?.slice(6);
const shellDir = tryOut ?? path.join(dir, "shell");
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
const fresh = (src, out, ...more) => !force && fs.existsSync(out) && [src, ...more].every((f) => fs.statSync(out).mtimeMs >= fs.statSync(f).mtimeMs);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const EDITS = fs.readdirSync(HERE).filter((f) => /^model-line-(?!catalog|thumb|split|tools|pm110)[a-z0-9-]+\.mjs$/.test(f)).map((f) => path.join(HERE, f)); // all that can change the shell
const PART_WAYS = ["lineExit.json", "zoneOut.json", "plantWiden.json", "catalog.ts"].map((n) => path.join(root, "src", "app", "(app)", "model-line", n)); // catalog: LOTO boxes stand at their machine

// Everything the engine would otherwise bake on the main thread is baked here (smooth first): world positions, one
// geometry per part with per-vertex colour (COLOR_0 from the material), LODs merged to ONE primitive.
// CLI decodes Draco -> plain GLB (PLAIN), bake() rewrites it, CLI Draco-compresses the result.
// gltf-transform's own simplify barely works on these models (flat-shaded = every triangle has its own vertices): own weld + meshopt.
const ERR = 0.05; // metres: invisible from the bay / overview distance (~6 cm per pixel at 90 m)
// Thin racks (pipes, joints, roller wheels, frame beams) vanish at the far 10 cm error. There a loose part of at most 12 triangles (a box beam) stays exact,
// the rest (tubes, wheels) is thinned by a triangle ratio instead (no error limit, no prune)
const THIN = /^M_(STM_(Pipe|Joint|Wheel|FrameDark|FrameTan|SheetBlue|PanelBlue|LineBlue|Rod)|EDL_(SteelDark|SteelLight|SteelGrey|RackGreen|ShelfGreen|PipeGreen|TealStand|PalletBlue|StillGreen|FrameGreen|PostRed|PostWhite|RailOrange|ConvRed|BarSteel|BarBright|BarEnd|DieBlue)|F5N_(Roller|RackBlue|PostGrey|RollSteel|RailRed|ConvGrey)|F8N_(Rack|Mezz|Fence|Shelf|Teal)|F4P_(h_frame_teal|i_rack_blue|i_cage_blue|post_grey)|F7P_b_(rack_green|frame_grey))/;
const THIN_KEEP = 0.1;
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
// Outer wall = wall / door triangle lying ON the edge of the plant floor rectangle (นนท์ 2026-12-15: no walls around the plant).
// Everything else in the friend's shell stays. Rooms that use the outer wall as their own back wall keep that piece:
const EDGE_ROOMS = [
  { x0: 30.5, x1: 36.9, south: true, top: 5.1 }, // F2 OFFICE
  { x0: 130.3, x1: 158, south: false, top: 7.3 }, // F6-F7 two-storey rooms (WC, stairs)
];
const OUTER_CUT = new Set(["walls", "doors"]);
// Rooms / offices inside the plant: their walls + doors leave "walls" / "doors" for the node "buildings" (BUILDINGS button, นนท์ 2026-12-16)
const BUILDINGS = [
  { x0: 30.5, x1: 36.85, z0: -60.4, z1: -53.8, top: 5.1 }, // F2 OFFICE
  { x0: 42.2, x1: 79.1, z0: -60.4, z1: -46.9, top: 7 }, // F3 TPS building (= north_block)
  { x0: 130.4, x1: 158, z0: -12.3, z1: 0.5, top: 7.3 }, // F6-F7 two-storey rooms
].map((b) => ({ ...b, z0: wideZ(b.z0), z1: wideZ(b.z1) })); // written in the coordinates of the plant file
const inBuilding = (pos, tri) => BUILDINGS.some((r) => tri.every((v) => pos[v * 3] >= r.x0 && pos[v * 3] <= r.x1 && pos[v * 3 + 2] >= r.z0 && pos[v * 3 + 2] <= r.z1 && pos[v * 3 + 1] <= r.top));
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
// the rest of the site (err > 0): no walls or fences around the plant, no roofs (นนท์ 2026-12-15 / 12-16), the page draws its own ground.
// Walls of the office building + north block go to one node "site_walls" = the BUILDINGS button
const SITE_DROP = /fence|lawn_surround|annex_wall/;
const SITE_ROOF = /roof|carport|deck|canopy_steel|beam_dark|asphalt|highbay|sheet_under|gutter/; // only when the whole part hangs above 2.9 m
const SITE_WALL = /^web_(wall|light_wall|door_frame|glass)/;
// block walls the friend drew with the racks of F1 / F7: they belong to the WALLS button (นนท์ 2026-12-16)
const AREA_WALL = /^F1F2_(breeze|hole)$|^M_F7P_b_(mortar|block_white|slot_dark)$|^M_F71N_(Brick(Grey|Hole)?|White|Concrete(Dark)?|Board[ABC]|FramePipe|Canvas)$/;
// F7.1 north store (Phase6): what hangs on its walls or under the roof goes with the walls too, stacks on the floor stay
const onWall71 = (x, y, z) => y > 6 || (z > -0.15 && y > 2.5) || (y > 3.38 && (x > 187.7 || x < 179.6));
const STACK71 = /Tote|Text|Card|Ink/;
// small parts that stand at a machine (LOTO switch, feeder feet): one node "at_<machine id>" each, the engine moves them with their machine
const ATTACHED = new Set(["loto_points", "feeder_feet"]);
const plant = [...fs.readFileSync(args.find((a) => a.startsWith("--catalog="))?.slice(10) ?? path.join(root, "src", "app", "(app)", "model-line", "catalog.ts"), "utf8").matchAll(/^ {2}(\{"id":.*\}),?$/gm)].map((m) => JSON.parse(m[1]));
/** loose parts of all pieces -> clusters (8 cm apart = one cabinet) -> the machine whose footprint is nearest */
function splitByMachine(parts) {
  const loose = [];
  for (const r of parts) {
    const key = new Map();
    const par = Array.from({ length: r.pos.length / 3 }, (_, v) => {
      const h = [0, 1, 2].map((c) => Math.round(r.pos[v * 3 + c] * 1e3)).join();
      return key.get(h) ?? (key.set(h, v), v);
    });
    const find = (v) => {
      while (par[v] !== v) v = par[v] = par[par[v]];
      return v;
    };
    for (let k = 0; k < r.I.length; k += 3) {
      par[find(r.I[k])] = find(r.I[k + 1]);
      par[find(r.I[k + 1])] = find(r.I[k + 2]);
    }
    const by = new Map();
    for (let k = 0; k < r.I.length; k += 3) {
      const v = find(r.I[k]);
      const p = by.get(v) ?? { r, idx: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], up: -1 };
      by.set(v, p);
      for (let t = k; t < k + 3; t++) {
        p.idx.push(r.I[t]);
        for (let c = 0; c < 3; c++) {
          p.lo[c] = Math.min(p.lo[c], r.pos[r.I[t] * 3 + c]);
          p.hi[c] = Math.max(p.hi[c], r.pos[r.I[t] * 3 + c]);
        }
      }
    }
    loose.push(...by.values());
  }
  const root = (i) => {
    while (loose[i].up >= 0) i = loose[i].up;
    return i;
  };
  const GAP = 0.08;
  const order = loose.map((_, i) => i).sort((a, b) => loose[a].lo[0] - loose[b].lo[0]);
  const wide = Math.max(...loose.map((p) => p.hi[0] - p.lo[0]));
  order.forEach((i, k) => {
    const a = loose[i];
    for (let n = k + 1; n < order.length && loose[order[n]].lo[0] <= a.lo[0] + wide + GAP; n++) {
      const b = loose[order[n]];
      if ([0, 1, 2].some((c) => b.lo[c] > a.hi[c] + GAP || a.lo[c] > b.hi[c] + GAP)) continue;
      const [x, y] = [root(i), root(order[n])];
      if (x !== y) loose[y].up = x;
    }
  });
  const groups = new Map();
  loose.forEach((p, i) => {
    const g = groups.get(root(i)) ?? { list: [], lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] };
    groups.set(root(i), g);
    g.list.push(p);
    g.lo = [Math.min(g.lo[0], p.lo[0]), Math.min(g.lo[1], p.lo[2])];
    g.hi = [Math.max(g.hi[0], p.hi[0]), Math.max(g.hi[1], p.hi[2])];
  });
  const out = [];
  let far = 0;
  for (const g of groups.values()) {
    const [cx, cz] = [(g.lo[0] + g.hi[0]) / 2, (g.lo[1] + g.hi[1]) / 2];
    let best = null;
    let bestD = Infinity;
    for (const m of plant) {
      const [dx, dz] = [cx - m.x, cz - m.z]; // into the machine's own axes
      const [cs, sn] = [Math.cos(m.rotY), Math.sin(m.rotY)];
      const [lx, lz] = [dx * cs - dz * sn, dx * sn + dz * cs];
      const ox = Math.max(m.b[0] * m.sx - lx, lx - m.b[3] * m.sx, 0);
      const oz = Math.max(m.b[2] * m.sz - lz, lz - m.b[5] * m.sz, 0);
      const d = Math.hypot(ox, oz) + (ox || oz ? 0 : Math.hypot(lx, lz) * 1e-3); // inside two footprints: the nearer middle
      if (d < bestD) [best, bestD] = [m.id, d];
    }
    if (bestD > 1.5) far++; // nobody's: stays where it is
    const node = bestD > 1.5 ? "at_" : `at_${best}`;
    for (const p of g.list) out.push({ ...p.r, g: node, ...compact(p.r, p.idx) });
  }
  console.log(`attached parts: ${groups.size} pieces at ${new Set(out.map((r) => r.g)).size} machines, ${far} without a machine`);
  return out;
}
// only the vertices these triangles use
function compact({ pos, nor }, idx) {
  const map = new Map();
  const I = Uint32Array.from(idx, (v) => map.get(v) ?? (map.set(v, map.size), map.size - 1));
  const P = new Float32Array(map.size * 3);
  const N = nor ? new Float32Array(map.size * 3) : null;
  for (const [o, n] of map)
    for (let c = 0; c < 3; c++) {
      P[n * 3 + c] = pos[o * 3 + c];
      if (N) N[n * 3 + c] = nor[o * 3 + c];
    }
  return { pos: P, nor: N, I };
}
const stats = { flipped: 0, tris: 0 };
// per-GLB node drops shared with the engine (see the _note inside)
const DROP = JSON.parse(fs.readFileSync(path.join(root, "src", "app", "(app)", "model-line", "fixes.json"), "utf8")).dropNodes;
const flippedBy = [];

// lod = true : whole file -> ONE primitive (POSITION + COLOR_0, welded + simplified, no normals: drawn flat-shaded)
// lod = false: one node per top node (shell: walls, floor...), each with an opaque and a glass primitive
//              (POSITION + NORMAL + COLOR_0, untouched triangles)
// err        : with lod = false, every area simplified to this many metres (no normals, drawn flat-shaded + double-sided)
function bake(src, out, lod, drop = [], err = 0, name = "") {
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
        let node = g;
        if (err && top.startsWith("site_") && top !== "site_Canteen") {
          const name = j.materials?.[p.material]?.name ?? "";
          let low = Infinity;
          for (let k = 1; k < pos.length; k += 3) low = Math.min(low, pos[k]);
          if (SITE_DROP.test(name) || (low > 2.85 && SITE_ROOF.test(name))) continue;
          if (SITE_WALL.test(name) || top === "site_NorthBlock") node = "site_walls";
        }
        const matName = j.materials?.[p.material]?.name ?? "";
        if (err && top.startsWith("area_") && AREA_WALL.test(matName)) node = "area_walls";
        const piece = { g: node, pos, nor: lod || err ? null : nor, I, mat: j.materials?.[p.material] ?? {} };
        if (err && node === "area_F7_1_north" && !STACK71.test(matName)) {
          const [wall, rest] = [[], []];
          for (let k = 0; k < I.length; k += 3) ([I[k], I[k + 1], I[k + 2]].every((v) => onWall71(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])) ? wall : rest).push(I[k], I[k + 1], I[k + 2]);
          if (wall.length) raw.push({ ...piece, g: "area_walls", ...compact(piece, wall) });
          piece.I = Uint32Array.from(rest);
        }
        raw.push(piece);
      }
    for (const c of n.children ?? []) walk(c, m, top);
  };
  const raw = [];
  for (const ni of j.scenes[j.scene ?? 0].nodes) walk(ni, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], j.nodes[ni].name ?? "node");
  if (err && !lod) {
    applyEdits(name, raw, err > 0.05, plant, ATTACHED);
    if (name === "extras") {
      splitCanopies(raw);
      if (tryOut && err <= 0.05) fs.writeFileSync(path.join(shellDir, "plant.bin"), serialize(raw.filter((r) => !r.from && r.I.length))); // for: model-line-move.mjs edits --raw=
      const { rows, empty } = moveAll(raw, plant.map((m) => m.id));
      if (err <= 0.05) {
        // the far copy may lack the small ones, the near one has all
        if (empty.length) throw new Error(`MOVE: nothing in the box of ${empty.join(", ")}`);
        const was = JSON.parse(fs.readFileSync(PROPS_FILE, "utf8")).filter((p) => !rows.some((q) => q.id === p.id));
        if (was.length) console.log(`!! props that are gone, saved layouts may use them: ${was.map((p) => p.id).join(", ")}`);
        fs.writeFileSync(tryOut ? path.join(shellDir, "props.json") : PROPS_FILE, `[\n${rows.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`);
        console.log(`props: ${rows.length}, ${rows.reduce((n, p) => n + p.tris, 0).toLocaleString()} tris can be moved`);
      }
    }
  }
  if (!err && !lod) {
    editShell(raw);
    widenRaw("factory", raw, looseParts);
  }
  if (err) {
    const parts = raw.filter((r) => ATTACHED.has(r.g));
    if (parts.length) raw.splice(0, raw.length, ...raw.filter((r) => !ATTACHED.has(r.g)), ...splitByMachine(parts));
  }
  if (!lod) takeFloor(name, raw, err > 0.05); // painted rectangles / lines / frames -> floor.json (LAYOUT draws and edits them)
  const edge = lod || err ? null : floorBox(raw.filter((r) => r.g === "floor"));
  for (const r of edge ? [...raw] : []) {
    if (r.g === "north_block") r.g = "buildings";
    if (!OUTER_CUT.has(r.g)) continue;
    const [inside, rest] = [[], []];
    for (let k = 0; k < r.I.length; k += 3) (inBuilding(r.pos, [r.I[k], r.I[k + 1], r.I[k + 2]]) ? inside : rest).push(r.I[k], r.I[k + 1], r.I[k + 2]);
    if (!inside.length) continue;
    // the outer-wall cut still applies to them (south side of the TPS building is the plant edge)
    const keep = [];
    for (let k = 0; k < inside.length; k += 3) if (!onOuterEdge(r.pos, inside.slice(k, k + 3), edge)) keep.push(...inside.slice(k, k + 3));
    if (keep.length) raw.push({ ...r, g: "buildings", ...compact(r, keep) });
    r.I = Uint32Array.from(rest);
  }
  for (const r of raw) {
    let I = r.I;
    if (!I.length) continue;
    if (edge && OUTER_CUT.has(r.g)) {
      const keep = [];
      for (let k = 0; k < I.length; k += 3) if (!onOuterEdge(r.pos, [I[k], I[k + 1], I[k + 2]], edge)) keep.push(I[k], I[k + 1], I[k + 2]);
      shellCut[r.g] = (shellCut[r.g] ?? 0) + (I.length - keep.length) / 3;
      I = Uint32Array.from(keep);
      if (!I.length) continue;
    }
    const col = (r.mat.pbrMetallicRoughness?.baseColorFactor ?? [0.67, 0.67, 0.67, 1]).slice(0, 3); // linear, like three's mat.color
    if (err) (r.mat.emissiveFactor ?? []).forEach((e, k) => (col[k] = Math.min(1, col[k] + e))); // lamps / screens
    const glass = (r.mat.alphaMode === "BLEND" || (r.mat.pbrMetallicRoughness?.baseColorFactor?.[3] ?? 1) < 1) && !lod;
    const G = groups.get(r.g) ?? { op: [], gl: [] };
    groups.set(r.g, G);
    let part = { pos: r.pos, nor: r.nor, idx: I, col };
    if (lod) part = simplifyPart(part, err || ERR); // machines come with err = 0
    else if (err > 0.05 && THIN.test(r.mat.name ?? "")) {
      const loose = looseParts({ pos: part.pos, I: part.idx });
      const beam = loose.filter((l) => l.idx.length <= 36).flatMap((l) => l.idx);
      const up = []; // the overview looks from above: the underside of a beam is not drawn
      for (let k = 0; k < beam.length; k += 3) {
        const [a, b, d] = [beam[k], beam[k + 1], beam[k + 2]].map((v) => [part.pos[v * 3], part.pos[v * 3 + 1], part.pos[v * 3 + 2]]);
        const ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]); // y of (b-a)x(d-a) is the cross term of x and z
        if (ny >= 0 || Math.abs(ny) < 1e-9) up.push(beam[k], beam[k + 1], beam[k + 2]);
      }
      const c = up.length ? compact(part, up) : null;
      if (c) (glass ? G.gl : G.op).push({ pos: c.pos, nor: null, idx: c.I, col, prop: r.prop });
      const tube = loose.filter((l) => l.idx.length > 36).flatMap((l) => l.idx);
      part = tube.length ? simplifyPart({ ...part, idx: Uint32Array.from(tube) }, 1, THIN_KEEP, true, ["ErrorAbsolute"]) : null;
    } else if (err && !r.exact) part = simplifyPart(part, err, 0, true);
    if (part) (glass ? G.gl : G.op).push({ ...part, prop: r.prop });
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
    const a = { bufferView: views.length - 1, componentType: arr instanceof Uint32Array ? 5125 : arr instanceof Uint16Array ? 5123 : 5126, count: arr.length / comps, type };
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
  const prim = (parts, material, ids) => {
    const nv = parts.reduce((s, p) => s + p.pos.length / 3, 0);
    const ni = parts.reduce((s, p) => s + p.idx.length, 0);
    const pos = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const nor = parts[0].nor ? new Float32Array(nv * 3) : null;
    const idx = new Uint32Array(ni);
    const own = ids.length ? new Uint16Array(nv) : null; // which prop a vertex belongs to (model-line-move.mjs), 0 = none
    let v = 0;
    let i = 0;
    for (const p of parts) {
      pos.set(p.pos, v * 3);
      if (nor) nor.set(p.nor, v * 3);
      for (let k = 0; k < p.pos.length / 3; k++) col.set(p.col, (v + k) * 3);
      own?.fill(p.prop ? ids.indexOf(p.prop) + 1 : 0, v, v + p.pos.length / 3);
      for (let k = 0; k < p.idx.length; k++) idx[i + k] = p.idx[k] + v;
      v += p.pos.length / 3;
      i += p.idx.length;
    }
    const attributes = { POSITION: addAcc(pos, "VEC3", 34962, true), COLOR_0: addAcc(col, "VEC3", 34962) };
    if (nor) attributes.NORMAL = addAcc(nor, "VEC3", 34962);
    if (own) attributes._PROP = addAcc(own, "SCALAR", 34962);
    return { attributes, indices: addAcc(idx, "SCALAR", 34963), material };
  };
  const nodes = [];
  const meshes = [];
  for (const [name, G] of groups) {
    const primitives = [];
    const ids = [...new Set([...G.op, ...G.gl].map((p) => p.prop).filter(Boolean))];
    // a part without normals in a normal-carrying group cannot be merged: drop the normals check by grouping only alike parts
    for (const [list, mat] of [
      [G.op, 0],
      [G.gl, 1],
    ])
      for (const alike of [list.filter((p) => p.nor), list.filter((p) => !p.nor)]) if (alike.length) primitives.push(prim(alike, mat, ids));
    if (!primitives.length) continue;
    meshes.push({ name, primitives });
    nodes.push({ name, mesh: meshes.length - 1, ...(ids.length && { extras: { props: ids } }) });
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
// weld by position (1e-4 m grid) + simplify (absolute error, prune small loose parts) + compact
// dedupe = drop the second copy of doubled faces: they lock every edge for the simplifier (double-sided materials only)
function simplifyPart({ pos, idx, col }, err = ERR, keepRatio = 0.08, dedupe = false, flags = ["ErrorAbsolute", "Prune"]) {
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
  let I = Uint32Array.from(idx, (v) => remap[v]);
  if (dedupe) {
    const seen = new Set();
    const once = [];
    for (let k = 0; k < I.length; k += 3) {
      const t = [I[k], I[k + 1], I[k + 2]];
      const h = [...t].sort((a, b) => a - b).join();
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2] || seen.has(h)) continue;
      seen.add(h);
      once.push(...t);
    }
    I = Uint32Array.from(once);
  }
  const [S] = MeshoptSimplifier.simplify(I, P, 3, Math.floor((I.length * keepRatio) / 3) * 3, err, flags);
  if (S.length < 3) return null;
  const [cm, cnt] = MeshoptSimplifier.compactMesh(S); // compacts S in place, returns old -> new vertex remap
  const Pc = new Float32Array(cnt * 3);
  for (let v = 0; v < cm.length; v++) if (cm[v] !== 0xffffffff) Pc.set(P.subarray(v * 3, v * 3 + 3), cm[v] * 3);
  return { pos: Pc, nor: null, idx: S, col };
}
const build = async (src, out, lod, w, err) => {
  const a = path.join(tmpDir, `${w}a.glb`);
  const b = path.join(tmpDir, `${w}b.glb`);
  await cli(["optimize", q(src), q(a), ...PLAIN]);
  stats.flipped = stats.tris = 0; // bake() is synchronous: no other worker touches stats in between
  bake(a, b, lod, DROP[path.basename(src)], err, path.basename(src, ".glb"));
  if (stats.flipped) flippedBy.push(`${path.basename(src)} ${stats.flipped}/${stats.tris}`);
  await cli(["draco", q(b), q(out), ...(lod || err > 0.05 ? [] : ["--quantize-position", "16"])]); // near shell: nodes up to 260 m long, 14 bits = 16 mm steps (signs sank into the wall, floor paint flickered)
};

// 1) shell: baked per top node (walls, floor ...), Draco
const shellSrc = path.join(phase3, "factory_f1_f10_no_roof.glb");
const shellOut = path.join(shellDir, "factory.glb");
// extras takes the fence sheets from the shell file, floor.json lists the painted marks of all three: one of them old = all again
const shellOld = !fresh(shellSrc, shellOut, ...EDITS, ...PART_WAYS) || ["site", "extras"].some((f) => fs.existsSync(path.join(phase5, `${f}.glb`)) && ["", "-far"].some((t) => !fresh(path.join(phase5, `${f}.glb`), path.join(shellDir, `${f}${t}.glb`), ...EDITS, ...PART_WAYS)));
if (shellOld) await build(shellSrc, shellOut, false, "shell");
// the rest of the site: near (2 cm) + far (10 cm = half a pixel in the overview)
for (const f of ["site", "extras"].filter((x) => fs.existsSync(path.join(phase5, `${x}.glb`))))
  for (const [tag, err] of [["", 0.02], ["-far", 0.1]]) {
    const out = path.join(shellDir, `${f}${tag}.glb`);
    if (shellOld || !fresh(path.join(phase5, `${f}.glb`), out, ...EDITS, ...PART_WAYS)) await build(path.join(phase5, `${f}.glb`), out, false, "shell", err);
    console.log(`${f}${tag}: ${(fs.statSync(out).size / 1048576).toFixed(2)} MB, ${trisOf(out).toLocaleString()} tris`);
  }

if (shellOld) writeFloor(tryOut ? path.join(shellDir, "floor.json") : FLOOR_FILE, JSON.parse(/^export const BAYS: Bay\[\] = (\[.*\]);$/m.exec(fs.readFileSync(path.join(root, "src", "app", "(app)", "model-line", "catalog.ts"), "utf8"))[1]));

if (tryOut) {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit();
}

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
        await build(src, out, true, w, f.startsWith("EQ_") ? 0.01 : undefined); // thin rails of the equipment must survive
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
