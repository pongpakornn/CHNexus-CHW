import { describe, expect, it } from "vitest";
import { addFloor, addRun, dragOf, editItem, EQUIP_TOOLS, FLOOR_FILL, FLOOR_TOOLS, floorFile, floorOf, floorSpec, floorStrips, groupIdOf, groupOf, isFence, itemOf, layoutDiff, MACHINE_TOOLS, machineOf, newGroup, putGroup, removeItem, spanOf } from "./plantLayout";
import { innerPick, runLine, runSpans, snapAxis } from "./snapping";
import { bareDecks, type Solid } from "./stacking";

// PLAN-model-line-flex3.md: draw runs, floor fill, shelves without decks, picking, every tool placeable
describe("DRAW FENCE: a run of whole spans", () => {
  it("snaps the direction to 0 / 45 / 90 and the length to 10 cm, Shift = free", () => {
    expect(runLine({ x: 0, z: 0 }, { x: 5.04, z: -0.4 })).toMatchObject({ rotY: 0, len: 5 });
    expect(runLine({ x: 0, z: 0 }, { x: 0.3, z: -4 }).rotY).toBe(90); // +rotY turns +X to -Z
    expect(runLine({ x: 0, z: 0 }, { x: 3, z: 3.2 }).rotY).toBe(315);
    expect(runLine({ x: 0, z: 0 }, { x: 5, z: -1 }, true).rotY).toBeCloseTo(11.3, 1);
  });
  it("as many pieces as fit end to end, the first once half a span is drawn", () => {
    expect(runSpans({ x: 0, z: 0 }, { x: 0.9, z: 0 }, 2).spots).toHaveLength(0);
    expect(runSpans({ x: 0, z: 0 }, { x: 1.2, z: 0 }, 2).spots).toEqual([{ x: 1, z: 0 }]);
    const r = runSpans({ x: 10, z: -5 }, { x: 10.2, z: -12.5 }, 2);
    expect(r).toMatchObject({ rotY: 90, len: 6 });
    expect(r.spots.map((s) => [s.x, +s.z.toFixed(2)])).toEqual([[10, -6], [10, -8], [10, -10]]);
    expect(runSpans({ x: 0, z: 0 }, { x: 999, z: 0 }, 2, false, 5).spots).toHaveLength(5);
  });
  it("on the plant: the pieces stand flush, turned into the run, as one group · never more than the plant takes", () => {
    const F = "EQ_Fence2m.glb";
    const span = spanOf(F);
    expect(span).toBeCloseTo(2.1);
    const r = runSpans({ x: 10, z: -10 }, { x: 10, z: -10 - span * 3 }, span);
    const out = addRun([], F, r.spots, r.rotY);
    expect(out.ids).toHaveLength(3);
    expect(out.items.every((i) => i.rotY === 90)).toBe(true);
    expect(new Set(out.items.map(groupIdOf)).size).toBe(1);
    expect(groupIdOf(out.items[0])).not.toBe("");
    expect(groupOf(out.items, out.ids[0])).toHaveLength(3);
    expect(addRun([], F, r.spots, r.rotY, 2).ids).toHaveLength(2);
    expect(isFence(EQUIP_TOOLS.find((t) => t.file === F))).toBe(true);
    expect(isFence(EQUIP_TOOLS.find((t) => t.file === "EQ_Box.glb"))).toBe(false);
  });
});

