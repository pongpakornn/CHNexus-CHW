import { afterAll, describe, expect, it } from "vitest";
import { MACHINES } from "./catalog";
import { addItem, applyLayout, centreOf, copyOf, editItem, EQUIP_TOOLS, fileOf, FLOOR_FRAME, FLOOR_LINE, floorFile, floorOf, floorSpec, floorStrips, itemOf, layoutDiff, layoutMachines, machineList, machineOf, MACHINE_TOOLS, ownTools, placeItem, PROP_ID, propFile, propOfMade, putGroup, rebase, removeItem, resetItem, setModels, type Item, type ToolRow } from "./plantLayout";
import { machinesIn, placeOf, PLACES } from "./zoneModel";

const N = MACHINES.length;
const A = "AC-440-13"; // off-centre origin, rotY 90°, scale 1.4
const saved = (i: Item, revision = 1): Item => ({ ...i, revision });

describe("uploaded models (Machine Information)", () => {
  const up = (code: string, id: number) => ({ code, name: null, type: null, file: `MC_${id}.glb`, url: `/api/x/${id}?v=1`, b: [-1, -0.5, -1, 3, 1, 1], tris: 12 });
  afterAll(() => setModels([]));
  it("takes the place of the built-in model on the same middle, a new number can be placed and keeps its number", () => {
    setModels([up(A, 1), up("ZZ-1", 2)]);
    const m = layoutMachines([]).find((x) => x.id === A)!;
    expect(m).toMatchObject({ file: "/api/x/1?v=1", y: 0.5, sx: 1 });
    const c = centreOf(itemOf([], A)!)!;
    expect(placeOf(m).x).toBeCloseTo(c.x, 1);
    expect(placeOf(m).z).toBeCloseTo(c.z, 1);
    expect(fileOf(m)).toBe("MC_1.glb");
    expect(machineList().filter((t) => t.name === "ZZ-1")).toHaveLength(1);
    const a = addItem([], "MC_2.glb", 10, -10, 0, "ZZ-1");
    expect(a.items[0]).toMatchObject({ modelId: "ZZ-1", name: "ZZ-1", fileName: "MC_2.glb" });
    expect(layoutMachines(a.items).at(-1)).toMatchObject({ id: "ZZ-1", file: "/api/x/2?v=1" });
    expect(layoutDiff([{ ...a.items[0], x: 0, revision: 3 }], a.items).items[0].revision).toBe(3);
    setModels([]);
    expect(layoutMachines(a.items)).toHaveLength(N); // file gone: skipped, the row stays
  });
});

