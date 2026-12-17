import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { MACHINES } from "./catalog";
import { buildCoils, fedAt, measureFeed, partAt } from "./coilLine";
import EXIT from "./lineExit.json";
import OUTS from "./zoneOut.json";
import DATA from "./playData.json";
import { boxesAt, CONVEYOR, FULL, REST_N } from "./conveyor";
import { isSeyi, measure, riders, slideBox, stripePlate } from "./pressRig";
import { buildLines, dieAt, exitAt, handAt, outAt, pileAt, slideAt, slot, STROKE, toolAt, type Line, type PlayData } from "./robotLine";
import { BONES, idle, jointsOf, newJoints, pieces, pose, rigOf, skin, solve, type Part, type Pose } from "./robotRig";

vi.setConfig({ testTimeout: 20000 }); // thousands of poses per line: slow on a busy computer

const data = { ...DATA, exit: EXIT, outs: OUTS } as unknown as PlayData;
const root = process.cwd();
const dir = path.join(root, "public", "model-line");

// Draco in node: the decoder of three, without its worker
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const src = fs.readFileSync(path.join(root, "node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js"), "utf8");
const D: Any = await new Function("module", "exports", "require", "__dirname", "__filename", src + ";return DracoDecoderModule;")({}, {}, createRequire(import.meta.url), root, root)();
function load(file: string): Part[] {
  const b = fs.readFileSync(path.join(dir, file));
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString());
  const bin = b.subarray(28 + n);
  const out: Part[] = [];
  const walk = (i: number, up: THREE.Matrix4) => {
    const o = j.nodes[i];
    const m = up.clone().multiply(
      o.matrix ? new THREE.Matrix4().fromArray(o.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(o.translation ?? [0, 0, 0])), new THREE.Quaternion(...(o.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(o.scale ?? [1, 1, 1]))),
    );
    for (const p of o.mesh === undefined ? [] : j.meshes[o.mesh].primitives) {
      const e = p.extensions.KHR_draco_mesh_compression, v = j.bufferViews[e.bufferView];
      const raw = new Int8Array(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0), v.byteLength);
      const buf = new D.DecoderBuffer(), dec = new D.Decoder(), mesh = new D.Mesh(), fa = new D.DracoFloat32Array(), ia = new D.DracoInt32Array();
      buf.Init(raw, raw.length);
      dec.DecodeBufferToMesh(buf, mesh);
      dec.GetAttributeFloatForAllPoints(mesh, dec.GetAttributeByUniqueId(mesh, e.attributes.POSITION), fa);
      const pos = Float32Array.from({ length: fa.size() }, (_, k) => fa.GetValue(k));
      const ix = new Uint32Array(mesh.num_faces() * 3);
      for (let f = 0; f < mesh.num_faces(); f++) {
        dec.GetFaceFromMesh(mesh, f, ia);
        for (let k = 0; k < 3; k++) ix[f * 3 + k] = ia.GetValue(k);
      }
      [fa, ia, mesh, dec, buf].forEach((x) => D.destroy(x));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setIndex(new THREE.BufferAttribute(ix, 1));
      out.push({ name: o.name, geo: geo.applyMatrix4(m) });
    }
    (o.children ?? []).forEach((c: number) => walk(c, m));
  };
  j.scenes[0].nodes.forEach((i: number) => walk(i, new THREE.Matrix4()));
  return out;
}
const round = <T,>(o: T): T => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v)));
const files = (cat: string) => [...new Set(MACHINES.filter((m) => m.cat === cat).map((m) => m.file))].sort();

