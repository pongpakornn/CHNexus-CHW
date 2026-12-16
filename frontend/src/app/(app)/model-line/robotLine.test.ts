import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MACHINES } from "./catalog";
import EXIT from "./lineExit.json";
import DATA from "./playData.json";
import { measure, type PressDie } from "./pressRig";
import { buildLines, dieAt, exitAt, handAt, pileAt, slideAt, slot, STROKE, toolAt, type Line, type PlayData } from "./robotLine";
import { BONES, idle, jointsOf, newJoints, pose, rigOf, skin, solve, type Part, type Pose, type Rig } from "./robotRig";

const data = { ...DATA, exit: EXIT } as unknown as PlayData;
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
  const out: { press: Record<string, PressDie>; rig: Record<string, Rig> } = { press: {}, rig: {} };
  for (const f of files("PRESS")) {
    const d = measure(load(f));
    if (d) out.press[f] = d;
  }
  for (const f of files("ROBOT")) {
    const r = rigOf(load(f));
    if (r) out.rig[f] = round(r);
  }
  const dump = (o: object) => "{\n" + Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n  }";
  fs.writeFileSync(path.join(root, "src/app/(app)/model-line/playData.json"), `{\n  "press": ${dump(out.press)},\n  "rig": ${dump(out.rig)}\n}\n`);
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
  it("the last robot lays the part on the slide, without it the pallet stays", () => {
    const l = lines.find((q) => q.key === "RB-340-102")!;
    expect(l.exit).not.toBeNull();
    expect(id(l.robots.at(-1)!.i)).toBe("RB-340-76");
    expect(l.robots.at(-1)!.hands).toHaveLength(1);
    for (const gone of ["PM-110-09", "RB-340-76"]) expect(buildLines(MACHINES.filter((m) => m.id !== gone), data).every((q) => !q.exit)).toBe(true);
    const o = buildLines(MACHINES.filter((m) => m.id !== "PM-110-09"), data).find((q) => q.key === "RB-340-102")!;
    expect(o.piles.filter((p) => p.kind === "pallet")).toHaveLength(1);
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
  it.each(lines.map((l) => [l.key + (l.exit ? " + slide" : ""), l] as const))("%s: parts, presses and arms agree", (_, l) => {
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
  it("piles: the part leaves the stack where the hand takes it, a full pallet is replaced", () => {
    const l = lines.find((q) => q.key === "RB-340-44")!;
    const o = { n: 0, scale: 1 }, a = new Float32Array(3);
    const pallet = l.piles.find((p) => p.kind === "pallet")!, raw = l.piles.find((p) => p.kind === "raw")!;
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
