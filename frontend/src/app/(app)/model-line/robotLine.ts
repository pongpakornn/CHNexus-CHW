// ROBOT LINES (pure, test: robotLine.test.ts): which robot takes from which press and gives to which, and where every arm, part and slide is at time t.
//   Read from the CURRENT machine list: a robot stands in front of a row of presses, takes from the one on its -Z side and gives to the one on its +Z side
//   (office = +Z; a row along X runs to +X). First robot of a line: raw stack · last one: steel bin. A press at the end without its own robot is served by its neighbour.
//   Everything comes from the clock, nothing is added up per frame: a dropped frame or a hidden tab can not lose a part.
import type { Machine } from "./catalog";
import type { CoilOut, CoilPlan, Feed } from "./coilLine";
import type { PressDie } from "./pressRig";
import { reachOf, wristAt, type Pose, type Reach, type Rig } from "./robotRig";

export type Mach = Pick<Machine, "id" | "file" | "cat" | "x" | "y" | "z" | "rotY" | "sx" | "sy" | "sz" | "b">;
/** lineExit.json: the last robot lays the part on a slide that goes through a window in the fence, it runs down to a press that has no robot (world, y = surface under the part) */
export type Exit = { robot: string; press: string; slide: { from: number[]; to: number[]; w: number }; prop?: string };
/** zoneOut.json: the last robot lays the part on a belt / slide through the fence, at its end it falls into a steel bin of the plant (way: y = surface under the part, its first `belt` stretches are a belt; rim, floor: heights in the bin, hx, hz: half its inside, default = steel bin)
 *  press (ZONE K, M) = behind the robot the part goes on to this press and from there into the bin: [slide of lineExit.json ->] [spot welders ->] rack with a queue -> press -> rollers -> bin
 *  no robot (BACK PLATE ASSY): the same way worked by hand, the part comes in over `feed` (rollers to the first welder) and the press leads the line
 *  weld: at = middle of the jig, via = [x, z] the part comes in and leaves over (low, under the electrodes), tips = electrodes at rest (lower end), ring = here it takes the ring it welds on · turn = turned over once before the rack
 *  part = look of the flat plate it is from the last robot press on (PAD, SLOTS: playLines.ts)
 *  rack, out = rollers before / behind the press; where they are missing `way` is that one (the models of the zones read `way`) · rows = the parts stand upright in so many rows along z of the bin
 *  props = which movable prop of the plant (props.json) each of them stands on: follow()
 *  row (goes before a bin): so many parts wait one behind the other on the way, the first one with its middle on the last point; when the next one is laid down the first one leaves and the others slide on */
export type Out = { zone: string; robot?: string; feed?: Exit["slide"]; press?: string; part?: string; weld?: Weld[]; turn?: boolean; rack?: number[][]; out?: number[][]; way: number[][]; belt: number; row?: number; bin?: { x: number; z: number; rot: number; rim: number; floor: number; hx?: number; hz?: number; rows?: number }; props?: { way?: string; rack?: string; out?: string; bin?: string; feed?: string } };
export type Weld = { at: number[]; via: number[]; tips: number[][]; ring?: number[]; prop?: string; ringProp?: string };
export type Prop = { id: string; x: number; z: number }; // props.json: its place in the file, not turned
type Pose2 = Pick<Machine, "x" | "z" | "rotY">;
export type PlayData = { press: Record<string, PressDie>; rig: Record<string, Rig>; feed: Record<string, Feed>; exit?: Exit | null; outs?: Out[]; coilOuts?: CoilOut[] }; // playData.json, by file

/** raw stack (one pile, goes down) or steel bin (layers, fills up) · x, y, z = middle of its board / floor · own = a bin of the plant, not drawn here · late = outAt / flowAt let the part fall, it counts when it lies · hx, hz = half size of a bin that is not the steel bin · nx, nz = parts side by side
 *  small = small parts / scrap of a coil line thrown in (coilLine.ts bitIn), not laid out by slot()
 *  up = the parts stand upright, this is the direction of their top (nx rows with nz parts each) */
export type Pile = { kind: "raw" | "bin"; own?: boolean; late?: boolean; small?: "part" | "scrap"; x: number; y: number; z: number; rot: number; size: number; hx?: number; hz?: number; up?: number[]; r: number; d: number; nx: number; nz: number; cap: number; pitch: number; at: number; mach: number };
export type PressPlan = {
  i: number; // index in the machine list
  x: number; z: number; y: number; // die, world
  open: number; hit: number; // slide offset waiting open / at the bottom (world m, + = up)
  r0: number; d0: number; r1: number; d1: number; // part before / after the stroke
  tin: number; tout: number; // phase the part comes in / is taken out
  front: number[]; // [x, z] world: in front of the opening, an arm out there is outside the press
};
type Hand = { from: number; to: number; r: number; d: number };
type Visit = { at: number; pile: number; s: number }; // pile = index in line.piles, -1 = press
export type RobotPlan = {
  i: number;
  kind: "arm" | "tube" | "beam";
  reach: Reach; // robot space
  path: Float32Array; // yaw, r, y, skew per step (robot space)
  step: number; len: number;
  kt: number[]; ks: number[]; km: number[]; // phase -> place on the path: knots and slopes
  hands: Hand[];
  visits: Visit[];
  speed: number; // fastest, m per period
};
/** the slide to the last press (index in presses) and its bin (index in piles) · at = phase the robot lets go */
export type ExitPlan = { way: number[]; at: number; press: number; pile: number; r: number; d: number };
/** way = x, y, z per point, corners cut round · len = metres to every point · dir = level start, then every stretch */
export type Track = { way: number[]; len: number[]; dir: number[] };
/** one move of a part from phase a to b (counted from the cycle it was laid down in), after it the part lies still until the next one: metres from..to along the track, v = speed at the start (times the mean one)
 *  lift = out of the track: level path, y = height at both ends, up = top of the part at the start, side = it lies on its back (-1), turn = turned over on the way, next + carry = track and speed (m per move) it goes on with */
type Move = { a: number; b: number; way: Track; from: number; to: number; v: number; side: number; lift?: { y: number[]; rise: number; up: number[]; turn: boolean; next?: Track; carry: number } };
/** the whole way of a part behind the robot, by the phase of the line · at = phase the robot lets go · queue = parts that wait on the rack, gap = between their middles, stay = between those behind the press
 *  ring = welder that puts it on · into = cycle the part goes into the press (index in presses), done = phase it lies in the bin (index in piles) */
export type FlowPlan = { part: string; moves: Move[]; welds: Weld[]; ring: number; at: number; queue: number; gap: number; stay: number; into: number; done: number; press: number; pile: number };
/** the way out into the bin (index in piles, -1 = a row on the way), its last point is over the rim
 *  belt = metres on the belt · run = seconds on the way to the rim, time = all until it lies
 *  row = parts waiting (0 = bin), gap = between their middles, brake = where the next one brakes (m), stop = seconds it brakes · mach = machine it belongs to */
export type OutPlan = Track & { belt: number; at: number; pile: number; r: number; d: number; run: number; time: number; row: number; gap: number; brake: number; stop: number; mach: number };
export type Line = { key: string; period: number; robots: RobotPlan[]; presses: PressPlan[]; piles: Pile[]; exit: ExitPlan | null; out?: OutPlan; flow?: FlowPlan; coil?: CoilPlan };

const OVER = 99; // leg target: the slide behind the window, or the way out to a bin
const NEAR = 1, FAR = 3.8, SIDE = 4; // robot in front of the press (m), press along the row (m)
const STEP = 0.02;
export const BIN = "EQ_SteelBin.glb", RIM = 0.99; // the arm lets go just over the edge, the part falls in
const BX = 0.6, BZ = 0.5, FLOOR = 0.16, FULL = 0.8; // half size, floor and fill height of that bin
export const STROKE = [0.83, 0.985]; // all presses of a line stroke in here, every arm is outside
const WORK = 0.82; // the arms are inside the presses only before this
const PICK = 0.1, PLACE = 0.57, PLACE_LATE = 0.71; // phase all robots of a line take / lay down
const QUICK = 0.05; // phase an arm may need to leave the first press or to go into the second one
const DWELL = 0.025;
const LIFT = 0.09; // part over the die on its way in and out
const RUN = 0.2, HOP = 0.06; // phase the part needs down the slide / from that press to its bin
const BELT = 0.4, ROLL = 0.5, FALL = 0.4, BEND = 0.25; // way out: belt (m/s), slide (m/s2), seconds from the rim down into the bin, metres a corner is cut
const GO = 0.35, SHIFT = 0.8; // row: seconds the first part needs to leave / the others then need to slide on
// behind the robot (ZONE K, M): phases [from, to] of every move in its cycle · everything lies still at a whole phase, there a slow line waits
//   weld = electrodes down, ring = it comes onto the part, next = welder to welder, off = welder to rack, roll = end of the roll to the queue, shift = the queue moves on (the first one leaves for the press before that)
//   tin, tout = in and out of the press, row = end of the roll behind it, then one place further every cycle (the one in front first), bin = over the bin, drop = down
const FLOW = { slide: 0.9, weld: [0.28, 0.56], ring: [0.02, 0.22], first: [0.08, 0.26], next: [0.66, 0.88], off: [0.58, 0.8], roll: 0.97, shift: [0.55, 0.71], tin: 0.68, tout: 0.03, row: 0.9, steps: [[0.38, 0.58], [0.3, 0.5]], bin: [0.12, 0.5], drop: 0.6 };
const RISE = 0.14, LOW = 0.04, TURN = 0.3; // m a part is lifted from place to place / under the electrodes / to turn it over
const STAND = 15, LEAN = 0.12; // upright in a bin: parts in one row, how far they lean (rad)
const ROOM = 0.3; // die -> slide: part + lift + cup + rod
const SPEED = { arm: 4.2, beam: 4, tube: 5 }; // fastest the tool may move (m/s); the long tube of a BXP swings further
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const frac = (v: number) => v - Math.floor(v);
const smooth = (v: number) => v * v * (3 - 2 * v);
const wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const toWorld = (m: Mach, lx: number, lz: number): [number, number] => {
  const c = Math.cos(m.rotY), s = Math.sin(m.rotY), x = lx * m.sx, z = lz * m.sz;
  return [m.x + c * x + s * z, m.z - s * x + c * z];
};