// new or changed GLB: run once with WRITE_PLAY=1 to measure it again
if (process.env.WRITE_PLAY) {
  const out: Omit<PlayData, "exit" | "outs"> = { press: {}, rig: {}, feed: {} };
  for (const f of files("PRESS")) {
    const d = measure(load(f));
    if (d) out.press[f] = d;
  }
  for (const f of files("ROBOT")) {
    const r = rigOf(load(f));
    if (r) out.rig[f] = round(r);
  }
  for (const f of files("COIL LINE")) {
    const d = measureFeed(load(f));
    if (d) out.feed[f] = d;
  }
  const dump = (o: object) => "{\n" + Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n  }";
  fs.writeFileSync(path.join(root, "src/app/(app)/model-line/playData.json"), `{\n  "press": ${dump(out.press)},\n  "rig": ${dump(out.rig)},\n  "feed": ${dump(out.feed)}\n}\n`);
}

const lines = buildLines(MACHINES, data);
const id = (i: number) => MACHINES[i].id;
const v = new THREE.Vector3(), w = new THREE.Vector3();
const bone = (m: Float32Array, b: number) => new THREE.Matrix4().fromArray(m, b * 16);

describe("robot rig, every robot file", () => {
  it.each(files("ROBOT").filter((f) => !f.startsWith("PH_")))("%s", (f) => {
    const parts = load(f);
    const rig = rigOf(parts)!;
    expect(rig).not.toBeNull();
    expect(round(rig)).toEqual(data.rig[f]); // playData.json is up to date
    const m = new Float32Array(BONES * 16), tip = new Float32Array(3), j = newJoints();
    const skins = parts.map((p) => skin(rig, p));
    // rest = the model, to the millimetre (bones 5 + 6 of an added tool do not touch it)
    pose(rig, j, 0, m, tip);
    const used = new Set(skins.flatMap((s) => [...s.index].filter((_, k) => s.weight[k] > 0)));
    for (const b of used)
      for (const p of [[0, 0, 0], [1, 2, 1]]) expect(v.set(p[0], p[1], p[2]).applyMatrix4(bone(m, b)).distanceTo(w.set(p[0], p[1], p[2]))).toBeLessThan(0.001);
    expect([...used].filter((b) => b > 0).length).toBeGreaterThan(2);
    // both bones of a joint bring it to the same place in every pose, and each has metal at the joint
    const mine = lines.flatMap((l) => l.robots.filter((r) => MACHINES[r.i].file === f).map((r) => [l, r] as const));
    const poses: (() => void)[] = Array.from({ length: 40 }, (_, k) => () => idle(rig, k * 0.4, 1, j));
    for (const [l, r] of mine) {
      const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 };
      for (let k = 0; k < 60; k++)
        poses.push(() => {
          toolAt(l, r, MACHINES[r.i], k / 60, o);
          expect(solve(rig, r.reach, o, j)).toBeLessThan(0.001);
          pose(rig, j, 1, m, tip);
          // the tool is where the path wants it
          expect(Math.hypot(tip[0] - o.r * Math.sin(o.yaw), tip[1] - o.y, tip[2] - o.r * Math.cos(o.yaw))).toBeLessThan(0.02);
        });
    }
    for (const p of poses)
      for (const k of [0.3, 1]) {
        p();
        pose(rig, j, k, m, tip);
        for (const [a, b, c] of jointsOf(rig)) expect(v.set(0, c.y, c.z).applyMatrix4(bone(m, a)).distanceTo(w.set(0, c.y, c.z).applyMatrix4(bone(m, b)))).toBeLessThan(0.001);
      }
    for (const [a, b, c] of rig.kind === "arm" ? jointsOf(rig).slice(1) : [])
      for (const s of [a, b]) {
        let near = 9;
        parts.forEach((p, n) => {
          const q = p.geo.attributes.position;
          for (let k = 0; k < q.count; k++) if (skins[n].index[k * 4] === s) near = Math.min(near, Math.hypot(q.getY(k) - c.y, q.getZ(k) - c.z));
        });
        expect(near, `bone ${s} at joint ${c.y}`).toBeLessThan(0.32);
      }
  });
});

