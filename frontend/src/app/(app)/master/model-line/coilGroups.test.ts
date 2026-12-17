import { beforeAll, describe, expect, it } from "vitest";
import { layoutDiff, copyOf, dragOf, editItem, centreOf, groupOf, itemOf, layoutMachines, matesOf, moveItem, placeItem, removeItem, resetItem, setCoupled, SITE, type Item } from "../../model-line/plantLayout";
import { COIL_GROUPS } from "./coilGroups";

beforeAll(() => setCoupled(COIL_GROUPS));
const [PM, FM] = ["PM-200-19", "Feed_FM_200_08"];
const G400 = ["Feed_FM_400_01", "Guide_FM_400_01", "PM-400-02"];
const at = (items: Item[], id: string) => itemOf(items, id)!;
const mid = (items: Item[], id: string) => centreOf(at(items, id))!;
const near = (items: Item[], id: string, x: number, z: number) => expect(Math.hypot(mid(items, id).x - x, mid(items, id).z - z)).toBeLessThan(0.025); // everything is saved in cm
/** place of b as seen from a, in the axes of a */
function seen(items: Item[], a: string, b: string) {
  const [p, q, r] = [mid(items, a), mid(items, b), (at(items, a).rotY * Math.PI) / 180];
  const [x, z] = [q.x - p.x, q.z - p.z];
  return [x * Math.cos(r) - z * Math.sin(r), x * Math.sin(r) + z * Math.cos(r), (((at(items, b).rotY - at(items, a).rotY) % 360) + 360) % 360];
}
function rigid(was: Item[], now: Item[], ids: string[], tol = 0.03) {
  for (const b of ids.slice(1)) {
    const [p, q] = [seen(was, ids[0], b), seen(now, ids[0], b)];
    expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(tol);
    expect(Math.abs(Math.sin(((p[2] - q[2]) * Math.PI) / 360))).toBeLessThan(0.001);
  }
}

describe("feeder + press", () => {
  it("every feeder belongs to the press it feeds", () => {
    expect(COIL_GROUPS.map((g) => g.join(" "))).toEqual([
      "Feed_FM_060_01 PM-080-08", "Feed_FM_200_02 PM-200-16", "Feed_FM_200_04 PM-200-31", "Feed_FM_200_06 PM-150-12", "Feed_FM_200_08 PM-200-19",
      "Feed_FM_300_02 PM-300-04", "Feed_FM_300_04 PM-300-07", "Feed_FM_300_05 PM-300-02", G400.join(" "),
    ]);
    expect(matesOf("PM-200-09")).toEqual([]);
  });
  it.each(COIL_GROUPS.map((g) => [g.join(" + "), g] as const))("%s: move, turn 90° and free by any of them", (_, g) => {
    for (const id of g) {
      const moved = moveItem([], id, { x: 100, z: -60 });
      expect(moved.map((i) => i.modelId).sort()).toEqual([...g].sort());
      near(moved, id, 100, -60);
      rigid([], moved, g);
      for (const by of [90, -90, 33.5]) {
        const turned = moveItem(moved, id, { rotY: at(moved, id).rotY + by });
        near(turned, id, 100, -60);
        rigid([], turned, g);
      }
    }
  });
  it("turned and moved again and again they stay together", () => {
    let items: Item[] = [];
    for (let k = 0; k < 100; k++) items = moveItem(items, k % 2 ? PM : FM, { x: 60 + k, rotY: at(items, k % 2 ? PM : FM).rotY + 17 });
    rigid([], items, [PM, FM], 0.1);
  });
  it("the hand takes both and shows the spot that is saved", () => {
    const d = dragOf([], groupOf([], PM), true)!;
    expect(d.ids).toEqual([PM, FM]);
    const p = d.settle({ x: 80, z: -50, rotY: d.from.rotY })!;
    expect(p).toMatchObject({ x: 80, z: -50 });
    near(moveItem([], PM, p), PM, 80, -50);
  });
  it("the whole group stays on the site", () => {
    for (const [x, z] of [[9999, 9999], [-9999, -9999]])
      for (const id of G400) {
        const p = dragOf([], groupOf([], id), true)!.settle({ x, z, rotY: at([], id).rotY })!;
        for (const items of [moveItem([], id, p), moveItem([], id, { x, z }), moveItem(moveItem([], id, { x, z }), id, { rotY: 45 })]) {
          rigid([], items, G400);
          for (const k of G400) {
            const c = mid(items, k);
            expect(Math.min(c.x - SITE.x0, SITE.x1 - c.x, c.z - SITE.z0, SITE.z1 - c.z)).toBeGreaterThan(-0.02);
          }
        }
      }
  });
  it("a saved layout where only one was moved keeps that offset", () => {
    const old = placeItem([], PM, { x: 50, z: -40, rotY: 10 });
    expect(layoutMachines(old).find((m) => m.id === FM)).toEqual(layoutMachines([]).find((m) => m.id === FM)); // opening it moves nothing
    const now = moveItem(old, FM, { x: 90, z: -60, rotY: 200 });
    rigid(old, now, [PM, FM]);
    expect(resetItem(now, PM)).toEqual([]);
  });
  it("reset takes the whole group back, undo the list before it", () => {
    const saved = moveItem([], G400[0], { x: 100 }).map((i) => ({ ...i, revision: 4 }));
    for (const id of G400) expect(resetItem(saved, id)).toEqual([]);
    expect(layoutDiff(saved, []).removed).toHaveLength(3);
    expect(saved).toHaveLength(3); // never changed in place
  });
  it("one removed: only that one goes, it follows unseen and comes back in its place", () => {
    const gone = removeItem([], FM);
    expect(gone.map((i) => [i.modelId, i.hidden])).toEqual([[FM, true]]);
    const moved = moveItem(gone, PM, { x: 100, z: -60, rotY: 45 });
    expect(layoutMachines(moved).some((m) => m.id === FM)).toBe(false);
    rigid([], moved, [PM, FM]);
    const back = resetItem(moved, FM);
    expect(at(back, FM).hidden).toBe(false);
    rigid([], back, [PM, FM]);
    const home = resetItem(moved, PM);
    expect(home).toMatchObject([{ modelId: FM, hidden: true }]);
    rigid([], home, [PM, FM]);
    expect(resetItem(gone, FM)).toEqual([]);
    expect(layoutDiff(moved.map((i) => ({ ...i, revision: 7 })), home).items).toMatchObject([{ modelId: FM, revision: 7 }]);
  });
  it("a copy is the one machine, SAVE sends every member", () => {
    const file = layoutMachines([]).find((m) => m.id === PM)!.file;
    expect(copyOf([], PM, file)).toHaveLength(1);
    expect(layoutDiff([], moveItem([], PM, { x: 100 })).items.map((i) => i.modelId).sort()).toEqual([FM, PM].sort());
    expect(editItem([], PM, { x: 1 })).toHaveLength(1);
  });
});
