// OEE live rules of the lines: what runs, what waits, what rests (engine.ts gives wants = RUN + fresh data, paceOf = CT x cavity)
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MACHINES } from "./catalog";
import { createPlay, type Actor } from "./playLines";
import { phaseAt } from "./pressSim";
import { HIT } from "./robotLine";
import OUTS from "./zoneOut.json";

const id = (s: string) => MACHINES.findIndex((m) => m.id === s);
function setup() {
  const on = new Map<number, number>(); // press -> seconds per stroke
  const acts = MACHINES.map((m): Actor => ({ still: [], rest: 0, mover: m.cat === "PRESS" ? new THREE.Mesh() : undefined }));
  const box = MACHINES.map((m) => new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(m.x, 1, m.z), new THREE.Vector3(2, 2, 2)));
  let view = true;
  const scene = new THREE.Scene();
  const p = createPlay(scene, MACHINES, box, (i) => (view ? acts[i] : undefined), (i) => on.has(i), (i) => on.get(i) ?? 0, async () => undefined, new THREE.MeshBasicMaterial());
  let now = 5000;
  const boxes = new Set<THREE.Box3>(); // asked for: is it on screen
  const all = { intersectsBox: (b: THREE.Box3) => !!boxes.add(b) } as unknown as THREE.Frustum;
  const run = (s: number, each?: () => void) => {
    let busy = false;
    for (const end = now + s * 1000; now < end; ) {
      now += 16;
      busy = p.step(now, 16 / 600, false, all);
      each?.();
    }
    return busy;
  };
  return { on, p, scene, boxes, run, y: (i: number) => acts[i].mover!.position.y, now: () => now, look: (v: boolean) => (view = v) };
}
const line = (s: ReturnType<typeof setup>, press: string) => s.p.lineOf(id(press)).filter((i) => MACHINES[i].cat === "PRESS");

