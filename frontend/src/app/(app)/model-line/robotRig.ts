// ROBOT rig (pure geometry, test: robotRig.test.ts): one robot file -> one skinned geometry whose pieces hang on joints, so the arm stays ONE arm.
//   base (static) -> J1 yaw -> J2 lower arm -> J3 forearm -> J5 wrist / tool -> rod -> cup (the point that carries the part)
//   The models have no joints, but every piece is its own loose part: the joint centres are read from the round caps / balls of the model.
//   At rest (k = 0) every bone is the identity: exactly the original robot. Everything here is in robot space (origin = J1 axis, +Z = forward).
import * as THREE from "three";

export type Part = { name: string; geo: THREE.BufferGeometry }; // name = node name, geo = indexed, positions already in robot space
type V2 = { y: number; z: number };
export type Rig = {
  kind: "arm" | "beam"; // beam = column robot with a sliding beam (RB-340-48..53, 62..66)
  j2: V2; // beam: middle of the beam
  j3: V2;
  j5: V2; // beam: front end of the beam
  a: V2; // wrist -> start of the rod while working (beam: 0)
  tilt: number; // turn of the tool that brings it level (gripper straight down)
  tube: { s0: number; len: number; ang: number; tip: V2; level: number; hang: V2; } | null; // BXP: its own tube is the rod (s0 = part of it inside the flange)
};
/** where the wrist works for one robot: part radius r0..r1 (from the J1 axis) is spread over wrist radius w0..w1, the rod covers the rest */
export type Reach = { r0: number; r1: number; w0: number; w1: number };
export type Pose = { r: number; y: number; yaw: number; skew: number }; // top middle of the part, around the J1 axis · skew = the arm stands this much beside it and the rod turns back (round a press column)
export const BONES = 8;
const BASE = 0, SHOULDER = 1, LOWER = 2, FORE = 3, TOOL = 4, ROD = 5, CUP = 6, PLATE = 7;

const STEM = 0.1; // rod end -> top of the part
const RISE = { arm: 0.12, tube: 0.75, beam: 0.02 }; // how much higher the rod starts than it ends
const ROD_MIN = 0.22;

const tok = (name: string) => name.split("_").slice(1).map((t) => t.replace(/\.\d+$/, ""));
const keyOf = (name: string) => tok(name.replace(/^RB_340_\d+_/, "RB_")).join("_"); // "RS_ArmBody" -> ArmBody, "RB_340_53_alu" -> alu

type Comp = { tris: number; min: THREE.Vector3; max: THREE.Vector3; c: THREE.Vector3; s: THREE.Vector3; id: number };
/** loose pieces of a geometry (vertices on the same spot belong together); of = piece of every vertex */
export function pieces(geo: THREE.BufferGeometry): { list: Comp[]; of: Int32Array } {
  const p = geo.attributes.position.array as ArrayLike<number>;
  const ix = geo.index!.array;
  const n = p.length / 3;
  const par = new Int32Array(n);
  const spot = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const k = (Math.round(p[i * 3] * 2000) * 1e5 + Math.round(p[i * 3 + 1] * 2000)) * 1e5 + Math.round(p[i * 3 + 2] * 2000); // half a millimetre
    const v = spot.get(k);
    if (v === undefined) spot.set(k, i);
    par[i] = v ?? i;
  }
  const find = (a: number) => {
    while (par[a] !== a) a = par[a] = par[par[a]];
    return a;
  };
  for (let t = 0; t < ix.length; t += 3) {
    const a = find(ix[t]);
    par[find(ix[t + 1])] = a;
    par[find(ix[t + 2])] = a;
  }
  const byRoot = new Map<number, Comp>();
  const of = new Int32Array(n);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let c = byRoot.get(r);
    if (!c) byRoot.set(r, (c = { tris: 0, min: new THREE.Vector3(1e9, 1e9, 1e9), max: new THREE.Vector3(-1e9, -1e9, -1e9), c: new THREE.Vector3(), s: new THREE.Vector3(), id: byRoot.size }));
    of[i] = c.id;
    v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    c.min.min(v);
    c.max.max(v);
  }
  const list = [...byRoot.values()];
  for (let t = 0; t < ix.length; t += 3) list[of[ix[t]]].tris++;
  for (const c of list) {
    c.c.addVectors(c.min, c.max).multiplyScalar(0.5);
    c.s.subVectors(c.max, c.min);
  }
  return { list, of };
}

