import { describe, expect, it } from "vitest";
import { hitP, zoneStats, type OeeRow, type PointAgg, type Problem } from "./facts";

const pt = (p: string, z: string, fg: number, ng: number, run: number, loss: number): PointAgg => ({ p, z, fg, ng, run, loss, total: run + loss, fgH: [], lossH: [] });
const oee = (key: string, zone: string | null, v: number | null): OeeRow => ({ key, zone, a: null, p: null, q: null, oee: v, run: 0, planned: 0 });

describe("zoneStats", () => {
  it("sums points per zone, adds online-only zones, ranks best / worst point by OEE", () => {
    const s = zoneStats(
      [pt("P1", "A", 10, 1, 600, 60), pt("P2", "A", 5, 0, 300, 0), pt("X", "-", 99, 0, 0, 0)],
      [oee("A", "A", 0.5)],
      [oee("P1", "A", 0.7), oee("P2", "A", 0.3), oee("P3", "A", null)],
      { A: 2, B: 1 },
    );
    expect(s.map((x) => x.zone)).toEqual(["A", "B"]);
    expect(s[0]).toMatchObject({ fg: 15, ng: 1, run: 900, loss: 60, online: 2 });
    expect(s[0].oee?.oee).toBe(0.5);
    expect(s[0].best?.key).toBe("P1");
    expect(s[0].worst?.key).toBe("P2");
    expect(s[1]).toMatchObject({ fg: 0, online: 1, oee: null, best: null, worst: null });
  });
});

describe("hitP", () => {
  const e = { p: "P1", z: "A", h: 9, k: "NG", g: null, r: "รอยบุบ", o: 7, op: null } as Problem;
  it("uses the chart predicate and drops NG rows when a loss kind is picked", () => {
    expect(hitP(e, { zone: "A", order: 7 })).toBe(true);
    expect(hitP(e, { point: "P2" })).toBe(false);
    expect(hitP(e, { kind: "REPAIR" })).toBe(false);
    expect(hitP({ ...e, k: "REPAIR" }, { kind: "REPAIR" })).toBe(true);
  });
});
