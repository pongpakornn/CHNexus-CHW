// PLAY of the robot and coil lines (three.js side of robotLine.ts, coilLine.ts, robotRig.ts): poses the arms, moves the slides, draws parts, steel bins, raw stacks and the running strip.
//   Made for the on-demand loop of engine.ts: step() is called only while something plays, writes into fixed buffers, and returns false when all is at rest again.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Machine } from "./catalog";
import { bitAt, bitIn, buildCoils, fedAt, partAt, stripAt, type CoilPlan } from "./coilLine";
import COIL_OUTS from "./coilOut.json";
import EXIT from "./lineExit.json";
import PROPS from "./props.json";
import OUTS from "./zoneOut.json";
import DATA from "./playData.json";
import { pins, riders, slideBox, stripePlate, isSeyi } from "./pressRig";
import { phaseAt, retime, rhythm, type Clock } from "./pressSim";
import { BIN, buildLines, dieAt, dropAt, exitAt, flowAt, follow, handAt, outAt, pileAt, RIM, rowLeft, rowStep, slideAt, slot, tipAt, toolAt, type FlowPlan, type Line, type Pile, type PlayData } from "./robotLine";
import { ARM_BONE, BONES, newJoints, pieces, pose, rigOf, skin, solve, toolGeometry, type Joints, type Part, type Pose, type Rig } from "./robotRig";

const data = { ...DATA, exit: EXIT, outs: OUTS, coilOuts: COIL_OUTS } as unknown as PlayData;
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
const COIL_MARKS = 6, UP = [0, 1, 0];
const lagOf = (l: Line, period: number, move: number) => (l.out ? period * retime({ period: 1, move: 1, off: l.out.at, soft: true }, 0, period, move).off : 0);
/** most parts on a way out at once, with its row (0.6: rhythm() is never faster) */
const mostOf = (l: Line) => (l.out ? l.out.row + Math.ceil(l.out.time / (l.period * 0.6)) + 1 : l.flow ? Math.ceil(l.flow.done) : 0);
/** second part n of the line was let go · long ago = -Infinity */
const goneAt = (r: Run, n: number) => (n > r.last ? (n - r.clock.off) * r.clock.period + r.lag : (r.gone[r.last - n] ?? -Infinity));
const FILLED = 0.6; // so full is the bin when the line starts; every die has its part