const AWAY = 4, GAP = 1; // m: a station moved further is not part of its line any more / a way may end that much further from its bin
/** what a move of prop id does to a point ([x, .., z]) and to an angle · base = props.json, now = the props that are there (without the hidden ones) · null = hidden or too far away */
function shiftOf(base: readonly Prop[], now: ReadonlyMap<string, Pose2>, id?: string): { at: (p: number[]) => number[]; turn: number } | null {
  const b = id && base.find((q) => q.id === id);
  if (!b) return { at: (p) => p, turn: 0 }; // stands fixed
  const m = now.get(b.id);
  if (!m || Math.hypot(m.x - b.x, m.z - b.z) > AWAY) return null;
  const c = Math.cos(m.rotY), s = Math.sin(m.rotY);
  return {
    turn: m.rotY,
    at: (p) => {
      const q = [...p], e = p.length - 1, x = p[0] - b.x, z = p[e] - b.z;
      q[0] = m.x + c * x + s * z;
      q[e] = m.z - s * x + c * z;
      return q;
    },
  };
}
/** the stations of the lines where their props stand now · a line that lost one works without it: its parts go into an ordinary steel bin */
export function follow(data: PlayData, base: readonly Prop[], now: ReadonlyMap<string, Pose2>): PlayData {
  const of = (id?: string) => shiftOf(base, now, id);
  const bin = <T extends { x: number; z: number; rot: number }>(b: T, s: NonNullable<ReturnType<typeof of>>): T => {
    const [x, z] = s.at([b.x, b.z]);
    return { ...b, x, z, rot: b.rot + s.turn };
  };
  // end of the way and its bin went apart: the part would fly
  const apart = (a: { way: number[][]; bin?: { x: number; z: number } }, b: typeof a, most: number) => {
    const gap = (e: typeof a) => (e.bin ? Math.hypot(e.way[e.way.length - 1][0] - e.bin.x, e.way[e.way.length - 1][2] - e.bin.z) : 0);
    return gap(b) > gap(a) + most;
  };
  const x = data.exit, slide = x && of(x.prop);
  return {
    ...data,
    exit: x && slide ? { ...x, slide: { ...x.slide, from: slide.at(x.slide.from), to: slide.at(x.slide.to) } } : null,
    outs: data.outs?.flatMap((e): Out[] => {
      const way = of(e.props?.way), rack = of(e.props?.rack), out = of(e.props?.out), b = of(e.props?.bin), feed = of(e.props?.feed), weld = e.weld?.map((w) => of(w.prop)), rings = e.weld?.map((w) => of(w.ringProp));
      if (!way || !rack || !out || !b || !feed || weld?.includes(null) || rings?.includes(null) || (x && !slide && e.robot === x.robot)) return [];
      const to: Out = {
        ...e, way: e.way.map(way.at), rack: e.rack?.map(rack.at), feed: e.feed && { ...e.feed, from: feed.at(e.feed.from), to: feed.at(e.feed.to) }, out: e.out?.map(out.at), bin: e.bin && bin(e.bin, b),
        weld: e.weld?.map((w, k) => ({ ...w, at: weld![k]!.at(w.at), via: weld![k]!.at(w.via), tips: w.tips.map(weld![k]!.at), ring: w.ring && rings![k]!.at(w.ring) })),
      };
      return !e.press && apart(e, to, GAP) ? [] : [to];
    }),
    coilOuts: data.coilOuts?.flatMap((e) => {
      const ways = e.ways.flatMap((w) => {
        const way = of(w.props?.way), b = of(w.props?.bin);
        const to = way && b && { ...w, way: w.way.map(way.at), bin: bin(w.bin, b) };
        return to && !apart(w, to, 0.3) ? [to] : [];
      });
      return ways.some((w) => !w.scrap) ? [{ ...e, ways }] : [];
    }),
  };
}

type Bot = { i: number; a: number; b: number; da: number; db: number };
type Ends = { robot: number; press: number; slide?: Exit["slide"]; out?: Out };
/** last robots that hand on to a press which has no robot: over the slide of lineExit.json and / or along the stations of zoneOut.json · not when the robot or the press is gone or was moved away */
function exitsOf(M: readonly Mach[], data: PlayData): Ends[] {
  const far = (m: Mach, p: number[]) => Math.hypot(m.x - p[0], m.z - p[p.length - 1]);
  const find = (e: { robot?: string; press?: string }) => ({ robot: M.findIndex((m) => m.id === e.robot && data.rig[m.file]), press: M.findIndex((m) => m.id === e.press && data.press[m.file]) });
  const ends: Ends[] = [], x = data.exit;
  if (x) {
    const q = find(x);
    if (q.robot >= 0 && q.press >= 0 && far(M[q.robot], x.slide.from) < 3.5 && far(M[q.press], x.slide.to) < 2.6) ends.push({ ...q, slide: x.slide });
  }
  for (const e of data.outs ?? []) {
    if (!e.press) continue;
    const q = find(e), on = ends.find((p) => p.robot === q.robot);
    if (q.robot < 0 || q.press < 0 || far(M[q.press], (e.out ?? e.way)[0]) > 3.5) continue;
    if (on?.press === q.press) on.out = e;
    else if (!on && e.robot !== x?.robot && far(M[q.robot], (e.rack ?? e.way)[0]) < 3.5) ends.push({ ...q, out: e });
  }
  return ends;
}
/** way out of the last robot of a line, or null when it was moved away from it */
function outOf(M: readonly Mach[], data: PlayData, i: number) {
  return data.outs?.find((e) => e.robot === M[i].id && !e.press && Math.hypot(M[i].x - e.way[0][0], M[i].z - e.way[0][2]) < 3.5) ?? null;
}
/** robot -> press on its -Z side (a) and +Z side (b), -1 = none */
function pairs(M: readonly Mach[], data: PlayData, skip: number[]): Bot[] {
  const press = M.flatMap((m, i) => (!skip.includes(i) && m.cat === "PRESS" && data.press[m.file] ? [i] : []));
  const bots: Bot[] = [];
  M.forEach((m, i) => {
    if (m.cat !== "ROBOT" || !data.rig[m.file]) return;
    let row = NaN, best = 9;
    const seen: { p: number; lz: number; d: number; rot: number }[] = [];
    for (const p of press) {
      const q = M[p];
      const dx = m.x - q.x, dz = m.z - q.z;
      if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
      const c = Math.cos(q.rotY), s = Math.sin(q.rotY);
      const lz = s * dx + c * dz;
      const d = dirOf(q)[0] * -dx + dirOf(q)[1] * -dz;
      if (lz < NEAR || lz > FAR || Math.abs(d) > SIDE) continue;
      if (!open(m, q, data.press[q.file])) continue;
      seen.push({ p, lz, d, rot: q.rotY });
      if (Math.hypot(lz, d) < best) {
        best = Math.hypot(lz, d);
        row = q.rotY;
      }
    }
    const bot: Bot = { i, a: -1, b: -1, da: 9, db: 9 };
    for (const s of seen) {
      if (Math.abs(wrap(s.rot - row)) > 0.2) continue;
      if (s.d >= -0.25) {
        if (s.d < bot.db) Object.assign(bot, { b: s.p, db: s.d });
      } else if (-s.d < bot.da) Object.assign(bot, { a: s.p, da: -s.d });
    }
    if (bot.a >= 0 || bot.b >= 0) bots.push(bot);
  });
  // one robot per side of a press: the nearest
  for (const x of bots)
    for (const y of bots) {
      if (x === y) continue;
      if (x.b >= 0 && x.b === y.b) (x.db <= y.db ? y : x).b = -1;
      if (x.a >= 0 && x.a === y.a) (x.da <= y.da ? y : x).a = -1;
    }
  return bots.filter((b) => b.a >= 0 || b.b >= 0);
}
/** how far the straight line robot -> die is free (robot to the first thing on the press), and the length of the line */
function sight(m: Mach, q: Mach, die: PressDie): [number, number] {
  const c = Math.cos(q.rotY), s = Math.sin(q.rotY), dx = m.x - q.x, dz = m.z - q.z;
  const lx = (c * dx - s * dz) / q.sx, lz = (s * dx + c * dz) / q.sz;
  const len = Math.hypot(lx - die.x, lz - die.z);
  for (let k = 0; k < len; k += 0.05) {
    const x = lx + ((die.x - lx) * k) / len, z = lz + ((die.z - lz) * k) / len;
    if (z < (die.sky[Math.floor((x + 2.2) / 0.2)] ?? -9)) return [k, len];
  }
  return [len, len];
}
/** metres of the line (x0, z0) -> (x1, z1) that run through what stands on the press (world) */
function blocked(q: Mach, die: PressDie, x0: number, z0: number, x1: number, z1: number) {
  const c = Math.cos(q.rotY), s = Math.sin(q.rotY), len = Math.hypot(x1 - x0, z1 - z0);
  let n = 0;
  for (let k = 0.1; k <= len; k += 0.03) {
    const dx = x0 + ((x1 - x0) * k) / len - q.x, dz = z0 + ((z1 - z0) * k) / len - q.z;
    if ((s * dx + c * dz) / q.sz < (die.sky[Math.floor(((c * dx - s * dz) / q.sx + 2.2) / 0.2)] ?? -9)) n += 0.03;
  }
  return n;
}
/** the way to the die goes through the front opening, not through a column */
function open(m: Mach, q: Mach, die: PressDie) {
  const [free, len] = sight(m, q, die);
  const c = Math.cos(q.rotY), s = Math.sin(q.rotY);
  const lx = c * (m.x - q.x) - s * (m.z - q.z);
  const at = (lx / q.sx - die.x) * (1 - free / len); // where it is stopped, sideways from the die
  return Math.abs(at) < Math.max(die.hx + 0.35, 1.1);
}
/** direction a row of presses runs (world x, z) */
function dirOf(q: Mach): [number, number] {
  const x = Math.cos(q.rotY), z = -Math.sin(q.rotY);
  const s = Math.abs(z) > 0.7 ? Math.sign(z) : Math.sign(x);
  return [x * s, z * s];
}