const at = (c: Comp): V2 => ({ y: c.c.y, z: c.c.z });
const dist = (a: V2, b: V2) => Math.hypot(a.y - b.y, a.z - b.z);
const ang = (from: V2, to: V2) => Math.atan2(to.y - from.y, to.z - from.z); // elevation: 0 = forward, +90 = up
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const smax = (a: number, b: number) => (a + b + Math.sqrt((a - b) * (a - b) + 0.02)) / 2; // max without a kink

/** joints of the robot, or null when the file is no arm we know (placeholder box, uploaded model) */
export function rigOf(parts: Part[]): Rig | null {
  const get = new Map(parts.map((p) => [keyOf(p.name), p.geo]));
  const list = (k: string) => (get.has(k) ? pieces(get.get(k)!).list : []);
  const low = { y: 0, z: 0 };
  if (get.has("SlabLowerArm") && get.has("DiscTube")) {
    // BXP: motor on the J2 axis, elbow drum, wrist ring, and its own tube + disc
    const j2 = at(list("SlabMotors").sort((a, b) => Math.abs(b.c.x) - Math.abs(a.c.x))[0]);
    const j3 = at(list("SlabElbow")[0]);
    const j5 = at(list("SlabWristRing")[0]);
    const tube = list("DiscTube").sort((a, b) => b.s.z - a.s.z)[0];
    const t0 = { y: tube.max.y - 0.03, z: tube.min.z + 0.02 };
    const tip = { y: tube.min.y + 0.03, z: tube.max.z - 0.02 };
    const plate = list("DiscPlate")[0];
    // tilt of the plate: its thickness is small, so the box gives it (height over depth)
    const g = get.get("DiscPlate")!;
    const n = plateNormal(g);
    const level = Math.atan2(n.z, n.y);
    const top = { y: plate.c.y, z: plate.c.z };
    const h = { y: top.y - tip.y, z: top.z - tip.z };
    return {
      kind: "arm", j2, j3, j5, a: low, tilt: 0,
      tube: { s0: dist(j5, t0), len: dist(j5, tip), ang: ang(j5, tip), tip, level, hang: { y: h.y * Math.cos(level) + h.z * Math.sin(level), z: h.z * Math.cos(level) - h.y * Math.sin(level) } },
    };
  }
  let j2: V2, j3: V2, j5: V2;
  if (get.has("ArmBody") && get.has("ArmCaps")) {
    // round caps on both sides of the shoulder and the elbow · the wrist = the small ball at the far end
    const caps = list("ArmCaps").sort((a, b) => a.c.y - b.c.y);
    j2 = at(caps[0]);
    j3 = at(caps[caps.length - 1]);
    const body = list("ArmBody");
    const balls = body.filter((c) => Math.abs(c.s.y - c.s.z) < 0.012 && Math.abs(c.s.x - c.s.y) < 0.012);
    j5 = at(balls.sort((a, b) => dist(at(b), j3) - dist(at(a), j3))[0]);
  } else if (get.has("Arm_steel") && get.has("Wrist_paint")) {
    j2 = at(list("Arm_steel").sort((a, b) => b.s.x - a.s.x)[0]);
    j3 = at(list("Arm_paint").filter((c) => Math.abs(c.s.y - c.s.z) < 0.02 && Math.abs(c.c.x) < 0.02).sort((a, b) => b.c.y - a.c.y)[0]);
    j5 = at(list("Wrist_paint").sort((a, b) => b.c.y - a.c.y)[0]);
  } else if (get.has("alu") && get.has("col")) {
    const beam = list("alu").sort((a, b) => b.s.x * b.s.y * b.s.z - a.s.x * a.s.y * a.s.z)[0];
    j2 = { y: beam.c.y, z: 0 };
    return { kind: "beam", j2, j3: { y: list("col").sort((a, b) => b.max.y - a.max.y)[0].min.y, z: 0 }, j5: { y: beam.c.y, z: beam.max.z }, a: low, tilt: 0, tube: null };
  } else return null;
  // gripper: the rod is held between the jaws, straight under the wrist · suction beam: the rod starts at its end · welding torch: at the wrist
  let a: V2 = low;
  let tilt = 0;
  if (!get.has("Effector_copper") && get.has("Effector_dark")) {
    const box = new THREE.Box3();
    list("Effector_dark").forEach((c) => box.expandByPoint(c.min).expandByPoint(c.max));
    const end = { y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
    if (get.has("Effector_boom")) a = { y: end.y - j5.y, z: end.z - j5.z };
    else {
      tilt = -Math.PI / 2 - ang(j5, end);
      a = { y: -dist(j5, end), z: 0 };
    }
  }
  return { kind: "arm", j2, j3, j5, a, tilt, tube: null };
}
/** area-weighted normal of a flat round part, pointing up */
function plateNormal(g: THREE.BufferGeometry): THREE.Vector3 {
  const p = g.attributes.position as THREE.BufferAttribute;
  const ix = g.index!;
  const best = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < ix.count; i += 3) {
    a.fromBufferAttribute(p, ix.getX(i));
    b.fromBufferAttribute(p, ix.getX(i + 1)).sub(a);
    c.fromBufferAttribute(p, ix.getX(i + 2)).sub(a);
    b.cross(c);
    const l = b.length();
    if (l > area && Math.abs(b.y) > 0.7 * l) {
      area = l;
      best.copy(b).multiplyScalar(Math.sign(b.y) / l);
    }
  }
  return best;
}