describe("press dies", () => {
  it("playData.json is up to date", () => {
    for (const f of files("PRESS")) expect([f, measure(load(f))]).toEqual([f, data.press[f] ?? null]);
  }, 60000);
});

/** every part of a line at time t: [x, y, z] of its underside + where it is */
function parts(l: Line, t: number) {
  const out: { at: string; x: number; y: number; z: number }[] = [];
  const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 };
  l.robots.forEach((r) => {
    const h = handAt(r, t), m = MACHINES[r.i];
    if (!h) return;
    toolAt(l, r, m, t, o);
    out.push({ at: "hand" + r.i, x: m.x + o.r * m.sx * Math.sin(o.yaw + m.rotY), y: o.y * m.sy - h.d, z: m.z + o.r * m.sx * Math.cos(o.yaw + m.rotY) });
  });
  l.presses.forEach((p) => dieAt(p, t) && out.push({ at: "die" + p.i, x: p.x, y: p.y, z: p.z }));
  const e = new Float32Array(6);
  if (exitAt(l, t, e)) out.push({ at: "slide", x: e[0], y: e[1], z: e[2] });
  return out;
}

describe("robot lines", () => {
  it("finds the lines of the plant, each one towards the office (+Z)", () => {
    const text = lines.map((l) => l.robots.map((r) => id(r.i).replace("RB-340-", "")).join(" ") + " | " + l.presses.map((p) => id(p.i)).join(" "));
    console.log(text.join("\n"));
    expect(text).toContain("44 80 27 81 82 42 | PM-200-10 PM-200-11 PM-200-12 PM-200-13 PM-200-14");
    expect(text).toContain("48 49 50 51 52 53 | PM-110-13 PM-110-14 PM-110-15 PM-080-05 PM-080-02");
    expect(text).toContain("88 87 86 85 84 83 | PM-200-36 PM-200-26 PM-200-34 PM-200-35 PM-200-30");
    expect(text).toContain("91 92 93 94 95 96 97 98 99 100 101 | PM-400-10 PM-400-11 PM-400-12 PM-400-13 PM-400-14 PM-400-15 PM-200-28 PM-150-04 PM-150-05 PM-200-15 PM-110-08");
    expect(text).toContain("102 103 104 105 106 107 108 79 76 | PM-400-03 PM-400-04 PM-400-05 PM-400-06 PM-400-07 PM-400-08 PM-200-17 PM-200-20 PM-110-09");
    for (const l of lines.filter((q) => q.robots.length > 2)) l.robots.forEach((r, k) => k && expect(MACHINES[r.i].z).toBeGreaterThan(MACHINES[l.robots[k - 1].i].z));
  });
  it("the last robot lays the part on the slide, without it the bin stays", () => {
    const l = lines.find((q) => q.key === "RB-340-102")!;
    expect(l.exit).not.toBeNull();
    expect(id(l.robots.at(-1)!.i)).toBe("RB-340-76");
    expect(l.robots.at(-1)!.hands).toHaveLength(1);
    for (const gone of ["PM-110-09", "RB-340-76"]) expect(buildLines(MACHINES.filter((m) => m.id !== gone), data).every((q) => !q.exit)).toBe(true);
    const o = buildLines(MACHINES.filter((m) => m.id !== "PM-110-09"), data).find((q) => q.key === "RB-340-102")!;
    expect(o.piles.filter((p) => p.kind === "bin")).toHaveLength(1);
  });
  it("RB-340-76 turns away from RB-340-70", () => {
    const l = lines.find((q) => q.key === "RB-340-102")!, r = l.robots.at(-1)!, m = MACHINES[r.i];
    const q = MACHINES.find((x) => x.id === "RB-340-70")!;
    const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 };
    let min = 9;
    for (let k = 0; k < 400; k++) {
      toolAt(l, r, m, k / 400, o);
      for (let u = 0.1; u <= 1; u += 0.1) min = Math.min(min, Math.hypot(m.x + u * o.r * Math.sin(o.yaw + m.rotY) - q.x, m.z + u * o.r * Math.cos(o.yaw + m.rotY) - q.z));
    }
    expect(min).toBeGreaterThan(0.6);
  });
  it.each(lines.map((l) => [l.key + (l.exit ? " + slide" : l.out ? " + way out" : ""), l] as const))("%s: parts, presses and arms agree", (_, l) => {
    const N = 2400;
    let was = parts(l, 33);
    const total = was.length;
    const o: Pose = { r: 0, y: 0, yaw: 0, skew: 0 }, last = l.robots.map(() => [0, 0, 0]);
    let gap = 9;
    for (let k = 1; k <= N * 2; k++) {
      const t = 33 + k / N;
      const now = parts(l, t);
      expect(new Set(now.map((p) => p.at)).size).toBe(now.length); // never two parts in one place
      expect(Math.abs(now.length - total)).toBeLessThanOrEqual(l.robots.length + 1);
      // a part does not jump: it moves on with its hand, or changes hands where it lies
      for (const p of now) {
        const q = was.find((x) => x.at === p.at) ?? was.slice().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) - Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z))[0];
        if (!q) continue; // the only part came from the stack
        const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
        const own = was.some((x) => x.at === p.at);
        if (own && p.at !== "slide") expect(d / (l.period / N), `${p.at} ${t}`).toBeLessThan(9);
        else if (!own && p.at.startsWith("die")) expect(d, `${p.at} ${t}`).toBeLessThan(0.03);
      }
      was = now;
      const s = t - Math.floor(t);
      const moving = l.presses.some((p) => Math.abs(slideAt(p, t) - p.open) > 1e-6);
      if (moving) expect(s > STROKE[0] && s < STROKE[1]).toBe(true);
      l.robots.forEach((r, n) => {
        const m = MACHINES[r.i];
        toolAt(l, r, m, t, o);
        const x = m.x + o.r * m.sx * Math.sin(o.yaw + m.rotY), z = m.z + o.r * m.sx * Math.cos(o.yaw + m.rotY);
        if (k > 1) expect(Math.hypot(x - last[n][0], z - last[n][1], o.y - last[n][2]) / (l.period / N), `${id(r.i)} ${s}`).toBeLessThan(9);
        last[n] = [x, z, o.y];
        // while the slides move the tool is further from every die than the front of its opening
        if (moving) for (const p of l.presses) expect(Math.hypot(x - p.x, z - p.z), `${id(r.i)} in ${id(p.i)} at ${s}`).toBeGreaterThan(Math.hypot(p.front[0] - p.x, p.front[1] - p.z) - 0.12);
      });
      // parts and cups of two arms never touch
      for (let a = 1; a < last.length; a++) {
        const h = l.presses[0].r0 * ((handAt(l.robots[a - 1], t) ? 1 : 0.2) + (handAt(l.robots[a], t) ? 1 : 0.2));
        gap = Math.min(gap, Math.hypot(last[a][0] - last[a - 1][0], last[a][1] - last[a - 1][1]) - h);
      }
      // never two arms in one press
      for (const p of l.presses) expect(last.filter((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < Math.hypot(p.front[0] - p.x, p.front[1] - p.z) - 0.1).length, `${id(p.i)} at ${s}`).toBeLessThan(2);
    }
    // all robots take the first part and lay down the last one together
    console.log(l.key, "period", l.period.toFixed(1), "closest", gap.toFixed(2));
    expect(gap).toBeGreaterThan(0.05);
    for (const r of l.robots) {
      expect(r.hands[0].from).toBeCloseTo(l.robots[0].hands[0].from, 6);
      expect(r.hands.at(-1)!.to).toBeCloseTo(l.robots[0].hands.at(-1)!.to, 6);
    }
  });
  const outs = lines.filter((l) => l.out);
  it("the last robots of ZONE B, C and J lay (ZONE M: the press it feeds gives) the part on the way out, moved or gone: the bin beside it stays", () => {
    expect(outs.map((l) => id(l.robots.at(-1)!.i)).sort()).toEqual(OUTS.map((e) => e.robot).sort());
    for (const l of outs) {
      const e = OUTS.find((q) => q.robot === id(l.robots.at(-1)!.i))!, bins = l.piles.filter((p) => p.kind === "bin");
      expect(bins).toHaveLength(1);
      expect(bins[0]).toMatchObject({ own: true, x: e.bin.x, z: e.bin.z, rot: e.bin.rot, y: e.bin.floor });
      const a = parts(l, l.out!.at - 1e-6).find((p) => p.at === (e.press ? "die" + l.presses.at(-1)!.i : "hand" + l.robots.at(-1)!.i))!;
      if (!e.press) expect(Math.hypot(a.x - e.way[0][0], a.y - e.way[0][1], a.z - e.way[0][2])).toBeLessThan(0.01); // the hand opens where the way starts
      const off = buildLines(MACHINES.map((m) => (m.id === e.robot ? { ...m, x: m.x + 5 } : m)), data);
      const gone = buildLines(MACHINES.filter((m) => m.id !== e.robot), data);
      for (const q of [...off, ...gone]) expect(q.out && q.key === l.key).toBeFalsy();
      const plain = buildLines(MACHINES, { ...data, outs: [] }).find((q) => q.key === l.key)!;
      expect(plain.piles.filter((p) => p.kind === "bin" && !p.own)).toHaveLength(1);
      expect(plain.period).toBe(l.period); // the way out does not slow the line down
    }
  });
  it("a robot right on the start of its way out: the line still has a rhythm", () => {
    for (const e of OUTS.filter((q) => !q.press))
      for (const dx of [0, 0.001]) {
        const l = buildLines(MACHINES.map((m) => (m.id === e.robot ? { ...m, x: e.way[0][0] + dx, z: e.way[0][2] } : m)), data).find((q) => q.robots.some((r) => id(r.i) === e.robot));
        expect(l === undefined || Number.isFinite(l.period), e.zone).toBe(true);
        for (const r of l?.robots ?? []) expect(r.path.every(Number.isFinite), e.zone).toBe(true);
      }
  });
  it.each(outs.map((l) => [l.key, l] as const))("%s: the part flows out, never jumps and lands where it lies in the bin", (_, l) => {
    const e = l.out!, p = l.piles[e.pile], rim = OUTS.find((q) => q.robot === id(l.robots.at(-1)!.i))!.bin.rim;
    const o = new Float32Array(6), a = new Float32Array(3), dt = 1 / 240;
    const at = (s: number) => { expect(outAt(l, 7, s, o)).toBe(true); return [...o]; };
    let was = at(0), v0 = 0;
    const d = l.presses[e.press];
    for (let c = 0; c < 3; c++) expect(was[c]).toBeCloseTo(d ? [d.x, d.y, d.z][c] : e.way[c], 4);
    expect(e.r).toBeCloseTo(d ? d.r1 : l.presses.at(-1)!.r1, 9);
    for (let s = dt; s < e.time; s += dt) {
      const q = at(s), v = Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]) / dt;
      expect(v, `${s}`).toBeLessThan(5);
      expect(Math.hypot(q[3], q[4], q[5])).toBeCloseTo(1, 5);
      expect(Math.abs(q[4] - was[4]), `tilt ${s}`).toBeLessThan(0.06);
      if (e.hop && s > 0.2) {
        // out of the die and on without a stop, the speed does not step
        expect(v, `speed ${s}`).toBeGreaterThan(0.45);
        if (s < e.hop + e.run) expect(Math.abs(v - v0), `speed ${s}`).toBeLessThan(0.05);
      }
      if (s < e.belt / 0.4) expect(v).toBeCloseTo(0.4, 2);
      else if (s > e.hop + dt && s < e.hop + e.run) expect(v).toBeGreaterThan(v0 - 0.02); // faster and faster
      v0 = v;
      was = q;
    }
    slot(p, 7, a);
    expect(Math.hypot(was[0] - p.x - a[0], was[1] - p.y - a[1], was[2] - p.z - a[2])).toBeLessThan(0.03);
    expect(Math.abs(was[4])).toBeLessThan(0.02);
    expect(outAt(l, 7, e.time, o)).toBe(false);
    for (let n = 0; n < p.cap; n++) {
      slot(p, n, a);
      expect(p.y + a[1] + p.d).toBeLessThan(rim - 0.05);
    }
    // several on the way at once (0.6 = fastest rhythm): never closer than a part
    const gap = l.period * 0.6;
    let many = 0;
    for (let s = 0; s < gap; s += 0.05) {
      let k = 0, q: number[] | null = null;
      for (; outAt(l, 7 - k, s + k * gap, o); k++) {
        if (q) expect(Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2])).toBeGreaterThan(2 * e.r + 0.1);
        q = [...o];
      }
      many = Math.max(many, k);
    }
    console.log(l.key, "run", (e.hop + e.run).toFixed(2), "time", e.time.toFixed(2), "cap", p.cap, "on the way", Math.ceil(e.time / l.period), "most", many);
  });
  it("piles: the part leaves the stack where the hand takes it, a full bin starts over", () => {
    const l = lines.find((q) => q.key === "RB-340-44")!;
    const o = { n: 0, scale: 1 }, a = new Float32Array(3);
    const pallet = l.piles.find((p) => p.kind === "bin")!, raw = l.piles.find((p) => p.kind === "raw")!;
    for (let c = 0; c < 70; c++) {
      pileAt(pallet, c + pallet.at - 0.01, o);
      const before = o.n;
      pileAt(pallet, c + pallet.at + 0.01, o);
      expect(o.n - before).toBe(1);
      pileAt(raw, c + raw.at - 0.01, o);
      slot(raw, c, a);
      expect(a[1]).toBeCloseTo((o.n - 1) * raw.pitch);
    }
  });
});