export function buildLines(M: readonly Mach[], data: PlayData): Line[] {
  const ends = exitsOf(M, data), hand = handOf(M, data);
  const bots = pairs(M, data, [...ends, ...hand].map((e) => e.press));
  // a way out beside the last press: the robot lays there and does not feed that press, it is worked by hand
  for (const b of bots) if (b.a >= 0 && b.b >= 0 && !bots.some((q) => q.a === b.b) && outOf(M, data, b.i)) b.b = -1;
  const inOf = new Map(bots.filter((b) => b.b >= 0).map((b) => [b.b, b]));
  const from = new Map(bots.filter((b) => b.a >= 0).map((b) => [b.a, b]));
  const taken: Pile[] = [];
  return bots
    .filter((b) => b.a < 0 || !inOf.has(b.a))
    .map((first) => {
      const chain: Bot[] = [];
      for (let b: Bot | undefined = first; b && !chain.includes(b); b = b.b >= 0 ? from.get(b.b) : undefined) chain.push(b);
      const end = chain[chain.length - 1];
      const ex = (end.b < 0 && ends.find((e) => e.robot === end.i)) || null;
      return makeLine(M, data, chain, taken, ex, end.b < 0 ? (ex ? (ex.out ?? null) : outOf(M, data, end.i)) : null);
    })
    .concat(hand.map((h) => makeLine(M, data, [], taken, h, h.out!)));
}
/** lines without a robot (zoneOut.json entry with a press and no robot): the press is still there, near the start of its rollers */
function handOf(M: readonly Mach[], data: PlayData): Ends[] {
  return (data.outs ?? []).flatMap((e) => {
    const press = e.robot || !e.press ? -1 : M.findIndex((m) => m.id === e.press && data.press[m.file]);
    return press >= 0 && Math.hypot(M[press].x - (e.out ?? e.way)[0][0], M[press].z - (e.out ?? e.way)[0][2]) < 3.5 ? [{ robot: -1, press, out: e }] : [];
  });
}

/** a place an arm goes to: robot-centred target, the way in, and what it is */
type Spot = { x: number; z: number; y: number; fx: number; fz: number; press: boolean; pile: number; skew: number; up?: number };