/** props = the movable things of the plant as they stand now, by id (hidden: not in it) */
export function createPlay(scene: THREE.Scene, M: Machine[], box: THREE.Box3[], actor: (i: number) => Actor | undefined, wants: (i: number) => boolean, paceOf: (i: number) => number, model: (file: string) => Promise<THREE.BufferGeometry | undefined>, paint: THREE.Material, props?: ReadonlyMap<string, Machine>, exactPace: () => boolean = () => false) {
  let runs: Run[] = [];
  const of = new Map<number, Run>();
  let dirty = true;
  let parts: THREE.InstancedMesh | null = null; // in hands, dies and on the slide: written every frame
  let lying: THREE.InstancedMesh | null = null; // in bins and on stacks: written when something changed
  let bins: THREE.InstancedMesh | null = null;
  let stands: THREE.InstancedMesh | null = null;
  let sheets: THREE.InstancedMesh | null = null; // strip from the feeder into the die
  let lines: THREE.InstancedMesh | null = null; // lower die, marks that show the strip and the coil run
  let rings: THREE.InstancedMesh | null = null; // ZONE M: what the spot welder puts on the parts, and its sparks (bright, only while it welds)
  let plates: Record<string, THREE.InstancedMesh> = {}; // ZONE K, M: the parts from the last robot press on, also those in the bin, one mesh per look
  let bits: THREE.InstancedMesh | null = null; // coil lines with a chute: small parts and scrap, also those in the tote
  let binGeo = new THREE.BufferGeometry();
  let seen = 0; // what lying / bins show now (a number made of all counts), 0 = nothing
  const calm = new Set<number>(); // robots of no line that stand close to a working arm
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => (own.push(o), o);

  const metal = keep(new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.32, metalness: 0.65 }));
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0x5b6b7c, roughness: 0.6, metalness: 0.3 }));
  const strip = keep(new THREE.MeshStandardMaterial({ color: 0xd3d6da, roughness: 0.45, metalness: 0.35 }));
  const shine = keep(strip.clone()); // own material: rings have colours per piece, sharing one would switch the shader twice a frame
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.7 }));
  const cube = keep(new THREE.BoxGeometry(1, 1, 1));
  // pressed shell, upside down: radius 1, height 1 (a blank is the same shape, almost flat)
  const shell = keep(new THREE.LatheGeometry([[0, 1], [0.7, 1], [0.8, 0.95], [0.86, 0.8], [0.89, 0.2], [0.92, 0.1], [1, 0.08], [1, 0], [0.88, 0], [0.84, 0.1], [0.8, 0.8], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 28));
  const ring = keep(new THREE.LatheGeometry([[0.95, 0.5], [1, 0.5], [1, 1], [0.95, 1], [0.95, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 20)); // corners where those of the plate are
  const plate = keep(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.38, metalness: 0.6 }));
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const join = (list: THREE.BufferGeometry[]) => {
    const g = keep(mergeGeometries(list, false)!);
    list.forEach((b) => b.dispose());
    return g;
  };
  const stand = join([bar(1, 0.04, 1, 0, -0.02, 0), bar(0.9, 0.03, 0.9, 0, -0.45, 0), ...[-0.45, 0.45].flatMap((x) => [-0.45, 0.45].map((z) => bar(0.07, 0.58, 0.07, x, -0.31, z)))]);

  // small bent part of a coil line: half length 1, stands on y 0, its length along x
  const bit = join([bar(2, 0.1, 1.1, 0, 0.05, 0), bar(0.1, 0.75, 1.1, -0.95, 0.4, 0), bar(0.9, 0.6, 0.1, 0.1, 0.35, 0.52), bar(0.5, 0.1, 0.5, 1.1, 0.3, -0.2)]);

  // flat back plate: radius 1, height 1, one sheet seen from both sides · PAD = raised pad beside the hole + 5 small holes, SLOTS = bigger hole + 6 long holes (dark spots on both faces)
  const FACE = 0.6;
  const looks: Record<string, THREE.BufferGeometry> = {};
  for (const look of ["PAD", "SLOTS"]) {
    const pad = look === "PAD", hole = pad ? 0.34 : 0.42, hex = pad ? 0x9aa2aa : 0xc3c9cf;
    const list: THREE.BufferGeometry[] = [];
    const rim = [[hole, 0.3], [hole + 0.03, FACE], [0.84, FACE], [0.9, 1], [0.98, 1], [0.98, 0]];
    rim.slice(1).forEach((q, k) => list.push(colored(new THREE.LatheGeometry([rim[k], q].map(([x, y]) => new THREE.Vector2(x, y)), 20).toNonIndexed(), k === 0 ? 0x6b737b : hex)));
    if (pad) {
      const g = new THREE.CylinderGeometry(0.15, 0.2, 0.7, 5, 1, true).scale(1, 1, 1.5).translate(0.6, FACE + 0.35, 0);
      list.push(colored(g.toNonIndexed(), hex), colored(new THREE.CircleGeometry(0.15, 5).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1, 1.5).translate(0.6, FACE + 0.7, 0).toNonIndexed(), 0xb4bbc2));
    }
    for (const y of [FACE + 0.08, FACE - 0.08])
      for (let i = 0; i < (pad ? 5 : 6); i++) list.push(colored(new THREE.PlaneGeometry(0.1, pad ? 0.11 : 0.3).rotateX(-Math.PI / 2).translate(pad ? 0.6 : 0.63, y, 0).rotateY((i + (pad ? 1 : 0)) * (Math.PI / 3)).toNonIndexed(), 0x15181b));
    for (const g of list) g.deleteAttribute("uv");
    looks[look] = join(list);
  }

  const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 };
  const j = newJoints();
  const at = new Float32Array(3);
  const way = new Float32Array(8);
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

  const fallOf = (r: Run, p: Pile, t: number) => (p.late ? 0 : dropAt(p, t, r.clock.move));
  let asked = false, epochs = 0;
  const all = () => [parts, lying, bins, stands, sheets, lines, rings, bits, ...Object.values(plates)];
  const members = (l: Line) => [...l.robots.map((p) => p.i), ...l.presses.map((p) => p.i), ...(l.coil?.feeders ?? [])];
  function rebuild() {
    dirty = false;
    seen = 0;
    const old = new Map(runs.map((r) => [r.line.key, r]));
    // machines that leave a line go back to rest
    for (const i of of.keys()) rest(i);
    of.clear();
    const here = props ? follow(data, PROPS, props) : data;
    const robots = buildLines(M, here);
    runs = [...robots, ...buildCoils(M, here, robots)].map((line) => {
      const was = old.get(line.key);
      const ids = members(line), round = new THREE.Box3();
      for (const i of ids) round.union(box[i]);
      for (const w of [line.out, ...(line.flow?.moves ?? []).map((m) => m.way)]) if (w) round.expandByPoint(at3.set(w.way.at(-3)!, 0, w.way.at(-1)!)); // the last one ends in the bin
      const r: Run = { k: 0, on: false, seen: false, pk: new Map(), pace: 0, clock: { period: 1, move: 1, off: 0, soft: !line.coil }, epoch: 0, lag: 0, gone: [], last: -Infinity, ...was, line, ids, box: round.expandByScalar(2) };
      r.lag = lagOf(line, r.clock.period, r.clock.move);
      for (const i of ids) of.set(i, r);
      return r;
    });
    calm.clear();
    M.forEach((m, i) => {
      if (m.cat === "ROBOT" && !of.has(i) && runs.some((r) => r.line.robots.some((p) => Math.hypot(M[p.i].x - m.x, M[p.i].z - m.z) < 2))) calm.add(i);
    });
    const n = { parts: 0, lying: 0, bins: 0, stands: 0, sheets: 0, lines: 0, rings: 0, bits: 0 };
    const flat: Record<string, number> = {};
    for (const { line } of runs) {
      n.parts += line.robots.length + line.presses.length + 1 + mostOf(line);
      for (const p of line.piles) {
        if (p.small) n.bits += p.cap + 1;
        else if (!p.up) n.lying += p.cap;
        n[p.kind === "raw" ? "stands" : "bins"]++;
      }
      if (line.flow) {
        const tips = line.flow.welds.reduce((s, w) => s + w.tips.length, 0);
        const most = mostOf(line) + line.piles[line.flow.pile].cap;
        flat[line.flow.part] = (flat[line.flow.part] ?? 0) + most + 2; // + hand and die
        if (line.flow.ring >= 0) n.rings += most + tips * 3;
        n.lines += tips;
      }
      if (line.coil) {
        n.sheets += 2;
        n.lines += Math.ceil(line.coil.len.at(-1)! / line.coil.pitch) + 3 + COIL_MARKS * 3;
      }
    }
    const mesh = (cur: THREE.InstancedMesh | null | undefined, g: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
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
    rings = mesh(rings, ring, shine, n.rings);
    rings.name = "rings";
    bits = mesh(bits, bit, metal, n.bits);
    bits.name = "bits";
    rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n.rings) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    plates = Object.fromEntries(Object.entries(looks).map(([look, g]) => [look, mesh(plates[look], g, plate, flat[look] ?? 0)]));
    for (const q of Object.values(plates)) q.name = "plates";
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
  /** round part with its middle d / 2 over x, y, z, its top looks to ux, uy, uz (length 1, never along 0.6, 0, 0.8) */
  const disc = (q: THREE.InstancedMesh, x: number, y: number, z: number, ux: number, uy: number, uz: number, r: number, d: number) => {
    const a = q.instanceMatrix.array as Float32Array, n = q.count++ * 16, l = Math.hypot(uy * 0.8, uz * 0.6 - ux * 0.8, uy * 0.6);
    const ax = (uy * 0.8) / l, ay = (uz * 0.6 - ux * 0.8) / l, az = (-uy * 0.6) / l;
    a[n] = ax * r; a[n + 1] = ay * r; a[n + 2] = az * r; a[n + 3] = 0;
    a[n + 4] = ux * d; a[n + 5] = uy * d; a[n + 6] = uz * d; a[n + 7] = 0;
    a[n + 8] = (ay * uz - az * uy) * r; a[n + 9] = (az * ux - ax * uz) * r; a[n + 10] = (ax * uy - ay * ux) * r; a[n + 11] = 0;
    a[n + 12] = x - (ux * d) / 2; a[n + 13] = y + ((1 - uy) * d) / 2; a[n + 14] = z - (uz * d) / 2; a[n + 15] = 1;
  };
  const pt = new Float32Array(6);
  /** colour of the next one */
  const tint = (q: THREE.InstancedMesh, r: number, g: number, b: number) => void q.instanceColor!.setXYZ(q.count, r, g, b);
  /** part n of a bin they stand in */
  const lie = (q: THREE.InstancedMesh, p: Pile, n: number, s: number) => {
    slot(p, n, at);
    const up = p.up ?? UP;
    disc(q, p.x + at[0] * s, p.y + at[1] * s, p.z + at[2] * s, up[0], up[1], up[2], p.r * s, p.d * s);
  };
  const spin = new THREE.Euler(0, 0, 0, "YZX"), m4 = new THREE.Matrix4(), big = new THREE.Vector3();
  /** small parts and scrap of a coil line: on the chutes and in the totes */
  function runBits(line: Line, t: number, K: number, q: THREE.InstancedMesh) {
    const one = (p: Pile, x: number, y: number, z: number, s: number) => {
      const r = p.r * s;
      m4.makeRotationFromEuler(spin.set(way[5], way[3], way[4]));
      if (p.small === "scrap") big.set(r * 1.2, r * 0.4, r * 0.3);
      else big.setScalar(r);
      m4.scale(big).setPosition(x, y, z).toArray(q.instanceMatrix.array, q.count++ * 16);
    };
    line.coil!.chutes.forEach((_, k) => {
      const p = line.piles[k];
      if (bitAt(line, k, t, way)) one(p, way[0], way[1], way[2], K);
      pileAt(p, t, pile);
      const s = pile.scale * K;
      for (let n = 0; n < pile.n; n++) {
        bitIn(p, n, way);
        one(p, p.x + way[0] * s, p.y + way[1] * s, p.z + way[2] * s, s);
      }
    });
  }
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

  /** ZONE K, M: the parts behind the last robot, with the ring of the welder, its electrodes and sparks */
  function runFlow(r: Run, e: FlowPlan, t: number, K: number, parts: THREE.InstancedMesh, rings: THREE.InstancedMesh, dark: THREE.InstancedMesh) {
    const p = r.line.presses[e.press], kk = ease(r.pk.get(p.i) ?? 0), bin = r.line.piles[e.pile];
    for (let n = Math.floor(t - e.at); flowAt(r.line, n, t, way); n--) {
      const hit = Math.min(way[7], kk), R = (p.r0 + (p.r1 - p.r0) * hit) * K, d = (p.d0 + (p.d1 - p.d0) * hit) * K;
      disc(parts, way[0], way[1], way[2], way[3], way[4], way[5], R, d);
      if (way[6] <= 0) continue;
      // the ring comes out of its tote, over the part and down onto it
      const g = way[6], [x, y, z] = e.welds[e.ring].ring!, f = 1 - ease(Math.min(1, g * 1.3)), s = Math.min(1, g * 8) * (1 - 0.3 * f);
      tint(rings, 1, 1, 1);
      disc(rings, way[0] + (x - way[0]) * f, way[1] + (y - way[1]) * f + 0.14 * Math.sin(Math.PI * g), way[2] + (z - way[2]) * f, way[3], way[4], way[5], R * s, d * s);
    }
    pileAt(bin, t, pile);
    for (let n = 0; n < pile.n; n++) {
      lie(parts, bin, n, pile.scale * K);
      if (e.ring < 0) continue;
      tint(rings, 1, 1, 1);
      lie(rings, bin, n, pile.scale * K);
    }
    const down = tipAt(t);
    if (down > 0) for (const w of e.welds) for (const [x, y, z] of w.tips) {
      const top = w.at[1] + p.d0 * FACE, l = (y - top) * down * K;
      beam(dark, x, y - l / 2, z, 1, 0, 0, 0, 1, 0.022, l, 0.022);
      if (down > 0.98) for (let i = 0; i < 3; i++) {
        // small sparks around the tip, from the clock too
        const q = t * 60 + i * 2.1, g = 0.5 + 0.5 * Math.sin(q * 3.7);
        tint(rings, 14, 11, 5);
        put(rings, x + 0.05 * g * Math.cos(q), top + 0.04 * (1 - g), z + 0.05 * g * Math.sin(q), (0.006 + 0.01 * g) * K, (0.006 + 0.01 * g) * K);
      }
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
        const [period, move] = rhythm(r.line.period, pace, !!r.line.coil, exactPace());
        r.clock = { ...r.clock, period, move, off: Math.round(FILLED * (r.line.piles.find((p) => p.kind === "bin")?.cap ?? 9)) - t / period };
        r.lag = lagOf(r.line, period, move);
        r.last = -Infinity;
        r.epoch = ++epochs;
        r.pace = pace;
      } else if (on && pace !== r.pace) {
        const [period, move] = rhythm(r.line.period, pace, !!r.line.coil, exactPace());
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
      for (const o of [parts, bins, stands, sheets, lines, rings, bits, ...Object.values(plates)]) if (o) compile(o);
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
      if (!parts || !lying || !bins || !stands || !sheets || !lines || !rings || !bits) return false;
      const had = parts.count > 0 || seen !== 0;
      parts.count = sheets.count = lines.count = rings.count = bits.count = 0;
      for (const look in plates) plates[look].count = 0;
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
          put(line.flow && p === line.robots[line.robots.length - 1] ? plates[line.flow.part] : parts, c.x + co * x + si * z, c.y + tip[1] * c.sy - h.d * K, c.z - si * x + co * z, h.r * K, h.d * K);
        }
        for (const p of line.presses) {
          const s = actor(p.i);
          if (!s) continue;
          const k = Math.min(1, Math.max(0, (r.pk.get(p.i) ?? 0) + (wants(p.i) ? dk : -dk))), kk = ease(k);
          r.pk.set(p.i, k);
          press(s, p.open + (slideAt(p, t) - p.open) * kk, K, M[p.i].sy);
          const d = K > 0 && line.flow?.press !== line.presses.indexOf(p) ? Math.min(dieAt(p, t), 1 + kk) : 0; // not pressed here: it leaves as it came
          if (d && line.flow && line.presses[line.flow.press - 1] === p && dieAt(p, t) > 1.5) put(plates[line.flow.part], p.x, p.y, p.z, p.r1 * K, p.d1 * K);
          else if (d) put(parts, p.x, p.y, p.z, (p.r0 + (p.r1 - p.r0) * (d - 1)) * K, (p.d0 + (p.d1 - p.d0) * (d - 1)) * K);
        }
        if (K > 0 && line.exit && actor(line.presses[line.exit.press].i) && exitAt(line, t, way)) put(parts, way[0], way[1], way[2], way[3] * K * way[5], way[4] * K * way[5]);
        if (K > 0 && line.out && actor(line.out.mach)) {
          const e = line.out;
          let slid = 0;
          for (let n = Math.floor(t - e.at), k = mostOf(line); k > 0; n--, k--) {
            const s = Math.max(0, now / 1000 - goneAt(r, n)), g = e.row ? K * rowLeft(now / 1000 - goneAt(r, n + e.row)) : K;
            if (g <= 0 || !outAt(line, n, s, way, slid)) break;
            slid += rowStep(s);
            const f = Math.hypot(way[3], way[5]);
            beam(parts, way[0], way[1], way[2], way[3], way[4], way[5], -way[5] / f, way[3] / f, e.r * g, e.d * g, e.r * g);
          }
        }
        if (K > 0 && line.flow && actor(line.presses[line.flow.press].i)) runFlow(r, line.flow, t, K, plates[line.flow.part], rings, lines);
        if (line.coil && K > 0 && (actor(line.coil.feeders[0]) || actor(line.presses[0].i))) {
          runCoil(line.coil, line.presses[0].y, t, K, lines, sheets);
          if (line.coil.chutes.length) runBits(line, t, K, bits);
          else if (partAt(line, t, way)) put(parts, way[0], way[1], way[2], line.presses[0].r1 * K, line.presses[0].d1 * K);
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
            if (!actor(p.mach) || p.up || p.small) continue; // upright: runFlow, small: runBits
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
      if (busy || had) {
        for (const q of [parts, sheets, lines, rings, bits, ...Object.values(plates)]) q.instanceMatrix.needsUpdate = true;
        rings.instanceColor!.needsUpdate = true;
      }
      return busy;
    },
    dispose() {
      for (const q of all()) q?.dispose();
      own.forEach((q) => q.dispose());
    },
  };
}
