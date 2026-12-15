// Builds src/app/(app)/model-line/catalog.ts: every machine on the plant layout, by machine code.
//   node scripts/model-line-catalog.mjs "<folder with the friend's .glb>"   (also copies the .glb files to public/model-line/)
//   Positions = scripts/model-line-layout.tsv (code, model text, x, y in PDF points of "20260129 UPDATE LAY OUT ZONE NEW.pdf",
//   page rotated 270°, read by eye from the drawing labels). Edit that file to move a machine, then re-run this script.
//   GLB per machine: same code in the file name -> else model name (MODEL_GLB) -> else a model of the same type (shared mesh).
//   GLBs that no layout label points to go to a STAGING row south of the plant, sorted by code (position not known yet).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = process.argv[2];
if (!src) throw new Error("usage: node scripts/model-line-catalog.mjs <glb folder>");
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const outDir = path.join(root, "public", "model-line");
fs.mkdirSync(outDir, { recursive: true });

// PDF points -> plant metres. shortcut: scale 0.5 m/pt fitted to machine sizes (drawing says SCALE 350 on A1, printed
// smaller); x0/y0 = west / north wall. Re-fit if a surveyed distance disagrees.
const K = 0.5;
const PX0 = 105;
const PY0 = 200;
const mx = (x) => +((x - PX0) * K).toFixed(2);
const mz = (y) => +((y - PY0) * K).toFixed(2);
const DEPTH = mz(368); // south wall

// Bays from the FACTORY headers of the same drawing (PDF points)
const BAYS = [
  ["TOOL", "TOOL ROOM", "ออกแบบแม่พิมพ์ · เครื่องกล", 105, 163],
  ["F1", "FACTORY 1", "ประกอบแม่พิมพ์ · เครื่องกล", 163, 213],
  ["F2", "FACTORY 2", "บำรุงรักษาแม่พิมพ์ · ปั๊ม 1", 213, 263],
  ["F3", "FACTORY 3", "วิศวกรรม · ปั๊ม 1", 263, 312],
  ["F4", "FACTORY 4", "ประกอบท่อ", 312, 358],
  ["NH3", "AMMONIA", "จุดจัดเก็บ AMMONIA · เตาอบ", 358, 394],
  ["F5", "FACTORY 5", "ประกอบท่อ · ปั๊ม 2 (ZONE A-I)", 394, 438],
  ["F6", "FACTORY 6", "ปั๊ม 2 (ZONE J-M)", 438, 500],
  ["F7", "FACTORY 7", "ประกอบ · Q-GATE", 500, 545],
  ["FG", "STORE FG", "คลังสินค้าสำเร็จรูป", 545, 558],
  ["F8", "FACTORY 8", "STORE MATERIAL · ชิ้นส่วนท่อ", 558, 620],
  ["F9", "FACTORY 9", "STORE PIPE · COIL · DIE", 620, 662],
  ["F10", "FACTORY 10", "STORE FG · ชิ้นส่วนสี", 662, 712],
].map(([id, name, th, x0, x1]) => ({ id, name, th, x0: mx(x0), x1: mx(x1) }));
const YARD = { id: "YARD", name: "STAGING", th: "เครื่องที่ยังไม่ระบุตำแหน่งในผัง", x0: 0, x1: mx(712), z0: DEPTH + 6, z1: DEPTH + 30 };
BAYS.push(YARD);

