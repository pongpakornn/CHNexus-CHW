// 📦 LAYOUT piles: what stands on what, worked out from the positions (nothing extra is saved) · pure, tested in stacking.test.ts
/** middle of an item on the plant, y = its underside above the floor (metres), rotY in degrees */
export type Pose = { x: number; y: number; z: number; rotY: number };
/** hw / hd = half its size in its own axes · stack = height of the next item on top · h = its full height
 *  kind + max = at most `max` of that kind on each other · lv = how many of them are in the hand · decks = heights above its underside where things are put (shelf levels, pallet top) */
export type Solid = Pose & { id: string; hw: number; hd: number; stack: number; h: number; kind?: string; max?: number; lv?: number; decks?: number[] };
/** where the pointer is · over = the item under it · y = how high the pointer hit it (picks the shelf level) */
/** top = height of the level surface of `over` that the pointer hit (a shelf, a table top): its deck when it has no `decks` of its own */
export type Aim = { x: number; z: number; rotY: number; y?: number; over?: string; top?: number };

export const STACK_MAX = 8; // metres, the whole pile
const SNAP = 0.35; // same size and this close: lines up
const HANG = 0.05; // may stick out over the edge by this much
const SAME = 0.08; // half sizes this close = the same footprint
const EPS = 0.02;
const rad = (d: number) => (d * Math.PI) / 180;
const topOf = (s: Solid) => s.y + s.stack;
/** every height where something can stand on it */
const tops = (s: Solid) => [topOf(s), ...(s.decks ?? []).map((d) => s.y + d)];
const carries = (s: Solid, y: number) => tops(s).some((t) => Math.abs(t - y) < 0.03);
const inside = (v: number, r: number) => Math.min(r, Math.max(-r, v));

type Foot = { x: number; z: number; rotY: number; hw: number; hd: number };
/** a as seen from b: offset of its middle and its half size along the axes of b */
function seen(a: Foot, b: Foot) {
  const [c, s, t] = [Math.cos(rad(b.rotY)), Math.sin(rad(b.rotY)), rad(a.rotY - b.rotY)];
  const [dx, dz, ct, st] = [a.x - b.x, a.z - b.z, Math.abs(Math.cos(t)), Math.abs(Math.sin(t))];
  return { x: dx * c - dz * s, z: dx * s + dz * c, hw: ct * a.hw + st * a.hd, hd: st * a.hw + ct * a.hd };
}
function spot(b: Foot, x: number, z: number) {
  const [c, s] = [Math.cos(rad(b.rotY)), Math.sin(rad(b.rotY))];
  return { x: b.x + x * c + z * s, z: b.z - x * s + z * c };
}
const overlap = (a: Foot, b: Foot) => {
  const l = seen(a, b);
  return Math.abs(l.x) < l.hw + b.hw - EPS && Math.abs(l.z) < l.hd + b.hd - EPS;
};
const holds = (b: Foot, a: Foot) => {
  const l = seen(a, b);
  return Math.abs(l.x) < b.hw && Math.abs(l.z) < b.hd;
};
/** one really stands over the other, more than touching its side */
const deep = (a: Foot, b: Foot) => holds(a, b) || holds(b, a);
/** nearest quarter turn of a on b where its footprint is not larger, or null */
function turnOn(a: Foot, b: Foot): number | null {
  const q = Math.round((a.rotY - b.rotY) / 90);
  for (const k of [0, 1, -1, 2]) {
    const rotY = b.rotY + (q + k) * 90;
    const l = seen({ ...a, rotY }, b);
    if (l.hw <= b.hw + HANG && l.hd <= b.hd + HANG) return rotY;
  }
  return null;
}

