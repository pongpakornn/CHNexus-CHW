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

import { dashFilter, shiftText } from "./oee";
describe("dashboard shift filter", () => {
  it("no params = NOW (server resolves), dates alone = all shifts, shift keeps dates", () => {
    expect(dashFilter({}, "2026-12-17")).toMatchObject({ now: true, query: { shift: "now" } });
    expect(dashFilter({ from: "2026-12-01", to: "2026-12-02" }, "x")).toMatchObject({ now: false, shift: "all", query: { from: "2026-12-01", to: "2026-12-02", shift: "all" } });
    expect(dashFilter({ from: "2026-12-01", to: "2026-12-01", shift: "night" }, "x").query.shift).toBe("night");
    expect(dashFilter({ shift: "bad" }, "2026-12-17").now).toBe(true);
  });
  it("labels shifts with their hours", () => {
    const sh = [{ code: "day" as const, name: "DAY", start: "08:00", end: "20:00" }];
    expect(shiftText("day", sh)).toBe("DAY 08:00-20:00");
    expect(shiftText("all", sh)).toBe("ALL SHIFTS");
  });
});