// Category by file name / label model (first match wins)
const CATS = [
  ["COMPRESSOR", /^(Airman|Atlas|Mitsui|Uzi|ExoAir)|AIR MAN|ATLAS|MITSUI SEIKI|^AC-440/i],
  ["AMMONIA", /^Ammonia|AmmoniaBF|AMMONIA|^AD-340/i],
  ["FURNACE", /Brazing|Yamaz|FURNACE|^BF-340/i],
  ["PAINT", /PaintBooth/],
  ["COIL LINE", /^(Orii|AmadaLCC|FM40001|StripGuide|KomatsuShear)|ORII|^FM-\d/i],
  ["ROBOT", /^Robot|RB-340|ROBOT|KAWASAKI EW/i],
  ["PRESS", /^Press|PM-025|DieSpot|^PM-\d|PRESS BRAKE|^PB-340/i],
  ["TUBE BENDER", /^(CSM|HanJie|TZM|Excel_NCB|SOCO)|BENDER|^BD-340/i],
  ["PIPE", /Pipe|CHRRO|TKSaimRoller|CopperCutter|TankBody|RO_340|RM-340|FC-340|NG-340|PIPE|COPPER|^PF-340|^PC-340|^WJ-340/i],
  ["LEAK TEST", /^LeakTester|^AF-340|^WT-340|Q-GATE/i],
  ["WELDING", /^(Spot|Weld|PSA)|WA-340|WJ-340|SPOT|WELD|BELLSWING|^SW-340|^DW-340/i],
  ["EDM", /^Mitsubishi(EA|FA)|EdmSuper|EDM|SUPER DRILL|^ED-240|FA-?\d0S|V65/i],
  ["MACHINING", /^(Mazak|Okuma|Makino|Grob|Mitsubishi|Toshiba|TurretMill|CncLathe|RamoLathe)|MAZAK|OKUMA|MAKINO|GROB|TOSHIBA|MV\d|RA200|LATHE|TURRET|^NC-240|^LM-|^MI-240|^DI-240/i],
  ["GRINDER", /^(Okamoto|HouJye|Omind)|OKAMOTO|^GR-240/i],
  ["INSPECTION", /^(Mitutoyo|ProFace|Tsc)|CMM|^CM-240/i],
  ["SAW", /^(Excel|FongHo|SYTech)|CUT OFF/i],
  ["DRILL / TAP", /Drill|Auto|Tap|Tcr|DRILL|^DL-440/i],
  ["HAND TOOL", /^(Makita|Polisher)|POLISHER|^PL-340/i],
  ["STATION", /./],
].map(([cat, re]) => ({ cat, re }));
const catOf = (s) => CATS.find((c) => c.re.test(s)).cat;

// label model text -> GLB file name pattern (used when no GLB carries the machine code)
const MODEL_GLB = [
  [/KAWASAKI$|PM-1200/i, /PressKawasaki/],
  [/^ASAI/i, /PressAsai/],
  [/PROSPEROUS/i, /PressProsperous/],
  [/SHINOMURA/i, /Press_SHIMOMURA/],
  [/REIMEI/i, /Press_REIMEI/],
  [/^AIDA/i, /Press_AIDA|PressAida/],
  [/AMINO/i, /PressPm30002/],
  [/AMADA ORII/i, /AmadaLCC/],
  [/^ORII/i, /^OriiLCC/],
  [/MB-46VAII/i, /OkumaMB46VII/],
  [/MB-46VA/i, /OkumaMB46VAR/],
  [/OKUMA MDB|^OKUMA$/i, /OkumaMDBAiR/],
  [/FJV-?250/i, /MazakFJV250/],
  [/FJV-35/i, /MazakFJV35/],
  [/FJV-50/i, /MazakFJV50/],
  [/FJV-60/i, /MazakFJV60/],
  [/GROB/i, /GrobG550/],
  [/FA10S/i, /MitsubishiFA10SM/],
  [/FA-20S/i, /MitsubishiFA20SM/],
  [/RA200/i, /MitsubishiRA200M/],
  [/MV2400R/i, /MitsubishiMV2400R/],
  [/MV1200R/i, /MitsubishiTMV12/],
  [/V65/i, /MitsubishiEA30E/],
  [/^EDM$/i, /MitsubishiEA8|MitsubishiEA9/],
  [/TOSHIBA/i, /ToshibaMPF/],
  [/OKAMOTO/i, /Okamoto/],
  [/CMM/i, /MitutoyoCMM/],
  [/MAKINO/i, /Makino/],
  [/TURRET/i, /TurretMill/],
  [/OKUMA LATHE/i, /OkumaL|OkumaCncLathe/],
  [/RAMO|^LATHE$/i, /RamoLathe|MazakLathe|CncLathe|MazakQT/],
  [/AIR MAN/i, /^Airman/],
  [/ATLAS/i, /^AtlasGA/],
  [/MITSUI SEIKI/i, /^Mitsui/],
  [/BELLSWING/i, /PSABellswing/],
  [/KAWASAKI EW|^ROBOT$/i, /^Robot_RB_340|^RobotKawasaki/],
  [/BENDER/i, /^(CSM|HanJie|TZM|Excel_NCB|SOCO)/],
  [/PIPE FORMER/i, /PipeEndFormer|CHRPipeFormer/],
  [/PIPE CUTTER|CUT OFF/i, /PipeCutter|CHRCopperCutter/],
  [/POLISHER/i, /Polisher|^Makita/],
  [/BRAZING/i, /ShinyYamazakiBrazing/],
  [/ANHYDROUS/i, /ShinYamazikiAmmonia/],
  [/^AMMONIA$/i, /^Ammonia/],
  [/SPOT/i, /^Spot/],
  [/^WELD$/i, /^Weld/],
  [/PRESS BRAKE/i, /Machine_PB_340/],
  [/YADON|SEIYI|CHIN FONG|^AMADA$/i, /^Press_PM_(150|200|400|080|110)_/],
  [/^KOMATSU$/i, /^Press_PM_(200|110|080|300|400)_/],
  [/Q-GATE|^AF$|^WT$/i, /^LeakTester/],
  [/^ADT$/i, /^PH_ADT/],
];

