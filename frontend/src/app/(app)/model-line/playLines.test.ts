// OEE live rules of the lines: what runs, what waits, what rests (engine.ts gives wants = RUN + fresh data, paceOf = CT x cavity)
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MACHINES } from "./catalog";
import { createPlay, type Actor } from "./playLines";
import { phaseAt } from "./pressSim";
import { HIT } from "./robotLine";

const id = (s: string) => MACHINES.findIndex((m) => m.id === s);
function setup() {
  const on = new Map<number, number>(); // press -> seconds per stroke
  const acts = MACHINES.map((m): Actor => ({ still: [], rest: 0, mover: m.cat === "PRESS" ? new THREE.Mesh() : undefined }));
  const box = MACHINES.map((m) => new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(m.x, 1, m.z), new THREE.Vector3(2, 2, 2)));
  let view = true;
  const p = createPlay(new THREE.Scene(), MACHINES, box, (i) => (view ? acts[i] : undefined), (i) => on.has(i), (i) => on.get(i) ?? 0, async () => undefined, new THREE.MeshBasicMaterial());
  let now = 5000;
  const all = { intersectsBox: () => true } as unknown as THREE.Frustum;
  const run = (s: number, each?: () => void) => {
    let busy = false;
    for (const end = now + s * 1000; now < end; ) {
      now += 16;
      busy = p.step(now, 16 / 600, false, all);
      each?.();
    }
    return busy;
  };
  return { on, p, run, y: (i: number) => acts[i].mover!.position.y, now: () => now, look: (v: boolean) => (view = v) };
}
const line = (s: ReturnType<typeof setup>, press: string) => s.p.lineOf(id(press)).filter((i) => MACHINES[i].cat === "PRESS");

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
