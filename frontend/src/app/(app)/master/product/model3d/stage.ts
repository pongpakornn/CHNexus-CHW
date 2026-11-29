import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** Imperative three.js stage: render on demand, explode lerp, point projection/picking. */
export type Stage = {
  setExploded(on: boolean): void;
  /** model-space point -> pixel inside the host element */
  project(x: number, y: number, z: number): { x: number; y: number };
  /** pixel (client coords) -> model-space point on the surface, or null */
  pick(clientX: number, clientY: number): { x: number; y: number; z: number } | null;
  /** 0 = assembled, 1 = fully exploded (smoothed) */
  readonly t: number;
  onRender: () => void;
  dispose(): void;
};

const EXPLODE_PER_SEC = 2.2; // lerp speed (1/s) - slow, smooth

function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}

export async function createStage(host: HTMLElement, url: string, reduced: boolean): Promise<Stage> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x333333);
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
  scene.add(camera, new THREE.HemisphereLight(0xffffff, 0x444444, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1, 1.2, 1);
  camera.add(key); // light follows the camera = model always readable

  // centre + normalise to ~2 units
  const holder = new THREE.Group();
  holder.add(model);
  scene.add(holder);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const s = 2 / (Math.max(size.x, size.y, size.z) || 1);
  holder.scale.setScalar(s);
  holder.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-s);
  holder.updateMatrixWorld(true);

  // explode vectors: from model centre (origin) through each mesh centre
  const parts: { mesh: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3 }[] = [];
  const meshes: THREE.Object3D[] = [];
  model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o); });
  if (meshes.length > 1) {
    for (const mesh of meshes) {
      const c = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
      const d = c.clone().multiplyScalar(0.9);
      if (d.length() < 0.08) d.copy(c.lengthSq() > 1e-6 ? c.clone().normalize() : new THREE.Vector3(0, 1, 0)).multiplyScalar(0.08);
      const inv = (mesh.parent ?? model).matrixWorld.clone().invert();
      const delta = c.clone().add(d).applyMatrix4(inv).sub(c.clone().applyMatrix4(inv));
      parts.push({ mesh, base: mesh.position.clone(), delta });
    }
  }

  camera.position.set(0.6, 0.4, 1).normalize().multiplyScalar(5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.5;
  controls.maxDistance = 20;

  let dirty = true, t = 0, target = 0, raf = 0, last = performance.now(), w = 1, h = 1;
  controls.addEventListener("change", () => { dirty = true; });

  const resize = () => {
    w = host.clientWidth || 1; h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const ray = new THREE.Raycaster();
  const tmp = new THREE.Vector3();
  const stage: Stage = {
    onRender: () => {},
    get t() { return t; },
    setExploded(on) { target = on ? 1 : 0; dirty = true; },
    project(x, y, z) {
      tmp.set(x, y, z);
      model.localToWorld(tmp).project(camera);
      return { x: ((tmp.x + 1) / 2) * w, y: ((1 - tmp.y) / 2) * h };
    },
    pick(cx, cy) {
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObject(model, true)[0];
      if (!hit) return null;
      const p = model.worldToLocal(hit.point.clone());
      return { x: p.x, y: p.y, z: p.z };
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      disposeObject(model);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (t !== target) {
      t = reduced ? target : t + (target - t) * (1 - Math.exp(-dt * EXPLODE_PER_SEC));
      if (Math.abs(target - t) < 0.002) t = target;
      for (const p of parts) p.mesh.position.copy(p.base).addScaledVector(p.delta, t);
      dirty = true;
    }
    if (controls.update()) dirty = true;
    if (dirty) {
      dirty = false;
      renderer.render(scene, camera);
      stage.onRender();
    }
  };
  raf = requestAnimationFrame(tick);
  return stage;
}