const STATIC = /^(Riser|FloorPlate|Base(Ring|Flange)?|Own.*|Controller.*|Stand.*|Cell.*|Lamp\d*|Extras|SlabBase|cab|top|cyan|patch|blue|red|scr|cond|cb|cg|clear|pf|pipe|Base_.*)$/;
/** bone of every vertex (two bones with a weight for hoses, so they bend instead of tearing) */
export function skin(rig: Rig, part: Part): { index: Uint8Array; weight: Float32Array } {
  const p = part.geo.attributes.position.array as ArrayLike<number>;
  const n = p.length / 3;
  const index = new Uint8Array(n * 4);
  const weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) weight[i * 4] = 1;
  const k = keyOf(part.name);
  const { j2, j3, j5 } = rig;
  const all = (b: number) => {
    for (let i = 0; i < n; i++) index[i * 4] = b;
  };
  const each = (f: (c: Comp) => number | ((i: number) => void)) => {
    const { list, of } = pieces(part.geo);
    const r = list.map(f);
    for (let i = 0; i < n; i++) {
      const b = r[of[i]];
      if (typeof b === "number") index[i * 4] = b;
      else b(i);
    }
  };
  const mix = (i: number, a: number, b: number, w: number) => {
    index[i * 4] = a;
    index[i * 4 + 1] = b;
    weight[i * 4] = 1 - w;
    weight[i * 4 + 1] = w;
  };
  // cable along the arm: its place along shoulder -> elbow -> wrist says which two bones pull at it
  const l1 = dist(j2, j3), l2 = dist(j3, j5);
  const along = (i: number) => {
    const y = p[i * 3 + 1], z = p[i * 3 + 2];
    const on = (a: V2, b: V2, l: number) => clamp(((y - a.y) * (b.y - a.y) + (z - a.z) * (b.z - a.z)) / (l * l), 0, 1);
    const t1 = on(j2, j3, l1), t2 = on(j3, j5, l2);
    const d1 = Math.hypot(y - j2.y - t1 * (j3.y - j2.y), z - j2.z - t1 * (j3.z - j2.z));
    const d2 = Math.hypot(y - j3.y - t2 * (j5.y - j3.y), z - j3.z - t2 * (j5.z - j3.z));
    const s = d1 < d2 ? t1 * l1 : l1 + t2 * l2;
    const b = 0.16; // half of the bend
    if (s < b) mix(i, SHOULDER, LOWER, smooth(s / b));
    else if (s < l1 + b) mix(i, LOWER, FORE, smooth(clamp((s - l1 + b) / (2 * b), 0, 1)));
    else mix(i, FORE, TOOL, smooth(clamp((s - l1 - l2 + b) / b, 0, 1)));
  };
  if (rig.kind === "beam") {
    const lift = rig.j3.y; // the round part of the column grows out of the square one
    if (STATIC.test(k)) all(BASE);
    else
      each((c) => {
        if (Math.abs(c.c.x) > 0.5 || c.max.y < lift - 0.02) return BASE;
        if (k === "grn" || k === "orng" || (k === "cap" && c.min.y < 1.2 && c.s.z < 0.4 && Math.abs(c.c.x) > 0.05)) return (i) => mix(i, LOWER, FORE, smooth(clamp((p[i * 3 + 2] - 0.05) / 0.45, 0, 1)));
        if (k === "white" || k === "yel" || (c.min.y > rig.j2.y + 0.02 && c.s.z < 0.5 && c.c.z < 0.2)) return LOWER; // the lift motor stays on the column
        if (k === "col") return (i) => mix(i, SHOULDER, LOWER, p[i * 3 + 1] > c.c.y ? 1 : 0);
        if (Math.abs(c.c.z) < 0.02 && c.max.y < rig.j2.y - 0.04 && c.s.z < 0.5) return c.c.y < lift + 0.02 ? SHOULDER : LOWER;
        return FORE;
      });
    return { index, weight };
  }
  if (/hose|Cables_cable/i.test(k))
    each((c) => {
      if (k.startsWith("Cables") && c.max.y < 0.4) return BASE; // on the floor
      return along;
    });
  else if (STATIC.test(k)) all(BASE);
  else if (k === "DiscPlate") all(PLATE);
  else if (k === "DiscFixture") all(CUP);
  else if (k === "DiscTube") each((c) => (c.s.z > 0.6 ? ROD : TOOL));
  else if (/^(Wrist|Effector|SlabWristFlange)/.test(k)) all(TOOL);
  else if (/^(SlabElbow|SlabCovers|SlabFore|SlabWristRing|SlabBeacon|Beacon)/.test(k)) all(FORE);
  else if (k === "SlabLowerArm") all(LOWER);
  else if (/^(SlabShoulder|SlabMotors|BaseEgg|BaseLabel)$/.test(k)) all(SHOULDER);
  else if (/^Arm/.test(k))
    each((c) => {
      const m = at(c);
      if (k.startsWith("Arm_")) {
        // balancer beside the lower arm: one end on the shoulder, the other on the arm
        if (Math.abs(c.c.x) > 0.1 && c.c.x < 0 && c.c.y > j2.y + 0.02 && c.c.y < j3.y - 0.1 * l1 && c.s.y < 0.5 * l1 && k !== "Arm_paint") return (i) => mix(i, SHOULDER, LOWER, clamp((p[i * 3 + 1] - j2.y) / (0.5 * l1), 0, 1));
        if (m.y < j2.y + 0.15 * l1) return SHOULDER;
      }
      if (dist(m, j5) < 0.25 * l2) return TOOL;
      if (dist(m, j2) < 0.02 || dist(m, { y: (j2.y + j3.y) / 2, z: (j2.z + j3.z) / 2 }) < 0.25 * l1) return LOWER;
      return FORE;
    });
  else all(BASE);
  return { index, weight };
}