/** distance of a bin (1.2 x 1.0) to the box of a machine, sampled */
const clear = (b: { x: number; z: number; rot: number }, m: (typeof MACHINES)[number]) => {
  let g = 9;
  const c = Math.cos(b.rot), s = Math.sin(b.rot), co = Math.cos(m.rotY), si = Math.sin(m.rotY);
  for (let u = -0.6; u <= 0.61; u += 0.1)
    for (let w = -0.5; w <= 0.51; w += 0.1) {
      const dx = b.x + c * u + s * w - m.x, dz = b.z - s * u + c * w - m.z, x = (co * dx - si * dz) / m.sx, z = (si * dx + co * dz) / m.sz;
      g = Math.min(g, Math.hypot(Math.max(m.b[0] - x, 0, x - m.b[3]), Math.max(m.b[2] - z, 0, z - m.b[5])));
    }
  return g;
};
const coils = buildCoils(MACHINES, data, lines);
describe("steel bins", () => {
  const bins = [...lines, ...coils].flatMap((l) => l.piles.filter((p) => p.kind === "bin").map((p) => [l.key, p] as const));
  it("every line has one, none stands in a machine or in another bin", () => {
    expect(bins).toHaveLength(lines.length + coils.length);
    for (const [key, p] of bins) {
      for (const m of MACHINES) if (Math.hypot(m.x - p.x, m.z - p.z) < 12) expect(clear(p, m), `${key} in ${m.id}`).toBeGreaterThan(0.03);
      for (const [k, q] of bins) if (q !== p) expect(Math.hypot(p.x - q.x, p.z - q.z), `${key} ${k}`).toBeGreaterThan(1.2);
    }
  });
  it("parts lie inside", () => {
    const a = new Float32Array(3);
    for (const [key, p] of bins)
      for (let n = 0; n < p.cap; n++) {
        slot(p, n, a);
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        expect(Math.abs(c * a[0] - s * a[2]) + p.r, key).toBeLessThan((p.hx ?? 0.6) - 0.01);
        expect(Math.abs(s * a[0] + c * a[2]) + p.r, key).toBeLessThan((p.hz ?? 0.5) - 0.01);
        expect(p.y + a[1] + p.d, key).toBeLessThan(0.95);
      }
  });
  const plain = { ...data, outs: [] };
  it("PM-110-09 fills the bin at the end of its rollers, robot or press gone or moved: not", () => {
    const e = OUTS.find((q) => q.zone === "M")!, l = lines.find((q) => q.exit)!;
    expect(l.piles.filter((p) => p.kind === "bin")).toHaveLength(1);
    expect(l.piles.at(-1)).toMatchObject({ own: true, x: e.bin.x, z: e.bin.z, mach: l.presses.at(-1)!.i });
    const o = new Float32Array(6), p = l.presses.at(-1)!;
    expect(exitAt(l, p.tout + 0.03, o)).toBe(false); // no hop into a green bin any more
    for (const gone of [e.robot, e.press!]) {
      for (const M of [MACHINES.filter((m) => m.id !== gone), MACHINES.map((m) => (m.id === gone ? { ...m, x: m.x + 5 } : m))])
        expect(buildLines(M, data).some((q) => q.piles.some((b) => b.x === e.bin.x && b.z === e.bin.z) || (q.out && q.key === l.key))).toBe(false);
    }
  });
  it("without the rollers its bin stands on the right of its front", () => {
    const m = MACHINES.find((q) => q.id === EXIT.press)!, p = buildLines(MACHINES, plain).find((q) => q.exit)!.piles.at(-1)!;
    expect(Math.abs(p.x - m.x)).toBeLessThan(0.3); // not behind (+X), the front looks to -X
    expect(p.z - m.z).toBeGreaterThan(1.7);
  });
  it("a bin of the plant near the place is used", () => {
    const l = buildLines(MACHINES, plain).find((q) => q.exit)!, p = l.piles.at(-1)!;
    const own = { ...MACHINES[0], id: "EQ1", file: "EQ_SteelBin.glb", cat: "EQUIPMENT", x: p.x + 0.4, y: 0, z: p.z + 0.3, rotY: 0.3, sx: 1, sy: 1, sz: 1, b: [-0.6, 0, -0.5, 0.6, 0.95, 0.5] } as (typeof MACHINES)[number];
    const q = buildLines([...MACHINES, own], plain).find((x) => x.exit)!.piles.at(-1)!;
    expect(q).toMatchObject({ own: true, x: own.x, z: own.z, rot: 0.3 });
  });
});