function makeLine(M: readonly Mach[], data: PlayData, chain: Bot[], taken: Pile[], exit: Ends | null, out: Out | null): Line {
  const lay = exit?.slide?.from ?? (out?.rack ?? out?.way)?.[0]; // the last robot lays the part here instead of into a bin beside it
  const order: number[] = [];
  if (chain.length && chain[0].a >= 0) order.push(chain[0].a);
  for (const b of chain) if (b.b >= 0) order.push(b.b);
  const last = order.length; // presses the robots serve
  if (exit) order.push(exit.press);
  // size of the part: small enough for every die it meets, a little smaller and deeper after every press
  const limit = order.map((p, k) => (clamp(0.95 * Math.min(data.press[M[p].file].hx, data.press[M[p].file].hz), 0.15, 0.33) * Math.abs(M[p].sx)) / 0.96 ** k);
  const r = Math.min(0.33, ...limit);
  const rad = (k: number) => r * 0.96 ** k;
  // behind the robots of ZONE K and M it is a flat plate with a low rim
  const dep = (k: number) => (exit && out && k >= last ? r * 0.17 : k === 0 ? 0.012 : Math.min(0.11, 0.02 + 0.025 * k) * Math.min(1, r / 0.28));
  const tube = chain.some((b) => data.rig[M[b.i].file].tube);

  const presses: PressPlan[] = order.map((p, k) => {
    const m = M[p], q = data.press[m.file];
    const near = chain.filter((b) => b.a === p || b.b === p).map((b) => ((M[b.i].x - m.x) * Math.cos(m.rotY) - (M[b.i].z - m.z) * Math.sin(m.rotY)) / m.sx);
    // flat bed: the part lies a little to the side of the robot that has to reach further round the column
    const free = Math.min(0.4, q.hx - r - 0.3);
    const x = q.x + (free > 0.05 && near.length === 2 ? clamp(-0.26 * (near[0] + near[1]), -free, free) : 0);
    let front = q.z + q.hz;
    q.sky.forEach((z, b) => {
      if (Math.abs(-2.2 + (b + 0.5) * 0.2 - x) < rad(k) / m.sx + 0.25) front = Math.max(front, z);
    });
    const [wx, wz] = toWorld(m, x, q.z);
    // a sliding beam can not go down to a low die: the slide waits above its rod
    const bar = Math.max(0, ...chain.filter((b) => b.a === p || b.b === p).map((b) => (data.rig[M[b.i].file].kind === "beam" ? data.rig[M[b.i].file].j5.y * M[b.i].sy + 0.07 : 0)));
    const open = Math.max(0, bar - q.up * m.sy, q.y * m.sy + dep(k + 1) + ROOM + (tube ? 0.12 : 0) - q.up * m.sy);
    return {
      i: p, x: wx, z: wz, y: q.y * m.sy, open, hit: q.y * m.sy + dep(k + 1) + 0.004 - q.up * m.sy,
      r0: rad(k), d0: dep(k), r1: rad(k + 1), d1: dep(k + 1), tin: 0, tout: 0,
      front: toWorld(m, x, front + (rad(k) + 0.06) / m.sz),
    };
  });
  const piles: Pile[] = [];

  // a robot with two trips empties its second press late: then the whole line lays down late
  const double = chain.length > 0 && (chain[0].a >= 0 || chain[chain.length - 1].b >= 0);
  const robots = chain.map((b, n): RobotPlan => {
    const m = M[b.i], rig = data.rig[m.file];
    const A = b.a >= 0 ? order.indexOf(b.a) : -1;
    const B = b.b >= 0 ? order.indexOf(b.b) : -1;
    const row = M[B >= 0 ? b.b : b.a];
    const along = dirOf(row);
    const face = Math.atan2(-Math.sin(row.rotY), -Math.cos(row.rotY)); // world yaw towards the presses
    const side = Math.sign(wrap(Math.atan2(along[0], along[1]) - face)); // yaw sign of the +Z side
    const pile = (kind: Pile["kind"]) => {
      const k = kind === "raw" ? 0 : last;
      const p = place(M, b.i, rig, kind, rad(k), dep(k), face, (kind === "raw" ? -1 : 1) * side, taken);
      taken.push(p);
      return piles.push(p) - 1;
    };
    // what it carries, in this order: last press -> bin, then press -> press, then raw -> first press (a press is always emptied before it is filled)
    const legs: [number, number, number][] = []; // from, to (press index, or -1 - pile), stage of the part
    const lastB = B === last - 1 && B >= 0 && !chain.some((c) => c.a === order[B]);
    const firstA = A === 0 && !chain.some((c) => c.b === order[0]);
    const over = lay && n === chain.length - 1;
    if (lastB) legs.push([B, -1 - pile("bin"), last]);
    if (A >= 0) legs.push([A, B >= 0 ? B : over ? OVER : -1 - pile("bin"), A + 1]);
    if (A < 0) legs.push([-1 - pile("raw"), B, 0]);
    else if (firstA) legs.push([-1 - pile("raw"), A, 0]);

    // free radius between the presses: the arm is pulled in to r0 before it turns
    let free = 9;
    for (const c of M) {
      const q = c.cat === "PRESS" ? data.press[c.file] : undefined;
      if (!q || Math.abs(c.x - m.x) > 7 || Math.abs(c.z - m.z) > 7) continue;
      q.sky.forEach((z, k) => {
        if (z < -5) return;
        const [x, w] = toWorld(c, -2.2 + (k + 0.5) * 0.2, z);
        free = Math.min(free, Math.hypot(x - m.x, w - m.z) - 0.08);
      });
    }
    const kind = rig.tube ? "tube" : rig.kind;
    const turnR = kind === "tube" ? clamp(free - r - 0.04, 1.05, 1.4) : clamp(free - r - 0.04, 0.27 + r, 0.85);
    const spot = (k: number, stage: number): Spot => {
      if (k >= 0 && k !== OVER) {
        const p = presses[k];
        return { x: p.x - m.x, z: p.z - m.z, y: p.y + dep(stage), fx: p.front[0] - m.x, fz: p.front[1] - m.z, press: true, pile: -1, skew: 0 };
      }
      if (k === OVER && lay) {
        // the last stretch is straight, low over the slide
        const x = lay[0] - m.x, z = lay[2] - m.z, q = 1 - 0.4 / Math.max(0.01, Math.hypot(x, z)), y = lay[1] + dep(stage);
        return { x, z, y, fx: x * q, fz: z * q, up: y + LIFT, press: false, pile: -1, skew: 0 };
      }
      const p = piles[-1 - k];
      return { x: p.x - m.x, z: p.z - m.z, y: (p.kind === "bin" ? RIM : p.y) + dep(stage), fx: p.x - m.x, fz: p.z - m.z, press: false, pile: -1 - k, skew: 0 };
    };
    const spots = legs.flatMap(([f, t, s]) => [spot(f, s), spot(t, s)]);
    const high = Math.max(...spots.map((s) => s.y)) + 0.2;
    const radius = (q: Spot) => Math.hypot(q.x, q.z) / m.sx;
    const wMax = Math.max(0.6, Math.min(...[b.a, b.b].filter((p) => p >= 0).map((p) => sight(m, M[p], data.press[M[p].file])[0] * M[p].sx - 0.12))) / m.sx;
    const turn = Math.min(turnR, ...spots.map((q) => Math.min(radius(q), Math.hypot(q.fx, q.fz) / m.sx) * m.sx));
    const reach = reachOf(rig, turn / m.sx, Math.max(...spots.map(radius)) + 0.05, Math.max(...spots.map((q) => q.y + (q.press ? LIFT : 0))) / m.sy, wMax);
    // a press far to the side: the arm turns a bit more to its front and the rod goes in past the column
    if (kind === "arm")
      spots.forEach((q, n) => {
        const [f, t] = legs[n >> 1];
        const k = n % 2 ? t : f;
        if (k < 0 || k === OVER) return;
        const c = M[order[k]], die = data.press[c.file];
        let best = 9;
        for (let a = 0; a <= 40 && best > 0; a += 2.5)
          for (const s of [1, -1]) {
            const skew = (s * a * Math.PI) / 180;
            const yaw = Math.atan2(q.x, q.z) + skew, w = (wristAt(reach, radius(q)) + rig.a.z) * m.sx;
            const bad = blocked(c, die, q.x + m.x, q.z + m.z, m.x + w * Math.sin(yaw), m.z + w * Math.cos(yaw)) + a * 1e-4;
            if (bad < best - (a ? 0.011 : 0)) {
              best = bad;
              q.skew = skew;
            }
            if (bad < 0.005) best = 0;
          }
      });
    return walk(m, b.i, kind, legs.map((l) => ({ from: 0, to: 0, r: rad(l[2]), d: dep(l[2]) })), spots, turnR, high, face, double ? PLACE_LATE : PLACE, reach, over && exit?.slide ? M.filter((c, k) => k !== b.i && c.cat !== "" && c.file && Math.hypot(c.x - m.x, c.z - m.z) < 5) : []);
  });

  // phases the parts change hands
  let into0 = chain.length ? 0 : PLACE; // by hand: the part is put on the feed when a robot would lay it, never at a whole phase
  chain.forEach((b, n) => {
    const A = b.a >= 0 ? order.indexOf(b.a) : -1, B = b.b >= 0 ? order.indexOf(b.b) : -1;
    const p = robots[n];
    p.hands.forEach((h, k) => {
      const [f, t] = [p.visits[k * 2], p.visits[k * 2 + 1]];
      if (lay && n === chain.length - 1 && k === p.hands.length - 1) into0 = h.to;
      const into = t.pile < 0 && !(lay && B < 0) ? (f.pile >= 0 && A >= 0 ? A : B) : -1;
      const out = f.pile < 0 ? (t.pile >= 0 && B >= 0 && k === 0 ? B : A) : -1;
      if (into >= 0) presses[into].tin = h.to;
      if (out >= 0) presses[out].tout = h.from;
      if (f.pile >= 0) piles[f.pile].at = h.from;
      if (t.pile >= 0) piles[t.pile].at = h.to;
    });
  });
  const period = clamp(Math.max(...robots.map((p) => p.speed / SPEED[p.kind])), 6, 12);
  let plan: ExitPlan | null = null;
  if (exit) {
    const p = presses[last];
    p.tin = into0 + RUN;
    p.tout = 0.03;
    if (exit.slide) plan = { way: [...exit.slide.from, ...exit.slide.to, p.x, p.y, p.z], at: into0, press: last, pile: piles.length, r: rad(last), d: dep(last) };
  }
  const rest = !out ? {} : exit ? { flow: flowPlan(out, exit.slide ?? out.feed, presses[last], last, into0, piles, taken) } : { out: outPlan(out, chain[chain.length - 1].i, rad(last), dep(last), into0, piles, taken) };
  if (exit && !out) {
    const p = presses[last], th = M[exit.press].rotY;
    // the bin stands on the right hand of who looks at the front of the press
    const pile = place(M, exit.press, null, "bin", rad(last + 1), dep(last + 1), Math.atan2(Math.cos(th), -Math.sin(th)), 1, taken, M[exit.press].b[3] * M[exit.press].sx + BZ + 0.6);
    taken.push(pile);
    piles.push(pile);
    pile.at = p.tout + HOP;
  }
  return { key: M[chain.length ? chain[0].i : exit!.press].id, period, robots, presses, piles, exit: plan, ...rest };
}

/** the bin of the plant at the end of a way out */
function ownBin(e: Out, mach: number, r: number, d: number, at: number, piles: Pile[], taken: Pile[]): Pile {
  const { x, z, rot, rim, floor, hx = BX, hz = BZ, rows } = e.bin!;
  const pile: Pile = { kind: "bin", own: true, late: true, x, z, rot, y: floor, size: hx * 2, hx, hz, r, d, ...fill(r, d, rim - 0.02 - floor, hx, hz), at, mach };
  if (rows) {
    // close together along the bin, half a place between one row and the next
    const c = Math.cos(LEAN);
    Object.assign(pile, { nx: rows, nz: STAND, cap: rows * STAND, pitch: (hz * 2 - d - 2 * r * LEAN - 0.04) / (STAND - 0.5), up: [Math.sin(rot) * c, (e.turn ? -1 : 1) * Math.sin(LEAN), Math.cos(rot) * c] });
  }
  taken.push(pile);
  piles.push(pile);
  return pile;
}
/** the way with one more point over the rim of the bin (from there the part falls) */
function overRim(way: number[][], p: Pile): number[][] {
  const [px, py, pz] = way[way.length - 1], dx = px - p.x, dz = pz - p.z, co = Math.cos(p.rot), si = Math.sin(p.rot);
  const k = Math.min(1, 1 / Math.max(Math.abs(co * dx - si * dz) / p.hx!, Math.abs(si * dx + co * dz) / p.hz!));
  return [...way, [p.x + dx * k, py, p.z + dz * k]];
}
/** belt = metres to the corner of that number */
export function track(raw: number[][], corner = 0): Track & { belt: number } {
  // corners are cut round
  const way = [raw[0]];
  let mid = 0;
  for (let n = 1; n < raw.length - 1; n++) {
    const [a, b, c] = [raw[n - 1], raw[n], raw[n + 1]];
    const cut = (q: number[]) => Math.min(BEND, Math.hypot(q[0] - b[0], q[2] - b[2]) * 0.45) / Math.hypot(q[0] - b[0], q[2] - b[2]);
    const [u, v] = [cut(a), cut(c)];
    for (let t = 0; t <= 6; t++) {
      const f = t / 6, p = (1 - f) * (1 - f) * u, q = f * f * v;
      way.push(b.map((w, i) => w + (a[i] - w) * p + (c[i] - w) * q));
    }
    if (n === corner) mid = way.length - 4;
  }
  way.push(raw[raw.length - 1]);
  const len = [0], dir: number[] = [];
  for (let n = 1; n < way.length; n++) {
    const [a, b] = [way[n - 1], way[n]], l = Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    const v = b.map((q, c) => (q - a[c]) / l);
    if (n === 1) dir.push(v[0] / Math.hypot(v[0], v[2]), 0, v[2] / Math.hypot(v[0], v[2]));
    dir.push(...v);
    len.push(len[n - 1] + l);
  }
  return { way: way.flat(), len, dir, belt: len[mid] };
}