describe("FLOOR FILL", () => {
  it("a new one is a walkway with its cream edge, the name of its model goes both ways", () => {
    const s = floorOf({ fileName: FLOOR_FILL });
    expect(s).toMatchObject({ fill: true, line: false, w: 2, d: 6, lineW: 0.12, color: "WALKWAY" });
    expect(floorSpec(floorFile(s))).toEqual(s);
    const strips = floorStrips(s);
    expect(strips).toHaveLength(5); // the fill + 4 edges
    expect(strips[0]).toMatchObject({ c: "#6cb4e4", x0: -0.88, x1: 0.88 });
    expect(strips[1].c).toBe("#f3ecb0");
    expect(strips.every((q) => (q.y ?? 0) < 0)).toBe(true); // under frames and lines
  });
  it("no edge is kept as null, a size from DRAW is saved, the old frame did not change", () => {
    const a = addFloor([], FLOOR_FILL, { x: 20, z: -20, rotY: 0 }, { w: 3.5, d: 8 });
    expect(itemOf(a.items, a.id)).toMatchObject({ w: 3.5, d: 8, lineW: 0.12, color: "WALKWAY", x: 20, z: -20 });
    const b = editItem(a.items, a.id, { lineW: null, color: "GREEN" });
    expect(itemOf(b, a.id)).toMatchObject({ lineW: null, color: "GREEN" });
    expect(floorStrips(floorOf(itemOf(b, a.id)!))).toHaveLength(1);
    expect(floorStrips(floorOf({ fileName: "FLOOR_FRAME.glb" }))).toHaveLength(4);
    expect(floorFile(floorOf({ fileName: "FLOOR_FRAME.glb" }))).toBe("/~floor/F/2.5/4/0.1/YELLOW");
  });
  it("a turn that is nearly straight goes onto the plant axis", () => {
    expect(snapAxis(1.8)).toBe(0);
    expect(snapAxis(358.2)).toBe(0);
    expect(snapAxis(92.5)).toBe(90);
    expect(snapAxis(45)).toBe(45);
    expect(snapAxis(86)).toBe(86);
  });
});

describe("a shelf without decks (photo 165)", () => {
  const DESK = "EQ_Desk.glb"; // no stack, no decks
  const desk = putGroup([], newGroup(DESK), { x: 10, y: 0, z: -10, rotY: 0 });
  const box = newGroup("EQ_Box.glb");
  const aim = { x: 10.1, z: -10, rotY: 0, over: desk.id };
  it("without the surface under the pointer a box stays on the floor, with it it lands there", () => {
    expect(dragOf(desk.items, box, true)!.settle(aim)!.y).toBe(0);
    expect(dragOf(desk.items, box, true)!.settle({ ...aim, y: 0.4, top: 0.75 })!.y).toBeCloseTo(0.75);
  });
  it("the box goes along with the shelf, can be taken off again and comes down when the shelf is removed", () => {
    const on = putGroup(desk.items, box, dragOf(desk.items, box, true)!.settle({ ...aim, top: 0.75 })!);
    expect(groupOf(on.items, desk.id).map((i) => i.modelId)).toEqual([desk.id, on.id]);
    expect(groupOf(on.items, on.id).map((i) => i.modelId)).toEqual([on.id]); // the box alone: it is not locked to the shelf
    expect(dragOf(on.items, groupOf(on.items, on.id), true)!.settle({ x: 14, z: -10, rotY: 0 })).toMatchObject({ x: 14, y: 0 });
    const two = newGroup("EQ_Box.glb");
    expect(dragOf(on.items, two, true)!.settle({ ...aim, x: 9.6, y: 0.75 })!.y).toBeCloseTo(0.75); // the deck is known now, also without `top`
    expect(itemOf(removeItem(on.items, desk.id), on.id)!.y).toBe(0);
  });
  it("bareDecks: only what stands on nothing known asks for a carrier, the smallest one it stands in", () => {
    const s = (id: string, y: number, hw: number, more: Partial<Solid> = {}): Solid => ({ id, x: 0, y, z: 0, rotY: 0, hw, hd: hw, stack: 0.3, h: 0.3, ...more });
    let asked = 0;
    const plain = () => (asked++, [s("hall", 0, 9, { h: 3 }), s("table", 0, 1, { h: 0.8 })]);
    expect(bareDecks([s("a", 0, 0.2), s("b", 0.3, 0.2)], plain)).toEqual([]);
    expect(asked).toBe(0);
    const out = bareDecks([s("a", 0.8, 0.2), s("b", 1.1, 0.2)], plain);
    expect(out.map((o) => [o.id, o.decks])).toEqual([["table", [0.8]]]);
  });
});

