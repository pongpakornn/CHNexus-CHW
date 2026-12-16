import { SYSTEMS } from "@/lib/menu";
import { BAYS } from "../../model-line/catalog";
import { inBox, type ModelZone } from "../../model-line/zoneModel";
import { zoneAt } from "../../model-line/zones";
import { firstHref, SOON } from "../launch";

// 📍 MD LINE - SYSTEM: pins of the API (/master/system-pins) -> what is drawn (pure, tested in pins.test.ts)
export type Spot = { x: number; y: number; z: number };
export type SystemPin = Spot & { id: number; systemKey: string };
export type PinsRes = { ready: boolean; canEdit: boolean; pins: SystemPin[] };

/** open = has a page for this user · soon = ON PLAN, only a message · denied = no right · unknown = key not in the menu any more */
export type SystemInfo = { key: string; name: string; sub: string; art: string; color: string; state: "open" | "soon" | "denied" | "unknown"; plan: boolean; href?: string };
export type PinView = SystemPin & { sys: SystemInfo; place: string };

export function systemInfo(key: string, can: Record<string, boolean>): SystemInfo {
  const live = SYSTEMS.find((s) => s.key === key);
  if (live) {
    const href = firstHref(live.menu, can);
    return { key, name: live.name, sub: live.sub, art: live.art, color: live.color, state: href ? "open" : "denied", plan: !!live.soon, href };
  }
  const soon = SOON.find((s) => s.key === key);
  if (soon) return { ...soon, state: "soon", plan: true };
  return { key, name: key.toUpperCase(), sub: "ไม่พบระบบนี้ในเมนู", art: "", color: "#64748b", state: "unknown", plan: false };
}
export const allSystems = (can: Record<string, boolean>) => [...SYSTEMS, ...SOON].map((s) => systemInfo(s.key, can));

/** name of the area under a spot: zone of the MODEL LINE master, else zones.ts, else the smallest factory */
export function placeOf(x: number, z: number, zones: ModelZone[] = []): string {
  const size = (b: (typeof BAYS)[number]) => (b.x1 - b.x0) * (b.z1 - b.z0);
  const own = zones.find((q) => q.active && q.areas.some((a) => inBox({ x, z }, a)));
  return own?.code ?? zoneAt(x, z)?.name ?? BAYS.filter((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1).sort((a, b) => size(a) - size(b))[0]?.name ?? "SITE";
}

/** normal mode = only what the user can use · edit mode = every pin */
export const pinViews = (pins: SystemPin[], can: Record<string, boolean>, edit: boolean, zones?: ModelZone[]): PinView[] =>
  pins.map((p) => ({ ...p, sys: systemInfo(p.systemKey, can), place: placeOf(p.x, p.z, zones) })).filter((p) => edit || p.sys.state === "open" || p.sys.state === "soon");

/** every word somewhere in the text */
export const matches = (q: string, text: string) => {
  const t = text.toLowerCase();
  return q.trim().toLowerCase().split(/\s+/).every((w) => t.includes(w));
};