describe("model line layout", () => {
  afterAll(() => applyLayout([]));
  it("nothing saved = the catalog", () => {
    expect(layoutMachines([])).toEqual(MACHINES);
  });
  it("moves and turns by the centre", () => {
    const moved = placeItem([], A, { x: 60, z: -30 });
    expect(centreOf(itemOf(moved, A)!)).toMatchObject({ x: 60, z: -30 });
    const turned = placeItem(moved, A, { rotY: -45 });
    const c = centreOf(itemOf(turned, A)!)!;
    expect(itemOf(turned, A)!.rotY).toBe(315);
    expect(c.x).toBeCloseTo(60, 1);
    expect(c.z).toBeCloseTo(-30, 1);
    expect(layoutMachines(turned).find((m) => m.id === A)).toMatchObject({ bay: "F3", sx: 1.4 });
  });
  it("adds, copies the number in the name, removes", () => {
    const f = EQUIP_TOOLS[0].file;
    const a = addItem([], f, 10, -10);
    const b = addItem(a.items, f, 12, -10);
    expect(b.items.map((i) => i.name)).toEqual(["ROLLER RACK #1", "ROLLER RACK #2"]);
    expect(layoutMachines(b.items)).toHaveLength(N + 2);
    expect(removeItem(b.items, a.id)).toHaveLength(1);
    const m = addItem([], MACHINE_TOOLS[0].file, 60, -30);
    expect(centreOf(m.items[0])).toMatchObject({ x: 60, z: -30 });
  });
  it("a removed catalog machine is hidden and can come back", () => {
    const h = removeItem([], A);
    expect(h[0]).toMatchObject({ modelId: A, hidden: true, fileName: null });
    expect(layoutMachines(h)).toHaveLength(N - 1);
    expect(resetItem(h, A)).toEqual([]);
  });
  it("SAVE sends only what changed", () => {
    const old = [saved(placeItem([], A, { x: 60 })[0]), saved(addItem([], EQUIP_TOOLS[0].file, 1, -1).items[0], 3)];
    expect(layoutDiff(old, old.map((i) => ({ ...i })))).toEqual({ items: [], removed: [] });
    const d = layoutDiff(old, editItem([old[0]], A, { z: -20 }));
    expect(d.items).toMatchObject([{ modelId: A, z: -20, revision: 1 }]);
    expect(d.removed).toEqual([{ modelId: old[1].modelId, revision: 3 }]);
  });
  it("a save conflict keeps my edits on top of the newest rows", () => {
    const f = EQUIP_TOOLS[0].file;
    const [rack, other] = [saved(addItem([], f, 1, -1).items[0]), saved(addItem([], f, 5, -5).items[0])];
    const base = [rack, other, saved(placeItem([], A, { x: 60 })[0])];
    const mine = addItem(removeItem(placeItem(base, A, { x: 70 }), other.modelId), f, 9, -9);
    const fresh = [{ ...rack, x: 2, revision: 2 }, other, { ...base[2], x: 33, revision: 5 }];
    const next = rebase(base, mine.items, fresh);
    expect(next.find((i) => i.modelId === rack.modelId)).toMatchObject({ x: 2, revision: 2 });
    expect(centreOf(next.find((i) => i.modelId === A)!)!.x).toBeCloseTo(70, 1);
    const d = layoutDiff(fresh, next);
    expect(d.items.map((i) => [i.modelId, i.revision])).toEqual([[A, 5], [mine.id, 0]]);
    expect(d.removed).toEqual([{ modelId: other.modelId, revision: 1 }]);
    expect(layoutDiff(next, rebase(base, mine.items, next))).toEqual({ items: [], removed: [] }); // it was my own save, only the answer was lost
  });
  it("never leaves the site", () => {
    expect(centreOf(itemOf(placeItem([], A, { x: 9999, z: -9999 }), A)!)).toMatchObject({ x: 340, z: -160 });
  });
  it("applied layout is what every page sees · equipment is no machine of a zone", () => {
    const { items, id } = addItem(placeItem([], A, { x: 60, z: -30 }), EQUIP_TOOLS[0].file, 61, -31);
    applyLayout(items);
    expect(PLACES.get(A)).toMatchObject({ x: 60, z: -30 });
    expect(PLACES.has(id)).toBe(true);
    const inside = machinesIn([{ x0: 55, x1: 65, z0: -35, z1: -25 }]);
    expect(inside).toContain(A);
    expect(inside).not.toContain(id);
    applyLayout([]);
    expect(MACHINES).toHaveLength(N);
  });
});

