// 🏭 MODEL LINE layout (API /master/model-items, script 174): only what differs from catalog.ts is saved - moved / hidden machines and added items
//   pure helpers (tested in plantLayout.test.ts) + applyLayout, which puts the saved layout into MACHINES / PLACES for every page
import { BAYS, MACHINES, type Machine } from "./catalog";
import EQUIP from "./equipment.json";
import FLOOR_ROWS from "./floor.json";
import PROP_ROWS from "./props.json";
import { nextSpot, type Rail, snapEnd } from "./snapping";
import { bareDecks, carry, fall, type Pose, ridersOf, settle, type Aim, type Solid } from "./stacking";
import { lineStyle as styleStrips, stairHole } from "./structures";
import { EQUIPMENT, PLACES, placeOf } from "./zoneModel";

/** fileName null = a catalog machine that was moved or hidden · set = an added item · y = height it stands at (missing = on the floor, script 179) · rotY in degrees · revision 0 = not saved yet */
export type Item = { modelId: string; fileName: string | null; name: string | null; x: number; y?: number; z: number; rotY: number; hidden: boolean; revision: number } & Partial<FloorSize> & ItemMore & FloorBase;
/** only floor.json has them, never saved: dash = [on, off] metres of a DASH line · group = the pieces of one bay frame (like Prop.group) */
export type FloorBase = { dash?: number[]; group?: string };
/** script 195 · groupId: items that move as one ("" = taken out of the group its prop ships with) · locked = cannot be moved / changed · label = customer code on a box, number on an NBT pallet · (color of FloorSize = its paint too) */
/** script 197 (PLAN-model-line-flex4.md) · lineStyle of floor paint · scale 0.25..4 of a tool with `scale` · layer = draw order of floor paint (higher = on top) · h = height of a MEZZANINE / STAIRS */
export type ItemMore = { groupId?: string | null; locked?: boolean; label?: string | null; lineStyle?: string | null; scale?: number | null; layer?: number | null; h?: number | null };
/** only a floor frame / line has them (script 194): w = width or length, d = depth (a line has none), lineW = width of the paint, all in metres */
export type FloorSize = { w: number | null; d: number | null; lineW: number | null; color: string | null };
/** flex = script 194 ran: floor frames / lines and own tools · tools = what the users added to the toolbox */
/** walkway false = script 196 did not run: no WALKWAY colour (missing = an older API: it answers the SAVE itself) */
export type LayoutRes = { ready: boolean; canEdit: boolean; heights?: boolean; flex?: boolean; group?: boolean; walkway?: boolean; structures?: boolean; items: Item[]; models?: ModelFile[]; tools?: ToolRow[] };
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
/** scale = it may be made larger / smaller (Item.scale) · tcat = its group in the toolbox (equipment.json `cat`) */
export type Rules = { stack?: number; kind?: string; maxLevels?: number; decks?: number[]; deckAreas?: number[][]; tint?: boolean; label?: "box" | "number"; scale?: boolean; tcat?: string };
const rulesOf = ({ stack, kind, maxLevels, decks, deckAreas, tint, label, scale }: Rules): Rules => ({ stack, kind, maxLevels, decks, deckAreas, tint, label, scale });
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
export const EQUIP_TOOLS: Tool[] = (EQUIP as ({ file: string; name: string; th: string; b: number[]; tris: number; cat?: string } & Rules)[]).map((e) => ({
  ...rulesOf(e),
  tcat: e.cat,
  id: e.file, file: e.file, name: e.name, th: e.th, model: e.name, cat: EQUIPMENT, ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: 1, sy: 1, sz: 1,
  b: e.b, w: r2(e.b[3] - e.b[0]), h: r2(e.b[4] - e.b[1]), d: r2(e.b[5] - e.b[2]), tris: e.tris,
}));

