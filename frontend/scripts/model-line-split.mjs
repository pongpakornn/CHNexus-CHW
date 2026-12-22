// One merged plant file (Phase6: factory_all_no_roof.glb) -> the folder layout the other two scripts read
//   node scripts/model-line-split.mjs [<factory_all_no_roof.glb>] [<out folder>]
//   <out>/site.glb + extras.glb (cranes, racks, lines, safety) + placements.json + models/<GLB>.glb (one per machine model, machine transform taken off)
//   then: model-line-catalog.mjs <out>  ·  model-line-lod.mjs --site=<out>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const src = process.argv[2] ?? "C:/Users/pongp/Desktop/WorkMe/อื่นๆ/12. CHR-Nexus Tool/3. Model Line/Phase6/factory_all_no_roof.glb";
const old = path.join(path.dirname(src), "..", "Phase5", "data", "models"); // a model that did not change is copied from here, byte for byte = no new file in git
const out = process.argv[3] ?? path.join(os.tmpdir(), "model-line-phase6");
fs.mkdirSync(path.join(out, "models"), { recursive: true });
const file = fs.readFileSync(src);
const jsonLen = file.readUInt32LE(12);
const j = JSON.parse(file.subarray(20, 20 + jsonLen).toString());
const bin = file.subarray(28 + jsonLen);

/** a GLB with only these nodes and what they use · the bytes (Draco too) are copied as they are */
function write(to, roots) {
  const o = { asset: j.asset, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [], extensionsUsed: j.extensionsUsed, extensionsRequired: j.extensionsRequired };
  const chunks = [];
  let off = 0;
  const once = (list, make) => {
    const map = new Map();
    return (i) => {
      if (!map.has(i)) map.set(i, list.push(make(i)) - 1);
      return map.get(i);
    };
  };
  const view = once(o.bufferViews, (i) => {
    const v = j.bufferViews[i];
    const b = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const at = off;
    const pad = (4 - (b.length % 4)) % 4;
    chunks.push(b, Buffer.alloc(pad));
    off += b.length + pad;
    return { ...v, buffer: 0, byteOffset: at };
  });
  const acc = once(o.accessors, (i) => {
    const a = { ...j.accessors[i] };
    if (a.bufferView != null) a.bufferView = view(a.bufferView);
    return a;
  });
  const mat = once(o.materials, (i) => j.materials[i]);
  const mesh = once(o.meshes, (i) => ({
    ...j.meshes[i],
    primitives: j.meshes[i].primitives.map((p) => {
      const q = { ...p, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, acc(v)])) };
      if (p.indices != null) q.indices = acc(p.indices);
      if (p.material != null) q.material = mat(p.material);
      const d = p.extensions?.KHR_draco_mesh_compression;
      if (d) q.extensions = { ...p.extensions, KHR_draco_mesh_compression: { ...d, bufferView: view(d.bufferView) } };
      return q;
    }),
  }));
  const node = (i) => {
    const n = { ...j.nodes[i] };
    if (n.mesh != null) n.mesh = mesh(n.mesh);
    if (n.children) n.children = n.children.map(node);
    return o.nodes.push(n) - 1;
  };
  o.scenes[0].nodes = roots.map(node);
  o.buffers = [{ byteLength: off }];
  let js = Buffer.from(JSON.stringify(o));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const u32 = (...v) => Buffer.from(Uint32Array.from(v).buffer);
  fs.writeFileSync(to, Buffer.concat([u32(0x46546c67, 2, 28 + js.length + off, js.length, 0x4e4f534a), js, u32(off, 0x004e4942), ...chunks]));
}

const top = Object.fromEntries(j.scenes[j.scene ?? 0].nodes.map((i) => [j.nodes[i].name, j.nodes[i].children]));
if (j.textures?.length) throw new Error("textures are not copied yet");
for (const k of ["site", "cranes", "equipment_and_safety", "machines"]) if (!top[k]?.length) throw new Error("group missing: " + k);
// "Crane_F1.001" -> "Crane_F1": the engine finds a crane by its factory
for (const i of top.cranes) j.nodes[i].name = j.nodes[i].name.replace(/\.\d+$/, "");
write(path.join(out, "site.glb"), top.site);
write(path.join(out, "extras.glb"), [...top.cranes, ...top.equipment_and_safety]);
const trisOf = (g, i) => (g.nodes[i].mesh == null ? 0 : g.meshes[g.nodes[i].mesh].primitives.reduce((s, p) => s + g.accessors[p.indices ?? p.attributes.POSITION].count, 0)) + (g.nodes[i].children ?? []).reduce((s, c) => s + trisOf(g, c), 0);
const same = (glb, roots) => {
  if (!fs.existsSync(path.join(old, glb))) return false;
  const b = fs.readFileSync(path.join(old, glb));
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  return g.scenes[0].nodes.reduce((s, i) => s + trisOf(g, i), 0) === roots.reduce((s, i) => s + trisOf(j, i), 0);
};
const done = new Set();
const fresh = [];
const units = top.machines.map((i) => {
  const n = j.nodes[i];
  const e = n.extras;
  if (!done.has(e.glb)) {
    const to = path.join(out, "models", e.glb);
    if (same(e.glb, n.children)) fs.copyFileSync(path.join(old, e.glb), to);
    else {
      fresh.push(e.glb);
      write(to, n.children);
    }
  }
  done.add(e.glb);
  const [, y, , w] = n.rotation ?? [0, 0, 0, 1];
  return { code: e.code, name: e.unit, glb: e.glb, factory: e.factory, position: n.translation ?? [0, 0, 0], rotationY: +(2 * Math.atan2(y, w)).toFixed(5), scale: n.scale ?? [1, 1, 1], placeholder: e.placeholder };
});
fs.writeFileSync(path.join(out, "placements.json"), JSON.stringify({ units }));
console.log(`${units.length} machines, ${done.size} models (new or changed: ${fresh.join(", ") || "none"}) -> ${out}`);
