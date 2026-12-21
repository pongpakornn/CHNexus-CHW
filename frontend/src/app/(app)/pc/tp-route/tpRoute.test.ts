import { describe, expect, it } from "vitest";
import { checkRoute, fmtSec, loopSec, moveItem, posAt, renumber, routeLength, snapTo, type TpInput } from "./tpRoute";

// square 10 m x 10 m, closed loop = 40 m
const sq = [
  { x: 0, z: 0, dwellSec: 10 },
  { x: 10, z: 0, dwellSec: 0 },
  { x: 10, z: 10, dwellSec: null },
  { x: 0, z: 10 },
];

describe("tpRoute", () => {
  it("loop length closes back to stop 1", () => {
    expect(routeLength(sq)).toBe(40);
    expect(routeLength([{ x: 0, z: 0 }, { x: 3, z: 4 }])).toBe(10); // there and back
    expect(routeLength([{ x: 1, z: 1 }])).toBe(0);
  });
  it("loop time = drive + dwell", () => {
    expect(loopSec(sq, 2)).toBe(30);
    expect(loopSec(sq.slice(0, 1), 2)).toBe(0);
  });
  it("vehicle waits, drives, faces the way it goes, loops", () => {
    expect(posAt(sq, 2, 5)).toMatchObject({ x: 0, z: 0, at: 0 });
    const p = posAt(sq, 2, 12.5); // 2.5 s after leaving stop 1 at 2 m/s
    expect(p).toMatchObject({ x: 5, z: 0, at: -1 });
    expect(p.yaw).toBeCloseTo(Math.PI / 2);
    expect(posAt(sq, 2, 30 + 12.5)).toMatchObject({ x: 5, z: 0 });
    expect(posAt(sq, 2, 27.5)).toMatchObject({ x: 0, z: 5 }); // last leg back to 1
  });
  it("moves and renumbers", () => {
    const l = [{ seq: 1 }, { seq: 2 }, { seq: 3 }];
    expect(renumber(moveItem(l, 2, 0))).toEqual([{ seq: 1 }, { seq: 2 }, { seq: 3 }]);
    expect(moveItem(l, 2, 0)[0]).toBe(l[2]);
    expect(moveItem(l, 0, 5)).toBe(l);
  });
  it("snaps to the nearest point in reach", () => {
    const c = [
      { key: "A/P1", zone: "A", name: "P1", x: 0, z: 0 },
      { key: "A/P2", zone: "A", name: "P2", x: 2, z: 0 },
    ];
    expect(snapTo({ x: 1.5, z: 0 }, c)?.key).toBe("A/P2");
    expect(snapTo({ x: 9, z: 9 }, c)).toBeNull();
  });
  it("checks the same rules as the API", () => {
    const ok: TpInput = { routeName: "R1", vehicle: "TUGGER1", color: "#2563eb", cycleMin: 30, note: null, isActive: true, stops: [
      { seq: 1, stopName: "A", x: 0, z: 0, mapPoint: null, dwellSec: 30 },
      { seq: 2, stopName: "B", x: 5, z: 0, mapPoint: null, dwellSec: null },
    ] };
    expect(checkRoute(ok)).toBeNull();
    expect(checkRoute({ ...ok, routeName: " " })).toMatch(/ชื่อ ROUTE/);
    expect(checkRoute({ ...ok, stops: ok.stops.slice(0, 1) })).toMatch(/2-60/);
    expect(checkRoute({ ...ok, cycleMin: 0 })).toMatch(/CYCLE/);
    expect(checkRoute({ ...ok, stops: [ok.stops[0], { ...ok.stops[1], x: 999 }] })).toMatch(/นอกพื้นที่/);
    expect(fmtSec(65)).toBe("1:05 MIN");
  });
});