describe("coil lines", () => {
  it("playData.json is up to date", () => {
    for (const f of files("COIL LINE")) expect([f, measureFeed(load(f))]).toEqual([f, data.feed[f] ?? null]);
  });
  it("every feeder finds the press it runs into", () => {
    const text = coils.map((l) => `${l.coil!.feeders.map((i) => MACHINES[i].id).join(" + ")} -> ${id(l.presses[0].i)}`);
    console.log(text.join("\n"));
    expect(text).toEqual([
      "Feed_FM_060_01 -> PM-080-08", "Feed_FM_200_02 -> PM-200-16", "Feed_FM_200_04 -> PM-200-31", "Feed_FM_200_06 -> PM-150-12", "Feed_FM_200_08 -> PM-200-19",
      "Feed_FM_300_02 -> PM-300-04", "Feed_FM_300_04 -> PM-300-07", "Feed_FM_300_05 -> PM-300-02", "Feed_FM_400_01 + Guide_FM_400_01 -> PM-400-02",
    ]);
  });
  it.each(coils.map((l) => [l.key, l] as const))("%s: the strip steps only under the open slide, one part per stroke goes to the bin", (_, l) => {
    const p = l.presses[0], o = new Float32Array(6), N = 3000;
    let was: number[] | null = null;
    let gone = 0;
    for (let k = 0; k < N * 2; k++) {
      const t = 9 + k / N;
      const moves = fedAt(t + 1 / N) - fedAt(t);
      expect(moves).toBeGreaterThanOrEqual(0);
      if (moves > 1e-9) expect(slideAt(p, t)).toBeCloseTo(p.open, 6);
      const on = partAt(l, t, o);
      if (on && was) expect(Math.hypot(o[0] - was[0], o[1] - was[1], o[2] - was[2]) / (l.period / N)).toBeLessThan(9);
      if (!on && was) gone++;
      was = on ? [o[0], o[1], o[2]] : null;
    }
    expect(gone).toBe(2);
    expect(p.hit).toBeLessThan(p.open);
  });
});

