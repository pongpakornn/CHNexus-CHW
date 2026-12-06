import { describe, expect, it } from "vitest";
import { allowed, MASTER_ITEM, MFG_MENU, PP, ROOT_MENU, SETUP_GROUPS, startPage, stationOnly, WORKSTATION_HREF } from "./menu";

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

describe("SETUP BOARD menu", () => {
  it("sits right after Kanban Board behind mfgKanbanBoard", () => {
    const l = allowed(MFG_MENU, { mfgKanbanBoard: true }).flatMap((m) => m.children ?? [m]).map((m) => m.href);
    expect(l.indexOf("/mfg/kanban/setup-board")).toBe(l.indexOf("/mfg/kanban/board") + 1);
    expect(allowed(MFG_MENU, {}).flatMap((m) => m.children ?? [m]).map((m) => m.href)).not.toContain("/mfg/kanban/setup-board");
  });
});

describe("PRODUCTION ORDER (PP_ORDER)", () => {
  it("the PRODUCTION ORDER item shows only with ppOrder", () => {
    expect(PP.menu.some((m) => m.href === "/pp/orders" && m.can === "ppOrder")).toBe(true);
    expect(allowed(PP.menu, {}).map((m) => m.href)).not.toContain("/pp/orders");
    expect(allowed(PP.menu, { ppOrder: true }).map((m) => m.href)).toContain("/pp/orders");
  });
});

describe("MANUFACTURING round 1207 (station accounts, problem check list, kanban dashboard merged)", () => {
  const flat = (m: { href: string; children?: { href: string }[] }): string[] => (m.children ? m.children.flatMap(flat) : [m.href]);
  const leaves = (can: Record<string, boolean>) => allowed(MFG_MENU, can).flatMap((m) => (m.children ?? []).concat(m.children ? [] : [m]));
  it("the KANBAN • DASHBOARD sidebar item is gone (merged into /mfg/dashboard)", () => {
    expect(allowed(MFG_MENU, { mfgKanban: true, mfgKanbanBoard: true }).flatMap(flat)).not.toContain("/mfg/kanban");
  });
  it("the Kanban heading moved to Kanban Board", () => {
    expect(leaves({ mfgKanbanBoard: true }).find((m) => m.href === "/mfg/kanban/board")?.caption).toBe("Kanban");
  });
  it("STATION ACCOUNTS / PROBLEM CHECK LIST sit behind their own keys", () => {
    expect(allowed(MFG_MENU, {}).flatMap(flat)).not.toContain("/mfg/station");
    expect(allowed(MFG_MENU, { mfgStation: true }).flatMap(flat)).toContain("/mfg/station");
    expect(allowed(MFG_MENU, { mfgProblems: true }).flatMap(flat)).not.toContain("/mfg/problems");
    expect(allowed([MASTER_ITEM], { mfgProblems: true }).flatMap(flat)).toContain("/master/problems");
    expect(allowed(MFG_MENU, { mfgProblems: true }).flatMap(flat)).not.toContain("/mfg/station");
  });
  it("a station account (only mfgWorkstation from the server) lands on หน้างาน; a head with MFG_STATION gets the launcher", () => {
    expect(startPage({ mfgWorkstation: true, mfgWorkstationUse: true })).toBe(WORKSTATION_HREF);
    expect(stationOnly({ mfgWorkstation: true, mfgStation: true })).toBe(false);
  });
});
