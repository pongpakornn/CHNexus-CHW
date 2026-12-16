// PLAY of the robot lines (three.js side of robotLine.ts + robotRig.ts): poses the arms, moves the slides, draws parts, pallets and raw stacks.
//   Made for the on-demand loop of engine.ts: step() is called only while something plays, writes into fixed buffers, and returns false when all is at rest again.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Machine } from "./catalog";
import EXIT from "./lineExit.json";
import DATA from "./playData.json";
import { pins, riders, slideBox, isSeyi } from "./pressRig";
import { buildLines, dieAt, exitAt, handAt, pileAt, slideAt, slot, toolAt, type Line, type PlayData } from "./robotLine";
import { ARM_BONE, BONES, newJoints, pieces, pose, rigOf, skin, solve, toolGeometry, type Joints, type Part, type Pose, type Rig } from "./robotRig";

const data = { ...DATA, exit: EXIT } as unknown as PlayData;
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
  const seyi = isSeyi(parts);
  for (const p of parts) {
    const r = riders(p, box, seyi), n = r ? null : pins(p, box);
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

type Run = { line: Line; k: number; t0: number; on: boolean };
const START = 5; // cycles already done when the line starts: every die is full, some parts on the pallet

export function createPlay(scene: THREE.Scene, M: Machine[], box: THREE.Box3[], actor: (i: number) => Actor | undefined, wants: (i: number) => boolean) {
  let runs: Run[] = [];
  const of = new Map<number, Run>();
  let dirty = true;
  let parts: THREE.InstancedMesh | null = null; // in hands, dies and on the slide: written every frame
  let lying: THREE.InstancedMesh | null = null; // on pallets and stacks: written when something changed
  let boards: THREE.InstancedMesh | null = null;
  let stands: THREE.InstancedMesh | null = null;
  let seen = 0; // what lying / boards show now (a number made of all counts), 0 = nothing
  const calm = new Set<number>(); // robots of no line that stand close to a working arm
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => (own.push(o), o);

  const metal = keep(new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.32, metalness: 0.65 }));
  const wood = keep(new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.85 }));
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0x5b6b7c, roughness: 0.6, metalness: 0.3 }));
  // pressed shell, upside down: radius 1, height 1 (a blank is the same shape, almost flat)
  const shell = keep(new THREE.LatheGeometry([[0, 1], [0.7, 1], [0.8, 0.95], [0.86, 0.8], [0.89, 0.2], [0.92, 0.1], [1, 0.08], [1, 0], [0.88, 0], [0.84, 0.1], [0.8, 0.8], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 36));
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const join = (list: THREE.BufferGeometry[]) => {
    const g = keep(mergeGeometries(list, false)!);
    list.forEach((b) => b.dispose());
    return g;
  };
  // pallet 1 x 1, top at 0
  const pallet = join([...[-0.43, -0.215, 0, 0.215, 0.43].map((x) => bar(0.14, 0.022, 1, x, -0.011, 0)), ...[-0.43, 0, 0.43].flatMap((z) => [bar(1, 0.022, 0.1, 0, -0.033, z), ...[-0.43, 0, 0.43].map((x) => bar(0.12, 0.084, 0.1, x, -0.086, z)), bar(1, 0.02, 0.1, 0, -0.138, z)])]);
  const stand = join([bar(1, 0.04, 1, 0, -0.02, 0), bar(0.9, 0.03, 0.9, 0, -0.45, 0), ...[-0.45, 0.45].flatMap((x) => [-0.45, 0.45].map((z) => bar(0.07, 0.58, 0.07, x, -0.31, z)))]);

  const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 };
  const j = newJoints();
  const at = new Float32Array(3);
  const way = new Float32Array(6);
  const pile = { n: 0, scale: 1 };

  function rebuild() {
    dirty = false;
    seen = 0;
    const old = new Map(runs.map((r) => [r.line.key, r]));
    // machines that leave a line go back to rest
    for (const i of of.keys()) rest(i);
    of.clear();
    runs = buildLines(M, data).map((line) => {
      const was = old.get(line.key);
      const r: Run = { line, k: was?.k ?? 0, t0: was?.t0 ?? 0, on: was?.on ?? false };
      for (const p of line.robots) of.set(p.i, r);
      for (const p of line.presses) of.set(p.i, r);
      return r;
    });
    calm.clear();
    M.forEach((m, i) => {
      if (m.cat === "ROBOT" && !of.has(i) && runs.some((r) => r.line.robots.some((p) => Math.hypot(M[p.i].x - m.x, M[p.i].z - m.z) < 2))) calm.add(i);
    });
    const n = { parts: 0, lying: 0, boards: 0, stands: 0 };
    for (const { line } of runs) {
      n.parts += line.robots.length + line.presses.length + 1;
      for (const p of line.piles) {
        n.lying += p.cap;
        n[p.kind === "raw" ? "stands" : "boards"]++;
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
    boards = mesh(boards, pallet, wood, n.boards);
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

  return {
    /** works out the lines and lets the engine build the shaders, in idle time */
    warm(compile: (o: THREE.Object3D) => void, arm: THREE.Object3D) {
      if (dirty) rebuild();
      for (const o of [arm, parts, boards, stands]) if (o) compile(o);
    },
    /** machines moved / added / removed: the lines are worked out again before the next step */
    touch() {
      dirty = true;
    },
    /** how far a robot of no line may move: less next to a working arm */
    room: (i: number) => (calm.has(i) ? 0.25 : 1),
    /** all at rest, at once */
    stop() {
      for (const r of runs) r.k = 0;
      for (const i of of.keys()) rest(i);
      for (const q of [parts, lying, boards, stands]) if (q) q.count = 0;
      seen = 0;
    },
    busy: () => runs.some((r) => r.k > 0),
    has: (i: number) => of.has(i) && (of.get(i)!.on || of.get(i)!.k > 0),
    /** every machine of the line this one works in (itself when it has none) */
    lineOf(i: number): number[] {
      if (dirty) rebuild();
      const r = of.get(i);
      return r ? [...r.line.robots.map((p) => p.i), ...r.line.presses.map((p) => p.i)] : [i];
    },
    /** one frame · hold = do not work out the lines again now (a machine is being dragged) */
    step(now: number, dk: number, hold: boolean, view: THREE.Frustum): boolean {
      if (dirty && !hold) {
        rebuild();
      }
      let busy = false;
      if (!parts || !lying || !boards || !stands) return false;
      const had = parts.count > 0 || seen !== 0;
      parts.count = 0;
      let sum = 0;
      for (const r of runs) {
        const { line } = r;
        r.on = line.robots.some((p) => wants(p.i)) || line.presses.some((p) => wants(p.i));
        if (!r.on && r.k === 0) continue;
        if (r.k === 0) r.t0 = now; // phase 0: every arm of the line goes to its part at once
        const before = r.k;
        r.k = Math.min(1, Math.max(0, r.k + (r.on ? dk : -dk)));
        const K = ease(r.k);
        busy = true;
        const t = START + (now - r.t0) / 1000 / line.period;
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
          press(s, slideAt(p, t), K, M[p.i].sy);
          const d = K > 0 ? dieAt(p, t) : 0;
          if (d) put(parts, p.x, p.y, p.z, (p.r0 + (p.r1 - p.r0) * (d - 1)) * K, (p.d0 + (p.d1 - p.d0) * (d - 1)) * K);
        }
        if (K > 0 && line.exit && actor(line.presses[line.exit.press].i) && exitAt(line, t, way)) put(parts, way[0], way[1], way[2], way[3] * K * way[5], way[4] * K * way[5]);
        for (const p of line.piles) {
          if (K === 0 || !actor(p.mach)) continue;
          pileAt(p, t, pile);
          sum = (sum * 31 + pile.n * 1009 + Math.round(pile.scale * K * 1000) + p.mach + 1) % 1e12;
        }
      }
      if (sum !== seen) {
        seen = sum;
        lying.count = boards.count = stands.count = 0;
        for (const r of runs) {
          const K = ease(r.k);
          if (K === 0) continue;
          const t = START + (now - r.t0) / 1000 / r.line.period;
          for (const p of r.line.piles) {
            if (!actor(p.mach)) continue;
            pileAt(p, t, pile);
            const s = pile.scale * K;
            put(p.kind === "raw" ? stands : boards, p.x, p.y, p.z, p.size * (p.kind === "raw" ? K : s), p.kind === "raw" ? K : s, p.rot);
            // raw: the taken ones are the first slots (the top) · pallet: the first slots are filled first
            for (let n = 0; n < pile.n; n++) {
              slot(p, p.kind === "raw" ? p.cap - 1 - n : n, at);
              put(lying, p.x + at[0] * s, p.y + at[1] * s, p.z + at[2] * s, p.r * s, p.d * s);
            }
          }
        }
        for (const q of [lying, boards, stands]) q.instanceMatrix.needsUpdate = true;
      }
      if (busy || had) parts.instanceMatrix.needsUpdate = true;
      return busy;
    },
    dispose() {
      for (const q of [parts, lying, boards, stands]) q?.dispose();
      own.forEach((q) => q.dispose());
    },
  };
}
