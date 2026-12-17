// 🏭 MODEL LINE layout (API /master/model-items, script 174): only what differs from catalog.ts is saved - moved / hidden machines and added items
//   pure helpers (tested in plantLayout.test.ts) + applyLayout, which puts the saved layout into MACHINES / PLACES for every page
import { BAYS, MACHINES, type Machine } from "./catalog";
import EQUIP from "./equipment.json";
import PROP_ROWS from "./props.json";
import { carry, fall, type Pose, ridersOf, settle, type Aim, type Solid } from "./stacking";
import { EQUIPMENT, PLACES, placeOf } from "./zoneModel";

/** fileName null = a catalog machine that was moved or hidden · set = an added item · y = height it stands at (missing = on the floor, script 179) · rotY in degrees · revision 0 = not saved yet */
export type Item = { modelId: string; fileName: string | null; name: string | null; x: number; y?: number; z: number; rotY: number; hidden: boolean; revision: number };
export type LayoutRes = { ready: boolean; canEdit: boolean; heights?: boolean; items: Item[]; models?: ModelFile[] };
/** a model uploaded in Machine Information: file = its name in a saved item, url = where it is (with a version), b = its box in metres */
export type ModelFile = { code: string; name: string | null; type: string | null; file: string; url: string; b: number[]; tris: number };
export const MAX_ADDED = 500; // same limit as the API · the engine keeps this many free slots

const r2 = (v: number) => Math.round(v * 100) / 100;
const BASE: Machine[] = [...MACHINES]; // before any saved layout
/** a thing that stands in the plant model itself: moved, turned, hidden like a machine, but none: in no list, count, zone or search · file "" = it has no model of its own */
export type Prop = Machine & { th: string };
const BASE_PROPS: Prop[] = (PROP_ROWS as { id: string; name: string; th: string; x: number; z: number; rotY: number; b: number[] }[]).map((p) => ({
  id: p.id, file: "", name: p.name, th: p.th, model: p.name, cat: EQUIPMENT, ton: 0, factory: null, bay: bayAt(p.x, p.z), placeholder: false, x: p.x, y: 0, z: p.z, rotY: p.rotY, sx: 1, sy: 1, sz: 1,
  b: p.b, w: r2(p.b[3] - p.b[0]), h: r2(p.b[4] - p.b[1]), d: r2(p.b[5] - p.b[2]), tris: 0,
}));
export const PROP_ID: ReadonlyMap<string, Prop> = new Map(BASE_PROPS.map((p) => [p.id, p]));
/** where it stands without a saved layout: machines and props */
export const BASE_ID: ReadonlyMap<string, Machine> = new Map([...BASE, ...BASE_PROPS].map((m) => [m.id, m]));
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const deg = (rad: number) => r2((((rad * 180) / Math.PI) % 360) + (rad < -1e-4 ? 360 : 0)) % 360;

