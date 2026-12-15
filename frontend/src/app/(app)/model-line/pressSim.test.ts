import { describe, expect, it } from "vitest";
import { cycleOf, hitsAt, inStroke, strokeAt, untilHit, untilStroke } from "./pressSim";

describe("press simulator", () => {
  it("period = CT x cavity, 0.3 s at least, 5 s without a job", () => {
    expect(cycleOf(6, null, 0)).toMatchObject({ period: 6, cav: 1 });
    expect(cycleOf(3, 4, 0)).toMatchObject({ period: 12, cav: 4 });
    expect(cycleOf(0.2, 0, 0).period).toBe(0.3);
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
    const c = cycleOf(2.5, 2, 0); // 5 s, bottom at 0.396 s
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