/** parts of all instance buffers in a box around a way out: [x, y, z] */
function outside(s: ReturnType<typeof setup>, WAY: (typeof OUTS)[number]) {
  const out: number[][] = [];
  for (const q of s.scene.children as THREE.InstancedMesh[]) {
    if (!(q.geometry instanceof THREE.LatheGeometry)) continue;
    if (q.count > q.instanceMatrix.count) throw new Error("buffer too small");
    const a = q.instanceMatrix.array;
    for (let n = 0; n < q.count; n++) if (Math.abs(a[n * 16 + 12] - WAY.bin.x) < 2 && a[n * 16 + 14] > WAY.way[0][2] + 0.02) out.push([a[n * 16 + 12], a[n * 16 + 13], a[n * 16 + 14]]);
  }
  return out;
}
describe("ways out", () => {
  it.each([["C", "PM-080-02"], ["M", "PM-110-09"]])("%s: parts flow without a jump, also when the pace changes or the arms wait; the bin fills by one per stroke", (zone, press) => {
    const s = setup(), a = id(press), WAY = OUTS.find((e) => e.zone === zone)!;
    s.on.set(a, 6);
    s.run(1);
    let was = outside(s, WAY), most = 0, full = false, k = 0;
    const n0 = was.length;
    s.run(330, () => {
      if (++k === 700) s.on.set(a, 15);
      if (k === 5000) s.on.set(a, 3.6);
      const now = outside(s, WAY);
      // every part was there a frame ago, at most 10 cm away, or it comes new off the hand (a full bin leaves at once)
      const fresh = now.filter((p) => !was.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.1));
      for (const p of fresh) expect(p[2], `${k} ${p}`).toBeLessThan(WAY.way[0][2] + 0.1);
      if (now.length < was.length - 1) full = true;
      else expect(now.length, `${k}`).toBeGreaterThanOrEqual(was.length);
      most = Math.max(most, now.length);
      was = now;
    });
    expect(n0).toBeGreaterThan(5);
    expect(full).toBe(true);
    expect(most).toBeGreaterThanOrEqual(s.p.binOf(a)!.cap);
    s.on.clear();
    s.run(1);
    expect(s.run(0.1)).toBe(false);
    expect(outside(s, WAY)).toHaveLength(0);
  });
  it.each([["B", "PM-200-14"], ["C", "PM-080-02"], ["J", "PM-200-30"], ["M", "PM-110-09"]])("%s: the pace flips and is back after 2 s, again and again: no part jumps", (zone, press) => {
    const a = id(press), WAY = OUTS.find((e) => e.zone === zone)!;
    for (const [A, B] of [[6, 20], [20, 6], [6, 12]]) {
      const s = setup();
      s.on.set(a, A);
      s.run(5);
      let was = outside(s, WAY), k = 0;
      const jumps: string[] = [];
      s.run(90, () => {
        const f = ++k % 447; // 7.2 s: at another place of the cycle every time
        if (f === 200) s.on.set(a, B);
        if (f === 325) s.on.set(a, A);
        const now = outside(s, WAY);
        for (const p of now) if (p[2] > WAY.way[0][2] + 0.1 && !was.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.1)) jumps.push(`${A} ${B} ${k} ${p}`);
        was = now;
      });
      expect(jumps).toEqual([]);
      // the line is on screen as long as its bin is
      const { x, z } = WAY.bin, hit = (b: THREE.Box3, dx: number, dz: number) => b.containsPoint(new THREE.Vector3(x + dx, 0.5, z + dz));
      expect([...s.boxes].some((b) => [[-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]].every(([dx, dz]) => hit(b, dx, dz)))).toBe(true);
    }
  });
});
describe("live lines", () => {
  it("nothing runs: nothing moves, the frame loop may sleep", () => {
    const s = setup();
    expect(s.run(2)).toBe(false);
    expect(MACHINES.every((m, i) => m.cat !== "PRESS" || s.y(i) === 0)).toBe(true);
  });
  it("one press of a robot line runs: the line works, only that press strokes", () => {
    const s = setup(), [a, ...rest] = line(s, "PM-200-12");
    expect(rest.length).toBeGreaterThan(0);
    s.on.set(a, 9);
    s.run(1);
    const still = rest.map(s.y);
    let low = 9;
    s.run(20, () => {
      low = Math.min(low, s.y(a));
      rest.forEach((i, k) => expect(s.y(i)).toBeCloseTo(still[k], 6));
    });
    expect(low).toBeLessThan(-0.1);
    expect(s.p.clockOf(a)!.clock.period).toBe(9);
  });
  it("RUN -> STOP in the middle of a stroke: glides open, no jump, then all rests", () => {
    const s = setup(), [a] = line(s, "PM-200-19");
    expect(s.p.lineOf(a)).toContain(id("Feed_FM_200_08"));
    s.on.set(a, 4);
    while (s.y(a) > -0.15) s.run(0.016);
    s.on.clear(); // STOP, or the data got old
    let was = s.y(a);
    s.run(0.8, () => {
      expect(Math.abs(s.y(a) - was)).toBeLessThan(0.06);
      was = s.y(a);
    });
    expect(s.y(a)).toBeCloseTo(0, 9);
    expect(s.run(0.1)).toBe(false);
    expect(s.p.clockOf(a)).toBeNull();
  });
  it("one stroke = one count, also when the cycle time changes or nobody looks", () => {
    const s = setup(), [a] = line(s, "PM-200-19");
    s.on.set(a, 4);
    s.run(0.016);
    const hits = () => Math.floor(phaseAt(s.p.clockOf(a)!.clock, s.now() / 1000) - HIT);
    const h0 = hits();
    let seen = 0, down = false, k = 0;
    s.run(60, () => {
      if (++k === 1000) s.on.set(a, 7.3);
      if (k === 2000) s.on.set(a, 1.1);
      const low = s.y(a) < -0.15;
      if (low && !down) seen++;
      down = low;
    });
    expect(hits() - h0).toBe(seen);
    s.look(false);
    const h1 = hits();
    expect(s.run(11)).toBe(false); // off screen: nothing to draw
    expect(hits() - h1).toBe(10);
  });
});
