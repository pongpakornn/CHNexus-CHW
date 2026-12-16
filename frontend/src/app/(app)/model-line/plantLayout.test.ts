import { afterAll, describe, expect, it } from "vitest";
import { MACHINES } from "./catalog";
import { addItem, applyLayout, centreOf, editItem, EQUIP_TOOLS, itemOf, layoutDiff, layoutMachines, MACHINE_TOOLS, placeItem, rebase, removeItem, resetItem, type Item } from "./plantLayout";
import { machinesIn, PLACES } from "./zoneModel";

const N = MACHINES.length;
const A = "AC-440-13"; // off-centre origin, rotY 90°, scale 1.4
const saved = (i: Item, revision = 1): Item => ({ ...i, revision });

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
