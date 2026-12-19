import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { MACHINES } from "./catalog";
import { bitAt, bitIn, buildCoils, fedAt, measureFeed, partAt } from "./coilLine";
import CHUTES from "./coilOut.json";
import EXIT from "./lineExit.json";
import FILE from "./zoneOut.json";
import DATA from "./playData.json";
import { boxesAt, CONVEYOR, FULL, REST_N } from "./conveyor";
import { isSeyi, measure, riders, slideBox, stripePlate } from "./pressRig";
import { buildLines, dieAt, exitAt, flowAt, follow, handAt, outAt, pileAt, slideAt, slot, STROKE, tipAt, toolAt, rowLeft, rowStep, type Line, type Out, type PlayData } from "./robotLine";
import { BONES, idle, jointsOf, newJoints, pieces, pose, rigOf, skin, solve, type Part, type Pose } from "./robotRig";

vi.setConfig({ testTimeout: 20000 }); // thousands of poses per line: slow on a busy computer

// ZONE J and K end in a row, also when the file does not say so yet
const K: Out = { zone: "K", robot: "RB-340-101", way: [[138.1, 1.05, -19.7], [138.1, 0.85, -17.4]], belt: 0, row: 3 };
const OUTS = (FILE as Out[]).map((e): Out => (e.zone === "J" && !e.row ? { zone: "J", robot: "RB-340-83", way: [[133.2, 1, -17.35], [133.2, 0.85, -14]], belt: 0, row: 5 } : e));
if (!OUTS.some((e) => e.zone === "K")) OUTS.push(K);
const data = { ...DATA, exit: EXIT, outs: OUTS, coilOuts: CHUTES } as unknown as PlayData;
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
  l.presses.forEach((p, k) => k !== l.flow?.press && dieAt(p, t) && out.push({ at: "die" + p.i, x: p.x, y: p.y, z: p.z }));
  const e = new Float32Array(8);
  if (l.flow) for (let n = Math.floor(t - l.flow.at); flowAt(l, n, t, e); n--) out.push({ at: "flow" + n, x: e[0], y: e[1], z: e[2] });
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
    expect(text).toContain("91 92 93 94 95 96 97 98 99 100 101 | PM-400-10 PM-400-11 PM-400-12 PM-400-13 PM-400-14 PM-400-15 PM-200-28 PM-150-04 PM-150-05 PM-200-15 PM-110-03");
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
  it("the last robots of ZONE B, C and J lay the part on the way out, moved or gone: the bin beside it stays", () => {
    expect(outs.map((l) => id(l.robots.at(-1)!.i)).sort()).toEqual(OUTS.filter((e) => !e.press).map((e) => e.robot).sort());
    for (const l of outs) {
      const e = OUTS.find((q) => q.robot === id(l.robots.at(-1)!.i))!, bins = l.piles.filter((p) => p.kind === "bin");
      expect(bins).toHaveLength(e.row ? 0 : 1);
      if (e.bin && !e.row) expect(bins[0]).toMatchObject({ own: true, x: e.bin.x, z: e.bin.z, rot: e.bin.rot, y: e.bin.floor });
      const a = parts(l, l.out!.at - 1e-6).find((p) => p.at === "hand" + l.robots.at(-1)!.i)!;
      expect(Math.hypot(a.x - e.way[0][0], a.y - e.way[0][1], a.z - e.way[0][2])).toBeLessThan(0.01); // the hand opens where the way starts
      const off = buildLines(MACHINES.map((m) => (m.id === e.robot ? { ...m, x: m.x + 5 } : m)), data);
      const gone = buildLines(MACHINES.filter((m) => m.id !== e.robot), data);
      for (const q of [...off, ...gone]) expect(q.out && q.key === l.key).toBeFalsy();
      const plain = buildLines(MACHINES, { ...data, outs: [] }).find((q) => q.key === l.key)!;
      expect(plain.piles.filter((p) => p.kind === "bin" && !p.own)).toHaveLength(1);
      expect(l.period).toBeLessThanOrEqual(plain.period); // the way out does not slow the line down
    }
  });
  it("a robot right on the start of its way out: the line still has a rhythm", () => {
    for (const e of OUTS.filter((q) => q.zone !== "M"))
      for (const dx of [0, 0.001]) {
        const l = buildLines(MACHINES.map((m) => (m.id === e.robot ? { ...m, x: e.way[0][0] + dx, z: e.way[0][2] } : m)), data).find((q) => q.robots.some((r) => id(r.i) === e.robot));
        expect(l === undefined || Number.isFinite(l.period), e.zone).toBe(true);
        for (const r of l?.robots ?? []) expect(r.path.every(Number.isFinite), e.zone).toBe(true);
      }
  });
  it.each(outs.filter((l) => l.out!.row).map((l) => [l.key, l] as const))("%s: the parts wait in a row, the first one leaves, the others slide on", (_, l) => {
    const e = l.out!, way = OUTS.find((q) => q.robot === id(l.robots.at(-1)!.i))!.way, end = way.at(-1)!;
    expect(l.piles.some((p) => p.kind === "bin")).toBe(false);
    expect(e.row).toBe(OUTS.find((q) => q.way === way)!.row); // all of them fit
    const o = new Float32Array(6), dt = 1 / 240, L = e.len.at(-1)!;
    const place = (s: number, slid: number) => { expect(outAt(l, 7, s, o, slid)).toBe(true); return Math.hypot(o[0] - end[0], o[1] - end[1], o[2] - end[2]); };
    expect(place(Infinity, e.row - 1)).toBeLessThan(0.002); // the first one lies at the end of the way
    expect(place(Infinity, 0)).toBeCloseTo((e.row - 1) * e.gap, 2);
    expect(e.gap).toBeGreaterThan(2 * e.r);
    // the newest part: speeds up, brakes softly, stands · with the ones before it at every rhythm, the parts never touch
    for (const period of [l.period * 0.6, l.period, l.period * 3]) {
      const at = (n: number, t: number) => {
        // part n, parts 0, 1, 2 .. are laid down every period
        let slid = 0;
        for (let k = n + 1; k < n + e.row; k++) slid += rowStep(t - k * period);
        return [L - place(Math.max(0, t - n * period), slid), rowLeft(t - (n + e.row) * period)];
      };
      let v0 = 0, was = 0;
      for (let t = dt; t < (e.row + 1) * period; t += dt) {
        const [q, left] = at(0, t), v = (q - was) / dt;
        expect(v, `${t}`).toBeGreaterThan(-0.01);
        expect(Math.abs(v - v0), `speed ${t}`).toBeLessThan(0.05);
        if (t >= period && left > 0) expect(q - at(1, t)[0], `gap ${t}`).toBeGreaterThan(2 * e.r - 0.001);
        if (t < e.row * period) expect(left).toBe(1);
        was = q;
        v0 = v;
      }
      expect(at(0, (e.row + 1) * period)[1]).toBe(0);
    }
    console.log(l.key, "row", e.row, "gap", e.gap.toFixed(3), "r", e.r.toFixed(3), "time", e.time.toFixed(2));
  });
  it.each(outs.filter((l) => !l.out!.row).map((l) => [l.key, l] as const))("%s: the part flows out, never jumps and lands where it lies in the bin", (_, l) => {
    const e = l.out!, p = l.piles[e.pile], rim = OUTS.find((q) => q.robot === id(l.robots.at(-1)!.i))!.bin!.rim;
    const o = new Float32Array(6), a = new Float32Array(3), dt = 1 / 240;
    const at = (s: number) => { expect(outAt(l, 7, s, o)).toBe(true); return [...o]; };
    let was = at(0), v0 = 0;
    for (let c = 0; c < 3; c++) expect(was[c]).toBeCloseTo(e.way[c], 4);
    expect(e.r).toBeCloseTo(l.presses.at(-1)!.r1, 9);
    for (let s = dt; s < e.time; s += dt) {
      const q = at(s), v = Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]) / dt;
      expect(v, `${s}`).toBeLessThan(5);
      expect(Math.hypot(q[3], q[4], q[5])).toBeCloseTo(1, 5);
      expect(Math.abs(q[4] - was[4]), `tilt ${s}`).toBeLessThan(0.06);
      if (s < e.belt / 0.4) expect(v).toBeCloseTo(0.4, 2);
      else if (s < e.run) expect(v).toBeGreaterThan(v0 - 0.02); // faster and faster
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
    console.log(l.key, "run", e.run.toFixed(2), "time", e.time.toFixed(2), "cap", p.cap, "on the way", Math.ceil(e.time / l.period), "most", many);
  });
  const flows = lines.filter((q) => q.flow);
  it("ZONE M and K go on to a press behind the last robot, BACK PLATE ASSY is the same way without a robot", () => {
    const bots = flows.filter((l) => l.robots.length);
    expect(bots.map((l) => [id(l.robots.at(-1)!.i), id(l.presses.at(-1)!.i)]).sort()).toEqual(OUTS.filter((e) => e.press && e.robot).map((e) => [e.robot, e.press]).sort());
    expect(flows.filter((l) => !l.robots.length).map((l) => [l.key, l.presses.length, l.exit])).toEqual(OUTS.filter((e) => e.press && !e.robot).map((e) => [e.press, 1, null]));
    for (const l of bots) expect(l.period).toBeLessThanOrEqual(buildLines(MACHINES, { ...data, outs: [] }).find((q) => q.key === l.key)!.period); // nothing behind it makes the robot wait
  });
  describe.each(flows.map((l) => [OUTS.find((q) => q.press === id(l.presses[l.flow!.press].i))!.zone, l] as const))("ZONE %s: [slide, welders,] rack, press, rollers, bin", (zone, l) => {
    const e = l.flow!, p = l.presses[e.press], bin = l.piles[e.pile], E = OUTS.find((q) => q.zone === zone)!, rack = E.rack ?? E.way, out = E.out ?? E.way;
    const o = new Float32Array(8), N = 1000;
    type Q = { n: number; q: number[] };
    const on = (t: number) => {
      const list: Q[] = [];
      for (let n = Math.floor(t - e.at); flowAt(l, n, t, o); n--) list.push({ n, q: [...o] });
      return list;
    };
    const near = (q: number[], a: number[]) => Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]);
    /** points of disc a that are inside disc b (3 mm of air is not asked for) */
    const inside = (a: number[], b: number[]) => {
      const [ra, rb, d] = [a[7] ? p.r1 : p.r0, b[7] ? p.r1 : p.r0, p.d0], u = [a[3], a[4], a[5]];
      const v = Math.abs(u[0]) < 0.8 ? [0, u[2], -u[1]] : [-u[2], 0, u[0]], vl = Math.hypot(...v), x = v.map((c) => c / vl), y = [u[1] * x[2] - u[2] * x[1], u[2] * x[0] - u[0] * x[2], u[0] * x[1] - u[1] * x[0]];
      for (let k = 0; k < 24; k++)
        for (const h of [-d / 2, d / 2]) {
          const g = [0, 1, 2].map((c) => a[c] - b[c] + ra * (x[c] * Math.cos((k * Math.PI) / 12) + y[c] * Math.sin((k * Math.PI) / 12)) + h * u[c]), up = g[0] * b[3] + g[1] * b[4] + g[2] * b[5];
          if (Math.abs(up) < d / 2 - 0.003 && Math.hypot(g[0] - up * b[3], g[1] - up * b[4], g[2] - up * b[5]) < rb - 0.003) return true;
        }
      return false;
    };
    it("one part goes through all stations in order, without a jump, and is turned over as often as it should", () => {
      const stops = [...(zone === "M" ? [EXIT.slide.from, EXIT.slide.to] : E.feed ? [E.feed.from, E.feed.to] : []), ...(E.weld ?? []).map((w) => w.at), rack.at(-1)!, [p.x, p.y, p.z], out[0], out.at(-1)!];
      let next = 0, was: number[] | null = null, top = 0;
      for (let t = e.at; t < e.done - 1e-9; t += 1 / N) {
        expect(flowAt(l, 0, t, o)).toBe(true);
        if (next < stops.length && near([...o], stops[next]) < 0.02) next++;
        expect(Math.hypot(o[3], o[4], o[5])).toBeCloseTo(1, 5);
        if (was) {
          const v = (near([...o], was) * N) / l.period;
          top = Math.max(top, v);
          expect(v, `${t}`).toBeLessThan(4);
          expect(o[3] * was[3] + o[4] * was[4] + o[5] * was[5], `turn ${t}`).toBeGreaterThan(Math.cos(0.06));
          expect(o[6]).toBeGreaterThanOrEqual(was[6]); // the ring stays on it
        }
        if (t > e.into) expect(Math.sign(o[4]) === (E.turn ? -1 : 1) || t > e.done - 0.6, `${t}`).toBe(true);
        was = [...o];
      }
      expect(next).toBe(stops.length);
      expect(was![6]).toBe(E.weld ? 1 : 0);
      const a = new Float32Array(3);
      slot(bin, Math.floor(e.done), a);
      expect(near(was!, [bin.x + a[0], bin.y + a[1], bin.z + a[2]])).toBeLessThan(0.03);
      for (let c = 0; c < 3; c++) expect(was![3 + c]).toBeCloseTo(bin.up![c], 4);
      expect(flowAt(l, 0, e.done + 1e-6, o)).toBe(false);
      console.log("ZONE", zone, "period", l.period.toFixed(2), "parts", Math.ceil(e.done - e.at), "queue", e.queue, "stay", e.stay.toFixed(2), "fastest", top.toFixed(1), "cap", bin.cap, "pitch", bin.pitch.toFixed(3));
    });
    it("parts never touch, at a whole phase (where a slow line waits) all lie still", () => {
      const bad: string[] = [];
      for (let k = 0; k < N; k += 2) {
        const a = on(40 + k / N);
        expect(a).toHaveLength(Math.floor(40 + k / N - e.at) - Math.floor(40 + k / N - e.done)); // none is lost or made
        for (const x of a) for (const y of a) if (x.n !== y.n && near(x.q, y.q) < 0.5 && inside(x.q, y.q)) bad.push(`${k} ${x.n} ${y.n}`);
      }
      expect(bad).toEqual([]);
      const a = on(39.97), b = on(40.02);
      expect(a.length).toBe(b.length);
      a.forEach((x, k) => expect(near(x.q, b[k].q)).toBeLessThan(1e-6));
      const at = (way: number[][], q: number[]) => way.some((w, k) => k > 0 && Math.abs(Math.hypot(q[0] - w[0], q[2] - w[2]) + Math.hypot(q[0] - way[k - 1][0], q[2] - way[k - 1][2]) - Math.hypot(w[0] - way[k - 1][0], w[2] - way[k - 1][2])) < 0.01);
      expect(a.filter((x) => at(rack, x.q))).toHaveLength(3);
      expect(a.filter((x) => at(out, x.q))).toHaveLength(3);
      expect(e.stay).toBeGreaterThan(p.r1 * 2);
    });
    it("the press strokes once on every part, it lies still in the open press before and after", () => {
      const hit = new Set<number>();
      for (let k = 0; k < N * 5; k++) {
        const t = 40 + k / N, a = on(t), dy = Math.abs(slideAt(p, t) - p.open);
        const within = a.filter((x) => Math.hypot(x.q[0] - p.x, x.q[2] - p.z) < Math.hypot(p.front[0] - p.x, p.front[1] - p.z) - 0.05);
        expect(within.length).toBeLessThan(2);
        if (dy < 1e-6) continue;
        expect(within).toHaveLength(1);
        expect(near(within[0].q, [p.x, p.y, p.z])).toBeLessThan(1e-4);
        if (Math.abs(slideAt(p, t) - p.hit) < 1e-6 && within[0].q[7] === 1) hit.add(within[0].n);
      }
      expect(hit.size).toBe(5);
    });
    it.runIf(e.welds.length)("the welders: the part comes in under the electrodes, they touch it only while it lies there, the second one has the ring on it", () => {
      e.welds.forEach((w, k) => {
        let down = 0;
        for (let t = k + 0.6; t < k + 1.9; t += 1 / N) {
          flowAt(l, 0, t, o);
          const far = Math.hypot(o[0] - w.at[0], o[2] - w.at[2]);
          if (far < 0.12) expect(o[1] + p.d0 + p.r0 * Math.hypot(o[3], o[5]), `${t}`).toBeLessThan(w.tips[0][1]);
          if (Math.floor(t) === k + 1 && tipAt(t) > 0) {
            expect(near([...o], w.at)).toBeLessThan(1e-4);
            expect(o[6]).toBe(e.ring >= 0 && k >= e.ring ? 1 : 0); // the ring stays on once it is put on
            if (tipAt(t) === 1) down += l.period / N;
          }
        }
        expect(down).toBeGreaterThan(0.8);
        expect(down).toBeLessThan(1.6);
      });
    });
    it("the bin: three rows upright inside it, the next part comes over them", () => {
      const a = new Float32Array(3), b = new Float32Array(3);
      expect([bin.nx, bin.nz, bin.cap]).toEqual([3, 15, 45]);
      for (let n = 0; n < bin.cap; n++) {
        slot(bin, n, a);
        expect(Math.abs(a[0]) + bin.r).toBeLessThan(E.bin!.hx! - 0.001);
        expect(Math.abs(a[2]) + bin.d / 2 + bin.r * 0.12).toBeLessThan(E.bin!.hz! - 0.005);
        expect(a[1] + bin.d / 2 - bin.r).toBeGreaterThan(-0.001);
        if (n % 15) expect(Math.abs(a[2] - b[2])).toBeCloseTo(bin.pitch, 5);
        b.set(a);
        // part n: until it is over its place nothing of it is lower than the rim
        const c = n - Math.floor(e.done) + 45;
        for (let t = c + e.done - 0.45; t < c + e.done - 0.001; t += 0.005) {
          flowAt(l, c, t, o);
          const low = o[1] + bin.d / 2 - bin.r * Math.hypot(o[3], o[5]) - (bin.d / 2) * Math.abs(o[4]), over = Math.abs(o[0] - bin.x) < E.bin!.hx! + bin.r && Math.abs(o[2] - bin.z) < E.bin!.hz! + bin.r;
          if (over && Math.hypot(o[0] - bin.x - a[0], o[2] - bin.z - a[2]) > 1e-3) expect(low, `${n} ${t - c}`).toBeGreaterThan(E.bin!.rim - 0.02);
        }
      }
    });
    it("what the robot lays is what falls into the bin", () => {
      const q = { n: 0, scale: 1 };
      for (let c = 20; c < 20 + bin.cap * 2; c++) {
        pileAt(bin, c + e.done - 0.001, q);
        const before = q.n;
        pileAt(bin, c + e.done + 0.001, q);
        expect(q.n - before).toBe(1);
        expect(q.n - 1).toBe((c + Math.floor(e.done)) % bin.cap); // the same place it fell to
      }
    });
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
    expect(bins).toHaveLength(lines.filter((l) => !l.out?.row).length + coils.reduce((n, l) => n + Math.max(1, l.coil!.chutes.length), 0));
    for (const [key, p] of bins) {
      if (p.small) continue; // totes of the chutes: own test
      for (const m of MACHINES) if (Math.hypot(m.x - p.x, m.z - p.z) < 12) expect(clear(p, m), `${key} in ${m.id}`).toBeGreaterThan(0.03);
      for (const [k, q] of bins) if (q !== p && !q.small) expect(Math.hypot(p.x - q.x, p.z - q.z), `${key} ${k}`).toBeGreaterThan(1.2);
    }
  });
  it("parts lie inside", () => {
    const a = new Float32Array(3);
    for (const [key, p] of bins)
      for (let n = 0; n < p.cap; n++) {
        slot(p, n, a);
        if (p.up || p.small) continue; // ZONE K, M, chutes: own test
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        expect(Math.abs(c * a[0] - s * a[2]) + p.r, key).toBeLessThan((p.hx ?? 0.6) - 0.01);
        expect(Math.abs(s * a[0] + c * a[2]) + p.r, key).toBeLessThan((p.hz ?? 0.5) - 0.01);
        expect(p.y + a[1] + p.d, key).toBeLessThan(0.95);
      }
  });
  const plain = { ...data, outs: [] };
  it.each(OUTS.filter((q) => q.press).map((e) => [e.press!, e] as const))("%s fills the bin at the end of its rollers, robot or press gone or moved: not", (_, e) => {
    const l = lines.find((q) => q.flow && id(q.presses[q.flow.press].i) === e.press)!;
    expect(l.piles.filter((p) => p.kind === "bin")).toHaveLength(1);
    expect(l.piles.at(-1)).toMatchObject({ own: true, x: e.bin!.x, z: e.bin!.z, mach: l.presses.at(-1)!.i });
    for (const gone of [e.robot, e.press!].filter(Boolean)) {
      for (const M of [MACHINES.filter((m) => m.id !== gone), MACHINES.map((m) => (m.id === gone ? { ...m, x: m.x + 5 } : m))])
        expect(buildLines(M, data).some((q) => q.piles.some((b) => b.x === e.bin!.x && b.z === e.bin!.z) || (q.flow && q.key === l.key))).toBe(false);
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

describe("chutes of the coil lines", () => {
  const all = coils.flatMap((l) => l.coil!.chutes.map((_, k) => [`${id(l.presses[0].i)} ${l.piles[k].small}`, l, k] as const));
  it("every press of coilOut.json has its chutes and totes", () => {
    expect(all.map((a) => a[0])).toEqual(["PM-200-16 part", "PM-200-31 part", "PM-200-19 part", "PM-200-19 scrap"]);
  });
  it.each(all)("%s: lies in the die at every whole phase, slides down the chute, falls into the tote where it then lies", (key, l, k) => {
    const p = l.presses[0], bin = l.piles[k], way = CHUTES.find((e) => e.press === id(p.i))!.ways[k].way, o = new Float32Array(6), q = new Float32Array(6), N = 1000, pile = { n: 0, scale: 1 };
    let was: number[] | null = null, vel: number[] | null = null, landed = 0, low = 0, bad = 0, off = 0, turn = 0, fast = 0, jerk = 0;
    for (let i = 0; i < N * (bin.cap + 2); i += 1) {
      const t = 5 + i / N, on = bitAt(l, k, t, o);
      if (on) {
        if (!o.every(Number.isFinite)) bad++;
        if (i % N === 0) off = Math.max(off, Math.hypot(o[0] - p.x, o[1] - p.y, o[2] - p.z)); // a slow line waits here
        if (was) {
          const v = [0, 1, 2].map((c) => ((o[c] - was![c]) * N) / l.period);
          fast = Math.max(fast, Math.hypot(...v));
          if (vel) jerk = Math.max(jerk, Math.hypot(v[0] - vel[0], v[1] - vel[1], v[2] - vel[2]));
          vel = v;
          turn = Math.max(turn, ...[3, 4, 5].map((c) => Math.abs(o[c] - was![c])));
        }
        // between the ends of the chute it lies on it
        const [a, b] = way, f = ((o[0] - a[0]) * (b[0] - a[0]) + (o[2] - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2);
        if (f > 0.35 && f < 0.999 && o[5] === 0) low = Math.max(low, Math.abs(o[1] - a[1] - (b[1] - a[1]) * f));
        was = [...o];
      } else if (was) {
        pileAt(bin, t, pile);
        const n = Math.floor(t - bin.at);
        bitIn(bin, n, q);
        expect(Math.hypot(bin.x + q[0] - was[0], bin.y + q[1] - was[1], bin.z + q[2] - was[2]), key).toBeLessThan(0.02);
        expect(pile.n, key).toBe((n % bin.cap) + 1);
        landed++;
        was = vel = null;
      } else vel = null;
    }
    console.log(key, "cap", bin.cap, "fastest", fast.toFixed(2), "m/s, biggest step of speed", jerk.toFixed(2));
    expect(landed).toBeGreaterThanOrEqual(bin.cap);
    expect([bad, off < 1e-4, turn < 0.15]).toEqual([0, true, true]);
    expect(low).toBeLessThan(0.02);
    expect(fast).toBeLessThan(4.5);
    expect(jerk).toBeLessThan(0.3);
  });
  it.each(all)("%s: all parts of a full tote are inside, under its rim", (key, l, k) => {
    const p = l.piles[k], o = new Float32Array(6), rim = CHUTES.find((e) => e.press === id(l.presses[0].i))!.ways[k].bin.rim, half = p.r * 1.2;
    for (let n = 0; n < p.cap; n++) {
      bitIn(p, n, o);
      expect(Math.abs(o[0]) + half, key).toBeLessThan(p.hx! + 0.012);
      expect(Math.abs(o[2]) + half, key).toBeLessThan(p.hz! + 0.012);
      expect(p.y + o[1] + p.d, key).toBeLessThan(rim);
    }
  });
  it("press moved away from its chute: it fills a steel bin as before", () => {
    const M = MACHINES.map((m) => (m.id === "PM-200-31" || m.id === "Feed_FM_200_04" ? { ...m, x: m.x + 3 } : m)), l = buildCoils(M, data, buildLines(M, data)).find((q) => q.key === "Feed_FM_200_04")!;
    expect(l.coil!.chutes).toEqual([]);
    expect(l.piles).toHaveLength(1);
    expect(l.piles[0].small).toBeUndefined();
  });
});

describe("stations on movable props", () => {
  // a prop for every id, its middle beside the station
  const at = new Map<string, { id: string; x: number; z: number }>();
  const add = (id: string | undefined, x: number, z: number) => id && !at.has(id) && at.set(id, { id, x: x + 0.1, z: z - 0.2 });
  for (const e of OUTS) {
    add(e.props?.way, e.way[0][0], e.way[0][2]);
    add(e.props?.rack, e.rack?.[0][0] ?? 0, e.rack?.[0][2] ?? 0);
    add(e.props?.out, e.out?.[0][0] ?? 0, e.out?.[0][2] ?? 0);
    add(e.props?.bin, e.bin?.x ?? 0, e.bin?.z ?? 0);
    add(e.props?.feed, e.feed?.from[0] ?? 0, e.feed?.from[2] ?? 0);
    for (const w of e.weld ?? []) {
      add(w.prop, w.at[0], w.at[2]);
      add(w.ringProp, w.ring?.[0] ?? 0, w.ring?.[2] ?? 0);
    }
  }
  for (const e of CHUTES) for (const w of e.ways) {
    add(w.props.bin, w.bin.x, w.bin.z);
    add(w.props.way, w.way[0][0], w.way[0][2]);
  }
  const base = [...at.values()];
  const moved = (to: Record<string, { x?: number; z?: number; rotY?: number } | null>) =>
    follow(data, base, new Map(base.filter((p) => to[p.id] !== null).map((p) => [p.id, { x: p.x + (to[p.id]?.x ?? 0), z: p.z + (to[p.id]?.z ?? 0), rotY: to[p.id]?.rotY ?? 0 }])));
  const out = (d: PlayData, zone: string) => d.outs!.find((e) => e.zone === zone);
  it("nothing moved: the same points", () => {
    expect(round(moved({}))).toEqual(round(data));
    expect(follow(data, [], new Map())).toEqual(data); // no prop list yet
  });
  it("moved bin: the parts fall where it stands now", () => {
    const d = moved({ "FX-ZB-STEELBIN": { x: 0.3, z: 0.4 } }), l = buildLines(MACHINES, d).find((q) => q.out && id(q.robots.at(-1)!.i) === "RB-340-42")!, b = OUTS.find((e) => e.zone === "B")!.bin!, o = new Float32Array(6);
    expect(l.piles.at(-1)!.x).toBeCloseTo(b.x + 0.3, 6);
    expect(l.piles.at(-1)!.z).toBeCloseTo(b.z + 0.4, 6);
    expect(outAt(l, 0, l.out!.time - 1e-4, o)).toBe(true);
    expect(Math.hypot(o[0] - b.x - 0.3, o[2] - b.z - 0.4)).toBeLessThan(0.5);
  });
  it("turned rack: the way turns round its middle, the same way as a machine", () => {
    const p = at.get("FX-K-EXIT-RACK")!, d = moved({ [p.id]: { rotY: 0.2 } }), way = out(d, "K")!.way, old = OUTS.find((e) => e.zone === "K")!.way;
    way.forEach((q, k) => {
      const a = new THREE.Vector3(old[k][0] - p.x, 0, old[k][2] - p.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.2);
      expect(Math.hypot(q[0] - p.x - a.x, q[2] - p.z - a.z)).toBeLessThan(1e-9);
      expect(q[1]).toBe(old[k][1]);
    });
    expect(buildLines(MACHINES, d).find((q) => q.flow?.part === "SLOTS")!.flow!.moves[0].way.way.slice(-3)[0]).toBeCloseTo(way[1][0], 6);
  });
  it("turned chute table: parts still land in its tote", () => {
    const d = moved({ "FX-P200N-SIDETABLE": { x: 0.1, z: -0.1, rotY: 0.15 } }), l = buildCoils(MACHINES, d, buildLines(MACHINES, d)).find((q) => q.key === "Feed_FM_200_04")!, o = new Float32Array(6);
    expect(l.coil!.chutes).toHaveLength(1);
    expect(l.piles[0].rot).toBeCloseTo(0.15, 9);
    expect(bitAt(l, 0, 9 + l.piles[0].at - 1e-4, o)).toBe(true);
    expect(Math.hypot(o[0] - l.piles[0].x, o[2] - l.piles[0].z)).toBeLessThan(0.25);
  });
  it.each([null, { x: 5 }])("station hidden or far away (%o): an ordinary bin, every line still works", (to) => {
    for (const p of base) {
      const d = moved({ [p.id]: to }), L = buildLines(MACHINES, d), C = buildCoils(MACHINES, d, L);
      const gone = OUTS.find((e) => Object.values(e.props ?? {}).includes(p.id) || e.weld?.some((w) => w.prop === p.id || w.ringProp === p.id));
      expect(L, p.id).toHaveLength(lines.length - (gone && !gone.robot ? 1 : 0)); // a line without a robot stops without its stations
      expect(C, p.id).toHaveLength(coils.length);
      if (gone && !gone.robot) expect(L.some((q) => q.key === gone.press), p.id).toBe(false);
      else if (gone) {
        expect(out(d, gone.zone), p.id).toBeUndefined();
        const l = L.find((q) => q.robots.some((r) => id(r.i) === gone.robot))!;
        expect([l.out, l.flow, l.piles.at(-1)!.kind], p.id).toEqual([undefined, undefined, "bin"]);
        expect(l.robots.every((r) => r.path.every(Number.isFinite)), p.id).toBe(true);
        expect(l.piles.at(-1)!.late, p.id).toBeUndefined();
      } else {
        const e = CHUTES.find((q) => q.ways.some((w) => Object.values(w.props).includes(p.id)))!, l = C.find((q) => id(q.presses[0].i) === e.press)!;
        const left = e.ways.filter((w) => !Object.values(w.props).includes(p.id));
        expect(l.coil!.chutes.length, p.id).toBe(left.some((w) => !w.scrap) ? left.length : 0);
        expect(l.piles.length, p.id).toBe(Math.max(1, l.coil!.chutes.length));
      }
    }
  }, 60000);
  it("slide of lineExit.json: moved with its prop, hidden: the robot fills the bin beside it, ZONE M rests", () => {
    const p = { id: "S", x: 152, z: -22 }, d = { ...data, exit: { ...data.exit!, prop: "S" } }, here = follow(d, [p], new Map([["S", { x: 152.1, z: -22, rotY: 0 }]])), none = follow(d, [p], new Map());
    expect(here.exit!.slide.from[0]).toBeCloseTo(152.1, 9);
    expect(out(here, "M")).toBeDefined();
    expect([none.exit, out(none, "M")]).toEqual([null, undefined]);
    expect(buildLines(MACHINES, none).find((l) => l.robots.some((r) => id(r.i) === EXIT.robot))!.piles.at(-1)!.kind).toBe("bin");
  });
  it("a bin alone too far from the end of its slide: an ordinary bin", () => {
    expect(out(moved({ "FX-ZB-STEELBIN": { z: 2 } }), "B")).toBeUndefined();
    expect(out(moved({ "FX-ZB-STEELBIN": { z: 2 }, "FX-ZB-SLIDE": { z: 2 } }), "B")).toBeDefined();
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
