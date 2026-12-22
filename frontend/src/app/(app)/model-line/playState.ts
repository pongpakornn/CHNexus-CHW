// What PLAY / PAUSE means: the page owns it, the buttons read it, and it is given whole to every (new) engine. One state, so they can never differ.
/** all = PLAY of the toolbar · ids = the machines that do the opposite of it */
export type PlayState = { all: boolean; ids: string[] };
export const STOPPED: PlayState = { all: false, ids: [] };
export const PLAYING: PlayState = { all: true, ids: [] }; // every model page opens at work (นนท์ 2026-12-18)
export const isPlaying = (p: PlayState, id: string) => p.all !== p.ids.includes(id);
export const toggleAll = (p: PlayState): PlayState => ({ all: !p.all, ids: [] });
/** line = every machine that works together with id (id included) */
export function toggleLine(p: PlayState, id: string, line: string[]): PlayState {
  const rest = p.ids.filter((x) => !line.includes(x));
  return { all: p.all, ids: isPlaying(p, id) === p.all ? [...rest, ...line] : rest };
}