/** how many of `kind` stand right under y there, one on the other */
function levels(list: Solid[], at: Foot, y: number, kind: string) {
  for (let n = 0; ; n++) {
    const o = list.find((q) => q.kind === kind && Math.abs(topOf(q) - y) < 0.03 && deep(at, q));
    if (!o || n > 99) return n;
    y = o.y;
  }
}
/** where `me` comes to stand at p: on the floor, in line on a pile, or where it was dropped on something larger · me.h = height of all that is moved · exact = keeps x / z / rotY (typed numbers, arrow keys) · on decks: the level nearest to p.y (none = the top one), a box goes into the nearest free cell of a grid of its size · null = the pile would be too high, has too many levels, or the deck is full */
export function settle(list: Solid[], me: Solid, p: Aim, exact = false): Pose | null {
  const at = { ...me, x: p.x, z: p.z, rotY: p.rotY, y: 0 };
  let best: { c: Solid; rotY: number; line: boolean; rank: number[] } | null = null;
  for (const c of list) {
    if (Math.hypot(c.x - p.x, c.z - p.z) > 3 && c.id !== p.over) continue; // far away: skip the trigonometry
    const turned = turnOn(at, c);
    if (turned === null) continue;
    const l = seen({ ...at, rotY: turned }, c);
    const line = !exact && c.hw - l.hw < SAME && c.hd - l.hd < SAME;
    const d = Math.hypot(l.x, l.z);
    const over = c.id === p.over;
    if (!over && (line ? d > SNAP : !holds(c, at))) continue;
    const rank = [over ? 2 : line ? 1 : 0, line || over ? -Math.round(d * 20) : 0, topOf(c)]; // the one under the pointer (the nearest of its deck areas), else the nearest of the same size, else the highest
    const diff = best ? rank.map((v, i) => v - best!.rank[i]).find((v) => v !== 0) : 1;
    if (diff && diff > 0) best = { c, rotY: exact ? p.rotY : turned, line, rank };
  }
  if (!best) return { x: p.x, y: 0, z: p.z, rotY: p.rotY };
  const { c } = best;
  at.rotY = best.rotY;
  at.y = topOf(c);
  let cap = Infinity; // underside of the next deck above
  let cell = false;
  const full = (y: number) => !!me.max && !!me.kind && levels(list, at, y, me.kind) + (me.lv ?? 1) > me.max;
  if (!best.line && c.decks?.length) {
    const ys = c.decks.map((d) => c.y + d).sort((a, b) => a - b);
    const k = p.y === undefined ? ys.length - 1 : ys.reduce((b, y, i) => (Math.abs(y - p.y!) < Math.abs(ys[b] - p.y!) ? i : b), 0);
    at.y = ys[k];
    cap = ys[k + 1] ?? Infinity;
    if (!exact && me.kind === "box") {
      // one lane (narrower than two boxes side by side): the box lies along it, in one row in its middle
      const along = (q: { hw: number; hd: number }) => q.hw >= q.hd === c.hw >= c.hd;
      const alt = seen({ ...at, rotY: at.rotY + 90 }, c);
      if (Math.min(c.hw, c.hd) < 2 * Math.min(me.hw, me.hd) && !along(seen(at, c)) && along(alt) && alt.hw <= c.hw + HANG && alt.hd <= c.hd + HANG) at.rotY += 90;
      const l = seen(at, c);
      const row = (half: number, mine: number) => {
        const n = Math.max(1, Math.floor((half + HANG) / mine + 1e-6));
        return Array.from({ length: n }, (_, i) => ((i - (n - 1) / 2) * 2 * half) / n);
      };
      const spots = row(c.hw, l.hw)
        .flatMap((x) => row(c.hd, l.hd).map((z) => ({ x, z })))
        .sort((a, b) => Math.hypot(a.x - l.x, a.z - l.z) - Math.hypot(b.x - l.x, b.z - l.z));
      for (const q of spots) {
        Object.assign(at, spot(c, q.x, q.z));
        let y = ys[k];
        for (const o of list) if (o !== c && o.y > ys[k] - EPS && o.y < cap - EPS && deep(at, o)) y = Math.max(y, topOf(o)); // top of the column in that cell
        if (y + me.h > cap + EPS || full(y)) continue;
        at.y = y;
        cell = true;
        break;
      }
      if (!cell) return null;
    }
  }
  if (cell) {
    // it stands in its cell
  } else if (best.line) Object.assign(at, { x: c.x, z: c.z });
  else if (!exact) {
    const l = seen(at, c);
    const room = [Math.max(0, c.hw + HANG - l.hw), Math.max(0, c.hd + HANG - l.hd)];
    Object.assign(at, spot(c, inside(l.x, room[0]), inside(l.z, room[1])));
    // beside what already stands there · no room left = on top of it
    const peers = list.filter((o) => o !== c && Math.abs(o.y - at.y) < EPS && overlap(at, o));
    if (peers.length) {
      const all = list.filter((o) => o !== c && Math.abs(o.y - at.y) < EPS);
      const far = (q: { x: number; z: number }) => Math.hypot(q.x - at.x, q.z - at.z);
      const free = peers
        .flatMap((o) => {
          const m = seen(at, o);
          return [1, -1].flatMap((k) => [spot(o, k * (o.hw + m.hw), m.z), spot(o, m.x, k * (o.hd + m.hd))]);
        })
        .filter((q) => {
          const m = seen({ ...at, ...q }, c);
          return Math.abs(m.x) <= room[0] + EPS && Math.abs(m.z) <= room[1] + EPS && !all.some((o) => overlap({ ...at, ...q }, o));
        })
        .sort((a, b) => far(a) - far(b))[0];
      const peer = peers.filter((o) => turnOn(at, o) !== null).sort((a, b) => far(a) - far(b))[0];
      if (free) Object.assign(at, free);
      else if (peer) Object.assign(at, { x: peer.x, z: peer.z, rotY: turnOn(at, peer) });
    }
  }
  if (!cell) for (const o of list) if (o !== c && o.y > at.y - EPS && o.y < cap - EPS && topOf(o) > at.y && deep(at, o)) at.y = topOf(o); // to the top of the pile
  return at.y + me.h > Math.min(STACK_MAX, cap) + 1e-6 || full(at.y) ? null : { x: at.x, y: at.y, z: at.z, rotY: at.rotY };
}

