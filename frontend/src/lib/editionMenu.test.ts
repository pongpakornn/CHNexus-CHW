import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { editionNotices, editionRights, editionRightText, PALLET_ON, pathAllowed, SETUP_RIGHTS } from "./editionMenu";
import { allowed, findItem, menuOf, SETUP_GROUPS, startPage, systemsFor, type MenuItem, type SystemKey } from "./menu";

const all = new Proxy({}, { get: () => true }) as Record<string, boolean>; // admin with every right, also those a later merge adds
const leaves = (items: MenuItem[]): string[] => items.flatMap((m) => (m.children ? leaves(m.children) : [m.href]));
const sidebar = (sys: SystemKey, can: Record<string, boolean>) => leaves(allowed(menuOf(sys), can));

const STORES = ["/cims/store", "/cims/store?code=STORE-FG", "/cims/store?code=STORE-WIP", "/cims/store?code=STORE-MAT", "/cims/store?code=STORE-PANTA"];
const CIMS = ["/cims/dashboard", "/cims/stock-intel", ...STORES, "/cims/scanner", "/cims/max-min"];
const MASTER = ["/master/forecast", "/master/customers", "/master/suppliers", "/master/product?type=PRODUCT", "/master/product?type=WIP", "/master/product?type=MATERIAL"];
const SETUP = ["min-report", "min-reasons", "sign-flow-min", "excel", "departments", "organization"].map((s) => `/admin/setup/${s}`);

describe("CHW menu, admin with all rights", () => {
  it("CIMS sidebar = the ordered list", () => {
    expect(sidebar("cims", all)).toEqual(["/systems", ...CIMS]);
    const top = allowed(menuOf("cims"), all);
    expect(top.map((m) => m.label)).toEqual(["Systems", "Dashboard", "Stock Intelligence", "Store ( Max - Min )", "Multi-Scanner", "Max-Min Calculator"]);
    expect(top[3].children!.map((m) => m.label)).toEqual(["All Stores", "Store-FG", "Store-WIP", "Store-Material", "Store-Panta"]);
  });
  it("every other sidebar = Systems, Master Data, User Management", () => {
    for (const s of ["root", "edp", "chem", "pc", "wof", "mifc", "mfg", "lg", "model-line", "npi"] as SystemKey[]) expect(sidebar(s, all)).toEqual(["/systems", ...MASTER, "/admin/users", "/admin/access", "/admin/setup-center", ...SETUP]);
    expect(menuOf("root").find((m) => m.href === "/master")!.children!.map((m) => m.caption)).toEqual([undefined, undefined, undefined, "Product Control", undefined, undefined]);
  });
  it("launcher = CIMS, MASTER DATA, USER MANAGEMENT, without CHR in the texts", () => {
    const s = systemsFor(all);
    expect(s.map((x) => x.key)).toEqual(["cims", "master", "admin"]);
    expect(s[0].sub).toBe("CHW Inventory Management System");
    expect(JSON.stringify([s, menuOf("cims"), menuOf("root")])).not.toMatch(/CHR/);
  });
  it("SYSTEM CONFIGURATION groups", () => {
    expect(SETUP_GROUPS.map((g) => [g.key, g.items.map(([slug]) => slug)])).toEqual([["cims", ["min-report", "min-reasons", "sign-flow-min", "excel", "departments"]], ["user", ["organization"]]]);
  });
});

describe("user with few rights", () => {
  const can = { store: true, productControl: true };
  it("sees only these pages", () => {
    expect(sidebar("cims", can)).toEqual(["/systems", ...STORES]);
    expect(sidebar("root", can)).toEqual(["/systems", ...MASTER.slice(3, 6)]);
    expect(systemsFor(can).map((s) => s.key)).toEqual(["cims", "master"]);
    expect(startPage(can)).toBe("/systems");
  });
  it("rights of hidden pages add nothing", () => {
    const hidden = { pr: true, equipment: true, zone: true, ppSetup: true, mfgProblems: true, oee: true, chemSetup: true, npiAdmin: true, PC_WOF: true, LG_DELIVERY: true, mfgWorkstation: true };
    expect(sidebar("cims", hidden)).toEqual(["/systems"]);
    expect(sidebar("root", hidden)).toEqual(["/systems"]);
    expect(startPage(hidden)).toBeNull();
    expect(SETUP_RIGHTS.some((k) => k in hidden)).toBe(false);
  });
});

