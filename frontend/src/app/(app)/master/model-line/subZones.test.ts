import { expect, test } from "vitest";
import { areaShape, bendEdge, cornerTo, moveShape, shapeBox, shapeOfBox, turnShape } from "../../model-line/shape";
import type { Area } from "../../model-line/zoneModel";
import { clipToAreas, fitShape, holderOf, nextSubName, NO_SHAPE, placeArea, shapeProblem, subProblem } from "./subZones";

const box = (x0: number, x1: number, z0: number, z1: number, name?: string): Area => ({ stationId: null, x0, x1, z0, z1, name });

test("sub zone: clipped to the own area it covers most, free name, problems before SAVE", () => {
  const own = [box(0, 10, 0, 10), box(10, 30, 0, 10)];
  const rack = box(1, 3, 1, 3, "RACK A");
  expect(clipToAreas({ x0: 8, x1: 18, z0: -5, z1: 5 }, own)).toEqual({ x0: 10, x1: 18, z0: 0, z1: 5 });
  expect(clipToAreas({ x0: 40, x1: 50, z0: 0, z1: 5 }, own)).toBeNull();
  expect(clipToAreas({ x0: 1, x1: 2, z0: 1, z1: 2 }, [rack])).toBeNull(); // a sub zone holds no other one
  expect(nextSubName([...own, box(1, 2, 1, 2, "sub 1"), box(1, 2, 1, 2, "SUB 3")])).toBe("SUB 2");

  expect(subProblem(rack, [...own, rack])).toBeNull();
  expect(subProblem(rack, [...own, rack, box(5, 6, 5, 6, " rack a ")])).toContain("ซ้ำ");
  expect(subProblem(rack, [own[1], rack])).toContain("นอกพื้นที่");
  const blank = { ...rack, name: " " };
  expect(subProblem(blank, [...own, blank])).toContain("ตั้งชื่อ");
});

test("shapes: a sub zone must lie inside the slanted area, not only inside the rectangle around it", () => {
  const turned = placeArea([box(0, 10, 0, 10)], 0, turnShape(shapeOfBox(box(0, 10, 0, 10)), 45));
  expect(turned[0].shape).not.toBeNull();
  expect(holderOf(box(4, 6, 4, 6), turned)).toBe(turned[0]);
  const corner = box(-1.5, 1, -1.5, 1, "RACK A");
  expect(clipToAreas(corner, turned)).not.toBeNull();
  expect(subProblem(corner, [...turned, corner])).toContain("นอกพื้นที่");
});

test("placeArea: moving a zone area takes its sub zones along, resizing it or moving a sub zone does not", () => {
  const list = [box(0, 10, 0, 10), box(20, 30, 0, 10), box(1, 3, 1, 3, "A"), box(21, 22, 1, 2, "B")];
  const moved = placeArea(list, 0, moveShape(areaShape(list[0]), 5, -2));
  expect(moved[0]).toMatchObject({ x0: 5, x1: 15, z0: -2, z1: 8, shape: null });
  expect(moved[2]).toMatchObject({ x0: 6, x1: 8, z0: -1, z1: 1, name: "A" });
  expect(moved[3]).toBe(list[3]);
  const sized = placeArea(list, 0, shapeOfBox(box(2, 10, 0, 10)));
  expect(sized[2]).toBe(list[2]);
  expect(subProblem(sized[2], sized)).toContain("นอกพื้นที่");
  expect(placeArea(list, 2, moveShape(areaShape(list[2]), 1, 0))[0]).toBe(list[0]);
});

test("shapeProblem: outside its area, crossing edges, no DB column", () => {
  const list = [box(0, 10, 0, 10), box(1, 3, 1, 3, "A")];
  const [own, sub] = list.map(areaShape);
  expect(shapeProblem(list, 1, moveShape(sub, 2, 2), true)).toBeNull();
  expect(shapeProblem(list, 1, moveShape(sub, 9, 0), true)).toContain("ภายในพื้นที่");
  expect(shapeProblem(list, 0, turnShape(own, 30), true)).toBeNull();
  expect(shapeProblem(list, 0, turnShape(own, 30), false)).toBe(NO_SHAPE);
  expect(shapeProblem(list, 0, cornerTo(own, 1, { x: 5, z: 30 }), true)).toContain("ตัดกัน");
  expect(shapeProblem(list, 0, moveShape(own, 900, 0), false)).toContain("นอกผัง");
});

test("fitShape: typed edges stretch the shape to that rectangle, also a slanted or bent one", () => {
  const to = { x0: 5, x1: 25, z0: 1, z1: 9 };
  const r = shapeOfBox(box(0, 10, 0, 10));
  expect(fitShape(r, to)).toEqual(shapeOfBox(to));
  for (const s of [turnShape(r, 30), bendEdge(r, 0, { x: 5, z: -3 }), turnShape(bendEdge(r, 1, { x: 13, z: 5 }), 20)]) {
    const b = shapeBox(fitShape(s, to));
    for (const k of ["x0", "x1", "z0", "z1"] as const) expect(Math.abs(b[k] - to[k])).toBeLessThan(0.06);
  }
});