/* ---------- made models: no GLB, the engine builds them from the name "/~..." ---------- */
export const FLOOR_FRAME = "FLOOR_FRAME.glb";
export const FLOOR_LINE = "FLOOR_LINE.glb";
export const FLOOR_FILL = "FLOOR_FILL.glb"; // PLAN-model-line-flex3.md: a filled area, LineW = its edge (none = no edge)
/** paint of a floor frame / line / fill · HAZARD = black and yellow blocks · WALKWAY = blue, its edge cream (script 196) · BLACK / GREY = script 195 */
export const FLOOR_COLORS: Record<string, string> = { YELLOW: "#f2c81d", ORANGE: "#f08a24", WHITE: "#f4f4f1", RED: "#d63a32", BLUE: "#2f6fd6", GREEN: "#2e9e57", HAZARD: "#f2c81d", WALKWAY: "#6cb4e4", GREY: "#8a8f98", BLACK: "#1b1d20" };
/** colours of a tool with `tint` and of the deck of a MEZZANINE (Master.ModelItems.Color) */
export const TINTS: Record<string, string> = { BLACK: "#1b1d20", GREY: "#8a8f98", BLUE: "#2f6fd6", GREEN: "#2e9e57", RED: "#d63a32", YELLOW: "#f2c81d", ORANGE: "#f08a24", WHITE: "#f4f4f1" };
const EDGE_CREAM = "#f3ecb0";
/** walkway = the API takes the WALKWAY colour (LayoutRes.walkway): a new fill is one, else blue */
/** structures = script 197 ran (LayoutRes.structures): else no scale handle, and lineStyle / scale / layer / h are never sent */
export const FLOOR_OPT = { walkway: true, structures: true };
export const FLOOR_LIMIT = { size: [0.2, 60], lineW: [0.03, 1] } as const; // same as the API
export type FloorSpec = { line: boolean; fill?: boolean; w: number; d: number; lineW: number; color: string; style?: string; dash?: number[] }; // a line: d = lineW · a fill: lineW 0 = no edge · style = of the line / frame / edge of a fill (none = SOLID) · dash = [on, off] metres of a DASH (none = 1 / 0.5)
export const LINE_STYLES = ["SOLID", "DASH", "REDWHITE", "HAZARD"] as const;
const FLOOR_H = 0.03; // above the paint of the floor
const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
const inside = (v: number, lo: number, hi: number) => Math.min(Math.max(hi, lo), Math.max(lo, v));
export const isFloor = (file: string | null | undefined): file is string => file === FLOOR_FRAME || file === FLOOR_LINE || file === FLOOR_FILL;
/** size of a floor item, whatever is missing or out of range made good · a fill: lineW undefined = a new one (a walkway gets its edge), null = no edge */
export function floorOf(it: Pick<Item, "fileName" | "lineStyle" | "dash"> & Partial<FloorSize>): FloorSpec {
  const line = it.fileName === FLOOR_LINE;
  const fill = it.fileName === FLOOR_FILL;
  const color = it.color && FLOOR_COLORS[it.color] ? it.color : !fill ? "YELLOW" : FLOOR_OPT.walkway ? "WALKWAY" : "BLUE";
  const lineW = fill && !it.lineW ? (it.lineW === undefined && color === "WALKWAY" ? 0.12 : 0) : r2(within(it.lineW || 0.1, FLOOR_LIMIT.lineW));
  const style = it.lineStyle && it.lineStyle !== "SOLID" && (LINE_STYLES as readonly string[]).includes(it.lineStyle) ? it.lineStyle : undefined;
  return { line, ...(fill && { fill }), w: r2(within(it.w || (line ? 3 : fill ? 2 : 2.5), FLOOR_LIMIT.size)), d: line ? lineW : r2(within(it.d || (fill ? 6 : 4), FLOOR_LIMIT.size)), lineW, color, ...(style && { style }), ...(style === "DASH" && it.dash?.length === 2 && it.dash[0] > 0 && it.dash[1] >= 0 && { dash: [it.dash[0], it.dash[1]] }) };
}
export const floorFile = (s: FloorSpec) => `/~floor/${s.fill ? "A" : s.line ? "L" : "F"}/${s.w}/${s.d}/${s.lineW}/${s.color}${s.style ? `/${s.style}${s.dash ? `:${s.dash[0]}:${s.dash[1]}` : ""}` : ""}`;
export function floorSpec(file: string): FloorSpec | null {
  const m = /^\/~floor\/([LFA])\/([\d.]+)\/([\d.]+)\/([\d.]+)\/([A-Z]+)(?:\/([A-Z]+)(?::([\d.]+):([\d.]+))?)?$/.exec(file);
  return m && { line: m[1] === "L", ...(m[1] === "A" && { fill: true }), w: +m[2], d: +m[3], lineW: +m[4], color: m[5], ...(m[6] && { style: m[6] }), ...(m[7] && { dash: [+m[7], +m[8]] }) };
}
/** the paint as flat boxes around the middle (x0 < x1, z0 < z1), c = colour · y = below the other paint (a fill lies under frames and lines) */
export function floorStrips(s: FloorSpec): { x0: number; z0: number; x1: number; z1: number; c: string; y?: number }[] {
  const [hw, hd] = [s.w / 2, s.d / 2];
  const t = Math.min(s.lineW, s.w / 2, s.d / 2);
  const whole = [[-hw, -hd, hw, hd]];
  const ring = t * 2 >= Math.min(s.w, s.d) ? whole : [[-hw, -hd, hw, -hd + t], [-hw, hd - t, hw, hd], [-hw, -hd + t, -hw + t, hd - t], [hw - t, -hd + t, hw, hd - t]];
  const c = FLOOR_COLORS[s.color] ?? FLOOR_COLORS.YELLOW;
  // the dashes of the old floor paint (floor.json `dash`): shorter than those of structures.ts
  const dashed = (x0: number, z0: number, x1: number, z1: number, c: string) => {
    const [on, off] = s.dash!;
    const along = x1 - x0 >= z1 - z0;
    const [a, b] = along ? [x0, x1] : [z0, z1];
    const out = [];
    for (let u = a; u < b - 1e-6 && out.length < 2000; u += on + off) out.push(along ? { x0: u, z0, x1: Math.min(b, u + on), z1, c } : { x0, z0: u, x1, z1: Math.min(b, u + on), c });
    return out;
  };
  // a line style (structures.ts) runs along each bar
  const plain = (bars: number[][], c: string, y?: number, style?: string) =>
    bars.flatMap(([x0, z0, x1, z1]) => (!style ? [{ x0, z0, x1, z1, c }] : s.dash ? dashed(x0, z0, x1, z1, c) : !style ? [{ x0, z0, x1, z1, c }] : x1 - x0 >= z1 - z0 ? styleStrips(style, x0, (z0 + z1) / 2, x1, (z0 + z1) / 2, z1 - z0, c) : styleStrips(style, (x0 + x1) / 2, z0, (x0 + x1) / 2, z1, x1 - x0, c)).map((q) => ({ ...q, ...(y && { y }) })));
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
    return [...(s.color === "HAZARD" ? blocks(inner, 0.5, -0.01) : plain(inner, c, -0.01)), ...(t > 0 ? plain(ring, edge, -0.005, s.style) : [])];
  }
  const bars = s.line ? whole : ring;
  return s.color === "HAZARD" && !s.style ? blocks(bars, Math.max(0.2, t * 2)) : plain(bars, c, undefined, s.style);
}
const floorTool = (it: Pick<Item, "fileName" | "lineStyle" | "dash"> & Partial<FloorSize>): Tool => {
  const s = floorOf(it);
  const k = s.line && !s.style && s.color !== "HAZARD" ? s.w : 1; // a plain line = the 1 m one stretched: hundreds of lines of the plant are a few models (one draw call each)
  const name = s.fill ? "FLOOR FILL" : s.line ? "FLOOR LINE" : "FLOOR FRAME";
  return { id: it.fileName!, file: floorFile(k === 1 ? s : { ...s, w: 1 }), name, th: s.fill ? "พื้นสี ปรับกว้าง ยาว สี และขอบได้ (ทางเดิน พื้นที่วางของ ฯลฯ)" : s.line ? "เส้นบนพื้น ปรับความยาว ความหนา และสีได้" : "กรอบสี่เหลี่ยมบนพื้น ปรับขนาด ความหนาเส้น และสีได้ (ช่องจอด ฯลฯ)", model: name, cat: EQUIPMENT, tcat: "FLOOR", ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: k, sy: 1, sz: 1, b: [-s.w / 2 / k, 0, -s.d / 2, s.w / 2 / k, FLOOR_H, s.d / 2], w: s.w, h: FLOOR_H, d: s.d, tris: 0 };
};
export const FLOOR_TOOLS: Tool[] = [floorTool({ fileName: FLOOR_FRAME }), floorTool({ fileName: FLOOR_LINE }), floorTool({ fileName: FLOOR_FILL })];

