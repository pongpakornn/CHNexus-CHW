import { describe, expect, it } from "vitest";
import { daysOfMonth, filterCards, filterRows, isWeekend, parseCell, totalOf, withCell, type LgRow } from "./logistics";

const r = (itemId: number, partNo: string): LgRow => ({ itemId, partId: itemId, partNo, partName: "", partCode: "", partA: "", partB: "", packSize: null, imageUrl: null, po: "", order: null, sortNo: itemId, matched: true, plan: {}, actl: {}, bal: {}, stock: {} });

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
  it("typed cell: blank clears, PLAN/ACTL reject negatives, BAL/STOCK allow them, junk rejected", () => {
    expect(parseCell("plan", " ")).toBeNull();
    expect(parseCell("plan", "1,200.456")).toBe(1200.46);
    expect(parseCell("actl", "-1")).toBeUndefined();
    expect(parseCell("bal", "-1")).toBe(-1);
    expect(parseCell("stock", "abc")).toBeUndefined();
  });
  it("search words are ANDed", () => {
    expect(filterCards([{ customer: "C01", name: "Honda Auto", parts: 1, plan: 0, actl: 0, updatedAt: null }], "honda c0")).toHaveLength(1);
    expect(filterCards([{ customer: "C01", name: "Honda Auto", parts: 1, plan: 0, actl: 0, updatedAt: null }], "honda zzz")).toHaveLength(0);
    expect(filterRows([r(1, "AB-1"), r(2, "XY-2")], "xy")).toHaveLength(1);
  });
  it("withCell changes one row only and clearing removes the day", () => {
    const rows = [r(1, "A"), r(2, "B")];
    const a = withCell(rows, 1, "plan", 3, 5);
    expect(a[0].plan).toEqual({ "3": 5 });
    expect(a[1]).toBe(rows[1]);
    expect(withCell(a, 1, "plan", 3, null)[0].plan).toEqual({});
  });
});
