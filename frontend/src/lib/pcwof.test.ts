import { describe, expect, it } from "vitest";
import { currentStep, daysIn, editableStatus, parseQty, pctOf, rowTotal, wofHref, wofTokenOf, manualDays } from "./pcwof";

describe("pcwof helpers", () => {
  it("wof token: seq optional, link keeps seq only for W/O #2+", () => {
    expect(wofTokenOf("hi [[WOF:12]]")).toEqual({ text: "hi", id: 12, month: undefined, seq: undefined });
    expect(wofTokenOf("[[WOF:12:2026-11]]")?.seq).toBeUndefined();
    const t = wofTokenOf("x [[WOF:12:2026-11:3]]");
    expect(t).toMatchObject({ id: 12, month: "2026-11", seq: 3 });
    expect(wofHref(12, "2026-11", 3)).toBe("/pc/wof/12?month=2026-11&seq=3");
    expect(wofHref(12, "2026-11", 1)).toBe("/pc/wof/12?month=2026-11");
    expect(wofHref(12)).toBe("/pc/wof/12");
  });
  it("manualDays", () => {
    expect(manualDays({ manual: { "5": { ST: [3] } } }, 5, "ST")).toEqual([3]);
    expect(manualDays({ manual: {} }, 5, "ST")).toEqual([]);
  });
  it("row total sums days, blank = 0", () => {
    expect(rowTotal({ DEL: { "1": 10, "2": 5.5 } }, "DEL")).toBe(15.5);
    expect(rowTotal({}, "DEL")).toBe(0);
  });
  it("parseQty", () => {
    expect(parseQty("")).toBeNull();
    expect(parseQty("1,200")).toBe(1200);
    expect(parseQty("-1")).toBeUndefined();
    expect(parseQty("x")).toBeUndefined();
  });
  it("days in month / status / current step / pct", () => {
    expect(daysIn("2024-02")).toBe(29);
    expect(editableStatus("DRAFT")).toBe(true);
    expect(editableStatus("SENT")).toBe(false);
    const a = (n: number, st: string) => ({ stepNo: n, title: "", users: [], status: st, signedBy: st === "SIGNED" ? { userId: "x", name: "x" } : null, signedAt: null });
    expect(currentStep([a(2, "PENDING"), a(1, "SIGNED")])?.stepNo).toBe(2);
    expect(currentStep([a(1, "SIGNED")])).toBeNull();
    expect(currentStep([a(1, "PREVIEW")])).toBeNull();
    expect(pctOf(1, 3)).toBe(33.3);
    expect(pctOf(1, 0)).toBe(0);
  });
});
