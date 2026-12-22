import { describe, expect, it } from "vitest";
import type { Task } from "@/lib/npi";
import { canApproveTask, groupSections, sendMissing } from "./helpers";

const t = (id: number, sec: string, status: Task["status"]): Task => ({ taskID: id, sectionName: sec, sortNo: id, status } as Task);

describe("sptt helpers", () => {
  it("sendMissing lists every gap", () => {
    expect(sendMissing({ startDate: "a", finishDate: "b", responseUserID: "u", progress: 100, evidenceCount: 1, examCount: 1 })).toEqual([]);
    expect(sendMissing({ startDate: null, finishDate: "b", responseUserID: "u", progress: 50, evidenceCount: 0, examCount: 0 })).toHaveLength(4);
  });
  it("no self approval", () => {
    expect(canApproveTask("U1", "U1", { responseUserID: "U2" }, "U1")).toBe(false);
    expect(canApproveTask("U2", "U1", { responseUserID: "U2" }, "U3")).toBe(true);
    expect(canApproveTask("U9", "U1", { responseUserID: "U2" }, null)).toBe(false);
  });
  it("rejected floats to top of its section", () => {
    const s = groupSections([t(1, "A", "ACCEPTED"), t(2, "A", "REJECTED"), t(3, "B", "NOT_STARTED")]);
    expect(s.map(x => x.name)).toEqual(["A", "B"]);
    expect(s[0].tasks[0].taskID).toBe(2);
    expect(s[0].done).toBe(1);
  });
});