/* ---------- structures (PLAN-model-line-flex4.md, structures.ts): a MEZZANINE (deck on columns, things stand on it) and STAIRS, made by the engine from "/~mezz/..." / "/~stairs/..." ---------- */
export const MEZZANINE = "MEZZANINE.glb";
export const STAIRS = "STAIRS.glb";
export const isStruct = (file: string | null | undefined): file is string => file === MEZZANINE || file === STAIRS;
export const STRUCT_LIMIT = { [MEZZANINE]: { w: [1, 40], d: [1, 40], h: [1.5, 6] }, [STAIRS]: { w: [0.6, 3], d: [1, 12], h: [0.5, 6] } } as const; // same as the API
const RAIL_H = 1.1; // railing above the deck
/** holes = [x0, z0, x1, z1, open side 0..3 (x0 x1 z0 z1) or -1] in the metres of the deck: where stairs come up (holesOf, nothing saved) */
export type StructSpec = { stairs: boolean; w: number; d: number; h: number; color: string; holes: number[][] };
type Sized = Pick<Item, "fileName"> & Partial<FloorSize> & { h?: number | null };
const OPEN = ["x0", "x1", "z0", "z1"] as const;
export function structOf(it: Sized, holes: number[][] = []): StructSpec {
  const stairs = it.fileName === STAIRS;
  const lim = STRUCT_LIMIT[stairs ? STAIRS : MEZZANINE];
  return { stairs, w: r2(within(it.w || (stairs ? 1 : 6), lim.w)), d: r2(within(it.d || 4, lim.d)), h: r2(within(it.h || 3, lim.h)), color: it.color && TINTS[it.color] ? it.color : "GREY", holes: stairs ? [] : holes };
}
export const structFile = (s: StructSpec) => (s.stairs ? `/~stairs/${s.w}/${s.d}/${s.h}` : `/~mezz/${s.w}/${s.d}/${s.h}/${s.color}/${s.holes.map((q) => q.join(",")).join(";")}`);
export function structSpec(file: string): StructSpec | null {
  const m = /^\/~(stairs|mezz)\/([\d.]+)\/([\d.]+)\/([\d.]+)(?:\/([A-Z]+)\/([-\d.,;]*))?$/.exec(file);
  return m && { stairs: m[1] === "stairs", w: +m[2], d: +m[3], h: +m[4], color: m[5] ?? "GREY", holes: m[6] ? m[6].split(";").map((q) => q.split(",").map(Number)) : [] };
}
/** the holes as structures.ts takes them */
export const holeRects = (s: StructSpec) => s.holes.map(([x0, z0, x1, z1, o]) => ({ x0, z0, x1, z1, ...(o >= 0 && { open: OPEN[o] }) }));
function structTool(it: Sized, holes?: number[][]): Tool {
  const s = structOf(it, holes);
  const name = s.stairs ? "STAIRS" : "MEZZANINE";
  const top = r2(s.h + (s.stairs ? 0.9 : RAIL_H));
  // decks: on the deck, or on the floor under it (the level the pointer hit)
  return { id: it.fileName!, file: structFile(s), name, th: s.stairs ? "บันได ปรับกว้าง ยาว สูงได้ · ลากให้ชนขอบชั้นสองเพื่อเจาะช่องบันได" : "ชั้นสอง (ชั้นลอย) พื้นบนเสา มีราวกันตก ปรับกว้าง ยาว สูง สีพื้นได้ วางของบนชั้นได้", model: name, cat: EQUIPMENT, tcat: "STRUCTURE", kind: s.stairs ? "stairs" : "mezz", ...(!s.stairs && { decks: [0, s.h] }), ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: 1, sy: 1, sz: 1, b: [-s.w / 2, 0, -s.d / 2, s.w / 2, top, s.d / 2], w: s.w, h: top, d: s.d, tris: 0 };
}
export const STRUCT_TOOLS: Tool[] = [structTool({ fileName: MEZZANINE }), structTool({ fileName: STAIRS })];
const standOf = (it: Item) => ({ ...structOf(it), x: it.x, z: it.z, rotY: (it.rotY * Math.PI) / 180 });
const structsOf = (items: Item[], file: string) => items.filter((i) => i.fileName === file && !i.hidden);
/** the holes every MEZZANINE gets from the STAIRS that come up to it: id of the deck -> holes */
export function holesOf(items: Item[]): Map<string, number[][]> {
  const out = new Map<string, number[][]>();
  const stairs = structsOf(items, STAIRS).map(standOf);
  if (stairs.length)
    for (const m of structsOf(items, MEZZANINE)) {
      const list = stairs.map((s) => stairHole(s, standOf(m))).filter((r) => r !== null);
      if (list.length) out.set(m.modelId, list.map((r) => [r2(r.x0), r2(r.z0), r2(r.x1), r2(r.z1), r.open ? OPEN.indexOf(r.open) : -1]));
    }
  return out;
}
const REACH_STAIR = 0.8; // metres from an edge of a deck: closer = the stairs snap to it
/** STAIRS held near an edge of a MEZZANINE from outside: turned to it, their top on the edge, inside its length · x / z = their middle, rotY in degrees · null = none near */
export function snapStairs(me: { x: number; z: number; rotY: number; w: number; d: number }, decks: { x: number; z: number; rotY: number; w: number; d: number; h: number }[]): { x: number; z: number; rotY: number; h: number } | null {
  let best: { x: number; z: number; rotY: number; h: number } | null = null;
  let near = REACH_STAIR;
  const a = (me.rotY * Math.PI) / 180;
  const top = { x: me.x + (Math.sin(a) * me.d) / 2, z: me.z + (Math.cos(a) * me.d) / 2 }; // local +Z is uphill
  for (const m of decks) {
    const [c, s, dx, dz] = [Math.cos((m.rotY * Math.PI) / 180), Math.sin((m.rotY * Math.PI) / 180), top.x - m.x, top.z - m.z];
    const [lx, lz, hw, hd] = [dx * c - dz * s, dx * s + dz * c, m.w / 2, m.d / 2]; // top of the stairs as the deck sees it
    if (Math.abs(lx) < hw - 0.05 && Math.abs(lz) < hd - 0.05) continue; // under the deck: they stay, the deck gets a hole
    // each edge: x, z of the middle of the stairs in the deck · their turn against the deck · how far their top is from that edge
    const edges = [
      [inside(lx, -hw + me.w / 2, hw - me.w / 2), hd + me.d / 2, 180, Math.hypot(lx - inside(lx, -hw, hw), lz - hd)],
      [inside(lx, -hw + me.w / 2, hw - me.w / 2), -hd - me.d / 2, 0, Math.hypot(lx - inside(lx, -hw, hw), lz + hd)],
      [hw + me.d / 2, inside(lz, -hd + me.w / 2, hd - me.w / 2), -90, Math.hypot(lx - hw, lz - inside(lz, -hd, hd))],
      [-hw - me.d / 2, inside(lz, -hd + me.w / 2, hd - me.w / 2), 90, Math.hypot(lx + hw, lz - inside(lz, -hd, hd))],
    ];
    for (const [x, z, turn, far] of edges) if (far < near) [near, best] = [far, { x: r2(m.x + x * c + z * s), z: r2(m.z - x * s + z * c), rotY: (((m.rotY + turn) % 360) + 360) % 360, h: m.h }];
  }
  return best;
}
const deckOf = (i: Item) => ({ ...structOf(i), x: i.x, z: i.z, rotY: i.rotY });
/** STAIRS whose top is at a MEZZANINE are as high as its deck (after any change: the deck may have moved or grown) · the same list when nothing changes */
export function fitStairs(items: Item[]): Item[] {
  const decks = structsOf(items, MEZZANINE);
  if (!decks.length) return items;
  let out = items;
  for (const s of structsOf(items, STAIRS)) {
    if (s.locked) continue;
    const m = decks.find((k) => stairHole({ ...standOf(s), h: structOf(k).h }, standOf(k)));
    if (m && structOf(m).h !== structOf(s).h) out = editItem(out, s.modelId, { h: structOf(m).h });
  }
  return out;
}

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
const toolOf = (file: string) => TOOL.get(file) ?? UPLOADS.get(file) ?? OWN.get(file) ?? (isFloor(file) ? floorTool({ fileName: file }) : isStruct(file) ? structTool({ fileName: file }) : propTool(file));
/** the model of an added item: a floor frame / line is as big as the item says */
const modelOf = (it: Item, holes?: number[][]) => (isFloor(it.fileName) ? floorTool(it) : isStruct(it.fileName) ? structTool(it, holes) : it.fileName ? toolOf(it.fileName) : undefined);
/** own tools in the order of the API */
export const ownTools = (rows: ToolRow[] = []): Tool[] => rows.map((r) => OWN.get(r.file)).filter((t) => t !== undefined);
/** the name to save for a model on the plant (an uploaded one is drawn from its url) */
export const fileOf = (m: Machine) => [...UPLOADS.values()].find((t) => t.file === m.file)?.id ?? m.file;
/** every machine number that has a model, for the toolbox: the plant first, then the uploaded ones */
export const machineList = (): Tool[] => [...BASE.map((m) => ({ ...m, ...(UP_CODE.has(m.id) && { placeholder: false, th: UP_CODE.get(m.id)!.th }) })), ...[...UP_CODE].filter(([code]) => !BASE_ID.has(code)).map(([, t]) => t)].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

