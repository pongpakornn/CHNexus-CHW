// PLAY of the robot and coil lines (three.js side of robotLine.ts, coilLine.ts, robotRig.ts): poses the arms, moves the slides, draws parts, steel bins, raw stacks and the running strip.
//   Made for the on-demand loop of engine.ts: step() is called only while something plays, writes into fixed buffers, and returns false when all is at rest again.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Machine } from "./catalog";
import { buildCoils, fedAt, partAt, stripAt, type CoilPlan } from "./coilLine";
import EXIT from "./lineExit.json";
import OUTS from "./zoneOut.json";
import DATA from "./playData.json";
import { pins, riders, slideBox, stripePlate, isSeyi } from "./pressRig";
import { phaseAt, retime, rhythm, type Clock } from "./pressSim";
import { BIN, buildLines, dieAt, dropAt, exitAt, handAt, outAt, pileAt, RIM, slideAt, slot, toolAt, type Line, type Pile, type PlayData } from "./robotLine";
import { ARM_BONE, BONES, newJoints, pieces, pose, rigOf, skin, solve, toolGeometry, type Joints, type Part, type Pose, type Rig } from "./robotRig";

const data = { ...DATA, exit: EXIT, outs: OUTS } as unknown as PlayData;
const ease = (k: number) => k * k * (3 - 2 * k);

/** what a near machine gives to the player (made in engine.ts show()) */
export type Actor = {
  still: THREE.Object3D[]; // robot: its normal meshes, hidden while the arm works
  arm?: Arm;
  lamp?: THREE.Mesh; // lamp on the arm
  mover?: THREE.Mesh;
  rider?: THREE.Mesh; // pieces that ride on the slide besides the mover
  pin?: THREE.Mesh;
  rest: number; // height of the mover at rest
};
export type Arm = { mesh: THREE.SkinnedMesh; rig: Rig };
export type ArmGeo = { geo: THREE.BufferGeometry; rig: Rig };

const colored = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
};
/** whole robot as one geometry on bones (parts carry position, normal, colour) · null = no arm we know */
export function armGeometry(parts: Part[]): ArmGeo | null {
  const rig = rigOf(parts);
  if (!rig) return null;
  const list: THREE.BufferGeometry[] = [];
  const bind = (g: THREE.BufferGeometry, index: Uint8Array, weight: Float32Array) => {
    g.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
    list.push(g);
  };
  for (const p of parts) {
    const s = skin(rig, p);
    bind(p.geo.clone(), s.index, s.weight);
  }
  for (const t of toolGeometry(rig)) {
    t.geo.deleteAttribute("uv");
    const n = t.geo.attributes.position.count;
    const index = new Uint8Array(n * 4), weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      index[i * 4] = t.bone;
      weight[i * 4] = 1;
    }
    bind(colored(t.geo, t.color), index, weight);
  }
  const geo = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  return geo && { geo, rig };
}
// the bone matrices are written by pose() in robot space: no bone objects to update
class PoseSkeleton extends THREE.Skeleton {
  update() {}
}
const ID = new THREE.Matrix4();
const BOUND = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 6);
export function makeArm(a: ArmGeo, mat: THREE.Material): Arm {
  const mesh = new THREE.SkinnedMesh(a.geo, mat);
  mesh.bindMode = THREE.DetachedBindMode;
  const sk = new PoseSkeleton(Array.from({ length: BONES }, () => new THREE.Bone()));
  mesh.bind(sk, ID);
  sk.computeBoneTexture();
  mesh.boundingSphere = BOUND;
  mesh.raycast = () => {}; // picking uses the normal meshes
  mesh.visible = false;
  return { mesh, rig: a.rig };
}
const tip = new Float32Array(3);
/** shows the arm in its pose (k = 0: the normal meshes again) */
export function poseArm(s: Actor, j: Joints, k: number, held: number) {
  const a = s.arm!;
  const on = k > 0;
  if (a.mesh.visible !== on) {
    a.mesh.visible = on;
    for (const o of s.still) o.visible = !on;
  }
  const sk = a.mesh.skeleton;
  pose(a.rig, j, k, sk.boneMatrices, tip, held);
  sk.boneTexture!.needsUpdate = true;
  if (s.lamp) {
    s.lamp.matrixAutoUpdate = false;
    s.lamp.matrix.fromArray(sk.boneMatrices, ARM_BONE * 16);
    s.lamp.matrixWorldNeedsUpdate = true;
  }
}

