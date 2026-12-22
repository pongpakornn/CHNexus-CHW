import { describe, expect, it } from "vitest";
import { qrText } from "./qrText";

const p = { palletCode: "P-0001", palletType: "A", customer: "CUS" };

describe("qrText", () => {
  it("writes the code, or code;type;customer for FULL", () => {
    expect(qrText(p, "CODE")).toBe("P-0001");
    expect(qrText(p, "FULL")).toBe("P-0001;A;CUS");
  });
  it("writes only the code when type or customer has Thai letters", () => {
    expect(qrText({ ...p, palletType: "ไม้" }, "FULL")).toBe("P-0001");
    expect(qrText({ ...p, customer: "ลูกค้า" }, "FULL")).toBe("P-0001");
  });
});
