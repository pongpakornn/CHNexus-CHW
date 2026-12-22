// Builds src/app/(app)/model-line/catalog.ts: every machine of the plant, placed where the friend's Blender model puts it.
//   node scripts/model-line-catalog.mjs ["<Phase5/data folder or placements.json>"] [--out=<file>]
//   --out = try it: only the catalog, written to that file; nothing is copied or removed in public/
//   Input = placements.json (factory.blend export): units[] { code|null, name, glb, factory, position [x,y,z] m, rotationY rad,
//   scale [sx,sy,sz], placeholder }. GLB files = models/ next to it. Used GLBs are copied to public/model-line/.
//   Axes: +X = true west, +Z = true north, metres. GLB origin = machine origin (never recentred).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { machineShift, wideZ } from "./model-line-widen.mjs";

const tryOut = process.argv.find((a) => a.startsWith("--out="))?.slice(6);
const arg = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "C:/Users/pongp/Desktop/WorkMe/อื่นๆ/12. CHR-Nexus Tool/3. Model Line/Phase5/data";
const jsonPath = arg.toLowerCase().endsWith(".json") ? arg : path.join(arg, "placements.json");
const src = path.join(path.dirname(jsonPath), "models");
const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const outDir = path.join(root, "public", "model-line");
fs.mkdirSync(outDir, { recursive: true });
const skip = new Set(data.meta?.not_placed_on_purpose ?? []);
// units left out of the page by machine code (their GLB copies stay in public/model-line until someone deletes them by hand)
const EXCLUDE = new Map([
  ["PM-1000-01", "not part of the line, per นนท์ 2026-12-15 (stands alone outside the north outer wall, z 9.9)"],
  ["PM-1200-01", "not part of the line, per นนท์ 2026-12-15 (stands alone outside the north outer wall, z 9.9)"],
]);
const excluded = data.units.filter((u) => EXCLUDE.has(u.code));
data.units = data.units.filter((u) => !EXCLUDE.has(u.code));
// codes the friend put on the wrong press: placements.json stays untouched, the code goes to the press that really wears the sign
const RENAME = new Map([
  ["PM-110-08", "PM-110-03"], // press in FACTORY 6 (140.926, -17.8): its sign says PM-110-03, per นนท์ 2026-12-17
  ["PM-110-03", "PM-110-08"], // press in FACTORY 4 (74.073, -3.971): takes the free code
]);
for (const u of data.units) u.code = RENAME.get(u.code) ?? u.code;
// machines the plant file lacks, from นนท์'s photos: added here so the next import keeps them (plant file coordinates, before the aisle widening = z - 4.5 there)
//   label = name on the page while the machine number is not known yet: change code + label together once นนท์ sends it
const ADD = [
  { code: "BP-110-TBD", label: "BP-110 (TBD)", name: "Press_BP110_F10", glb: "PressAmadaTp110b.glb", factory: "F10", position: [242.2, 0, -11.5], rotationY: 0, scale: [1, 1, 1], placeholder: false }, // AMADA TORC-PAC 110 of BACK PLATE ASSY, 2026-12-19
];
for (const u of ADD) if (!data.units.some((x) => x.code === u.code)) data.units.push(u);
// a newer plant file with the right codes would be swapped back to wrong ones
if (data.units.find((u) => u.code === "PM-110-03")?.factory !== "F6") throw new Error("PM-110-03 is not in F6: check RENAME");

