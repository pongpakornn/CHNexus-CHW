// Things of the plant that can be moved in MASTER DATA > MODEL LINE > LAYOUT like a machine (a rack, a bin, a board ...) although they stand in extras.glb · used by model-line-lod.mjs
//   Every module has a table: export const MOVE = [{ id, name, th, box: [x0, x1, z0, z1], y?: [y0, y1], area?: node, not?: (part) => boolean }], in the coordinates its function returns.
//     A loose part (one colour, connected) belongs to the first entry whose box holds it completely (1 cm to spare). Without y: everything but floor paint (no thickness and below 7 cm).
//     With y: its underside and its top lie between the two (pile on a table, floor mat).
//     id: FX-<zone>-<thing>[-n], at most 40 characters, NEVER renamed: saved layouts use it · name: UPPERCASE English · th: short Thai
//   node scripts/model-line-move.mjs <module> ["FX-ID"] = look at one table: size and triangles of each prop, share, what is left over (modules: no name lists them)
//   The bake gives every vertex the number of its prop (_PROP), the list of ids is in the node (extras.props), the rest is in src/app/(app)/model-line/props.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deserialize } from "node:v8";
import { looseParts, MODULES } from "./model-line-edits.mjs";
import { WIDEN, wideZ } from "./model-line-widen.mjs";

export const PROPS_FILE = fileURLToPath(new URL("../src/app/(app)/model-line/props.json", import.meta.url));
const FLOOR = 0.07;
const GAP = 0.01;
const FIXED = /^(site_|Crane_|area_walls$|area_canopy_|floor_point_calls$|compass$)/; // painted, hung up or a wall: stays
// in the plant file only what is called so: its boxes are open, their undersides are loose plates on the floor
const paint = (p) => p.hi[1] <= FLOOR && p.hi[1] - p.lo[1] < 0.002 && /^NEW_#|paint|line|text|stripe|tape|ink$/i.test(p.mat);
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** the rules of one table, before anything is drawn */
export function checkTable(table, from, seen = new Map()) {
  for (const e of table) {
    const bad = (why) => { throw new Error(`MOVE of ${from}: ${e.id} ${why}`); };
    if (!/^FX-[A-Z0-9]+(-[A-Z0-9]+)+$/.test(e.id ?? "") || e.id.length > 40) bad("is no id (FX-<zone>-<thing>[-n], at most 40 characters)");
    if (seen.has(e.id)) bad(`is there twice (also in ${seen.get(e.id)})`);
    seen.set(e.id, from);
    if (!e.name || e.name !== e.name.toUpperCase()) bad("needs a name in capitals");
    if (!/[฀-๿]/.test(e.th ?? "")) bad("needs a Thai name (th)");
    if (e.kind != null && !KINDS.includes(e.kind)) bad(`has an unknown kind (${KINDS.join(" / ")})`);
    if (e.decks != null && !(Array.isArray(e.decks) && e.decks.length && e.decks.every((d) => d >= 0 && d < 6))) bad("needs decks: [metres above its underside, ...]");
    if (e.box?.length !== 4 ||!(e.box[0] < e.box[1] && e.box[2] < e.box[3]) || (e.y && !(e.y[0] < e.y[1]))) bad("needs box: [x0, x1, z0, z1] (and y: [y0, y1]) with the smaller number first");
  }
  return table;
}
const fits = (e, p) =>
  p.lo[0] >= e.box[0] - GAP && p.hi[0] <= e.box[1] + GAP && p.lo[2] >= e.box[2] - GAP && p.hi[2] <= e.box[3] + GAP &&
  (e.y ? p.lo[1] >= e.y[0] - 0.005 && p.hi[1] <= e.y[1] + 0.005 : !paint(p)) && (!e.area || e.area === p.area) && !e.not?.(p);

/** raw = pieces { g, pos, nor, I, mat }: the parts of a prop become pieces of their own with prop = id, changed in place
 *  entriesOf = table for a piece, null = not looked at · -> { props: Map id -> { e, lo, hi, tris }, left: loose parts above the floor that belong to none } */
