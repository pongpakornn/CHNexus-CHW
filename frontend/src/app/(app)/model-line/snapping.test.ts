import { describe, expect, it } from "vitest";
import { dragOf, groupItems, groupOf, type Item, membersOf, moveItem, newGroup, nextOf, putGroup, ungroupItems } from "./plantLayout";
import { nextSpot, snapEnd, type Rail } from "./snapping";

const fence = (x: number, z: number, rotY = 0): Rail => ({ x, z, rotY, hw: 1, hd: 0.05 });

describe("fences in a row", () => {
  it("an end snaps flush to the end of the other one, turned into its line", () => {
    expect(snapEnd(fence(2.2, 0.2, 8), [fence(0, 0)])).toEqual({ x: 2, z: 0, rotY: 0 });
    expect(snapEnd(fence(-1.8, -0.1, 185), [fence(0, 0)])).toMatchObject({ x: -2, z: 0, rotY: 180 });
    expect(snapEnd(fence(3, 0), [fence(0, 0)])).toBeNull(); // too far
    expect(snapEnd(fence(2.1, 0, 90), [fence(0, 0)])).toBeNull(); // a corner is meant
    const s = snapEnd(fence(0.1, -1.9, 90), [fence(0, 0, 90)])!; // +rotY turns +X to -Z
    expect(s.x).toBeCloseTo(0);
    expect(s.z).toBeCloseTo(-2);
  });
  it("ADD NEXT: at the free end, then behind the last one", () => {
    expect(nextSpot(fence(0, 0), [])).toMatchObject({ x: 2, z: 0 });
    expect(nextSpot(fence(0, 0), [fence(2, 0)])).toMatchObject({ x: -2, z: 0 });
    expect(nextSpot(fence(0, 0), [fence(2, 0), fence(-2, 0)])).toMatchObject({ x: 4, z: 0 });
  });
  it("on the plant: a fence dropped near the end of another one stands flush", () => {
    const F = "EQ_Fence2m.glb";
    const a = putGroup([], newGroup(F), { x: 10, y: 0, z: -10, rotY: 0 });
    const n = nextOf(a.items, a.id)!;
    const b = putGroup(a.items, newGroup(F), n);
    expect(nextOf(b.items, b.id)!.x - n.x).toBeCloseTo(n.x - 10); // the row goes on
  });
});

describe("the real tools (equipment.json)", () => {
  it("black pallet: 20 boxes (4 columns of 5), the 21st does not fit, the pallet takes them along", () => {
    const p = putGroup([], newGroup("EQ_Pallet.glb"), { x: 10, y: 0, z: -10, rotY: 0 });
    let items = p.items;
    const aim = { x: 10.1, z: -10, rotY: 0, over: p.id };
    for (let n = 0; n < 20; n++) {
      const g = newGroup("EQ_Box.glb");
      const at = dragOf(items, g, true)!.settle(aim);
      expect(at, `box ${n + 1}`).not.toBeNull();
      items = putGroup(items, g, at!).items;
    }
    expect(dragOf(items, newGroup("EQ_Box.glb"), true)!.settle(aim)).toBeNull();
    expect(groupOf(items, p.id)).toHaveLength(21);
    expect(new Set(items.slice(1).map((i) => `${i.x},${i.z}`)).size).toBe(4);
  });
});

describe("groups (Ctrl+G)", () => {
  const F = "EQ_Fence2m.glb";
  const three = () => {
    let items: Item[] = [];
    const ids = [0, 5, 10].map((x) => {
      const r = putGroup(items, newGroup(F), { x, y: 0, z: 0, rotY: 0 });
      items = r.items;
      return r.id;
    });
    return { items, ids };
  };
  it("grouped items move as one, ungrouped ones alone", () => {
    const { items, ids } = three();
    const g = groupItems(items, [ids[0], ids[1]], "G-1");
    expect(membersOf(g, ids[0])).toEqual([ids[1]]);
    expect(groupOf(g, ids[1]).map((i) => i.modelId)).toEqual([ids[1], ids[0]]);
    const x0 = g.find((i) => i.modelId === ids[0])!.x;
    const m = moveItem(g, ids[1], { x: 8 });
    expect(m.find((i) => i.modelId === ids[0])!.x - x0).toBeCloseTo(3);
    expect(m.find((i) => i.modelId === ids[2])).toEqual(g.find((i) => i.modelId === ids[2]));
    const u = ungroupItems(m, [ids[0]]);
    expect(membersOf(u, ids[1])).toEqual([]);
    expect(u.every((i) => !i.groupId)).toBe(true);
  });
  it("the other selected ones come along · a locked one is still in the set, so the page can refuse the whole move", () => {
    const { items, ids } = three();
    const locked = items.map((i) => (i.modelId === ids[2] ? { ...i, locked: true } : i));
    expect(groupOf(locked, ids[0], [ids[1], ids[2]]).filter((i) => i.locked).map((i) => i.modelId)).toEqual([ids[2]]);
    const m = moveItem(items, ids[0], { z: 4 }, [ids[2]]);
    expect(m.map((i) => i.z)).toEqual([4, 0, 4]);
  });
});
