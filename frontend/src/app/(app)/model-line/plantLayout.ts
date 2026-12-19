// 🏭 MODEL LINE layout (API /master/model-items, script 174): only what differs from catalog.ts is saved - moved / hidden machines and added items
//   pure helpers (tested in plantLayout.test.ts) + applyLayout, which puts the saved layout into MACHINES / PLACES for every page
import { BAYS, MACHINES, type Machine } from "./catalog";
import EQUIP from "./equipment.json";
import PROP_ROWS from "./props.json";
import { nextSpot, type Rail, snapEnd } from "./snapping";
import { bareDecks, carry, fall, type Pose, ridersOf, settle, type Aim, type Solid } from "./stacking";
import { EQUIPMENT, PLACES, placeOf } from "./zoneModel";

/** fileName null = a catalog machine that was moved or hidden · set = an added item · y = height it stands at (missing = on the floor, script 179) · rotY in degrees · revision 0 = not saved yet */
export type Item = { modelId: string; fileName: string | null; name: string | null; x: number; y?: number; z: number; rotY: number; hidden: boolean; revision: number } & Partial<FloorSize> & ItemMore;
/** script 195 · groupId: items that move as one ("" = taken out of the group its prop ships with) · locked = cannot be moved / changed · label = customer code on a box, number on an NBT pallet · (color of FloorSize = its paint too) */
export type ItemMore = { groupId?: string | null; locked?: boolean; label?: string | null };
/** only a floor frame / line has them (script 194): w = width or length, d = depth (a line has none), lineW = width of the paint, all in metres */
export type FloorSize = { w: number | null; d: number | null; lineW: number | null; color: string | null };
/** flex = script 194 ran: floor frames / lines and own tools · tools = what the users added to the toolbox */
/** walkway false = script 196 did not run: no WALKWAY colour (missing = an older API: it answers the SAVE itself) */
export type LayoutRes = { ready: boolean; canEdit: boolean; heights?: boolean; flex?: boolean; group?: boolean; walkway?: boolean; items: Item[]; models?: ModelFile[]; tools?: ToolRow[] };
/** an own tool: url + b = an imported GLB · sourceId = a prop of the plant saved as a tool · mine = this user may delete it */
export type ToolRow = { toolId: number; name: string; th: string; file: string; sourceId: string | null; url: string | null; b: number[] | null; tris: number; mine: boolean; thumb?: string | null };
/** a model uploaded in Machine Information: file = its name in a saved item, url = where it is (with a version), b = its box in metres */
export type ModelFile = { code: string; name: string | null; type: string | null; file: string; url: string; b: number[]; tris: number };
export const MAX_ADDED = 500; // same limit as the API · the engine keeps this many free slots

const r2 = (v: number) => Math.round(v * 100) / 100;
const BASE: Machine[] = [...MACHINES]; // before any saved layout
/** a thing that stands in the plant model itself: moved, turned, hidden like a machine, but none: in no list, count, zone or search · file "" = it has no model of its own */
export type Prop = Machine & { th: string; group?: string } & Rules;
/** PLAN-model-line-flex2.md: what a tool / prop is and may do · kind + maxLevels = so many of that kind on each other · decks = heights (above its underside) where boxes are put · tint = its material `tint` takes a colour · label = it has `label` quads for a text */
/** deckAreas (PLAN-model-line-flex3.md) = [x0, z0, x1, z1] in its own metres: only there things are put at the `decks` height (the beds of a tugger train), none = its whole footprint */
export type Rules = { stack?: number; kind?: string; maxLevels?: number; decks?: number[]; deckAreas?: number[][]; tint?: boolean; label?: "box" | "number" };
const rulesOf = ({ stack, kind, maxLevels, decks, deckAreas, tint, label }: Rules): Rules => ({ stack, kind, maxLevels, decks, deckAreas, tint, label });
const BASE_PROPS: Prop[] = (PROP_ROWS as ({ id: string; name: string; th: string; x: number; z: number; rotY: number; b: number[]; group?: string } & Rules)[]).map((p) => ({
  ...rulesOf(p), group: p.group,
  id: p.id, file: "", name: p.name, th: p.th, model: p.name, cat: EQUIPMENT, ton: 0, factory: null, bay: bayAt(p.x, p.z), placeholder: false, x: p.x, y: 0, z: p.z, rotY: p.rotY, sx: 1, sy: 1, sz: 1,
  b: p.b, w: r2(p.b[3] - p.b[0]), h: r2(p.b[4] - p.b[1]), d: r2(p.b[5] - p.b[2]), tris: 0,
}));
export const PROP_ID: ReadonlyMap<string, Prop> = new Map(BASE_PROPS.map((p) => [p.id, p]));
/** where it stands without a saved layout: machines and props */
export const BASE_ID: ReadonlyMap<string, Machine> = new Map([...BASE, ...BASE_PROPS].map((m) => [m.id, m]));
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const deg = (rad: number) => r2((((rad * 180) / Math.PI) % 360) + (rad < -1e-4 ? 360 : 0)) % 360;

