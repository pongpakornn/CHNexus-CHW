import { describe, expect, it } from "vitest";
import { addFloor, addItem, byCat, dragOf, editItem, EQUIP_TOOLS, fitStairs, FLOOR_FILL, FLOOR_LINE, floorFile, floorOf, FLOOR_COLORS, FLOOR_ID, FLOOR_LIMIT, floorLifts, floorSpec, floorStrips, holesOf, type Item, itemOf, layerStep, layoutDiff, layoutMachines, LINE_STYLES, MEZZANINE, newGroup, raiseOf, snapStairs, STAIRS, structFile, structOf, structSpec, TOOL_CATS, toolCat } from "./plantLayout";

// PLAN-model-line-flex4.md: toolbox groups, boxes on lanes, line styles, scale, layers, MEZZANINE + STAIRS
const put = (items: Item[], file: string, x: number, z: number, rotY = 0) => addItem(items, file, x, z, rotY);

describe("toolbox groups", () => {
  it("every equipment tool has a known group, own tools are CUSTOM, machines MACHINE", () => {
    for (const t of EQUIP_TOOLS) expect(TOOL_CATS, t.id).toContain(toolCat(t));
    expect(toolCat(EQUIP_TOOLS[0], true)).toBe("CUSTOM");
    expect(toolCat({ cat: "PRESS" })).toBe("MACHINE");
    expect(toolCat({ cat: "EQUIPMENT", kind: "pallet" })).toBe("PALLET"); // no `cat` in the row: by its kind
    expect(toolCat({ cat: "EQUIPMENT" })).toBe("OTHER");
  });
  it("filters by group and counts each", () => {
    const all = byCat(EQUIP_TOOLS, "");
    expect(all.list).toHaveLength(EQUIP_TOOLS.length);
    expect(all.counts.reduce((n, [, k]) => n + k, 0)).toBe(EQUIP_TOOLS.length);
    const box = byCat(EQUIP_TOOLS, "BOX");
    expect(box.list.length).toBe(all.counts.find(([c]) => c === "BOX")![1]);
    expect(box.list.every((t) => toolCat(t) === "BOX")).toBe(true);
    expect(byCat(EQUIP_TOOLS, "CUSTOM", new Set([EQUIP_TOOLS[0].id])).list).toEqual([EQUIP_TOOLS[0]]);
  });
});

describe("boxes on roller racks (deckAreas = lanes)", () => {
  const drop = (items: Item[], rack: string, p: { x: number; z: number; y?: number }) => dragOf(items, newGroup("EQ_Box.glb"), true)!.settle({ ...p, rotY: 0, over: rack });
  it("ROLLER RACK 1L: one box, turned along the lane, in its middle", () => {
    const r = put([], "EQ_RollerRack1L.glb", 10, 5);
    const at = drop(r.items, r.id, { x: 10.15, z: 5.2 })!;
    expect(Math.abs(at.rotY % 180)).toBe(90); // the box is 0.6 long in X: it lies along Z now
    expect(at.x).toBeCloseTo(10, 2);
    expect(at.y).toBeCloseTo(0.345, 3);
  });
  it("ROLLER RACK 2F: the lanes of the lower level are at the lower deck", () => {
    const r = put([], "EQ_RollerRack2.glb", 0, 0);
    expect(drop(r.items, r.id, { x: 0, z: 0, y: 0.4 })!.y).toBeCloseTo(0.395, 3);
    expect(drop(r.items, r.id, { x: 0, z: 0, y: 1.2 })!.y).toBeCloseTo(1.095, 3);
    expect(drop(r.items, r.id, { x: 0.64, z: 0, y: 1.2 })!.x).toBeCloseTo(0.64, 2); // the middle of the right lane
  });
});

describe("line styles", () => {
  it("a style is part of the model name, SOLID is not", () => {
    const solid = floorOf({ fileName: FLOOR_LINE, w: 6, lineStyle: "SOLID" });
    expect(floorFile(solid)).toBe("/~floor/L/6/0.1/0.1/YELLOW");
    const dash = floorOf({ fileName: FLOOR_LINE, w: 6, lineStyle: "DASH" });
    expect(floorSpec(floorFile(dash))).toEqual(dash);
    expect(floorOf({ fileName: FLOOR_LINE, lineStyle: "WAVY" }).style).toBeUndefined();
  });
  it("DASH = pieces with gaps, REDWHITE = two colours, the edge of a fill takes the style", () => {
    const strips = (lineStyle: string, fileName = FLOOR_LINE) => floorStrips(floorOf({ fileName, w: 6, d: 4, lineW: 0.1, lineStyle }));
    expect(strips("SOLID")).toHaveLength(1);
    expect(strips("DASH")).toHaveLength(4); // 1 m on, 0.5 m off
    expect(new Set(strips("REDWHITE").map((q) => q.c)).size).toBe(2);
    expect(strips("HAZARD", FLOOR_FILL).length).toBeGreaterThan(strips("SOLID", FLOOR_FILL).length);
  });
  it("is saved, and cleared with SOLID", () => {
    const a = addFloor([], FLOOR_LINE, { x: 0, z: 0, rotY: 0 }, { w: 5 });
    const b = editItem(a.items, a.id, { lineStyle: "HAZARD" });
    expect(layoutDiff(a.items, b).items[0].lineStyle).toBe("HAZARD");
    expect(editItem(b, a.id, { lineStyle: "SOLID" })[0].lineStyle).toBeNull();
  });
});