// Category by GLB name / machine code (first match wins)
const CATS = [
  ["COMPRESSOR", /^(Airman|Atlas|Mitsui|Uzi|ExoAir)|^AC-440|^ADT-440/i], // ADT-440 = air dryer next to each compressor
  ["AMMONIA", /^Ammonia|AmmoniaBF|^AD-340/i],
  ["FURNACE", /Brazing|Yamaz|^BF-340/i],
  ["PAINT", /PaintBooth/],
  ["COIL LINE", /^(Orii|AmadaLCC|FM40001|StripGuide|KomatsuShear|Feed_FM|Guide_FM)|^FM-\d/i],
  ["ROBOT", /^Robot|^RB[-_]|RB-340/i],
  ["PRESS", /^Press|PM-025|DieSpot|^PM-\d|^PB-340/i],
  ["TUBE BENDER", /^(CSM|HanJie|TZM|Excel_NCB|SOCO)|^BD-340/i],
  ["PIPE", /Pipe|CHRRO|TKSaimRoller|CopperCutter|TankBody|RO_340|RM-340|FC-340|NG-340|^PF-340|^PC-340|^WJ-340/i],
  ["LEAK TEST", /^LeakTester|^AF-340|^WT-340/i],
  ["WELDING", /^(Spot|Weld|PSA)|WA-340|WJ-340|^SW-340|^DW-340/i],
  ["EDM", /^Mitsubishi(EA|FA)|EdmSuper|^ED-240/i],
  ["MACHINING", /^(Mazak|Okuma|Makino|Grob|Mitsubishi|Toshiba|TurretMill|CncLathe|RamoLathe)|^NC-240|^LM-|^MI-240|^DI-240/i],
  ["GRINDER", /^(Okamoto|HouJye|Omind)|^GR-240/i],
  ["INSPECTION", /^(Mitutoyo|ProFace|Tsc)|^CM-240/i],
  ["SAW", /^(Excel|FongHo|SYTech)/i],
  ["DRILL / TAP", /Drill|Auto|Tap|Tcr|^DL-440|^TP-\d/i],
  ["HAND TOOL", /^(Makita|Polisher)|^PL-340/i],
  ["STATION", /./],
].map(([cat, re]) => ({ cat, re }));
const catOf = (s) => CATS.find((c) => c.re.test(s)).cat;

// GLB bbox in its own (origin) space, node transforms applied - accessor min/max only, no mesh decode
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
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const glbInfo = (file) => {
  const b = fs.readFileSync(file);
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const mn = [1e9, 1e9, 1e9];
  const mx = [-1e9, -1e9, -1e9];
  let tris = 0;
  const walk = (ni, parent) => {
    const n = j.nodes[ni];
    const m = mul(parent, trs(n));
    if (n.mesh != null)
      for (const p of j.meshes[n.mesh].primitives) {
        const a = j.accessors[p.attributes.POSITION];
        tris += (p.indices != null ? j.accessors[p.indices].count : a.count) / 3;
        for (let c = 0; c < 8; c++) {
          const v = [c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]];
          for (let i = 0; i < 3; i++) {
            const w = m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i];
            mn[i] = Math.min(mn[i], w);
            mx[i] = Math.max(mx[i], w);
          }
        }
      }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const ni of j.scenes[j.scene ?? 0].nodes) walk(ni, ID);
  return { box: [...mn, ...mx].map((v) => +v.toFixed(3)), tris: Math.round(tris) };
};

const r3 = (v) => +v.toFixed(3);
const OWN = new Set(["Press_PM_110_09.glb", "Press_SHIMOMURA.glb", "KomatsuShear.glb"]); // made by model-line-pm110-09.mjs / model-line-shimomura.mjs / model-line-machine-shear.mjs out of the original: never copied over
const glb = new Map();
for (const u of data.units) {
  if (skip.has(u.glb) || glb.has(u.glb)) continue;
  if (!fs.existsSync(path.join(src, u.glb))) throw new Error("GLB missing: " + u.glb);
  const to = path.join(outDir, u.glb);
  // same size = same file: skip the copy so model-line-lod.mjs (mtime check) does not rebuild every LOD
  if (!tryOut && !OWN.has(u.glb) && (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(path.join(src, u.glb)).size)) fs.copyFileSync(path.join(src, u.glb), to);
  glb.set(u.glb, glbInfo(OWN.has(u.glb) && fs.existsSync(to) ? to : path.join(src, u.glb)));
}
// old copies made by this generator for GLBs placements.json leaves out on purpose
const removed = [...skip].filter((f) => fs.existsSync(path.join(outDir, f)));
if (!tryOut) removed.forEach((f) => fs.unlinkSync(path.join(outDir, f)));

