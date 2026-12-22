// OEE machine -> 3D machine (model-line/catalog.ts). Pure functions, test: oeeMap.test.ts
import { PLACES } from "@/app/(app)/model-line/zoneModel";
import type { LiveItem } from "@/app/(app)/model-line/engine";
import { isOffline, lampOf, pct1, stateColor, stopOf, type Machine } from "@/lib/oee";

export { isOffline };

/** EDIT BY HAND: OEE machine NAME (trimmed, case-insensitive; the key also matches) -> model id or a list (line order, last shows the +PCS). CONFIRMED by นนท์ 2026-12-18: docs/oee-model-map-candidates.md.
 *  Not used any more (stay unmapped): Press 1 NBT(Robot), Press 1 Assy NBT, Press 2 Zone CP-TEK, Press 2 Zone Ring Common. */
export const MANUAL: Record<string, string | string[]> = {
  "Press 2 Zone C": "PM-080-02",
  "Press 2 Zone B": "PM-200-14",
  "Press 2 Zone M": "PM-110-09",
  "Press 2 Zone A": "PM-110-10",
  "Press 2 Robot Bracket Tilt": "PM-080-10",
  "Pipe Rb 053y": "RB-340-37",
  "Pipe Rb 112y": "RB-340-38",
};
/** no model position on purpose (นนท์ 2026-12-18: not used any more) -> no "no position" hint */
export const UNUSED = new Set(["press 1 nbt(robot)", "press 1 assy nbt", "press 2 zone cp-tek", "press 2 zone ring common"]);
export const isUnused = (name: string) => UNUSED.has(name.trim().toLowerCase());
const handOf = (m: { key: string; name: string }) => {
  const n = m.name.trim().toLowerCase();
  return MANUAL[m.key] ?? Object.entries(MANUAL).find(([k]) => k.trim().toLowerCase() === n)?.[1];
};

/** PRODUCTION AUTO group = progressive (Prg) and transfer presses */
export const isAuto = (name: string) => /\b(Prg|Transfer)\b/i.test(name);

/** model machines of an OEE record: MANUAL (a line = several), else "Press 2 Prg 80-08" -> ["PM-080-08"] when it is in the model; every other name = [] (never guessed) */
export function modelIdsOf(m: { key: string; name: string }): string[] {
  const hand = handOf(m);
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
