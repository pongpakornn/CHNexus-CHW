import { describe, expect, it } from "vitest";
import { CIMS_MENU, MFG_MENU, OEE, ROOT_MENU, allowed, findItem, menuOf, systemOf, startPage, stationOnly } from "./menu";

describe("MD LINE - System / ZONE VIEW menu items", () => {
  it("sits right after Systems in every menu that has Systems", () => {
    for (const m of [ROOT_MENU, CIMS_MENU, MFG_MENU]) expect(m.slice(0, 2).map((i) => i.href)).toEqual(["/systems", "/systems/model-line"]);
  });
  it("OEE - Real Time is a MANUFACTURING group right after Capacity & Workload (2026-12-18)", () => {
    expect(MFG_MENU.slice(2).map((m) => m.label)).toEqual(["Dashboard", "Capacity & Workload", "OEE - Real Time", "Production Planning", "Production", "Kanban"]);
    expect(OEE.menu[0].children!.map((i) => i.href)).toEqual(["/oee/dashboard", "/oee/model-line", "/oee/machine", "/oee/group"]);
    expect(menuOf(systemOf("/oee/machine")!)).toBe(MFG_MENU);
    expect(findItem("/oee/group", "")?.title).toBe("OEE • GROUP MONITOR");
    expect(allowed(MFG_MENU, { oee: true }).slice(2).map((m) => m.label)).toEqual(["OEE - Real Time"]);
  });
  it("only one of Systems / MD LINE - System and one of MODEL LINE / ZONE VIEW matches a page", () => {
    expect(findItem("/systems", "")?.title).toBe("SELECT SYSTEM");
    expect(findItem("/systems/model-line", "")?.title).toBe("SELECT SYSTEM • MD LINE");
    expect(findItem("/model-line", "")?.title).toBe("MODEL LINE • INTERACTIVE");
    expect(findItem("/model-line/zones", "?zone=A")?.title).toBe("MODEL LINE • ZONE VIEW");
    expect(findItem("/master/model-line", "")?.title).toBe("PRODUCT CONTROL • MODEL LINE (MASTER)");
  });
  it("the new open pages change neither the station-only rule nor the start page", () => {
    expect(stationOnly({ mfgWorkstation: true })).toBe(true);
    expect(startPage({ mfgWorkstation: true })).toBe("/mfg/kanban/workstation");
    expect(startPage({ oee: true })).toBe("/systems");
    expect(startPage({})).toBeNull();
  });
  it("ZONE VIEW is reachable: /model-line* has its own menu, the other model-line pages keep theirs", () => {
    expect(systemOf("/model-line")).toBe("model-line");
    expect(systemOf("/model-line/zones")).toBe("model-line");
    expect(menuOf("model-line").map((i) => i.href)).toEqual(["/systems", "/systems/model-line", "/model-line", "/model-line/zones"]);
    expect(systemOf("/master/model-line")).toBeNull();
    expect(systemOf("/oee/model-line")).toBe("mfg");
    expect(systemOf("/systems/model-line")).toBe("root");
  });
});