describe("picking by boxes", () => {
  it("a box inside the rack that was hit first wins, the nearest one", () => {
    const hit = [5, 6, 7, Infinity]; // rack, box, box behind it, a box the ray misses
    const inside = (o: number, i: number) => o === 0 && i > 0;
    expect(innerPick(0, 4, (i) => hit[i], inside)).toBe(1);
    expect(innerPick(0, 4, (i) => (i ? Infinity : 5), inside)).toBe(0); // beside the boxes: the rack itself
    expect(innerPick(-1, 4, (i) => hit[i], inside)).toBe(-1);
  });
});

describe("every tool of the toolbox can be put on the plant and saved", () => {
  const all = [...FLOOR_TOOLS, ...EQUIP_TOOLS, ...MACHINE_TOOLS.map((t) => ({ ...t, id: t.file }))]; // a machine model is saved by its file
  it.each(all.map((t) => [t.id, t] as const))("%s", (_, t) => {
    expect(t.b).toHaveLength(6);
    expect(t.b.every(Number.isFinite)).toBe(true);
    expect(t.w).toBeGreaterThan(0);
    expect(t.d).toBeGreaterThan(0);
    const g = newGroup(t.id);
    const at = dragOf([], g, true)!.settle({ x: 60, z: -30, rotY: 0 });
    expect(at).not.toBeNull();
    const r = putGroup([], g, at!);
    const m = machineOf(itemOf(r.items, r.id)!);
    expect(m).not.toBeNull();
    expect([m!.x, m!.y, m!.z, m!.rotY].every(Number.isFinite)).toBe(true);
    const row = layoutDiff([], r.items).items[0];
    expect(row).toMatchObject({ fileName: t.id, hidden: false });
    expect(row.name!.length).toBeLessThanOrEqual(100);
    expect(Math.abs(row.x)).toBeLessThan(500);
  });
  it.each(EQUIP_TOOLS.filter((t) => t.stack && t.kind && t.maxLevels).map((t) => [t.id, t] as const))("%s piles up to its maxLevels, not higher", (_, t) => {
    let items = putGroup([], newGroup(t.id), { x: 10, y: 0, z: -10, rotY: 0 }).items;
    for (let n = 2; n <= t.maxLevels! + 1; n++) {
      const g = newGroup(t.id);
      const at = dragOf(items, g, true)!.settle({ x: 10, z: -10, rotY: 0 });
      if (n > t.maxLevels!) return void expect(at, `level ${n}`).toBeNull();
      expect(at?.y, `level ${n}`).toBeGreaterThan(0);
      items = putGroup(items, g, at!).items;
    }
  });
});

describe("deckAreas: boxes only on the beds of a tugger train", () => {
  it("a box held over the tractor goes onto the nearest cart bed, each bed fills on its own", () => {
    const t = EQUIP_TOOLS.find((q) => q.file === "EQ_Tugger2.glb");
    if (!t?.deckAreas) return; // the tool is baked by the main session
    const tug = putGroup([], newGroup(t.id), { x: 10, y: 0, z: -10, rotY: 0 });
    const it = itemOf(tug.items, tug.id)!;
    const inBed = (p: { x: number; z: number }) => t.deckAreas!.some(([x0, z0, x1, z1]) => p.x - it.x > x0 - 0.01 && p.x - it.x < x1 + 0.01 && p.z - it.z > z0 - 0.01 && p.z - it.z < z1 + 0.01);
    let items = tug.items;
    for (const z of [it.z + t.b[5] - 0.2, it.z + t.b[2] + 0.3]) {
      const g = newGroup("EQ_Box.glb");
      const at = dragOf(items, g, true)!.settle({ x: it.x, z, rotY: 0, over: tug.id, y: 0.5 })!;
      expect(at.y).toBeCloseTo(t.decks![0]);
      expect(inBed(at), `box at ${at.x}, ${at.z}`).toBe(true);
      items = putGroup(items, g, at).items;
    }
    expect(groupOf(items, tug.id)).toHaveLength(3); // the train takes its boxes along
  });
});
