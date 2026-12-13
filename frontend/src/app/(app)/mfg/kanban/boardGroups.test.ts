import { describe, expect, it } from "vitest";
import { addDays, ppIndex, ppName, setupOrder, weekCol, weekDays, weekStart } from "./boardGroups";

describe("ppIndex / ppName", () => {
  it("maps the 7 PRODUCTION PLAN departments in order", () => {
    expect(["PRESS1", "PRESS2", "ASSEMBLY", "PIPEPART", "PIPEASSY", "PAINTPART", "QC"].map(ppIndex)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it("DEPT-GROUP codes, dashes, spaces and case", () => {
    expect(ppIndex("PRESS1-LINE2")).toBe(0);
    expect(ppIndex("assembly-A")).toBe(2);
    expect(ppIndex("PIPE-PART")).toBe(3); // whole code without the dash
    expect(ppName("PAINT PART")).toBe("PAINT PART");
  });
  it("other zones = OTHER", () => {
    for (const z of ["STORE-MAT", "TPS", "QA", "DIE", "DELIVERY", "PRESS", ""]) expect(ppIndex(z)).toBe(-1);
    expect(ppName("STORE-FG")).toBe("OTHER");
  });
});

describe("week", () => {
  it("starts on Monday, ends on Sunday", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // Sunday
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
    expect(weekDays("2026-12-16").at(-1)).toBe("2026-12-20");
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
  });
  const days = weekDays("2026-12-14");
  it("card column: planned day, clamped, open earlier cards carry to today", () => {
    expect(weekCol({ plannedStart: "2026-12-16T08:00:00", status: "WAIT" }, days, "2026-12-15")).toBe("2026-12-16");
    expect(weekCol({ plannedStart: "2026-12-14T08:00:00", status: "WAIT" }, days, "2026-12-15")).toBe("2026-12-15");
    expect(weekCol({ plannedStart: "2026-12-14T08:00:00", status: "DONE" }, days, "2026-12-15")).toBe("2026-12-14");
    expect(weekCol({ plannedStart: "2026-12-01T08:00:00", status: "DONE" }, days, "2026-12-15")).toBe("2026-12-14");
    expect(weekCol({ plannedStart: null, status: "DONE" }, days, "2026-12-15")).toBe("2026-12-14");
  });
});

describe("setupOrder", () => {
  it("estimated finish, then planned start, then card id; missing times last", () => {
    const l = [
      { cardId: 4, estFinish: null, plannedStart: "2026-12-14T08:00:00" },
      { cardId: 3, estFinish: "2026-12-14T10:30:00", plannedStart: "2026-12-14T09:00:00" },
      { cardId: 2, estFinish: "2026-12-14T10:30:00", plannedStart: "2026-12-14T08:00:00" },
      { cardId: 1, estFinish: "2026-12-14T10:05:00", plannedStart: null },
      { cardId: 0, estFinish: null, plannedStart: null },
    ];
    expect(l.sort(setupOrder).map((x) => x.cardId)).toEqual([1, 2, 3, 4, 0]);
  });
});