/** back to the model as it is in the file */
export function settle(s: Actor) {
  if (s.arm?.mesh.visible) poseArm(s, still, 0, 0);
  if (s.rider) s.rider.position.y = 0;
  if (s.pin) {
    s.pin.scale.y = 1;
    s.pin.position.y = 0;
  }
}
const still = newJoints();

/** splits a press part: pieces riding on the slide, the pin of the lower die, the rest (null = empty) */
export function cutPress(parts: Part[]) {
  const box = slideBox(parts);
  const out: { rider: THREE.BufferGeometry[]; pin: THREE.BufferGeometry[]; rest: Map<Part, THREE.BufferGeometry | null> } = { rider: [], pin: [], rest: new Map() };
  if (!box) return out;
  const seyi = isSeyi(parts), plate = stripePlate(parts, box);
  for (const p of parts) {
    const r = riders(p, box, seyi, plate), n = r ? null : pins(p, box);
    const flag = r ?? n;
    if (!flag) continue;
    const { of } = pieces(p.geo);
    const ix = p.geo.index!.array;
    const yes: number[] = [], no: number[] = [];
    for (let i = 0; i < ix.length; i += 3) (flag[of[ix[i]]] ? yes : no).push(ix[i], ix[i + 1], ix[i + 2]);
    const take = (list: number[]) => {
      const g = new THREE.BufferGeometry();
      const map = new Map<number, number>();
      const from: number[] = [];
      g.setIndex(list.map((v) => {
        let k = map.get(v);
        if (k === undefined) {
          map.set(v, (k = from.length));
          from.push(v);
        }
        return k;
      }));
      for (const [name, a] of Object.entries(p.geo.attributes)) {
        const s = a.itemSize, to = new Float32Array(from.length * s);
        from.forEach((v, k) => {
          for (let e = 0; e < s; e++) to[k * s + e] = a.array[v * s + e];
        });
        g.setAttribute(name, new THREE.BufferAttribute(to, s));
      }
      return g;
    };
    (r ? out.rider : out.pin).push(take(yes));
    out.rest.set(p, no.length ? take(no) : null);
  }
  return out;
}

/** pk = per press: 0 stands open (the part only passes) .. 1 strokes · pace = seconds per stroke asked for · epoch = another number whenever the clock starts anew · ids = its machines, box = around them
 *  lag = seconds from the start of a cycle until the last robot lets go · gone = seconds at which part `last` and the ones before it were let go, written down when the pace changes */
type Run = { line: Line; k: number; on: boolean; seen: boolean; pk: Map<number, number>; pace: number; clock: Clock; epoch: number; ids: number[]; box: THREE.Box3; lag: number; gone: number[]; last: number };
const COIL_MARKS = 6;
const lagOf = (l: Line, period: number, move: number) => (l.out ? period * retime({ period: 1, move: 1, off: l.out.at, soft: true }, 0, period, move).off : 0);
/** most parts on a way out at once (0.6: rhythm() is never faster) */
const mostOf = (l: Line) => (l.out ? Math.ceil(l.out.time / (l.period * 0.6)) + 1 : 0);
/** second part n of the line was let go · long ago = -Infinity */
const goneAt = (r: Run, n: number) => (n > r.last ? (n - r.clock.off) * r.clock.period + r.lag : (r.gone[r.last - n] ?? -Infinity));
const FILLED = 0.6; // so full is the bin when the line starts; every die has its part