/** the whole way of a part behind the robot, as a list of moves */
function flowPlan(e: Out, slide: Exit["slide"] | undefined, p: PressPlan, press: number, at: number, piles: Pile[], taken: Pile[]): FlowPlan {
  const F = FLOW, welds = e.weld ?? [], W = welds.length, rack = track(e.rack ?? e.way), out = track(e.out ?? e.way);
  const total = (q: Track) => q.len[q.len.length - 1], end = (q: Track) => q.way.slice(-3);
  const gap = p.r0 * 2.04, L = total(rack);
  // as many as fit: the last place is free again before the next one is put down (FLOW.shift)
  const queue = clamp(Math.floor((W ? L : L - p.r0 * 2.2) / gap + 0.02) + 1, 1, e.row ?? 4), into = queue + W;
  const moves: Move[] = [];
  let side = 1, up = [0, 1, 0];
  const roll = (a: number, b: number, way: Track, from: number, to: number, v = 0) => {
    moves.push({ a, b, way, from, to, v, side });
    const [x, y, z] = way.dir.slice(-3), f = Math.hypot(x, z);
    up = [(-x * y * side) / f, f * side, (-z * y * side) / f];
  };
  const lift = (a: number, b: number, from: number[], via: number[][], to: number[], rise: number, turn = false, next?: Track, speed = 0) => {
    const way = track([from, ...via, to].map((q) => [q[0], 0, q[q.length - 1]]));
    moves.push({ a, b, way, from: 0, to: total(way), v: 0, side, lift: { y: [from[1], to[1]], rise, up, turn, next, carry: speed * (b - a) } });
    if (turn) side = -side;
    up = [0, side, 0];
  };
  let from = rack.way.slice(0, 3), via: number[][] = [];
  if (slide) {
    const s = track([slide.from, slide.to]);
    roll(at, F.slide, s, 0, total(s));
    from = end(s);
  }
  welds.forEach((w, k) => {
    const [a, b] = k ? F.next : F.first;
    lift(k + (k ? 0 : 1) + a, k + (k ? 0 : 1) + b, from, [...via, w.via], w.at, k ? LOW * 2 : LOW); // from one to the next: over the tote of rings
    from = w.at;
    via = [w.via];
  });
  const far = Math.max(0, L - (queue - 1) * gap);
  const v = W ? 0.8 : 0, put = W ? W + F.off[1] : at;
  if (W) lift(W + F.off[0], put, from, via, rack.way.slice(0, 3), e.turn ? TURN : LOW, e.turn, rack, (v * far) / (F.roll - F.off[1]));
  roll(put, W + F.roll, rack, 0, far, v);
  for (let k = 1; k < queue; k++) roll(W + k + F.shift[0], W + k + F.shift[1], rack, far + (k - 1) * gap, far + k * gap);
  const die = [p.x, p.y, p.z], far2 = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[a.length - 1] - b[b.length - 1]);
  // a longer way to the press takes longer
  const time = (a: number[]) => clamp((far2(a, p.front) + far2(p.front, die)) * 0.09, 0.18, 0.28);
  p.tin = F.tin;
  p.tout = F.tout;
  lift(into + F.tin - time(end(rack)), into + F.tin, end(rack), [p.front], die, RISE);
  // three lie on the rollers behind it, the first one at the end
  const l = total(out), stay = Math.min(0.6, l / 3), lies = into + 1 + F.tout + time(out.way.slice(0, 3)), v1 = 0.6;
  lift(into + 1 + F.tout, lies, die, [p.front], out.way.slice(0, 3), RISE, false, out, (v1 * (l - 2 * stay)) / (into + 1 + F.row - lies));
  roll(lies, into + 1 + F.row, out, 0, l - 2 * stay, v1);
  F.steps.forEach(([a, b], k) => roll(into + 2 + k + a, into + 2 + k + b, out, l - (2 - k) * stay, l - (1 - k) * stay));
  const done = into + 2 + F.steps.length + F.drop, bin = ownBin(e, p.i, p.r1, p.d1, F.drop, piles, taken);
  // the last one: place and height come from the bin
  lift(done - F.drop + F.bin[0], done - F.drop + F.bin[1], end(out), [], [bin.x, e.bin!.rim + p.r1 + 0.04 - p.d1 / 2, bin.z], 0);
  return { part: e.part ?? "PAD", moves, welds, ring: welds.findIndex((w) => w.ring), at, queue, gap, stay, into, done, press, pile: piles.length - 1 };
}

function outPlan(e: Out, mach: number, r: number, d: number, at: number, piles: Pile[], taken: Pile[]): OutPlan {
  const { way, len, dir, belt } = track(e.bin && !e.row ? overRim(e.way, ownBin(e, mach, r, d, at, piles, taken)) : e.way, e.belt), v0 = belt ? BELT : 0;
  // row: as many as fit behind the place of the hand, the next one comes to a soft stop behind the last of them
  const full = len[len.length - 1], gap = r * 2.04, row = e.bin && !e.row ? 0 : clamp(e.row ?? 1, 1, Math.max(1, Math.floor((full - belt - r * 2.2) / gap) + 1));
  const brake = row ? full - (row - 1) * gap - (full - (row - 1) * gap - belt) * 0.25 : full;
  const fast = Math.sqrt(v0 * v0 + 2 * ROLL * (brake - belt)), stop = row ? (2 * (full - (row - 1) * gap - brake)) / fast : 0;
  const run = belt / BELT + (fast - v0) / ROLL;
  return { way, len, dir, belt, at, pile: row ? -1 : piles.length - 1, r, d, run, time: run + (row ? stop : FALL), row, gap, brake, stop, mach };
}

