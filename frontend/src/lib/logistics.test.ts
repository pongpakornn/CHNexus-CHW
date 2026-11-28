import { describe, expect, it } from "vitest";
import { daysOfMonth, groupRows, isWeekend, totalOf, type LgRow } from "./logistics";

const r = (customer: string, partNo: string, sortNo: number): LgRow => ({ customer, partNo, po: "", order: null, sortNo, plan: {}, actl: {}, bal: {}, stock: {} });

describe("logistics helpers", () => {
  it("day columns follow the month length", () => {
    expect(daysOfMonth("2024-02")).toHaveLength(29);
    expect(daysOfMonth("2026-11")).toHaveLength(30);
    expect(daysOfMonth("2026-12")).toHaveLength(31);
  });
  it("weekend flag", () => {
    expect(isWeekend("2026-11", 28)).toBe(true); // Saturday
    expect(isWeekend("2026-11", 27)).toBe(false);
  });
  it("totals: sum for PLAN/ACTL, last day for BAL/STOCK, blank = 0", () => {
    expect(totalOf("plan", { "1": 10, "3": 5.5 })).toBe(15.5);
    expect(totalOf("bal", { "1": 10, "3": -4 })).toBe(-4);
    expect(totalOf("stock", {})).toBe(0);
  });
  it("group by customer, filter, sort parts", () => {
    const rows = [r("B", "X2", 2), r("A", "Y1", 1), r("B", "X1", 1)];
    expect(groupRows(rows, "", "").map((g) => g.name)).toEqual(["A", "B"]);
    expect(groupRows(rows, "", "")[1].parts.map((p) => p.partNo)).toEqual(["X1", "X2"]);
    expect(groupRows(rows, "B", "x2")).toHaveLength(1);
    expect(groupRows(rows, "", "zzz")).toHaveLength(0);
  });
});