/** 1 = this lamp sits on the arm and moves with it */
export const onArm = (name: string) => /^(Slab)?Beacon/.test(keyOf(name));
export const ARM_BONE = FORE;

/** the added tool: rod (unit length along +Z) + stem and cup, drawn only while the robot works · null = the model has its own (BXP) */
export function toolGeometry(rig: Rig): { geo: THREE.BufferGeometry; bone: number; color: number }[] {
  if (rig.tube) return [];
  const rod = new THREE.CylinderGeometry(0.028, 0.028, 1, 14).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const top = STEM;
  const out = [
    { geo: rod as THREE.BufferGeometry, bone: ROD, color: 0x8d9299 },
    { geo: new THREE.SphereGeometry(0.042, 14, 10) as THREE.BufferGeometry, bone: CUP, color: 0x2c2f33 },
    { geo: new THREE.CylinderGeometry(0.018, 0.018, top - 0.03, 10).translate(0, -(top - 0.03) / 2, 0) as THREE.BufferGeometry, bone: CUP, color: 0x8d9299 },
    { geo: new THREE.CylinderGeometry(0.05, 0.085, 0.03, 18).translate(0, -top + 0.015, 0) as THREE.BufferGeometry, bone: CUP, color: 0x1b1d20 },
  ];
  // drop of a beam robot: vertical, unit length downwards
  if (rig.kind === "beam") out.push({ geo: new THREE.CylinderGeometry(0.022, 0.022, 1, 12).translate(0, -0.5, 0), bone: TOOL, color: 0x8d9299 }, { geo: new THREE.SphereGeometry(0.036, 14, 10), bone: PLATE, color: 0x2c2f33 });
  return out;
}

