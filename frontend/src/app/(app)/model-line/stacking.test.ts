import { beforeAll, describe, expect, it } from "vitest";
import { copyOf, dragOf, EQUIP_TOOLS, groupOf, layoutDiff, layoutMachines, machineOf, moveItem, newGroup, putGroup, removeItem, type Item } from "./plantLayout";
import { ridersOf, settle, STACK_MAX, type Solid } from "./stacking";

const [PALLET, BOX, FENCE] = ["EQ_Pallet.glb", "EQ_Box.glb", "EQ_Fence2m.glb"];
const tool = (f: string) => EQUIP_TOOLS.find((t) => t.file === f)!;
beforeAll(() => {
  // the numbers of these tests, whatever equipment.json says
  // plain piles here: sizes of the first pallet, no levels / decks (those: "levels and decks" below)
  const plain = { kind: undefined, maxLevels: undefined, decks: undefined };
  Object.assign(tool(PALLET), { stack: 0.155, b: [-0.576, 0, -0.551, 0.576, 0.156, 0.551], w: 1.15, h: 0.16, d: 1.1, ...plain });
  Object.assign(tool(BOX), { stack: 0.278, ...plain });
});
/** drop a new item like the page does */
function drop(items: Item[], file: string, x: number, z: number, rotY = 0, heights = true) {
  const g = newGroup(file);
  const at = dragOf(items, g, heights)!.settle({ x, z, rotY });
  return at ? putGroup(items, g, at) : null;
}
const get = (items: Item[], id: string) => items.find((i) => i.modelId === id)!;