describe("conveyor", () => {
  const deck = { x: 234.1, y: 0.155, z: -17, rot: 0 };
  const all = (s: number, k: number) => {
    const out: number[][] = [];
    boxesAt(s, k, deck, (...a) => out.push(a));
    return out;
  };
  it("at rest every box lies where the plant model has it", () => {
    expect(all(0, 0).map((b) => b[2])).toEqual([...CONVEYOR.rest].sort((a, b) => b - a));
    expect(all(77, 0).map((b) => [b[2], b[4]])).toEqual(all(0, 0).map((b) => [b[2], 1])); // stopped later: the same picture
  });
  it("boxes do not run into each other, pile up inside the pallet and start over", () => {
    let most = 0, empty = 0;
    for (let s = 0; s < 220; s += 0.05) {
      const b = all(s, 1), belt = b.filter((q) => q[0] === CONVEYOR.belt.from[0] && q[4] === 1).map((q) => q[2]);
      for (let k = 1; k < belt.length; k++) expect(belt[k - 1] - belt[k]).toBeGreaterThan(CONVEYOR.box.d);
      const piled = b.filter((q) => Math.abs(q[0] - deck.x) < 0.5 && q[3] === deck.rot);
      most = Math.max(most, piled.length);
      if (most === FULL && !piled.length) empty++;
      for (const q of piled) expect(Math.abs(q[2] - deck.z)).toBeLessThan(0.5);
      expect(b.length).toBeLessThan(REST_N + 60);
    }
    expect(most).toBe(FULL);
    expect(empty).toBeGreaterThan(0);
  });
});