/** wrist range of one robot for the radii it works at (dieY = highest part it handles, wMax = the wrist has to stay in front of the press) */
export function reachOf(rig: Rig, r0: number, r1: number, dieY: number, wMax = 9): Reach {
  if (rig.kind === "beam") {
    const rest = rig.j5.z;
    return { r0, r1, w0: clamp(r0 - 0.08, rest - 0.6, rest + 0.22), w1: clamp(r1 - 0.08, rest - 0.6, rest + 0.22) };
  }
  const l = (dist(rig.j2, rig.j3) + dist(rig.j3, rig.j5)) * 0.985;
  const dy = Math.min(wristY(rig, dieY) - rig.j2.y, l * 0.72);
  const w1 = Math.min(rig.j2.z + Math.sqrt(l * l - dy * dy), r1 - rig.a.z - ROD_MIN, wMax);
  return { r0, r1, w0: Math.min(w1, Math.max(-0.1, Math.min(0.28, r0 - rig.a.z - ROD_MIN))), w1 };
}
function wristY(rig: Rig, y: number) {
  const t = rig.tube;
  return smax(t ? y - t.hang.y + RISE.tube : y + STEM + RISE.arm - rig.a.y, rig.j2.y + (t ? 0.6 : 0.25));
}

/** radius of the wrist for a part at radius r */
export const wristAt = (q: Reach, r: number) => q.w0 + ((r - q.r0) / Math.max(0.01, q.r1 - q.r0)) * (q.w1 - q.w0);

/** joints at work for a part position; everything is the CHANGE from the rest pose (rod / cup: absolute) */
export type Joints = { yaw: number; d1: number; d2: number; dt: number; rodA: number; rodY: number; rodL: number; lift: number; slide: number; drop: number };
export const newJoints = (): Joints => ({ yaw: 0, d1: 0, d2: 0, dt: 0, rodA: 0, rodY: 0, rodL: 0, lift: 0, slide: 0, drop: 0 });
/** joints that put the top middle of the part at p · returns how far it misses (m, 0 = reached) */
export function solve(rig: Rig, reach: Reach, p: Pose, o: Joints): number {
  o.yaw = p.yaw;
  o.rodY = 0;
  const w = wristAt(reach, p.r);
  if (rig.kind === "beam") {
    const rodY = smax(p.y + STEM + 0.05, rig.j2.y - 0.07);
    o.lift = rodY - rig.j2.y;
    o.slide = w - rig.j5.z;
    o.rodA = 0;
    o.rodL = p.r - w;
    o.drop = rodY - p.y - STEM;
    return Math.max(0, -o.rodL);
  }
  const t = rig.tube;
  // where the rod ends
  const ez = t ? p.r - t.hang.z : p.r;
  const ey = t ? p.y - t.hang.y : p.y + STEM;
  const { j2, j3, j5 } = rig;
  const l1 = dist(j2, j3), l2 = dist(j3, j5);
  const dz = w - j2.z;
  // a small arm at a high die: the wrist stays in reach and the rod points up
  const top = Math.sqrt(Math.max(0.01, (l1 + l2) * (l1 + l2) * 0.97 - dz * dz));
  const dy = -smax(-top, -(wristY(rig, p.y) - j2.y));
  const d0 = Math.hypot(dz, dy);
  const d = clamp(d0, Math.abs(l1 - l2) * 1.001, (l1 + l2) * 0.9999);
  const a = Math.atan2(dy, dz);
  const th1 = a + Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)); // elbow up and back
  const ky = j2.y + l1 * Math.sin(th1), kz = j2.z + l1 * Math.cos(th1);
  const cy = j2.y + (dy / d0) * d, cz = j2.z + (dz / d0) * d; // the wrist we really get
  const th2 = Math.atan2(cy - ky, cz - kz);
  o.d1 = wrap(th1 - ang(j2, j3));
  o.d2 = wrap(th2 - ang(j3, j5));
  const ay = cy + (t ? 0 : rig.a.y), az = cz + (t ? 0 : rig.a.z);
  const skew = t ? 0 : p.skew;
  const rx = -ez * Math.sin(skew), rz = ez * Math.cos(skew) - az;
  const flat = t ? rz : Math.hypot(rx, rz);
  o.yaw += skew;
  o.rodY = skew ? Math.atan2(rx, rz) : 0;
  o.rodA = Math.atan2(ey - ay, flat);
  o.rodL = Math.hypot(ey - ay, flat);
  o.dt = t ? wrap(o.rodA - t.ang) : rig.tilt;
  return Math.abs(d - d0);
}
const wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/** small move of a robot that belongs to no line */
export function idle(rig: Rig, t: number, ph: number, o: Joints) {
  const s = Math.sin(t * 0.9 + ph), c = Math.sin(t * 1.3 + ph * 2);
  o.yaw = 0.32 * s;
  o.rodL = o.rodY = o.drop = 0;
  o.d1 = -0.07 * (1 + c);
  o.d2 = 0.06 * c;
  o.dt = rig.tube ? 0.05 * c : 0;
  o.rodA = rig.tube ? rig.tube.ang + o.dt : 0;
  if (rig.tube) o.rodL = rig.tube.len;
  o.lift = 0.06 * (1 + c);
  o.slide = -0.12 * (1 + c);
}

