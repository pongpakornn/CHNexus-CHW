// CHW edition: the pages CHW ordered. menu.ts keeps the full CHR definitions (merges stay easy), this file decides what is shown and opened.
//   allow list on purpose: a page / right that a later CHR merge adds stays hidden until it is listed here
//
// Taken out for now: Packing Card, Pallet Control (+ CHECK PALLET in Multi-Scanner) and Pallet Master. Code is kept. To bring them back,
// turn them on in the backend Edition switch and list them here again:
//   CIMS   : { href: "/cims/pick-list", label: "Packing Card", title: "PACKING CARD" } after "/cims/scanner" · "/cims/pallet" after "/cims/max-min"
//   MASTER : "/master/pallets" (last) · SETUP_RIGHTS: "palletControl"
//   RIGHTS : "PalletControl" after "StoreMaxMin" · "PalletScan" after "MultiScanner" · "PackingCard" after "ReadyOut" · plus the desc / sub texts below
import type { MenuItem, SystemDef } from "./menu";

/** href of an item in menu.ts, or that item with CHW texts / sub entries */
type Entry = string | (Partial<MenuItem> & { href: string });

const STORE_ICON = "/icons/StoreMaxMin.png";
const store = (code: string, label: string): MenuItem => ({ href: `/cims/store?code=${code}`, label, title: `STORE ( MAX - MIN ) • ${code}`, icon: STORE_ICON, can: "store" });

const CIMS: Entry[] = [
  "/cims/dashboard",
  "/cims/stock-intel",
  {
    href: "/cims/store",
    children: [
      { href: "/cims/store", label: "All Stores", title: "STORE ( MAX - MIN )", icon: STORE_ICON, can: "store" }, // a sidebar group header only folds: this one opens the overview
      store("STORE-FG", "Store-FG"),
      store("STORE-WIP", "Store-WIP"),
      store("STORE-MAT", "Store-Material"),
      store("STORE-PANTA", "Store-Panta"),
    ],
  },
  "/cims/scanner",
  "/cims/max-min",
];
const PRODUCT_TYPES = ["PRODUCT", "WIP", "MATERIAL"];
const MASTER: Entry[] = ["/master/forecast", "/master/customers", "/master/suppliers", ...PRODUCT_TYPES.map((t) => `/master/product?type=${t}`)];
const ADMIN: Entry[] = ["/admin/users", "/admin/access", "/admin/setup-center"];

// SYSTEM CONFIGURATION pages (/admin/setup/<slug>) per group of SETUP_GROUPS · EXCEL SETUP holds the Multi-Scanner export (linked from the scan history) · DEPARTMENTS = the list Multi-Scanner asks from when DEPT is on for a stock
const SETUP: [group: string, slugs: string[]][] = [
  ["cims", ["min-report", "min-reasons", "sign-flow-min", "excel", "departments"]],
  ["user", ["organization"]],
];
type SetupGroup = { key: string; name: string; items: [slug: string, label: string][] };
export const editionSetup = (all: SetupGroup[]): SetupGroup[] => {
  const items = all.flatMap((g) => g.items);
  return SETUP.flatMap(([key, slugs]) => {
    const g = all.find((x) => x.key === key);
    return g ? [{ ...g, items: slugs.flatMap((s) => items.filter(([slug]) => slug === s)) }] : [];
  });
};

const pick = (all: MenuItem[], entries: Entry[]): MenuItem[] =>
  entries.flatMap((e) => {
    const own = typeof e === "string" ? { href: e } : e;
    const base = all.find((m) => m.href === own.href);
    return base ? [{ ...base, ...own }] : [];
  });

/** launcher cards, in this order */
export const editionSystems = (all: SystemDef[]): SystemDef[] =>
  (
    [
      ["cims", CIMS, { sub: "CHW Inventory Management System", desc: "ระบบคลังสินค้า: Store Max-Min · Multi-Scanner · Max-Min" }],
      ["master", MASTER, { desc: "ข้อมูลกลาง: Forecast / Order · Customer · Supplier · Part / WIP / Material" }],
      ["admin", ADMIN, {}],
    ] as [string, Entry[], Partial<SystemDef>][]
  ).flatMap(([key, entries, own]) => all.filter((s) => s.key === key).map((s) => ({ ...s, ...own, menu: pick(s.menu, entries) })));