// Per-unit fixes on top of the friend's placements.json (that file stays untouched, the next import keeps these).
//   faceTowards: turn the unit about its footprint centre so its FRONT points at another unit (snapped to 90°).
//   front = the GLB's local side that is the front ("+z" = local +Z) - decided from the model's own parts.
const OVERRIDES = {
  // KSRP200 die spotting press: "Back" panel at local z -1.5; operator console (Screen + buttons), name plates and the
  // roll-out bed / rails are on local +Z -> front = +z
  "SC-240-02": { faceTowards: "DI-240-05", front: "+z", note: "face DI-240-05, per นนท์ 2026-12-15" },
};
const FRONT = { "+z": 0, "+x": Math.PI / 2, "-z": Math.PI, "-x": -Math.PI / 2 }; // local front direction as a turn about Y
for (const [code, o] of Object.entries(OVERRIDES)) {
  const u = data.units.find((x) => x.code === code);
  const t = data.units.find((x) => x.code === o.faceTowards);
  if (!u || !t) throw new Error(`override ${code}: unit or target not found`);
  const g = glb.get(u.glb);
  const [bx0, , bz0, bx1, , bz1] = g.box;
  const lc = [((bx0 + bx1) / 2) * u.scale[0], ((bz0 + bz1) / 2) * u.scale[2]]; // footprint centre, local (scaled)
  const rot = (a, [x, z]) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]; // same as foot()
  const [ox, oz] = rot(u.rotationY, lc);
  const cx = u.position[0] + ox;
  const cz = u.position[2] + oz;
  let a = Math.atan2(t.position[0] - cx, t.position[2] - cz) - FRONT[o.front ?? "+z"];
  a = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); // plant layout is orthogonal
  const [nx, nz] = rot(a, lc);
  console.log(`override ${code}: rotY ${u.rotationY.toFixed(3)} -> ${a.toFixed(3)} (${o.note})`);
  u.rotationY = a;
  u.position = [cx - nx, u.position[1], cz - nz];
}
// units without a code: readable name from the Blender object name ("Press_SHIMOMURA_F1" -> "SHIMOMURA PRESS (ไม่มีรหัส)");
// the raw name stays the id (search, links)
const KIND = { Press: "PRESS", Feed: "FEEDER", Guide: "STRIP GUIDE", RB: "ROBOT" };
const pretty = (raw) => {
  const t = raw.split("_").filter((x) => !/^F\d+$/.test(x));
  const kind = KIND[t[0]];
  return `${(kind ? t.slice(1) : t).join(" ").toUpperCase()}${kind ? " " + kind : ""} (ไม่มีรหัส)`;
};

const items = [];
for (const u of data.units) {
  if (skip.has(u.glb)) continue;
  const g = glb.get(u.glb);
  const base = u.glb.replace(/\.glb$/i, "").replace(/^PH_/, "");
  const id = u.code ?? u.name;
  const name = u.label ?? u.code ?? pretty(u.name);
  const c = catOf(base);
  const [x0, y0, z0, x1, y1, z1] = g.box;
  const [sx, sy, sz] = u.scale.map(Math.abs);
  items.push({
    id,
    file: u.glb,
    name,
    model: u.glb.replace(/\.glb$/i, ""),
    cat: c === "STATION" ? catOf(id) : c,
    ton: Number(name.match(/^PM-(\d{3,4})-/)?.[1] ?? base.match(/PM_(\d{3})_/)?.[1] ?? 0),
    factory: u.factory,
    bay: u.factory === "Office" ? "OFFICE" : (u.factory ?? "OTHER"),
    placeholder: !!u.placeholder,
    x: r3(u.position[0]),
    y: r3(u.position[1]),
    z: r3(u.position[2]),
    rotY: +u.rotationY.toFixed(5),
    sx: u.scale[0],
    sy: u.scale[1],
    sz: u.scale[2],
    b: g.box,
    w: r3((x1 - x0) * sx),
    d: r3((z1 - z0) * sz),
    h: r3((y1 - y0) * sy),
    tris: g.tris,
  });
}
// wider main aisle: the placements stay in the coordinates of the plant file
for (const it of items) it.z = r3(it.z + machineShift(it));
items.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
// unique ids: a code used twice (WA-340-14) keeps both, the second gets #2
const seen = new Map();
for (const it of items) {
  const n = (seen.get(it.id) ?? 0) + 1;
  seen.set(it.id, n);
  if (n > 1) it.id = `${it.id}#${n}`;
}