function bayAt(x: number, z: number) {
  return BAYS.filter((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1).sort((p, q) => (p.x1 - p.x0) * (p.z1 - p.z0) - (q.x1 - q.x0) * (q.z1 - q.z0))[0]?.id ?? "OTHER";
}
export const SCALE_LIMIT = [0.25, 4] as const; // same as the API
const atItem = (m: Machine & Rules, it: Item): Machine => {
  const k = m.scale && it.scale ? within(it.scale, SCALE_LIMIT) : 1;
  const at = { ...m, x: it.x, y: m.y + (it.y ?? 0), z: it.z, rotY: (it.rotY * Math.PI) / 180, ...(k !== 1 && { sx: m.sx * k, sy: m.sy * k, sz: m.sz * k, w: m.w * k, h: m.h * k, d: m.d * k }) };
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
export function machineOf(it: Item, no?: number, holes?: number[][]): Machine | null {
  if (!it.fileName) return BASE_ID.has(it.modelId) ? ownModel(atItem(BASE_ID.get(it.modelId)!, it)) : null;
  const t = modelOf(it, holes);
  return t ? atItem({ ...dressed(t, it, no), id: it.modelId, name: it.name || t.name }, it) : null;
}
/** machines of the plant with the layout on top */
export function layoutMachines(items: Item[]): Machine[] {
  const by = new Map(items.map((i) => [i.modelId, i]));
  const out = BASE.flatMap((m) => {
    const it = by.get(m.id);
    return !it ? [ownModel(m)] : it.hidden ? [] : [ownModel(atItem(m, it))];
  });
  if (BASE_FLOOR.length) items = [...BASE_FLOOR.filter((f) => !by.has(f.modelId)), ...items.map(withBase)]; // the rows last, in their order
  const nos = numbersOf(items);
  const holes = holesOf(items);
  const paint: [Item, number][] = [];
  for (const it of items) {
    const m = it.fileName && !it.hidden && machineOf(it, nos.get(it.modelId), holes.get(it.modelId)); // a GLB that is gone is skipped, its row stays
    if (m && isFloor(it.fileName)) paint.push([it, out.length]);
    if (m) out.push(m);
  }
  // floor paint: as high as its layer says, one a little over the other where they overlap (floorLifts) · a fill is drawn 1 cm under its item (floorStrips): its layer means its surface
  const lift = floorLifts(paint.map(([it, n]) => ({ ...placeOf(out[n]), id: it.modelId, layer: it.layer ?? 0 })));
  for (const [it, n] of paint) {
    const y = lift.get(it.modelId)! + (it.fileName === FLOOR_FILL ? 0.01 : 0);
    if (y) out[n] = { ...out[n], y: out[n].y + y };
  }
  return out;
}

/* ---------- floor paint of the plant itself (floor.json, baked from the plant model): drawn like added floor items · a changed one is saved as a row with its id (FL-...), a removed one as a hidden row ---------- */
type FloorRow = { id?: string; modelId?: string; file?: string; fileName?: string; name?: string | null; x: number; z: number; rotY?: number; w?: number | null; d?: number | null; lineW?: number | null; color?: string | null; lineStyle?: string | null; layer?: number | null } & FloorBase;
const BASE_FLOOR: Item[] = (FLOOR_ROWS as FloorRow[]).flatMap((r) => {
  const [id, file] = [r.modelId ?? r.id, r.fileName ?? r.file];
  return id && isFloor(file) ? [{ modelId: id, fileName: file, name: r.name ?? null, x: r.x, z: r.z, rotY: r.rotY ?? 0, hidden: false, revision: 0, w: r.w ?? null, d: r.d ?? null, lineW: r.lineW ?? null, color: r.color ?? null, lineStyle: r.lineStyle === "SOLID" ? null : (r.lineStyle ?? null), layer: r.layer ?? null, ...(r.dash && { dash: r.dash }), ...(r.group && { group: r.group }) }] : [];
});
/** a saved row of a floor.json item: what only floor.json knows (dash, group) stays on it */
const withBase = (it: Item): Item => {
  const b = FLOOR_ID.get(it.modelId);
  return b && (b.dash || b.group) ? { dash: b.dash, group: b.group, ...it } : it;
};
export const FLOOR_ID: ReadonlyMap<string, Item> = new Map(BASE_FLOOR.map((i) => [i.modelId, i]));
export const LAYER_LIMIT = [-50, 50] as const; // same as the API
const LAYER_MM = 0.001; // a layer = 1 mm (floor.json: the height the plant model had it at, above 0.03)
const LAYER_GAP = 0.001; // paint of the same layer that overlaps: the smaller one lies this much over the other (one layer: other layers are never pushed)
type Patch = { id: string; layer: number; x: number; z: number; hw: number; hd: number };
const lapped = (a: Patch, b: Patch) => Math.abs(a.x - b.x) < a.hw + b.hw - 0.01 && Math.abs(a.z - b.z) < a.hd + b.hd - 0.01;
/** how high floor paint is drawn (metres over 0.03): its layer in mm · draw order = by layer, then the larger one below: where two overlap the upper one lies at least LAYER_GAP over the lower (same layer, or layers closer than that) */
export function floorLifts(list: Patch[]): Map<string, number> {
  const order = [...list].sort((a, b) => a.layer - b.layer || b.hw * b.hd - a.hw * a.hd || (a.id < b.id ? -1 : 1));
  const out = new Map<string, number>();
  const ys: number[] = [];
  order.forEach((p, n) => {
    let y = p.layer * LAYER_MM;
    for (let k = 0; k < n; k++) if (ys[k] + LAYER_GAP > y && lapped(p, order[k])) y = ys[k] + LAYER_GAP;
    ys.push(y);
    out.set(p.id, Math.round(y * 1e4) / 1e4);
  });
  return out;
}
const patchOf = (it: Item): Patch | null => {
  const c = centreOf(it);
  return c && { id: it.modelId, layer: it.layer ?? 0, x: c.x, z: c.z, hw: c.hw, hd: c.hd };
};
/** BRING UP (dir 1) / SEND DOWN (-1) of a floor item: over / under every floor item it overlaps, one step when it overlaps none · the same list = it is there already or at the limit */
export function layerStep(items: Item[], id: string, dir: 1 | -1): Item[] {
  const it = itemOf(items, id);
  const me = it && isFloor(it.fileName) ? patchOf(it) : null;
  if (!it || !me) return items;
  const rows = new Set(items.map((i) => i.modelId));
  const over = [...items, ...BASE_FLOOR.filter((f) => !rows.has(f.modelId))].filter((i) => i.modelId !== id && !i.hidden && isFloor(i.fileName)).map(patchOf).filter((p) => p !== null && lapped(me, p)).map((p) => p!.layer);
  const edge = over.length ? (dir > 0 ? Math.max(...over) : Math.min(...over)) : me.layer;
  const to = within(over.length && (edge - me.layer) * dir < 0 ? me.layer : edge + dir, LAYER_LIMIT);
  return to === me.layer ? items : editItem(items, id, { layer: to });
}
/** RAISE: the height at which id stands on top of what covers it (other items and props whose footprint overlaps its own and that are at least as high) · null = nothing covers it */
export function raiseOf(items: Item[], id: string): number | null {
  const it = itemOf(items, id);
  const me = it && !isFloor(it.fileName) ? centreOf(it) : null;
  if (!it || !me) return null;
  const ride = new Set(pileOf(items, id).map((i) => i.modelId));
  const rows = new Set(items.map((i) => i.modelId));
  let top = it.y ?? 0;
  const mine = top + (toolFor(it)?.h ?? 0);
  for (const o of [...items, ...BASE_PROPS.filter((p) => !rows.has(p.id)).map((p) => itemOf([], p.id)!)]) {
    if (ride.has(o.modelId) || o.hidden || isFloor(o.fileName) || o.fileName === STAIRS) continue;
    const [t, c] = [toolFor(o), centreOf(o)];
    if (!t || !c || (o.y ?? 0) + t.h < mine - 0.02 || Math.abs(c.x - me.x) >= c.hw + me.hw - 0.02 || Math.abs(c.z - me.z) >= c.hd + me.hd - 0.02) continue; // lower than it: it stands under this one
    top = Math.max(top, (o.y ?? 0) + (o.fileName === MEZZANINE ? structOf(o).h : t.h)); // on the deck, not on its railing
  }
  return top > (it.y ?? 0) + 0.02 ? Math.min(r3(top), STACK_TOP) : null;
}
const STACK_TOP = 12; // metres, the highest a raised item stands (limit of the API for Y)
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
  const row = items.find((i) => i.modelId === id);
  const it = row && withBase(row);
  const m = BASE_ID.get(id);
  return it ?? FLOOR_ID.get(id) ?? (m && { modelId: id, fileName: null, name: null, x: m.x, z: m.z, rotY: deg(m.rotY), hidden: false, revision: 0 });
};
const put = (items: Item[], it: Item) => (items.some((i) => i.modelId === it.modelId) ? items.map((i) => (i.modelId === it.modelId ? it : i)) : [...items, it]);
export function editItem(items: Item[], id: string, p: Partial<Pick<Item, "x" | "y" | "z" | "rotY" | "name" | "hidden"> & FloorSize & ItemMore>): Item[] {
  const old = itemOf(items, id);
  if (!old) return items;
  const it = { ...old, ...p };
  const f = isFloor(it.fileName) ? floorOf(it) : null; // its middle is its origin: a new size never moves it
  const s = isStruct(it.fileName) ? structOf(it) : null;
  return put(items, { ...it, x: r2(it.x), y: Math.max(0, r3(it.y ?? 0)), z: r2(it.z), rotY: r2(((it.rotY % 360) + 360) % 360), ...(f && { w: f.w, d: f.line ? null : f.d, lineW: f.lineW || null, color: f.color, lineStyle: f.style ?? null, layer: it.layer == null ? null : Math.round(within(it.layer, LAYER_LIMIT)) }), ...(s && { w: s.w, d: s.d, h: s.h, color: s.stairs ? (it.color ?? null) : s.color }), ...(it.scale != null && { scale: r2(within(it.scale, SCALE_LIMIT)) }) });
}
const toolFor = (it: Item): Tool | undefined => (it.fileName ? modelOf(it) : BASE_ID.get(it.modelId));
/** what an item is and may do (kind, tint, label ...) */
export const rulesFor = (it: Item): Rules => toolFor(it) ?? {};
/** centre on the floor of an item (its GLB origin can be off the middle) */
export function centreOf(it: Item) {
  const t = toolFor(it);
  return t ? placeOf(atItem(t, it)) : null;
}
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
  if (!items.find((i) => i.modelId === id)?.fileName || FLOOR_ID.has(id)) return editItem(items, id, { hidden: true });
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
const carrierOf = (it: Item): Tool | undefined => (it.hidden || isFloor(it.fileName) ? undefined : it.fileName ? modelOf(it) : PROP_ID.get(it.modelId));
function asSolid(t: Tool, it: Item): Solid {
  const k = t.scale && it.scale ? within(it.scale, SCALE_LIMIT) : 1; // as atItem draws it
  const { x, z } = placeOf({ ...t, x: it.x, z: it.z, rotY: (it.rotY * Math.PI) / 180, sx: t.sx * k, sz: t.sz * k });
  return { id: it.modelId, x, y: it.y ?? 0, z, rotY: it.rotY, hw: (t.w * k) / 2, hd: (t.d * k) / 2, stack: (t.stack ?? t.h) * k, h: t.h * k, kind: t.kind, max: t.maxLevels, decks: k === 1 ? t.decks : t.decks?.map((d) => d * k) };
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
  const [c, sn, k] = [Math.cos((it.rotY * Math.PI) / 180), Math.sin((it.rotY * Math.PI) / 180), it.scale && t.scale ? it.scale : 1];
  // areas = a multiple of the decks: the first lot lies at decks[0], the next at decks[1] ... (the lanes of each level of a roller rack) · else every area at the top deck
  const per = t.decks.length > 1 && t.deckAreas.length % t.decks.length === 0 ? t.deckAreas.length / t.decks.length : 0;
  const out = new Map<string, Solid>(); // the same lane on every level = one solid with those decks: the height of the pointer picks the level
  t.deckAreas.forEach(([x0, z0, x1, z1], n) => {
    const [mx, mz, deck, key] = [((x0 + x1) / 2) * k, ((z0 + z1) / 2) * k, per ? t.decks![Math.floor(n / per)] * k : Math.max(...t.decks!) * k, `${x0},${z0},${x1},${z1}`];
    const decks = [...(out.get(key)?.decks ?? []), deck];
    out.set(key, { ...s, x: it.x + mx * c + mz * sn, z: it.z - mx * sn + mz * c, hw: ((x1 - x0) / 2) * k, hd: ((z1 - z0) / 2) * k, stack: Math.max(...decks), decks }); // +rotY turns +X to -Z
  });
  return [...out.values()];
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
/** the group a prop / a floor.json item ships in */
const shipGroup = (id: string) => (PROP_ID.get(id) as Prop | undefined)?.group ?? FLOOR_ID.get(id)?.group;
export const groupIdOf = (it: Item) => it.groupId ?? shipGroup(it.modelId) ?? "";
/** the others of its group that stand on the plant */
export function membersOf(items: Item[], id: string): string[] {
  const me = itemOf(items, id);
  const g = me && groupIdOf(me);
  if (!g) return [];
  const rows = new Set(items.map((i) => i.modelId));
  return [...items.filter((i) => !i.hidden && groupIdOf(i) === g).map((i) => i.modelId), ...BASE_PROPS.filter((p) => p.group === g && !rows.has(p.id)).map((p) => p.id), ...BASE_FLOOR.filter((p) => p.group === g && !rows.has(p.modelId)).map((p) => p.modelId)].filter((k) => k !== id);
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
  return withMembers(items, ids).reduce((l, id) => (groupIdOf(itemOf(l, id)!) ? editItem(l, id, { groupId: shipGroup(id) ? "" : null }) : l), items);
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
  const stair = group[0].fileName === STAIRS ? structOf(group[0]) : null;
  const decks = stair ? structsOf(items, MEZZANINE).filter((i) => !ids.includes(i.modelId)).map(deckOf) : [];
  return {
    from,
    ids,
    settle: (p, exact) => {
      let q = fit(mids, from, p);
      const s = !exact && rails.length ? snapEnd({ ...rail!, x: q.x, z: q.z, rotY: q.rotY }, rails) : null;
      if (s) q = fit(mids, from, { ...q, ...s });
      const t = !exact && decks.length ? snapStairs({ ...stair!, x: q.x, z: q.z, rotY: q.rotY }, decks) : null; // stairs: up to the edge of a deck
      if (t) q = { ...q, x: t.x, z: t.z, rotY: t.rotY };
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
    items = editItem(n.items, n.id, { x, y, z, rotY, color: g.color, label: g.label, ...((isFloor(g.fileName) || isStruct(g.fileName)) && { w: g.w, d: g.d, lineW: g.lineW, lineStyle: g.lineStyle, layer: g.layer, h: g.h }), ...(g.scale != null && { scale: g.scale }) });
    first ||= n.id;
  }
  return { items, id: first };
}

/** DRAW: a floor fill / frame of that size, its middle at `at` */
export function addFloor(items: Item[], file: string, at: { x: number; z: number; rotY: number }, size: Partial<FloorSize> & { h?: number }): { items: Item[]; id: string } {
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

const same = (a: Item, b: Item) => a.x === b.x && (a.y ?? 0) === (b.y ?? 0) && a.z === b.z && a.rotY === b.rotY && a.hidden === b.hidden && (a.name ?? "") === (b.name ?? "") && (a.w ?? null) === (b.w ?? null) && (a.d ?? null) === (b.d ?? null) && (a.lineW ?? null) === (b.lineW ?? null) && (a.color ?? null) === (b.color ?? null) && (a.groupId ?? null) === (b.groupId ?? null) && !!a.locked === !!b.locked && (a.label ?? null) === (b.label ?? null) && (a.lineStyle || null) === (b.lineStyle || null) && (a.scale ?? null) === (b.scale ?? null) && (a.layer ?? null) === (b.layer ?? null) && (a.h ?? null) === (b.h ?? null);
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
    items: draft.filter((i) => !was.has(i.modelId) || !same(was.get(i.modelId)!, i)).map(({ lineStyle, scale, layer, h, dash, group, ...i }) => (void dash, void group, { ...i, ...(FLOOR_OPT.structures && { lineStyle, scale, layer, h }), revision: was.get(i.modelId)?.revision ?? i.revision })), // removed and added again = still the saved row · before script 197 its fields are left out (a floor.json item can carry a style)
    removed: saved.filter((i) => !now.has(i.modelId)).map(({ modelId, revision }) => ({ modelId, revision })),
  };
}

/* ---------- toolbox groups (PLAN-model-line-flex4.md): equipment.json `cat`, own tools = CUSTOM, machines = MACHINE ---------- */
export const TOOL_CATS = ["PALLET", "BOX", "BIN", "RACK", "SLIDE", "CART", "VEHICLE", "FENCE", "FLOOR", "MARK", "OFFICE", "STRUCTURE", "OTHER", "CUSTOM", "MACHINE"] as const;
const BY_KIND: Record<string, string> = { pallet: "PALLET", nbt: "PALLET", box: "BOX", bin: "BIN", rack: "RACK", fence: "FENCE" };
/** own = a tool the users added */
export const toolCat = (t: Pick<Tool, "cat" | "tcat" | "kind">, own = false): string => (own ? "CUSTOM" : t.cat !== EQUIPMENT ? "MACHINE" : t.tcat && (TOOL_CATS as readonly string[]).includes(t.tcat) ? t.tcat : (BY_KIND[t.kind ?? ""] ?? "OTHER"));
/** tools of one group ("" / ALL = all), with how many each group has (only those that have any, in the order of TOOL_CATS) */
export function byCat<T extends Pick<Tool, "id" | "cat" | "tcat" | "kind">>(tools: T[], cat: string, own: ReadonlySet<string> = new Set()): { list: T[]; counts: [string, number][] } {
  const of = (t: T) => toolCat(t, own.has(t.id));
  const n = new Map<string, number>();
  for (const t of tools) n.set(of(t), (n.get(of(t)) ?? 0) + 1);
  return { list: !cat || cat === "ALL" ? tools : tools.filter((t) => of(t) === cat), counts: TOOL_CATS.filter((c) => n.has(c)).map((c) => [c, n.get(c)!]) };
}

// the floor paint of the plant is there before (and without) a saved layout
if (BASE_FLOOR.length) applyLayout([]);