/** shelves without `decks` (plain = things that only stand there: a pipe rack, a table) that carry something of `list` all the same, with the heights found as their decks · so what was put on them goes along, comes down with them and can be taken off again */
export function bareDecks(list: Solid[], plain: () => Solid[]): Solid[] {
  const out = new Map<string, Solid>();
  let all: Solid[] | null = null;
  for (const s of [...list].sort(byHeight)) {
    const on = (o: Solid) => o !== s && carries(o, s.y) && overlap(s, o);
    if (s.y < 0.05 || list.some(on) || [...out.values()].some(on)) continue;
    const c = (all ??= plain())
      .filter((o) => o.y < s.y - EPS && s.y < o.y + o.h + 0.05 && holds(o, s))
      .sort((a, b) => a.hw * a.hd - b.hw * b.hd)[0]; // the smallest one it stands in
    if (c) out.set(c.id, { ...(out.get(c.id) ?? c), decks: [...(out.get(c.id)?.decks ?? []), s.y - c.y] });
  }
  return [...out.values()];
}

const byHeight = (a: Solid, b: Solid) => a.y - b.y;
/** what stands only on `id` (and on what stands on it): it comes along when that one is moved */
export function ridersOf(list: Solid[], id: string): string[] {
  const group = new Set([id]);
  for (const s of list.filter((o) => o.y > EPS).sort(byHeight)) {
    if (group.has(s.id)) continue;
    const under = list.filter((o) => o !== s && carries(o, s.y) && overlap(s, o));
    if (under.length && under.every((o) => group.has(o.id))) group.add(s.id);
  }
  return [...group].slice(1);
}
/** new heights of `ids` after something under them is gone (list without it) */
export function fall(list: Solid[], ids: string[]): Map<string, number> {
  const wait = new Set(ids);
  const out = new Map<string, number>();
  const now = list.map((s) => ({ ...s }));
  for (const s of now.filter((o) => wait.has(o.id)).sort(byHeight)) {
    const from = s.y;
    s.y = Math.max(0, ...now.filter((o) => !wait.has(o.id) && deep(s, o)).flatMap(tops).filter((t) => t < from + EPS));
    wait.delete(s.id);
    out.set(s.id, s.y);
  }
  return out;
}
/** m keeps its place in the group while the group goes from a to b · unit = of m.rotY: 1 degrees, PI / 180 radians */
export function carry<T extends { x: number; z: number; rotY: number; y?: number }>(m: T, a: Pose, b: Pose, unit = 1): T {
  const turn = b.rotY - a.rotY;
  const [c, s, ox, oz] = [Math.cos(rad(turn)), Math.sin(rad(turn)), m.x - a.x, m.z - a.z];
  return { ...m, x: b.x + ox * c + oz * s, y: (m.y ?? 0) + b.y - a.y, z: b.z + oz * c - ox * s, rotY: m.rotY + turn * unit };
}
