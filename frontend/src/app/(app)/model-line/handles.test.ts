import { describe, expect, it } from "vitest";
import { bandTris, dragShape, innerTris, inset, snapDeg, topEdge } from "./handles";
import { bendEdge, outline, shapeAngle, shapeBox, shapeOfBox, shapeSize, turnShape } from "./shape";
import type { XZ } from "./zoneModel";

const R = shapeOfBox({ x0: 0, x1: 10, z0: 0, z1: 4 });
const O = { x: 0, z: 0 };
const size = (t: XZ[]) => {
  let n = 0;
  for (let i = 0; i < t.length; i += 3) n += Math.abs((t[i + 1].x - t[i].x) * (t[i + 2].z - t[i].z) - (t[i + 1].z - t[i].z) * (t[i + 2].x - t[i].x)) / 2;
  return n;
};
describe("edit handles", () => {
  it("move, corner and edge go in 0.05 m steps", () => {
    expect(shapeBox(dragShape(R, { k: "move", i: 0 }, "SIZE", O, { x: 1.234, z: -0.51 }, false)!)).toEqual({ x0: 1.25, x1: 11.25, z0: -0.5, z1: 3.5 });
    expect(shapeBox(dragShape(R, { k: "corner", i: 2 }, "SIZE", O, { x: 2.02, z: 1 }, false)!)).toEqual({ x0: 0, x1: 12, z0: 0, z1: 5 });
    expect(dragShape(R, { k: "corner", i: 2 }, "SLANT", O, { x: 2, z: 1 }, false)![2]).toEqual([12, 5, 0]);
    expect(dragShape(R, { k: "edge", i: 0 }, "CURVE", O, { x: 0, z: -2 }, false)![0][2]).toBeCloseTo(2);
  });
  it("a shape that crosses itself is refused", () => {
    expect(dragShape(R, { k: "corner", i: 1 }, "SLANT", O, { x: -5, z: 9 }, false)).toBeNull();
  });
  it("turn: snaps near 15 degree steps, Shift = free", () => {
    const to = (deg: number) => ({ x: 5 + 8 * Math.cos((deg * Math.PI) / 180), z: 2 + 8 * Math.sin((deg * Math.PI) / 180) });
    const turn = (deg: number, free = false) => shapeAngle(dragShape(R, { k: "turn", i: 0 }, "SIZE", to(0), to(deg), free)!);
    expect(turn(88)).toBeCloseTo(90, 0);
    expect(turn(22)).toBeCloseTo(22, 0);
    expect(turn(88, true)).toBeCloseTo(88, 0);
    expect(snapDeg(52, false)).toBe(45);
    expect(snapDeg(52, true)).toBe(52);
  });
  it("the knob stands outside, also on a turned or inwards bent area", () => {
    expect(topEdge(R)).toEqual({ m: { x: 5, z: 0 }, n: { x: 0, z: -1 } });
    expect(topEdge(turnShape(R, 180)).n.z).toBeCloseTo(1);
    expect(topEdge(bendEdge(R, 0, { x: 5, z: 2 })).n.z).toBeCloseTo(-1);
  });
  it("triangles cover the area, the band keeps one width either way round", () => {
    for (const s of [R, turnShape(R, 30), bendEdge(R, 0, { x: 5, z: 2 })]) expect(size(innerTris(outline(s)))).toBeCloseTo(shapeSize(s), 1);
    const o = outline(R);
    expect(inset(o, 0.5)).toEqual([{ x: 0.5, z: 0.5 }, { x: 9.5, z: 0.5 }, { x: 9.5, z: 3.5 }, { x: 0.5, z: 3.5 }]);
    expect(inset([...o].reverse(), 0.5)[0]).toEqual({ x: 0.5, z: 3.5 });
    expect(size(bandTris(o, inset(o, 0.5)))).toBeCloseTo(40 - 27);
  });
});