export function createPlay(scene: THREE.Scene, M: Machine[], box: THREE.Box3[], actor: (i: number) => Actor | undefined, wants: (i: number) => boolean, paceOf: (i: number) => number, model: (file: string) => Promise<THREE.BufferGeometry | undefined>, paint: THREE.Material) {
  let runs: Run[] = [];
  const of = new Map<number, Run>();
  let dirty = true;
  let parts: THREE.InstancedMesh | null = null; // in hands, dies and on the slide: written every frame
  let lying: THREE.InstancedMesh | null = null; // in bins and on stacks: written when something changed
  let bins: THREE.InstancedMesh | null = null;
  let stands: THREE.InstancedMesh | null = null;
  let sheets: THREE.InstancedMesh | null = null; // strip from the feeder into the die
  let lines: THREE.InstancedMesh | null = null; // lower die, marks that show the strip and the coil run
  let binGeo = new THREE.BufferGeometry();
  let seen = 0; // what lying / bins show now (a number made of all counts), 0 = nothing
  const calm = new Set<number>(); // robots of no line that stand close to a working arm
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => (own.push(o), o);

  const metal = keep(new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.32, metalness: 0.65 }));
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0x5b6b7c, roughness: 0.6, metalness: 0.3 }));
  const strip = keep(new THREE.MeshStandardMaterial({ color: 0xd3d6da, roughness: 0.45, metalness: 0.35 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.7 }));
  const cube = keep(new THREE.BoxGeometry(1, 1, 1));
  // pressed shell, upside down: radius 1, height 1 (a blank is the same shape, almost flat)
  const shell = keep(new THREE.LatheGeometry([[0, 1], [0.7, 1], [0.8, 0.95], [0.86, 0.8], [0.89, 0.2], [0.92, 0.1], [1, 0.08], [1, 0], [0.88, 0], [0.84, 0.1], [0.8, 0.8], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 28));
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const join = (list: THREE.BufferGeometry[]) => {
    const g = keep(mergeGeometries(list, false)!);
    list.forEach((b) => b.dispose());
    return g;
  };
  const stand = join([bar(1, 0.04, 1, 0, -0.02, 0), bar(0.9, 0.03, 0.9, 0, -0.45, 0), ...[-0.45, 0.45].flatMap((x) => [-0.45, 0.45].map((z) => bar(0.07, 0.58, 0.07, x, -0.31, z)))]);

  const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 };
  const j = newJoints();
  const at = new Float32Array(3);
  const way = new Float32Array(6);
  const pile = { n: 0, scale: 1 };
  const at3 = new THREE.Vector3();
  /** phase for pileAt: into the bin at the end of a way out the part falls later than the robot lets it go */
  const pileT = (r: Run, p: Pile, t: number, now: number) => {
    const e = r.line.out;
    if (!e || r.line.piles[e.pile] !== p) return t;
    let n = Math.floor(t - e.at), s = 0;
    for (let k = mostOf(r.line); k >= 0 && (s = now / 1000 - goneAt(r, n) - e.time) < 0; k--) n--;
    return n + e.at + Math.min(0.999, Math.max(0, s) / r.line.period);
  };

  const fallOf = (r: Run, p: Pile, t: number) => (r.line.out && r.line.piles[r.line.out.pile] === p ? 0 : dropAt(p, t, r.clock.move)); // outAt lets it fall
  let asked = false, epochs = 0;
  const all = () => [parts, lying, bins, stands, sheets, lines];
  const members = (l: Line) => [...l.robots.map((p) => p.i), ...l.presses.map((p) => p.i), ...(l.coil?.feeders ?? [])];
  function rebuild() {
    dirty = false;
    seen = 0;
    const old = new Map(runs.map((r) => [r.line.key, r]));
    // machines that leave a line go back to rest
    for (const i of of.keys()) rest(i);
    of.clear();
    const robots = buildLines(M, data);
    runs = [...robots, ...buildCoils(M, data, robots)].map((line) => {
      const was = old.get(line.key);
      const ids = members(line), round = new THREE.Box3();
      for (const i of ids) round.union(box[i]);
      const bin = line.out && line.piles[line.out.pile];
      if (bin) round.expandByPoint(at3.set(bin.x, 0, bin.z));
      const r: Run = { k: 0, on: false, seen: false, pk: new Map(), pace: 0, clock: { period: 1, move: 1, off: 0, soft: !line.coil }, epoch: 0, lag: 0, gone: [], last: -Infinity, ...was, line, ids, box: round.expandByScalar(2) };
      r.lag = lagOf(line, r.clock.period, r.clock.move);
      for (const i of ids) of.set(i, r);
      return r;
    });
    calm.clear();
    M.forEach((m, i) => {
      if (m.cat === "ROBOT" && !of.has(i) && runs.some((r) => r.line.robots.some((p) => Math.hypot(M[p.i].x - m.x, M[p.i].z - m.z) < 2))) calm.add(i);
    });
    const n = { parts: 0, lying: 0, bins: 0, stands: 0, sheets: 0, lines: 0 };
    for (const { line } of runs) {
      n.parts += line.robots.length + line.presses.length + 1 + mostOf(line);
      for (const p of line.piles) {
        n.lying += p.cap;
        n[p.kind === "raw" ? "stands" : "bins"]++;
      }
      if (line.coil) {
        n.sheets += 2;
        n.lines += Math.ceil(line.coil.len.at(-1)! / line.coil.pitch) + 3 + COIL_MARKS * 3;
      }
    }
    const mesh = (cur: THREE.InstancedMesh | null, g: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
      if (cur) {
        scene.remove(cur);
        cur.dispose();
      }
      const q = new THREE.InstancedMesh(g, mat, Math.max(1, count));
      q.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      q.frustumCulled = false;
      q.count = 0;
      scene.add(q);
      return q;
    };
    parts = mesh(parts, shell, metal, n.parts);
    lying = mesh(lying, shell, metal, n.lying);
    bins = mesh(bins, binGeo, paint, n.bins);
    sheets = mesh(sheets, cube, strip, n.sheets);
    lines = mesh(lines, cube, dark, n.lines);
    if (!asked) {
      asked = true;
      void model(BIN).then((g) => {
        if (g) binGeo = g;
        if (bins) bins.geometry = binGeo;
      });
    }
    stands = mesh(stands, stand, steel, n.stands);
  }
  function rest(i: number) {
    const s = actor(i);
    if (!s) return;
    settle(s);
    if (s.mover) s.mover.position.y = s.rest;
  }
  function press(s: Actor, dy: number, k: number, sy: number) {
    if (s.mover && !s.arm) s.mover.position.y = s.rest + (dy * k) / sy;
    if (s.rider) s.rider.position.y = (dy * k) / sy;
    if (s.pin) {
      // the pin goes down into the die
      const y = s.pin.userData.foot as number;
      s.pin.scale.y = 1 - k * 0.98;
      s.pin.position.y = y * k * 0.98;
    }
  }
  const put = (q: THREE.InstancedMesh, x: number, y: number, z: number, r: number, h: number, yaw = 0) => {
    const c = Math.cos(yaw) * r, s = Math.sin(yaw) * r, a = q.instanceMatrix.array as Float32Array, n = q.count++ * 16;
    a[n] = c; a[n + 1] = 0; a[n + 2] = -s; a[n + 3] = 0;
    a[n + 4] = 0; a[n + 5] = h; a[n + 6] = 0; a[n + 7] = 0;
    a[n + 8] = s; a[n + 9] = 0; a[n + 10] = c; a[n + 11] = 0;
    a[n + 12] = x; a[n + 13] = y; a[n + 14] = z; a[n + 15] = 1;
  };
  /** bar with its middle at x, y, z: l along (dx, dy, dz), w along the level axle (sx, sz), h square to both */
  const beam = (q: THREE.InstancedMesh, x: number, y: number, z: number, dx: number, dy: number, dz: number, sx: number, sz: number, l: number, h: number, w: number) => {
    const a = q.instanceMatrix.array as Float32Array, n = q.count++ * 16;
    a[n] = dx * l; a[n + 1] = dy * l; a[n + 2] = dz * l; a[n + 3] = 0;
    a[n + 4] = -dy * sz * h; a[n + 5] = (sz * dx - sx * dz) * h; a[n + 6] = dy * sx * h; a[n + 7] = 0;
    a[n + 8] = sx * w; a[n + 9] = 0; a[n + 10] = sz * w; a[n + 11] = 0;
    a[n + 12] = x; a[n + 13] = y; a[n + 14] = z; a[n + 15] = 1;
  };
  const pt = new Float32Array(6);
  /** strip into the die, marks on strip and coil · K = 0 nothing is drawn */
  function runCoil(c: CoilPlan, y: number, t: number, K: number, dark: THREE.InstancedMesh, light: THREE.InstancedMesh) {
    const along = (q: THREE.InstancedMesh, s: number, dy: number, l: number, h: number, w: number) => {
      stripAt(c, s, pt);
      const f = Math.hypot(pt[3], pt[5]);
      beam(q, pt[0], pt[1] + dy, pt[2], pt[3], pt[4], pt[5], -pt[5] / f, pt[3] / f, l, h, w);
    };
    const end = c.len[c.len.length - 1], fed = fedAt(t), l = (end - c.from) * K, gap = y - 0.008 - c.under;
    along(light, c.from + l / 2, -0.004, l, 0.008, c.w);
    if (gap > 0.03) along(dark, end, -0.008 - gap + (gap * K) / 2, Math.min(0.7, c.w + 0.2) * K, gap * K, (c.w + 0.1) * K);
    for (let s = (fed % 1) * c.pitch; s < c.from + l; s += c.pitch) along(dark, s, 0.003, 0.018, 0.006 * K, c.w * 0.96 * K);
    // the coil turns as much as the strip runs: lines on both faces and across the outside
    const q = c.coil, sx = -q.fz, sz = q.fx;
    for (let i = 0; i < COIL_MARKS; i++) {
      const a = (fed * c.pitch) / q.r + (i / COIL_MARKS) * Math.PI * 2, u = Math.cos(a), dx = Math.sin(a) * q.fx, dz = Math.sin(a) * q.fz;
      for (const e of [q.hw, -q.hw]) beam(dark, q.x + dx * q.r * 0.74 + sx * e, q.y + u * q.r * 0.74, q.z + dz * q.r * 0.74 + sz * e, dx, u, dz, sx, sz, q.r * 0.46 * K, 0.025, 0.012);
      beam(dark, q.x + dx * q.r, q.y + u * q.r, q.z + dz * q.r, dx, u, dz, sx, sz, 0.01, 0.025, q.hw * 2 * K);
    }
  }

  /** which lines work now, and how fast */
  function tempo(now: number) {
    const t = now / 1000;
    for (const r of runs) {
      const on = r.ids.some(wants);
      let pace = 0;
      if (on) for (const p of r.line.presses) if (wants(p.i)) pace = Math.max(pace, paceOf(p.i)); // the slowest one leads
      if (on && !r.on && r.k === 0) {
        // phase 0: every arm of the line goes to its part at once
        const [period, move] = rhythm(r.line.period, pace, !!r.line.coil);
        r.clock = { ...r.clock, period, move, off: Math.round(FILLED * (r.line.piles.find((p) => p.kind === "bin")?.cap ?? 9)) - t / period };
        r.lag = lagOf(r.line, period, move);
        r.last = -Infinity;
        r.epoch = ++epochs;
        r.pace = pace;
      } else if (on && pace !== r.pace) {
        const [period, move] = rhythm(r.line.period, pace, !!r.line.coil);
        if (r.line.out) {
          const n = Math.floor(phaseAt(r.clock, t) - r.line.out.at);
          r.gone = Array.from({ length: mostOf(r.line) }, (_, k) => goneAt(r, n - k));
          r.last = n;
          r.lag = lagOf(r.line, period, move);
        }
        r.clock = retime(r.clock, t, period, move);
        r.pace = pace;
      }
      r.on = on;
    }
  }

  return {
    tempo,
    /** lines are worked out, PLAY costs nothing more */
    ready: () => parts !== null,
    /** clock of the line this press strokes with, null = it works alone or its line rests */
    clockOf: (i: number): Pick<Run, "clock" | "epoch"> | null => (of.get(i)?.on ? of.get(i)! : null),
    /** where its finished parts go */
    binOf: (i: number) => of.get(i)?.line.piles.find((p) => p.kind === "bin"),
    /** works out the lines and lets the engine build the shaders, in idle time */
    warm(compile: (o: THREE.Object3D) => void) {
      if (dirty) rebuild();
      for (const o of [parts, bins, stands, sheets, lines]) if (o) compile(o);
    },
    /** machines moved / added / removed: the lines are worked out again before the next step */
    touch() {
      dirty = true;
    },
    /** how far a robot of no line may move: less next to a working arm */
    room: (i: number) => (calm.has(i) ? 0.25 : 1),
    has: (i: number) => of.has(i) && (of.get(i)!.on || of.get(i)!.k > 0),
    /** every machine of the line this one works in (itself when it has none) */
    lineOf(i: number): number[] {
      if (dirty) rebuild();
      const r = of.get(i);
      return r ? r.ids : [i];
    },
    /** one frame · hold = do not work out the lines again now (a machine is being dragged) */
    step(now: number, dk: number, hold: boolean, view: THREE.Frustum): boolean {
      if (dirty && !hold && (runs.some((r) => r.k > 0) || M.some((_, i) => wants(i)))) { // nothing plays: LAYOUT edits cost nothing here
        rebuild();
      }
      tempo(now);
      let busy = false;
      if (!parts || !lying || !bins || !stands || !sheets || !lines) return false;
      const had = parts.count > 0 || seen !== 0;
      parts.count = sheets.count = lines.count = 0;
      let sum = 0;
      for (const r of runs) {
        const { line } = r;
        if (!r.on && r.k === 0) continue;
        r.seen = view.intersectsBox(r.box) && r.ids.some(actor);
        if (!r.seen) {
          // nobody looks: the clock runs on, nothing is drawn
          r.k = r.on ? 1 : 0;
          for (const p of line.presses) r.pk.set(p.i, wants(p.i) ? 1 : 0);
          if (!r.on) r.ids.forEach(rest);
          continue;
        }
        const before = r.k;
        r.k = Math.min(1, Math.max(0, r.k + (r.on ? dk : -dk)));
        const K = ease(r.k);
        busy = true;
        const t = phaseAt(r.clock, now / 1000);
        for (const p of line.robots) {
          const s = actor(p.i);
          if (!s?.arm) continue;
          if (r.k > 0 && before > 0 && !view.intersectsBox(box[p.i])) continue; // not on screen: keeps its last pose
          const c = M[p.i];
          toolAt(line, p, c, t, o);
          solve(s.arm.rig, p.reach, o, j);
          poseArm(s, j, K, 1);
          const h = handAt(p, t);
          if (!h || K === 0) continue;
          const co = Math.cos(c.rotY), si = Math.sin(c.rotY), x = tip[0] * c.sx, z = tip[2] * c.sz;
          put(parts, c.x + co * x + si * z, c.y + tip[1] * c.sy - h.d * K, c.z - si * x + co * z, h.r * K, h.d * K);
        }
        for (const p of line.presses) {
          const s = actor(p.i);
          if (!s) continue;
          const k = Math.min(1, Math.max(0, (r.pk.get(p.i) ?? 0) + (wants(p.i) ? dk : -dk))), kk = ease(k);
          r.pk.set(p.i, k);
          press(s, p.open + (slideAt(p, t) - p.open) * kk, K, M[p.i].sy);
          const d = K > 0 ? Math.min(dieAt(p, t), 1 + kk) : 0; // not pressed here: it leaves as it came
          if (d) put(parts, p.x, p.y, p.z, (p.r0 + (p.r1 - p.r0) * (d - 1)) * K, (p.d0 + (p.d1 - p.d0) * (d - 1)) * K);
        }
        if (K > 0 && line.exit && actor(line.presses[line.exit.press].i) && exitAt(line, t, way)) put(parts, way[0], way[1], way[2], way[3] * K * way[5], way[4] * K * way[5]);
        if (K > 0 && line.out && actor(line.piles[line.out.pile].mach)) {
          const e = line.out;
          for (let n = Math.floor(t - e.at), k = mostOf(line); k > 0 && outAt(line, n, Math.max(0, now / 1000 - goneAt(r, n)), way); n--, k--) {
            const f = Math.hypot(way[3], way[5]);
            beam(parts, way[0], way[1], way[2], way[3], way[4], way[5], -way[5] / f, way[3] / f, e.r * K, e.d * K, e.r * K);
          }
        }
        if (line.coil && K > 0 && (actor(line.coil.feeders[0]) || actor(line.presses[0].i))) {
          runCoil(line.coil, line.presses[0].y, t, K, lines, sheets);
          if (partAt(line, t, way)) put(parts, way[0], way[1], way[2], line.presses[0].r1 * K, line.presses[0].d1 * K);
        }
        for (const p of line.piles) {
          if (K === 0 || !actor(p.mach)) continue;
          pileAt(p, pileT(r, p, t, now), pile);
          sum = (sum * 31 + pile.n * 1009 + Math.round(pile.scale * K * 1000) + Math.round(fallOf(r, p, t) * 1000) * 31 + p.mach + 1) % 1e12;
        }
      }
      if (sum !== seen) {
        seen = sum;
        lying.count = bins.count = stands.count = 0;
        for (const r of runs) {
          const K = ease(r.k);
          if (K === 0 || !r.seen) continue;
          const t = phaseAt(r.clock, now / 1000);
          for (const p of r.line.piles) {
            if (!actor(p.mach)) continue;
            pileAt(p, pileT(r, p, t, now), pile);
            const s = pile.scale * K;
            if (p.kind === "raw") put(stands, p.x, p.y, p.z, p.size * K, K, p.rot);
            else if (!p.own) put(bins, p.x, 0, p.z, K, K, p.rot);
            const fall = fallOf(r, p, t);
            // raw: the taken ones are the first slots (the top) · bin: the first slots are filled first, the last one is still falling
            for (let n = 0; n < pile.n; n++) {
              slot(p, p.kind === "raw" ? p.cap - 1 - n : n, at);
              const y = at[1] * s, high = n === pile.n - 1 ? (RIM - p.y) * s : y;
              put(lying, p.x + at[0] * s, p.y + y + (high - y) * fall, p.z + at[2] * s, p.r * s, p.d * s);
            }
          }
        }
        for (const q of [lying, bins, stands]) q.instanceMatrix.needsUpdate = true;
      }
      if (busy || had) for (const q of [parts, sheets, lines]) q.instanceMatrix.needsUpdate = true;
      return busy;
    },
    dispose() {
      for (const q of all()) q?.dispose();
      own.forEach((q) => q.dispose());
    },
  };
}