describe("guard", () => {
  // every page.tsx of the (app) group = the real addresses
  const root = join(process.cwd(), "src/app/(app)");
  const pages = readdirSync(root, { recursive: true })
    .map((f) => String(f).replaceAll("\\", "/"))
    .filter((f) => f.endsWith("/page.tsx"))
    .map((f) => "/" + f.slice(0, -"/page.tsx".length));

  it("exactly these pages open, all others go to /systems", () => {
    expect(pages.filter((p) => pathAllowed(p, "type=PRODUCT")).sort()).toEqual(
      [
        ...["/systems", "/no-permission", "/admin/users", "/admin/access", "/admin/setup-center"],
        ...["/cims/dashboard", "/cims/stock-intel", "/cims/store", "/cims/scanner", "/cims/max-min", "/cims/max-min/forecast", "/cims/forecast", "/cims/activity-log"],
        ...["/master/forecast", "/master/forecast/file", "/master/customers", "/master/suppliers", "/master/product", "/master/workdays", "/master/workdays/company"],
      ].sort(),
    );
  });
  it("Packing Card, Pallet Control and Pallet Master are taken out", () => {
    const removed = ["/cims/pick-list", "/cims/pallet", "/master/pallets"];
    for (const p of removed) expect(pathAllowed(p), p).toBe(false);
    const shown = [...sidebar("cims", all), ...sidebar("root", all), ...systemsFor(all).flatMap((s) => leaves(s.menu))];
    expect(shown.filter((h) => removed.includes(h.split("?")[0]))).toEqual([]);
    expect(JSON.stringify(systemsFor(all).map((s) => s.desc))).not.toMatch(/Pallet|Packing/);
    expect(PALLET_ON).toBe(false); // no CHECK PALLET in Multi-Scanner
    expect(SETUP_RIGHTS).not.toContain("palletControl");
  });
  it("every sidebar entry and launcher target passes and has a page", () => {
    for (const h of [...sidebar("cims", all), ...sidebar("root", all)]) {
      const [p, q] = h.split("?");
      expect(pathAllowed(p, q), h).toBe(true);
      expect(existsSync(join(root, p.startsWith("/admin/setup/") ? "/admin/setup/[slug]" : p, "page.tsx")), h).toBe(true);
    }
  });
  it("hidden setup pages, part types and sub pages are blocked", () => {
    for (const p of ["/admin/setup/pr-settings", "/mfg/station", "/edp/planning", "/admin/setup/sign-flow-chem", "/admin/setup/edp-alert", "/systems/model-line", "/cims/pr", "/cims/layout-3d", "/master/bom/12", "/mfg/x", "/masterx"]) expect(pathAllowed(p), p).toBe(false);
    for (const q of ["type=COMPONENT", "type=CONSUMABLE", "type=SPAREPART", "type=PIPE", ""]) expect(pathAllowed("/master/product", q), q).toBe(false);
    expect(pathAllowed("/master/product", "type=material&stk=3")).toBe(true);
    expect(pathAllowed("/cims/store/", "stk=5")).toBe(true);
  });
});

