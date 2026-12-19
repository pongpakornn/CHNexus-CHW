import { describe, expect, it } from "vitest";
import { accuracyResult, evaOf, groupByCustomer, isLate, prepSymbol, stagePct, spttPct, worstSymbol } from "./npi";

const today = new Date("2026-12-18T10:00:00");

describe("npi helpers", () => {
  it("stage % counts ACCEPTED only", () => {
    const t = [
      { stage: 1, status: "ACCEPTED" }, { stage: 1, status: "SUBMITTED" },
      { stage: 1, status: "ACCEPTED" }, { stage: 1, status: "NOT_STARTED" }, { stage: 2, status: "ACCEPTED" },
    ] as const;
    expect(stagePct([...t], 1)).toBe(50);
    expect(stagePct([...t], 3)).toBe(0);
    expect(spttPct([...t])).toBe(60);
  });
  it("EVA", () => {
    expect(evaOf("ACCEPTED")).toBe("GREEN");
    expect(evaOf("REJECTED")).toBe("RED");
    expect(evaOf("SUBMITTED")).toBe("NONE");
  });
  it("late uses reviseDate over finishDate and ignores ACCEPTED", () => {
    expect(isLate({ status: "IN_PROGRESS", finishDate: "2026-12-17", reviseDate: null }, today)).toBe(true);
    expect(isLate({ status: "IN_PROGRESS", finishDate: "2026-12-17", reviseDate: "2026-12-20" }, today)).toBe(false);
    expect(isLate({ status: "ACCEPTED", finishDate: "2026-01-01", reviseDate: null }, today)).toBe(false);
    expect(isLate({ status: "IN_PROGRESS", finishDate: "2026-12-18", reviseDate: null }, today)).toBe(false);
    expect(isLate({ status: "IN_PROGRESS", finishDate: null, reviseDate: null }, today)).toBe(false);
  });
  it("prep symbol", () => {
    const b = { planFinish: null, actualFinish: null, result: null, progress: 0 as const };
    expect(prepSymbol(b, 7, today)).toBe("NOT_STARTED");
    expect(prepSymbol({ ...b, progress: 25 }, 7, today)).toBe("ON_TIME");
    expect(prepSymbol({ ...b, planFinish: "2026-12-17" }, 7, today)).toBe("DELAY");
    expect(prepSymbol({ ...b, planFinish: "2026-12-25" }, 7, today)).toBe("AT_RISK");
    expect(prepSymbol({ ...b, planFinish: "2026-12-26", progress: 50 }, 7, today)).toBe("ON_TIME");
    expect(prepSymbol({ ...b, planFinish: "2026-12-01", actualFinish: "2026-12-10" }, 7, today)).toBe("COMPLETED");
  });
  it("worst symbol + accuracy + grouping", () => {
    expect(worstSymbol(["COMPLETED", "ON_TIME", "DELAY"])).toBe("DELAY");
    expect(worstSymbol([])).toBe("NOT_STARTED");
    expect(accuracyResult({ actualPct: null, targetPct: 90 })).toBe("WAITING");
    expect(accuracyResult({ actualPct: 90, targetPct: 90 })).toBe("PASS");
    expect(accuracyResult({ actualPct: 89.9, targetPct: 90 })).toBe("NG");
    const g = groupByCustomer([{ customerCode: "B", customerName: "b" }, { customerCode: "A", customerName: "a" }, { customerCode: "B", customerName: "b" }]);
    expect(g.map(x => [x.code, x.rows.length])).toEqual([["A", 1], ["B", 2]]);
  });
});
