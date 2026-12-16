import { describe, expect, it } from "vitest";
import { countReasons, isOffline, reasonBadges, reasonKey } from "./oee";

const stop = { state: "STOP" as const, reason: { code: 1, name: "BREAK DOWN" }, noJob: false };

describe("offline machines", () => {
  it("isOffline reads both flags", () => {
    expect(isOffline({ offline: true })).toBe(true);
    expect(isOffline({ fis: { offline: true } })).toBe(true);
    expect(isOffline({})).toBe(false);
  });
  it("shows one red DISCONNECT badge instead of the stop reason / unknown", () => {
    const b = reasonBadges({ ...stop, offline: true });
    expect(b).toEqual([{ label: "DISCONNECT", color: "#ff0310", ink: "#fff" }]);
    expect(reasonBadges({ state: "IDLE", reason: null, offline: true })[0].label).toBe("DISCONNECT");
  });
  it("counts offline as its own reason", () => {
    expect(reasonKey({ ...stop, offline: true })).toBe("offline");
    const c = countReasons([{ ...stop, offline: true }, { ...stop, offline: true }, stop]);
    expect(c.find((x) => x.key === "offline")?.count).toBe(2);
  });
});