let C = 1, S = 0; // yaw of the pose being written
/** bone b: robot space (y0, z0) goes to (y, z), the y/z plane is turned by [zz zy / yz yy], x scaled by sx */
function put(m: Float32Array, b: number, y0: number, z0: number, y: number, z: number, zz: number, zy: number, yz: number, yy: number, sx = 1) {
  const o = b * 16;
  const ty = y - yz * z0 - yy * y0;
  const tz = z - zz * z0 - zy * y0;
  m[o] = C * sx;
  m[o + 1] = 0;
  m[o + 2] = -S * sx;
  m[o + 3] = 0;
  m[o + 4] = S * zy;
  m[o + 5] = yy;
  m[o + 6] = C * zy;
  m[o + 7] = 0;
  m[o + 8] = S * zz;
  m[o + 9] = yz;
  m[o + 10] = C * zz;
  m[o + 11] = 0;
  m[o + 12] = S * tz;
  m[o + 13] = ty;
  m[o + 14] = C * tz;
  m[o + 15] = 1;
}
const turn = (m: Float32Array, b: number, y0: number, z0: number, y: number, z: number, a: number, s = 1) => {
  const c = Math.cos(a) * s, n = Math.sin(a) * s;
  put(m, b, y0, z0, y, z, c, -n, n, c, s);
};