describe("stacking", () => {
  it("the same kind lines up and piles up, again and again", () => {
    const a = drop([], PALLET, 10, -10, 30)!;
    const b = drop(a.items, PALLET, 10.3, -10.1, 100)!;
    const c = drop(b.items, PALLET, 9.8, -10)!;
    expect(get(b.items, b.id)).toMatchObject({ x: 10, y: 0.155, z: -10, rotY: 120 }); // nearest quarter turn of the lower one
    expect(get(c.items, c.id)).toMatchObject({ x: 10, y: 0.31, z: -10 });
    expect(get(drop(a.items, PALLET, 11.2, -10)!.items, a.id).y).toBe(0);
    expect(drop(a.items, PALLET, 11.2, -10)!.items[1]).toMatchObject({ x: 11.2, y: 0 }); // beside it: on the floor
    expect(machineOf(get(c.items, c.id))!.y).toBe(0.31);
  });
  it("a long box never lies across the one below", () => {
    const a = drop([], BOX, 0, -10, 0)!;
    const b = drop(a.items, BOX, 0.1, -10, 80)!;
    expect([0, 180]).toContain(get(b.items, b.id).rotY);
  });
  it("boxes stand where they are dropped on a pallet, beside each other, then on top", () => {
    const p = drop([], PALLET, 10, -10)!;
    const a = drop(p.items, BOX, 9.7, -10.3)!;
    expect(get(a.items, a.id)).toMatchObject({ x: 9.7, y: 0.155, z: -10.3 });
    const b = drop(a.items, BOX, 9.75, -9.93)!; // 37 cm away: would cut 3 cm into the first
    expect(get(b.items, b.id).y).toBe(0.155);
    expect(get(b.items, b.id).z).toBeCloseTo(-9.9, 2);
    const c = drop(b.items, BOX, 9.7, -10.25)!;
    expect(get(c.items, c.id)).toMatchObject({ x: 9.7, z: -10.3 });
    expect(get(c.items, c.id).y).toBeCloseTo(0.433, 3);
    const edge = drop(p.items, BOX, 10.5, -10)!; // slides in from the edge
    expect(get(edge.items, edge.id).x).toBeCloseTo(10.325, 1);
  });
  it("a larger one does not stand on a smaller one, a fence never piles up", () => {
    const b = drop([], BOX, 10, -10)!;
    expect(drop(b.items, PALLET, 10, -10)!.items[1].y).toBe(0);
    const f = drop([], FENCE, 10, -10)!;
    expect(drop(f.items, FENCE, 10, -10)!.items[1].y).toBe(0);
  });
  it("a pallet goes on top of a loaded pallet", () => {
    const p = drop([], PALLET, 10, -10)!;
    const b = drop(p.items, BOX, 9.7, -10.2)!;
    const q = drop(b.items, PALLET, 10.1, -10)!;
    expect(get(q.items, q.id)).toMatchObject({ x: 10, z: -10 });
    expect(get(q.items, q.id).y).toBeCloseTo(0.433, 3);
  });
  it("the item under the pointer is taken from its side too", () => {
    const p = drop([], PALLET, 10, -10)!;
    const g = newGroup(PALLET);
    const d = dragOf(p.items, g, true)!;
    expect(d.settle({ x: 10.57, z: -9.5, rotY: 0 })!.y).toBe(0);
    expect(d.settle({ x: 10.57, z: -9.5, rotY: 0, over: p.id })).toMatchObject({ x: 10, y: 0.155, z: -10 });
  });
  it("not higher than the limit", () => {
    let items: Item[] = [];
    let n = 0;
    for (let r = drop(items, PALLET, 10, -10); r; r = drop(items, PALLET, 10, -10)) [items, n] = [r.items, n + 1];
    expect(n).toBe(Math.floor(STACK_MAX / 0.155));
  });
  it("what stood on it comes along, and comes down when it is gone", () => {
    const p = drop([], PALLET, 10, -10)!;
    const a = drop(p.items, BOX, 9.7, -10.2)!;
    const b = drop(a.items, BOX, 9.7, -10.2)!;
    const moved = moveItem(b.items, p.id, { x: 20, z: -20, rotY: 90 });
    expect(get(moved, b.id)).toMatchObject({ rotY: 90 });
    expect(get(moved, b.id).x).toBeCloseTo(19.8, 1);
    expect(get(moved, b.id).z).toBeCloseTo(-19.7, 1);
    expect(get(moved, b.id).y).toBeCloseTo(0.433, 3);
    const less = removeItem(b.items, p.id);
    expect(get(less, a.id).y).toBe(0);
    expect(get(less, b.id).y).toBeCloseTo(0.278, 3);
    expect(layoutDiff(b.items, less).items).toHaveLength(2);
    expect(groupOf(b.items, a.id).map((i) => i.modelId)).toEqual([a.id, b.id]);
    const off = moveItem(b.items, a.id, dragOf(b.items, groupOf(b.items, a.id), true)!.settle({ x: 30, z: -10, rotY: 0 })!);
    expect([get(off, p.id).y, get(off, a.id).y]).toEqual([0, 0]);
    expect(get(off, b.id).y).toBeCloseTo(0.278, 3);
  });
  it("something that also stands on another one stays", () => {
    const s = (id: string, x: number, y: number): Solid => ({ id, x, y, z: 0, rotY: 0, hw: 0.3, hd: 0.2, stack: 0.3, h: 0.3 });
    const list = [s("a", -0.3, 0), s("b", 0.3, 0), s("top", 0, 0.3)];
    expect(ridersOf(list, "a")).toEqual([]);
    expect(ridersOf([list[0], list[2]], "a")).toEqual(["top"]);
  });
  it("arrow keys can leave a pile: exact never lines up", () => {
    const a = drop([], PALLET, 10, -10)!;
    const b = drop(a.items, PALLET, 10, -10)!;
    const d = dragOf(b.items, groupOf(b.items, b.id), true)!;
    expect(d.settle({ x: 10.1, z: -10, rotY: 0 }, true)).toMatchObject({ x: 10.1, y: 0.155 });
    expect(d.settle({ x: 10.7, z: -10, rotY: 0 }, true)).toMatchObject({ x: 10.7, y: 0 });
  });
  it("copy takes the whole pile, paste makes new ones again and again", () => {
    const p = drop([], PALLET, 10, -10)!;
    const a = drop(p.items, BOX, 9.7, -10.2)!;
    const clip = copyOf(a.items, p.id, PALLET);
    const one = putGroup(a.items, clip, dragOf(a.items, clip, true)!.settle({ x: 30, z: -10, rotY: 0 })!);
    const two = putGroup(one.items, clip, dragOf(one.items, clip, true)!.settle({ x: 30, z: -10, rotY: 0 })!);
    expect(new Set(two.items.map((i) => i.modelId)).size).toBe(6);
    expect(two.items[3]).toMatchObject({ fileName: BOX, x: 29.7, z: -10.2, y: 0.155, revision: 0 });
    expect(get(two.items, two.id)).toMatchObject({ x: 30, z: -10 });
    expect(get(two.items, two.id).y).toBeCloseTo(0.433, 3);
    expect(layoutMachines(two.items).at(-1)!.y).toBeCloseTo(0.588, 3);
    expect(dragOf(a.items, clip, true)!.settle({ x: 10, z: -10, rotY: 0 })!.y).toBeCloseTo(0.433, 3); // on the pile it came from
    expect(copyOf([], "PM-200-09", "gone.glb")).toEqual([]);
  });
  it("without the column everything stays on the floor", () => {
    const a = drop([], PALLET, 10, -10)!;
    expect(drop(a.items, PALLET, 10.1, -10, 0, false)!.items[1]).toMatchObject({ x: 10.1, y: 0 });
  });
  it("500 items: one step of a drag is far below a frame", () => {
    const list: Solid[] = Array.from({ length: 500 }, (_, i) => ({ id: `${i}`, x: i % 25, y: 0, z: -Math.floor(i / 25), rotY: 0, hw: 0.575, hd: 0.55, stack: 0.155, h: 0.155 }));
    const t = performance.now();
    for (let i = 0; i < 200; i++) settle(list, { ...list[0], id: "me" }, { x: i / 10, z: -5, rotY: 0 });
    expect((performance.now() - t) / 200).toBeLessThan(2);
  });
});

