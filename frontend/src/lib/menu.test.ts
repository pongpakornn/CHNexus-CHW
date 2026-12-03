import { describe, expect, it } from "vitest";
import { allowed, MFG_MENU, ROOT_MENU, SETUP_GROUPS, startPage, stationOnly, WORKSTATION_HREF } from "./menu";

const setupHrefs = (can: Record<string, boolean>) =>
  allowed(ROOT_MENU, can).flatMap((m) => m.children ?? []).flatMap((c) => c.children ?? []).map((i) => i.href);

describe("SETUP menu gate (level1)", () => {
  const all = SETUP_GROUPS.flatMap((g) => g.items.map(([slug]) => `/admin/setup/${slug}`));

  it("without level1 no SETUP item or SETUP group is shown, even with userMgmt", () => {
    const menu = allowed(ROOT_MENU, { userMgmt: true, level1: false });
    expect(setupHrefs({ userMgmt: true })).toEqual([]);
    expect(JSON.stringify(menu)).not.toContain("SYSTEM CONFIGURATION");
    expect(menu.flatMap((m) => m.children ?? []).map((c) => c.label)).toEqual(["USER ACCOUNTS", "ACCESS CONTROL"]);
  });

  it("with level1 every SETUP item is shown", () => {
    expect(setupHrefs({ userMgmt: true, level1: true })).toEqual(all);
  });

  it("level1 alone (no userMgmt) still shows SETUP but not USER ACCOUNTS / ACCESS CONTROL", () => {
    const kids = allowed(ROOT_MENU, { level1: true }).flatMap((m) => m.children ?? []).map((c) => c.label);
    expect(kids).not.toContain("USER ACCOUNTS");
    expect(setupHrefs({ level1: true })).toEqual(all);
  });

  it("neither flag hides the whole User Management group", () => {
    expect(allowed(ROOT_MENU, {}).some((m) => m.label === "User Management")).toBe(false);
  });
});

describe("start page (station-only users land on หน้างาน)", () => {
  it("only the WORKSTATION right -> หน้างาน, no launcher", () => {
    expect(stationOnly({ mfgWorkstation: true })).toBe(true);
    expect(startPage({ mfgWorkstation: true })).toBe(WORKSTATION_HREF);
  });
  it("open (no-right) screens alone do not count as a system", () => {
    expect(startPage({})).toBeNull();
  });
  it("more Manufacturing rights or another system -> launcher", () => {
    expect(stationOnly({ mfgWorkstation: true, mfgKanban: true })).toBe(false);
    expect(startPage({ mfgWorkstation: true, mfgKanban: true })).toBe("/systems");
    expect(startPage({ mfgWorkstation: true, userMgmt: true })).toBe("/systems");
  });
});

describe("MANUFACTURING fine rights (T7)", () => {
  const hrefs = (can: Record<string, boolean>) => {
    const flat = (m: { href: string; children?: { href: string }[] }): string[] => (m.children ? m.children.flatMap(flat) : [m.href]);
    return allowed(MFG_MENU, can).flatMap(flat);
  };
  it("Production Planning pages are behind MFG_PLANNING (no right = hidden)", () => {
    expect(hrefs({})).not.toContain("/mfg/planning");
    expect(hrefs({ mfgPlanning: true })).toEqual(expect.arrayContaining(["/mfg/planning", "/mfg/planning/status"]));
    expect(hrefs({ mfgPlanning: true })).not.toContain("/mfg/planning/work-order");
    expect(hrefs({ mfgPlanning: true, mfgPlanningManage: true })).toEqual(expect.arrayContaining(["/mfg/planning/work-order", "/mfg/planning/downtime"]));
  });
  it("Kanban Board and สะสมยอด have their own keys", () => {
    expect(hrefs({ mfgKanbanBoard: true })).toEqual(expect.arrayContaining(["/mfg/kanban/board"]));
    expect(hrefs({ mfgKanbanBoard: true })).not.toContain("/mfg/kanban/stock");
    expect(hrefs({ mfgKanbanAcc: true })).toEqual(expect.arrayContaining(["/mfg/kanban/stock"]));
  });
  it("a new MFG key next to WORKSTATION -> launcher, not station-only", () => {
    expect(stationOnly({ mfgWorkstation: true, mfgPlanning: true })).toBe(false);
    expect(stationOnly({ mfgWorkstation: true, mfgKanbanBoard: true })).toBe(false);
    expect(startPage({ mfgPlanning: true })).toBe("/systems");
  });
});
