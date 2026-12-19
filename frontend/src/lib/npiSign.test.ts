import { describe, expect, it } from "vitest";
import { npiTokenOf } from "./npiSign";

describe("npiTokenOf", () => {
  it("splits text and task id", () => {
    expect(npiTokenOf("✍ NPI รออนุมัติ\nREV 2\n[[NPISIGN:42]]")).toEqual({ text: "✍ NPI รออนุมัติ\nREV 2", id: 42 });
  });
  it("returns null without a token or for other tokens", () => {
    expect(npiTokenOf("hello")).toBeNull();
    expect(npiTokenOf("[[MINREPORT:5]]")).toBeNull();
    expect(npiTokenOf("[[NPISIGN:abc]]")).toBeNull();
  });
});
