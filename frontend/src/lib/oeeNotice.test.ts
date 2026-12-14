import { describe, expect, it } from "vitest";
import { OEE_SENDER, OEE_TOKEN, isOeeSender, oeeHref, oeeParts, oeeToast } from "./oeeNotice";

describe("oee chat tokens", () => {
  it("one button per machine, text before it", () => {
    const p = oeeParts("⚙️ OEE 2 รายการ\n🔴 BREAK DOWN · P1\n[[OEE:m:21-3]]\n⏱ หยุดนาน 35 นาที · P2\n[[OEE:m:21-4]]");
    expect(p.map((x) => x.href)).toEqual(["/oee/machine?m=21-3", "/oee/machine?m=21-4"]);
    expect(p[0].text).toBe("⚙️ OEE 2 รายการ\n🔴 BREAK DOWN · P1");
  });

  it("release / dash open the dashboard, trailing text kept", () => {
    expect(oeeHref("release", "2026-12-13.2")).toBe("/oee/dashboard");
    const p = oeeParts("🆕 OEE\n[[OEE:release:2026-12-13.2]]\nend");
    expect(p).toHaveLength(2);
    expect(p[1]).toEqual({ text: "end", href: null, label: "" });
  });

  it("toast: no tokens, click = first button; plain chat is not OEE", () => {
    expect(oeeToast("a\n[[OEE:m:1-2]]\nb\n[[OEE:dash]]")).toEqual({ text: "a\nb", href: "/oee/machine?m=1-2" });
    expect(oeeToast("hello")).toBeNull();
    expect(OEE_TOKEN.test("X[ [OEE:m:9-9]]")).toBe(false); // escaped machine names never become buttons
  });

  it("only OEE (and the older SYSTEM) senders make OEE cards", () => {
    expect(OEE_SENDER).toBe("OEE");
    expect(isOeeSender("OEE")).toBe(true);
    expect(isOeeSender("SYSTEM")).toBe(true); // history sent before the rename
    expect(isOeeSender("U001")).toBe(false);
  });
});
