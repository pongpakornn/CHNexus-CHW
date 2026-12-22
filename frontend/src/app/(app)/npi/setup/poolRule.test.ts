import { describe, expect, it } from "vitest";
import { matchesPool, norm } from "./poolRule";

const u = (position: string, division = "ฝ่ายวิศวกรรม", section = "แผนก A", department = "หน่วย 1") => ({ position, division, section, department });

describe("response pool", () => {
  it("normalizes เเ, spaces, case", () => expect(norm(" เเผนก  A ")).toBe("แผนกa"));
  it("removes only normal spaces (like backend NormThai)", () => expect(norm("a\tb")).toBe("a\tb"));
  it("no items: any org, manager/head positions only", () => {
    expect(matchesPool(u("ผู้จัดการ"), [])).toBe(true);
    expect(matchesPool(u("หัวหน้าแผนก"), [])).toBe(true);
    expect(matchesPool(u("พนักงาน"), [])).toBe(false);
  });
  it("org is OR across kinds, then AND position", () => {
    const items = [{ kind: "DIVISION" as const, value: "ฝ่าย วิศวกรรม" }, { kind: "UNIT" as const, value: "x" }];
    expect(matchesPool(u("หัวหน้า"), items)).toBe(true);
    expect(matchesPool(u("หัวหน้า", "ฝ่ายอื่น"), items)).toBe(false);
    expect(matchesPool(u("หัวหน้า", "ฝ่ายอื่น", "", "X"), items)).toBe(true);
  });
  it("POSITION items replace the default", () => {
    expect(matchesPool(u("วิศวกร"), [{ kind: "POSITION", value: "วิศวกร" }])).toBe(true);
    expect(matchesPool(u("หัวหน้า"), [{ kind: "POSITION", value: "วิศวกร" }])).toBe(false);
  });
});