describe("levels and decks (PLAN-model-line-flex2.md)", () => {
  const pallet: Solid = { id: "P", x: 0, y: 0, z: 0, rotY: 0, hw: 0.6, hd: 0.4, stack: 0.15, h: 0.15, kind: "pallet", max: 4, decks: [0.15] };
  const box = (id: string): Solid => ({ id, x: 0, y: 0, z: 0, rotY: 0, hw: 0.3, hd: 0.2, stack: 0.28, h: 0.28, kind: "box", max: 5 });
  const bin = (id: string, y = 0): Solid => ({ id, x: 5, y, z: 5, rotY: 0, hw: 0.68, hd: 0.48, stack: 0.78, h: 0.85, kind: "bin", max: 4 });

  it("the same kind stops at maxLevels", () => {
    const list = [0, 1, 2].map((n) => bin(`B${n}`, n * 0.78));
    expect(settle(list, bin("me"), { x: 5.1, z: 5, rotY: 0 })).toMatchObject({ x: 5, y: 2.34, z: 5 }); // the 4th
    expect(settle([...list, bin("B3", 2.34)], bin("me"), { x: 5.1, z: 5, rotY: 0 })).toBeNull(); // a 5th: no
    expect(settle(list, { ...bin("me"), lv: 2 }, { x: 5.1, z: 5, rotY: 0 })).toBeNull(); // two in the hand on three
  });
  it("boxes on a pallet: 2 x 2 columns of 5 = 20, the 21st finds no room", () => {
    const list: Solid[] = [pallet];
    const cells = new Set<string>();
    for (let n = 0; n < 20; n++) {
      const at = settle(list, box("me"), { x: 0.2, z: 0.1, rotY: 0, over: "P" })!;
      expect(at).not.toBeNull();
      expect(Math.abs(at.x)).toBeCloseTo(0.3);
      expect(Math.abs(at.z)).toBeCloseTo(0.2);
      expect(at.y).toBeLessThan(0.15 + 5 * 0.28 - 0.1);
      cells.add(`${Math.sign(at.x)},${Math.sign(at.z)}`);
      list.push({ ...box(`b${n}`), ...at });
    }
    expect(cells.size).toBe(4);
    expect(list.filter((s) => s.kind === "box" && Math.abs(s.y - (0.15 + 4 * 0.28)) < 0.01)).toHaveLength(4); // 4 columns, each 5 high
    expect(settle(list, box("me"), { x: 0.2, z: 0.1, rotY: 0, over: "P" })).toBeNull();
    expect(ridersOf(list, "P")).toHaveLength(20); // the pallet takes all of them along
  });
  it("a rack: the deck nearest to the pointer, never through the deck above", () => {
    const rack: Solid = { id: "R", x: 0, y: 0, z: 0, rotY: 0, hw: 0.9, hd: 0.3, stack: 1.8, h: 1.8, decks: [0.2, 0.6, 1.0] };
    const low = settle([rack], box("me"), { x: 0, z: 0, rotY: 0, over: "R", y: 0.55 })!;
    expect(low.y).toBeCloseTo(0.6);
    expect(settle([rack], box("me"), { x: 0, z: 0, rotY: 0, over: "R" })!.y).toBeCloseTo(1.0); // no height: the top deck
    const list = [rack, { ...box("b0"), ...low }];
    const next = settle(list, box("me"), { x: low.x, z: low.z, rotY: 0, over: "R", y: 0.6 })!;
    expect(next.y).toBeCloseTo(0.6); // 0.6 + 2 x 0.28 would go through the deck at 1.0: the cell beside it
    expect(Math.hypot(next.x - low.x, next.z - low.z)).toBeGreaterThan(0.3);
    expect(ridersOf(list, "R")).toEqual(["b0"]);
  });
});
