// PLAY of the conveyor in F9 (three.js side of conveyor.ts): the black boxes and their pallet.
import * as THREE from "three";
import type { Machine } from "./catalog";
import { boxesAt, CONVEYOR, REST_N, type Deck } from "./conveyor";

const PALLET = "EQ_Pallet.glb", TOP = 0.155;

/** mat is cut by the isolation like the rest of the area · model = geometry of an equipment file */
export function createBoxes(scene: THREE.Scene, M: Machine[], mat: THREE.Material, model: (file: string) => Promise<THREE.BufferGeometry | undefined>) {
  const boxes = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, REST_N + 60);
  const pallet = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  const group = new THREE.Group();
  group.add(boxes, pallet);
  group.visible = pallet.visible = boxes.frustumCulled = false;
  scene.add(group);
  let k = 0, t0 = 0, asked = false;
  let deck: Deck = { x: 0, y: 0, z: 0, rot: 0 };
  const at = new THREE.Matrix4(), size = new THREE.Vector3(), { box } = CONVEYOR;
  const put = (x: number, y: number, z: number, rot: number, s: number) => {
    if (boxes.count < boxes.instanceMatrix.count) boxes.setMatrixAt(boxes.count++, at.makeRotationY(rot).scale(size.set(s * (box.d / 0.6), s * (box.h / 0.278), s * (box.w / 0.4))).setPosition(x, y, z));
  };
  function draw(s: number, e: number) {
    boxes.count = 0;
    boxesAt(s, e, deck, put);
    boxes.instanceMatrix.needsUpdate = true;
  }
  draw(0, 0);
  /** a pallet the user put near the end of the conveyor (nothing on it) or the black one at its usual place */
  function findDeck() {
    const [x, y, z] = CONVEYOR.pallet;
    const d = (m: Machine) => Math.hypot(m.x - x, m.z - z);
    const own = M.filter((m) => m.file === PALLET && m.y < 0.1 && d(m) < 3 && !M.some((q) => q !== m && q.y > 0.1 && Math.hypot(q.x - m.x, q.z - m.z) < 0.6)).sort((a, b) => d(a) - d(b))[0];
    deck = own ? { x: own.x, y: own.y + TOP * own.sy, z: own.z, rot: own.rotY } : { x, y: y + TOP, z, rot: 0 };
    pallet.visible = !own;
    pallet.position.set(x, y, z);
  }
  return {
    /** the area is on the screen: boxes lie on the belt · ready = they can be seen now */
    show(ready: () => void) {
      group.visible = true;
      if (asked) return;
      asked = true;
      void model("EQ_Box.glb").then((g) => {
        if (g) boxes.geometry = g;
        ready();
      });
    },
    near: (p: THREE.Vector3) => group.visible && Math.hypot(p.x - CONVEYOR.pallet[0], p.z - (CONVEYOR.pallet[2] + CONVEYOR.belt.from[2]) / 2) < 150,
    busy: () => k > 0,
    stop() {
      if (k === 0) return;
      k = 0;
      pallet.visible = false;
      draw(0, 0);
    },
    /** one frame */
    step(now: number, dk: number, on: boolean): boolean {
      if (!on && k === 0) return false;
      if (k === 0) {
        t0 = now;
        void model(PALLET).then((g) => {
          if (g) pallet.geometry = g;
        });
      }
      k = Math.min(1, Math.max(0, k + (on ? dk : -dk)));
      const e = k * k * (3 - 2 * k);
      findDeck();
      pallet.scale.setScalar(Math.max(e, 1e-3));
      if (k === 0) pallet.visible = false;
      draw((now - t0) / 1000, e);
      return true;
    },
    dispose: () => boxes.dispose(),
  };
}
