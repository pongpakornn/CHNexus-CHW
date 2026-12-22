// CONVEYOR of the F9 STM line (pure, test: robotLine.test.ts): where every black box is at time s (seconds since PLAY).
//   At rest they lie where the plant model has them. PLAY: the belt brings them, they run over the end rollers and pile up on the pallet, 2 x 2 per layer.
import DATA from "./conveyor.json";

export type Boxes = { belt: { from: number[]; to: number[] }; rollers: { from: number[]; to: number[] }; box: { w: number; d: number; h: number; rotY: number }; rest: number[]; pallet: number[] };
export const CONVEYOR: Boxes = DATA;
/** where the boxes go: top middle of the pallet */
export type Deck = { x: number; y: number; z: number; rot: number };

const SPEED = 0.6; // m/s
const LIFT = 1; // s from the rollers to the pallet
const GAP = 1.5; // new boxes come every ... m
export const FULL = 20; // 5 layers of 4
const FADE = 0.6, WAIT = 0.7; // s: a full pallet stays a moment, then it fades and starts over
const smooth = (v: number) => v * v * (3 - 2 * v);
const REST = [...CONVEYOR.rest].sort((a, b) => b - a); // first = next one at the end
const END = CONVEYOR.rollers.to[2] - CONVEYOR.box.d / 2 - 0.02, START = CONVEYOR.belt.from[2] + CONVEYOR.box.d / 2;
export const REST_N = REST.length;
/** z of box n when the belt starts, they never end */
const home = (n: number) => (n < REST.length ? REST[n] : Math.min(REST[REST.length - 1] - GAP * (n - REST.length + 1), START - GAP * (n - REST.length)));
const arrive = (n: number) => (END - home(n)) / SPEED; // s box n is at the end of the rollers

/** calls put(x, y, z, rot, size) for every box · k = 1 playing .. 0 at rest (they glide back to their rest places) */
export function boxesAt(s: number, k: number, deck: Deck, put: (x: number, y: number, z: number, rot: number, size: number) => void) {
  const { belt, rollers, box } = CONVEYOR;
  let gone = 0;
  while (arrive(gone) <= s) gone++;
  // still on the belt
  for (let n = gone, i = 0; ; n++, i++) {
    let z = home(n) + SPEED * s;
    const on = z >= START - 0.001;
    if ((!on || k === 0) && i >= REST.length) break;
    z = Math.max(z, START);
    const back = i < REST.length;
    if (back) z = REST[i] + (z - REST[i]) * k;
    put(belt.from[0], z + box.d / 2 > rollers.from[2] ? rollers.from[1] : belt.from[1], z, box.rotY, back ? (on ? 1 : 1 - k) : k * Math.min(1, 0.2 + (z - START) / 0.4));
  }
  if (k === 0) return;
  // in the air and on the pallet
  const flying = gone > 0 && s - arrive(gone - 1) < LIFT;
  const down = gone - (flying ? 1 : 0);
  let full = Math.floor(down / FULL) * FULL, size = 1;
  if (full > 0 && full === down) {
    const u = (s - arrive(down - 1) - LIFT - WAIT) / FADE;
    if (u < 1) {
      full -= FULL;
      size = 1 - smooth(Math.max(0, u));
    }
  }
  for (let n = full; n < down; n++) {
    const [x, y, z] = place(n, deck);
    put(x, deck.y + (y - deck.y) * size * k, z, deck.rot, size * k);
  }
  if (flying) {
    const [x, y, z] = place(gone - 1, deck), u = smooth((s - arrive(gone - 1)) / LIFT);
    const turn = deck.rot - box.rotY, short = turn - Math.round(turn / Math.PI) * Math.PI; // a box looks the same turned half round
    const y0 = rollers.to[1], top = Math.max(y0, y) + 0.3;
    const up = u < 0.5 ? y0 + (top - y0) * smooth(u * 2) : y + (top - y) * (1 - smooth(u * 2 - 1));
    put(rollers.to[0] + (x - rollers.to[0]) * u, up, END + (z - END) * u, box.rotY + short * u, k);
  }
}
function place(n: number, d: Deck): [number, number, number] {
  const i = n % FULL, a = (i % 2 ? 0.5 : -0.5) * (CONVEYOR.box.d + 0.01), b = (i % 4 < 2 ? -0.5 : 0.5) * (CONVEYOR.box.w + 0.01);
  const c = Math.cos(d.rot), s = Math.sin(d.rot);
  return [d.x + c * a + s * b, d.y + Math.floor(i / 4) * CONVEYOR.box.h, d.z - s * a + c * b];
}