describe("floor frames and lines (script 194)", () => {
  it("a new one gets a size, a size is kept inside the limits of the API, a line has no depth", () => {
    const a = addItem([], FLOOR_FRAME, 10, -10);
    expect(a.items[0]).toMatchObject({ w: 2.5, d: 4, lineW: 0.1, color: "YELLOW" });
    const big = editItem(a.items, a.id, { w: 999, d: 0.01, lineW: 5, color: "PINK" })[0];
    expect(big).toMatchObject({ w: 60, d: 0.2, lineW: 1, color: "YELLOW", x: a.items[0].x, z: a.items[0].z }); // its middle stays
    const l = addItem([], FLOOR_LINE, 0, 0);
    expect(editItem(l.items, l.id, { w: 7.5, d: 3, color: "HAZARD" })[0]).toMatchObject({ w: 7.5, d: null, color: "HAZARD" });
  });
  it("the model follows the size: its name says how to build it, its box is the frame", () => {
    const a = addItem([], FLOOR_FRAME, 10, -10);
    const it = editItem(a.items, a.id, { w: 3, d: 6, color: "RED" })[0];
    const m = machineOf(it)!;
    expect(floorSpec(m.file)).toEqual({ line: false, w: 3, d: 6, lineW: 0.1, color: "RED" });
    expect(floorFile(floorOf(it))).toBe(m.file);
    expect([m.w, m.d, m.b[0], m.b[5]]).toEqual([3, 6, -1.5, 3]);
    expect(floorSpec("/api/x.glb")).toBeNull();
    expect(layoutDiff([{ ...a.items[0], revision: 1 }], [{ ...it, revision: 1 }]).items).toHaveLength(1); // a new size is a change to save
  });
  it("the paint: 4 bars that stay inside the frame, one bar for a line, hazard = yellow and black in turn", () => {
    const f = floorStrips({ line: false, w: 4, d: 2, lineW: 0.1, color: "WHITE" });
    expect(f).toHaveLength(4);
    for (const q of f) expect(q.x0 >= -2 && q.x1 <= 2 && q.z0 >= -1 && q.z1 <= 1 && q.x0 < q.x1 && q.z0 < q.z1).toBe(true);
    expect(f.reduce((n, q) => n + (q.x1 - q.x0) * (q.z1 - q.z0), 0)).toBeCloseTo(4 * 2 - 3.8 * 1.8); // no bar twice in a corner
    expect(floorStrips({ line: true, w: 3, d: 0.1, lineW: 0.1, color: "BLUE" })).toHaveLength(1);
    const h = floorStrips({ line: true, w: 2, d: 0.1, lineW: 0.1, color: "HAZARD" });
    expect(h).toHaveLength(10);
    expect(new Set(h.map((q) => q.c)).size).toBe(2);
    expect(h[0].c).not.toBe(h[1].c);
    expect(h.at(-1)!.x1).toBeCloseTo(1);
  });
  it("a copy keeps the size and the colour", () => {
    const a = addItem([], FLOOR_FRAME, 10, -10);
    const items = editItem(a.items, a.id, { w: 3, d: 6, color: "GREEN" });
    const p = putGroup(items, copyOf(items, a.id, FLOOR_FRAME), { x: 20, y: 0, z: -10, rotY: 0 });
    expect(itemOf(p.items, p.id)).toMatchObject({ fileName: FLOOR_FRAME, w: 3, d: 6, color: "GREEN" });
  });
});

describe("props: copy and own tools (script 194)", () => {
  const P = [...PROP_ID.keys()][0];
  afterAll(() => setModels([]));
  it("every prop id can be saved as a file name and as a tool (rules of the API)", () => {
    for (const id of PROP_ID.keys()) expect(id).toMatch(/^FX-[A-Za-z0-9_.()-]{1,70}$/);
  });
  it("a copy of a prop is an added item that the engine builds from the prop, in the box of the prop", () => {
    const g = copyOf([], P, propFile(P));
    expect(g).toHaveLength(1);
    const p = putGroup([], g, { x: 20, y: 0, z: -10, rotY: 90 });
    const m = machineOf(itemOf(p.items, p.id)!)!;
    expect(propOfMade(m.file)).toBe(P);
    expect(m.b).toEqual(PROP_ID.get(P)!.b);
    expect(itemOf(p.items, p.id)).toMatchObject({ fileName: propFile(P), rotY: 90 });
    expect(layoutMachines(p.items)).toHaveLength(N + 1);
    expect(copyOf([], P, propFile("FX-NOT-THERE"))).toEqual([]);
  });
  it("own tools: an imported GLB stands on the floor, a saved prop keeps its own name, a prop that is gone gives no tool", () => {
    const row = (r: Partial<ToolRow>): ToolRow => ({ toolId: 1, name: "T", th: "ท", file: "TL_1.glb", sourceId: null, url: null, b: null, tris: 0, mine: true, ...r });
    const rows = [row({ url: "/api/t/1", b: [-1, -0.5, -1, 1, 1.5, 1], tris: 9 }), row({ toolId: 2, name: "MY RACK", file: propFile(P), sourceId: P }), row({ toolId: 3, file: propFile("FX-GONE"), sourceId: "FX-GONE" })];
    setModels([], rows);
    const [glb, prop] = ownTools(rows);
    expect(ownTools(rows)).toHaveLength(2);
    expect(glb).toMatchObject({ id: "TL_1.glb", file: "/api/t/1", y: 0.5, w: 2, h: 2 });
    expect(prop).toMatchObject({ id: propFile(P), name: "MY RACK", file: `/~prop/${P}` });
    expect(machineOf(addItem([], "TL_1.glb", 5, 5).items[0])!.file).toBe("/api/t/1");
  });
});
