// OEE live rules of the lines: what runs, what waits, what rests (engine.ts gives wants = RUN + fresh data, paceOf = CT x cavity)
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { MACHINES } from "./catalog";
import { createPlay, type Actor } from "./playLines";
import { phaseAt } from "./pressSim";
import { HIT, type Out } from "./robotLine";
import FILE from "./zoneOut.json";

// ZONE J and K end in a row, also when the file does not say so yet
vi.mock("./zoneOut.json", async (file) => {
  const list = (await file<{ default: Out[] }>()).default.map((e): Out => (e.zone === "J" && !e.row ? { zone: "J", robot: "RB-340-83", way: [[133.2, 1, -17.35], [133.2, 0.85, -14]], belt: 0, row: 5 } : e));
  if (!list.some((e) => e.zone === "K")) list.push({ zone: "K", robot: "RB-340-101", way: [[138.1, 1.05, -19.7], [138.1, 0.85, -17.4]], belt: 0, row: 3 });
  return { default: list };
});
const OUTS = FILE as Out[];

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

/** parts of all instance buffers in a box around a way out: [x, y, z, radius] */
function outside(s: ReturnType<typeof setup>, WAY: Out) {
  const xs = [...WAY.way, ...(WAY.out ?? [])].map((p) => p[0]).concat(WAY.bin?.x ?? WAY.way[0][0]), x0 = Math.min(...xs) - 0.8, x1 = Math.max(...xs) + 0.8;
  const out: number[][] = [];
  for (const q of s.scene.children as THREE.InstancedMesh[]) {
    if (!(q.geometry instanceof THREE.LatheGeometry) && q.name !== "plates") continue;
    if (q.count > q.instanceMatrix.count) throw new Error("buffer too small");
    if (q.name === "rings") continue;
    const a = q.instanceMatrix.array;
    for (let n = 0; n < q.count; n++) if (a[n * 16 + 12] > x0 && a[n * 16 + 12] < x1 && a[n * 16 + 14] > WAY.way[0][2] + 0.02) out.push([a[n * 16 + 12], a[n * 16 + 13], a[n * 16 + 14], Math.hypot(a[n * 16], a[n * 16 + 1], a[n * 16 + 2])]);
  }
  return out;
}
describe("ways out", () => {
  it.each([["C", "PM-080-02"], ["K", "PM-110-03"], ["M", "PM-110-09"]])("%s: parts flow without a jump, also when the pace changes or the arms wait; the bin fills by one per stroke", (zone, press) => {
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
  it.each([["B", "PM-200-14"], ["C", "PM-080-02"], ["J", "PM-200-30"], ["K", "PM-200-15"], ["M", "PM-110-09"]])("%s: the pace flips and is back after 2 s, again and again: no part jumps", (zone, press) => {
    const a = id(press), WAY = OUTS.find((e) => e.zone === zone)!;
    for (const [A, B] of [[6, 20], [20, 6], [6, 12]]) {
      const s = setup();
      s.on.set(a, A);
      s.run(5);
      let was = outside(s, WAY), k = 0;
      const jumps: string[] = [];
      let most = 0;
      s.run(90, () => {
        const f = ++k % 447; // 7.2 s: at another place of the cycle every time
        if (f === 200) s.on.set(a, B);
        if (f === 325) s.on.set(a, A);
        const now = outside(s, WAY);
        for (const p of now) if (p[2] > WAY.way[0][2] + 0.1 && !was.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.1)) jumps.push(`${A} ${B} ${k} ${p}`);
        // in a row only a part that shrank away is gone
        if (WAY.row && !WAY.press) for (const q of was) if (q[3] > 0.03 && !now.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.1)) jumps.push(`gone ${k} ${q}`);
        most = Math.max(most, now.length);
        was = now;
      });
      if (WAY.row && !WAY.press) expect(most).toBe(WAY.row + 1); // the row and the one that comes, the first one leaves meanwhile
      expect(jumps).toEqual([]);
      // the line is on screen as long as its bin is
      const [x, z] = WAY.bin && (!WAY.row || WAY.press) ? [WAY.bin.x, WAY.bin.z] : [WAY.way.at(-1)![0], WAY.way.at(-1)![2]], hit = (b: THREE.Box3, dx: number, dz: number) => b.containsPoint(new THREE.Vector3(x + dx, 0.5, z + dz));
      expect([...s.boxes].some((b) => [[-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]].every(([dx, dz]) => hit(b, dx, dz)))).toBe(true);
    }
  });
});
describe("plates of ZONE K and M", () => {
  it("one mesh each, at most 250 triangles, full buffers are enough", () => {
    const s = setup();
    s.on.set(id("PM-110-03"), 6);
    s.on.set(id("PM-110-09"), 6);
    const most = new Map<THREE.InstancedMesh, number>();
    s.run(290, () => (s.scene.children as THREE.InstancedMesh[]).forEach((q) => q.name === "plates" && most.set(q, Math.max(most.get(q) ?? 0, q.count))));
    expect(most.size).toBe(2);
    for (const [q, n] of most) {
      expect(q.geometry.attributes.position.count / 3).toBeLessThanOrEqual(250);
      expect(n).toBeGreaterThan(45); // the full bin and what is on the way
      expect(n).toBeLessThanOrEqual(q.instanceMatrix.count);
      q.geometry.computeBoundingBox();
      expect(Math.max(...q.geometry.boundingBox!.max.toArray())).toBeLessThan(1.35);
    }
    console.log([...most].map(([q, n]) => [q.geometry.attributes.position.count / 3, n]).join(" | "));
  });
});
describe("small parts of the coil lines", () => {
  const on = ["PM-200-16", "PM-200-19", "PM-200-31"];
  const bits = (s: ReturnType<typeof setup>) => (s.scene.children as THREE.InstancedMesh[]).find((q) => q.name === "bits")!;
  const all = (s: ReturnType<typeof setup>) => {
    const q = bits(s), a = q.instanceMatrix.array;
    return Array.from({ length: q.count }, (_, n) => [a[n * 16 + 12], a[n * 16 + 13], a[n * 16 + 14], Math.hypot(a[n * 16], a[n * 16 + 1], a[n * 16 + 2])]);
  };
  it("one mesh, few triangles, no part jumps when the pace changes, a full tote is replaced, at the end nothing is left", () => {
    const s = setup();
    for (const p of on) s.on.set(id(p), 3);
    s.run(1);
    const q = bits(s);
    expect(q.geometry.index!.count / 3).toBeLessThanOrEqual(60);
    expect(q.instanceColor).toBeNull();
    let was = all(s), k = 0, full = 0, most = 0;
    s.run(330, () => {
      k++;
      if (k % 700 === 0) for (const p of on) s.on.set(id(p), [9, 3, 2.4, 20, 4][(k / 700) % 5]);
      const now = all(s);
      most = Math.max(most, now.length);
      const near = (p: number[], o?: number[]) => !!o && Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) < 0.09;
      for (const [n, p] of now.entries()) if (p[3] > 0.04 && !near(p, was[n]) && !was.some((o) => near(p, o))) {
        // new ones only in the dies
        expect(on.some((m) => Math.hypot(p[0] - MACHINES[id(m)].x, p[2] - MACHINES[id(m)].z) < 0.7), `${k} ${p}`).toBe(true);
      }
      if (now.length < was.length - 3) full++;
      was = now;
    });
    expect(full).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(q.instanceMatrix.count);
    console.log("triangles", q.geometry.index!.count / 3, "most", most, "buffer", q.instanceMatrix.count);
    s.on.clear();
    s.run(1);
    expect(s.run(0.1)).toBe(false);
    expect(bits(s).count).toBe(0);
  }, 20000);
});
describe("live lines", () => {
  it("PM-110-03 behind the rack of ZONE K strokes with the line, the parts only pass it while it has no order", () => {
    const s = setup(), a = id("PM-110-03"), b = id("PM-200-15");
    expect(s.p.lineOf(a)).toEqual(s.p.lineOf(b));
    s.on.set(b, 8);
    s.run(10);
    expect(s.y(a)).toBeGreaterThan(0); // stands open
    let low = 9;
    s.on.set(a, 8);
    s.run(10, () => (low = Math.min(low, s.y(a))));
    expect(low).toBeLessThan(-0.1);
  });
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