export function splitProps(raw, entriesOf) {
  const props = new Map();
  const left = [];
  for (const r of [...raw]) {
    // a fixed node gives only what a row asks of it by name (area: the STOP marks on floor_point_calls)
    const table = FIXED.test(r.g) ? entriesOf(r)?.filter((e) => e.area === r.g) : entriesOf(r);
    if (!table || (FIXED.test(r.g) && !table.length)) continue;
    const [by, rest] = [new Map(), []];
    for (const p of looseParts(r)) {
      Object.assign(p, { area: r.g, mat: r.mat.name ?? "" });
      const e = table.find((q) => fits(q, p));
      if (!e) {
        rest.push(...p.idx);
        if (!paint(p)) left.push(p);
        continue;
      }
      (by.get(e.id) ?? by.set(e.id, []).get(e.id)).push(...p.idx);
      const q = props.get(e.id) ?? { e, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], tris: 0 };
      props.set(e.id, q);
      for (let c = 0; c < 3; c++) [q.lo[c], q.hi[c]] = [Math.min(q.lo[c], p.lo[c]), Math.max(q.hi[c], p.hi[c])];
      q.tris += p.idx.length / 3;
    }
    if (!by.size) continue;
    r.I = Uint32Array.from(rest);
    for (const [id, idx] of by) {
      const at = (a) => a && Float32Array.from(idx.flatMap((v) => [a[v * 3], a[v * 3 + 1], a[v * 3 + 2]]));
      raw.push({ ...r, prop: id, pos: at(r.pos), nor: at(r.nor), I: Uint32Array.from(idx, (_, i) => i) });
    }
  }
  return { props, left };
}
/** optional fields of a table row that go to props.json as they are (data contract of LAYOUT): kind = which rules (box / pallet / bin / rack / fence / nbt), maxLevels = how many pile up,
 *  decks = heights above its underside where boxes can stand, group = default group of the pieces cut from one set, tint / label = the model has such a material / mesh */
const EXTRA = ["kind", "maxLevels", "decks", "group", "tint", "label"];
const KINDS = ["box", "pallet", "bin", "rack", "fence", "nbt"];
/** row of props.json: a machine without a model, its origin = the middle of its box on the floor */
export const propRow = ({ e, lo, hi, tris }) => {
  const [x, z] = [r2((lo[0] + hi[0]) / 2), r2((lo[2] + hi[2]) / 2)];
  const row = { id: e.id, name: e.name, th: e.th, x, z, rotY: 0, b: [lo[0] - x, Math.max(0, lo[1]), lo[2] - z, hi[0] - x, hi[1], hi[2] - z].map(r3), tris };
  for (const f of EXTRA) if (e[f] != null) row[f] = e[f]; // only where the table says so: the other rows stay as they were
  return row;
};
/** entry written in the coordinates of the plant file -> today, its own test still sees the old ones */
const widened = (e) => {
  const d = wideZ(e.box[2]) - e.box[2];
  const back = ([x, y, z]) => [x, y, z - d];
  return { ...e, box: [e.box[0], e.box[1], e.box[2] + d, e.box[3] + d], not: e.not && ((p) => e.not({ ...p, lo: back(p.lo), hi: back(p.hi) })) };
};

/** all tables on one file of the bake · machineIds: no prop may take the id of a machine · -> rows of props.json */
export function moveAll(raw, machineIds = []) {
  const seen = new Map(machineIds.map((id) => [id, "catalog.ts"]));
  const tables = new Map();
  for (const [name, m] of Object.entries(MODULES)) {
    const t = checkTable(m.MOVE(), name, seen);
    const across = m.old && t.find((e) => e.box[2] < WIDEN.cut && e.box[3] > WIDEN.cut);
    if (across) throw new Error(`MOVE of ${name}: ${across.id} lies across the aisle (z ${WIDEN.cut})`);
    tables.set(name, m.old ? t.map(widened) : t);
  }
  const { props, left } = splitProps(raw, (r) => { const t = tables.get(r.from ?? "edits"); return t?.length ? t : null; });
  return { rows: [...tables.values()].flat().filter((e) => props.has(e.id)).map((e) => propRow(props.get(e.id))), empty: [...tables.values()].flat().filter((e) => !props.has(e.id)).map((e) => e.id), left };
}

