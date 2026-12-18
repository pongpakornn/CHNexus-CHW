// OEE machine -> 3D machine (model-line/catalog.ts). Pure functions, test: oeeMap.test.ts
import { PLACES } from "@/app/(app)/model-line/zoneModel";
import type { LiveItem } from "@/app/(app)/model-line/engine";
import { isOffline, lampOf, pct1, stateColor, stopOf, type Machine } from "@/lib/oee";

export { isOffline };

/** EDIT BY HAND: OEE machine key -> model id ("PM-200-19") or a list for a line (["PM-080-02", "PM-080-03"], in line order: the last one shows the +PCS); wins over the name rule.
 *  Add the Zone / Pipe / NBT machines here once confirmed (candidates: docs/oee-model-map-candidates.md). */
export const MANUAL: Record<string, string | string[]> = {};

/** PRODUCTION AUTO group = progressive (Prg) and transfer presses */
export const isAuto = (name: string) => /\b(Prg|Transfer)\b/i.test(name);

/** model machines of an OEE record: MANUAL (a line = several), else "Press 2 Prg 80-08" -> ["PM-080-08"] when it is in the model; every other name = [] (never guessed) */
export function modelIdsOf(m: { key: string; name: string }): string[] {
  const hand = MANUAL[m.key];
  if (hand) return (Array.isArray(hand) ? hand : [hand]).filter((id) => PLACES.has(id));
  const one = autoIdOf(m);
  return one ? [one] : [];
}
/** the first model machine of the record (list rows, chips) */
export const modelIdOf = (m: { key: string; name: string }): string | null => modelIdsOf(m)[0] ?? null;
function autoIdOf(m: { name: string }): string | null {
  if (!isAuto(m.name)) return null;
  const n = [...m.name.matchAll(/\b(\d{2,3})-(\d{2})\b/g)];
  if (n.length !== 1) return null;
  const id = `PM-${n[0][1].padStart(3, "0")}-${n[0][2]}`;
  return PLACES.has(id) ? id : null;
}

/** stop reason colour first, else the state colour · offline = grey */
export const liveColor = (m: Machine) => (isOffline(m) ? "#94a3b8" : m.state !== "RUN" && m.reason ? stopOf(m.reason.code).color : stateColor(m));
export const oeeInk = (v: number | null | undefined) => (v == null ? "#5f5b66" : lampOf(v).ink);

/** pieces of the running W/O: FiSMaC / MySQL actual, else the pieces we counted ourselves · null = no W/O or unknown */
export const pcsOf = (m: Machine) => m.job?.actual ?? m.job?.counted ?? null;

/** what the 3D engine shows per mapped machine */
export const liveItems = (ms: Machine[]): LiveItem[] =>
  ms.flatMap((m) => {
    const j = m.job;
    return modelIdsOf(m).map((id, k, all) => ({ id, state: isOffline(m) ? ("OFF" as const) : m.state, color: liveColor(m), text: pct1(m.shift.oee), ink: oeeInk(m.shift.oee), job: j?.order ?? "", ct: j?.ct ?? 0, cav: j?.cavity ?? m.fis?.cavity ?? 1, count: pcsOf(m), target: j?.target ?? null, fis: !!m.fis, quiet: k < all.length - 1 }));
  });
