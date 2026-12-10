// pure rules of the KANBAN BOARD (unit tested in boardRules.test.ts)
//   WAITING (server rule, KanbanService.Waiting) = every work step done, only STORE steps left -> waits for ปิดงาน by the next owner
export type Status = "WAIT" | "RUN" | "HOLD" | "WAITING" | "DONE";

/** progress bar of a card: pcs of its current step · a finished step / card (DONE, WAITING, a full box waiting after step 1) = 100 % */
export const barPct = (status: Status, step: number, fg: number, box: number) =>
  status === "DONE" || status === "WAITING" || (status === "HOLD" && step > 1) ? 100 : box ? Math.min(100, Math.round((fg / box) * 100)) : 0;

type Trackable = { cardId: number; kanbanCode: string; name: string; partA: string | null };
/** TRACK: cards of the picked Kanban code (exact) · typed text = code / PART A / name containing it */
export function trackIds(cards: Trackable[], q: string): Set<number> {
  const t = q.trim().toLowerCase();
  if (!t) return new Set();
  const exact = cards.filter((c) => c.kanbanCode.toLowerCase() === t);
  const hit = exact.length ? exact : cards.filter((c) => [c.kanbanCode, c.partA, c.name].some((v) => v?.toLowerCase().includes(t)));
  return new Set(hit.map((c) => c.cardId));
}