/** what is left, put together where it touches (3 cm): the sizes one needs to write a table */
function groupsOf(parts) {
  const up = parts.map((_, i) => i);
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const order = parts.map((_, i) => i).sort((a, b) => parts[a].lo[0] - parts[b].lo[0]);
  let open = [];
  for (const i of order) {
    open = open.filter((k) => parts[k].hi[0] > parts[i].lo[0] - 0.03);
    for (const k of open) if ([1, 2].every((c) => parts[k].lo[c] < parts[i].hi[c] + 0.03 && parts[i].lo[c] < parts[k].hi[c] + 0.03)) up[root(k)] = root(i);
    open.push(i);
  }
  const out = new Map();
  parts.forEach((p, i) => {
    const g = out.get(root(i)) ?? { lo: [...p.lo], hi: [...p.hi], tris: 0, n: 0, mats: new Set() };
    out.set(root(i), g);
    for (let c = 0; c < 3; c++) [g.lo[c], g.hi[c]] = [Math.min(g.lo[c], p.lo[c]), Math.max(g.hi[c], p.hi[c])];
    g.tris += p.idx.length / 3;
    g.n++;
    g.mats.add(p.mat.replace("NEW_", ""));
  });
  return [...out.values()].sort((a, b) => b.tris - a.tris);
}

function look(name, only) {
  let m = MODULES[name];
  const file = process.argv.find((a) => a.startsWith("--raw="))?.slice(6);
  const node = process.argv.find((a) => a.startsWith("--node="))?.slice(7);
  if (name === "edits" && file) {
    const all = deserialize(fs.readFileSync(file)).filter((r) => !node || r.g === node);
    if (!node) return console.log(`nodes: ${[...new Set(all.map((r) => r.g))].join(", ")}`);
    m = { draw: () => all.map((r) => ({ ...r })), MOVE: () => MODULES.edits.MOVE().filter((e) => e.area === node) };
  }
  if (!m?.draw) {
    console.log(`modules: ${Object.keys(MODULES).filter((k) => MODULES[k].draw).join(", ")}${m ? ` · ${name} is the plant file itself: edits --raw=<plant.bin of a trial bake> [--node=<node>]` : ""}`);
    process.exitCode = 1;
    return;
  }
  const table = checkTable(m.MOVE(), name);
  const [raw, far] = [m.draw(false), m.draw(true)];
  const total = raw.filter((r) => !FIXED.test(r.g) || table.some((e) => e.area === r.g)).reduce((n, r) => n + r.I.length / 3, 0);
  const { props, left } = splitProps(raw, () => table);
  const light = splitProps(far, () => table).props;
  let [inProp, errors] = [0, 0];
  for (const e of table) {
    const p = props.get(e.id);
    if (!p) {
      errors++;
      console.log(`  EMPTY  ${e.id} ${JSON.stringify(e.box)}`);
      continue;
    }
    inProp += p.tris;
    if (only && e.id !== only) continue;
    const s = [0, 1, 2].map((c) => (p.hi[c] - p.lo[c]).toFixed(2)).join(" x ");
    // how near its things come to the edge of the box: 0 = probably more of it outside
    const room = Math.min(p.lo[0] - e.box[0], e.box[1] - p.hi[0], p.lo[2] - e.box[2], e.box[3] - p.hi[2]);
    console.log(`  ${e.id.padEnd(28)} ${e.name.padEnd(24)} x ${p.lo[0].toFixed(2)}..${p.hi[0].toFixed(2)}  y ${p.lo[1].toFixed(2)}..${p.hi[1].toFixed(2)}  z ${p.lo[2].toFixed(2)}..${p.hi[2].toFixed(2)}  size ${s}  ${p.tris} tris, far ${light.get(e.id)?.tris ?? "NOTHING"}${p.lo[1] > 0.05 ? "  hangs" : ""}${room > 0.3 ? `  box ${room.toFixed(2)} m too large` : ""}`);
  }
  const rest = left.reduce((n, p) => n + p.idx.length / 3, 0);
  console.log(`${name}: ${props.size} props, ${inProp} of ${total} triangles = ${((inProp / total) * 100).toFixed(1)} % · left over above the floor: ${left.length} parts, ${rest} triangles`);
  const groups = groupsOf(left);
  for (const g of groups.slice(0, 60)) console.log(`  left  x ${g.lo[0].toFixed(2)}..${g.hi[0].toFixed(2)}  y ${g.lo[1].toFixed(2)}..${g.hi[1].toFixed(2)}  z ${g.lo[2].toFixed(2)}..${g.hi[2].toFixed(2)}  ${g.n} parts, ${g.tris} tris  ${[...g.mats].slice(0, 5).join(" ")}`);
  if (groups.length > 60) console.log(`  ... ${groups.length - 60} more groups`);
  if (errors) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) look(process.argv[2], process.argv.slice(3).find((a) => a.startsWith("FX-")));
if (!fs.existsSync(PROPS_FILE)) fs.writeFileSync(PROPS_FILE, "[]\n"); // the page imports it, also before the first bake