/** free place for a bin / raw stack next to the robot, on its own side of the row (rig null: next to a press, in direction face) */
export function place(M: readonly Mach[], i: number, rig: Rig | null, kind: Pile["kind"], r: number, d: number, face: number, side: number, taken: Pile[], start = 1.2): Pile {
  const m = M[i];
  const raw = kind === "raw", hx = raw ? r + 0.06 : BX, hz = raw ? hx : BZ;
  const near = M.filter((c) => c.file && Math.abs(c.x - m.x) < 9 && Math.abs(c.z - m.z) < 9);
  // empty bins of the plant within reach: one that stands about where ours would is the one that is filled (not one with another bin on top)
  const mine = raw ? [] : near.filter((c) => c.file === BIN && c.y < 0.1 && (!rig || Math.hypot(c.x - m.x, c.z - m.z) < 2.3)
    && !near.some((q) => q !== c && q.y > 0.3 && Math.hypot(q.x - c.x, q.z - c.z) < 0.5) && !taken.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < 0.5));
  const gap = (px: number, pz: number) => {
    let g = 9;
    const box = (c: Mach, b: number[]) => {
      const co = Math.cos(c.rotY), si = Math.sin(c.rotY), dx = px - c.x, dz = pz - c.z;
      const x = (co * dx - si * dz) / c.sx, z = (si * dx + co * dz) / c.sz;
      g = Math.min(g, Math.hypot(Math.max(b[0] - x, 0, x - b[3]), Math.max(b[2] - z, 0, z - b[5])));
    };
    for (const c of near) if (!mine.includes(c)) box(c, c === m && rig ? [Math.max(c.b[0], -0.55), 0, c.b[2], Math.min(c.b[3], 1.1), 0, Math.min(c.b[5], 0.5)] : c.b);
    for (const t of taken) g = Math.min(g, Math.hypot(px - t.x, pz - t.z) - t.size * 0.7);
    return g;
  };
  let best = { x: 0, z: 0, g: -9, rot: 0 };
  const from = !rig ? start : hx + (rig.tube ? 0.75 : 0.45);
  search: for (let R = from; R < from + (rig ? 1.3 : 2.4); R += 0.15)
    for (const a of !rig ? [0, 10, -10, 20, -20, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90] : [100, 90, 110, 80, 120, 130, 70, 140, 150, 60, 160]) {
      const yaw = face + (side * a * Math.PI) / 180;
      const x = m.x + R * Math.sin(yaw), z = m.z + R * Math.cos(yaw);
      let g = 9;
      for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, -0.5, 0, 0.5, 1]) g = Math.min(g, gap(x + u * hx * Math.cos(face) + v * hz * Math.sin(face), z - u * hx * Math.sin(face) + v * hz * Math.cos(face)));
      if (g > best.g) best = { x, z, g, rot: face };
      if (g > 0.06) break search;
    }
  if (raw) return { kind, x: best.x, z: best.z, y: 0.6, rot: best.rot, size: hx * 2, r, d, nx: 1, nz: 1, cap: 24, pitch: 0.013, at: 0, mach: i };
  const far = (c: Mach) => Math.hypot(c.x - best.x, c.z - best.z);
  const own = mine.filter((c) => far(c) < 1.6).sort((a, b) => far(a) - far(b))[0];
  return {
    kind, ...(own ? { own: true, x: own.x, z: own.z, rot: own.rotY } : { x: best.x, z: best.z, rot: best.rot }), y: FLOOR, size: BX * 2, r, d, ...fill(r, d, FULL - FLOOR), at: 0, mach: i,
  };
}
/** how many parts go into a bin h high, side by side and in all, and how high each layer is */
function fill(r: number, d: number, h: number, hx = BX, hz = BZ) {
  const pitch = Math.max(0.02, d * 0.45), nx = Math.max(1, Math.floor((hx - 0.06) / r)), nz = Math.max(1, Math.floor((hz - 0.06) / r));
  return { nx, nz, cap: nx * nz * Math.max(1, Math.min(Math.floor((h - d) / pitch), Math.max(3, Math.floor(40 / (nx * nz))))), pitch };
}
/** place number at of n across a bin: spread over it, every layer a little turned against the one under it, thrown in, not laid out */
function across(r: number, n: number, at: number, half: number, odd: number) {
  const w = Math.min(half - 0.05 - r, n > 1 ? r * 1.05 * (n - 1) : 0.15);
  return w * (n > 1 ? (at / (n - 1)) * 2 - 1 : Math.sin(odd * 2)) + 0.012 * Math.sin(odd * 7);
}
/** offset of visit n of a pile from its middle: [along x, up, along z] of the pile */
export function slot(p: Pile, n: number, out: Float32Array) {
  const k = ((n % p.cap) + p.cap) % p.cap;
  if (p.kind === "raw") {
    out[0] = out[2] = 0;
    out[1] = (p.cap - 1 - k) * p.pitch;
  } else if (p.up) {
    // row by row · out[1] = as if it lay flat round its middle, like flowAt
    const row = Math.floor(k / p.nz), u = (row - (p.nx - 1) / 2) * Math.min(p.r * 2 + 0.03, (p.hx! - p.r - 0.005) / Math.max(1, (p.nx - 1) / 2)), v = ((k % p.nz) - (p.nz - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * p.pitch;
    const co = Math.cos(p.rot), si = Math.sin(p.rot);
    out[0] = co * u + si * v;
    out[2] = co * v - si * u;
    out[1] = p.r - p.d / 2;
  } else {
    const all = p.nx * p.nz, i = k % all;
    const u = across(p.r, p.nx, i % p.nx, p.hx ?? BX, k + 0.3), v = across(p.r, p.nz, Math.floor(i / p.nx), p.hz ?? BZ, k * 1.7);
    const co = Math.cos(p.rot), si = Math.sin(p.rot);
    out[0] = co * u + si * v;
    out[2] = co * v - si * u;
    out[1] = Math.floor(k / all) * p.pitch;
  }
}

/** the round trip of one robot: path (yaw, r, y) and the clock that drives it */
function walk(m: Mach, i: number, kind: RobotPlan["kind"], hands: Hand[], spots: Spot[], turnR: number, high: number, face: number, place: number, reach: Reach, near: Mach[]): RobotPlan {
  const pts: number[] = []; // yaw (from face), r, y, skew
  const mark: number[] = []; // index in pts of every stop
  const out: number[] = []; // index where the arm is clear of the press again after stop k
  const into: number[] = []; // index where it enters the press of stop k
  const polar = (x: number, z: number): [number, number] => [wrap(Math.atan2(x, z) - face), Math.hypot(x, z)];
  let full = 0; // whole turns made so far
  const line = (x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, k0 = 0, k1 = k0) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0, y1 - y0) / STEP));
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      const [a, q] = polar(x0 + (x1 - x0) * u, z0 + (z1 - z0) * u);
      pts.push(a + full, q, y0 + (y1 - y0) * u, k0 + (k1 - k0) * smooth(u));
    }
  };
  const n = spots.length;
  const c = spots.map((s) => {
    const [a, q] = polar(s.fx, s.fz);
    const R = Math.min(turnR, q);
    return { a, R, x: R * Math.sin(a + face), z: R * Math.cos(a + face) };
  });
  // turns the short way, or the long way round when another machine stands there (near)
  const hits = (a: number, d: number, R: number) => {
    let bad = 0;
    for (let u = 0.1; u < 0.95; u += 0.1)
      for (const b of near) {
        const yaw = a + d * u + face, px = m.x + R * Math.sin(yaw) - b.x, pz = m.z + R * Math.cos(yaw) - b.z;
        const co = Math.cos(b.rotY), si = Math.sin(b.rotY), x = co * px - si * pz, z = si * px + co * pz;
        if (Math.hypot(Math.max(b.b[0] - x, 0, x - b.b[3]), Math.max(b.b[2] - z, 0, z - b.b[5])) < hands[0].r + 0.1) bad++;
      }
    return bad;
  };
  const turnBy = (a: number, b: number, R: number) => {
    const d = b - a, o = d - Math.sign(d) * 2 * Math.PI;
    return near.length && hits(a, o, R) < hits(a, d, R) ? o : d;
  };
  const up = (s: Spot) => s.up ?? (s.press ? s.y + LIFT : high);
  const gate = (s: Spot) => s.press || s.up !== undefined; // has a way in (fx, fz)
  {
    const [a, q] = polar(spots[0].x, spots[0].z);
    pts.push(a, q, spots[0].y, spots[0].skew);
  }
  for (let k = 0; k < n; k++) {
    const s = spots[k], t = spots[(k + 1) % n], cs = c[k], ct = c[(k + 1) % n];
    mark.push(pts.length / 4 - 1);
    line(s.x, s.z, s.y, s.x, s.z, up(s), s.skew);
    if (gate(s)) line(s.x, s.z, up(s), s.fx, s.fz, up(s), s.skew, 0);
    out.push(pts.length / 4 - 1);
    line(gate(s) ? s.fx : s.x, gate(s) ? s.fz : s.z, up(s), cs.x, cs.z, high);
    const by = turnBy(cs.a, ct.a, Math.max(cs.R, ct.R));
    const arc = Math.max(1, Math.ceil((Math.abs(by) * turnR) / STEP));
    for (let q = 1; q <= arc; q++) pts.push(cs.a + full + (by * q) / arc, cs.R + ((ct.R - cs.R) * q) / arc, high, 0);
    full += by - (ct.a - cs.a);
    line(ct.x, ct.z, high, gate(t) ? t.fx : t.x, gate(t) ? t.fz : t.z, up(t));
    into.push(pts.length / 4 - 1);
    if (gate(t)) line(t.fx, t.fz, up(t), t.x, t.z, up(t), 0, t.skew);
    line(t.x, t.z, up(t), t.x, t.z, t.y, t.skew);
  }
  // round the corners, but not the stops (they stay exact, and the last centimetres stay vertical)
  const N = pts.length / 4;
  const stop = [...mark, N - 1];
  let P = Float64Array.from(pts), Q = P.slice();
  for (let pass = 0; pass < 12; pass++) {
    let s = 0;
    for (let k = 1; k < N - 1; k++) {
      while (stop[s + 1] <= k) s++;
      const w = Math.min(3, k - stop[s], stop[s + 1] - k), n = 2 * w + 1;
      let a = 0, b = 0, c = 0, d = 0;
      for (let q = (k - w) * 4; q <= (k + w) * 4; q += 4) {
        a += P[q];
        b += P[q + 1];
        c += P[q + 2];
        d += P[q + 3];
      }
      Q[k * 4] = a / n;
      Q[k * 4 + 1] = b / n;
      Q[k * 4 + 2] = c / n;
      Q[k * 4 + 3] = d / n;
    }
    [P, Q] = [Q, P];
  }
  // even steps by length (turning counts as at least 0.9 m of radius: J1 is slow)
  const len = new Float64Array(N);
  for (let k = 1; k < N; k++) {
    const d = (e: number) => P[k * 4 + e] - P[k * 4 - 4 + e];
    len[k] = len[k - 1] + Math.hypot(d(1), d(2), d(0) * Math.max(0.9, P[k * 4 + 1]));
  }
  const L = len[N - 1];
  const K = Math.ceil(L / STEP);
  const path = new Float32Array((K + 1) * 4);
  for (let k = 0, q = 1; k <= K; k++) {
    const s = (L * k) / K;
    while (q < N - 1 && len[q] < s) q++;
    const u = clamp((s - len[q - 1]) / Math.max(1e-9, len[q] - len[q - 1]), 0, 1);
    for (let e = 0; e < 4; e++) path[k * 4 + e] = P[q * 4 - 4 + e] + (P[q * 4 + e] - P[q * 4 - 4 + e]) * u;
  }
  for (let k = 0; k <= K; k++) {
    path[k * 4] += face - m.rotY;
    path[k * 4 + 1] /= m.sx;
    path[k * 4 + 2] /= m.sy;
  }
  // clock: phase 0 = all presses are up, the arm goes in · WORK = it is out again, then it turns back to its first stop while the presses stroke
  const s = mark.map((k) => len[k]);
  const z = spots[n - 1], a = spots[0];
  const sOut = z.press ? len[out[n - 1]] : s[n - 1];
  let sIn = len[into[n - 1]];
  if (!a.press) sIn = Math.max(sOut + 0.1, L - Math.min(1, (L - sOut) * 0.45));
  const seg = [L - sIn, ...s.slice(1).map((v, k) => v - s[k]), sOut - s[n - 1]].map((v) => Math.max(v, 0) + 0.12);
  if (sOut === s[n - 1]) seg[n] = 0;
  // every robot of the line takes its (first) part and lays down its (last) part at the same moment; the trips in between share the time by length
  const mid = seg.slice(1, n).reduce((x, y) => x + y, 0);
  const unit = (place - PICK - DWELL * (n - 1)) / mid;
  const kt = [0], ks = [sIn - L], km = [0];
  const pass: number[] = [], stopAt: number[] = [];
  let t = PICK;
  s.forEach((v, k) => {
    if (k) t += seg[k] * unit;
    // next to a robot with two trips: out of the first press fast and into the second one late, the other arm is there in between
    if (k && n === 2 && place === PLACE_LATE)
      for (const [at, q] of [[kt[2] + QUICK, out[0]], [t - QUICK, into[0]]]) {
        pass.push(kt.length);
        kt.push(at);
        ks.push(len[q]);
        km.push(0);
      }
    stopAt.push(t + DWELL / 2);
    kt.push(t, t + DWELL);
    ks.push(v, v);
    km.push(0, 0);
    t += DWELL;
  });
  if (seg[n] > 0) {
    kt.push(Math.min(WORK, t + Math.max(seg[n] * unit, 0.14)));
    ks.push(sOut);
    km.push(0);
  }
  kt.push(1);
  ks.push(sIn);
  km.push(0);
  // slope where it passes without stopping (monotone, so it never swings back)
  const slope = (k0: number, k1: number, k2: number, k3: number) => {
    const g = (ks[k1] - ks[k0]) / (kt[k1] - kt[k0]), h = (ks[k3] - ks[k2]) / (kt[k3] - kt[k2]);
    return g > 0 && h > 0 ? (2 * g * h) / (g + h) : 0;
  };
  const e = kt.length - 1;
  km[0] = km[e] = slope(e - 1, e, 0, 1);
  if (seg[n] > 0) km[e - 1] = slope(e - 2, e - 1, e - 1, e);
  for (const k of pass) km[k] = slope(k - 1, k, k, k + 1);
  let speed = 0;
  for (let k = 0; k < e; k++) speed = Math.max(speed, (1.5 * (ks[k + 1] - ks[k])) / (kt[k + 1] - kt[k]), km[k]);
  hands.forEach((h, k) => {
    h.from = stopAt[k * 2];
    h.to = stopAt[k * 2 + 1];
  });
  return {
    i, kind, reach, path, step: L / K, len: L, kt, ks, km, hands, visits: spots.map((q, k) => ({ at: hands[k >> 1][k % 2 ? "to" : "from"], pile: q.pile, s: s[k] })), speed,
  };
}

