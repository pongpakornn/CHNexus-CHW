import { describe, expect, it } from "vitest";
import { box, deckRects, lineStyle, meshOf, mezzanine, risers, type Solid, stairHole, stairs, TREAD } from "./structures";

const area = (rs: { x0: number; z0: number; x1: number; z1: number }[]) => rs.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
const overlap = (a: { x0: number; z0: number; x1: number; z1: number }, b: typeof a) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
const tris = (s: Solid[]) => meshOf(s).idx.length / 3;

describe("deck around holes", () => {
  it("covers the deck minus the holes exactly, no overlaps", () => {
    const holes = [{ x0: -1, z0: -1, x1: 1, z1: 2 }, { x0: 4, z0: -3, x1: 5, z1: -2 }, { x0: 3, z0: 2.5, x1: 7, z1: 4 }]; // inside, at a corner, past an edge
    const rs = deckRects(10, 6, holes);
    expect(area(rs)).toBeCloseTo(60 - 6 - 1 - 2 * 0.5, 9);
    for (const r of rs) for (const h of holes) expect(overlap(r, h)).toBeCloseTo(0, 9);
    rs.forEach((a, i) => rs.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBeCloseTo(0, 9)));
  });
  it("a zero-depth opening on the edge leaves the deck whole but takes the railing out", () => {
    const hole = { x0: -0.5, z0: 3, x1: 0.5, z1: 3 };
    expect(area(deckRects(10, 6, [hole]))).toBeCloseTo(60, 9);
    const rails = (s: Solid[]) => s.filter((q) => q.c === "#f08a24").length;
    expect(rails(mezzanine({ w: 10, d: 6, h: 3, color: "#888888" }, [hole]))).toBeGreaterThan(rails(mezzanine({ w: 10, d: 6, h: 3, color: "#888888" }, [])));
  });
  it("10 x 6 with a stair hole stays under 3k triangles", () => {
    expect(tris(mezzanine({ w: 10, d: 6, h: 3, color: "#888888" }, [{ x0: 2, z0: -1, x1: 3, z1: 2, open: "z1" }]))).toBeLessThan(3000);
  });
});

describe("faces outward", () => {
  it("every triangle of a box points away from its middle", () => {
    const { pos, idx } = meshOf([box(0, 0, 0, 2, 1, 3, "#ffffff")]);
    const P = (k: number) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [P(idx[t]), P(idx[t + 1]), P(idx[t + 2])];
      const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const out = [(a[0] + b[0] + c[0]) / 3 - 1, (a[1] + b[1] + c[1]) / 3 - 0.5, (a[2] + b[2] + c[2]) / 3 - 1.5];
      expect(n[0] * out[0] + n[1] * out[1] + n[2] * out[2]).toBeGreaterThan(0);
    }
  });
});

describe("stairs", () => {
  it("rise <= 0.2: one tread per riser, the last level with the top", () => {
    expect([risers(3), risers(3.1), risers(0.5), risers(0.2)]).toEqual([15, 16, 3, 1]);
    const s = stairs({ w: 1, d: 4, h: 3 });
    const treads = s.filter((q) => q.c === TREAD);
    expect(treads).toHaveLength(15);
    expect(Math.max(...s.flatMap((q) => q.p.filter((_, k) => k % 3 === 2)))).toBeCloseTo(2, 9); // top at z = +d/2
    expect(Math.max(...treads.flatMap((q) => q.p.filter((_, k) => k % 3 === 1)))).toBeCloseTo(3, 9);
  });
});

describe("stair hole", () => {
  const mezz = { x: 10, z: 5, rotY: 0, w: 10, d: 6, h: 3 };
  it("stairs inside the deck, going up to +z: their footprint, open on z1", () => {
    expect(stairHole({ x: 10, z: 5, rotY: 0, w: 1, d: 4, h: 3 }, mezz)).toEqual({ x0: -0.5, z0: -2, x1: 0.5, z1: 2, open: "z1" });
  });
  it("stairs outside whose top meets the edge: a zero-depth opening on that edge", () => {
    const r = stairHole({ x: 10, z: 5 - 3 - 2.1, rotY: 0, w: 1, d: 4, h: 3.1 }, mezz)!;
    expect(r).toMatchObject({ z0: -3, z1: -3, open: "z1" });
    expect(r.x1 - r.x0).toBeCloseTo(1, 9);
  });
  it("turned 90°: the hole turns with it", () => {
    const r = stairHole({ x: 10, z: 5, rotY: Math.PI / 2, w: 1, d: 4, h: 3 }, mezz)!;
    expect(r.x1 - r.x0).toBeCloseTo(4, 9);
    expect(r.z1 - r.z0).toBeCloseTo(1, 9);
    expect(r.open).toBe("x1");
  });
  it("no match: wrong height, or top too far from the deck", () => {
    expect(stairHole({ x: 10, z: 5, rotY: 0, w: 1, d: 4, h: 2.5 }, mezz)).toBeNull();
    expect(stairHole({ x: 10, z: -2, rotY: 0, w: 1, d: 4, h: 3 }, mezz)).toBeNull();
  });
});

describe("line styles", () => {
  const len = (s: { x0: number; x1: number }) => s.x1 - s.x0;
  it("SOLID is one strip, width around the middle", () => {
    expect(lineStyle("SOLID", 0, 1, 5, 1, 0.1, "#ffffff")).toEqual([{ x0: 0, z0: 0.95, x1: 5, z1: 1.05, c: "#ffffff" }]);
    expect(lineStyle(null, 0, 1, 5, 1, 0.1)).toHaveLength(1);
  });
  it("DASH: 1 m dashes, 0.5 m gaps, the last one cut at the end", () => {
    const s = lineStyle("DASH", 0, 0, 4, 0, 0.1);
    expect(s.map((q) => [q.x0, q.x1])).toEqual([[0, 1], [1.5, 2.5], [3, 4]]);
    expect(lineStyle("DASH", 0, 0, 3.7, 0, 0.1).map(len).at(-1)).toBeCloseTo(0.7, 9);
  });
  it("REDWHITE 0.5 m and HAZARD 0.3 m alternate and cover the whole line", () => {
    const rw = lineStyle("REDWHITE", 0, 0, 0, 3, 0.1);
    expect(rw.map((q) => q.c)).toEqual(["#d63a32", "#f4f4f1", "#d63a32", "#f4f4f1", "#d63a32", "#f4f4f1"]);
    expect(rw.every((q) => q.z1 - q.z0 === 0.5 && q.x1 - q.x0 === 0.1)).toBe(true);
    const hz = lineStyle("HAZARD", 0, 0, 3, 0, 0.1);
    expect(hz).toHaveLength(10);
    expect(hz.reduce((s, q) => s + len(q), 0)).toBeCloseTo(3, 9);
    expect(hz[1].c).toBe("#1b1b1b");
  });
});