/** what can be added: the equipment, then every machine model of the plant (one per GLB) */
export type Tool = Machine & { th?: string } & Rules; // stack = can pile up: height of the next item on top
export const EQUIP_TOOLS: Tool[] = (EQUIP as ({ file: string; name: string; th: string; b: number[]; tris: number } & Rules)[]).map((e) => ({
  ...rulesOf(e),
  id: e.file, file: e.file, name: e.name, th: e.th, model: e.name, cat: EQUIPMENT, ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: 1, sy: 1, sz: 1,
  b: e.b, w: r2(e.b[3] - e.b[0]), h: r2(e.b[4] - e.b[1]), d: r2(e.b[5] - e.b[2]), tris: e.tris,
}));

/* ---------- made models: no GLB, the engine builds them from the name "/~..." ---------- */
export const FLOOR_FRAME = "FLOOR_FRAME.glb";
export const FLOOR_LINE = "FLOOR_LINE.glb";
export const FLOOR_FILL = "FLOOR_FILL.glb"; // PLAN-model-line-flex3.md: a filled area, LineW = its edge (none = no edge)
/** paint of a floor frame / line / fill · HAZARD = black and yellow blocks · WALKWAY = blue, its edge cream (script 196) · BLACK / GREY = script 195 */
export const FLOOR_COLORS: Record<string, string> = { YELLOW: "#f2c81d", ORANGE: "#f08a24", WHITE: "#f4f4f1", RED: "#d63a32", BLUE: "#2f6fd6", GREEN: "#2e9e57", HAZARD: "#f2c81d", WALKWAY: "#6cb4e4", GREY: "#8a8f98", BLACK: "#1b1d20" };
const EDGE_CREAM = "#f3ecb0";
/** walkway = the API takes the WALKWAY colour (LayoutRes.walkway): a new fill is one, else blue */
export const FLOOR_OPT = { walkway: true };
export const FLOOR_LIMIT = { size: [0.2, 60], lineW: [0.03, 1] } as const; // same as the API
export type FloorSpec = { line: boolean; fill?: boolean; w: number; d: number; lineW: number; color: string }; // a line: d = lineW · a fill: lineW 0 = no edge
const FLOOR_H = 0.03; // above the paint of the floor
const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
export const isFloor = (file: string | null | undefined): file is string => file === FLOOR_FRAME || file === FLOOR_LINE || file === FLOOR_FILL;
/** size of a floor item, whatever is missing or out of range made good · a fill: lineW undefined = a new one (a walkway gets its edge), null = no edge */
export function floorOf(it: Pick<Item, "fileName"> & Partial<FloorSize>): FloorSpec {
  const line = it.fileName === FLOOR_LINE;
  const fill = it.fileName === FLOOR_FILL;
  const color = it.color && FLOOR_COLORS[it.color] ? it.color : !fill ? "YELLOW" : FLOOR_OPT.walkway ? "WALKWAY" : "BLUE";
  const lineW = fill && !it.lineW ? (it.lineW === undefined && color === "WALKWAY" ? 0.12 : 0) : r2(within(it.lineW || 0.1, FLOOR_LIMIT.lineW));
  return { line, ...(fill && { fill }), w: r2(within(it.w || (line ? 3 : fill ? 2 : 2.5), FLOOR_LIMIT.size)), d: line ? lineW : r2(within(it.d || (fill ? 6 : 4), FLOOR_LIMIT.size)), lineW, color };
}
export const floorFile = (s: FloorSpec) => `/~floor/${s.fill ? "A" : s.line ? "L" : "F"}/${s.w}/${s.d}/${s.lineW}/${s.color}`;
export function floorSpec(file: string): FloorSpec | null {
  const m = /^\/~floor\/([LFA])\/([\d.]+)\/([\d.]+)\/([\d.]+)\/([A-Z]+)$/.exec(file);
  return m && { line: m[1] === "L", ...(m[1] === "A" && { fill: true }), w: +m[2], d: +m[3], lineW: +m[4], color: m[5] };
}
/** the paint as flat boxes around the middle (x0 < x1, z0 < z1), c = colour · y = below the other paint (a fill lies under frames and lines) */
export function floorStrips(s: FloorSpec): { x0: number; z0: number; x1: number; z1: number; c: string; y?: number }[] {
  const [hw, hd] = [s.w / 2, s.d / 2];
  const t = Math.min(s.lineW, s.w / 2, s.d / 2);
  const whole = [[-hw, -hd, hw, hd]];
  const ring = t * 2 >= Math.min(s.w, s.d) ? whole : [[-hw, -hd, hw, -hd + t], [-hw, hd - t, hw, hd], [-hw, -hd + t, -hw + t, hd - t], [hw - t, -hd + t, hw, hd - t]];
  const c = FLOOR_COLORS[s.color] ?? FLOOR_COLORS.YELLOW;
  const plain = (bars: number[][], c: string, y?: number) => bars.map(([x0, z0, x1, z1]) => ({ x0, z0, x1, z1, c, ...(y && { y }) }));
  // shortcut: straight blocks, not slanted stripes; slant them when the look matters
  const blocks = (bars: number[][], step: number, y?: number) =>
    bars.flatMap(([x0, z0, x1, z1]) => {
      const along = x1 - x0 >= z1 - z0;
      const len = along ? x1 - x0 : z1 - z0;
      const n = Math.max(1, Math.round(len / step));
      return Array.from({ length: n }, (_, k) => {
        const [a, b] = [(k / n) * len, ((k + 1) / n) * len];
        return { ...(along ? { x0: x0 + a, z0, x1: x0 + b, z1 } : { x0, z0: z0 + a, x1, z1: z0 + b }), c: k % 2 ? "#1b1b1b" : c, ...(y && { y }) };
      });
    });
  if (s.fill) {
    const inner = ring === whole && t > 0 ? [] : [[-hw + t, -hd + t, hw - t, hd - t]];
    const edge = s.color === "WALKWAY" ? EDGE_CREAM : s.color === "WHITE" ? FLOOR_COLORS.YELLOW : FLOOR_COLORS.WHITE;
    return [...(s.color === "HAZARD" ? blocks(inner, 0.5, -0.01) : plain(inner, c, -0.01)), ...(t > 0 ? plain(ring, edge, -0.005) : [])];
  }
  const bars = s.line ? whole : ring;
  return s.color === "HAZARD" ? blocks(bars, Math.max(0.2, t * 2)) : plain(bars, c);
}
const floorTool = (it: Pick<Item, "fileName"> & Partial<FloorSize>): Tool => {
  const s = floorOf(it);
  const name = s.fill ? "FLOOR FILL" : s.line ? "FLOOR LINE" : "FLOOR FRAME";
  return { id: it.fileName!, file: floorFile(s), name, th: s.fill ? "พื้นสี ปรับกว้าง ยาว สี และขอบได้ (ทางเดิน พื้นที่วางของ ฯลฯ)" : s.line ? "เส้นบนพื้น ปรับความยาว ความหนา และสีได้" : "กรอบสี่เหลี่ยมบนพื้น ปรับขนาด ความหนาเส้น และสีได้ (ช่องจอด ฯลฯ)", model: name, cat: EQUIPMENT, ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: 1, sy: 1, sz: 1, b: [-s.w / 2, 0, -s.d / 2, s.w / 2, FLOOR_H, s.d / 2], w: s.w, h: FLOOR_H, d: s.d, tris: 0 };
};
export const FLOOR_TOOLS: Tool[] = [floorTool({ fileName: FLOOR_FRAME }), floorTool({ fileName: FLOOR_LINE }), floorTool({ fileName: FLOOR_FILL })];
/** a fence / rail: DRAW FENCE puts a run of it (kind "fence", or an equipment tool named so) */
export const isFence = (t: (Rules & { name?: string; cat?: string }) | undefined) => !!t && (t.kind === "fence" || (t.cat === EQUIPMENT && /\b(FENCE|RAIL)\b/.test(t.name ?? "")));
/** a copy of a prop of the plant (the engine takes its triangles out of the area it is drawn in): the name an item saves <-> the prop */
export const propFile = (id: string) => `PROP_${id}.glb`;
const propOf = (file: string) => (/^PROP_(.+)\.glb$/.exec(file) ?? [])[1];
/** prop id of a made model name of the engine */
export const propOfMade = (file: string) => (file.startsWith("/~prop/") ? file.slice(7) : null);
function propTool(file: string, row?: ToolRow): Tool | undefined {
  const p = PROP_ID.get(propOf(file) ?? "");
  return p && { ...p, id: file, file: `/~prop/${p.id}`, name: row?.name ?? p.name, th: row?.th ?? p.th, model: row?.name ?? p.name, bay: "OTHER", x: 0, y: 0, z: 0, rotY: 0 };
}

