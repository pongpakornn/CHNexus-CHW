import { expect, test } from "vitest";
import type { Area } from "../../model-line/zoneModel";
import { clipToAreas, nextSubName, subProblem } from "./subZones";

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