describe("findItem", () => {
  it("?code= highlights that store, everything else the overview", () => {
    expect(findItem("/cims/store", "?code=STORE-MAT")).toMatchObject({ href: "/cims/store?code=STORE-MAT", label: "Store-Material" });
    expect(findItem("/cims/store", "?code=store-fg&f=MIN")?.label).toBe("Store-FG");
    for (const q of ["", "?stk=5", "?code=STORE-XX"]) expect(findItem("/cims/store", q)?.label).toBe("All Stores");
  });
  it("CHW titles win, linked pages keep theirs", () => {
    expect(findItem("/cims/store", "?code=STORE-FG")?.title).toBe("STORE ( MAX - MIN ) • STORE-FG");
    expect(findItem("/master/product", "?type=WIP&stk=2")?.href).toBe("/master/product?type=WIP");
    expect(findItem("/master/workdays/company", "")?.title).toBe("MASTER DATA • COMPANY WORKDAYS");
    expect(findItem("/admin/setup/excel", "")?.title).toBe("CIMS · INVENTORY • EXCEL SETUP");
  });
});

describe("bell", () => {
  const n = (key: string, count: number, ...hrefs: string[]) => ({ key, count, rows: hrefs.map((href) => ({ href, count: 1 })) });
  it("entries of hidden systems are neither listed nor counted", () => {
    const shown = [
      n("MIN", 40, "/cims/store?stk=5&f=UNDER_MIN", "/cims/dashboard"),
      n("MINREPORT", 2, "/cims/store?stk=5&mr=pending"),
      n("MINSIGN", 12, "#minsign:7"), // 12 waiting, fewer listed: count stays
      n("DEDUCT", 1, "/cims/scanner"),
      n("SUPPORT", 1, "#support:3"),
      n("CHAT", 1, "#chat:U2"),
    ];
    const hidden = [n("PR", 9, "/cims/pr"), n("OEE", 3, "/oee/dashboard", "/oee/machine?m=M%201"), n("NPISIGN", 1, "#npisign:4"), n("NPIDONE", 1, "#npisign:4"), n("WOFSIGN", 1, "#wofsign:1:2026-12"), n("NEW", 5, "/new/page")];
    const r = editionNotices([...hidden, ...shown]);
    expect(r).toEqual(shown);
    expect(r.reduce((s, i) => s + i.count, 0)).toBe(57);
  });
  it("a mixed entry keeps its open rows and drops the count of the others", () => {
    expect(editionNotices([n("X", 3, "/cims/scanner", "/cims/pr", "/oee/dashboard")])).toEqual([n("X", 1, "/cims/scanner")]);
  });
});

describe("ACCESS CONTROL", () => {
  it("only the groups of visible systems, no OTHER", () => {
    const g = ["CIMS", "STOCK", "MASTER", "EDP", "MFG", "ADMIN", "OTHER"].map((key) => ({ key, sub: "CHR", ids: ["PR", "MD_ZONE"] }));
    const r = editionRights(g);
    expect(r.map((x) => x.key)).toEqual(["CIMS", "STOCK", "MASTER", "ADMIN"]);
    expect(r[0].ids).toEqual(["DASHBOARD", "STOCK_INTEL", "StoreMaxMin", "MultiScanner", "ReadyOut", "MAXMINCALC"]);
    for (const id of ["PalletControl", "PalletScan", "PackingCard"]) expect(r.flatMap((x) => x.ids ?? []), id).not.toContain(id);
    expect(JSON.stringify(r.map((x) => x.sub))).not.toMatch(/Pallet|Packing/);
    expect(r[2].ids).toEqual(["MasterData", "ProductControl", "LayoutSetup", "ForecastOrder"]);
    expect(r[3].sub).toBe("CHR"); // no own text = the original
  });
  it("the text of a right changes, its flags do not", () => {
    expect(editionRightText({ sysId: "PackingCard", title: "Pick List", hint: "h", view: true })).toEqual({ sysId: "PackingCard", title: "Packing Card", hint: "h", view: true });
    expect(editionRightText({ sysId: "DASHBOARD", title: "Dashboard" })).toEqual({ sysId: "DASHBOARD", title: "Dashboard" });
  });
});
