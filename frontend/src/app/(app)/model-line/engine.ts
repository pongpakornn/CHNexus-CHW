// 🏭 MODEL LINE engine: raw three.js (no React), same pattern as cims/layout-3d/engine.ts
//   Far = 1 InstancedMesh of proxy blocks (all machines, 1 draw call) · near = real GLB (Draco, lazy) merged to <= 4 meshes / machine
//   Render on demand only: camera move, fly-to, playing animation, hover, finished load · tab hidden / canvas off-screen = no RAF
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAYS, MACHINES, PLANT, type Bay } from "./catalog";

export type Quality = "AUTO" | "HIGH" | "LOW";
export type Status = "RUN" | "IDLE" | "STOP";
export type SelectInfo = { id: string; motion: boolean | null } | null; // motion null = model not loaded yet
export type Progress = { loaded: number; total: number; busy: boolean; failed: number };
type Events = {
  select: (s: SelectInfo) => void;
  hover: (id: string | null, x: number, y: number) => void;
  bay: (id: string) => void;
  progress: (p: Progress) => void;
  quality: (label: string) => void;
  context: (lost: boolean) => void;
};
export type Engine = {
  setQuality: (q: Quality) => void;
  focusBay: (id: string | null) => void;
  focusMachine: (id: string) => void;
  select: (id: string | null) => void;
  setPlaying: (on: boolean, id?: string) => void; // no id = whole line (near machines) · id = that machine only
  setFilter: (cats: string[]) => void; // [] = all
  setInset: (right: number, bottom: number) => void; // HUD panel covers this many px -> keep the focus point visible
  resetView: () => void;
  on: <K extends keyof Events>(ev: K, fn: Events[K]) => () => void;
  dispose: () => void;
};

// design DESIGN-model-line.md §2 (flat industrial colours)
export const CAT_COLOR: Record<string, string> = {
  PRESS: "#c0392b",
  ROBOT: "#e08a00",
  MACHINING: "#2f6fa8",
  EDM: "#6c4fa3",
  GRINDER: "#3a8f85",
  SAW: "#8a6d3b",
  "TUBE BENDER": "#1f8a5b",
  PIPE: "#4f8f2f",
  "LEAK TEST": "#1495a8",
  WELDING: "#d35400",
  "DRILL / TAP": "#5b6fb5",
  "HAND TOOL": "#7a7f87",
  INSPECTION: "#b03a7a",
  "COIL LINE": "#3f4a5a",
  FURNACE: "#c8573f",
  PAINT: "#9b59b6",
  AMMONIA: "#2aa198",
  COMPRESSOR: "#5d7184",
  STATION: "#a3a9b2",
};

const hash01 = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
// simulated status (no live data yet): ~80% RUN, deterministic per machine
export const statusOf = (id: string): Status => {
  const v = hash01(id + "#st");
  return v < 0.8 ? "RUN" : v < 0.93 ? "IDLE" : "STOP";
};
export const bayOf = (id: string): Bay | undefined => BAYS.find((b) => b.id === id);

type Kind = "press" | "robot" | "cnc" | null;
type Entry = { st?: THREE.BufferGeometry; mv?: THREE.BufferGeometry; lt?: THREE.BufferGeometry; gl?: THREE.BufferGeometry; pivot: THREE.Vector3; tris: number; kind: Kind; used: number };
type Shown = { group: THREE.Group; mover?: THREE.Mesh; rest: THREE.Vector3 };
type Fly = { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; start: number; dur: number };

const KIND_OF_CAT: Record<string, Kind> = { PRESS: "press", ROBOT: "robot", MACHINING: "cnc", "DRILL / TAP": "cnc", EDM: "cnc", GRINDER: "cnc", "TUBE BENDER": "cnc" };
// node name tokens after the model prefix ("KSRP200_Slide_steel" -> Slide, steel); suffix .001 stripped
const MOVER: Record<Exclude<Kind, null>, RegExp> = {
  press: /^(Slide(?!Gib).*|Ram.*|DieUp|BalRod|Plunger.*)$/,
  robot: /^(Arm|Arms|ArmBody|ArmCaps|Wrist|Effector|Forearm|Elbow|Shoulder|Slab(?!Base|Beacon).+|J\d.*)$/,
  cnc: /^(Spindle|Head|NewHead|Carriage|Saddle|BendHead)$/,
};
const LIGHT = /^(Beacon|Stack(Amber|Green|Red)?|Lamp\d*|RedLamp|SlabBeacon|SignalTower|Tower|IndLed\d*)$/;
const BASE = /^(Base|BaseEgg|BaseRing|BaseFlange|SlabBase)$/;
const tokensOf = (name: string) => name.split("_").slice(1).map((t) => t.replace(/\.\d+$/, ""));