// world-space footprint (x/z) of a unit = its GLB bbox corners turned by rotY and scaled
const foot = (it) => {
  const [x0, , z0, x1, , z1] = it.b;
  const cs = Math.cos(it.rotY);
  const sn = Math.sin(it.rotY);
  const xs = [];
  const zs = [];
  for (const lx of [x0, x1])
    for (const lz of [z0, z1]) {
      const px = lx * it.sx;
      const pz = lz * it.sz;
      xs.push(it.x + px * cs + pz * sn);
      zs.push(it.z - px * sn + pz * cs);
    }
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
};
const ext = (list, pad) => {
  const f = list.map(foot);
  return { x0: r3(Math.min(...f.map((v) => v[0])) - pad), x1: r3(Math.max(...f.map((v) => v[1])) + pad), z0: r3(Math.min(...f.map((v) => v[2])) - pad), z1: r3(Math.max(...f.map((v) => v[3])) + pad) };
};
// Bays = one per factory (extent of its machines, padded), F1..F10 with F4.1 / F7.1 after their parent, OFFICE last.
// Units with no factory (bay OTHER) are scattered outside the buildings: no bay outline.
const ids = [...new Set(items.map((i) => i.bay))].filter((b) => b !== "OTHER");
const order = (b) => (b === "OFFICE" ? 1e9 : parseFloat(b.slice(1)));
const BAYS = ids.sort((a, b) => order(a) - order(b)).map((id) => ({ id, name: id === "OFFICE" ? "TOOL ROOM / OFFICE AREA" : `FACTORY ${id.slice(1)}`, ...ext(items.filter((i) => i.bay === id), 2) }));
// a factory also holds its racks / lines from extras.glb (nodes "area_F<n>_..."): grow its bay to them, up to the plant walls
const extras = fs.readFileSync(path.join(path.dirname(jsonPath), "extras.glb"));
const ej = JSON.parse(extras.subarray(20, 20 + extras.readUInt32LE(12)).toString());
for (const n of ej.nodes) {
  const b = BAYS.find((x) => x.id === n.name.match(/^area_(F\d+(_1(?=_))?)(_|$)/)?.[1].replace("_", ".")); // area_F7_1_north = F7.1
  if (!b) continue;
  for (const p of ej.meshes[n.mesh].primitives) {
    const a = ej.accessors[p.attributes.POSITION];
    b.x0 = r3(Math.min(b.x0, a.min[0]));
    b.x1 = r3(Math.max(b.x1, a.max[0]));
    b.z0 = r3(Math.min(b.z0, wideZ(a.min[2])));
    b.z1 = r3(Math.max(b.z1, wideZ(a.max[2])));
  }
}
const PLANT = ext(items, 0);
// self-check: ids unique, every bbox real, a 90° turn swaps the footprint axes
if (new Set(items.map((i) => i.id)).size !== items.length) throw new Error("duplicate id");
if (items.some((i) => i.b.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e6))) throw new Error("bad bbox");
const t = foot({ x: 0, z: 0, rotY: Math.PI / 2, sx: 1, sz: 1, b: [0, 0, 0, 2, 1, 1] }).map((v) => Math.round(v * 1e6) / 1e6 + 0);
if (t.join() !== "0,1,-2,0") throw new Error("foot() rotation wrong: " + t);

const out = `// GENERATED by scripts/model-line-catalog.mjs from the Blender placements.json - edit that, not this file.
//   Machines sorted by machine code. file = GLB in public/model-line/ (metres, Y up, origin = machine origin, never recentred).
//   x/y/z = origin position, +X = true west, +Z = true north · rotY = radians about Y · sx/sy/sz = scale ·
//   b = GLB bbox [x0,y0,z0,x1,y1,z1] in its own space (before rot/scale) · w/d/h = size after scale ·
//   placeholder = plain box, real model not made yet · bay = factory (OFFICE, OTHER = outside the buildings).
export type Bay = { id: string; name: string; x0: number; x1: number; z0: number; z1: number };
export type Machine = { id: string; file: string; name: string; model: string; cat: string; ton: number; factory: string | null; bay: string; placeholder: boolean; x: number; y: number; z: number; rotY: number; sx: number; sy: number; sz: number; b: number[]; w: number; d: number; h: number; tris: number };
export const PLANT = ${JSON.stringify(PLANT)};
export const BAYS: Bay[] = ${JSON.stringify(BAYS)};
export const MACHINES: Machine[] = [
${items.map((m) => "  " + JSON.stringify(m)).join(",\n")},
];
`;
fs.writeFileSync(tryOut ?? path.join(root, "src", "app", "(app)", "model-line", "catalog.ts"), out);
const by = (k) => items.reduce((a, it) => ((a[it[k]] = (a[it[k]] ?? 0) + 1), a), {});
console.log(items.length, "units ·", glb.size, "GLBs ·", items.filter((i) => i.placeholder).length, "placeholders ·", items.filter((i) => !i.factory || i.factory === "Office").length, "outside/office");
console.log("bays", by("bay"));
console.log("excluded by code:", excluded.map((u) => `${u.code} (${u.glb})`).join(", ") || "none");
console.log("removed from public/model-line:", removed.length ? removed.join(", ") : "none");
const extra = fs.readdirSync(outDir).filter((f) => f.toLowerCase().endsWith(".glb") && !glb.has(f));
if (extra.length) console.log("NOT used but kept (not made by this generator?):", extra.join(", "));