const off = new Float32Array(3);
/** where the tool of a robot is · t = time / period (its whole part = the cycle) */
export function toolAt(line: Line, p: RobotPlan, m: Mach, t: number, o: Pose) {
  const u = frac(t);
  let k = 0;
  while (k < p.kt.length - 2 && p.kt[k + 1] <= u) k++;
  const h = p.kt[k + 1] - p.kt[k];
  const v = (u - p.kt[k]) / h, v2 = v * v, v3 = v2 * v;
  let s = (2 * v3 - 3 * v2 + 1) * p.ks[k] + (v3 - 2 * v2 + v) * h * p.km[k] + (3 * v2 - 2 * v3) * p.ks[k + 1] + (v3 - v2) * h * p.km[k + 1];
  if (s < 0) s += p.len;
  const q = clamp(s / p.step, 0, p.path.length / 4 - 1.0001);
  const a = Math.floor(q), f = q - a, P = p.path;
  o.yaw = P[a * 4] + (P[a * 4 + 4] - P[a * 4]) * f;
  o.r = P[a * 4 + 1] + (P[a * 4 + 5] - P[a * 4 + 1]) * f;
  o.y = P[a * 4 + 2] + (P[a * 4 + 6] - P[a * 4 + 2]) * f;
  o.skew = P[a * 4 + 3] + (P[a * 4 + 7] - P[a * 4 + 3]) * f;
  // a pile grows or goes down: the last metre bends to the right place on it
  for (const c of p.visits) {
    if (c.pile < 0) continue;
    const d = Math.abs(s - c.s);
    const w = smooth(clamp(1 - Math.min(d, p.len - d) / Math.min(1, p.len / 4), 0, 1));
    if (w <= 0) continue;
    slot(line.piles[c.pile], Math.round(t - c.at), off);
    const wy = o.yaw + m.rotY;
    const x = o.r * m.sx * Math.sin(wy) + off[0] * w, z = o.r * m.sx * Math.cos(wy) + off[2] * w;
    o.yaw += wrap(Math.atan2(x, z) - wy);
    o.r = Math.hypot(x, z) / m.sx;
    if (line.piles[c.pile].kind === "raw") o.y += (off[1] * w) / m.sy; // into a bin it falls
  }
}
/** what the robot holds at time t, or null */
export function handAt(p: RobotPlan, t: number): Hand | null {
  const u = frac(t);
  for (const h of p.hands) if (u >= h.from && u < h.to) return h;
  return null;
}
/** the part on its way down the slide or over to the bin · o = [x, y, z, r, d, scale], y = underside · false = none */
export function exitAt(line: Line, t: number, o: Float32Array): boolean {
  const e = line.exit;
  if (!e || line.flow) return false;
  const p = line.presses[e.press], u = frac(t - e.at);
  if (u < RUN) {
    const w = e.way;
    const a = Math.hypot(w[3] - w[0], w[4] - w[1], w[5] - w[2]), b = Math.hypot(w[6] - w[3], w[7] - w[4], w[8] - w[5]);
    const q = u / RUN;
    const s = (a + b) * q * q * (2 - q) * (1 + (1 - q) * 0.5); // runs faster and faster, stops in the die
    const k = s < a ? 0 : 3, f = s < a ? s / a : Math.min(1, (s - a) / Math.max(b, 1e-6));
    for (let c = 0; c < 3; c++) o[c] = w[k + c] + (w[k + 3 + c] - w[k + c]) * f;
    if (k) o[1] = w[4] + (w[7] - w[4]) * smooth(Math.min(1, f * 3)) + 0.12 * Math.sin(Math.PI * f); // lifted over the edge of the press table
    o[3] = e.r;
    o[4] = e.d;
    o[5] = 1;
    return true;
  }
  const h = frac(t - p.tout);
  if (h >= HOP) return false;
  const pile = line.piles[e.pile], f = h / HOP;
  o[3] = p.r1;
  o[4] = p.d1;
  if (f < 0.5) {
    o[0] = p.x;
    o[1] = p.y;
    o[2] = p.z;
    o[5] = 1 - smooth(f * 2);
  } else {
    slot(pile, Math.round(t - pile.at), off);
    o[0] = pile.x + off[0];
    o[1] = RIM;
    o[2] = pile.z + off[2];
    o[5] = smooth(f * 2 - 1);
  }
  return true;
}
/** row, s seconds after a later part was laid down: how much of one place this part slid on for it / what is left of the first part */
export const rowStep = (s: number) => smooth(clamp((s - GO) / SHIFT, 0, 1));
export const rowLeft = (s: number) => 1 - smooth(clamp(s / GO, 0, 1));
/** part n of the line on its way out, s seconds after the hand or the die let it go · o = [x, y, z, direction of its underside], y = underside · slid = places it moved on in the row · false = it lies in the bin */
export function outAt(line: Line, n: number, s: number, o: Float32Array, slid = 0): boolean {
  const e = line.out;
  if (!e || (!e.row && s >= e.time)) return false;
  if (s >= e.run && !e.row) {
    fall(e, line.piles[e.pile], n, (s - e.run) / FALL, o);
    return true;
  }
  const t = s - e.belt / BELT;
  let m = t <= 0 ? s * BELT : e.belt + (e.belt ? BELT : 0) * t + (ROLL / 2) * t * t;
  if (e.row) {
    const u = e.stop > 0 ? clamp((s - e.run) / e.stop, 0, 1) : 1;
    if (s >= e.run) m = e.brake + (e.len[e.len.length - 1] - (e.row - 1) * e.gap - e.brake) * u * (2 - u);
    m += slid * e.gap;
  }
  along(e, m, o);
  return true;
}
/** m metres along a track */
export function along(e: Track, m: number, o: Float32Array) {
  const w = e.way, D = e.dir, end = e.len.length - 1;
  let q = 0;
  while (q < end - 1 && e.len[q + 1] <= m) q++;
  const l = e.len[q + 1] - e.len[q], f = Math.min(1, (m - e.len[q]) / l);
  for (let c = 0; c < 3; c++) o[c] = w[q * 3 + c] + (w[q * 3 + 3 + c] - w[q * 3 + c]) * f;
  turn(D, q, D[q * 3 + 3], D[q * 3 + 4], D[q * 3 + 5], smooth(Math.min(1, (f * l) / Math.min(l, 0.25))), o);
}
/** from the end of a track down into the bin, u 0..1: its middle is over the rim, it tips over it, slips in and lies flat again on the others */
function fall(e: Track, p: Pile, n: number, u: number, o: Float32Array) {
  const w = e.way, end = e.len.length - 1, ax = w[end * 3], ay = w[end * 3 + 1], az = w[end * 3 + 2];
  slot(p, n, off);
  const x = p.x + off[0] - ax, z = p.z + off[2] - az, h = ay - p.y - off[1], l = Math.max(0.1, Math.hypot(x, z));
  o[0] = ax + x * u;
  o[1] = ay - h * u * u;
  o[2] = az + z * u;
  turn(e.dir, end, x / l, ((-h * u) / l) * (1 - smooth(clamp((u - 0.4) / 0.6, 0, 1))), z / l, smooth(Math.min(1, u * 4)), o);
}
/** direction number q of D, turned k 0..1 to x, y, z */
function turn(D: number[], q: number, x: number, y: number, z: number, k: number, o: Float32Array) {
  x = D[q * 3] + (x - D[q * 3]) * k;
  y = D[q * 3 + 1] + (y - D[q * 3 + 1]) * k;
  z = D[q * 3 + 2] + (z - D[q * 3 + 2]) * k;
  const l = Math.hypot(x, y, z);
  o[3] = x / l;
  o[4] = y / l;
  o[5] = z / l;
}
const FLAT = [0, 0, 0];
const part = (w: number, a: number, b: number) => clamp((w - a) / (b - a), 0, 1);
/** part laid down in cycle n, behind the last robot at time t · o = [x, y, z, direction of its top, ring on it 0..1, pressed 0..1], y = its middle less half its height (= underside when it lies) · false = not laid down yet, or it lies in the bin */
export function flowAt(line: Line, n: number, t: number, o: Float32Array): boolean {
  const e = line.flow, w = t - n;
  if (!e || w < e.at) return false;
  const pile = line.piles[e.pile], i = w - e.into; // i = phase from the cycle it goes into the press
  if (Math.floor(t - pile.at) >= n + Math.floor(e.done)) return false; // same sum as pileAt: never in both
  o[6] = e.ring < 0 ? 0 : part(w, e.ring + 1 + FLOW.ring[0], e.ring + 1 + FLOW.ring[1]);
  o[7] = i < 1 ? (i > 0.5 ? smooth(clamp((i - HIT + 0.02) / 0.02, 0, 1)) : 0) : 1;
  let k = 0;
  while (k < e.moves.length - 1 && e.moves[k + 1].a <= w) k++;
  const m = e.moves[k], u = part(w, m.a, m.b), q = m.lift;
  if (!q) {
    along(m.way, m.from + (m.to - m.from) * (smooth(u) + m.v * u * (1 - u) * (1 - u)), o);
    const x = o[3], y = o[4], z = o[5], f = Math.hypot(x, z);
    o[3] = (-x * y * m.side) / f;
    o[4] = f * m.side;
    o[5] = (-z * y * m.side) / f;
    return true;
  }
  const [y0, y1] = q.y, f = smooth(y1 > y0 ? part(u, 0.12, 1) : u); // up: free of the one behind it first
  // level once it is up
  const c = 1 - smooth(part(u, 0.3, 0.7));
  let x = q.up[0] * c, y = q.up[1] * c + m.side * (1 - c), z = q.up[2] * c;
  if (k === e.moves.length - 1) {
    // up, over the bin and upright, then straight down between the others
    const W = m.way.way, b = smooth(part(u, 0.15, 1)), v = part(w, m.b, e.done), a = (Math.PI / 2 - LEAN) * smooth(part(u, 0.2, 0.95)), up = pile.up ?? FLAT, l = Math.cos(LEAN);
    slot(pile, n + Math.floor(e.done), off);
    o[0] = W[0] + (pile.x + off[0] - W[0]) * b;
    o[1] = y0 + (y1 - y0) * smooth(part(u, 0, 0.55)) + (pile.y + off[1] - y1) * v * v;
    o[2] = W[2] + (pile.z + off[2] - W[2]) * b;
    const s = pile.up ? Math.sin(a) : 0, h = pile.up ? Math.cos(a) : 1;
    x = x * h + (up[0] / l) * s;
    y *= h;
    z = z * h + (up[2] / l) * s;
  } else {
    along(m.way, m.to * f, o);
    const g = (u - 1) * u * u * q.carry, E = q.next?.dir;
    if (E) o[0] += E[3] * g;
    // up first, down last · turned over: only when it is clear of the electrodes
    o[1] = y0 + (y1 - y0) * smooth(y1 > y0 ? Math.min(1, u * 2.5) : Math.max(0, u * 2.5 - 1.5)) + q.rise * (q.turn ? smooth(part(f, 0.16, 0.42)) * (1 - smooth(part(f, 0.7, 1))) : Math.sin(Math.PI * f)) + (E ? E[4] * g : 0);
    if (E) o[2] += E[5] * g;
    // off a slope square to it, not into the one behind
    const h = ((o[1] - y0) * c) / q.up[1];
    o[0] += q.up[0] * h;
    o[2] += q.up[2] * h;
    if (q.turn) {
      const a = Math.PI * smooth(part(f, 0.22, 0.78));
      x = x * Math.cos(a) + Math.sin(a);
      y *= Math.cos(a);
      z *= Math.cos(a);
    }
  }
  const l = Math.hypot(x, y, z);
  o[3] = x / l;
  o[4] = y / l;
  o[5] = z / l;
  return true;
}
/** electrodes of the spot welders: 0 = up .. 1 = down on the part */
export function tipAt(t: number): number {
  const u = frac(t), [a, b] = FLOW.weld;
  return smooth(part(u, a + 0.01, a + 0.05)) * (1 - smooth(part(u, b - 0.05, b - 0.01)));
}
/** 0 = no part in the die, 1 = not pressed yet .. 2 = pressed */
export function dieAt(p: PressPlan, t: number): number {
  const u = frac(t);
  if (!(p.tin > p.tout ? u >= p.tin || u < p.tout : u >= p.tin && u < p.tout)) return 0;
  return u < p.tout ? 2 : 1 + smooth(clamp((u - HIT + 0.02) / 0.02, 0, 1));
}
/** phase the slide is at the bottom */
export const HIT = STROKE[0] + 0.4 * (STROKE[1] - STROKE[0]);
/** slide offset in world metres (k 0..1 = line starts / stops) */
export function slideAt(p: PressPlan, t: number): number {
  const u = (frac(t) - STROKE[0]) / (STROKE[1] - STROKE[0]);
  const d = u <= 0 || u >= 1 ? 0 : u < 0.4 ? Math.pow(u / 0.4, 2) * (3 - (2 * u) / 0.4) : u < 0.5 ? 1 : 1 - smooth((u - 0.5) / 0.5);
  return p.open + (p.hit - p.open) * d;
}
/** height of the last part over its place in the bin: 1 = just let go .. 0 = it lies */
export function dropAt(p: Pile, t: number, period: number): number {
  const u = (frac(t - p.at) * period) / 0.4;
  return p.kind === "bin" && u < 1 ? 1 - u * u : 0;
}
/** parts lying on a pile · scale = a new stack grows in, the parts of a full bin leave */
export function pileAt(p: Pile, t: number, o: { n: number; scale: number }) {
  const v = Math.floor(t - p.at) + 1; // visits done
  const f = t - p.at - Math.floor(t - p.at);
  const k = ((v % p.cap) + p.cap) % p.cap;
  o.scale = 1;
  o.n = p.kind === "raw" ? p.cap - k : k;
  if (k !== 0) return;
  const gone = smooth(clamp((f - 0.12) / 0.08, 0, 1)), fresh = smooth(clamp((f - 0.24) / 0.1, 0, 1));
  if (p.kind === "raw") {
    o.n = f < 0.12 ? 0 : p.cap;
    o.scale = f < 0.12 ? 1 : fresh;
  } else {
    o.n = f < 0.22 ? p.cap : 0;
    o.scale = f < 0.22 ? 1 - gone : fresh;
  }
}