/** what can be added: the equipment, then every machine model of the plant (one per GLB) */
export type Tool = Machine & { th?: string; stack?: number }; // stack = can pile up: height of the next item on top
export const EQUIP_TOOLS: Tool[] = (EQUIP as { file: string; name: string; th: string; b: number[]; tris: number; stack?: number }[]).map((e) => ({
  stack: e.stack,
  id: e.file, file: e.file, name: e.name, th: e.th, model: e.name, cat: EQUIPMENT, ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: 1, sy: 1, sz: 1,
  b: e.b, w: r2(e.b[3] - e.b[0]), h: r2(e.b[4] - e.b[1]), d: r2(e.b[5] - e.b[2]), tris: e.tris,
}));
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
export function setModels(models: ModelFile[]) {
  const list = models.map((f): [ModelFile, Tool] => [
    f,
    { id: f.file, file: f.url, name: f.code, th: f.name ?? undefined, model: f.code, cat: BASE_ID.get(f.code)?.cat ?? "OTHER", ton: 0, factory: null, bay: "OTHER", placeholder: false, x: 0, y: -f.b[1], z: 0, rotY: 0, sx: 1, sy: 1, sz: 1, b: f.b, w: r2(f.b[3] - f.b[0]), h: r2(f.b[4] - f.b[1]), d: r2(f.b[5] - f.b[2]), tris: f.tris },
  ]);
  UPLOADS = new Map(list.map(([f, t]) => [f.file, t]));
  UP_CODE = new Map(list.map(([f, t]) => [f.code, t]));
}
const toolOf = (file: string) => TOOL.get(file) ?? UPLOADS.get(file);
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
export function machineOf(it: Item): Machine | null {
  if (!it.fileName) return BASE_ID.has(it.modelId) ? ownModel(atItem(BASE_ID.get(it.modelId)!, it)) : null;
  const t = toolOf(it.fileName);
  return t ? atItem({ ...t, id: it.modelId, name: it.name || t.name }, it) : null;
}
/** machines of the plant with the layout on top */
export function layoutMachines(items: Item[]): Machine[] {
  const by = new Map(items.map((i) => [i.modelId, i]));
  const out = BASE.flatMap((m) => {
    const it = by.get(m.id);
    return !it ? [ownModel(m)] : it.hidden ? [] : [ownModel(atItem(m, it))];
  });
  for (const it of items) {
    const m = it.fileName && machineOf(it); // a GLB that is gone is skipped, its row stays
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
export function editItem(items: Item[], id: string, p: Partial<Pick<Item, "x" | "y" | "z" | "rotY" | "name" | "hidden">>): Item[] {
  const old = itemOf(items, id);
  if (!old) return items;
  const it = { ...old, ...p };
  return put(items, { ...it, x: r2(it.x), y: Math.max(0, r3(it.y ?? 0)), z: r2(it.z), rotY: r2(((it.rotY % 360) + 360) % 360) });
}
const toolFor = (it: Item) => (it.fileName ? toolOf(it.fileName) : BASE_ID.get(it.modelId));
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
function solidOf(it: Item): Solid | null {
  const t = it.fileName ? toolOf(it.fileName) : undefined;
  if (!t?.stack) return null;
  const { x, z } = placeOf({ ...t, x: it.x, z: it.z, rotY: (it.rotY * Math.PI) / 180 });
  return { id: it.modelId, x, y: it.y ?? 0, z, rotY: it.rotY, hw: t.w / 2, hd: t.d / 2, stack: t.stack, h: t.h };
}
const solids = (items: Item[]) => items.map(solidOf).filter((s) => s !== null);
function pileOf(items: Item[], id: string): Item[] {
  const it = itemOf(items, id);
  return it ? [it, ...ridersOf(solids(items), id).map((r) => items.find((i) => i.modelId === r)!)] : [];
}
export const groupOf = (items: Item[], id: string): Item[] => [...pileOf(items, id), ...matesOf(id).map((k) => itemOf(items, k)!)];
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
  const me = heights ? solidOf(group[0]) : null;
  const list = me ? solids(items).filter((s) => !ids.includes(s.id)) : [];
  const mids = midsOf(group);
  const h = Math.max(0, ...solids(group).map((s) => s.y + s.h)) - from.y;
  return {
    from,
    ids,
    settle: (p, exact) => {
      const q = fit(mids, from, p);
      return me ? settle(list, { ...me, h }, q, exact) : { x: q.x, y: from.y, z: q.z, rotY: q.rotY };
    },
  };
}
/** placeItem + its feeder / press and everything that stands on it */
export function moveItem(items: Item[], id: string, at: Partial<Pose>): Item[] {
  const group = groupOf(items, id);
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
    items = editItem(n.items, n.id, { x, y, z, rotY });
    first ||= n.id;
  }
  return { items, id: first };
}

const same = (a: Item, b: Item) => a.x === b.x && (a.y ?? 0) === (b.y ?? 0) && a.z === b.z && a.rotY === b.rotY && a.hidden === b.hidden && (a.name ?? "") === (b.name ?? "");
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
