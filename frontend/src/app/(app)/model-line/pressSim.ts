// PRESS stroke + count math (pure, test: pressSim.test.ts). Everything is derived from the clock, never accumulated per frame,
// so a dropped frame or a hidden tab can neither lose nor double a stroke. Times are seconds.
export type Cycle = { period: number; cav: number; off: number }; // off 0..1 = own phase, so presses are not in step

const DOWN = 0.36; // part of the stroke going down (fast) .. HIT = short dwell at the bottom, then slower up
const HIT = 0.44;

/** ct = seconds per piece (no job = 5) · cavity = pieces per stroke */
export const cycleOf = (ct: number | null | undefined, cavity: number | null | undefined, off: number): Cycle => {
  const cav = cavity && cavity > 0 ? cavity : 1;
  return { period: Math.max(0.3, (ct && ct > 0 ? ct : 5) * cav), cav, off };
};
const strokeSec = (c: Cycle) => Math.min(1.1, c.period);
/** seconds since the current stroke started (0 .. period) */
const into = (c: Cycle, t: number) => {
  const x = t / c.period + c.off;
  return (x - Math.floor(x)) * c.period;
};

/** slide is on its way down or up (false = waiting at the top) */
export const inStroke = (c: Cycle, t: number) => into(c, t) < strokeSec(c);
/** slide position: 0 = top, 1 = bottom */
export function strokeAt(c: Cycle, t: number): number {
  const q = into(c, t) / strokeSec(c);
  if (q >= 1) return 0;
  if (q < DOWN) return Math.pow(q / DOWN, 2.4);
  if (q < HIT) return 1;
  const u = (q - HIT) / (1 - HIT);
  return 1 - u * u * (3 - 2 * u);
}
/** running number of hits (slide reaches the bottom); only differences mean something */
export const hitsAt = (c: Cycle, t: number) => Math.floor(t / c.period + c.off - (DOWN * strokeSec(c)) / c.period);
export const untilStroke = (c: Cycle, t: number) => c.period - into(c, t);
export const untilHit = (c: Cycle, t: number) => {
  const d = DOWN * strokeSec(c) - into(c, t);
  return d > 0 ? d : d + c.period;
};