/** CIMS sidebar */
export const editionCims = (all: MenuItem[]) => pick(all, ["/systems", ...CIMS]);
/** sidebar of every other page: Systems · Master Data · User Management */
export const editionRoot = (all: MenuItem[]) =>
  pick(all, ["/systems", "/master", "/admin"]).map((m) =>
    m.href === "/master" ? { ...m, children: pick(m.children ?? [], MASTER) } : m.href === "/admin" ? { ...m, children: pick(m.children ?? [], [...ADMIN, ...SETUP.map(([k]) => `#setup-${k}`)]) } : m,
  );

/** rights (Me.can) that open at least one tile of SETUP CENTER */
export const SETUP_RIGHTS = ["storeAdd", "storeEdit", "maxMinCalc", "layout", "forecastImport"];

// ---------------------------------------------------------------- guard
// allowed pages that are not in a sidebar: reached from a button / tile / link of a listed page
const LINKED = [
  "/no-permission",
  "/cims/forecast", // old address, redirects to /master/forecast
  "/cims/max-min/forecast",
  "/cims/activity-log",
  "/master/forecast/file",
  "/master/workdays", // SETUP CENTER tiles: both feed the Max-Min Calculator
  "/master/workdays/company",
];
const hrefOf = (e: Entry) => (typeof e === "string" ? e : e.href);
const PATHS = new Set([...["/systems", ...[...CIMS, ...MASTER, ...ADMIN].map(hrefOf)].map((h) => h.split("?")[0]), ...SETUP.flatMap(([, slugs]) => slugs.map((s) => `/admin/setup/${s}`)), ...LINKED]);

/** may this address be opened in the CHW edition? (rights are checked by the page and the API) */
export function pathAllowed(path: string, search = ""): boolean {
  const p = path.replace(/\/+$/, "");
  if (p === "/master/product") return PRODUCT_TYPES.includes((new URLSearchParams(search).get("type") ?? "").toUpperCase());
  return PATHS.has(p);
}

/** CHECK PALLET is a view inside /cims/scanner, not a page: it follows Pallet Control */
export const PALLET_ON = pathAllowed("/cims/pallet");

// bell entries that open something in place (chat, MIN REPORT document) instead of a page
const IN_PLACE = ["#support", "#chat:", "#minsign:"];
const linkAllowed = (href: string) => {
  const [path, search] = href.split("?");
  return href.startsWith("#") ? IN_PLACE.some((k) => href.startsWith(k)) : pathAllowed(path, search);
};
/** bell: only entries that can be opened here · count drops with the removed rows (it may be higher than the listed rows: the server sends the first 10) */
export const editionNotices = <R extends { href: string; count: number }, I extends { count: number; rows: R[] }>(items: I[]): I[] =>
  items.flatMap((n) => {
    const rows = n.rows.filter((r) => linkAllowed(r.href));
    if (rows.length === n.rows.length) return [n];
    return rows.length ? [{ ...n, rows, count: Math.max(0, n.count - n.rows.reduce((s, r) => s + (linkAllowed(r.href) ? 0 : r.count), 0)) }] : [];
  });

// ---------------------------------------------------------------- ACCESS CONTROL
// right groups (SystemIDs) shown when setting permissions · STOCK = one row per stock, from the server
const RIGHTS: { key: string; sub?: string; ids?: string[] }[] = [
  {
    key: "CIMS",
    sub: "CHW Inventory Management · Dashboard · Store · Scanner · Max-Min",
    ids: ["DASHBOARD", "STOCK_INTEL", "StoreMaxMin", "MultiScanner", "ReadyOut", "MAXMINCALC"],
  },
  { key: "STOCK" },
  { key: "MASTER", sub: "Customer · Supplier · Product Control · Layout · Forecast", ids: ["MasterData", "ProductControl", "LayoutSetup", "ForecastOrder"] },
  { key: "ADMIN", ids: ["UserManagement", "ActivityLog"] },
];
/** no OTHER group: a right that is not listed is not shown */
export const editionRights = <G extends { key: string; sub: string; ids?: string[] }>(all: G[]): G[] => RIGHTS.flatMap((r) => all.filter((g) => g.key === r.key).map((g) => ({ ...g, ...r })));

const RIGHT_TEXT: Record<string, { title: string; hint?: string }> = {
  PackingCard: { title: "Packing Card" },
  MasterData: { title: "Master Data › Customer / Supplier", hint: "VIEW = open  •  ADD = add  •  EDIT = edit / active-inactive  •  DEL = delete (unused codes only)" },
};
export const editionRightText = <R extends { sysId: string }>(r: R): R => ({ ...r, ...RIGHT_TEXT[r.sysId] });