/* ---------- dressed models: the same GLB with another colour / text, the engine makes each one once from the name "<url>#c=<COLOR>&l=<text>&k=<b|n>" ---------- */
/** colours of a tool with `tint` (Master.ModelItems.Color) */
export const TINTS: Record<string, string> = { BLACK: "#1b1d20", GREY: "#8a8f98", BLUE: "#2f6fd6", GREEN: "#2e9e57", RED: "#d63a32", YELLOW: "#f2c81d", ORANGE: "#f08a24", WHITE: "#f4f4f1" };
export type Dress = { url: string; color: string | null; text: string; number: boolean };
export function dressOf(file: string): Dress | null {
  const m = /^(\/[^#]+)#c=([A-Z]*)&l=([^&]*)&k=([bn])$/.exec(file);
  return m && { url: m[1], color: TINTS[m[2]] ?? null, text: decodeURIComponent(m[3]), number: m[4] === "n" };
}
/** text on its label: CHR or CHR-<customer> on a box · on an NBT pallet the saved number, else no = its place in the row of all of them */
export const labelOf = (t: Rules | undefined, it: Pick<Item, "label">, no?: number) => (t?.label === "box" ? (it.label ? `CHR-${it.label}` : "CHR") : t?.label === "number" ? (it.label ?? (no ? String(no) : "")) : "");
function dressed(t: Tool, it: Item, no?: number): Tool {
  const c = t.tint && it.color && TINTS[it.color] ? it.color : "";
  const l = labelOf(t, it, no);
  if ((!c && !l) || t.file.startsWith("/~")) return t;
  return { ...t, file: `${t.file[0] === "/" ? t.file.split("#")[0] : `/model-line/${encodeURIComponent(t.file)}`}#c=${c}&l=${encodeURIComponent(l)}&k=${t.label === "number" ? "n" : "b"}` };
}
/** running numbers of the items with a number label (NBT pallets): 1..N by their id, so moving one never renumbers the others */
export function numbersOf(items: Item[]): Map<string, number> {
  const list = items.filter((i) => i.fileName && !i.hidden && toolOf(i.fileName)?.label === "number").sort((a, b) => (a.modelId < b.modelId ? -1 : a.modelId > b.modelId ? 1 : 0));
  return new Map(list.map((i, n) => [i.modelId, n + 1]));
}

export const MACHINE_TOOLS: Tool[] = [...new Map(BASE.filter((m) => !m.placeholder).map((m) => [m.file, m])).values()];
const TOOL = new Map([...MACHINE_TOOLS, ...EQUIP_TOOLS].map((t) => [t.file, t]));
/** model of a machine number that ships with the app (Machine Information shows it) */
export const builtInModel = (code: string) => {
  const m = BASE_ID.get(code);
  return m && !m.placeholder ? `/model-line/${encodeURIComponent(m.file)}` : null;
};
// uploaded models: file -> tool · machine number -> tool
let UPLOADS = new Map<string, Tool>();
let UP_CODE = new Map<string, Tool>();
let OWN = new Map<string, Tool>(); // own tools of the toolbox: saved file name -> tool
export function setModels(models: ModelFile[], tools: ToolRow[] = []) {
  OWN = new Map(
    tools.flatMap((r): [string, Tool][] => {
      const b = r.b;
      const t = r.sourceId ? propTool(r.file, r) : r.url && b?.length === 6 ? { id: r.file, file: r.url, name: r.name, th: r.th, model: r.name, cat: EQUIPMENT, ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: -b[1], z: 0, rotY: 0, sx: 1, sy: 1, sz: 1, b, w: r2(b[3] - b[0]), h: r2(b[4] - b[1]), d: r2(b[5] - b[2]), tris: r.tris } : undefined;
      return t ? [[r.file, t]] : []; // a prop that is no longer in the plant: no tool
    }),
  );
  const list = models.map((f): [ModelFile, Tool] => [
    f,
    { id: f.file, file: f.url, name: f.code, th: f.name ?? undefined, model: f.code, cat: BASE_ID.get(f.code)?.cat ?? "OTHER", ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: -f.b[1], z: 0, rotY: 0, sx: 1, sy: 1, sz: 1, b: f.b, w: r2(f.b[3] - f.b[0]), h: r2(f.b[4] - f.b[1]), d: r2(f.b[5] - f.b[2]), tris: f.tris },
  ]);
  UPLOADS = new Map(list.map(([f, t]) => [f.file, t]));
  UP_CODE = new Map(list.map(([f, t]) => [f.code, t]));
}
const toolOf = (file: string) => TOOL.get(file) ?? UPLOADS.get(file) ?? OWN.get(file) ?? (isFloor(file) ? floorTool({ fileName: file }) : propTool(file));
/** the model of an added item: a floor frame / line is as big as the item says */
const modelOf = (it: Item) => (isFloor(it.fileName) ? floorTool(it) : it.fileName ? toolOf(it.fileName) : undefined);
/** own tools in the order of the API */
export const ownTools = (rows: ToolRow[] = []): Tool[] => rows.map((r) => OWN.get(r.file)).filter((t) => t !== undefined);
/** the name to save for a model on the plant (an uploaded one is drawn from its url) */
export const fileOf = (m: Machine) => [...UPLOADS.values()].find((t) => t.file === m.file)?.id ?? m.file;
/** every machine number that has a model, for the toolbox: the plant first, then the uploaded ones */
export const machineList = (): Tool[] => [...BASE.map((m) => ({ ...m, ...(UP_CODE.has(m.id) && { placeholder: false, th: UP_CODE.get(m.id)!.th }) })), ...[...UP_CODE].filter(([code]) => !BASE_ID.has(code)).map(([, t]) => t)].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

function bayAt(x: number, z: number) {
  return BAYS.filter((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1).sort((p, q) => (p.x1 - p.x0) * (p.z1 - p.z0) - (q.x1 - q.x0) * (q.z1 - q.z0))[0]?.id ?? "OTHER";
}
const atItem = (m: Machine, it: Item): Machine => {
  const at = { ...m, x: it.x, y: m.y + (it.y ?? 0), z: it.z, rotY: (it.rotY * Math.PI) / 180 };
  const p = placeOf(at);
  return { ...at, bay: bayAt(p.x, p.z) };
};

/** its uploaded model instead of the built-in one, on the same middle */
const ownModel = (m: Machine): Machine => {
  const t = UP_CODE.get(m.id);
  if (!t) return m;
  const n = { ...m, file: t.file, placeholder: false, y: t.y, sx: 1, sy: 1, sz: 1, b: t.b, w: t.w, h: t.h, d: t.d, tris: t.tris };
  const [was, now] = [placeOf(m), placeOf(n)];
  return { ...n, x: m.x + was.x - now.x, z: m.z + was.z - now.z };
};
/** an item as it stands on the plant · null = its GLB is gone */
export function machineOf(it: Item, no?: number): Machine | null {
  if (!it.fileName) return BASE_ID.has(it.modelId) ? ownModel(atItem(BASE_ID.get(it.modelId)!, it)) : null;
  const t = modelOf(it);
  return t ? atItem({ ...dressed(t, it, no), id: it.modelId, name: it.name || t.name }, it) : null;
}
/** machines of the plant with the layout on top */
export function layoutMachines(items: Item[]): Machine[] {
  const by = new Map(items.map((i) => [i.modelId, i]));
  const out = BASE.flatMap((m) => {
    const it = by.get(m.id);
    return !it ? [ownModel(m)] : it.hidden ? [] : [ownModel(atItem(m, it))];
  });
  const nos = numbersOf(items);
  for (const it of items) {
    const m = it.fileName && machineOf(it, nos.get(it.modelId)); // a GLB that is gone is skipped, its row stays
    if (m) out.push(m);
  }
  return out;
}
/** props with the layout on top, without the removed ones · one that was not moved stays the same object */
export function layoutProps(items: Item[]): Machine[] {
  const by = new Map(items.map((i) => [i.modelId, i]));
  return BASE_PROPS.flatMap((p) => {
    const it = by.get(p.id);
    return !it ? [p] : it.hidden ? [] : [atItem(p, it)];
  });
}
/** props of the saved layout */
export let PROPS: Machine[] = BASE_PROPS;
/** the saved layout becomes the plant of every page: lists, zones, flows */
export function applyLayout(items: Item[]) {
  MACHINES.splice(0, MACHINES.length, ...layoutMachines(items));
  PROPS = layoutProps(items);
  PLACES.clear();
  for (const m of MACHINES) PLACES.set(m.id, placeOf(m));
}

/* ---------- editing a draft (a plain list, never changed in place) ---------- */
export const itemOf = (items: Item[], id: string): Item | undefined => {
  const it = items.find((i) => i.modelId === id);
  const m = BASE_ID.get(id);
  return it ?? (m && { modelId: id, fileName: null, name: null, x: m.x, z: m.z, rotY: deg(m.rotY), hidden: false, revision: 0 });
};
const put = (items: Item[], it: Item) => (items.some((i) => i.modelId === it.modelId) ? items.map((i) => (i.modelId === it.modelId ? it : i)) : [...items, it]);
export function editItem(items: Item[], id: string, p: Partial<Pick<Item, "x" | "y" | "z" | "rotY" | "name" | "hidden"> & FloorSize & ItemMore>): Item[] {
  const old = itemOf(items, id);
  if (!old) return items;
  const it = { ...old, ...p };
  const f = isFloor(it.fileName) ? floorOf(it) : null; // its middle is its origin: a new size never moves it
  return put(items, { ...it, x: r2(it.x), y: Math.max(0, r3(it.y ?? 0)), z: r2(it.z), rotY: r2(((it.rotY % 360) + 360) % 360), ...(f && { w: f.w, d: f.line ? null : f.d, lineW: f.lineW || null, color: f.color }) });
}
const toolFor = (it: Item): Tool | undefined => (it.fileName ? modelOf(it) : BASE_ID.get(it.modelId));
/** what an item is and may do (kind, tint, label ...) */
export const rulesFor = (it: Item): Rules => toolFor(it) ?? {};
/** centre on the floor of an item (its GLB origin can be off the middle) */
export function centreOf(it: Item) {
  const t = toolFor(it);
  return t ? placeOf(atItem(t, it)) : null;
}
const inside = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const SITE = { x0: -130, x1: 340, z0: -160, z1: 70 }; // ground around the plant, inside the limits of the API
/** move / turn by the centre of the machine, never off the site */
export function placeItem(items: Item[], id: string, at: Partial<Pose>): Item[] {
  const old = itemOf(items, id);
  const c = old && centreOf(old);
  if (!old || !c) return items;
  const turned = { ...old, rotY: at.rotY ?? old.rotY };
  const n = centreOf(turned)!;
  return editItem(items, id, { rotY: turned.rotY, y: at.y ?? old.y, x: old.x + inside(at.x ?? c.x, SITE.x0, SITE.x1) - n.x, z: old.z + inside(at.z ?? c.z, SITE.z0, SITE.z1) - n.z });
}
/** code = a machine number that is not on the plant yet: it keeps that number, so zones and live data find it */
export function addItem(items: Item[], file: string, x: number, z: number, rotY = 0, code?: string): { items: Item[]; id: string } {
  const t = toolOf(file)!;
  const id = code ?? `NEW-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
  const n = items.filter((i) => i.fileName === file).length + 1;
  const it: Item = { modelId: id, fileName: file, name: code ?? `${t.cat === EQUIPMENT ? t.name : t.model} #${n}`, x, z, rotY, hidden: false, revision: 0 };
  return { items: placeItem([...items, it], id, { x, z }), id };
}
/** added = gone, what stood on it comes down · catalog machine = hidden, can come back */
export function removeItem(items: Item[], id: string): Item[] {
  if (!items.find((i) => i.modelId === id)?.fileName) return editItem(items, id, { hidden: true });
  const list = solids(items);
  const down = fall(list.filter((s) => s.id !== id), ridersOf(list, id));
  return items.filter((i) => i.modelId !== id).map((i) => (down.has(i.modelId) ? { ...i, y: r3(down.get(i.modelId)!) } : i));
}
/** catalog machine back at its original place, its group too (a removed member stays removed) · a removed one whose group was moved comes back in its place there */
export function resetItem(items: Item[], id: string): Item[] {
  const mates = matesOf(id);
  if (itemOf(items, id)?.hidden && items.some((i) => mates.includes(i.modelId) && !i.hidden)) return editItem(items, id, { hidden: false });
  return items.flatMap((i) => (i.modelId === id ? [] : !mates.includes(i.modelId) ? [i] : i.hidden ? editItem([], i.modelId, { hidden: true }) : []));
}

/* ---------- feeder + press: they move as one · which ones = the catalog (coilGroups.ts), their places to each other = the rows, so a saved layout never jumps ---------- */
let COUPLED: string[][] = [];
export const setCoupled = (groups: string[][]) => void (COUPLED = groups); // given by the page that edits: the matching needs the 3D code, the machine pages do without it
/** the machines that go wherever this one goes */
export const matesOf = (id: string): string[] => COUPLED.find((g) => g.includes(id))?.filter((k) => k !== id) ?? [];

/* ---------- piles (stacking.ts): only added items with `stack` · a group = an item, its feeder / press and what stands on it, [0] = the one in the hand ---------- */
const poseOf = (it: Item): Pose | null => {
  const c = centreOf(it);
  return c && { x: c.x, y: it.y ?? 0, z: c.z, rotY: it.rotY };
};
const carrierOf = (it: Item): Tool | undefined => (it.hidden || isFloor(it.fileName) ? undefined : it.fileName ? toolOf(it.fileName) : PROP_ID.get(it.modelId));
function asSolid(t: Tool, it: Item): Solid {
  const { x, z } = placeOf({ ...t, x: it.x, z: it.z, rotY: (it.rotY * Math.PI) / 180 });
  return { id: it.modelId, x, y: it.y ?? 0, z, rotY: it.rotY, hw: t.w / 2, hd: t.d / 2, stack: t.stack ?? t.h, h: t.h, kind: t.kind, max: t.maxLevels, decks: t.decks };
}
function solidOf(it: Item): Solid | null {
  const t = carrierOf(it);
  return !t || (!t.stack && !t.decks?.length) ? null : asSolid(t, it); // stack = it can stand on others · only decks = it only carries
}
/** as it carries: one solid, or one per deck area (same id: a bed of a tugger train, nothing lands beside them) */
function carriersOf(it: Item): Solid[] {
  const s = solidOf(it);
  const t = s && carrierOf(it);
  if (!s || !t?.deckAreas?.length || !t.decks?.length) return s ? [s] : [];
  const [c, sn, top] = [Math.cos((it.rotY * Math.PI) / 180), Math.sin((it.rotY * Math.PI) / 180), Math.max(...t.decks)];
  return t.deckAreas.map(([x0, z0, x1, z1]) => {
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    return { ...s, x: it.x + mx * c + mz * sn, z: it.z - mx * sn + mz * c, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, stack: top }; // +rotY turns +X to -Z
  });
}
/** equipment that only stands there (no `stack`, no `decks`: a pipe rack, a table): it carries on the level surface the pointer hit (Aim.top) */
function plainOf(it: Item): Solid | null {
  const t = carrierOf(it);
  return !t || t.cat !== EQUIPMENT || t.stack || t.decks?.length ? null : asSolid(t, it);
}
const piles = (it: Item) => !!(it.fileName ? toolOf(it.fileName) : PROP_ID.get(it.modelId))?.stack;
/** props that carry or pile up, where they stand without a layout */
let propSolids: Solid[] | null = null;
let propPlain: Solid[] | null = null;
function solids(items: Item[]): Solid[] {
  propSolids ??= BASE_PROPS.flatMap((p) => carriersOf(itemOf([], p.id)!));
  const rows = new Set(items.map((i) => i.modelId));
  const list = [...items.flatMap(carriersOf), ...propSolids.filter((s) => !rows.has(s.id))];
  // what was put on a shelf without decks: that shelf carries it (asked only when something stands on nothing known)
  const bare = bareDecks(list, () => {
    propPlain ??= BASE_PROPS.map((p) => plainOf(itemOf([], p.id)!)).filter((s) => s !== null);
    return [...items.map(plainOf).filter((s) => s !== null), ...propPlain.filter((s) => !rows.has(s.id))];
  });
  return bare.length ? [...list, ...bare] : list;
}
function pileOf(items: Item[], id: string): Item[] {
  const it = itemOf(items, id);
  return it ? [it, ...ridersOf(solids(items), id).map((r) => itemOf(items, r)!)] : [];
}

/* ---------- user groups (Ctrl+G): items that move as one · a prop can ship in one (props.json `group`: the spans of one rail) ---------- */
export const groupIdOf = (it: Item) => it.groupId ?? (PROP_ID.get(it.modelId) as Prop | undefined)?.group ?? "";
/** the others of its group that stand on the plant */
export function membersOf(items: Item[], id: string): string[] {
  const me = itemOf(items, id);
  const g = me && groupIdOf(me);
  if (!g) return [];
  const rows = new Set(items.map((i) => i.modelId));
  return [...items.filter((i) => !i.hidden && groupIdOf(i) === g).map((i) => i.modelId), ...BASE_PROPS.filter((p) => p.group === g && !rows.has(p.id)).map((p) => p.id)].filter((k) => k !== id);
}
/** ids and their groups, each once */
export const withMembers = (items: Item[], ids: string[]) => [...new Set(ids.flatMap((id) => [id, ...membersOf(items, id)]))];
const groupKey = () => `G-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
/** one new group of ids and the groups they were in */
export function groupItems(items: Item[], ids: string[], gid = groupKey()): Item[] {
  return withMembers(items, ids).reduce((l, id) => editItem(l, id, { groupId: gid }), items);
}
/** every group of ids falls apart ("" = also out of the group its prop ships with) */
export function ungroupItems(items: Item[], ids: string[]): Item[] {
  return withMembers(items, ids).reduce((l, id) => (groupIdOf(itemOf(l, id)!) ? editItem(l, id, { groupId: (PROP_ID.get(id) as Prop | undefined)?.group ? "" : null }) : l), items);
}
/** what moves with id: its group, `also` (the other selected ones) and their groups, then of each its pile and its feeder / press · [0] = id · one of them locked = the page moves none of them */
export function groupOf(items: Item[], id: string, also: string[] = []): Item[] {
  const out = new Map<string, Item>();
  for (const h of withMembers(items, [id, ...also]))
    for (const g of [...pileOf(items, h), ...matesOf(h).map((k) => itemOf(items, k))]) if (g && !out.has(g.modelId)) out.set(g.modelId, g);
  return [...out.values()];
}

/* ---------- rows of fences / rails (snapping.ts): only equipment, the same model or both `kind: "fence"` ---------- */
const railKey = (it: Item) => {
  const t = it.fileName && !isFloor(it.fileName) ? toolOf(it.fileName) : PROP_ID.get(it.modelId);
  return !t ? null : t.kind === "fence" ? "fence" : (it.fileName ?? `P:${t.name}`);
};
function railOf(it: Item): Rail | null {
  const c = centreOf(it);
  return c && { x: c.x, z: c.z, rotY: it.rotY, hw: c.hw, hd: c.hd };
}
/** the others of its kind on the plant, without `skip` */
function railsOf(items: Item[], it: Item, skip: string[]): Rail[] {
  const key = railKey(it);
  if (!key) return [];
  const rows = new Set(items.map((i) => i.modelId));
  return [...items.filter((i) => !i.hidden), ...BASE_PROPS.filter((p) => !rows.has(p.id)).map((p) => itemOf([], p.id)!)]
    .filter((i) => !skip.includes(i.modelId) && railKey(i) === key)
    .map(railOf)
    .filter((r) => r !== null);
}
/** ADD NEXT: where one more of it goes, flush at its end (its height) */
export function nextOf(items: Item[], id: string): Pose | null {
  const it = itemOf(items, id);
  const me = it && railOf(it);
  return it && me ? { ...nextSpot(me, railsOf(items, it, [id])), y: it.y ?? 0 } : null;
}
/** b, shifted so that no middle of the group leaves the site while it goes from a to b */
function fit<T extends Omit<Pose, "y">>(mids: Pose[], a: Pose, b: T): T {
  const at = mids.map((m) => carry(m, a, { ...b, y: 0 }));
  const by = (v: number[], lo: number, hi: number) => Math.max(0, lo - Math.min(...v)) - Math.max(0, Math.max(...v) - hi);
  return { ...b, x: b.x + by(at.map((p) => p.x), SITE.x0, SITE.x1), z: b.z + by(at.map((p) => p.z), SITE.z0, SITE.z1) };
}
const midsOf = (group: Item[]) => group.map(poseOf).filter((p) => p !== null);
/** a group in the hand: where it would stand for a spot of the pointer (its middle), null = the pile is too high */
export type Drag = { from: Pose; ids: string[]; settle: (p: Aim, exact?: boolean) => Pose | null };
export function dragOf(items: Item[], group: Item[], heights: boolean): Drag | null {
  const from = group[0] && poseOf(group[0]);
  if (!from) return null;
  const ids = group.map((i) => i.modelId);
  const me = heights && piles(group[0]) ? solidOf(group[0]) : null;
  const list = me ? solids(items).filter((s) => !ids.includes(s.id)) : [];
  const mids = midsOf(group);
  const mine = group.map(solidOf).filter((s) => s !== null);
  const h = Math.max(0, ...mine.map((s) => s.y + s.h)) - from.y;
  const lv = Math.max(1, mine.filter((s) => me?.kind && s.kind === me.kind).length);
  const rail = railOf(group[0]);
  const rails = rail ? railsOf(items, group[0], ids) : [];
  return {
    from,
    ids,
    settle: (p, exact) => {
      let q = fit(mids, from, p);
      const s = !exact && rails.length ? snapEnd({ ...rail!, x: q.x, z: q.z, rotY: q.rotY }, rails) : null;
      if (s) q = fit(mids, from, { ...q, ...s });
      if (!me) return { x: q.x, y: from.y, z: q.z, rotY: q.rotY };
      // over a shelf without decks: the level surface under the pointer is its deck
      const it = p.over !== undefined && p.top !== undefined && !ids.includes(p.over) ? itemOf(items, p.over) : undefined;
      const o = it && plainOf(it);
      if (!o || p.top! - o.y < 0.05) return settle(list, { ...me, h, lv }, q, exact);
      const was = list.find((s) => s.id === o.id);
      return settle([...list.filter((s) => s !== was), { ...o, decks: [...(was?.decks ?? []), p.top! - o.y] }], { ...me, h, lv }, { ...q, y: p.top }, exact);
    },
  };
}
/** placeItem + its group, `also`, its feeder / press and everything that stands on them */
export function moveItem(items: Item[], id: string, at: Partial<Pose>, also: string[] = []): Item[] {
  const group = groupOf(items, id, also);
  const a = group[0] && poseOf(group[0]);
  if (!a) return items;
  const out = placeItem(items, id, fit(midsOf(group), a, { ...a, ...at }));
  const b = poseOf(itemOf(out, id)!)!;
  return group.slice(1).reduce((l, i) => editItem(l, i.modelId, carry(i, a, b)), out);
}
/** a group that is not on the plant yet (toolbox) · code = a machine number */
export const newGroup = (file: string, code?: string) => addItem([], file, 0, 0, 0, code).items;
/** a group to paste again and again: a catalog machine becomes an added item of the same model · empty = it has no model to copy */
export function copyOf(items: Item[], id: string, file: string | null | undefined): Item[] {
  const group = pileOf(items, id);
  return group[0] && file && toolOf(file) ? group.map((g, n) => ({ ...g, modelId: `COPY-${n}`, fileName: n ? g.fileName : file })) : []; // own ids: it may stand on the one it was copied from
}
/** new items like the group, its lowest one at b · code = the machine number it keeps */
export function putGroup(items: Item[], group: Item[], b: Pose, code?: string): { items: Item[]; id: string } {
  const a = poseOf(group[0])!;
  let first = "";
  for (const g of group) {
    const n = addItem(items, g.fileName!, 0, 0, 0, code);
    const { x, y, z, rotY } = carry(g, a, b);
    items = editItem(n.items, n.id, { x, y, z, rotY, color: g.color, label: g.label, ...(isFloor(g.fileName) && { w: g.w, d: g.d, lineW: g.lineW }) });
    first ||= n.id;
  }
  return { items, id: first };
}

/** DRAW: a floor fill / frame of that size, its middle at `at` */
export function addFloor(items: Item[], file: string, at: { x: number; z: number; rotY: number }, size: Partial<FloorSize>): { items: Item[]; id: string } {
  const n = addItem(items, file, at.x, at.z, at.rotY);
  return { items: editItem(n.items, n.id, size), id: n.id };
}
/** length of one piece of a fence tool along its run */
export const spanOf = (file: string) => {
  const t = toolOf(file);
  return t ? Math.max(t.w, t.d) : 0;
};
/** DRAW FENCE: one piece at each spot (its middle), turned into the run (rotY = direction of the run), all one group · room = how many more items the plant takes */
export function addRun(items: Item[], file: string, spots: { x: number; z: number }[], rotY: number, room = MAX_ADDED): { items: Item[]; ids: string[] } {
  const t = toolOf(file);
  const ids: string[] = [];
  if (!t) return { items, ids };
  for (const s of spots.slice(0, Math.max(0, room))) {
    const r = putGroup(items, newGroup(file), { x: s.x, y: 0, z: s.z, rotY: rotY + (t.w >= t.d ? 0 : 90) });
    items = r.items;
    ids.push(r.id);
  }
  return { items: ids.length > 1 ? groupItems(items, ids) : items, ids };
}

const same = (a: Item, b: Item) => a.x === b.x && (a.y ?? 0) === (b.y ?? 0) && a.z === b.z && a.rotY === b.rotY && a.hidden === b.hidden && (a.name ?? "") === (b.name ?? "") && (a.w ?? null) === (b.w ?? null) && (a.d ?? null) === (b.d ?? null) && (a.lineW ?? null) === (b.lineW ?? null) && (a.color ?? null) === (b.color ?? null) && (a.groupId ?? null) === (b.groupId ?? null) && !!a.locked === !!b.locked && (a.label ?? null) === (b.label ?? null);
/** somebody else saved meanwhile: the same edits on top of the newest rows (their rows this draft did not touch are kept) */
export function rebase(base: Item[], draft: Item[], fresh: Item[]): Item[] {
  const d = layoutDiff(base, draft);
  const gone = new Set(d.removed.map((r) => r.modelId));
  const rev = new Map(fresh.map((i) => [i.modelId, i.revision]));
  return d.items.reduce((l, i) => put(l, { ...i, revision: rev.get(i.modelId) ?? 0 }), fresh.filter((i) => !gone.has(i.modelId)));
}
/** body of SAVE: new / changed rows and the rows to drop */
export function layoutDiff(saved: Item[], draft: Item[]) {
  const was = new Map(saved.map((i) => [i.modelId, i]));
  const now = new Set(draft.map((i) => i.modelId));
  return {
    items: draft.filter((i) => !was.has(i.modelId) || !same(was.get(i.modelId)!, i)).map((i) => ({ ...i, revision: was.get(i.modelId)?.revision ?? i.revision })), // removed and added again = still the saved row
    removed: saved.filter((i) => !now.has(i.modelId)).map(({ modelId, revision }) => ({ modelId, revision })),
  };
}
