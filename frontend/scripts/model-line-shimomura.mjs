// SHIMOMURA press of F3 without the floor drawn in its model: the green floor of the plant goes through below it (นนท์ 2026-12-17)
//   node scripts/model-line-shimomura.mjs [<folder with the original Press_SHIMOMURA.glb>] [--out=<file>]   then model-line-lod.mjs, model-line-catalog.mjs and model-line-thumb.mjs Press_SHIMOMURA
//   Not fixes.json dropNodes: the node of the floor plate also holds the floor of the platform at the side of the press (y 2.40), that one stays.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = "Press_SHIMOMURA.glb";
const arg = process.argv.slice(2);
const src = arg.find((a) => !a.startsWith("--")) ?? "C:/Users/pongp/Desktop/WorkMe/อื่นๆ/12. CHR-Nexus Tool/3. Model Line/Phase5/data/models";
const out = arg.find((a) => a.startsWith("--out="))?.slice(6) ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "model-line", FILE);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shimo-"));
const cli = (...a) => execFileSync("npx", ["-y", "@gltf-transform/cli", ...a.map((v) => `"${v}"`)], { shell: true });
cli("copy", path.join(src, FILE), path.join(tmp, "a.glb")); // takes Draco off
const raw = fs.readFileSync(path.join(tmp, "a.glb"));
const jl = raw.readUInt32LE(12);
const j = JSON.parse(raw.subarray(20, 20 + jl).toString());
const bin = 28 + jl;
const find = (name) => j.nodes.find((n) => n.name === name);

/** every triangle of a node: f(the 3 heights, lowest first; their places in the file) true = gone */
const cut = (name, f) => {
  const node = find(name);
  if (!node || node.matrix || node.translation || node.rotation || node.scale) throw new Error(`${name}: not found or moved`);
  let n = 0; // triangles taken out
  for (const p of j.meshes[node.mesh].primitives) {
    const at = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView]; return { a, o: bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), s: v.byteStride }; };
    const [P, I] = [at(p.attributes.POSITION), at(p.indices)];
    if (P.a.componentType !== 5126 || ![5123, 5125].includes(I.a.componentType)) throw new Error(`${name}: other number format`);
    const w = I.a.componentType === 5123 ? 2 : 4;
    const idx = (k) => raw.readUIntLE(I.o + k * w, w);
    const y = (v) => P.o + v * (P.s ?? 12) + 4;
    let to = 0;
    for (let k = 0; k < I.a.count; k += 3) {
      const t = [0, 1, 2].map((c) => idx(k + c));
      if (f(t.map((v) => raw.readFloatLE(y(v))).sort((a, b) => a - b), t.map(y))) n++;
      else for (const v of t) raw.writeUIntLE(v, I.o + to++ * w, w);
    }
    I.a.count = to;
  }
  return n;
};
const gone = cut("Shimo_Plate", (y) => y[2] < 0.05);
const rim = find("Shimo_FloorGreen");
if (gone !== 12 || rim?.mesh === undefined) throw new Error(`floor plate ${gone} triangles, rim ${!!rim}: the original changed`);
delete rim.mesh;
// two round feet stood on the plate (y 0.04): down to the floor
let feet = 0;
cut("Shimo_Grey", (y, at) => { for (const o of at) if (Math.abs(raw.readFloatLE(o) - 0.04) < 0.002) { raw.writeFloatLE(0, o); feet++; } return false; });
if (!feet) throw new Error("no feet on the plate: the original changed");

const json = Buffer.from(JSON.stringify(j));
if (json.length > jl) throw new Error("header grew");
raw.fill(32, 20, 20 + jl);
json.copy(raw, 20);
fs.writeFileSync(path.join(tmp, "b.glb"), raw);
cli("prune", path.join(tmp, "b.glb"), path.join(tmp, "c.glb"));
cli("draco", path.join(tmp, "c.glb"), out, "--quantize-position", "20"); // fine: the heights measured for PLAY stay (playData.json)
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${FILE}: floor plate out, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