const glbInfo = (file) => {
  const b = fs.readFileSync(path.join(src, file));
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + len).toString());
  const mn = [1e9, 1e9, 1e9];
  const mxv = [-1e9, -1e9, -1e9];
  let tris = 0;
  for (const m of j.meshes)
    for (const p of m.primitives) {
      const a = j.accessors[p.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        mn[i] = Math.min(mn[i], a.min[i]);
        mxv[i] = Math.max(mxv[i], a.max[i]);
      }
      tris += (p.indices != null ? j.accessors[p.indices].count : a.count) / 3;
    }
  return { w: +(mxv[0] - mn[0]).toFixed(2), d: +(mxv[2] - mn[2]).toFixed(2), h: +(mxv[1] - mn[1]).toFixed(2), cx: +((mxv[0] + mn[0]) / 2).toFixed(2), cz: +((mxv[2] + mn[2]) / 2).toFixed(2), tris: Math.round(tris) };
};
// machine code carried by a GLB name: Press_PM_200_08 -> PM-200-08 · AutoKinpexDl44002 -> DL-440-02 · PH_ADT-440-04 -> ADT-440-04
const codeOf = (base) => {
  const m = base.match(/([A-Z][A-Za-z]{1,2})[-_]?(\d{3})[-_]?(\d{2,3})(?!\d)/);
  return m ? `${m[1].toUpperCase()}-${m[2]}-${m[3]}` : null;
};

// GLB catalogue
const files = fs.readdirSync(src).filter((f) => f.toLowerCase().endsWith(".glb")).sort();
const GLB = files.map((file) => {
  fs.copyFileSync(path.join(src, file), path.join(outDir, file));
  const base = file.replace(/\.glb$/i, "");
  return { file, base, code: codeOf(base), cat: catOf(base), ...glbInfo(file), used: 0 };
});
const byCode = new Map(GLB.filter((g) => g.code).map((g) => [g.code, g]));

// Layout labels (last row of a code wins: later tiles were read at the right scale)
const rows = new Map();
for (const line of fs.readFileSync(path.join(here, "model-line-layout.tsv"), "utf8").trim().split(/\r?\n/).slice(1)) {
  const [code, model, x, y] = line.split("\t");
  rows.set(code, { code, model, x: +x, y: +y });
}

const pick = (re, cat) => {
  const list = GLB.filter((g) => re.test(g.base) && (!cat || g.cat === cat));
  if (!list.length) return null;
  return list.reduce((a, b) => (b.used < a.used ? b : a)); // spread repeats over the similar models
};
const bayAt = (x) => BAYS.find((b) => b.id !== "YARD" && x >= b.x0 && x < b.x1)?.id ?? "F10";

