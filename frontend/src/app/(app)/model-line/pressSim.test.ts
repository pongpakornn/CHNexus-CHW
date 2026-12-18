import { describe, expect, it } from "vitest";
import { cycleOf, hitsAt, inStroke, phaseAt, retime, rhythm, strokeAt, untilHit, untilStroke, type Clock } from "./pressSim";

describe("press simulator", () => {
  it("period = CT (sec per stroke, cavity does not stretch it), 1 s at least, 5 s without a job", () => {
    expect(cycleOf(6, null, 0)).toMatchObject({ period: 6, cav: 1 });
    expect(cycleOf(3, 4, 0)).toMatchObject({ period: 3, cav: 4 });
    expect(cycleOf(0.2, 0, 0).period).toBe(1);
    expect(cycleOf(60, 1, 0).period).toBe(60); // slow jobs count at their real pace
    expect(cycleOf(null, null, 0).period).toBe(5);
  });

  it("stroke: top, bottom once, back to the top, then waits", () => {
    const c = cycleOf(5, 1, 0);
    expect(strokeAt(c, 0)).toBe(0);
    expect(strokeAt(c, 0.44)).toBe(1);
    expect(strokeAt(c, 1.099)).toBeLessThan(0.001);
    expect(strokeAt(c, 3)).toBe(0);
    expect(inStroke(c, 0.5)).toBe(true);
    expect(inStroke(c, 3)).toBe(false);
  });

  it("counts cavity pieces per hit, at the bottom of the stroke", () => {
    const c = cycleOf(5, 2, 0); // 5 s per stroke, bottom at 0.396 s
    const pcs = (t: number) => 100 + (hitsAt(c, t) - hitsAt(c, 0)) * c.cav;
    expect(pcs(0.39)).toBe(100);
    expect(pcs(0.4)).toBe(102);
    expect(pcs(50)).toBe(120);
  });

  it("a long gap gives the same count as every frame in between", () => {
    const c = cycleOf(1.7, 1, 0.37);
    let n = hitsAt(c, 3);
    let sum = 0;
    for (let t = 3; t <= 603; t += 1 / 60) {
      const k = hitsAt(c, t);
      expect(k - n === 0 || k - n === 1).toBe(true);
      sum += k - n;
      n = k;
    }
    expect(sum).toBe(hitsAt(c, 603) - hitsAt(c, 3));
  });

  it("wake-up times land on the next stroke / hit", () => {
    const c = cycleOf(4, 1, 0.3);
    for (const t of [0, 1.1, 2.9, 7.77]) {
      expect(inStroke(c, t + untilStroke(c, t) + 0.01)).toBe(true);
      expect(hitsAt(c, t + untilHit(c, t) + 0.001)).toBe(hitsAt(c, t) + 1);
    }
  });
});

describe("clock of a line", () => {
  it.each([true, false])("one cycle per period, never back, never a jump (soft %s)", (soft) => {
    const [period, move] = rhythm(8, 20, !soft);
    const c: Clock = { period, move, off: 0, soft };
    expect(phaseAt(c, 60) - phaseAt(c, 0)).toBeCloseTo(3, 6);
    for (let t = 0; t < 60; t += 0.01) {
      const d = phaseAt(c, t + 0.01) - phaseAt(c, t);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThan(0.003);
    }
  });
  it("another cycle time goes on from the same place", () => {
    for (const soft of [true, false])
      for (let t = 0.3; t < 70; t += 1.7) {
        let c: Clock = { period: 9, move: 9, off: 4, soft };
        for (const pace of [30, 5, 14, 60]) {
          const n = retime(c, t, ...rhythm(9, pace, !soft));
          expect(phaseAt(n, t)).toBeCloseTo(phaseAt(c, t), 5);
          c = n;
        }
      }
  });
  it("arms are not hurried beyond reason, slow jobs wait", () => {
    expect(rhythm(8, 0, false)).toEqual([8, 8]);
    expect(rhythm(8, 2, false)).toEqual([4.8, 4.8]);
    expect(rhythm(8, 3, false, true)).toEqual([3, 3]); // OEE live: exactly the real CT, not held back to 0.6 x own
    expect(rhythm(8, 0.4, false, true)[0]).toBe(1);
    expect(rhythm(8, 30, false)).toEqual([30, 12]);
    expect(rhythm(3, 0.4, true)).toEqual([0.8, 0.8]);
    expect(rhythm(3, 7, true)).toEqual([7, 3]);
  });
});