const Q = {
  HIGH: { dpr: 2, range: 60, budget: 2_500_000 },
  MID: { dpr: 1.5, range: 45, budget: 1_500_000 },
  LOW: { dpr: 1, range: 25, budget: 600_000 },
};
type Level = keyof typeof Q;
const STATUS_HEX: Record<Status, number> = { RUN: 0x2ecc71, IDLE: 0xf5a623, STOP: 0xe74c3c };
const ACCENT = 0x6750a4;
const FOV = 35;
const EL = (52 * Math.PI) / 180;
const easeOutExpo = (p: number) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function createEngine(canvas: HTMLCanvasElement): Engine | null {
  const phone = window.matchMedia?.("(max-width: 767px)").matches ?? false;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let renderer: THREE.WebGLRenderer;
  try {
    // antialias fixed at creation (needs a new context to change): off on phones
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const listeners = new Map<keyof Events, Set<unknown>>();
  function emit<K extends keyof Events>(ev: K, ...args: Parameters<Events[K]>) {
    listeners.get(ev)?.forEach((fn) => (fn as (...a: Parameters<Events[K]>) => void)(...args));
  }
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(o: T) => (trash.push(o), o);

  const BG = new THREE.Color(0xe9ecf1);
  const scene = new THREE.Scene();
  scene.background = BG;
  scene.fog = new THREE.Fog(BG, 180, 520);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.2, 2500);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8bec7, 0.9 * Math.PI));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.1 * Math.PI);
  sun.position.set(-120, 200, 80);
  scene.add(sun);

  /* ---------- floor, bays, labels ---------- */
  // plant axes: +X = true west, +Z = true north (Blender export); camera south of the plant looking north = north up
  const PW = PLANT.x1 - PLANT.x0;
  const PD = PLANT.z1 - PLANT.z0;
  const CX = (PLANT.x0 + PLANT.x1) / 2;
  const CZ = (PLANT.z0 + PLANT.z1) / 2;
  const grid = document.createElement("canvas");
  grid.width = grid.height = 512;
  {
    const g = grid.getContext("2d")!;
    g.fillStyle = "#dfe3e8";
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "rgba(207,212,219,0.9)";
    for (let k = 0; k < 512; k += 64) {
      g.fillRect(k, 0, 2, 512);
      g.fillRect(0, k, 512, 2);
    }
  }
  const gridTex = keep(new THREE.CanvasTexture(grid));
  gridTex.colorSpace = THREE.SRGBColorSpace;
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const FW = PW + 260;
  const FD = 300;
  gridTex.repeat.set(FW / 8, FD / 8); // 8 cells per tile = 1 m grid
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(FW, FD).rotateX(-Math.PI / 2)), keep(new THREE.MeshLambertMaterial({ map: gridTex })));
  floor.position.set(CX, -0.03, CZ);
  scene.add(floor);

  const box = keep(new THREE.BoxGeometry(1, 1, 1));
  const slabMat = keep(new THREE.MeshLambertMaterial());
  type Slab = [x: number, y: number, z: number, w: number, h: number, d: number, c: number];
  const slabs: Slab[] = [];
  const outline: number[] = [];
  const rect = (x0: number, x1: number, z0: number, z1: number) => {
    const y = 0.04;
    outline.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
  };
  for (const b of BAYS) {
    const { z0, z1 } = b;
    slabs.push([(b.x0 + b.x1) / 2, 0, (z0 + z1) / 2, b.x1 - b.x0, 0.04, z1 - z0, 0xe6e9ee]);
    rect(b.x0, b.x1, z0, z1);
    // low kerb on the back (north) wall + bay divider (no roof, readable from above)
    slabs.push([(b.x0 + b.x1) / 2, 0.15, z1, b.x1 - b.x0, 0.3, 0.2, 0xc9ced6]);
    slabs.push([b.x0, 0.15, (z0 + z1) / 2, 0.2, 0.3, z1 - z0, 0xc9ced6]);
  }
  const slabMesh = new THREE.InstancedMesh(box, slabMat, slabs.length);
  {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    slabs.forEach((s, i) => {
      m.makeScale(s[3], s[4], s[5]).setPosition(s[0], s[1], s[2]);
      slabMesh.setMatrixAt(i, m);
      slabMesh.setColorAt(i, c.setHex(s[6]));
    });
  }
  scene.add(slabMesh);
  const lineGeo = keep(new THREE.BufferGeometry());
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(outline, 3));
  scene.add(new THREE.LineSegments(lineGeo, keep(new THREE.LineBasicMaterial({ color: 0x9aa3af }))));

  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const labels: { sprite: THREE.Sprite; x: number; z: number }[] = [];
  for (const b of BAYS) {
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    const f = `800 64px ${font}`;
    g.font = f;
    const tw = Math.ceil(g.measureText(b.name).width);
    c.width = tw + 72;
    c.height = 104;
    g.font = f;
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath();
    g.roundRect(2, 2, c.width - 4, 100, 50);
    g.fill();
    g.fillStyle = "#1a1c1e";
    g.textBaseline = "middle";
    g.fillText(b.name, 36, 54);
    const tex = keep(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = keep(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    const sprite = new THREE.Sprite(mat);
    const H = b.x1 - b.x0 < 20 ? 3.2 : 4.6;
    sprite.scale.set((H * c.width) / c.height, H, 1);
    sprite.position.set((b.x0 + b.x1) / 2, H / 2 + 0.4, b.z0 - 4); // south edge = camera side
    sprite.renderOrder = 2;
    scene.add(sprite);
    labels.push({ sprite, x: sprite.position.x, z: (b.z0 + b.z1) / 2 });
  }

  /* ---------- proxies (far) + contact shadows ---------- */
  const N = MACHINES.length;
  // xf = machine origin transform (position, rotY, scale) · lbox = GLB bbox in its own space (origin != centre) ·
  // wbox = world AABB (picking, markers, LOD distance, fly-to)
  const xf = MACHINES.map((m) => new THREE.Matrix4().compose(new THREE.Vector3(m.x, m.y, m.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.rotY), new THREE.Vector3(m.sx, m.sy, m.sz)));
  const lbox = MACHINES.map((m) => new THREE.Box3(new THREE.Vector3(m.b[0], m.b[1], m.b[2]), new THREE.Vector3(m.b[3], m.b[4], m.b[5])));
  const wbox = lbox.map((b, i) => b.clone().applyMatrix4(xf[i]));
  const wc = wbox.map((b) => b.getCenter(new THREE.Vector3()));
  const wsz = wbox.map((b) => b.getSize(new THREE.Vector3()));
  const proxyGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const proxyMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 }));
  const proxy = new THREE.InstancedMesh(proxyGeo, proxyMat, N);
  proxy.frustumCulled = false;
  scene.add(proxy);
  const shTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, "rgba(0,0,0,0.55)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return keep(new THREE.CanvasTexture(c));
  })();
  const shadow = new THREE.InstancedMesh(
    keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, color: 0x000000 })),
    N,
  );
  shadow.frustumCulled = false;
  shadow.renderOrder = 1;
  shadow.position.y = 0.06;
  scene.add(shadow);
  const tmpM = new THREE.Matrix4();
  const tmpC = new THREE.Color();
  const floorC = new THREE.Color(0xdfe3e8);
  let filter = new Set<string>();
  const dimmed = (i: number) => filter.size > 0 && !filter.has(MACHINES[i].cat);
  const tmpV = new THREE.Vector3();
  function writeProxy(i: number, hidden: boolean) {
    // oriented box = origin transform x (bbox centre offset, bbox size) - follows rotY / scale exactly
    if (hidden) tmpM.makeScale(0, 0, 0);
    else tmpM.makeTranslation(lbox[i].getCenter(tmpV)).scale(lbox[i].getSize(tmpV)).premultiply(xf[i]);
    proxy.setMatrixAt(i, tmpM);
    proxy.instanceMatrix.needsUpdate = true;
  }
  function writeColor(i: number) {
    tmpC.set(CAT_COLOR[MACHINES[i].cat] ?? "#a3a9b2");
    if (dimmed(i)) tmpC.lerp(floorC, 0.82);
    proxy.setColorAt(i, tmpC);
    proxy.instanceColor!.needsUpdate = true;
  }
  for (let i = 0; i < N; i++) {
    writeProxy(i, false);
    writeColor(i);
    tmpM.makeScale(wsz[i].x * 1.3 + 0.8, 1, wsz[i].z * 1.3 + 0.8).setPosition(wc[i].x, 0, wc[i].z);
    shadow.setMatrixAt(i, tmpM);
  }

  /* ---------- shared materials for real models ---------- */
  const matStatic = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }));
  const matGlass = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));
  const matLight: Record<Status, THREE.MeshBasicMaterial> = {
    RUN: keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: STATUS_HEX.RUN })),
    IDLE: keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: STATUS_HEX.IDLE })),
    STOP: keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: STATUS_HEX.STOP })),
  };
  const statusOfIdx = MACHINES.map((m) => statusOf(m.id));
  const phase = MACHINES.map((m) => hash01(m.id) * Math.PI * 2);

  /* ---------- hover / selection markers ---------- */
  const edgeGeo = keep(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)));
  const hoverBox = new THREE.LineSegments(edgeGeo, keep(new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.55 })));
  const selBox = new THREE.LineSegments(edgeGeo, keep(new THREE.LineBasicMaterial({ color: ACCENT })));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9, depthWrite: false })));
  ring.position.y = 0.08;
  hoverBox.visible = selBox.visible = ring.visible = false;
  scene.add(hoverBox, selBox, ring);
  function placeBox(o: THREE.Object3D, i: number, pad: number) {
    const d = wsz[i];
    o.position.set(wc[i].x, wbox[i].min.y, wc[i].z);
    o.scale.set(d.x + pad, d.y + pad / 2, d.z + pad);
  }
  let ringT = -1;
  function placeRing(i: number) {
    ring.position.x = wc[i].x;
    ring.position.z = wc[i].z;
    ringT = reduce ? -1 : performance.now();
    ring.userData.r = Math.hypot(wsz[i].x, wsz[i].z) / 2 + 0.6;
    ring.scale.setScalar(ring.userData.r);
  }

  /* ---------- GLB loading + cache ---------- */
  const draco = new DRACOLoader().setDecoderPath("/draco/").setWorkerLimit(2);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const cache = new Map<string, Entry>();
  let cacheTris = 0;
  const loading = new Set<number>();
  const everLoaded = new Set<string>();
  const failed = new Set<string>();
  let queue: number[] = [];
  const shown = new Map<number, Shown>();
  let want = new Set<number>();
  const distOf = new Float32Array(N);

  function buildEntry(root: THREE.Object3D, kind: Kind): Entry {
    root.updateMatrixWorld(true);
    const buckets: Record<"st" | "mv" | "lt" | "gl", THREE.BufferGeometry[]> = { st: [], mv: [], lt: [], gl: [] };
    const baseBox = new THREE.Box3();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const src = mesh.geometry;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", src.attributes.position.clone());
      if (src.attributes.normal) g.setAttribute("normal", src.attributes.normal.clone());
      if (src.index) g.setIndex(src.index.clone());
      else g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: src.attributes.position.count }, (_, k) => k), 1));
      g.applyMatrix4(mesh.matrixWorld);
      // mirrored node (negative scale): flip winding or the merged mesh renders inside-out
      if (mesh.matrixWorld.determinant() < 0) {
        const ix = g.index!;
        for (let k = 0; k < ix.count; k += 3) {
          const t = ix.getX(k + 1);
          ix.setX(k + 1, ix.getX(k + 2));
          ix.setX(k + 2, t);
        }
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      // node name sits on the mesh or (multi-primitive) on its parent group
      const toks = tokensOf(mesh.name || mesh.parent?.name || "").concat(tokensOf(mesh.parent?.name || ""));
      const isLight = toks.some((t) => LIGHT.test(t));
      const isMover = !isLight && kind !== null && toks.some((t) => MOVER[kind].test(t));
      const isGlass = !isLight && !isMover && (mat.transparent || mat.opacity < 1 || /glass/i.test(mat.name));
      const col = mat.color ?? new THREE.Color(0xaaaaaa);
      let r = col.r,
        gg = col.g,
        b = col.b;
      if (isLight) r = gg = b = Math.max(0.12, Math.max(r, gg, b) - Math.min(r, gg, b)); // lens = bright, housing = dark, tinted by status
      const n = g.attributes.position.count;
      const ca = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        ca[k * 3] = r;
        ca[k * 3 + 1] = gg;
        ca[k * 3 + 2] = b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(ca, 3));
      for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal" && name !== "color") g.deleteAttribute(name);
      if (kind === "robot" && toks.some((t) => BASE.test(t))) {
        g.computeBoundingBox();
        baseBox.union(g.boundingBox!);
      }
      buckets[isLight ? "lt" : isMover ? "mv" : isGlass ? "gl" : "st"].push(g);
    });
    const merged: Partial<Record<"st" | "mv" | "lt" | "gl", THREE.BufferGeometry>> = {};
    let tris = 0;
    for (const k of ["st", "mv", "lt", "gl"] as const) {
      const list = buckets[k];
      if (!list.length) continue;
      const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) list.forEach((x) => x.dispose());
      if (!g) continue;
      tris += g.index!.count / 3;
      merged[k] = g;
    }
    // GLB origin = machine origin of the Blender layout: never recentre
    const pivot = new THREE.Vector3();
    if (merged.mv) {
      if (kind === "robot") {
        const src = baseBox.isEmpty() ? (merged.mv.computeBoundingBox(), merged.mv.boundingBox!) : baseBox;
        pivot.set((src.min.x + src.max.x) / 2, 0, (src.min.z + src.max.z) / 2);
      }
      merged.mv.translate(-pivot.x, 0, -pivot.z);
    }
    return { ...merged, pivot, tris, kind: merged.mv ? kind : null, used: 0 };
  }
  function disposeEntry(e: Entry) {
    e.st?.dispose();
    e.mv?.dispose();
    e.lt?.dispose();
    e.gl?.dispose();
  }
  function disposeGltf(root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => m.dispose());
    });
  }
  function emitProgress() {
    emit("progress", { loaded: everLoaded.size, total: N, busy: loading.size > 0 || queue.length > 0, failed: failed.size });
  }
  function pump() {
    while (loading.size < 2 && queue.length) {
      const i = queue.shift()!;
      const f = MACHINES[i].file;
      if (!want.has(i) || cache.has(f) || failed.has(f) || loading.has(i)) continue; // stale: camera moved away
      loading.add(i);
      const kind = KIND_OF_CAT[MACHINES[i].cat] ?? null;
      loader
        .loadAsync("/model-line/" + encodeURIComponent(f))
        .then((gltf) => {
          if (disposed) return disposeGltf(gltf.scene);
          const e = buildEntry(gltf.scene, kind);
          disposeGltf(gltf.scene);
          cache.set(f, e);
          cacheTris += e.tris;
          everLoaded.add(f);
        })
        .catch(() => {
          failed.add(f);
        })
        .finally(() => {
          loading.delete(i);
          if (disposed) return;
          lodDirty = true;
          if (sel === i) emitSelect();
          emitProgress();
          pump();
          invalidate();
        });
    }
    emitProgress();
  }
  // free GPU/CPU memory of models far behind us (LRU) once the cache is 2x the budget
  function evict() {
    const limit = Q[level()].budget * 2;
    if (cacheTris <= limit) return;
    const inUse = new Set([...shown.keys()].map((i) => MACHINES[i].file));
    const old = [...cache.entries()].filter(([f]) => !inUse.has(f)).sort((a, b) => a[1].used - b[1].used);
    for (const [f, e] of old) {
      if (cacheTris <= limit) break;
      disposeEntry(e);
      cache.delete(f);
      cacheTris -= e.tris;
    }
  }

  function show(i: number, e: Entry) {
    e.used = performance.now();
    if (shown.has(i)) return;
    const m = MACHINES[i];
    const group = new THREE.Group();
    // negative scale needs nothing here: three.js flips the face winding for a mirrored matrixWorld
    group.position.set(m.x, m.y, m.z);
    group.rotation.y = m.rotY;
    group.scale.set(m.sx, m.sy, m.sz);
    if (e.st) group.add(new THREE.Mesh(e.st, matStatic));
    if (e.gl) group.add(new THREE.Mesh(e.gl, matGlass));
    if (e.lt) group.add(new THREE.Mesh(e.lt, matLight[statusOfIdx[i]]));
    let mover: THREE.Mesh | undefined;
    if (e.mv) {
      mover = new THREE.Mesh(e.mv, matStatic);
      mover.position.copy(e.pivot);
      group.add(mover);
    }
    scene.add(group);
    shown.set(i, { group, mover, rest: e.pivot.clone() });
    writeProxy(i, true);
  }
  function hide(i: number) {
    const s = shown.get(i);
    if (!s) return;
    scene.remove(s.group);
    shown.delete(i);
    writeProxy(i, false);
  }

  /* ---------- quality ---------- */
  let quality: Quality = "AUTO";
  let autoLevel: Level = phone ? "LOW" : "MID";
  const qLabel = () => (quality === "AUTO" ? `AUTO · ${autoLevel}` : quality);
  const level = (): Level => (quality === "AUTO" ? autoLevel : quality);
  function applyQuality() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q[level()].dpr));
    resize();
    lodDirty = true;
    emit("quality", qLabel());
    invalidate();
  }

  /* ---------- LOD (only when the camera moved past a threshold) ---------- */
  let lodDirty = true;
  const lastLodPos = new THREE.Vector3(1e9, 0, 0);
  const lastLodTgt = new THREE.Vector3();
  function updateLod() {
    lodDirty = false;
    lastLodPos.copy(camera.position);
    lastLodTgt.copy(controls.target);
    const { range, budget } = Q[level()];
    const cp = camera.position;
    const tg = controls.target;
    // range is around what we look at (bay view puts the camera ~90 m away); zoomed far out = proxies only
    const near = cp.distanceTo(tg) < 180; // a bay view on a narrow phone sits ~150 m back; whole-plant view is farther
    const cand: number[] = [];
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(tg.x - wc[i].x, tg.z - wc[i].z);
      distOf[i] = d;
      if (i === sel || (near && d < range && !dimmed(i) && !failed.has(MACHINES[i].file))) cand.push(i);
    }
    cand.sort((a, b) => (a === sel ? -1 : b === sel ? 1 : distOf[a] - distOf[b]));
    const next = new Set<number>();
    let tris = 0;
    for (const i of cand) {
      const t = MACHINES[i].tris;
      if (tris + t > budget && i !== sel) continue;
      tris += t;
      next.add(i);
    }
    want = next;
    for (const i of [...shown.keys()]) if (!want.has(i)) hide(i);
    queue = [];
    let added = 0;
    for (const i of [...want].sort((a, b) => distOf[a] - distOf[b])) {
      const e = cache.get(MACHINES[i].file);
      if (e) {
        // max 6 new meshes per frame (GPU upload hitch) - the rest next frame
        if (shown.has(i) || added++ < 6) show(i, e);
        else lodDirty = true;
      } else if (!loading.has(i) && !failed.has(MACHINES[i].file)) queue.push(i);
    }
    queue.sort((a, b) => distOf[a] - distOf[b]);
    evict();
    pump();
    for (const lb of labels) {
      const d = Math.hypot(cp.x - lb.x, cp.z - lb.z);
      lb.sprite.material.opacity = clamp((d - 40) / 20, 0, 1);
      lb.sprite.visible = lb.sprite.material.opacity > 0.01;
    }
  }

  /* ---------- camera ---------- */
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;
  controls.minDistance = 6;
  controls.maxDistance = 600;
  controls.minPolarAngle = (15 * Math.PI) / 180;
  controls.maxPolarAngle = (80 * Math.PI) / 180;
  controls.listenToKeyEvents(canvas);
  let fly: Fly | null = null;
  let vw = 1;
  let vh = 1;
  let insetR = 0;
  let insetB = 0;
  const hfovTan = () => Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (vw / vh);
  const vfovTan = () => Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const fitDist = (w: number, d: number) => Math.max(w / 2 / hfovTan(), (d * Math.sin(EL)) / 2 / vfovTan()) * 1.12;
  const azimuth = () => Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  function flyTo(target: THREE.Vector3, dist: number, az = azimuth(), dur = 0.9) {
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(EL), Math.sin(EL), Math.cos(az) * Math.cos(EL));
    const p1 = target.clone().addScaledVector(dir, clamp(dist, controls.minDistance, controls.maxDistance));
    fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1: target.clone(), start: performance.now(), dur: (reduce ? 0.2 : dur) * 1000 };
    invalidate();
  }
  const defaultView = () => {
    // portrait screen (tablet / phone upright): turn 90° so the long plant runs top -> bottom
    // landscape: camera south (-Z) looking north = north up, west (+X) on the left
    const portrait = vh > vw;
    const az = portrait ? Math.PI / 2 : Math.PI;
    const d = portrait ? fitDist(PD - 6, PW + 10) : fitDist(PW + 10, PD - 6);
    return { target: new THREE.Vector3(CX, 0, CZ), dist: d, az };
  };
  function resetView(instant = false) {
    const v = defaultView();
    controls.maxDistance = Math.max(460, v.dist * 1.3);
    if (instant) {
      const dir = new THREE.Vector3(Math.sin(v.az) * Math.cos(EL), Math.sin(EL), Math.cos(v.az) * Math.cos(EL));
      controls.target.copy(v.target);
      camera.position.copy(v.target).addScaledVector(dir, v.dist);
      controls.update();
      invalidate();
    } else flyTo(v.target, v.dist, v.az);
  }
  function stepFly(now: number) {
    if (!fly) return false;
    const p = easeOutExpo(Math.max(0, (now - fly.start) / fly.dur)); // rAF time can be a hair before performance.now()
    camera.position.lerpVectors(fly.p0, fly.p1, p);
    controls.target.lerpVectors(fly.t0, fly.t1, p);
    if (p >= 1) fly = null;
    return true;
  }

  /* ---------- selection / animation ---------- */
  let sel = -1;
  let playAll = false;
  const playOne = new Set<number>();
  const idxOf = new Map(MACHINES.map((m, i) => [m.id, i]));
  function emitSelect() {
    if (sel < 0) return emit("select", null);
    const e = cache.get(MACHINES[sel].file);
    emit("select", { id: MACHINES[sel].id, motion: e ? !!(e.mv || e.lt) : failed.has(MACHINES[sel].file) ? false : null });
  }
  function setSel(i: number) {
    if (i === sel) return;
    sel = i;
    selBox.visible = ring.visible = i >= 0;
    if (i >= 0) {
      placeBox(selBox, i, 0.3);
      placeRing(i);
    }
    lodDirty = true;
    emitSelect();
    invalidate();
  }
  function animating() {
    if (!playAll && playOne.size === 0) return false;
    for (const i of shown.keys()) if (playAll || playOne.has(i)) return true;
    return false;
  }
  let wasAnimating = false;
  function animate(now: number) {
    const on = animating();
    if (!on && !wasAnimating) return false;
    const t = now / 1000;
    for (const [i, s] of shown) {
      if (!s.mover) continue;
      const kind = cache.get(MACHINES[i].file)?.kind;
      const run = on && (playAll || playOne.has(i));
      s.mover.position.copy(s.rest);
      s.mover.rotation.y = 0;
      if (!run) continue;
      const ph = phase[i];
      if (kind === "press") {
        const p = (t / 1.5 + ph / (Math.PI * 2)) % 1; // 40 SPM, 15% dwell at the top
        s.mover.position.y -= p < 0.15 ? 0 : 0.125 * (1 - Math.cos(((p - 0.15) / 0.85) * Math.PI * 2));
      } else if (kind === "robot") s.mover.rotation.y = THREE.MathUtils.degToRad(35) * Math.sin(t * Math.PI * 0.5 + ph);
      else if (kind === "cnc") s.mover.position.x += 0.08 * Math.sin(t * Math.PI * 0.8 + ph);
    }
    const k = on ? 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2.4)) : 1;
    for (const st of ["RUN", "IDLE", "STOP"] as const) matLight[st].color.setHex(STATUS_HEX[st]).multiplyScalar(st === "RUN" ? Math.max(k, 0.85) : k);
    wasAnimating = on;
    return on;
  }

  /* ---------- render loop (on demand) ---------- */
  let raf = 0;
  let disposed = false;
  let offscreen = false;
  let lost = false;
  let lastT = 0;
  let slow = 0;
  function invalidate() {
    if (raf || disposed || offscreen || lost || document.hidden) return;
    raf = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    raf = 0;
    if (disposed || offscreen || lost || document.hidden) return;
    const dt = now - lastT;
    lastT = now;
    let active = stepFly(now);
    if (controls.update()) active = true;
    controls.target.x = clamp(controls.target.x, PLANT.x0 - 20, PLANT.x1 + 20);
    controls.target.z = clamp(controls.target.z, PLANT.z0 - 30, PLANT.z1 + 10);
    const moveTol = Math.max(0.5, camera.position.distanceTo(controls.target) * 0.02);
    if (lodDirty || camera.position.distanceTo(lastLodPos) > moveTol || controls.target.distanceTo(lastLodTgt) > moveTol) updateLod();
    if (lodDirty) active = true; // more models waiting to be shown
    if (ringT >= 0) {
      const p = (now - ringT) / 300;
      ring.scale.setScalar(ring.userData.r * (1 + 0.08 * Math.sin(Math.min(p, 1) * Math.PI)));
      if (p >= 1) ringT = -1;
      else active = true;
    }
    if (animate(now)) active = true;
    renderer.render(scene, camera);
    // AUTO: 20 slow frames (> 24 ms) while moving -> drop to LOW
    if (dt < 100 && quality === "AUTO" && autoLevel !== "LOW") {
      slow = dt > 24 ? slow + 1 : Math.max(0, slow - 1);
      if (slow >= 20) {
        autoLevel = "LOW";
        slow = 0;
        applyQuality();
      }
    }
    // controls "change" inside this tick may already have queued one via invalidate(): never queue two
    if (active && !raf) raf = requestAnimationFrame(tick);
  }
  function resize() {
    const host = canvas.parentElement ?? canvas;
    vw = Math.max(1, host.clientWidth);
    vh = Math.max(1, host.clientHeight);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    if (insetR || insetB) camera.setViewOffset(vw, vh, insetR / 2, insetB / 2, vw, vh);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const fogFar = Math.max(520, defaultView().dist * 1.6);
    (scene.fog as THREE.Fog).far = fogFar;
    controls.maxDistance = Math.max(460, defaultView().dist * 1.3);
    invalidate();
  }

  /* ---------- picking ---------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function castFrom(cx: number, cy: number) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  // machine hit = ray vs machine bounding boxes (cheap: no triangle raycast on 2M-tri models)
  function pickMachine(): number {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < N; i++) {
      if (dimmed(i)) continue;
      if (ray.ray.intersectBox(wbox[i], hitPt)) {
        const dd = hitPt.distanceToSquared(ray.ray.origin);
        if (dd < bestD) {
          bestD = dd;
          best = i;
        }
      }
    }
    return best;
  }
  function pickBay(): Bay | undefined {
    if (!ray.ray.intersectPlane(ground, hitPt)) return;
    // bays overlap (F4.1 inside F4's edge): the smallest one under the pointer wins
    let best: Bay | undefined;
    for (const b of BAYS) {
      if (hitPt.x < b.x0 || hitPt.x > b.x1 || hitPt.z < b.z0 || hitPt.z > b.z1) continue;
      if (!best || (b.x1 - b.x0) * (b.z1 - b.z0) < (best.x1 - best.x0) * (best.z1 - best.z0)) best = b;
    }
    return best;
  }
  let hover = -1;
  let hoverRaf = 0;
  let hx = 0;
  let hy = 0;
  let down: { x: number; y: number } | null = null;
  function doHover() {
    hoverRaf = 0;
    if (disposed) return;
    castFrom(hx, hy);
    const i = pickMachine();
    if (i !== hover) {
      hover = i;
      hoverBox.visible = i >= 0;
      if (i >= 0) placeBox(hoverBox, i, 0.15);
      canvas.style.cursor = i >= 0 ? "pointer" : "";
      invalidate();
    }
    emit("hover", i >= 0 ? MACHINES[i].id : null, hx, hy);
  }
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
    fly = null;
  };
  const onMove = (e: PointerEvent) => {
    if (e.buttons || e.pointerType === "touch") return;
    hx = e.clientX;
    hy = e.clientY;
    if (!hoverRaf) hoverRaf = requestAnimationFrame(doHover);
  };
  const onUp = (e: PointerEvent) => {
    const d = down;
    down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 5) return; // a drag = orbit, never select
    castFrom(e.clientX, e.clientY);
    const i = pickMachine();
    if (i >= 0) return setSel(i);
    const b = pickBay();
    if (b) {
      focusBay(b.id);
      emit("bay", b.id);
    }
  };
  const onLeave = () => {
    if (hover >= 0) {
      hover = -1;
      hoverBox.visible = false;
      canvas.style.cursor = "";
      invalidate();
    }
    emit("hover", null, 0, 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "Home") return resetView();
    const f = e.code === "Equal" || e.code === "NumpadAdd" ? 0.8 : e.code === "Minus" || e.code === "NumpadSubtract" ? 1.25 : 0;
    if (!f) return;
    const off = camera.position.clone().sub(controls.target);
    const len = clamp(off.length() * f, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).addScaledVector(off.normalize(), len);
    invalidate();
  };
  function focusBay(id: string | null) {
    const b = id ? bayOf(id) : undefined;
    if (!b) return resetView();
    flyTo(new THREE.Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2), Math.max(25, fitDist(b.x1 - b.x0, b.z1 - b.z0)));
  }

  const onChange = () => invalidate();
  const onStart = () => {
    fly = null;
  };
  controls.addEventListener("change", onChange);
  controls.addEventListener("start", onStart);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("keydown", onKey);
  const onVis = () => invalidate();
  document.addEventListener("visibilitychange", onVis);
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    emit("context", true);
  };
  const onRestored = () => {
    lost = false;
    emit("context", false);
    invalidate();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas.parentElement ?? canvas);
  const io = new IntersectionObserver(([en]) => {
    offscreen = !en.isIntersecting;
    invalidate();
  });
  io.observe(canvas);

  resize();
  resetView(true);
  applyQuality();

  return {
    setQuality(q) {
      quality = q;
      if (q === "AUTO") autoLevel = phone ? "LOW" : "MID";
      slow = 0;
      applyQuality();
    },
    focusBay,
    focusMachine(id) {
      const i = idxOf.get(id);
      if (i === undefined) return;
      setSel(i);
      const c = wc[i];
      flyTo(new THREE.Vector3(c.x, Math.min(c.y, 2), c.z), Math.max(14, wsz[i].length() * 2.2), azimuth(), 0.6);
    },
    select(id) {
      setSel(id ? (idxOf.get(id) ?? -1) : -1);
    },
    setPlaying(on, id) {
      if (id === undefined) playAll = on;
      else {
        const i = idxOf.get(id);
        if (i === undefined) return;
        if (on) playOne.add(i);
        else playOne.delete(i);
      }
      invalidate();
    },
    setFilter(cats) {
      filter = new Set(cats);
      for (let i = 0; i < N; i++) writeColor(i);
      if (hover >= 0 && dimmed(hover)) onLeave();
      lodDirty = true;
      invalidate();
    },
    setInset(right, bottom) {
      if (right === insetR && bottom === insetB) return;
      insetR = right;
      insetB = bottom;
      resize();
    },
    resetView: () => resetView(),
    on(ev, fn) {
      let set = listeners.get(ev);
      if (!set) listeners.set(ev, (set = new Set()));
      set.add(fn);
      if (ev === "progress") emitProgress();
      if (ev === "quality") emit("quality", qLabel());
      return () => {
        set.delete(fn);
      };
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      controls.removeEventListener("change", onChange);
      controls.removeEventListener("start", onStart);
      controls.dispose();
      draco.dispose();
      for (const e of cache.values()) disposeEntry(e);
      cache.clear();
      slabMesh.dispose();
      proxy.dispose();
      shadow.dispose();
      for (const t of trash) t.dispose();
      renderer.dispose(); // no forceContextLoss: the same canvas is reused on remount (StrictMode / ลองใหม่)
      listeners.clear();
    },
  };
}