/** writes the 8 bone matrices (robot space) for k = 0 rest .. 1 at work · tip = [x, y, z] top middle of the carried part */
export function pose(rig: Rig, j: Joints, k: number, m: Float32Array, tip: Float32Array, held = 1) {
  C = 1;
  S = 0;
  put(m, BASE, 0, 0, 0, 0, 1, 0, 0, 1);
  const yaw = j.yaw * k;
  C = Math.cos(yaw);
  S = Math.sin(yaw);
  put(m, SHOULDER, 0, 0, 0, 0, 1, 0, 0, 1);
  const { j2, j3, j5 } = rig;
  let ty: number, tz: number, tx = 0;
  if (rig.kind === "beam") {
    const up = j.lift * k;
    const out = j.slide * k;
    put(m, LOWER, 0, 0, up, 0, 1, 0, 0, 1);
    put(m, FORE, 0, 0, up, out, 1, 0, 0, 1);
    const l = j.rodL * k, ay = j5.y + up, az = j5.z + out;
    const r = Math.max(k, 1e-4);
    put(m, ROD, 0, 0, ay, az, Math.max(l, 1e-4), 0, 0, r, r);
    put(m, PLATE, 0, 0, ay, az + l, r, 0, 0, r, r);
    put(m, TOOL, 0, 0, ay, az + l, r, 0, 0, Math.max(j.drop * k, 1e-4), r);
    ty = ay - j.drop * k;
    tz = az + l;
    turn(m, CUP, 0, 0, ty, tz, 0, r);
    ty -= STEM * k;
  } else {
    const a1 = j.d1 * k, a2 = j.d2 * k;
    turn(m, LOWER, j2.y, j2.z, j2.y, j2.z, a1);
    const l1 = dist(j2, j3), l2 = dist(j3, j5), b1 = ang(j2, j3) + a1, b2 = ang(j3, j5) + a2;
    const ky = j2.y + l1 * Math.sin(b1), kz = j2.z + l1 * Math.cos(b1);
    turn(m, FORE, j3.y, j3.z, ky, kz, a2);
    const wy = ky + l2 * Math.sin(b2), wz = kz + l2 * Math.cos(b2);
    const at0 = j.dt * k;
    turn(m, TOOL, j5.y, j5.z, wy, wz, at0);
    const t = rig.tube;
    if (t) {
      // the tube slides out of the flange: stretched along its own axis, from the point where it leaves the flange
      const s = (t.len + (j.rodL - t.len) * k - t.s0) / (t.len - t.s0);
      const a = t.ang + at0;
      const c = Math.cos(at0), n = Math.sin(at0);
      const uz = Math.cos(t.ang), uy = Math.sin(t.ang);
      const q = s - 1;
      const zz = 1 + q * uz * uz, zy = q * uz * uy, yy = 1 + q * uy * uy;
      put(m, ROD, j5.y + t.s0 * uy, j5.z + t.s0 * uz, wy + t.s0 * Math.sin(a), wz + t.s0 * Math.cos(a), c * zz - n * zy, c * zy - n * yy, n * zz + c * zy, n * zy + c * yy);
      const len = t.s0 + (t.len - t.s0) * s;
      const ey = wy + len * Math.sin(a), ez = wz + len * Math.cos(a);
      const lv = t.level * k + at0 * (1 - k);
      turn(m, CUP, t.tip.y, t.tip.z, ey, ez, lv);
      // the plate of the model IS a part: in play the parts of the line take its place
      turn(m, PLATE, t.tip.y, t.tip.z, ey, ez, lv, Math.max(1e-4, 1 - k * held));
      ty = ey + t.hang.y;
      tz = ez + t.hang.z;
    } else {
      const c = Math.cos(at0 - rig.tilt * 1), n = Math.sin(at0 - rig.tilt);
      const ay = wy + rig.a.z * n + rig.a.y * c, az = wz + rig.a.z * c - rig.a.y * n;
      const l = j.rodL * k, r = Math.max(k, 1e-4);
      const ca = Math.cos(j.rodA), sa = Math.sin(j.rodA);
      const L = Math.max(l, 1e-4);
      const by = j.rodY * k;
      C = Math.cos(yaw + by);
      S = Math.sin(yaw + by);
      put(m, ROD, 0, 0, 0, 0, ca * L, -sa * r, sa * L, ca * r, r);
      C = Math.cos(yaw);
      S = Math.sin(yaw);
      m[ROD * 16 + 12] = S * az;
      m[ROD * 16 + 13] = ay;
      m[ROD * 16 + 14] = C * az;
      ty = ay + l * sa;
      tz = az + l * ca * Math.cos(by);
      tx = l * ca * Math.sin(by);
      turn(m, CUP, 0, 0, ty, tz, 0, r);
      m[CUP * 16 + 12] += C * tx;
      m[CUP * 16 + 14] -= S * tx;
      put(m, PLATE, 0, 0, 0, 0, 1, 0, 0, 1);
      ty -= STEM * k;
    }
  }
  tip[0] = S * tz + C * tx;
  tip[1] = ty;
  tip[2] = C * tz - S * tx;
}
/** joint centres between two bones, for the test: both bones must bring them to the same place */
export const jointsOf = (rig: Rig): [number, number, V2][] =>
  rig.kind === "beam" ? [[BASE, SHOULDER, { y: rig.j3.y, z: 0 }]] : [[BASE, SHOULDER, { y: rig.j2.y, z: 0 }], [SHOULDER, LOWER, rig.j2], [LOWER, FORE, rig.j3], [FORE, TOOL, rig.j5]];