const items = [];
for (const r of rows.values()) {
  const code = r.code.replace(/[a-z]$|\?$/, ""); // NC-240-11a / PM-200-1x -> as written
  const cat = catOf(`${r.code} ${r.model}`) === "STATION" ? catOf(r.model) : catOf(/^[A-Z]{2}-\d/.test(r.code) ? r.code : r.model);
  let g = byCode.get(code) ?? null;
  let via = g ? "CODE" : "";
  if (!g) {
    const hit = MODEL_GLB.find(([re]) => re.test(r.model));
    if (hit) g = pick(hit[1]);
    if (g) via = "MODEL";
  }
  if (!g) {
    g = pick(/./, cat);
    via = "TYPE";
  }
  if (!g) continue;
  g.used++;
  const rot = / V$/.test(r.model) ? 90 : 0; // drawn north-south (brazing furnaces)
  const x = mx(r.x);
  items.push({
    id: r.code,
    file: g.file,
    name: r.code,
    model: r.model,
    via,
    cat: via === "CODE" ? g.cat : cat === "STATION" ? g.cat : cat,
    ton: Number(code.match(/^PM-(\d{3,4})-/)?.[1] ?? 0),
    bay: bayAt(x),
    x,
    z: mz(r.y),
    rot,
    w: rot ? g.d : g.w,
    d: rot ? g.w : g.d,
    h: g.h,
    cx: g.cx,
    cz: g.cz,
    tris: g.tris,
  });
}

// GLBs no label points to -> staging row(s), sorted by their code / name
let sx = 2;
let sz = YARD.z0 + 1;
let row = 0;
for (const g of GLB.filter((x) => !x.used).sort((a, b) => (a.code ?? a.base).localeCompare(b.code ?? b.base))) {
  if (sx + g.w > YARD.x1 - 2) {
    sx = 2;
    sz += row + 2;
    row = 0;
  }
  items.push({ id: g.code ?? g.base, file: g.file, name: g.code ?? g.base, model: g.base, via: "UNPLACED", cat: g.cat, ton: Number(g.base.match(/PM_(\d{3})_/)?.[1] ?? 0), bay: "YARD", x: +(sx + g.w / 2).toFixed(2), z: +(sz + g.d / 2).toFixed(2), rot: 0, w: g.w, d: g.d, h: g.h, cx: g.cx, cz: g.cz, tris: g.tris });
  sx += g.w + 1.2;
  row = Math.max(row, g.d);
}
YARD.z1 = +(sz + row + 2).toFixed(2);

// unique ids (a code read twice on the drawing keeps both, second gets #2)
const seen = new Map();
for (const it of items) {
  const n = (seen.get(it.id) ?? 0) + 1;
  seen.set(it.id, n);
  if (n > 1) it.id = `${it.id}#${n}`;
}
items.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

const out = `// GENERATED by scripts/model-line-catalog.mjs from scripts/model-line-layout.tsv - edit those, not this file.
//   Machines sorted by machine code. file = the friend's GLB in public/model-line/ (metres, Y up). x/z = plant metres (centre),
//   rot = degrees about Y, w/d/h = footprint after rot. via = how the GLB was chosen: CODE (same code) · MODEL (model name) ·
//   TYPE (same machine type, stand-in) · UNPLACED (GLB not on the layout yet -> STAGING row).
export type Bay = { id: string; name: string; th: string; x0: number; x1: number; z0?: number; z1?: number };
export type Machine = { id: string; file: string; name: string; model: string; via: "CODE" | "MODEL" | "TYPE" | "UNPLACED"; cat: string; ton: number; bay: string; x: number; z: number; rot: number; w: number; d: number; h: number; cx: number; cz: number; tris: number };
export const PLANT = { z0: 0, z1: ${DEPTH}, length: ${mx(712)} };
export const BAYS: Bay[] = ${JSON.stringify(BAYS)};
export const MACHINES: Machine[] = [
${items.map((m) => "  " + JSON.stringify(m)).join(",\n")},
];
`;
fs.writeFileSync(path.join(root, "src", "app", "(app)", "model-line", "catalog.ts"), out);
const by = (k) => items.reduce((a, it) => ((a[it[k]] = (a[it[k]] ?? 0) + 1), a), {});
console.log(items.length, "machines · via", by("via"), "\nbays", by("bay"));