describe("scale", () => {
  it("only a tool with `scale` grows, inside 0.25..4", () => {
    const m = put([], "EQ_StopMark.glb", 0, 0);
    const big = layoutMachines(editItem(m.items, m.id, { scale: 9 })).find((q) => q.id === m.id)!;
    expect([big.sx, big.sz]).toEqual([4, 4]);
    const b = put([], "EQ_Box.glb", 0, 0);
    expect(layoutMachines(editItem(b.items, b.id, { scale: 2 })).find((q) => q.id === b.id)!.sx).toBe(1);
  });
});

describe("layers of floor paint", () => {
  const p = (id: string, x: number, hw: number, layer = 0) => ({ id, layer, x, z: 0, hw, hd: hw });
  it("by layer, then the larger one below, only what overlaps", () => {
    const r = floorLifts([p("small", 0, 1), p("big", 0, 5), p("far", 50, 1), p("top", 0, 3, 2), p("high", 0, 2, 9), p("low", 50, 3, -10)]);
    expect([r.get("big"), r.get("small"), r.get("top"), r.get("far")]).toEqual([0, 0.001, 0.002, 0]); // top (layer 2) and far need no push
    expect([r.get("high"), r.get("low")]).toEqual([0.009, -0.01]); // 1 mm a layer
  });
  it("floor.json: the floor paint of the plant is drawn without a saved layout, every item is one the API takes", () => {
    const ids = [...FLOOR_ID.keys()];
    const drawn = new Map(layoutMachines([]).map((m) => [m.id, m]));
    expect(new Set(ids).size).toBe(ids.length);
    const in_ = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;
    for (const i of FLOOR_ID.values()) {
      expect(i.modelId, i.modelId).toMatch(/^FL-[A-Za-z0-9_.-]+$/);
      expect(drawn.has(i.modelId), i.modelId).toBe(true);
      expect(in_(i.w!, FLOOR_LIMIT.size), `${i.modelId} w`).toBe(true);
      expect(i.fileName === FLOOR_LINE ? i.d == null : in_(i.d!, FLOOR_LIMIT.size), `${i.modelId} d`).toBe(true);
      expect(i.lineW == null ? i.fileName === FLOOR_FILL : in_(i.lineW, FLOOR_LIMIT.lineW), `${i.modelId} lineW`).toBe(true);
      expect(Object.keys(FLOOR_COLORS), i.modelId).toContain(i.color);
      expect(i.lineStyle == null || (LINE_STYLES as readonly string[]).includes(i.lineStyle), `${i.modelId} style`).toBe(true);
      expect(i.layer == null || (Number.isInteger(i.layer) && in_(i.layer, [-50, 50])), `${i.modelId} layer`).toBe(true);
      expect(in_(i.x, [-130, 340]) && in_(i.z, [-160, 70]), `${i.modelId} place`).toBe(true);
      const s = floorOf(i); // nothing had to be made good
      expect([s.w, s.color, s.lineW], i.modelId).toEqual([i.w, i.color, i.lineW ?? 0]);
    }
    // hundreds of plain lines share a few models
    if (ids.length) expect(new Set([...drawn.values()].filter((m) => m.file.startsWith("/~floor/L/")).map((m) => m.file)).size).toBeLessThan(80);
  });
  it("a dash of floor.json is kept on its saved row and never sent", () => {
    const s = floorOf({ fileName: FLOOR_LINE, w: 3, lineStyle: "DASH", dash: [0.2, 0.15] });
    expect(floorSpec(floorFile(s))).toEqual(s);
    expect(floorStrips(s)).toHaveLength(9);
    expect(floorStrips(s)[1]).toMatchObject({ x0: -1.15, x1: -0.95 });
    const base = [...FLOOR_ID.values()][0];
    if (!base) return;
    const moved = editItem([], base.modelId, { x: base.x + 1 });
    expect(moved[0].fileName).toBe(base.fileName);
    expect(layoutDiff([], moved).items[0]).not.toHaveProperty("dash");
    expect(layoutDiff([], moved).items[0]).not.toHaveProperty("group");
  });
  it("BRING UP / SEND DOWN go past the paint they overlap", () => {
    const a = addFloor([], FLOOR_FILL, { x: 0, z: 0, rotY: 0 }, { w: 10, d: 10 });
    const b = addFloor(a.items, FLOOR_FILL, { x: 1, z: 1, rotY: 0 }, { w: 2, d: 2 });
    const up = layerStep(b.items, a.id, 1);
    expect(itemOf(up, a.id)!.layer).toBe(1);
    expect(layerStep(up, a.id, 1)).toBe(up); // on top already
    expect(itemOf(layerStep(up, b.id, 1), b.id)!.layer).toBe(2);
    expect(itemOf(layerStep(b.items, b.id, -1), b.id)!.layer).toBe(-1);
    // the drawn height follows
    const y = (items: Item[], id: string) => layoutMachines(items).find((m) => m.id === id)!.y - 0.01; // a fill: its surface
    expect(y(b.items, a.id)).toBe(0);
    expect(y(b.items, b.id)).toBeCloseTo(0.001, 6);
    expect(y(up, a.id)).toBeGreaterThan(y(up, b.id));
  });
});

