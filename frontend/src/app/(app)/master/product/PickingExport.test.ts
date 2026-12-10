import { describe, expect, it } from "vitest";
import { runOf } from "./PickingExport";

// เลขรัน PICKING: PREFIX + ปี ค.ศ. 2 หลัก + "-" + ลำดับ 4 หลัก (ลำดับมาจาก Nexus.PickingRun)
describe("runOf", () => {
  it("builds PREFIX + 2-digit year + 4-digit sequence", () => {
    expect(runOf("A", 2026, 1, 0)).toBe("A26-0001");
    expect(runOf("A", 2026, 1, 49)).toBe("A26-0050");
    expect(runOf("AB", 2027, 420, 0)).toBe("AB27-0420");
  });

  it("allows an empty prefix", () => {
    expect(runOf("", 2026, 7, 0)).toBe("26-0007");
  });

  it("keeps growing past 4 digits instead of wrapping back to 0001", () => {
    expect(runOf("A", 2026, 9999, 0)).toBe("A26-9999");
    expect(runOf("A", 2026, 9999, 1)).toBe("A26-10000");
  });
});
