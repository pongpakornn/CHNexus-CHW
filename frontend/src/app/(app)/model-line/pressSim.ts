// PRESS stroke + count math (pure, test: pressSim.test.ts). Everything is derived from the clock, never accumulated per frame,
// so a dropped frame or a hidden tab can neither lose nor double a stroke. Times are seconds.
export type Cycle = { period: number; cav: number; off: number }; // off 0..1 = own phase, so presses are not in step

const DOWN = 0.36; // part of the stroke going down (fast) .. HIT = short dwell at the bottom, then slower up
const HIT = 0.44;

/** ct = seconds per STROKE (our Machine Products CT: P = pcs x CT / cavity / RUN, so one stroke = one CT; no job = 5; 1 s at least, same floor as a line) · cavity = pieces per stroke */
export const cycleOf = (ct: number | null | undefined, cavity: number | null | undefined, off: number): Cycle => {
  const cav = cavity && cavity > 0 ? cavity : 1;
  return { period: Math.max(1, ct && ct > 0 ? ct : 5), cav, off };
};
const strokeSec = (c: Cycle) => Math.min(1.1, c.period);
/** seconds since the current stroke started (0 .. period) */
const into = (c: Cycle, t: number) => {
  const x = t / c.period + c.off;
  return (x - Math.floor(x)) * c.period;
};

/** clock of a robot / coil line: one cycle every `period` seconds, its moves take `move` of them, the rest it waits · soft = it slows down before the wait */
export type Clock = { period: number; move: number; off: number; soft: boolean };
const warp = (q: number) => q - Math.sin(2 * Math.PI * q) / (2 * Math.PI);
/** cycles done at second t (whole part = number of the cycle) */
export function phaseAt(c: Clock, t: number): number {
  const v = t / c.period + c.off, n = Math.floor(v), q = Math.min(1, ((v - n) * c.period) / c.move);
  return n + (c.soft && c.period > c.move ? warp(q) : q);
}
/** another rhythm from second t on: the phase goes on from where it is, so nothing on screen jumps */
export function retime(c: Clock, t: number, period: number, move: number): Clock {
  const v = phaseAt(c, t), n = Math.floor(v);
  let q = v - n;
  if (c.soft && period > move) {
    let a = 0, b = 1;
    for (let k = 0; k < 40; k++) {
      const m = (a + b) / 2;
      if (warp(m) < q) a = m;
      else b = m;
    }
    q = a;
  }
  return { ...c, period, move, off: n + (q * move) / period - t / period };
}
/** rhythm of a line at `pace` seconds per stroke (0 = its own, own = period it looks natural with) · an arm is never hurried beyond reason, a slow job makes it wait
 *  exact (OEE live): the line strokes at the real CT, only a CT under 1 s is held back */
export const rhythm = (own: number, pace: number, coil: boolean, exact = false): [period: number, move: number] => {
  const period = pace ? Math.max(pace, exact ? 1 : coil ? 0.8 : own * 0.6) : own;
  return [period, Math.min(period, coil ? own : own * 1.5)];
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