describe("MEZZANINE + STAIRS", () => {
  const deck = { x: 0, z: 0, rotY: 0, w: 6, d: 4, h: 3 };
  it("stairs near an edge snap to it: top on the edge, turned uphill to the deck, its height", () => {
    const s = snapStairs({ x: 1, z: 4.3, rotY: 180, w: 1, d: 4 }, [deck])!; // top near the +Z edge
    expect(s).toEqual({ x: 1, z: 4, rotY: 180, h: 3 });
    expect(snapStairs({ x: -5.2, z: 0.5, rotY: 90, w: 1, d: 4 }, [deck])).toEqual({ x: -5, z: 0.5, rotY: 90, h: 3 }); // -X edge
    expect(snapStairs({ x: 2.9, z: 4.1, rotY: 180, w: 1, d: 4 }, [deck])!.x).toBe(2.5); // not past the corner
    expect(snapStairs({ x: 20, z: 20, rotY: 0, w: 1, d: 4 }, [deck])).toBeNull();
    expect(snapStairs({ x: 0, z: -1, rotY: 0, w: 1, d: 2 }, [deck])).toBeNull(); // under the deck: they stay
  });
  it("the name of the model carries size, colour and holes", () => {
    const s = structOf({ fileName: MEZZANINE, w: 8, d: 5, h: 2.5, color: "BLUE" }, [[-1, 0, 1, 2.5, 3]]);
    expect(structSpec(structFile(s))).toEqual(s);
    expect(structSpec(structFile(structOf({ fileName: STAIRS, w: 99 })))).toMatchObject({ stairs: true, w: 3, d: 4, h: 3 });
  });
  it("stairs at a deck get its height, the deck a gap / hole, boxes stand on the deck", () => {
    const m = addFloor([], MEZZANINE, { x: 0, z: 0, rotY: 0 }, { w: 6, d: 4, h: 2.4 });
    const s = addFloor(m.items, STAIRS, { x: 0, z: 4, rotY: 180 }, { w: 1, d: 4, h: 3 }); // outside, top on the +Z edge
    expect(holesOf(s.items).size).toBe(0); // not as high as the deck yet
    const fit = fitStairs(s.items);
    expect(itemOf(fit, s.id)!.h).toBe(2.4);
    expect(holesOf(fit).get(m.id)).toEqual([[-0.5, 2, 0.5, 2, 2]]); // no area: a gap in the railing of the +Z edge · open = the side they walk off (-Z)
    expect(fitStairs(fit)).toBe(fit);
    const under = editItem(fit, s.id, { x: 0, z: 0, rotY: 0 }); // under the deck: a real hole
    expect(holesOf(under).get(m.id)).toEqual([[-0.5, -2, 0.5, 2, 3]]);
    expect(layoutMachines(under).find((q) => q.id === m.id)!.file).toContain("-0.5,-2,0.5,2,3");
    const box = dragOf(fit, newGroup("EQ_Box.glb"), true)!;
    expect(box.settle({ x: 1, z: 0, rotY: 0, over: m.id, y: 3 })!.y).toBeCloseTo(2.4, 3); // on the deck
    expect(box.settle({ x: 1, z: 0, rotY: 0, over: m.id, y: 0.2 })!.y).toBe(0); // on the floor under it
  });
  it("RAISE puts a covered item on what covers it", () => {
    const m = addFloor([], MEZZANINE, { x: 0, z: 0, rotY: 0 }, { w: 6, d: 4, h: 2.4 });
    const c = put(m.items, "EQ_Chair.glb", 1, 1);
    expect(raiseOf(c.items, c.id)).toBe(2.4);
    expect(raiseOf(editItem(c.items, c.id, { y: 2.4 }), c.id)).toBeNull();
    expect(raiseOf(c.items, m.id)).toBeNull(); // the chair is lower than the deck
  });
});
