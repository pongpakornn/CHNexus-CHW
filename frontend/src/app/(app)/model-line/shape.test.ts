import { describe, expect, it } from "vitest";
import { bendEdge, cornerTo, inShape, moveShape, packShape, shapeAngle, shapeBox, shapeCrosses, shapeInside, shapeOfBox, shapeSize, sizeShape, turnShape } from "./shape";

const B = { x0: 0, x1: 10, z0: 0, z1: 4 };
const R = shapeOfBox(B);
describe("zone shape", () => {
  it("a plain rectangle is saved without a shape, also after four quarter turns", () => {
    expect(packShape(R)).toEqual({ ...B, shape: null });
    expect(packShape(turnShape(turnShape(R, 90), -90)).shape).toBeNull();
    expect(packShape(turnShape(R, 90))).toEqual({ x0: 3, x1: 7, z0: -3, z1: 7, shape: null });
  });
  it("turn and slant", () => {
    const t = turnShape(R, 30);
    expect(shapeAngle(t)).toBeCloseTo(30, 0);
    expect(shapeSize(t)).toBeCloseTo(40, 0);
    expect(packShape(t).shape).not.toBeNull();
    const s = cornerTo(R, 1, { x: 14, z: -2 });
    expect(shapeBox(s)).toEqual({ x0: 0, x1: 14, z0: -2, z1: 4 });
    expect(inShape({ x: 12, z: -0.5 }, s)).toBe(true);
    expect(shapeCrosses(s)).toBe(false);
    expect(shapeCrosses(cornerTo(R, 1, { x: 5, z: 9 }))).toBe(true);
  });
  it("bend: outwards, snaps straight, keeps its bend when moved, sized and turned", () => {
    const b = bendEdge(R, 0, { x: 5, z: -3 });
    expect(shapeBox(b).z0).toBeCloseTo(-3);
    expect(inShape({ x: 5, z: -2 }, b)).toBe(true);
    expect(inShape({ x: 0.2, z: -2 }, b)).toBe(false);
    expect(bendEdge(b, 0, { x: 5, z: 0.1 })).toEqual(R);
    expect(moveShape(b, 1, 1)[0]).toEqual([1, 1, b[0][2]]);
    expect(Math.abs(turnShape(b, 45)[0][2])).toBeCloseTo(3, 1);
    expect(Math.abs(sizeShape(b, 2, { x: 10, z: 8 })[0][2])).toBeCloseTo(6, 1);
  });
  it("size keeps the opposite corner and the direction", () => {
    expect(shapeBox(sizeShape(R, 2, { x: 20, z: 6 }))).toEqual({ x0: 0, x1: 20, z0: 0, z1: 6 });
    expect(shapeBox(sizeShape(R, 2, { x: -5, z: 6 })).x1).toBeCloseTo(0.5);
    const t = turnShape(R, 30);
    const s = sizeShape(t, 2, { x: t[2][0] + 3, z: t[2][1] });
    expect(shapeAngle(s)).toBeCloseTo(30, 0);
    expect(s[0][0]).toBeCloseTo(t[0][0], 1);
  });
  it("inside another shape", () => {
    expect(shapeInside(shapeOfBox({ x0: 1, x1: 9, z0: 0, z1: 3 }), R)).toBe(true);
    expect(shapeInside(turnShape(R, 20), R)).toBe(false);
    expect(shapeInside(shapeOfBox({ x0: 1, x1: 9, z0: -0.04, z1: 3 }), R)).toBe(true);
  });
});
