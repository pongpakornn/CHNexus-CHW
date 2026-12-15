// OEE machine -> 3D machine (model-line/catalog.ts). Pure functions, test: oeeMap.test.ts
import { MACHINES } from "@/app/(app)/model-line/catalog";
import type { LiveItem } from "@/app/(app)/model-line/engine";
import { lampOf, pct1, stateColor, stopOf, type Machine } from "@/lib/oee";

/** EDIT BY HAND: OEE machine key -> model id ("PM-200-19"); wins over the name rule. Add the Zone / Pipe / NBT machines here once confirmed. */
export const MANUAL: Record<string, string> = {};

const IDS = new Set(MACHINES.map((m) => m.id));

/** PRODUCTION AUTO group = progressive (Prg) and transfer presses */
export const isAuto = (name: string) => /\b(Prg|Transfer)\b/i.test(name);

/** "Press 2 Prg 80-08" -> "PM-080-08", only when that machine is in the model; every other name = null (never guessed) */
export function modelIdOf(m: { key: string; name: string }): string | null {
  if (MANUAL[m.key]) return MANUAL[m.key];
  if (!isAuto(m.name)) return null;
  const n = [...m.name.matchAll(/\b(\d{2,3})-(\d{2})\b/g)];
  if (n.length !== 1) return null;
  const id = `PM-${n[0][1].padStart(3, "0")}-${n[0][2]}`;
  return IDS.has(id) ? id : null;
}

export const isOffline = (m: Machine) => !!(m.offline || m.fis?.offline);
/** stop reason colour first, else the state colour · offline = grey */
export const liveColor = (m: Machine) => (isOffline(m) ? "#94a3b8" : m.state !== "RUN" && m.reason ? stopOf(m.reason.code).color : stateColor(m));
export const oeeInk = (v: number | null | undefined) => (v == null ? "#5f5b66" : lampOf(v).ink);

/** what the 3D engine shows per mapped machine */
export const liveItems = (ms: Machine[]): LiveItem[] =>
  ms.flatMap((m) => {
    const id = modelIdOf(m);
    return id ? [{ id, state: isOffline(m) ? ("OFF" as const) : m.state, color: liveColor(m), text: pct1(m.shift.oee), ink: oeeInk(m.shift.oee) }] : [];
  });
