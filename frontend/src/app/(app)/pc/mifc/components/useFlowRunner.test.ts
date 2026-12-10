// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// Guard against the regression where the loop restart timer was cleared by the
// effect cleanup (loop got stuck after the first cycle).
describe("useFlowRunner source", () => {
  it("schedules the loop restart inside the end-of-cycle branch", () => {
    const src = readFileSync(path.resolve(__dirname, "useFlowRunner.ts"), "utf8");
    const endBranch = src.slice(src.indexOf("if (index >= groups.length) {"), src.indexOf("const dur = groupDuration"));
    expect(endBranch).toContain("setCycle((c) => c + 1)");
    expect(endBranch).toContain("loopDelayMs");
  });
});
