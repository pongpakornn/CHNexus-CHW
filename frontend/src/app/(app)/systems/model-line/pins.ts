import { SYSTEMS, type MenuItem } from "@/lib/menu";
import { BAYS } from "../../model-line/catalog";
import { inArea, type ModelZone } from "../../model-line/zoneModel";
import { firstHref, flat, SOON } from "../launch";

// 📍 MD LINE - SYSTEM: pins of the API (/master/system-pins) -> what is drawn (pure, tested in pins.test.ts)
export type Spot = { x: number; y: number; z: number };
export type SystemPin = Spot & { id: number; systemKey: string };
export type PinsRes = { ready: boolean; canEdit: boolean; pins: SystemPin[] };

/** open = has a page for this user · soon = ON PLAN, only a message · denied = no right · unknown = key not in the menu any more */
export type SystemInfo = { key: string; name: string; sub: string; art: string; color: string; state: "open" | "soon" | "denied" | "unknown"; plan: boolean; href?: string };
export type PinView = SystemPin & { sys: SystemInfo; place: string };

/** systemKey = "cims" (the system) · "cims/store" (one of its pages) · "cims/store/12" (that page for stock 12) */
export type PinStock = { stkId: number; code: string; name: string };
export const STORE_KEY = "cims/store";
const pageKey = (sys: string, href: string) => {
  const slug = href.slice(1).toLowerCase().replace(/[^a-z0-9/]+/g, "-");
  return slug.startsWith(`${sys}/`) ? slug : `${sys}/${slug}`;
};
const pagesOf = (sys: string): [string, MenuItem][] => flat(SYSTEMS.find((s) => s.key === sys)?.menu ?? []).map((m) => [pageKey(sys, m.href), m]);

/** stocks = those this user may see · null = not loaded yet (a stock pin waits for them) */
export function systemInfo(key: string, can: Record<string, boolean>, stocks: PinStock[] | null = null): SystemInfo {
  const live = SYSTEMS.find((s) => s.key === key.split("/")[0]);
  if (live && key !== live.key) {
    const stock = key.startsWith(`${STORE_KEY}/`) ? Number(key.slice(STORE_KEY.length + 1)) : 0;
    const page = pagesOf(live.key).find(([k]) => k === (stock ? STORE_KEY : key))?.[1];
    const look = { key, art: live.art, color: live.color, plan: !!live.soon };
    if (!page) return { ...look, name: key.toUpperCase(), sub: "ไม่พบหน้านี้ในเมนู", state: "unknown" };
    const ok = !page.can || !!can[page.can];
    if (!stock) return { ...look, name: page.label.toUpperCase(), sub: live.name, state: ok ? "open" : "denied", href: ok ? page.href : undefined };
    const s = stocks?.find((x) => x.stkId === stock);
    return { ...look, name: s?.code ?? "STORE", sub: s ? s.name : stocks ? "ไม่พบคลังนี้ หรือไม่มีสิทธิ์ดู" : "กำลังโหลดรายชื่อคลัง…", state: ok && s ? "open" : "denied", href: ok && s ? `${page.href}?stk=${stock}` : undefined };
  }
  if (live) {
    const href = firstHref(live.menu, can);
    return { key, name: live.name, sub: live.sub, art: live.art, color: live.color, state: href ? "open" : "denied", plan: !!live.soon, href };
  }
  const soon = SOON.find((s) => s.key === key);
  if (soon) return { ...soon, state: "soon", plan: true };
  return { key, name: key.toUpperCase(), sub: "ไม่พบระบบนี้ในเมนู", art: "", color: "#64748b", state: "unknown", plan: false };
}
/** what can be chosen inside a system (or inside its store page) · empty = nothing to choose */
export function choicesIn(key: string, can: Record<string, boolean>, stocks: PinStock[] | null): SystemInfo[] {
  if (key === STORE_KEY) return (stocks ?? []).map((s) => systemInfo(`${STORE_KEY}/${s.stkId}`, can, stocks));
  const pages = pagesOf(key).filter(([k]) => k.length <= 40); // column limit
  return pages.length > 1 ? pages.map(([k]) => systemInfo(k, can)) : [];
}
export const allSystems = (can: Record<string, boolean>) => [...SYSTEMS, ...SOON].map((s) => systemInfo(s.key, can));

/** name of the area under a spot: zone of the MODEL LINE master, else the smallest factory */
export function placeOf(x: number, z: number, zones: ModelZone[] = []): string {
  const size = (b: (typeof BAYS)[number]) => (b.x1 - b.x0) * (b.z1 - b.z0);
  const own = zones.find((q) => q.active && q.areas.some((a) => inArea({ x, z }, a)));
  return own?.code ?? BAYS.filter((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1).sort((a, b) => size(a) - size(b))[0]?.name ?? "SITE";
}

/** normal mode = only what the user can use · edit mode = every pin */
export const pinViews = (pins: SystemPin[], can: Record<string, boolean>, edit: boolean, zones?: ModelZone[], stocks: PinStock[] | null = null): PinView[] =>
  pins.map((p) => ({ ...p, sys: systemInfo(p.systemKey, can, stocks), place: placeOf(p.x, p.z, zones) })).filter((p) => edit || p.sys.state === "open" || p.sys.state === "soon");

/** every word somewhere in the text */
export const matches = (q: string, text: string) => {
  const t = text.toLowerCase();
  return q.trim().toLowerCase().split(/\s+/).every((w) => t.includes(w));
};