describe("striped plate of a press", () => {
  it.each(files("PRESS"))("%s: every wide yellow / black piece at the slide goes down with it", (f) => {
    const parts = load(f), slide = slideBox(parts);
    if (!slide) return; // placeholder or press without a slide in its model
    const plate = stripePlate(parts, slide), seyi = isSeyi(parts);
    for (const p of parts) {
      if (!/_(Haz\w*|hazard|Stripes|X?Orange|X?Yel(low)?)(\.\d+)?$/.test(p.name)) continue;
      const r = riders(p, slide, seyi, plate);
      pieces(p.geo).list.forEach((c, i) => {
        const at = c.s.x > 0.75 * (slide.max.x - slide.min.x) && c.s.y < 0.3 && Math.abs(c.min.y - slide.min.y) < 0.2 && Math.abs(c.max.z - slide.max.z) < 0.3;
        if (at) expect(r?.[i], p.name).toBe(true);
      });
    }
  });
  it("PM-200-19 and PM-200-31: plate and stripes", () => {
    for (const f of ["Press_PM_200_19.glb", "Press_PM_200_31.glb"]) {
      const parts = load(f), slide = slideBox(parts)!, plate = stripePlate(parts, slide);
      for (const n of ["XOrange", "XBlk"]) expect(riders(parts.find((p) => p.name.includes(n))!, slide, false, plate), f + n).toContain(true);
    }
  });
});
