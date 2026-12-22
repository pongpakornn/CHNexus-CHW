// 🏭 MODEL LINE engine: raw three.js (no React), same pattern as cims/layout-3d/engine.ts
//   Far = 1 InstancedMesh of proxy blocks (all machines, 1 draw call) · near = real GLB (Draco, lazy) merged to <= 4 meshes / machine
//   Render on demand only: camera move, fly-to, playing animation, hover, finished load · tab hidden / canvas off-screen = no RAF
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAYS, MACHINES, PLANT, type Bay, type Machine } from "./catalog";
import { lampOf } from "@/lib/oee";
import { armGeometry, createPlay, cutPress, makeArm, poseArm, type Actor, type ArmGeo } from "./playLines";
import { HIT } from "./robotLine";
import { createBoxes } from "./playBoxes";
import { idle, newJoints, onArm, type Part as RigPart } from "./robotRig";
import { cycleOf, hitsAt, inStroke, phaseAt, strokeAt, untilHit, untilStroke, type Cycle } from "./pressSim";
import { BASE_ID, type Drag, type Dress, dressOf, FLOOR_LIMIT, FLOOR_OPT, floorSpec, floorStrips, holeRects, PROP_ID, propOfMade, PROPS, type Rules, SCALE_LIMIT, structSpec, TINTS } from "./plantLayout";
import { meshOf, mezzanine, stairs } from "./structures";
import { innerPick } from "./snapping";
import { groupByProp, type Range } from "./propGeo";
import { carry, type Pose } from "./stacking";
import { bandTris, dragShape, type Handle, innerTris, inset, type ShapeMode, snapDeg, topEdge } from "./handles";
import { edgeAt, inShape, outline, type Shape, shapeBox, shapeCentre, shapeOfBox, shapeSize } from "./shape";
import { EQUIPMENT, flowParts, type Box, type EngineFlow, type EnginePoint, type EngineZone, inArea, normBox, type Piece, subKey, type XZ, zoneParts, zoneUnder } from "./zoneModel";
import FIXES from "./fixes.json";

const DROP: Record<string, string[]> = FIXES.dropNodes;

export type Quality = "AUTO" | "HIGH" | "LOW";
export type Status = "RUN" | "IDLE" | "STOP";
export type SelectInfo = { id: string; motion: boolean | null } | null; // motion null = model not loaded yet
export type Progress = { loaded: number; total: number; busy: boolean; failed: number };
/** live state of one machine (OEE page) · color = state / stop reason · text = OEE % ("-" = no data) · ink = its readable colour */
export type LiveItem = { id: string; state: "RUN" | "STOP" | "IDLE" | "OFF"; color: string; text: string; ink: string } & PressData;
/** production of the running W/O · ct = seconds per STROKE (Machine Products CT), cav = pieces per stroke · count = last real figure (null = unknown) · fis = count is live, piece by piece · quiet = one OEE record drives several machines: only the last floats "+PCS" */
type PressData = { job: string; ct: number; cav: number; count: number | null; target: number | null; fis: boolean; quiet?: boolean };
type Events = {
  select: (s: SelectInfo) => void;
  hover: (id: string | null, x: number, y: number) => void;
  bay: (id: string | null) => void; // isolated area changed: factory id, zone id or null = whole plant
  progress: (p: Progress) => void;
  quality: (label: string) => void;
  context: (lost: boolean) => void;
  zone: (id: string, sub?: string) => void; // label of a setZones zone clicked: with a listener the page decides, without one it is isolated like any zone · sub = it was the label of this sub zone (an id for focusBay)
  mark: (i: number) => void; // pin i of setMarks clicked
  move: (id: string, x: number, z: number, at?: Pose) => void; // setEdit: machine dropped, x / z = its centre · at = where setSettle let it stand
  turn: (id: string, rotY: number) => void; // setEdit: machine turned by its knob, degrees
  also: (id: string) => void; // setEdit: another item tapped with Shift (or setMulti) while one is selected: the page adds it to / takes it out of the selection
  scale: (id: string, k: number) => void; // setEdit: an item with `scale` pulled by its corner handle, k = its new scale (0.25..4)
  size: (id: string, w: number, d: number) => void; // setEdit: a floor frame / line pulled by a size handle, metres (a line: d = its paint)
  shape: (key: string, shape: Shape, done: boolean) => void; // setShapeEdit: the area while it is dragged (once per frame) · done = let go (or taken back)
  area: (key: string | null) => void; // tap on an area / sub zone of the `always` zone or on its label, no pick tool on · null = beside all of them
};
/** a tap while setPick("point") is on · on a machine / pin: x, z = its own spot */
export type PickHit = { x: number; z: number; machineId?: string; point?: number };
/** a tap while setPick("surface") is on: the visible surface under the pointer (ground, roof, machine), y 0..60 */
export type SurfaceHit = { x: number; y: number; z: number };
/** an HTML pin of the page (absolute, left / top 0): its origin is kept on x, y, z · pill = its box, raised by --lift (px) when it would cover another one, data-mini (picture only) when that is not enough */
export type HtmlPin = SurfaceHit & { el: HTMLElement; pill: HTMLElement };
/** parts with their own on/off button: dividing walls + doors · columns + tags · rooms, offices, canteen · cranes + their rails · sheets of the canopies (STORE-WIP, STORE-OUTS) */
export type Part = "walls" | "columns" | "buildings" | "cranes" | "canopy";
/** names and hover frames of the zones / of their sub zones */
export type ZonePart = "zones" | "subs";
/** the one area with handles · key = EngineZone.keys / subs[].key */
export type ShapeEdit = { key: string; shape: Shape; mode: ShapeMode; color: string };
export type Engine = {
  setQuality: (q: Quality) => void;
  focusBay: (id: string | null, isolate?: boolean) => void; // isolate false = only fly there · factory id (BAYS), zone id (setZones) or sub zone id (subKey): fly there and show only that area · null = whole plant
  focusMachine: (id: string, isolate?: boolean) => void; // isolate = also show only its factory
  setLive: (list: LiveItem[] | null, stale?: boolean) => void; // real states (live page) · stale = nothing moves, badges grey
  select: (id: string | null) => void;
  setPlaying: (all: boolean, ids: string[]) => void; // playState.ts: all = everything plays (near machines, conveyor), ids = the machines that do the opposite
  lineOf: (id: string) => string[]; // every machine of its robot / coil line, itself included
  setFilter: (cats: string[]) => void; // [] = all
  setInset: (right: number, bottom: number) => void; // HUD panel covers this many px -> keep the focus point visible
  setShow: (part: Part | ZonePart, on: boolean) => void; // zones / subs: the `always` zone is never hidden
  setTapZones: (on: boolean) => void; // a press on the floor shows only the zone there (no zone = the factory, as without it)
  resetView: (instant?: boolean) => void;
  setZones: (zones: EngineZone[] | null) => void; // zones of the MODEL LINE master: label (sub zones too) + focus + isolate · frame + tint only under the pointer (touch: on the isolated zone) or with always · null = none
  setPick: {
    (mode: "area", cb: (b: Box) => void): void; // drag on the floor = a box; the camera only moves with two fingers / right button / wheel
    (mode: "line", cb: (a: XZ, b: XZ | null, done: boolean, free: boolean) => void): void; // drag on the floor = a straight run from a to b: called on every move, then once with done (b null = given up) · free = Shift is held · the page draws it (setGhost)
    (mode: "point", cb: (p: PickHit) => void): void; // tap; a drag still moves the camera
    (mode: "surface", cb: (p: SurfaceHit) => void): void; // tap; a drag still moves the camera
    (mode: null): void;
  };
  lockAngle: () => void; // for good: drag = pan, no rotation, every fly keeps the same angle, machines are not hovered / selected
  setMachines: (list: Machine[], props?: Machine[]) => void; // layout changed: moves, adds and removes only what differs · props = those of a draft, they can be picked then; none = the saved ones, not to be picked
  setEdit: (on: boolean) => void; // layout mode: tap = select (no fly), the SELECTED machine moves by its body or its gizmo (pad, X / Z arrows, turn knob), any other drag = camera
  setShapeEdit: (e: ShapeEdit | null) => void; // handles on one area of the `always` zone, see the events shape + area · the same key during a drag keeps what the hand holds
  setFloorOnly: (on: boolean) => void; // only the floor and its paint are drawn and picked: machines, props, walls ... are hidden (nothing is rebuilt)
  setFixed: (ids: ReadonlySet<string>) => void; // setEdit: locked items - selected like any other, but no gizmo and no drag
  setMulti: (on: boolean) => void; // setEdit: every tap on another item means "also" (touch screens have no Shift)
  snapshot: (file: string, size?: number) => Promise<Blob | null>; // PNG picture of a model (Machine.file) from the corner, clear background · null = it has no model
  setSettle: (fn: ((id: string) => Drag | null) | null) => void; // setEdit: asked once when a machine is taken in the hand: what moves with it and where it may stand
  spotAt: (cx: number, cy: number) => { x: number; z: number; y?: number; over?: string; top?: number } | null; // plant under a point of the screen, over = the item there (y = where it was hit, top = its level surface there: stacking Aim) · null = something else is there (panel, button)
  setGhost: (group: Machine[] | null, from?: Pose) => void; // pale copies of what is dragged in from the page, hidden until ghostAt · from = pose of the first one
  ghostAt: (at: Pose | null) => void;
  viewCentre: () => { x: number; z: number }; // floor spot in the middle of the free view
  viewRight: () => { x: number; z: number }; // plant axis that points to the right of the screen now
  setPins: (host: HTMLElement, pins: HtmlPin[]) => void; // host gets "is-far" when the camera is far away (small pins)
  focusBox: (b: Box) => void; // whole plant shown, camera framed on that box
  focusSpot: (x: number, z: number) => void; // whole plant shown, camera over that spot
  setVehicle: (file: string | null) => void; // one free model (TP-MAN route PLAY) from public/model-line, hidden until moveVehicle · null = removed
  moveVehicle: (x: number, z: number, yaw: number) => void; // yaw = radians around Y, 0 = the model's +Z points to +Z
  setMarks: (m: { in: string[]; other: string[]; points: EnginePoint[] } | null) => void; // machines of the zone / of another zone, pins
  setFlows: (flows: EngineFlow[], play?: boolean) => void; // draws itself once along the path · play false = there at once (editing)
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
  EQUIPMENT: "#8d8468",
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
type Entry = { arm?: ArmGeo; la?: THREE.BufferGeometry; mx?: THREE.BufferGeometry; pin?: THREE.BufferGeometry; st?: THREE.BufferGeometry; mv?: THREE.BufferGeometry; lt?: THREE.BufferGeometry; gl?: THREE.BufferGeometry; pivot: THREE.Vector3; tris: number; kind: Kind; used: number };
type Shown = { play: Actor; group: THREE.Group; mover?: THREE.Mesh; light?: THREE.Mesh; rest: THREE.Vector3; kind: Kind; k: number }; // k = 0 at rest .. 1 full stroke
type Fly = { t0: THREE.Vector3; t1: THREE.Vector3; a0: number; a1: number; e0: number; e1: number; d0: number; d1: number; start: number; dur: number };

const KIND_OF_CAT: Record<string, Kind> = { PRESS: "press", ROBOT: "robot", MACHINING: "cnc", "DRILL / TAP": "cnc", EDM: "cnc", GRINDER: "cnc", "TUBE BENDER": "cnc" };
// node name tokens after the model prefix ("KSRP200_Slide_steel" -> Slide, steel); suffix .001 stripped
const MOVER: Record<Exclude<Kind, null>, RegExp> = {
  press: /^([Ss]lide(?!Gib).*|Ram.*|DieUp|BalRod|Plunger.*)$/,
  robot: /^(Arm|Arms|ArmBody|ArmCaps|Wrist|Effector|Forearm|Elbow|Shoulder|Slab(?!Base|Beacon).+|Disc.+|J\d.*)$/,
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
const LIVE_GREY = "#94a3b8"; // live mode: machine without data / delayed data
const nf0 = new Intl.NumberFormat("en-US");
const STROKE_FLOAT_HOLD = 30000; // ms: real count after strokes showed "+pcs" adds no big "+N" on top (FiSMaC polls every ~20-25 s)
const FAR = 1e5; // clipping planes out of the way (no isolation)
const FOV = 35;
const EL = (48 * Math.PI) / 180; // overview / bay pitch
// lockAngle pages: one tilted angle (measured from the picture the users chose) · whole site = canteen and office too
const LOCK_EL = (37.3 * Math.PI) / 180;
const LOCK_TURN = (19.5 * Math.PI) / 180;
const SITE = { x0: -72, x1: PLANT.x1 + 4, z0: -81, z1: PLANT.z1 + 8 };
const easeOutExpo = (p: number) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// free slot of the machine arrays
const VOID: Machine = { id: "", file: "", name: "", model: "", cat: "", ton: 0, factory: null, bay: "", placeholder: false, x: 0, y: 0, z: 0, rotY: 0, sx: 1, sy: 1, sz: 1, b: [0, 0, 0, 0, 0, 0], w: 0, d: 0, h: 0, tris: 0 };
const SPARE = 600; // machines / equipment that can be added (plantLayout.ts MAX_ADDED + room for replaced slots)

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
  // FLOOR ONLY (setFloorOnly): what stands on the floor hangs under plantRoot or lies on layer 1 (meshes whose `visible` is already in use), the camera just stops looking at them
  const PLANT_L = 1;
  camera.layers.enable(PLANT_L);
  const plantRoot = new THREE.Group();
  scene.add(plantRoot);
  const isPaint = (f: string) => f.startsWith("/~floor/");
  /** floor paint and flat marks on the floor (a STOP mark): they stay in FLOOR ONLY */
  const flatOf = (i: number) => isPaint(M[i].file) || (!!M[i].file && lbox[i].max.y - lbox[i].min.y < 0.05);
  let floorOnly = false;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8bec7, 0.9 * Math.PI));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.1 * Math.PI);
  sun.position.set(-120, 200, 80);
  scene.add(sun);

  /* ---------- floor, bays, labels ---------- */
  // plant axes: +X = true west, +Z = true north (Blender export); camera north of the plant looking south = FACTORY 1 on the left (นนท์ 2026-12-16)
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
  const FW = PW + 1200; // edges stay off-screen or in the haze
  const FD = 1300;
  gridTex.repeat.set(FW / 8, FD / 8); // 8 cells per tile = 1 m grid
  // outdoor ground only: the building shell (floor, lanes, walls...) loads on top of it after first paint
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(FW, FD).rotateX(-Math.PI / 2)), keep(new THREE.MeshLambertMaterial({ map: gridTex })));
  floor.position.set(CX, -0.25, CZ);
  floor.matrixAutoUpdate = false;
  floor.updateMatrix();
  scene.add(floor);

  /* ---------- labels: DOM overlay (crisp text), placed on render, greedy no-overlap, fade by distance ---------- */
  // kind 0 = factory (wins collisions, fades out when close) · 1 = zone (shows in overview and inside a factory) · 2 = live machine badge
  // array order = collision priority: factory > badge > zone · on = belongs to the isolated area
  // click on a label = fly there; the press is handed to the canvas so a drag that starts on a label still orbits
  type Label = { el: HTMLDivElement; id: string; p: THREE.Vector3; kind: 0 | 1 | 2; on: boolean; w: number; h: number; x: number; y: number; a: number; shown: number; off: number; offT: number };
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true"); // keyboard / screen reader path = the FACTORY chips + zone search
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5;contain:strict";
  (canvas.parentElement ?? document.body).insertBefore(layer, canvas.nextSibling);
  const labels: Label[] = [];
  const labelOf = new Map<Element, Label>();
  const addLabel = (id: string, text: string, x: number, z: number, kind: 0 | 1 | 2) => {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText =
      "position:absolute;left:0;top:0;white-space:nowrap;border-radius:999px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;opacity:0;visibility:hidden;will-change:transform,opacity;pointer-events:auto;cursor:pointer;touch-action:none;user-select:none;" +
      (kind === 0 ? "font-size:12px;padding:3px 10px;background:rgba(26,28,30,.82);color:#fff" : kind === 2 ? "font-size:11px;padding:2px 9px;background:#fff;color:#1a1c1e;border:1px solid rgba(26,28,30,.16);box-shadow:0 2px 6px -2px rgba(20,20,40,.35)" : "font-size:10.5px;padding:2px 8px;background:rgba(255,255,255,.9);color:#1a1c1e;border:1px solid rgba(26,28,30,.12)");
    layer.appendChild(el);
    const lb: Label = { el, id, p: new THREE.Vector3(x, kind === 0 ? 0 : 0.5, z), kind, on: true, w: 0, h: 0, x: -1e4, y: -1e4, a: 0, shown: -1, off: 0, offT: 0 };
    labels.push(lb);
    labelOf.set(el, lb);
    return lb;
  };
  // one label per factory on one line outside the south wall (far side, z -63: clear of the legend); F10 (north block) below its own edge;
  // sub-bays (F4.1 / F7.1) and OFFICE at their centre
  for (const b of BAYS) addLabel(b.id, b.name, (b.x0 + b.x1) / 2, b.id.includes(".") || b.id === "OFFICE" ? (b.z0 + b.z1) / 2 : b.z0 < -40 ? -63 : b.z0 - 2, 0);
  // sizes: one read pass after the web font is in (no layout reads inside the write loop), again if fonts change
  let measured = false;
  function measureLabels() {
    if (disposed) return;
    for (const lb of labels) {
      lb.w = lb.el.offsetWidth;
      lb.h = lb.el.offsetHeight;
    }
    measured = true;
    invalidate();
  }
  document.fonts?.ready.then(measureLabels, measureLabels);
  document.fonts?.addEventListener?.("loadingdone", measureLabels);
  let boxes = new Float32Array((labels.length + MACHINES.length + SPARE) * 4); // room for every possible badge
  const lv = new THREE.Vector3();
  // returns true while a label is still fading (keeps the frame loop alive)
  function placeLabels() {
    if (!measured) return false;
    if (boxes.length < labels.length * 4) boxes = new Float32Array(labels.length * 8); // zones / pins added later
    layoutBadges();
    let nb = 0;
    let moving = false;
    for (const lb of labels) {
      const d = camera.position.distanceTo(lb.p);
      let t = !lb.on ? 0 : lb.kind === 2 ? (floorOnly || dimmed(idxOf.get(lb.id)!) ? 0 : 1) : lb.kind === 0 ? clamp((d - 45) / 25, 0, 1) : clamp((d - 8) / 10, 0, 1) * clamp((520 - d) / 120, 0, 1);
      const base = t;
      let x = lb.x;
      let y = lb.y;
      if (t >= 0.05) {
        lv.copy(lb.p).project(camera);
        if (lv.z > 1 || lv.x < -1.1 || lv.x > 1.1 || lv.y < -1.1 || lv.y > 1.1) t = 0;
        else {
          x = (lv.x * 0.5 + 0.5) * vw;
          y = (-lv.y * 0.5 + 0.5) * vh;
          const x0 = x - lb.w / 2 - 3;
          const x1 = x + lb.w / 2 + 3;
          let y0 = 0;
          let y1 = 0;
          // a machine badge / sub zone name steps down / up to a free spot before it hides (its last spot first: no flip-flop while orbiting)
          const step = lb.h + 5;
          for (let n = 0; n < (lb.kind === 2 || subOf.has(lb.id) ? 4 : 1); n++) {
            const o = n === 0 ? lb.offT : n === 1 ? 0 : n === 2 ? step : -step;
            y0 = y + o - lb.h / 2 - 2;
            y1 = y + o + lb.h / 2 + 2;
            let hit = false;
            for (let k = 0; k < nb && !hit; k += 4) hit = x0 < boxes[k + 2] && x1 > boxes[k] && y0 < boxes[k + 3] && y1 > boxes[k + 1];
            t = hit ? 0 : 1;
            if (!hit) {
              lb.offT = o;
              break;
            }
          }
          if (t) t = base;
          if (lb.a === 0) lb.off = lb.offT; // hidden: appear at the spot, no slide
          lb.off += (lb.offT - lb.off) * (reduce ? 1 : 0.2);
          if (Math.abs(lb.offT - lb.off) < 0.3) lb.off = lb.offT;
          else moving = true;
          y += lb.off;
          if (t > 0) {
            boxes[nb++] = x0;
            boxes[nb++] = y0;
            boxes[nb++] = x1;
            boxes[nb++] = y1;
          }
        }
      } else t = 0;
      // ease toward the target instead of popping (about 150 ms)
      lb.a += (t - lb.a) * (reduce ? 1 : 0.25);
      if (Math.abs(t - lb.a) < 0.02) lb.a = t;
      else moving = true;
      const a = Math.round(lb.a * 20) / 20;
      if (a !== lb.shown) {
        lb.el.style.opacity = String(a);
        lb.el.style.visibility = a > 0 ? "visible" : "hidden";
        lb.shown = a;
      }
      if (a > 0 && (Math.abs(x - lb.x) > 0.3 || Math.abs(y - lb.y) > 0.3)) {
        lb.el.style.transform = `translate3d(${(x - lb.w / 2).toFixed(1)}px,${(y - lb.h / 2).toFixed(1)}px,0)`;
        lb.x = x;
        lb.y = y;
      }
    }
    return moving;
  }
  // pins of the page: real links / buttons owned by React, only their transform / visibility is written here
  type PinAt = { el: HTMLElement; pill: HTMLElement; p: THREE.Vector3; x: number; y: number; on: boolean; rank: number; w: number; h: number; gap: number; lift: number; dx: number; mini: boolean };
  let pinHost: HTMLElement | null = null;
  let htmlPins: PinAt[] = [];
  let pinsFar = false;
  function setPins(host: HTMLElement, list: HtmlPin[]) {
    pinHost = host;
    host.classList.toggle("is-far", pinsFar);
    htmlPins = list.map((q) => ({ el: q.el, pill: q.pill, p: new THREE.Vector3(q.x, q.y, q.z), x: NaN, y: NaN, on: q.el.style.visibility === "visible", rank: NaN, w: 0, h: 0, gap: 0, lift: parseFloat(q.el.style.getPropertyValue("--lift")) || 0, dx: parseFloat(q.el.style.getPropertyValue("--dx")) || 0, mini: q.el.hasAttribute("data-mini") })); // a pin already there stays: no blink, keeps its focus
    measurePins();
  }
  // one read pass: new pins, other pin size, web font in (full size: data-mini comes back with the next placePins)
  function measurePins() {
    for (const q of htmlPins) if (q.mini) q.el.toggleAttribute("data-mini", (q.mini = false));
    for (const q of htmlPins) {
      q.w = q.pill.offsetWidth;
      q.h = q.pill.offsetHeight;
      q.gap = ((q.pill.offsetParent as HTMLElement | null)?.offsetHeight ?? q.h) - q.h;
    }
    invalidate();
  }
  document.fonts?.addEventListener?.("loadingdone", measurePins);
  function placePins() {
    if (!pinHost || !htmlPins.length) return;
    const d = camera.position.distanceTo(controls.target);
    const far = d > (pinsFar ? 165 : 185);
    if (far !== pinsFar) {
      pinHost.classList.toggle("is-far", (pinsFar = far));
      measurePins();
    }
    const dpr = renderer.getPixelRatio();
    const az = azimuth();
    let sort = false;
    for (const q of htmlPins) {
      lv.copy(q.p).project(camera);
      // whole device pixels: the text stays sharp
      const x = Math.round((lv.x * 0.5 + 0.5) * vw * dpr) / dpr;
      const y = Math.round((-lv.y * 0.5 + 0.5) * vh * dpr) / dpr;
      const inside = !region || (q.p.x >= region.x0 && q.p.x <= region.x1 && q.p.z >= region.z0 && q.p.z <= region.z1);
      const on = inside && lv.z < 1 && x > -140 && x < vw + 140 && y > 0 && y < vh + 80;
      if (on && (x !== q.x || y !== q.y)) {
        q.el.style.transform = `translate3d(${x}px,${y}px,0)`;
        q.x = x;
        q.y = y;
      }
      if (on !== q.on) q.el.style.visibility = (q.on = on) ? "visible" : "hidden";
      const rank = 1000 + Math.round(q.p.x * Math.sin(az) + q.p.z * Math.cos(az)); // nearer pin on top, constant while the angle is
      if (rank !== q.rank) {
        q.el.style.zIndex = String((q.rank = rank));
        sort = true;
      }
    }
    if (sort) htmlPins.sort((a, b) => b.rank - a.rank);
    // nearest first keeps its place, the ones behind step up over it (longer tail); back down only with room to spare: no flip-flop
    const placed: number[][] = [];
    const steps = vw > vh ? 3 : 2; // upright screen: the pins stand above each other, long tails would cross their names
    for (const q of htmlPins) {
      if (!q.on) continue;
      // a name that would leave the screen (phone: run under the buttons on the right) slides along its tail
      const shift = (w: number) => clamp(Math.max(0, 6 - (q.x - w / 2)) || Math.min(0, vw - (phone ? 52 : 6) - (q.x + w / 2)), 24 - w / 2, w / 2 - 24);
      const at = (lift: number, w = q.w) => {
        const x = q.x + (w === q.w ? shift(w) : 0);
        return [x - w / 2, q.y - q.gap - q.h - lift, x + w / 2, q.y - q.gap - lift];
      };
      let lift = 0;
      let mini = true;
      for (let k = 0; k < steps; k++) {
        const to = k * (q.h + 4);
        const m = q.mini || to < q.lift ? 6 : 2;
        const b = at(to);
        if (placed.some((o) => b[0] - m < o[2] && b[2] + m > o[0] && b[1] - m < o[3] && b[3] + m > o[1])) continue;
        lift = to;
        mini = false;
        break;
      }
      placed.push(at(lift, mini ? q.h : q.w));
      if (mini !== q.mini) q.el.toggleAttribute("data-mini", (q.mini = mini));
      if (lift !== q.lift) q.el.style.setProperty("--lift", String((q.lift = lift)));
      const dx = mini ? 0 : Math.round(shift(q.w));
      if (dx !== q.dx) q.el.style.setProperty("--dx", String((q.dx = dx)));
    }
  }
  let labelDown: Label | null = null;
  const onLabelDown = (e: PointerEvent) => {
    const lb = labelOf.get(e.target as Element);
    if (!lb) return;
    e.preventDefault();
    labelDown = lb;
    // hand the press to the canvas: OrbitControls captures the pointer, so a drag orbits and the release reaches onUp
    canvas.dispatchEvent(new PointerEvent("pointerdown", e));
  };
  layer.addEventListener("pointerdown", onLabelDown);
  // the pointer on the label of a zone = on the zone (the canvas got its leave just before)
  layer.addEventListener("pointerover", (e) => {
    const lb = labelOf.get(e.target as Element);
    if (e.pointerType === "touch" || !lb || !dbSpots.has(lb.id)) return;
    touch = false;
    const sub = subOf.get(lb.id);
    setHot(sub ? { id: sub.z.id, sub: sub.k } : { id: lb.id, sub: -1 });
  });
  layer.addEventListener("pointerout", (e) => e.pointerType !== "touch" && setHot(null));

  /* ---------- main-thread work queue: loaded models go to the scene in idle slices (<= 4 ms), never during a drag / fly ---------- */
  const jobs: (() => void)[] = [];
  let jobT = 0;
  let dragging = false;
  function runJobs(dl?: IdleDeadline) {
    jobT = 0;
    if (disposed) return;
    if (!dragging && !fly) {
      const t0 = performance.now();
      while (jobs.length && performance.now() - t0 < 4 && (!dl || dl.didTimeout || dl.timeRemaining() > 1)) jobs.shift()!();
    }
    if (jobs.length) schedJobs();
  }
  function schedJobs() {
    if (jobT || disposed) return;
    jobT = window.requestIdleCallback ? window.requestIdleCallback(runJobs, { timeout: 400 }) : window.setTimeout(runJobs, 40);
  }
  const later = (job: () => void) => {
    jobs.push(job);
    schedJobs();
  };
  const inflight = new Set<string>(); // detail GLBs loading or waiting for their bake slice

  /* ---------- building shell (friend's Blender model, baked + Draco): one mesh per part, static ---------- */
  // isolation box = 4 clipping planes shared by the shell materials only; always attached (far away = off), so shaders never recompile
  const clip = [new THREE.Plane(new THREE.Vector3(1, 0, 0), FAR), new THREE.Plane(new THREE.Vector3(-1, 0, 0), FAR), new THREE.Plane(new THREE.Vector3(0, 0, 1), FAR), new THREE.Plane(new THREE.Vector3(0, 0, -1), FAR)];
  renderer.localClippingEnabled = true;
  // a zone of several / slanted areas: the box is its frame, this mask cuts the rest away (dissolves in 25 cm squares while the camera flies)
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskCanvas.height = 1024; // fixed: a texture on the GPU cannot change its size
  const maskTex = keep(new THREE.CanvasTexture(maskCanvas));
  maskTex.flipY = false;
  maskTex.generateMipmaps = false;
  maskTex.minFilter = THREE.LinearFilter;
  const mask = { uMask: { value: maskTex }, uMaskBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uMaskOn: { value: 0 } };
  let masked = false;
  const cut = <T extends THREE.Material>(m: T): T => {
    m.onBeforeCompile = cutShader;
    return m;
  };
  function cutShader(s: THREE.WebGLProgramParametersWithUniforms) {
    Object.assign(s.uniforms, mask);
    s.vertexShader = `varying vec2 vFloor;\n${s.vertexShader}`.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vec4 fp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fp = instanceMatrix * fp;
      #endif
      vFloor = (modelMatrix * fp).xz;`,
    );
    s.fragmentShader = `varying vec2 vFloor; uniform sampler2D uMask; uniform vec4 uMaskBox; uniform float uMaskOn;\n${s.fragmentShader}`.replace(
      "#include <clipping_planes_fragment>",
      `#include <clipping_planes_fragment>
      if (uMaskOn > 0.0 && texture2D(uMask, (vFloor - uMaskBox.xy) * uMaskBox.zw).r < 0.5 && fract(sin(dot(floor(vFloor * 4.0), vec2(12.9898, 78.233))) * 43758.5453) < uMaskOn) discard;`,
    );
  }
  const shellMat = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip })));
  // painted lanes / floor text sit a hair above the floor: polygon offset instead of z-fighting
  const paintMat = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  // floor texts lie on the painted centre lane: their own, stronger offset or the two fight ("mixed" letters)
  const textMat = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 })));
  const shellGlass = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, transparent: true, opacity: 0.35, depthWrite: false })));
  const shellGeos: THREE.BufferGeometry[] = [];
  const shellNode: Record<string, THREE.Mesh[]> = {};
  const showPart: Record<Part, boolean> = { walls: true, columns: true, buildings: true, cranes: true, canopy: true };
  const BUILDING_AREAS = new Set(["site_walls", "site_Office", "site_Shared", "site_Canteen"]);
  let tagsNear = false;
  // a live machine in focus: the crane above it must not cover the stroke (back as soon as the focus is gone)
  const cranesOn = () => showPart.cranes && !(liveOn && sel >= 0);
  // a machine in focus: the camera comes in from the aisle side, the office building there must not stand in front of it
  const buildingsOn = () => showPart.buildings && sel < 0;
  function applyShellVis() {
    // WALLS / BUILDINGS buttons are separate (นนท์ 2026-12-16)
    for (const n of ["walls", "doors"]) for (const m of shellNode[n] ?? []) m.visible = showPart.walls;
    for (const m of shellNode.buildings ?? []) m.visible = buildingsOn();
    for (const m of shellNode.beams ?? []) m.visible = cranesOn(); // crane rails
    for (const m of shellNode.column_tags ?? []) m.visible = showPart.columns && tagsNear && level() !== "LOW";
    for (const m of shellNode.columns ?? []) m.visible = showPart.columns;
    startNearAreas(); // quality raised from LOW
    applyAreaLod();
  }
  let shellStarted = false;
  function loadShell() {
    if (shellStarted) return;
    shellStarted = true;
    loader
      .loadAsync("/model-line/shell/factory.glb")
      .then((gltf) =>
        later(() => {
          // baked at build time (model-line-lod.mjs): one node per part, world positions, vertex colours
          try {
            if (disposed) return;
            for (const top of gltf.scene.children) {
              const list: THREE.Mesh[] = [];
              const paint = top.name === "floor_lanes" || top.name === "floor_labels";
              top.traverse((o) => {
                const src = o as THREE.Mesh;
                if (!src.isMesh) return;
                const glass = (src.material as THREE.Material).transparent;
                const m = new THREE.Mesh(src.geometry, glass ? shellGlass : top.name === "floor_labels" ? textMat : paint ? paintMat : shellMat);
                m.matrixAutoUpdate = false;
                m.renderOrder = glass ? 3 : 0;
                if (!/^floor(_lanes|_labels)?$/.test(top.name)) m.layers.set(PLANT_L);
                shellGeos.push(src.geometry);
                list.push(m);
                scene.add(m);
              });
              shellNode[top.name] = list;
            }
            applyShellVis();
          } finally {
            disposeGltf(gltf.scene); // materials only: shellGeos are kept
            invalidate();
          }
        }),
      )
      .catch(() => {}); // shell missing = machines on the plain ground, still usable
    loadAreas("far").then(() => {
      farAreas = true;
      startNearAreas();
      later(remakeProps); // after the jobs that add the areas
    });
  }

  /* ---------- rest of the site: cranes, racks, STM / ED lines, office, canteen, roads (extras.glb + site.glb) ---------- */
  // every area has a light far copy; the 2 cm copy takes over only close to the camera, so the overview stays cheap
  const areaMat = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, flatShading: true, side: THREE.DoubleSide })));
  const boxMat = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, flatShading: true }))); // boxes of the conveyor: cut like their area
  const areaPaint = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 })));
  const areaGlass = keep(cut(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: clip, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.35, depthWrite: false })));
  // sheets of the canopies: fade with the CANOPY button · always "transparent", a switch would compile a shader in the middle of the fade
  const CANOPY = "area_canopy_";
  const canopyMats = [areaMat, areaGlass].map((m) => {
    const c = keep(cut(m.clone()));
    return Object.assign(c, { clippingPlanes: clip, transparent: true, forceSinglePass: true }); // clone() copies the planes: they would stand still
  });
  let canopyOp = 1;
  function stepCanopy(dt: number) {
    const to = showPart.canopy ? 1 : 0;
    if (canopyOp === to) return false;
    canopyOp = reduce ? to : clamp(canopyOp + ((to ? 1 : -1) * Math.min(dt, 34)) / 250, 0, 1); // dt is long after a rest
    canopyMats[0].opacity = canopyOp;
    canopyMats[1].opacity = areaGlass.opacity * canopyOp;
    applyAreaLod();
    return true;
  }
  type Area = { near: THREE.Mesh[]; far: THREE.Mesh[]; box: THREE.Box3; home: THREE.Box3; away: Map<string, THREE.Box3> }; // home = as it was drawn, away = its props that stand elsewhere
  const areas = new Map<string, Area>();
  const CONVEYOR_AREA = "area_F9_STM_line";
  const AREA_NEAR = 70; // metres: 10 cm is about 2 pixels there
  let farAreas = false;
  let nearAreas = false;
  function startNearAreas() {
    if (!farAreas || nearAreas || disposed || level() === "LOW") return; // LOW never shows them: no download
    nearAreas = true;
    void loadAreas("near").then(() => later(remakeProps)); // copies of props get the fine triangles too
  }
  function applyAreaLod() {
    for (const [name, a] of areas) {
      const on = name.startsWith("Crane_") ? cranesOn() : name.startsWith(CANOPY) ? canopyOp > 0 : name === "area_walls" ? showPart.walls : buildingsOn() || !BUILDING_AREAS.has(name);
      const near = a.near.length > 0 && level() !== "LOW" && a.box.distanceToPoint(camera.position) < AREA_NEAR + (a.near[0].visible ? 10 : 0); // +10 = no flip-flop on the edge
      if (name === CONVEYOR_AREA) conveyor.show(on, invalidate);
      for (const m of a.near) m.visible = on && near;
      for (const m of a.far) m.visible = on && !near;
    }
  }
  function addAreaMesh(name: string, lod: "far" | "near", geo: THREE.BufferGeometry, glass: boolean, props?: string[]) {
    const a: Area = areas.get(name) ?? { near: [], far: [], box: new THREE.Box3(), home: new THREE.Box3(), away: new Map() };
    areas.set(name, a);
    const own = props && geo.getAttribute("_prop")?.array; // number of the prop of each vertex: not for the GPU
    geo.deleteAttribute("_prop");
    const m = new THREE.Mesh(geo, name.startsWith(CANOPY) ? canopyMats[glass ? 1 : 0] : glass ? areaGlass : name === "floor_point_calls" || name === "compass" ? areaPaint : areaMat);
    m.matrixAutoUpdate = false;
    m.renderOrder = glass ? 3 : 0;
    if (!/^(floor_point_calls|area_F7_zone_m_floor|compass|site_Site)$/.test(name)) m.layers.set(PLANT_L); // the ground and its paint stay in FLOOR ONLY
    // drawn once right away = uploaded to the GPU while idle, not in the middle of the first zoom
    m.frustumCulled = false;
    m.onAfterRender = () => {
      m.onAfterRender = () => {};
      m.frustumCulled = name !== ATTACHED; // its parts move: always drawn
      a[lod].push(m);
      lodDirty = true;
    };
    shellGeos.push(geo);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    a.home.union(new THREE.Box3().setFromBufferAttribute(pos));
    a.box.union(a.home);
    scene.add(m);
    if (!own) return;
    geo.computeBoundingSphere();
    atts.push({ pos, base: new Map(), at: null, ids: new Set(props), own, area: a, geo, ball: geo.boundingSphere!.clone(), lod });
    for (const id of props) if (propNow.get(id) !== PROP_ID.get(id)) attFollow(id);
  }
  /* small parts at a machine (LOTO switch, feeder feet): nodes "at_<machine id>" of extras.glb, ONE mesh per LOD · a moved machine takes its own vertices along */
  const ATTACHED = "attached";
  // props: the same inside the mesh of their area, which keeps its bounds right
  type Att = { pos: THREE.BufferAttribute; base: Map<string, Float32Array>; at: Map<string, Range> | null; ids?: Set<string>; own?: ArrayLike<number>; area?: Area; geo?: THREE.BufferGeometry; ball?: THREE.Sphere; lod?: "far" | "near" }; // base = its vertices as drawn, kept from its first move on · at = null: nothing in this area moved so far
  const atts: Att[] = [];
  const propNow = new Map(PROPS.map((p) => [p.id, p])); // every prop as it stands now, a removed one is not in it
  const propBall = new THREE.Sphere();
  function addAttached(tops: THREE.Object3D[], lod: "far" | "near") {
    const at: Att["at"] = new Map();
    const geos: THREE.BufferGeometry[] = [];
    let n = 0;
    for (const top of tops) {
      const from = n;
      top.traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        if (!g) return;
        geos.push(g);
        n += g.attributes.position.count;
      });
      at.set(top.name.slice(3), [from, n - from]);
    }
    const g = mergeGeometries(geos, false);
    if (!g) return;
    const pos = g.attributes.position as THREE.BufferAttribute;
    atts.push({ pos, base: new Map(), at });
    addAreaMesh(ATTACHED, lod, g, false);
    for (const id of at.keys()) attFollow(id);
  }
  function attFollow(id: string) {
    const from = BASE_ID.get(id);
    if (!from) return;
    const i = idxOf.get(id);
    const prop = PROP_ID.has(id);
    const at = prop ? propNow.get(id) : i === undefined ? null : M[i];
    const turn = at ? at.rotY - from.rotY : 0;
    const mid = (m: Machine) => tmpV.set((m.b[0] + m.b[3]) / 2, 0, (m.b[2] + m.b[5]) / 2).multiply(tmpS.set(m.sx, 1, m.sz)).applyAxisAngle(UP, m.rotY);
    const c = mid(from);
    const [cx, cz] = [from.x + c.x, from.z + c.z];
    const [tx, tz] = i !== undefined && !prop ? [wc[i].x, wc[i].z] : at ? [at.x + mid(at).x, at.z + mid(at).z] : [cx, cz];
    const still = !!at && Math.abs(turn) + Math.abs(tx - cx) + Math.abs(tz - cz) < 1e-5;
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
    for (const a of atts) {
      if (a.ids ? !a.ids.has(id) : !a.at?.has(id)) continue;
      if (still && !a.base.has(id)) continue; // never moved
      const r = (a.at ??= groupByProp(a.geo!, a.own!, [...a.ids!])).get(id);
      if (!r) continue;
      const p = a.pos.array;
      const base = a.base.get(id) ?? (p.slice(r[0] * 3, (r[0] + r[1]) * 3) as Float32Array);
      a.base.set(id, base);
      const box = new THREE.Box3();
      for (let n = 0, k = r[0] * 3; n < base.length; n += 3, k += 3) {
        // off the plant = every corner on one spot: nothing is drawn
        const x = at ? base[n] - cx : 0;
        const z = at ? base[n + 2] - cz : 0;
        p[k] = x * cs + z * sn + tx;
        p[k + 1] = at ? base[n + 1] : 0;
        p[k + 2] = z * cs - x * sn + tz;
        if (a.area) box.expandByPoint(tmpS.set(p[k], p[k + 1], p[k + 2]));
      }
      if (!a.pos.updateRanges.some((u) => u.start === r[0] * 3)) a.pos.addUpdateRange(r[0] * 3, r[1] * 3); // the copy that is not on screen waits with one
      a.pos.needsUpdate = true;
      if (!a.area || !a.geo?.boundingSphere || !a.ball) continue;
      const { home, away } = a.area;
      const key = `${id} ${a.geo.uuid}`; // a prop has parts in several meshes of its area
      if (still || !at) away.delete(key);
      else away.set(key, box);
      a.area.box.copy(home);
      a.geo.boundingSphere.copy(a.ball);
      for (const b of away.values()) {
        a.area.box.union(b);
        a.geo.boundingSphere.union(b.getBoundingSphere(propBall));
      }
    }
  }
  const loadAreas = (lod: "far" | "near") =>
    Promise.all(
      ["site", "extras"].map((f) =>
        loader
          .loadAsync(`/model-line/shell/${f}${lod === "far" ? "-far" : ""}.glb`)
          .then((gltf) => {
            // one area per idle slice: each is one GPU upload
            const own = (o: THREE.Object3D) => o.name.startsWith("at_");
            for (const top of gltf.scene.children.filter((o) => !own(o)))
              later(() => {
                if (disposed) return;
                top.traverse((o) => {
                  const src = o as THREE.Mesh;
                  if (src.isMesh) addAreaMesh(top.name, lod, src.geometry, (src.material as THREE.Material).transparent, top.userData.props as string[] | undefined);
                });
                invalidate();
              });
            const small = gltf.scene.children.filter(own);
            if (small.length)
              later(() => {
                if (disposed) return;
                addAttached(small, lod);
                invalidate();
              });
            later(() => disposeGltf(gltf.scene)); // materials only: shellGeos are kept
          })
          .catch(() => {}), // missing = the plant without its surroundings, still usable
      ),
    );

  /* ---------- proxies (far) + contact shadows ---------- */
  const M: Machine[] = [...MACHINES, ...Array<Machine>(SPARE + PROP_ID.size).fill(VOID)]; // slot -> machine, VOID = free
  const N = M.length;
  // xf = machine origin transform (position, rotY, scale) · lbox = GLB bbox in its own space (origin != centre) ·
  // wbox = world AABB (picking, markers, LOD distance, fly-to)
  const xf = M.map((m) => new THREE.Matrix4().compose(new THREE.Vector3(m.x, m.y, m.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.rotY), new THREE.Vector3(m.sx, m.sy, m.sz)));
  const lbox = M.map((m) => new THREE.Box3(new THREE.Vector3(m.b[0], m.b[1], m.b[2]), new THREE.Vector3(m.b[3], m.b[4], m.b[5])));
  const wbox = lbox.map((b, i) => b.clone().applyMatrix4(xf[i]));
  const wc = wbox.map((b) => b.getCenter(new THREE.Vector3()));
  const wsz = wbox.map((b) => b.getSize(new THREE.Vector3()));
  const proxyGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const proxyMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 }));
  const proxy = new THREE.InstancedMesh(proxyGeo, proxyMat, N);
  proxy.frustumCulled = false;
  plantRoot.add(proxy);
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
  plantRoot.add(shadow);
  const tmpM = new THREE.Matrix4();
  const tmpC = new THREE.Color();
  const floorC = new THREE.Color(0xdfe3e8);
  let filter = new Set<string>();
  const dimmed = (i: number) => filter.size > 0 && !filter.has(M[i].cat);
  const tmpV = new THREE.Vector3();
  const tmpS = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  function writeProxy(i: number, hidden: boolean) {
    // oriented box = origin transform x (bbox centre offset, bbox size) - follows rotY / scale exactly
    if (hidden || !M[i].file) tmpM.makeScale(0, 0, 0); // no file = a prop: drawn by its area
    else tmpM.makeTranslation(lbox[i].getCenter(tmpV)).scale(lbox[i].getSize(tmpV)).premultiply(xf[i]);
    proxy.setMatrixAt(i, tmpM);
    proxy.instanceMatrix.needsUpdate = true;
  }
  function writeColor(i: number) {
    tmpC.set(CAT_COLOR[M[i].cat] ?? "#a3a9b2");
    if (dimmed(i)) tmpC.lerp(floorC, 0.82);
    proxy.setColorAt(i, tmpC);
    proxy.instanceColor!.needsUpdate = true;
  }
  /** floor an item stands on: only equipment piles up (the box of a machine may start a little off the floor) */
  const liftOf = (i: number) => (M[i].cat === EQUIPMENT && wbox[i].min.y > 0.05 ? wbox[i].min.y : 0);
  function writeShadow(i: number) {
    if (hid[i] || !M[i].file || wsz[i].y < 0.05) tmpM.makeScale(0, 0, 0); // flat on the floor (painted frame): nothing to cast one
    else if (liftOf(i)) tmpM.makeScale(wsz[i].x * 1.1, 1, wsz[i].z * 1.1).setPosition(wc[i].x, liftOf(i), wc[i].z); // on a pile: not past the edge of the lower one
    else tmpM.makeScale(wsz[i].x * 1.3 + 0.8, 1, wsz[i].z * 1.3 + 0.8).setPosition(wc[i].x, 0, wc[i].z);
    shadow.setMatrixAt(i, tmpM);
    shadow.instanceMatrix.needsUpdate = true;
  }
  const hid = Uint8Array.from(M, (m) => (m === VOID ? 1 : 0)); // 1 = hidden by the isolation right now
  const mem = Uint8Array.from(M, (m) => (m === VOID ? 0 : 1)); // 1 = belongs to the isolated area (everything when not isolated)
  for (let i = 0; i < N; i++) {
    writeProxy(i, hid[i] === 1);
    writeColor(i);
    writeShadow(i);
  }

  /* ---------- shared materials for real models ---------- */
  const matStatic = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }));
  const matArm = keep(matStatic.clone()); // own material for arms on joints: same look, but the shared one never has to switch its shader
  const matGlass = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));
  const matLight: Record<Status, THREE.MeshBasicMaterial> = {
    RUN: keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: STATUS_HEX.RUN })),
    IDLE: keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: STATUS_HEX.IDLE })),
    STOP: keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: STATUS_HEX.STOP })),
  };
  const statusOfIdx = M.map((m) => statusOf(m.id));
  const phase = M.map((m) => hash01(m.id) * Math.PI * 2);

  /* ---------- hover / selection markers ---------- */
  const edgeGeo = keep(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)));
  const hoverBox = new THREE.LineSegments(edgeGeo, keep(new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.55 })));
  const selBox = new THREE.LineSegments(edgeGeo, keep(new THREE.LineBasicMaterial({ color: ACCENT })));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9, depthWrite: false })));
  ring.position.y = 0.08;
  hoverBox.visible = selBox.visible = ring.visible = false;
  scene.add(hoverBox, selBox, ring);
  function placeBox(o: THREE.Object3D, i: number, pad: number) {
    if (!M[i].file) pad = 0.06; // props are small and stand close together
    const d = wsz[i];
    o.position.set(wc[i].x, wbox[i].min.y, wc[i].z);
    o.scale.set(d.x + pad, d.y + pad / 2, d.z + pad);
  }
  let ringT = -1;
  function placeRing(i: number) {
    ring.position.set(wc[i].x, liftOf(i) + 0.08, wc[i].z);
    ringT = reduce ? -1 : performance.now();
    ring.userData.r = Math.hypot(wsz[i].x, wsz[i].z) / 2 + (M[i].file ? 0.6 : 0.15);
    ring.scale.setScalar(ring.userData.r);
  }

  /* ---------- GLB loading + cache ---------- */
  const draco = new DRACOLoader().setDecoderPath("/draco/").setWorkerLimit(2);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  // a dressed model (plantLayout dressOf): its GLB is read once, every colour / text is made from that copy
  const rawOf = new Map<string, Promise<{ scene: THREE.Object3D }>>();
  const loadModel = (f: string, lod = false): Promise<{ scene: THREE.Object3D }> => {
    const d = dressOf(f);
    if (!d) return loader.loadAsync(f[0] === "/" ? f : (lod ? "/model-line/lod/" : "/model-line/") + encodeURIComponent(f));
    let p = rawOf.get(d.url);
    if (!p) rawOf.set(d.url, (p = loader.loadAsync(d.url)));
    p.catch(() => rawOf.delete(d.url)); // the next one tries again
    return p;
  };
  const cache = new Map<string, Entry>();
  let cacheTris = 0;
  const loading = new Set<number>();
  const failed = new Set<string>([""]); // "" = props: nothing to load
  let queue: number[] = [];
  const shown = new Map<number, Shown>();
  let want = new Set<number>();
  const distOf = new Float32Array(N);

  /* ---------- far LOD (public/model-line/lod, ~10% tris): one InstancedMesh per GLB, all loaded after first paint ---------- */
  // per unit: real detail (near, budget) > far LOD (loaded, not dimmed) > proxy box (not loaded yet / dimmed by the filter)
  const FILES = [...new Set(MACHINES.map((m) => m.file))];
  const unitsOf = new Map<string, number[]>();
  MACHINES.forEach((m, i) => {
    const l = unitsOf.get(m.file);
    if (l) l.push(i);
    else unitsOf.set(m.file, [i]);
  });
  const farMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); // LOD files carry no normals: true flat faces
  const madeMat = keep(Object.assign(farMat.clone(), { side: THREE.DoubleSide })); // made models: triangles of an area are drawn from both sides there too
  const farMesh = new Map<string, THREE.InstancedMesh>();
  const farSlot = new Int32Array(N).fill(-1);
  const farFailed = new Set<string>();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  let farQueue: string[] = [];
  let farStarted = false;
  let farKick = false;
  let farLoading = 0;
  const unitsOn = new Map(FILES.map((f) => [f, unitsOf.get(f)!.length])); // units not hidden by the isolation: 0 = skip the draw call
  unitsOf.set("", []); // props
  unitsOn.set("", 0);
  /* ---------- made models (file "/~...", plantLayout.ts): no GLB · a floor frame / line is built from its name, a copy of a prop takes the triangles of that prop out of its area ---------- */
  // drawn as their far model at any distance: no detail model, nothing to load
  const isMade = (f: string) => f.startsWith("/~");
  const isDressed = (f: string) => f.includes("#c=");
  const noDetail = (f: string) => failed.has(f) || isMade(f);
  const madeOf = (pos: number[], col: number[], idx: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  };
  function propGeo(id: string) {
    const from = PROP_ID.get(id);
    const parts = atts.filter((a) => a.ids?.has(id) && a.geo?.index);
    const fine = parts.filter((a) => a.lod === "near");
    if (!from || !parts.length) return null; // its area is not here yet: remakeProps comes back
    const [cs, sn] = [Math.cos(from.rotY), Math.sin(from.rotY)];
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    // shortcut: glass parts of a prop are drawn solid in its copy; give made models a glass mesh if a prop with glass is ever copied
    for (const a of fine.length ? fine : parts) {
      const r = (a.at ??= groupByProp(a.geo!, a.own!, [...a.ids!])).get(id);
      if (!r) continue;
      const p = a.base.get(id) ?? a.pos.array.subarray(r[0] * 3, (r[0] + r[1]) * 3); // as it was drawn, wherever it stands now
      const c = a.geo!.getAttribute("color");
      const n0 = pos.length / 3 - r[0];
      for (let v = 0; v < r[1]; v++) {
        const [x, z] = [p[v * 3] - from.x, p[v * 3 + 2] - from.z];
        pos.push(x * cs - z * sn, p[v * 3 + 1], x * sn + z * cs); // back into the space of the prop: its origin, not turned
        if (c) col.push(c.getX(r[0] + v), c.getY(r[0] + v), c.getZ(r[0] + v));
        else col.push(0.7, 0.7, 0.7);
      }
      const I = a.geo!.index!.array;
      for (let k = 0; k < I.length; k += 3) if (I[k] >= r[0] && I[k] < r[0] + r[1]) idx.push(I[k] + n0, I[k + 1] + n0, I[k + 2] + n0);
    }
    return idx.length ? madeOf(pos, col, idx) : null;
  }
  function floorGeo(f: string) {
    const spec = floorSpec(f);
    if (!spec) return null;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    floorStrips(spec).forEach((q, k) => {
      const y = 0.03 + (q.y ?? 0);
      pos.push(q.x0, y, q.z0, q.x0, y, q.z1, q.x1, y, q.z1, q.x1, y, q.z0);
      tmpC.set(q.c);
      for (let v = 0; v < 4; v++) col.push(tmpC.r, tmpC.g, tmpC.b);
      idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); // faces up
    });
    return madeOf(pos, col, idx);
  }
  /** a MEZZANINE / STAIRS (structures.ts) from its name */
  function structGeo(f: string) {
    const s = structSpec(f);
    if (!s) return null;
    const { pos, col, idx } = meshOf(s.stairs ? stairs(s) : mezzanine({ ...s, color: TINTS[s.color] ?? TINTS.GREY }, holeRects(s)));
    return madeOf(pos, col, idx);
  }
  /** (again) the model of a made file · nothing while what it is made of is not here */
  function makeFar(f: string) {
    const id = propOfMade(f);
    const g = unitsOf.has(f) ? (id ? propGeo(id) : (floorGeo(f) ?? structGeo(f))) : null;
    if (!g) return;
    const old = farMesh.get(f)?.geometry;
    farBuild(f, g);
    old?.dispose();
    emitProgress();
    invalidate();
  }
  function remakeProps() {
    if (!disposed) for (const f of FILES) if (propOfMade(f)) makeFar(f);
  }
  /** a made file nothing uses any more (every size of a frame is its own) */
  function dropMade(f: string) {
    const fm = farMesh.get(f);
    if (fm) {
      scene.remove(fm);
      fm.geometry.dispose();
      fm.dispose();
    }
    farMesh.delete(f);
    unitsOf.delete(f);
    unitsOn.delete(f);
    FILES.splice(FILES.indexOf(f), 1);
  }
  function sync(i: number) {
    const detail = shown.has(i);
    const fm = farMesh.get(M[i].file);
    const far = !detail && !!fm && !dimmed(i) && !hid[i];
    if (fm) {
      fm.setMatrixAt(farSlot[i], far ? xf[i] : ZERO);
      fm.instanceMatrix.needsUpdate = true;
    }
    writeProxy(i, detail || far || hid[i] === 1);
  }
  /** one instance per unit of the GLB (again when a unit was added / removed) */
  function farBuild(f: string, g: THREE.BufferGeometry) {
    const units = unitsOf.get(f)!;
    const old = farMesh.get(f);
    if (old) {
      scene.remove(old);
      old.dispose(); // instance buffers only, the geometry stays
    }
    const m = new THREE.InstancedMesh(g, isMade(f) ? madeMat : farMat, Math.max(1, units.length));
    m.count = units.length;
    m.matrixAutoUpdate = false;
    if (!(units.length ? flatOf(units[0]) : isPaint(f))) m.layers.set(PLANT_L);
    units.forEach((i, k) => (farSlot[i] = k));
    m.visible = unitsOn.get(f)! > 0;
    farMesh.set(f, m);
    farFit(f);
    scene.add(m);
  }
  function farFit(f: string) {
    const fm = farMesh.get(f);
    const units = unitsOf.get(f)!;
    if (fm) {
      for (const i of units) fm.setMatrixAt(farSlot[i], xf[i]);
      fm.computeBoundingSphere(); // from every instance, before some are hidden
    }
    for (const i of units) sync(i);
  }
  function pumpFar() {
    // detail models first: far LODs only use free slots (max 2 loads in flight in total)
    while (farStarted && !disposed && loading.size + farLoading < 2 && queue.length === 0 && farQueue.length) {
      const f = farQueue.shift()!;
      if (!unitsOf.has(f)) continue; // a colour / text nothing uses any more
      farLoading++;
      loadModel(f, true) // uploaded model (Machine Information): no LOD file
        .then((gltf) =>
          later(() => {
            // LOD file = ONE baked primitive (world positions + vertex colours, model-line-lod.mjs): no main-thread bake
            let g: THREE.BufferGeometry | undefined;
            try {
              if (disposed) return;
              if (f[0] === "/") {
                // shortcut: the full model is its own far copy, above 40k triangles it stays a block from far away; bake a LOD on upload if that ever matters
                const e = buildEntry(gltf.scene, null, undefined, dressOf(f));
                if (e.st && e.tris <= 40_000) {
                  g = e.st;
                  e.gl?.dispose();
                } else disposeEntry(e);
              } else
                gltf.scene.traverse((o) => {
                  if (!g && (o as THREE.Mesh).isMesh) g = (o as THREE.Mesh).geometry;
                });
              if (!g) throw new Error("empty LOD");
              farBuild(f, g);
            } catch {
              farFailed.add(f);
            } finally {
              if (!isDressed(f)) disposeGltf(gltf.scene, farMesh.get(f)?.geometry);
              if (!disposed) {
                emitProgress();
                invalidate();
              }
            }
          }),
        )
        .catch(() => {
          farFailed.add(f);
        })
        .finally(() => {
          farLoading--;
          if (disposed) return;
          emitProgress();
          pumpFar();
          invalidate();
        });
    }
  }
  function startFar() {
    if (farStarted || disposed) return;
    farStarted = true;
    const tg = controls.target;
    const d = (f: string) => Math.min(...unitsOf.get(f)!.map((i) => Math.hypot(wc[i].x - tg.x, wc[i].z - tg.z)));
    farQueue = FILES.filter((f) => !isMade(f))
      .map((f) => [f, d(f)] as const)
      .sort((a, b) => a[1] - b[1])
      .map((x) => x[0]);
    for (const f of FILES) if (isMade(f)) makeFar(f);
    loadShell();
    pumpFar();
  }

  /** letters as small flat boxes on a label quad (no texture: a dressed model stays one vertex-coloured mesh, near, far and in the hand) · g = the quad in model space with its uv */
  function textGeo(g: THREE.BufferGeometry, uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, text: string, ink: string, step: 4 | 6) {
    const P = g.attributes.position;
    // model-line-equip.mjs puts every label quad of a model into ONE mesh (a box: both long sides, a stack: 10): the text goes on each of them · step = points of one quad: 4 with an index, 6 (two triangles) without
    const quads = P.count >= step * 2 && P.count % step === 0 ? P.count / step : 1;
    const H = 22;
    const pos: number[] = [];
    const nor: number[] = [];
    const idx: number[] = [];
    let px: Uint8ClampedArray | null = null;
    let pw = 0;
    for (let q = 0; q < quads; q++) {
      const k0 = q * step;
      const end = quads > 1 ? step : P.count;
      const pt = (k: number) => new THREE.Vector3().fromBufferAttribute(P, k0 + k);
      const [ux, uy] = [(k: number) => uv.getX(k0 + k) - uv.getX(k0), (k: number) => uv.getY(k0 + k) - uv.getY(k0)];
      // corner + the two edges of the quad from three of its points: p = o + u * U + v * V
      let c = 2;
      const det = (k: number) => ux(1) * uy(k) - ux(k) * uy(1);
      while (c < end && Math.abs(det(c)) < 1e-6) c++;
      if (end < 3 || c >= end) continue;
      const [u1, v1, u2, v2, dt] = [ux(1), uy(1), ux(c), uy(c), det(c)];
      const [e1, e2] = [pt(1).sub(pt(0)), pt(c).sub(pt(0))];
      const U = e1.clone().multiplyScalar(v2 / dt).addScaledVector(e2, -v1 / dt);
      const V = e2.clone().multiplyScalar(u1 / dt).addScaledVector(e1, -u2 / dt);
      const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, k0).normalize();
      const o = pt(0).addScaledVector(U, -uv.getX(k0)).addScaledVector(V, -uv.getY(k0)).addScaledVector(n, 0.004); // in front of the plate: 2 mm flickered into the wall from far away
      const W = Math.round(clamp((H * U.length()) / Math.max(1e-4, V.length()), H, 320));
      if (!px || pw !== W) {
        const cv = document.createElement("canvas");
        [cv.width, cv.height] = [W, H];
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        if (!ctx) return null;
        ctx.font = `800 ${H * 0.8}px Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const fit = Math.min(1, (W * 0.9) / Math.max(1, ctx.measureText(text).width));
        ctx.translate(W / 2, H / 2 + 1);
        ctx.scale(fit, Math.max(fit, 0.6));
        ctx.fillText(text, 0, 0);
        px = ctx.getImageData(0, 0, W, H).data;
        pw = W;
      }
      const flip = new THREE.Vector3().crossVectors(U, V).dot(n) > 0; // uv v goes down: the corners are turned so the face looks out
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          if (px[(y * W + x) * 4 + 3] < 110) continue;
          let x1 = x;
          while (x1 < W && px[(y * W + x1) * 4 + 3] >= 110) x1++;
          const k = pos.length / 3;
          for (const [a, b] of [[x, y], [x1, y], [x1, y + 1], [x, y + 1]]) {
            tmpV.copy(o).addScaledVector(U, a / W).addScaledVector(V, b / H);
            pos.push(tmpV.x, tmpV.y, tmpV.z);
            nor.push(n.x, n.y, n.z);
          }
          if (flip) idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
          else idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
          x = x1;
        }
    }
    if (!idx.length) return null;
    tmpC.set(ink);
    const t = new THREE.BufferGeometry();
    t.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    t.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    t.setAttribute("color", new THREE.Float32BufferAttribute(pos.flatMap((_, k) => (k % 3 ? [] : [tmpC.r, tmpC.g, tmpC.b])), 3));
    t.setIndex(idx);
    return t;
  }
  function buildEntry(root: THREE.Object3D, kind: Kind, drop?: string[], dress?: Dress | null): Entry {
    root.updateMatrixWorld(true);
    const buckets: Record<"st" | "mv" | "lt" | "gl", THREE.BufferGeometry[]> = { st: [], mv: [], lt: [], gl: [] };
    const baseBox = new THREE.Box3();
    const parts: (RigPart & { to: "st" | "mv" | "lt" | "gl" })[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const src = mesh.geometry;
      if (drop && tokensOf(mesh.name || mesh.parent?.name || "").some((t) => drop.includes(t))) return; // fixes.json dropNodes
      // PLAN-model-line-flex2.md: material `tint` takes the colour, quads `label` the text (the baked `labelText` goes then)
      const tag = dress ? [mesh.name, mesh.parent?.name ?? "", mat.name].find((s) => /^label/i.test(s)) : undefined;
      const plate = !!tag && !/^labelText/i.test(tag) && !!dress!.text;
      if (tag && !plate && dress!.text) return;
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
      else fixWinding(g); // faces wound against their normals (double-sided in Blender) would be culled = "no back"
      // node name sits on the mesh or (multi-primitive) on its parent group
      const toks = tokensOf(mesh.name || mesh.parent?.name || "").concat(tokensOf(mesh.parent?.name || ""));
      const isLight = toks.some((t) => LIGHT.test(t));
      const isMover = !isLight && kind !== null && toks.some((t) => MOVER[kind].test(t));
      const isGlass = !isLight && !isMover && (mat.transparent || mat.opacity < 1 || /glass/i.test(mat.name));
      const col = plate && dress!.number ? new THREE.Color("#1f4fa0") : dress?.color && mat.name === "tint" ? new THREE.Color(dress.color) : (mat.color ?? new THREE.Color(0xaaaaaa)); // an NBT plate: white on blue
      // ink against its plate: white on the black box (photo 159: dark ink on the body-coloured plate was not to be seen), dark on a light plate
      const text = plate && src.attributes.uv ? textGeo(g, src.attributes.uv, dress!.text, dress!.number || 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b < 0.2 ? "#ffffff" : "#16181b", src.index ? 4 : 6) : null;
      if (text) parts.push({ name: "label", geo: text, to: "st" });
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
      parts.push({ name: mesh.name || mesh.parent?.name || "", geo: g, to: isLight ? "lt" : isMover ? "mv" : isGlass ? "gl" : "st" });
    });
    // robot: the same parts once more on joints (drawn only while it works), a lamp on the arm goes with it
    const more: Pick<Entry, "arm" | "la" | "mx" | "pin"> = {};
    const join = (list: THREE.BufferGeometry[]) => {
      const g = list.length > 1 ? mergeGeometries(list, false) : list[0];
      if (list.length > 1) list.forEach((x) => x.dispose());
      return g ?? undefined;
    };
    if (kind === "robot") {
      more.arm = armGeometry(parts.filter((p) => p.to === "st" || p.to === "mv")) ?? undefined;
      if (more.arm) more.la = join(parts.filter((p) => p.to === "lt" && onArm(p.name)).map((p) => p.geo));
    }
    // press: upper die, stripes and labels ride on the slide, the pin in the lower die goes down (both only while a robot line plays)
    const cut = kind === "press" ? cutPress(parts.filter((p) => p.to === "st" || p.to === "mv")) : null;
    if (cut) {
      more.mx = join(cut.rider);
      more.pin = join(cut.pin);
    }
    for (const p of parts) {
      if (more.la && p.to === "lt" && onArm(p.name)) continue;
      const g = cut?.rest.has(p) ? cut.rest.get(p) : p.geo;
      if (g !== p.geo) p.geo.dispose();
      if (g) buckets[p.to].push(g);
    }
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
    return { ...merged, ...more, pivot, tris, kind: merged.mv ? kind : null, used: 0 };
  }
  // re-wind every triangle whose geometric normal points against its vertex normals (same rule as model-line-lod.mjs)
  function fixWinding(g: THREE.BufferGeometry) {
    const p = g.attributes.position.array as ArrayLike<number>;
    const n = g.attributes.normal.array as ArrayLike<number>;
    const ix = g.index!;
    for (let k = 0; k < ix.count; k += 3) {
      const a = ix.getX(k) * 3;
      const b = ix.getX(k + 1) * 3;
      const c = ix.getX(k + 2) * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const d = (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]);
      if (d < 0) {
        const t = ix.getX(k + 1);
        ix.setX(k + 1, ix.getX(k + 2));
        ix.setX(k + 2, t);
      }
    }
  }
  /** geometry of an equipment file (bins, boxes, pallet of PLAY), loaded once */
  const eqGeo = new Map<string, Promise<THREE.BufferGeometry | undefined>>();
  function equipment(file: string) {
    let p = eqGeo.get(file);
    if (!p) {
      p = loader
        .loadAsync("/model-line/" + file)
        .then((gltf) => {
          const e = buildEntry(gltf.scene, null);
          disposeGltf(gltf.scene);
          if (disposed || !e.st) return disposeEntry(e);
          invalidate();
          return keep(e.st);
        })
        .catch(() => undefined); // missing: PLAY goes on without it
      eqGeo.set(file, p);
    }
    return p;
  }
  function disposeEntry(e: Entry): undefined {
    e.st?.dispose();
    e.mv?.dispose();
    e.lt?.dispose();
    e.gl?.dispose();
    for (const g of [e.arm?.geo, e.la, e.mx, e.pin]) g?.dispose();
  }
  function disposeGltf(root: THREE.Object3D, keepGeo?: THREE.BufferGeometry) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry !== keepGeo && !shellGeos.includes(mesh.geometry)) mesh.geometry.dispose();
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => m.dispose());
    });
  }
  function emitProgress() {
    // counter = far LODs (every GLB once); busy also while near detail models load
    const farBusy = !farStarted || farLoading > 0 || farQueue.length > 0 || jobs.length > 0;
    emit("progress", { loaded: farMesh.size, total: FILES.length, busy: farBusy || inflight.size > 0 || queue.length > 0, failed: failed.size - 1 + farFailed.size });
  }
  function pump() {
    while (loading.size < 2 && queue.length) {
      const i = queue.shift()!;
      const f = M[i].file;
      if (!want.has(i) || cache.has(f) || failed.has(f) || inflight.has(f)) continue; // stale: camera moved away / same GLB on its way
      loading.add(i);
      inflight.add(f);
      const kind = KIND_OF_CAT[M[i].cat] ?? null;
      const done = () => {
        inflight.delete(f);
        if (disposed) return;
        lodDirty = true;
        if (sel === i) emitSelect();
        emitProgress();
        invalidate();
      };
      loadModel(f)
        .then((gltf) =>
          // bake (clone, transform, merge) in an idle work slice, not in the load callback
          later(() => {
            try {
              if (disposed) return;
              const e = buildEntry(gltf.scene, kind, DROP[f], dressOf(f));
              cache.set(f, e);
              cacheTris += e.tris;
            } catch {
              failed.add(f);
            } finally {
              if (!isDressed(f)) disposeGltf(gltf.scene);
              done();
            }
          }),
        )
        .catch(() => {
          failed.add(f);
          done();
        })
        .finally(() => {
          loading.delete(i);
          if (!disposed) pump();
        });
    }
    pumpFar();
    emitProgress();
  }
  // free GPU/CPU memory of models far behind us (LRU) once the cache is 2x the budget
  function evict() {
    const limit = Q[level()].budget * 2;
    if (cacheTris <= limit) return;
    const inUse = new Set([...shown.keys()].map((i) => M[i].file));
    const old = [...cache.entries()].filter(([f]) => !inUse.has(f)).sort((a, b) => a[1].used - b[1].used);
    for (const [f, e] of old) {
      if (cacheTris <= limit) break;
      disposeEntry(e);
      cache.delete(f);
      cacheTris -= e.tris;
    }
  }

  let warmed = false;
  let armed = false;
  const compile = (o: THREE.Object3D) => void renderer.compileAsync(o, camera, scene);
  function show(i: number, e: Entry) {
    e.used = performance.now();
    if (shown.has(i)) return;
    const m = M[i];
    const group = new THREE.Group();
    // negative scale needs nothing here: three.js flips the face winding for a mirrored matrixWorld
    group.position.set(m.x, m.y, m.z);
    group.rotation.y = m.rotY;
    group.scale.set(m.sx, m.sy, m.sz);
    const play: Actor = { still: [], rest: e.pivot.y };
    if (e.st) {
      const st = new THREE.Mesh(e.st, matStatic);
      group.add(st);
      play.still.push(st);
    }
    if (e.gl) group.add(new THREE.Mesh(e.gl, matGlass));
    let light: THREE.Mesh | undefined;
    if (e.lt) group.add((light = new THREE.Mesh(e.lt, lightMat(i))));
    let mover: THREE.Mesh | undefined;
    if (e.mv) {
      mover = new THREE.Mesh(e.mv, matStatic);
      mover.position.copy(e.pivot);
      group.add(mover);
      play.mover = mover;
      play.still.push(mover);
    }
    if (e.la) group.add((play.lamp = new THREE.Mesh(e.la, lightMat(i))));
    if (e.mx) group.add((play.rider = new THREE.Mesh(e.mx, matStatic)));
    if (e.pin) {
      group.add((play.pin = new THREE.Mesh(e.pin, matStatic)));
      e.pin.computeBoundingBox();
      play.pin.userData.foot = e.pin.boundingBox!.min.y;
    }
    if (e.arm) {
      play.arm = makeArm(e.arm, matArm);
      group.add(play.arm.mesh);
      if (!armed) {
        armed = true;
        const arm = play.arm.mesh;
        later(() => !disposed && compile(arm));
      }
    }
    if (!warmed && (e.arm || m.cat === "PRESS")) {
      // lines and shaders are ready before PLAY is pressed / before the first live data moves them
      warmed = true;
      later(() => {
        if (disposed) return;
        lines.warm(compile);
        if (liveOn) invalidate();
      });
    }
    (flatOf(i) ? scene : plantRoot).add(group);
    shown.set(i, { play, group, mover, light, rest: e.pivot.clone(), kind: e.kind, k: 0 });
    sync(i);
  }
  function hide(i: number) {
    const s = shown.get(i);
    if (!s) return;
    s.group.removeFromParent();
    s.play.arm?.mesh.skeleton.dispose();
    shown.delete(i);
    sync(i);
  }

  /* ---------- quality ---------- */
  let quality: Quality = "AUTO";
  let autoLevel: Level = phone ? "LOW" : "MID";
  const qLabel = () => (quality === "AUTO" ? `AUTO · ${autoLevel}` : quality);
  const level = (): Level => (quality === "AUTO" ? autoLevel : quality);
  function applyQuality() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q[level()].dpr));
    applyShellVis();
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
      if (hid[i]) continue;
      if (i === sel || (near && d < range && !dimmed(i) && !noDetail(M[i].file))) cand.push(i);
    }
    cand.sort((a, b) => (a === sel ? -1 : b === sel ? 1 : distOf[a] - distOf[b]));
    const next = new Set<number>();
    let tris = 0;
    for (const i of cand) {
      const t = M[i].tris;
      if (tris + t > budget && i !== sel) continue;
      tris += t;
      next.add(i);
    }
    want = next;
    for (const i of [...shown.keys()]) if (!want.has(i)) hide(i);
    queue = [];
    let added = 0;
    for (const i of [...want].sort((a, b) => distOf[a] - distOf[b])) {
      const e = cache.get(M[i].file);
      if (e) {
        // max 6 new meshes per frame (GPU upload hitch) - the rest next frame
        if (shown.has(i) || added++ < 6) show(i, e);
        else lodDirty = true;
      } else if (!loading.has(i) && !noDetail(M[i].file)) queue.push(i);
    }
    queue.sort((a, b) => distOf[a] - distOf[b]);
    evict();
    pump();
    const tn = cp.distanceTo(tg) < 60; // column tags (47k tris of tiny text) only when close
    if (tn !== tagsNear) {
      tagsNear = tn;
      applyShellVis();
    } else applyAreaLod();
  }

  /* ---------- isolation: one factory / zone on its own ---------- */
  // the box eases like the camera fly; machines switch as its edge passes their centre, the final state is exact by area
  type Spot = Box & { id: string; factory?: string; ids?: Set<string>; shape?: Shape; parts?: Shape[] }; // ids = its machines (setZones); none = whatever stands in the box / shape (sub zone) · parts = its real outline, none = the box
  type Region = { id: string; zone: Spot | null; x0: number; x1: number; z0: number; z1: number }; // x0.. = where the camera target may go
  const OPEN = [-135, 345, -165, 75]; // the whole site (site.glb)
  const box = [...OPEN];
  const boxFrom = [...OPEN];
  const boxTo = [...OPEN];
  let boxStart = -1; // -1 = at rest
  let boxDur = 0;
  let region: Region | null = null;
  const dbSpots = new Map<string, Spot>(); // setZones
  const zoneOf = (id: string): Spot | undefined => dbSpots.get(id);
  const labelOn = (lb: Label) => (subOf.has(lb.id) ? subLabelOn(lb.id) : pinLabels.has(lb.id) ? !region || (lb.p.x >= region.x0 && lb.p.x <= region.x1 && lb.p.z >= region.z0 && lb.p.z <= region.z1) : areaLabelOn(lb));
  const areaLabelOn = (lb: Label) => (lb.kind === 0 || showZone.zones || dbZones.some((z) => z.always && z.id === lb.id)) && bayLabelOn(lb);
  const bayLabelOn = (lb: Label) => !region || (region.zone ? lb.id === region.id : lb.kind === 0 ? lb.id === region.id : zoneOf(lb.id)?.factory === region.id);
  function setRegion(id: string | null, dur: number, again = false) {
    if (id === (region?.id ?? null) && !again) return;
    const bay = id ? bayOf(id) : undefined;
    const zone = id && !bay ? (zoneOf(id) ?? null) : null;
    const b = bay ?? zone;
    region = b ? { id: b.id, zone, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 } : null;
    for (let i = 0; i < N; i++) {
      mem[i] = M[i] !== VOID && (!b || (bay ? M[i].bay === bay.id : zone?.ids ? zone.ids.has(M[i].id) || (M[i].cat === EQUIPMENT && !!zone.parts?.some((q) => inShape(wc[i], q))) : inArea(wc[i], { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, shape: zone?.shape }))) ? 1 : 0; // zones overlap: everything standing in the area
      if (!region || !mem[i]) continue;
      // a machine of the factory can stand a bit outside its walls: the camera may still reach it
      region.x0 = Math.min(region.x0, wc[i].x);
      region.x1 = Math.max(region.x1, wc[i].x);
      region.z0 = Math.min(region.z0, wc[i].z);
      region.z1 = Math.max(region.z1, wc[i].z);
    }
    const pad = 0.4; // keep the full thickness of the walls on the edge
    if (!again) mask.uMaskOn.value = 0;
    masked = !!zone?.parts;
    if (masked) drawMask(zone!, pad);
    for (let k = 0; k < 4; k++) {
      boxFrom[k] = box[k];
      boxTo[k] = b ? [b.x0 - pad, b.x1 + pad, b.z0 - pad, b.z1 + pad][k] : OPEN[k];
    }
    boxStart = performance.now();
    boxDur = reduce ? 0 : dur * 1000;
    for (const lb of labels) if (lb.kind !== 2) lb.on = labelOn(lb);
    for (const r of recs.values()) r.lb.on = !!r.it && mem[r.i] === 1;
    if (sel >= 0 && !mem[sel]) setSel(-1);
    const sub = region && subOf.get(region.id);
    if (touch) setHot(sub ? { id: sub.z.id, sub: sub.k } : region?.zone ? { id: region.id, sub: "all" } : null); // no hover there: the isolated zone shows its frame
    drawZones();
    emit("bay", region?.id ?? null);
    invalidate();
  }
  function drawMask(z: Spot, pad: number) {
    const [x0, z0, w, d] = [z.x0 - pad, z.z0 - pad, z.x1 - z.x0 + 2 * pad, z.z1 - z.z0 + 2 * pad];
    const S = maskCanvas.width;
    const g = maskCanvas.getContext("2d")!;
    g.resetTransform();
    g.clearRect(0, 0, S, S);
    g.setTransform(S / w, 0, 0, S / d, (-x0 * S) / w, (-z0 * S) / d);
    g.fillStyle = g.strokeStyle = "#fff";
    g.lineWidth = 2 * pad;
    for (const s of z.parts!) {
      g.beginPath();
      for (const p of outline(s)) g.lineTo(p.x, p.z);
      g.closePath();
      g.fill();
      g.stroke();
    }
    mask.uMaskBox.value.set(x0, z0, 1 / w, 1 / d);
    maskTex.needsUpdate = true;
  }
  function setHid(i: number, h: number) {
    hid[i] = h;
    const f = M[i].file;
    const n = unitsOn.get(f)! + (h ? -1 : 1);
    unitsOn.set(f, n);
    const fm = farMesh.get(f);
    if (fm) fm.visible = n > 0;
    if (h && shown.has(i)) hide(i);
    else sync(i);
    writeShadow(i);
    const r = recs.get(i);
    if (r) {
      writePad(r);
    }
    if (h && hover === i) onLeave();
  }
  function stepBox(now: number) {
    if (boxStart < 0) return false;
    const q = boxDur ? Math.max(0, (now - boxStart) / boxDur) : 1;
    const p = easeOutExpo(q);
    for (let k = 0; k < 4; k++) box[k] = boxFrom[k] + (boxTo[k] - boxFrom[k]) * p;
    let changed = false;
    const end = p > 0.98; // the box looks settled: exact state now, not a late pop
    for (let i = 0; i < N; i++) {
      const inside = wc[i].x >= box[0] && wc[i].x <= box[1] && wc[i].z >= box[2] && wc[i].z <= box[3];
      const h = mem[i] ? (end || inside ? 0 : hid[i]) : end || !inside ? 1 : hid[i];
      if (h === hid[i]) continue;
      setHid(i, h);
      changed = true;
    }
    if (changed) drawMarks();
    if ((changed && end) || q >= 1) lodDirty = true; // during the fly the camera move itself triggers the LOD
    if (q >= 1) boxStart = -1;
    mask.uMaskOn.value = masked ? Math.max(mask.uMaskOn.value, q >= 1 ? 1 : p) : 0;
    const off = q >= 1 && !region;
    clip[0].constant = off ? FAR : -box[0];
    clip[1].constant = off ? FAR : box[1];
    clip[2].constant = off ? FAR : -box[2];
    clip[3].constant = off ? FAR : box[3];
    return true;
  }
  // isolated: the view stays over the area (camera and target move together, so the angle does not change)
  function holdRegion() {
    if (!region || fly) return false;
    const t = controls.target;
    let dx = clamp(t.x, region.x0 - 5, region.x1 + 5) - t.x;
    let dz = clamp(t.z, region.z0 - 5, region.z1 + 5) - t.z;
    if (!dx && !dz) return false;
    if (!reduce && Math.hypot(dx, dz) > 0.5) {
      dx *= 0.15;
      dz *= 0.15;
    }
    t.x += dx;
    t.z += dz;
    camera.position.x += dx;
    camera.position.z += dz;
    return true;
  }

  /* ---------- live data (OEE page): beacon, floor pad and badge per machine ---------- */
  type Press = {
    cyc: Cycle;
    hits: number; // last hit of the slide already handled
    count: number | null; // pieces now · disp = number on the badge while it tweens up (from, at)
    disp: number | null;
    from: number;
    at: number; // tween start, -1 = none
    epoch: number; // clock the hits were counted with
    fl: number; // last stroke "+PCS" shown (ms), 0 = none: a real count that arrives soon after adds no second "+N"
    line: HTMLElement;
    num: HTMLElement;
    bar: HTMLElement;
    two: boolean; // badge shows its count line
  };
  // it null = no data any more · seen = real model on screen at the last frame · resize = measure the badge again
  type Rec = { i: number; slot: number; it: LiveItem | null; lb: Label; dot: HTMLElement; ping: HTMLElement; val: HTMLElement; press: Press | null; seen: boolean; resize: boolean };
  const recs = new Map<number, Rec>();
  let liveOn = false;
  let liveStale = false;
  let pads: THREE.InstancedMesh | null = null;
  const liveMats = new Map<string, THREE.MeshBasicMaterial>();
  const liveColor = (r: Rec | undefined) => (r?.it && !liveStale ? r.it.color : LIVE_GREY);
  function lightMat(i: number) {
    if (!liveOn) return matLight[statusOfIdx[i]];
    const c = liveColor(recs.get(i));
    let m = liveMats.get(c);
    if (!m) liveMats.set(c, (m = keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: c }))));
    return m;
  }
  function paintLight(i: number) {
    const s = shown.get(i);
    for (const l of [s?.light, s?.play.lamp]) if (l) l.material = lightMat(i);
  }
  function writePad(r: Rec) {
    if (!pads) return;
    if (!r.it || hid[r.i]) tmpM.makeScale(0, 0, 0);
    else tmpM.makeScale(wsz[r.i].x + 2.4, 1, wsz[r.i].z + 2.4).setPosition(wc[r.i].x, 0.07, wc[r.i].z);
    pads.setMatrixAt(r.slot, tmpM);
    pads.instanceMatrix.needsUpdate = true;
    tmpC.set(liveColor(r));
    if (dimmed(r.i)) tmpC.lerp(floorC, 0.82);
    pads.setColorAt(r.slot, tmpC);
    pads.instanceColor!.needsUpdate = true;
  }
  function addRec(i: number): Rec {
    if (!pads) {
      pads = new THREE.InstancedMesh(
        keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
        keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 })),
        N,
      );
      pads.count = 0;
      pads.frustumCulled = false;
      pads.renderOrder = -1; // under the contact shadow and the selection ring
      plantRoot.add(pads);
    }
    addLabel(M[i].id, "", wc[i].x, wc[i].z, 2);
    const lb = labels.pop()!;
    labels.splice(BAYS.length, 0, lb); // collision priority: after the factories, before the zones
    lb.p.y = wbox[i].max.y + 0.9;
    const row = document.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:5px;pointer-events:none";
    const dot = document.createElement("i");
    dot.style.cssText = "position:relative;width:9px;height:9px;border-radius:999px;box-shadow:0 0 0 1px rgba(26,28,30,.18);pointer-events:none";
    // RUN = a ring leaves the dot: readable from the whole-plant view, where the machines are too small to see move (compositor only)
    const ping = document.createElement("i");
    ping.style.cssText = "display:none;position:absolute;inset:0;border-radius:999px;background:inherit;pointer-events:none";
    if (!reduce) ping.animate([{ transform: "scale(1)", opacity: 0.7 }, { transform: "scale(2.1)", opacity: 0 }], { duration: 1400, easing: "ease-out", iterations: Infinity });
    dot.append(ping);
    const code = document.createElement("span");
    code.textContent = M[i].id;
    code.style.pointerEvents = "none";
    const val = document.createElement("b");
    val.style.cssText = "position:relative;font-weight:800;font-variant-numeric:tabular-nums;pointer-events:none";
    row.append(dot, code, val);
    lb.el.append(row);
    const r: Rec = { i, slot: recs.size, it: null, lb, dot, ping, val, press: M[i].cat === "PRESS" ? addPress(i, lb.el) : null, seen: false, resize: true };
    recs.set(i, r);
    pads.count = recs.size;
    return r;
  }
  const onFlashEnd = (e: Event) => (e.target as Element).classList.remove("oee-flash");
  layer.addEventListener("animationend", onFlashEnd);
  function paintBadge(r: Rec, it: LiveItem, old: LiveItem | null) {
    const set = (el: HTMLElement, k: "background" | "color", v: string) => el.style[k] !== v && (el.style[k] = v);
    set(r.dot, "background", liveColor(r));
    r.ping.style.display = it.state === "RUN" && !liveStale ? "" : "none";
    set(r.val, "color", liveStale ? "#5f5b66" : it.ink);
    set(r.lb.el, "background", liveStale ? "#e5e7eb" : "#fff");
    if (old?.text === it.text) return false;
    r.val.textContent = it.text;
    if (old && r.lb.shown > 0) {
      // same one-shot glow as useFlash (restart on back-to-back changes)
      if (r.val.classList.contains("oee-flash")) {
        r.val.classList.remove("oee-flash");
        void r.val.offsetWidth;
      }
      r.val.classList.add("oee-flash");
    }
    return old?.text.length !== it.text.length; // tabular figures: the width only changes with the length
  }
  function setLive(list: LiveItem[] | null, stale = false) {
    const flip = liveOn !== (list !== null) || liveStale !== stale;
    liveOn = list !== null;
    liveStale = stale;
    let dirty = flip;
    const seen = new Set<number>();
    for (const it of list ?? []) {
      const i = idxOf.get(it.id);
      if (i === undefined || seen.has(i)) continue;
      seen.add(i);
      const r = recs.get(i) ?? addRec(i);
      const o = r.it;
      if (!flip && o && (Object.keys(it) as (keyof LiveItem)[]).every((k) => o[k] === it[k])) continue;
      dirty = true;
      r.it = it;
      r.lb.on = mem[i] === 1;
      if (paintBadge(r, it, o)) r.resize = true;
      writePad(r);
      paintLight(i);
      if (r.press) pressData(r, r.press, it, o);
      else if (!liveStale && it.fis && !it.quiet && r.seen && o?.job === it.job && it.count !== null && o.count !== null && it.count > o.count) floatUp(r, it.count - o.count); // welders, pipes ... show their real +PCS too
    }
    for (const r of recs.values()) {
      if (!r.it || seen.has(r.i)) continue;
      dirty = true;
      r.it = null;
      r.lb.on = false;
      writePad(r);
      paintLight(r.i);
    }
    if (!dirty) return;
    if (flip) for (const i of shown.keys()) paintLight(i);
    invalidate();
  }

  /* ---------- presses: stroke at the real CT, "+pcs" per stroke, real count ---------- */
  const plus: { el: HTMLElement; tx: HTMLElement; r: Rec | null; end: number }[] = [];
  function addPress(i: number, el: HTMLElement): Press {
    const div = (css: string) => {
      const d = document.createElement("div");
      d.style.cssText = css;
      return d;
    };
    const line = div("display:none;pointer-events:none;padding-bottom:2px");
    const num = div("font-variant-numeric:tabular-nums;font-size:12px;line-height:1.35;letter-spacing:0");
    const track = div("height:3px;border-radius:999px;background:#e3e1e8;overflow:hidden");
    const bar = div("height:100%;border-radius:999px;transform-origin:left center;transform:scaleX(0);transition:transform .3s var(--ease-drop)");
    track.append(bar);
    line.append(num, track);
    el.append(line);
    return { cyc: cycleOf(0, 1, hash01(M[i].id)), hits: 0, count: null, disp: null, from: 0, at: -1, epoch: 0, fl: 0, line, num, bar, two: false };
  }
  function pressData(r: Rec, p: Press, it: LiveItem, o: LiveItem | null) {
    const c = cycleOf(it.ct, it.cav, p.cyc.off);
    const newCycle = c.period !== p.cyc.period || c.cav !== p.cyc.cav;
    if (newCycle) {
      p.cyc = c;
      p.hits = hitsNow(r, p, performance.now() / 1000);
    }
    const up = !liveStale && o && o.job === it.job && it.count !== null && o.count !== null ? it.count - o.count : 0;
    setCount(r, p, it.count, up > 0);
    if (up > 0 && it.fis && r.seen && !it.quiet && performance.now() - p.fl > STROKE_FLOAT_HOLD) floatUp(r, up); // strokes already showed these pieces
  }
  function setCount(r: Rec, p: Press, n: number | null, tween: boolean) {
    p.count = n;
    if (tween && !reduce && r.lb.shown > 0 && p.two && p.disp !== null) {
      p.from = p.disp;
      p.at = performance.now();
      invalidate();
      return;
    }
    p.at = -1;
    p.disp = n;
    paintCount(r, p);
  }
  function paintCount(r: Rec, p: Press) {
    const target = r.it?.target ?? null;
    const text = (p.disp === null ? "-" : nf0.format(p.disp)) + (target ? ` / ${nf0.format(target)}` : "");
    const old = p.num.textContent ?? "";
    if (text !== old) p.num.textContent = text;
    if (text.length !== old.length) {
      // the width is fixed by the number of digits: a new digit is the only reason to measure again
      p.num.style.minWidth = `${text.replace(/\D/g, "").length + 2}ch`;
      r.resize = true;
      invalidate();
    }
    const f = target && p.disp ? Math.min(1, p.disp / target) : 0;
    p.bar.style.transform = `scaleX(${f.toFixed(3)})`;
    p.bar.style.background = lampOf(f).fill;
  }
  // "+total" floats up next to the badge
  function floatUp(r: Rec, total: number) {
    if (reduce) return;
    const now = performance.now();
    if (r.lb.shown > 0) {
      const near = camera.position.distanceTo(wc[r.i]) < 45;
      let f = plus.find((x) => !x.r);
      if (!f && plus.length < 8) {
        const el = document.createElement("div");
        el.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;visibility:hidden;will-change:transform";
        const tx = document.createElement("b");
        tx.style.cssText = "display:block;font-size:20px;font-weight:800;opacity:0;text-shadow:0 0 3px #fff,0 0 3px #fff;will-change:transform,opacity";
        el.append(tx);
        layer.append(el);
        plus.push((f = { el, tx, r: null, end: 0 }));
      }
      if (f) {
        f.r = r;
        f.end = now + 1100;
        f.tx.textContent = `+${nf0.format(total)}`;
        f.tx.style.fontSize = near ? "20px" : "14px"; // whole-plant view: smaller, still readable
        f.tx.style.color = "#0b7a01";
        f.el.style.visibility = "visible";
        f.tx.animate([{ transform: "translateY(8px)", opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.65 }, { transform: "translateY(-34px)", opacity: 0 }], { duration: 1100, easing: "ease-out" });
      }
    }
    invalidate();
  }
  /** strokes done so far: a press in a working line counts with the clock of the line, so the number goes with the slide one sees */
  function hitsNow(r: Rec, p: Press, t: number) {
    const l = lines.clockOf(r.i);
    const n = l ? Math.floor(phaseAt(l.clock, t) - HIT) : hitsAt(p.cyc, t);
    if (p.epoch !== (l?.epoch ?? 0)) p.hits = n; // another clock: go on from here
    p.epoch = l?.epoch ?? 0;
    return n;
  }
  /** hits of the slide since the last call (frame or timer), from the clock, so none is lost or counted twice: each one of a RUN press floats "+pcs per stroke" */
  function stepHits(now: number) {
    if (!liveOn) return;
    lines.tempo(now);
    for (const r of recs.values()) {
      const p = r.press;
      if (!p || !r.it) continue;
      const n = hitsNow(r, p, now / 1000);
      const add = n - p.hits;
      if (add <= 0) continue;
      p.hits = n;
      // the badge number stays the real figure (never invented); back from a hidden tab (add > 1) nothing floats
      if (add === 1 && r.seen && r.it?.state === "RUN" && !liveStale && !r.it.quiet && r.it.ct > 0) {
        floatUp(r, p.cyc.cav);
        p.fl = now;
      }
    }
  }
  // number tween · true = something still moves on screen
  function stepPress(now: number) {
    if (!liveOn) return false;
    stepHits(now);
    let busy = false;
    for (const r of recs.values()) {
      const p = r.press;
      if (!p) continue;
      if (p.at >= 0 && p.count !== null) {
        const q = Math.max(0, (now - p.at) / 700);
        p.disp = Math.round(p.from + (p.count - p.from) * easeOutExpo(q));
        if (q >= 1) p.at = -1;
        else busy = true;
        paintCount(r, p);
      }
    }
    return busy;
  }
  // "+n" follows its badge (only the wrapper moves here, the float itself is a compositor animation)
  function placePlus(now: number) {
    let busy = false;
    for (const f of plus) {
      if (!f.r) continue;
      if (now >= f.end || f.r.lb.shown <= 0) {
        f.r = null;
        f.el.style.visibility = "hidden";
        continue;
      }
      busy = true;
      f.el.style.transform = `translate3d(${(f.r.lb.x + f.r.lb.w / 2 + 6).toFixed(1)}px,${(f.r.lb.y - 10).toFixed(1)}px,0)`;
    }
    return busy;
  }
  // count line near, one line in the whole-plant view; all writes first, then one measuring pass
  function layoutBadges() {
    let any = false;
    for (const r of recs.values()) {
      const p = r.press;
      if (p) {
        const two = !!region || camera.position.distanceTo(r.lb.p) < (p.two ? 150 : 135);
        if (two !== p.two) {
          p.two = two;
          p.line.style.display = two ? "" : "none";
          r.lb.el.style.borderRadius = two ? "11px" : "999px";
          r.resize = true;
        }
      }
      if (r.resize) any = true;
    }
    if (!any) return;
    for (const r of recs.values()) {
      if (!r.resize) continue;
      r.resize = false;
      r.lb.w = r.lb.el.offsetWidth;
      r.lb.h = r.lb.el.offsetHeight;
      r.lb.x = -1e4; // place it again with the new size
    }
  }
  // no frame loop running: one timer to the next thing that happens (stroke of a press on screen)
  let wakeT = 0;
  function schedWake() {
    clearTimeout(wakeT);
    wakeT = 0;
    if (!liveOn || disposed || offscreen || lost || document.hidden) return;
    const t = performance.now() / 1000;
    let d = Infinity;
    for (const r of recs.values()) {
      const p = r.press;
      if (!p || !r.it) continue;
      const line = lines.clockOf(r.i);
      if (r.seen && !line && runs(r.i)) d = Math.min(d, untilStroke(p.cyc, t));
      if (r.seen && runs(r.i)) d = Math.min(d, line ? 0.5 : untilHit(p.cyc, t)); // a line off screen: the number may come half a second late
    }
    if (d < Infinity) wakeT = window.setTimeout(wake, d * 1000 + 6);
  }
  function wake() {
    wakeT = 0;
    if (raf || disposed || offscreen || lost || document.hidden) return; // a running loop counts by itself and plans the next wake-up
    const now = performance.now();
    stepHits(now);
    for (const r of recs.values()) if (r.seen && r.press && !lines.clockOf(r.i) && runs(r.i) && inStroke(r.press.cyc, now / 1000)) invalidate();
    if (!raf) schedWake();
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
  let touched = false; // the user (or a fly) moved the camera: a resize must not re-frame it any more
  let locked = false; // lockAngle
  let insetR = 0;
  let insetB = 0;
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  // visible part of the canvas (the info panel covers the right / bottom edge)
  const fx = () => Math.max(0.35, (vw - insetR) / vw);
  const fy = () => Math.max(0.35, (vh - insetB) / vh);
  // distance that fits a w x d floor rectangle seen from azimuth-aligned pitch el (w across the screen)
  const fitDist = (w: number, d: number, el = EL) => Math.max(w / 2 / (TAN * (vw / vh) * fx()), (d * Math.sin(el)) / 2 / (TAN * fy())) * 1.12;
  // distance that fits a sphere of radius r in the visible part, from any angle
  const fitSphere = (r: number) => {
    const t = Math.min(TAN * fy(), TAN * (vw / vh) * fx());
    return r * Math.sqrt(1 + 1 / (t * t)) * 1.5; // ~65% of the visible height: whole machine + its surroundings
  };
  const azimuth = () => Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  const elevation = () => {
    const dx = camera.position.x - controls.target.x;
    const dz = camera.position.z - controls.target.z;
    return Math.atan2(camera.position.y - controls.target.y, Math.hypot(dx, dz));
  };
  // fly in spherical coordinates around the target (distance eased in log space): no swing / dip on the way in
  function flyTo(target: THREE.Vector3, dist: number, az = azimuth(), dur = 0.9, el = locked ? LOCK_EL : EL) {
    touched = true;
    const a0 = azimuth();
    let da = az - a0;
    da = Math.atan2(Math.sin(da), Math.cos(da)); // shortest turn
    fly = {
      t0: controls.target.clone(),
      t1: target.clone(),
      a0,
      a1: a0 + da,
      e0: elevation(),
      e1: el,
      d0: camera.position.distanceTo(controls.target),
      d1: clamp(dist, controls.minDistance, controls.maxDistance),
      start: performance.now(),
      dur: (reduce ? 0.2 : dur) * 1000,
    };
    invalidate();
  }
  const placeCam = (target: THREE.Vector3, dist: number, az: number) => {
    const el = locked ? LOCK_EL : EL;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(dir, dist);
    controls.update();
    invalidate();
  };
  // lockAngle: canteen at the left front, factories going up to the right · upright screen: turned further the same way,
  // a narrow phone leans less (the full lean would push the plant far away)
  const lockAz = () => (vh > vw ? -Math.PI / 2 + (vw / vh < 0.65 ? LOCK_TURN / 2 : LOCK_TURN) : -LOCK_TURN);
  // nearest view at the locked angle that holds a floor rectangle between the page's toolbar (170 px with a pin's head) and the other edges
  function lockView(b: { x0: number; x1: number; z0: number; z1: number }) {
    const az = lockAz();
    const back = new THREE.Vector3(Math.sin(az) * Math.cos(LOCK_EL), Math.sin(LOCK_EL), Math.cos(az) * Math.cos(LOCK_EL));
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    const up = new THREE.Vector3().crossVectors(back, right);
    const side = Math.max(0.3, 1 - 32 / vw) * TAN * (vw / vh);
    const top = Math.max(0.3, 1 - 340 / vh) * TAN;
    const bottom = Math.max(0.3, 1 - 48 / vh) * TAN;
    // each screen edge is a plane through the camera: the corner that pushes it out most decides
    let r = -Infinity, l = -Infinity, u = -Infinity, d = -Infinity;
    for (const x of [b.x0, b.x1])
      for (const z of [b.z0, b.z1]) {
        const p = new THREE.Vector3(x, 0, z);
        const [px, py, pz] = [p.dot(right), p.dot(up), p.dot(back)];
        r = Math.max(r, px + side * pz);
        l = Math.max(l, -px + side * pz);
        u = Math.max(u, py + top * pz);
        d = Math.max(d, -py + bottom * pz);
      }
    const h = Math.max((r + l) / (2 * side), (u + d) / (top + bottom)); // camera position along right / up / back
    const eye = right.multiplyScalar((r - l) / 2).addScaledVector(up, (u - top * h - d + bottom * h) / 2).addScaledVector(back, h);
    const dist = eye.y / back.y;
    return { target: eye.addScaledVector(back, -dist).setY(0), dist, az };
  }
  const defaultView = () => {
    // portrait screen (tablet / phone upright): turn 90° so the long plant runs top -> bottom
    // landscape: camera north (+Z) looking south, so FACTORY 1 is on the left and FACTORY 10 on the right
    if (locked) return lockView(SITE);
    const portrait = vh > vw;
    const az = portrait ? Math.PI / 2 : 0;
    const d = portrait ? fitDist(PD - 6, PW + 10) : fitDist(PW + 10, PD - 6);
    return { target: new THREE.Vector3(CX, 0, CZ), dist: d, az };
  };
  function resetView(instant = false) {
    setRegion(null, 0.9);
    const v = defaultView();
    controls.maxDistance = Math.max(460, v.dist * 1.3);
    if (instant) placeCam(v.target, v.dist, v.az);
    else flyTo(v.target, v.dist, v.az);
  }
  function stepFly(now: number) {
    if (!fly) return false;
    const p = easeOutExpo(Math.max(0, (now - fly.start) / fly.dur)); // rAF time can be a hair before performance.now()
    controls.target.lerpVectors(fly.t0, fly.t1, p);
    const d = fly.d0 * Math.pow(fly.d1 / fly.d0, p);
    const a = fly.a0 + (fly.a1 - fly.a0) * p;
    const e = fly.e0 + (fly.e1 - fly.e0) * p;
    camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(controls.target);
    if (p >= 1) fly = null;
    return true;
  }
  // panel inset = lens shift (setViewOffset), eased like the panel instead of jumping; orbit stays around the machine
  let offX = 0;
  let offY = 0;
  let offAnim: { x0: number; y0: number; start: number } | null = null;
  function applyOffset() {
    if (offX || offY) camera.setViewOffset(vw, vh, offX, offY, vw, vh);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function stepOffset(now: number) {
    if (!offAnim) return false;
    const p = easeOutExpo(Math.max(0, (now - offAnim.start) / (reduce ? 1 : 450)));
    offX = offAnim.x0 + (insetR / 2 - offAnim.x0) * p;
    offY = offAnim.y0 + (insetB / 2 - offAnim.y0) * p;
    if (p >= 1) offAnim = null;
    applyOffset();
    return true;
  }
  // near / far follow the orbit distance: no clipping up close, depth precision far out
  let nearD = 0;
  function fitClip() {
    const d = camera.position.distanceTo(controls.target);
    // haze starts behind what we look at: the whole-plant view keeps its colours on every screen size
    const fog = scene.fog as THREE.Fog;
    fog.near = Math.max(180, d * 1.25);
    fog.far = fog.near + 340;
    if (Math.abs(d - nearD) < nearD * 0.15) return;
    nearD = d;
    camera.near = clamp(d * 0.02, 0.05, 4);
    camera.far = Math.max(900, d * 6);
    camera.updateProjectionMatrix();
  }
  // frame one machine: whole world bbox + margin in the visible part, fixed 40° pitch, keep the user's azimuth
  const EL_M = (40 * Math.PI) / 180;
  let framed = -1;
  function frameMachine(i: number, dur = 0.7) {
    framed = i;
    // live press: stop in front of the slide (its own +z), turned a little to the side of its bin, so stroke and bin both show
    const p = liveOn ? recs.get(i)?.press : null;
    const front = M[i].rotY;
    const bin = lines.binOf(i);
    const turn = p ? 0.5 * (bin ? Math.sign(Math.sin(Math.atan2(bin.x - wc[i].x, bin.z - wc[i].z) - front) || 1) : 1) : 0;
    flyTo(wc[i], frameDist(i), p ? front + turn : azimuth(), dur, p ? EL_M * 0.6 : EL_M);
  }
  const frameDist = (i: number) => clamp(fitSphere(Math.max(1.6, wsz[i].length() / 2)), controls.minDistance, controls.maxDistance);
  // the visible area changed mid-flight (panel opened): move the END of the running fly and rebase its start so the
  // pose at the current progress stays exactly where it is -> same timing and speed curve, no restart, no jump
  function retargetFly(i: number) {
    if (!fly) return;
    const p = easeOutExpo(Math.max(0, (performance.now() - fly.start) / fly.dur));
    if (p > 0.9) return frameMachine(i, 0.35);
    const k = 1 / (1 - p);
    const rebase = (now: number, to: number) => (now - to * p) * k; // start value s.t. lerp(start, to, p) = now
    const lnNow = Math.log(fly.d0) + (Math.log(fly.d1) - Math.log(fly.d0)) * p;
    const ln1 = Math.log(frameDist(i));
    fly.d0 = Math.exp(rebase(lnNow, ln1));
    fly.d1 = Math.exp(ln1);
    fly.t0.lerp(fly.t1, p); // target now
    fly.t0.multiplyScalar(k).addScaledVector(wc[i], -p * k);
    fly.t1.copy(wc[i]);
  }

  /* ---------- selection / animation ---------- */
  let sel = -1;
  let playAll = false; // playOne = the machines that do the opposite of it
  const playOne = new Set<number>();
  const idxOf = new Map(MACHINES.map((m, i) => [m.id, i]));
  function emitSelect() {
    if (sel < 0) return emit("select", null);
    const e = cache.get(M[sel].file);
    emit("select", { id: M[sel].id, motion: e ? !!(e.mv || e.lt || e.mx || e.arm) || lines.lineOf(sel).length > 1 : noDetail(M[sel].file) ? false : null });
  }
  function setSel(i: number) {
    if (i >= 0 && PROP_ID.has(M[i].id)) for (const a of atts) if (a.ids?.has(M[i].id)) a.at ??= groupByProp(a.geo!, a.own!, [...a.ids]); // now, not in the middle of the first drag
    if (i === sel) return;
    sel = i;
    applyShellVis();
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
    if (playAll && conveyor.near(camera.position, frustum)) return true;
    for (const i of shown.keys()) if (wants(i)) return true;
    return false;
  }
  function wants(i: number) {
    return playAll !== playOne.has(i);
  }
  // live mode: only machines that really RUN move (data late = we do not know, so nothing moves)
  const runs = (i: number) => (liveOn ? !reduce && !liveStale && recs.get(i)?.it?.state === "RUN" : wants(i));
  const frustum = new THREE.Frustum();
  const viewProj = new THREE.Matrix4();
  let wasAnimating = false;
  const lines = createPlay(plantRoot as unknown as THREE.Scene, M, wbox, (i) => shown.get(i)?.play, (i) => runs(i) && (!liveOn || M[i].cat === "PRESS"), (i) => (liveOn ? (recs.get(i)?.press?.cyc.period ?? 0) : 0), equipment, matStatic, propNow, () => liveOn);
  const conveyor = createBoxes(plantRoot as unknown as THREE.Scene, M, boxMat, equipment);
  const joints = newJoints();
  // returns true while something on screen still moves (keeps the frame loop alive)
  function animate(now: number, dt: number) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const on = !liveOn && animating();
    const t = now / 1000;
    let busy = on;
    let belt = on && playAll; // conveyor: no data of its own, live it runs while any machine does
    if (liveOn)
      for (const r of recs.values()) {
        r.seen = shown.has(r.i) && frustum.intersectsBox(wbox[r.i]);
        belt ||= runs(r.i);
      }
    const step = reduce ? 1 : Math.min(dt, 50) / 600; // start / stop in 0.6 s: the mover glides back to rest, no snap
    if (conveyor.near(camera.position, frustum)) busy = conveyor.step(now, step, belt) || busy;
    else if (!belt) conveyor.stop();
    if (on || lines.ready()) busy = lines.step(now, step, !!grab, frustum) || busy;
    for (const [i, s] of shown) {
      if (lines.has(i)) {
        s.k = 0; // the line moves it
        continue;
      }
      if (!s.mover && !s.play.rider && !s.play.arm) continue;
      const run = runs(i);
      if (!run && s.k === 0) continue;
      const r = liveOn ? recs.get(i) : undefined;
      if (r && !r.seen) continue;
      const cyc = r?.press?.cyc; // real press: own cycle from the job's CT, waits at the top between strokes (nothing to draw then)
      if (cyc && !inStroke(cyc, t)) s.k = run ? 1 : 0;
      else {
        s.k = clamp(s.k + (run ? step : -step), 0, 1);
        busy = true;
      }
      const k = s.k * s.k * (3 - 2 * s.k);
      const ph = phase[i];
      if (s.play.arm) {
        // in no line: a small move of the whole arm
        if (s.k === 1 && !frustum.intersectsBox(wbox[i])) continue;
        idle(s.play.arm.rig, t, ph, joints);
        poseArm(s.play, joints, k * lines.room(i), 0);
        continue;
      }
      if (s.kind === "press" || s.play.rider) {
        const p = (t / 1.5 + ph / (Math.PI * 2)) % 1; // 40 SPM, 15% dwell at the top
        const down = k * (cyc ? 0.25 * strokeAt(cyc, t) : p < 0.15 ? 0 : 0.125 * (1 - Math.cos(((p - 0.15) / 0.85) * Math.PI * 2)));
        if (s.mover) s.mover.position.y = s.rest.y - down;
        if (s.play.rider) s.play.rider.position.y = -down; // upper die, stripes, labels
        continue;
      }
      if (!s.mover) continue;
      s.mover.position.copy(s.rest);
      if (s.kind === "robot") s.mover.rotation.y = k * THREE.MathUtils.degToRad(35) * Math.sin(t * Math.PI * 0.5 + ph);
      else if (s.kind === "cnc") s.mover.position.x += k * 0.08 * Math.sin(t * Math.PI * 0.8 + ph);
    }
    if (on || wasAnimating) {
      const k = on ? 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2.4)) : 1;
      for (const st of ["RUN", "IDLE", "STOP"] as const) matLight[st].color.setHex(STATUS_HEX[st]).multiplyScalar(st === "RUN" ? Math.max(k, 0.85) : k);
    }
    wasAnimating = on;
    return busy;
  }

  /* ---------- render loop (on demand) ---------- */
  let raf = 0;
  let disposed = false;
  let offscreen = false;
  let lost = false;
  let lastT = 0;
  let slow = 0;
  let fast = 0;
  let retried = false;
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
    if (stepBox(now)) active = true;
    if (stepOffset(now)) active = true;
    if (controls.update()) active = true;
    const tx = controls.target.x;
    const tz = controls.target.z;
    controls.target.x = clamp(tx, PLANT.x0 - 45, PLANT.x1 + 45);
    controls.target.z = clamp(tz, PLANT.z0 - 30, PLANT.z1 + 15);
    if (locked) {
      // the camera stops with its target, or the edge of the site would turn the view
      camera.position.x += controls.target.x - tx;
      camera.position.z += controls.target.z - tz;
    }
    if (holdRegion()) active = true;
    const moveTol = Math.max(0.5, camera.position.distanceTo(controls.target) * 0.02);
    if (lodDirty || camera.position.distanceTo(lastLodPos) > moveTol || controls.target.distanceTo(lastLodTgt) > moveTol) updateLod();
    stepScale();
    if (stepFlow(now)) active = true;
    if (stepHot(dt)) active = true;
    if (stepCanopy(dt)) active = true;
    stepShape();
    placeTop();
    if (lodDirty) active = true; // more models waiting to be shown
    if (ringT >= 0) {
      const p = (now - ringT) / 300;
      ring.scale.setScalar(ring.userData.r * (1 + 0.08 * Math.sin(Math.min(p, 1) * Math.PI)));
      if (p >= 1) ringT = -1;
      else active = true;
    }
    if (animate(now, dt)) active = true;
    if (stepPress(now)) active = true;
    fitClip();
    renderer.render(scene, camera);
    if (placeLabels()) active = true;
    placePins();
    if (placePlus(now)) active = true;
    if (!farKick) {
      // far LODs + shell after the first frame is on screen, in idle time
      farKick = true;
      if (window.requestIdleCallback) window.requestIdleCallback(startFar, { timeout: 600 });
      else setTimeout(startFar, 200);
    }
    // AUTO: 20 slow frames (> 24 ms) while moving -> drop to LOW
    if (dt < 100 && quality === "AUTO" && autoLevel !== "LOW") {
      slow = dt > 24 ? slow + 1 : Math.max(0, slow - 1);
      if (slow >= 20) {
        autoLevel = "LOW";
        slow = 0;
        applyQuality();
      }
    } else if (quality === "AUTO" && autoLevel === "LOW" && !phone && !retried && dt < 100) {
      // the slow frames were often only the loading: one way back, when 2 s of frames are fast
      fast = dt < 14 ? fast + 1 : 0;
      if (fast >= 120) {
        retried = true;
        autoLevel = "MID";
        applyQuality();
      }
    }
    // controls "change" inside this tick may already have queued one via invalidate(): never queue two
    if (active && !raf) raf = requestAnimationFrame(tick);
    if (!raf) schedWake();
  }
  function resize() {
    const host = canvas.parentElement ?? canvas;
    vw = Math.max(1, host.clientWidth);
    vh = Math.max(1, host.clientHeight);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    applyOffset();
    controls.maxDistance = Math.max(460, defaultView().dist * 1.3);
    if (!touched) resetView(true); // page layout still settling after mount
    else if (locked) {
      // screen turned (tablet / phone): the fixed angle of the new orientation
      const az = lockAz();
      if (Math.abs(azimuth() - az) > 0.01 && !(fly && Math.abs(fly.a1 - az) < 0.01)) {
        fly = null;
        placeCam(controls.target.clone(), camera.position.distanceTo(controls.target), az);
      }
    }
    invalidate();
  }

  /* ---------- MODEL LINE master overlay: zone tints, machine marks, pins, flow lines (nothing of it exists until it is set) ---------- */
  // every kind = one InstancedMesh of a unit shape · line width follows the camera distance in steps, so lines read near and far
  type Layer = { mesh: THREE.InstancedMesh | null; geo: THREE.BufferGeometry; mat: THREE.Material; order: number };
  const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const overlayMat = (opacity: number, offset: number) =>
    keep(new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset * 2 }));
  const layerOf = (geo: THREE.BufferGeometry, mat: THREE.Material, order: number): Layer => ({ mesh: null, geo, mat, order });
  const headGeo = keep(new THREE.BufferGeometry());
  headGeo.setAttribute("position", new THREE.Float32BufferAttribute([0.5, 0, 0, -0.5, 0, -0.5, -0.22, 0, 0, 0.5, 0, 0, -0.22, 0, 0, -0.5, 0, 0.5], 3));
  const hullGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const pinParts = [new THREE.ConeGeometry(0.4, 1.3, 16).rotateX(Math.PI).translate(0, 0.65, 0), new THREE.SphereGeometry(0.5, 18, 12).translate(0, 1.45, 0)];
  const pinGeo = keep(mergeGeometries(pinParts, false)!);
  pinParts.forEach((g) => g.dispose());
  // areas of the zones (any shape) = one merged mesh per layer, vertex colours, rebuilt only when they change
  type Sheet = { mesh: THREE.Mesh | null; mat: THREE.MeshBasicMaterial; order: number; y: number };
  const sheetOf = (opacity: number, offset: number, order: number, y: number): Sheet => {
    const mat = overlayMat(opacity, offset);
    mat.vertexColors = true;
    return { mesh: null, mat, order, y };
  };
  const tints = sheetOf(0.2, 6, 1, 0.075);
  const rims = sheetOf(0.9, 7, 2, 0.085);
  const editTint = sheetOf(0.28, 8, 3, 0.09); // the area with handles: the only one rebuilt while it is dragged
  const editRim = sheetOf(1, 9, 4, 0.095);
  type Tris = { tris: XZ[]; c: string }[];
  function writeTris(g: THREE.BufferGeometry, list: Tris, y: number) {
    const [pos, col] = [g.attributes.position as THREE.BufferAttribute, g.attributes.color as THREE.BufferAttribute];
    let k = 0;
    for (const { tris, c } of list) {
      tmpC.set(c);
      for (const p of tris) {
        pos.setXYZ(k, p.x, y, p.z);
        col.setXYZ(k++, tmpC.r, tmpC.g, tmpC.b);
      }
    }
    pos.needsUpdate = col.needsUpdate = true;
    g.setDrawRange(0, k);
  }
  function trisGeo(n: number) {
    const g = new THREE.BufferGeometry();
    for (const a of ["position", "color"]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }
  function paint(l: Sheet, list: Tris) {
    const n = list.reduce((v, q) => v + q.tris.length, 0);
    if (n && (!l.mesh || l.mesh.geometry.attributes.position.count < n)) {
      const g = trisGeo(Math.ceil(n * 1.5));
      if (l.mesh) {
        l.mesh.geometry.dispose();
        l.mesh.geometry = g;
      } else {
        l.mesh = new THREE.Mesh(g, l.mat);
        l.mesh.frustumCulled = false;
        l.mesh.renderOrder = l.order;
        scene.add(l.mesh);
      }
    }
    if (!l.mesh) return;
    l.mesh.visible = n > 0;
    if (n) writeTris(l.mesh.geometry, list, l.y);
    invalidate();
  }
  const spots = layerOf(flat, overlayMat(0.75, 8), 2);
  const ribbonEdge = layerOf(flat, overlayMat(1, 8), 3); // white edge: the line stays readable on a tint of its own colour
  const headEdge = layerOf(headGeo, overlayMat(1, 8), 3);
  const ribbon = layerOf(flat, overlayMat(1, 9), 4);
  const heads = layerOf(headGeo, overlayMat(1, 10), 5);
  const hulls = layerOf(hullGeo, keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false, fog: false })), 6);
  const drawFill = layerOf(flat, overlayMat(0.3, 11), 7);
  const drawRim = layerOf(flat, overlayMat(1, 12), 8);
  const pins = layerOf(pinGeo, keep(new THREE.MeshLambertMaterial({ fog: false })), 0);
  function fill(l: Layer, n: number, put: (k: number) => void) {
    if (n && (!l.mesh || l.mesh.instanceMatrix.count < n)) {
      if (l.mesh) {
        scene.remove(l.mesh);
        l.mesh.dispose();
      }
      l.mesh = new THREE.InstancedMesh(l.geo, l.mat, Math.ceil(n * 1.5));
      l.mesh.frustumCulled = false;
      l.mesh.renderOrder = l.order;
      scene.add(l.mesh);
    }
    if (!l.mesh) return;
    l.mesh.visible = n > 0;
    l.mesh.count = n;
    for (let k = 0; k < n; k++) {
      put(k); // writes tmpM + tmpC
      l.mesh.setMatrixAt(k, tmpM);
      l.mesh.setColorAt(k, tmpC);
    }
    l.mesh.instanceMatrix.needsUpdate = true;
    if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true;
    invalidate();
  }
  type Tile = { b: Box; c: string };
  const fillTiles = (l: Layer, list: Tile[], y: number) =>
    fill(l, list.length, (k) => {
      const { b, c } = list[k];
      tmpM.makeScale(b.x1 - b.x0, 1, b.z1 - b.z0).setPosition((b.x0 + b.x1) / 2, y, (b.z0 + b.z1) / 2);
      tmpC.set(c);
    });
  const rimOf = ({ b, c }: Tile, t: number): Tile[] => [
    { c, b: { ...b, x1: b.x0 + t } },
    { c, b: { ...b, x0: b.x1 - t } },
    { c, b: { ...b, x0: b.x0 + t, x1: b.x1 - t, z1: b.z0 + t } },
    { c, b: { ...b, x0: b.x0 + t, x1: b.x1 - t, z0: b.z1 - t } },
  ];
  let lineW = 0.5; // metres
  function stepScale() {
    if (!dbZones.length && !flows.length && !marks.points.length && pick?.mode !== "area") return;
    const w = clamp(camera.position.distanceTo(controls.target) * 0.0042, 0.16, 2);
    if (w < lineW * 1.2 && w > lineW / 1.2) return;
    lineW = w;
    drawZones();
    drawPins();
    drawFlows();
  }

  // DOM labels of zones / pins: kept by id, only new or changed ones are touched (no flash while editing)
  const zoneLabels = new Map<string, Label>();
  const pinLabels = new Map<string, Label>();
  function syncLabels(own: Map<string, Label>, list: { id: string; text: string; x: number; y: number; z: number; color: string }[]) {
    const ids = new Set(list.map((x) => x.id));
    for (const [id, lb] of own) {
      if (ids.has(id)) continue;
      lb.el.remove();
      labelOf.delete(lb.el);
      labels.splice(labels.indexOf(lb), 1);
      own.delete(id);
    }
    for (const it of list) {
      let lb = own.get(it.id);
      if (!lb) {
        own.set(it.id, (lb = addLabel(it.id, "", it.x, it.z, 1)));
        if (own === subLabels) lb.el.style.cssText += "font-size:9.5px;padding:1px 7px"; // same look as its zone, a little smaller
      }
      lb.p.set(it.x, it.y, it.z);
      lb.el.style.borderColor = it.color;
      lb.el.style.borderLeftWidth = "6px";
      if (lb.el.textContent !== it.text) {
        lb.el.textContent = it.text;
        lb.w = lb.el.offsetWidth;
        lb.h = lb.el.offsetHeight;
      }
      lb.on = labelOn(lb);
    }
    invalidate();
  }

  let dbZones: EngineZone[] = [];
  // zone under the pointer: frame + tint fade in, out on leave · two slots = the old one fades out while the new one fades in
  type Hot = { id: string; sub: number | "all" }; // sub = index in subs, -1 = only the zone
  type Slot = { tint: Sheet; rim: Sheet; hot: Hot | null; op: number };
  const slotOf = (): Slot => ({ tint: sheetOf(0, 6, 1, 0.075), rim: sheetOf(0, 7, 2, 0.085), hot: null, op: 0 });
  const slots = [slotOf(), slotOf()];
  const sameHot = (a: Hot | null, b: Hot | null) => a?.id === b?.id && a?.sub === b?.sub;
  let hot: Hot | null = null;
  let touch = window.matchMedia?.("(hover: none)").matches ?? false;
  const subLabels = new Map<string, Label>();
  const subOf = new Map<string, { z: EngineZone; k: number }>(); // label id = subKey -> sub zone
  const showZone: Record<ZonePart, boolean> = { zones: true, subs: true };
  // the area with handles is drawn from what the hand holds, the page's zones follow a frame later
  const partsOf = (z: EngineZone) => zoneParts(z).map((a) => (z.always && se && a.key === se.key ? { ...a, shape: se.shape, box: shapeBox(se.shape) } : a));
  /** k = index in zoneParts: the areas of the zone, then its sub zones */
  const inView = (z: EngineZone, k: number, b: Box) => {
    if (!region) return true;
    if (region.zone) return region.id === z.id || region.id === subKey(z.id, k - z.boxes.length);
    const x = (b.x0 + b.x1) / 2;
    const zz = (b.z0 + b.z1) / 2;
    return x >= region.x0 && x <= region.x1 && zz >= region.z0 && zz <= region.z1;
  };
  const subLabelOn = (id: string) => {
    const { z, k } = subOf.get(id)!;
    return (z.always || showZone.subs) && inView(z, z.boxes.length + k, z.subs![k].box);
  };
  const WHITE = new THREE.Color("#ffffff");
  const pale = (c: string) => `#${tmpC.set(c).lerp(WHITE, 0.6).getHexString()}`;
  type Patch = { s: Shape; c: string };
  const patchesOf = (z: EngineZone, sub: Hot["sub"]): Patch[] =>
    partsOf(z).flatMap((a, k) => {
      const i = k - z.boxes.length;
      if (!inView(z, k, a.box) || (z.always ? !!se && a.key === se.key : !showZone[i < 0 ? "zones" : "subs"])) return [];
      if (i < 0) return [{ s: a.shape, c: sub === "all" || sub < 0 ? z.color : pale(z.color) }]; // a sub zone stands out from its zone
      return sub === "all" || sub === i ? [{ s: a.shape, c: z.color }] : [];
    });
  function drawPatches(tint: Sheet, rim: Sheet, list: Patch[]) {
    const lines = list.map(({ s, c }) => ({ o: outline(s), c, s }));
    paint(tint, lines.map(({ o, c }) => ({ tris: innerTris(o), c })));
    paint(
      rim,
      lines.map(({ o, c, s }) => {
        const round = o.reduce((n, p, i) => n + Math.hypot(p.x - o[(i + 1) % o.length].x, p.z - o[(i + 1) % o.length].z), 0);
        return { tris: bandTris(o, inset(o, Math.min(lineW * 0.5, shapeSize(s) / (round || 1)))), c }; // never wider than a narrow area
      }),
    );
  }
  function drawSlot(s: Slot) {
    const z = s.hot && dbZones.find((q) => q.id === s.hot!.id);
    drawPatches(s.tint, s.rim, z && !z.always ? patchesOf(z, s.hot!.sub) : []);
  }
  const drawEdit = () => drawPatches(editTint, editRim, se ? [{ s: se.shape, c: se.color }] : []);
  function drawZones() {
    drawPatches(tints, rims, dbZones.filter((z) => z.always).flatMap((z) => patchesOf(z, "all")));
    slots.forEach(drawSlot);
    drawEdit();
  }
  function setHot(h: Hot | null) {
    if (sameHot(h, hot)) return;
    hot = h;
    if (h && !slots.some((s) => sameHot(s.hot, h))) {
      const s = slots[0].op <= slots[1].op ? slots[0] : slots[1]; // the fainter one is taken over
      s.hot = h;
      s.op = 0;
      s.tint.mat.opacity = s.rim.mat.opacity = 0;
      drawSlot(s);
    }
    invalidate();
  }
  function stepHot(dt: number) {
    let busy = false;
    for (const s of slots) {
      if (!s.hot) continue;
      const on = sameHot(s.hot, hot);
      if (s.op === (on ? 1 : 0)) {
        if (on) continue;
        s.hot = null;
        drawSlot(s);
        continue;
      }
      s.op = reduce ? (on ? 1 : 0) : clamp(s.op + ((on ? 1 : -1) * Math.min(dt, 34)) / 200, 0, 1); // dt is long after a rest
      s.tint.mat.opacity = 0.2 * s.op;
      s.rim.mat.opacity = 0.9 * s.op;
      busy = true;
    }
    return busy;
  }
  function setZones(zones: EngineZone[] | null) {
    dbZones = zones ?? [];
    dbSpots.clear();
    subOf.clear();
    const names: Parameters<typeof syncLabels>[1] = [];
    const subNames: typeof names = [];
    const factoryAt = (x: number, zz: number) => BAYS.filter((q) => x >= q.x0 && x <= q.x1 && zz >= q.z0 && zz <= q.z1).sort((p, q) => (p.x1 - p.x0) * (p.z1 - p.z0) - (q.x1 - q.x0) * (q.z1 - q.z0))[0]?.id;
    for (const z of dbZones) {
      const parts = partsOf(z);
      const all: Box[] = parts.map((a) => a.box);
      z.subs?.forEach((s, k) => {
        const id = subKey(z.id, k);
        const { box: q, shape } = parts[z.boxes.length + k];
        const [x, zz] = [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2];
        subOf.set(id, { z, k });
        dbSpots.set(id, { ...q, id, shape, parts: [shape], factory: factoryAt(x, zz) });
        subNames.push({ id, text: s.name, x, y: 0.5, z: zz, color: z.color });
      });
      for (const id of z.machineIds) {
        const i = idxOf.get(id);
        if (i !== undefined) all.push({ x0: wbox[i].min.x, x1: wbox[i].max.x, z0: wbox[i].min.z, z1: wbox[i].max.z });
      }
      if (!all.length) continue;
      const b: Box = { x0: Math.min(...all.map((q) => q.x0)), x1: Math.max(...all.map((q) => q.x1)), z0: Math.min(...all.map((q) => q.z0)), z1: Math.max(...all.map((q) => q.z1)) };
      const at = z.boxes.length ? all[0] : b; // label on its first area: the middle of an L-shaped zone can lie outside it
      const x = (at.x0 + at.x1) / 2;
      const zz = (at.z0 + at.z1) / 2;
      dbSpots.set(z.id, { ...b, id: z.id, factory: factoryAt(x, zz), ids: new Set(z.machineIds), parts: z.boxes.length ? [...parts.map((a) => a.shape), ...all.slice(parts.length).map(shapeOfBox)] : undefined });
      names.push({ id: z.id, text: z.name, x, y: 0.5, z: zz, color: z.color });
    }
    syncLabels(zoneLabels, names);
    syncLabels(subLabels, subNames);
    const rank = (lb: Label) => (lb.kind === 0 ? 0 : lb.kind === 2 ? 1 : subOf.has(lb.id) ? 3 : 2);
    labels.sort((a, b) => rank(a) - rank(b)); // collisions: factory > badge > zone > sub zone
    for (const lb of labels) if (lb.kind === 1) lb.on = labelOn(lb);
    if (region?.zone) setRegion(zoneOf(region.id) ? region.id : null, 0.3, true); // isolated zone changed (or gone)
    else if (!hold) drawZones(); // an area in the hand draws itself
  }

  let marks: { in: string[]; other: string[]; points: EnginePoint[] } = { in: [], other: [], points: [] };
  const OWN = "#2563eb";
  const OTHER = "#f97316";
  function drawMarks() {
    const on = (ids: string[], c: string) => ids.map((id) => [idxOf.get(id) ?? -1, c] as const).filter(([i]) => i >= 0 && !hid[i]);
    const list = [...on(marks.in, OWN), ...on(marks.other, OTHER)];
    fill(hulls, list.length, (k) => {
      const i = list[k][0];
      tmpM.makeScale(wsz[i].x + 0.3, wsz[i].y + 0.3, wsz[i].z + 0.3).setPosition(wc[i]);
      tmpC.set(list[k][1]);
    });
    fillTiles(spots, list.map(([i, c]) => ({ c, b: { x0: wbox[i].min.x - 0.6, x1: wbox[i].max.x + 0.6, z0: wbox[i].min.z - 0.6, z1: wbox[i].max.z + 0.6 } })), 0.08);
  }
  const pinSize = () => clamp(lineW * 3.4, 1, 4.5);
  function drawPins() {
    const s = pinSize();
    fill(pins, marks.points.length, (k) => {
      tmpM.makeScale(s, s, s).setPosition(marks.points[k].x, 0.05, marks.points[k].z);
      tmpC.set(marks.points[k].color);
    });
    syncLabels(pinLabels, marks.points.map((p, k) => ({ id: `pin:${k}`, text: p.name || p.type, x: p.x, y: s * 2.7, z: p.z, color: p.color })));
  }
  function setMarks(m: typeof marks | null) {
    marks = m ?? { in: [], other: [], points: [] };
    drawMarks();
    drawPins();
  }

  let flows: EngineFlow[] = [];
  let flowAt = -1; // start of the draw-in, -1 = all there
  let flowDur = 0;
  let bars: (Piece & { c: string })[] = []; // both sorted by f: the draw-in only raises the instance count
  let arrows: (Piece & { c: string })[] = [];
  function drawFlows() {
    const parts = flows.map((f) => ({ c: f.color, p: flowParts(f.points, f.style, lineW) }));
    const sorted = (k: "bars" | "arrows") => parts.flatMap(({ c, p }) => p[k].map((q) => ({ ...q, c }))).sort((a, b) => a.f - b.f);
    bars = sorted("bars");
    arrows = sorted("arrows");
    const put = (l: Layer, list: typeof bars, wide: number, y: number, edge = 0) =>
      fill(l, list.length, (k) => {
        const q = list[k];
        tmpM.makeRotationY(q.a).scale(tmpV.set(q.len + edge, 1, wide + edge)).setPosition(q.x, y, q.z);
        tmpC.set(edge ? "#ffffff" : q.c);
      });
    put(ribbonEdge, bars, lineW, 0.095, lineW * 0.6);
    put(headEdge, arrows, lineW * 2.8, 0.095, lineW * 1.1);
    put(ribbon, bars, lineW, 0.1);
    put(heads, arrows, lineW * 2.8, 0.11);
    if (flowAt >= 0) showFlow(0);
    return Math.max(0, ...parts.map((x) => x.p.length));
  }
  function showFlow(p: number) {
    const upTo = (list: typeof bars) => {
      const n = list.findIndex((q) => q.f > p);
      return n < 0 ? list.length : n;
    };
    const nb = upTo(bars);
    const na = upTo(arrows);
    for (const l of [ribbonEdge, ribbon]) if (l.mesh) l.mesh.count = nb;
    for (const l of [headEdge, heads]) if (l.mesh) l.mesh.count = na;
  }
  function stepFlow(now: number) {
    if (flowAt < 0) return false;
    const q = clamp((now - flowAt) / flowDur, 0, 1);
    showFlow(q * q * (3 - 2 * q));
    if (q >= 1) flowAt = -1;
    return true;
  }
  function setFlows(list: EngineFlow[], play = true) {
    flows = list;
    flowAt = play && !reduce && list.length ? performance.now() : -1;
    flowDur = clamp(drawFlows() * 25, 900, 3200); // 40 m/s
  }

  // pick = the page asks for a floor area or a spot
  type AnyHit = Box & PickHit & SurfaceHit;
  let pick: { mode: "area" | "line" | "point" | "surface"; cb: (v: AnyHit, b?: XZ | null, done?: boolean, free?: boolean) => void } | null = null;
  const drawing = () => pick?.mode === "area" || pick?.mode === "line";
  let drawFrom: { x: number; z: number; id: number } | null = null;
  const fingers = new Set<number>();
  const idleCursor = () => (pick ? "crosshair" : "");
  /** y = height of the level plane the pointer moves on */
  function floorAt(cx: number, cy: number, y = 0) {
    castFrom(cx, cy);
    ground.constant = -y;
    const hit = ray.ray.intersectPlane(ground, hitPt);
    ground.constant = 0;
    return hit ? { x: clamp(hitPt.x, OPEN[0], OPEN[1]), z: clamp(hitPt.z, OPEN[2], OPEN[3]) } : null;
  }
  function drawBox(b: Box | null) {
    const t = b ? [{ b, c: OWN }] : [];
    fillTiles(drawFill, t, 0.12);
    fillTiles(drawRim, t.flatMap((x) => rimOf(x, Math.min(lineW * 0.6, (x.b.x1 - x.b.x0) / 2, (x.b.z1 - x.b.z0) / 2))), 0.13);
  }
  function stopDraw() {
    const from = drawFrom;
    if (!from) return;
    drawFrom = null;
    drawBox(null);
    if (pick?.mode === "line") pick.cb(from as XZ as AnyHit, null, true, false); // given up
  }
  function pinAt(cx: number, cy: number) {
    const r = canvas.getBoundingClientRect();
    const s = pinSize();
    let best = -1;
    let bestD = 20; // px
    marks.points.forEach((p, k) => {
      for (const y of [s * 1.45, s * 0.6]) {
        lv.set(p.x, y, p.z).project(camera);
        const d = lv.z > 1 ? Infinity : Math.hypot((lv.x * 0.5 + 0.5) * r.width + r.left - cx, (-lv.y * 0.5 + 0.5) * r.height + r.top - cy);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
    });
    return best;
  }
  function pickPoint(cx: number, cy: number, lb: Label | null) {
    const k = lb && pinLabels.has(lb.id) ? [...pinLabels.keys()].indexOf(lb.id) : pinAt(cx, cy);
    const send = (v: PickHit) => pick?.cb(v as AnyHit);
    if (k >= 0) return send({ x: marks.points[k].x, z: marks.points[k].z, point: k });
    castFrom(cx, cy);
    const i = pickMachine();
    if (i >= 0) return send({ x: wc[i].x, z: wc[i].z, machineId: M[i].id });
    const p = floorAt(cx, cy);
    if (p) send(p);
  }
  const probe = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(undefined, farMat);
  function surfaceAt(cx: number, cy: number): SurfaceHit | null {
    castFrom(cx, cy);
    const open = (p: THREE.Vector3) => !region || (p.x >= box[0] && p.x <= box[1] && p.z >= box[2] && p.z <= box[3]); // the rest is clipped away
    const site = [...Object.values(shellNode), ...[...areas.values()].flatMap((a) => [a.near, a.far])].flat().filter((m) => m.visible);
    const hits: { point: THREE.Vector3; distance: number }[] = ray.intersectObjects(site, false).filter((h) => open(h.point));
    for (let i = 0; i < N; i++) {
      if (hid[i] || !M[i].file || !ray.ray.intersectBox(wbox[i], hitPt)) continue; // a prop is hit in its area
      const near = shown.get(i);
      const far = farMesh.get(M[i].file);
      if (near) hits.push(...ray.intersectObject(near.group));
      else if (far) {
        probe.geometry = far.geometry;
        probe.matrixWorld.copy(xf[i]);
        hits.push(...ray.intersectObject(probe));
      } else hits.push({ point: hitPt.clone(), distance: hitPt.distanceTo(ray.ray.origin) }); // still a plain block
    }
    const p = hits.length ? hits.reduce((a, b) => (b.distance < a.distance ? b : a)).point : ray.ray.intersectPlane(ground, hitPt);
    if (!p) return null;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return { x: r2(clamp(p.x, OPEN[0], OPEN[1])), y: r2(clamp(p.y, 0, 60)), z: r2(clamp(p.z, OPEN[2], OPEN[3])) };
  }
  const setPick = ((mode: "area" | "line" | "point" | "surface" | null, cb?: (v: AnyHit) => void) => {
    stopDraw();
    pick = mode && cb ? { mode, cb } : null;
    const area = drawing();
    controls.mouseButtons.LEFT = area ? null : locked ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    controls.touches.ONE = area ? null : locked ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    canvas.style.cursor = idleCursor();
    if (area && hover >= 0) onLeave();
  }) as Engine["setPick"];

  /* ---------- picking ---------- */
  const ray = new THREE.Raycaster();
  ray.layers.enableAll(); // the plant layer too
  const ndc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function castFrom(cx: number, cy: number) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  // machine hit = ray vs machine bounding boxes (cheap: no triangle raycast on 2M-tri models)
  // outer = the box the ray enters first, whatever stands in it · else, in the layout editor, a thing inside that box wins (a box on a shelf of a rack could not be taken off again: the rack was always picked)
  const pickHit = (i: number, skip?: number[]) => (dimmed(i) || hid[i] || (floorOnly && !flatOf(i)) || !mem[i] || skip?.includes(i) || !ray.ray.intersectBox(wbox[i], hitPt) ? Infinity : hitPt.distanceToSquared(ray.ray.origin));
  const volOf = (i: number) => wsz[i].x * wsz[i].y * wsz[i].z;
  const pickInside = (o: number, i: number) => volOf(i) < volOf(o) * 0.5 && wbox[o].containsPoint(wc[i]);
  function pickMachine(skip?: number[], outer = false): number {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < N; i++) {
      const dd = pickHit(i, skip);
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    return edit && !outer ? innerPick(best, N, (i) => pickHit(i, skip), pickInside) : best;
  }
  let tapZones = false;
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
  let pinch = false; // a second finger touched during this press
  function doHover() {
    hoverRaf = 0;
    if (disposed) return;
    castFrom(hx, hy);
    const p = ray.ray.intersectPlane(ground, hitPt);
    const only = region?.zone && (subOf.get(region.id)?.z.id ?? region.id);
    setHot(p && zoneUnder(p, only ? dbZones.filter((z) => z.id === only) : dbZones, showZone));
    if (locked || hoverTop()) return; // locked: machines are not hovered there
    const i = pickMachine();
    if (i !== hover) {
      hover = i;
      hoverBox.visible = i >= 0;
      if (i >= 0) placeBox(hoverBox, i, 0.15);
      canvas.style.cursor = i >= 0 && !drawing() ? (edit && i === sel ? "move" : "pointer") : idleCursor();
      invalidate();
    }
    emit("hover", i >= 0 ? M[i].id : null, hx, hy);
  }
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
    touch = e.pointerType === "touch";
    fly = null;
    fingers.add(e.pointerId);
    pinch = fingers.size > 1;
    if (!drawing()) return;
    stopDraw(); // a second finger moves the camera instead
    if (fingers.size > 1 || e.button !== 0) return;
    const p = floorAt(e.clientX, e.clientY);
    if (!p) return;
    drawFrom = { ...p, id: e.pointerId };
    canvas.setPointerCapture?.(e.pointerId); // let go beside the canvas: the draw still ends (or is given up), no ghost is left
  };
  /* ---------- handles: gizmo of the selected machine (setEdit) + the area being shaped (setShapeEdit) · always on top, same size on the screen ---------- */
  const topMat = () => keep(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
  const topV = new THREE.Vector3();
  /** metres of one screen pixel at a spot on the floor (camera matrices up to date) */
  const pxAt = (x: number, z: number, y = 0.1) => (2 * TAN * Math.max(0.1, -topV.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z)) / vh;
  const reach = (kind: string) => (kind === "mouse" ? 17 : 24); // px · a finger gets 48 px
  function nearest<T extends XZ & { y?: number }>(list: T[], cx: number, cy: number, max: number): T | null {
    const r = canvas.getBoundingClientRect();
    let best: T | null = null;
    for (const h of list) {
      topV.set(h.x, h.y ?? 0.1, h.z).project(camera);
      const d = topV.z > 1 ? Infinity : Math.hypot((topV.x * 0.5 + 0.5) * r.width + r.left - cx, (-topV.y * 0.5 + 0.5) * r.height + r.top - cy);
      if (d < max) [best, max] = [h, d];
    }
    return best;
  }
  /** resize cursor along the line a -> b as seen on the screen */
  function lineCursor(a: XZ, b: XZ) {
    topV.set(a.x, 0, a.z).project(camera);
    const [x, y] = [topV.x * vw, topV.y * vh];
    topV.set(b.x, 0, b.z).project(camera);
    const n = Math.round(Math.atan2(topV.y * vh - y, topV.x * vw - x) / (Math.PI / 4));
    return ["ew-resize", "nesw-resize", "ns-resize", "nwse-resize"][((n % 4) + 4) % 4];
  }
  const circle = (r: number, n = 40): XZ[] => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((i / n) * 2 * Math.PI), z: r * Math.sin((i / n) * 2 * Math.PI) }));
  const pts = (list: number[][], turn = 0): XZ[] => list.map(([x, z]) => ({ x: x * Math.cos(turn) - z * Math.sin(turn), z: x * Math.sin(turn) + z * Math.cos(turn) }));
  /** curved arrow on a turn knob of radius k */
  const turnIcon = (k: number): XZ[] => {
    const at = (a: number, r: number) => [r * k * Math.cos(a), r * k * Math.sin(a)];
    const a = Array.from({ length: 13 }, (_, i) => 0.5 + (i / 12) * 4.4);
    return [...innerTris(pts([...a.map((t) => at(t, 0.62)), ...[...a].reverse().map((t) => at(t, 0.4))])), ...pts([at(4.9, 0.2), at(4.9, 0.84), at(5.65, 0.52)])];
  };
  const geoOf = (list: Tris) => {
    const g = keep(trisGeo(list.reduce((n, q) => n + q.tris.length, 0)));
    writeTris(g, list, 0);
    return g;
  };

  // gizmo: drawn in units of 1.3 px, scaled with the camera · X / Z = the axes of the plant
  type Grip = "pad" | "x" | "z" | "turn" | "w" | "d" | "s"; // w / d = size handles of a floor frame / line / structure, on its own axes · s = scale handle of an item with `scale`, at its corner
  const KNOB = 96; // from the middle
  let gizmo: { root: THREE.Group; knob: THREE.Group; mesh: { k: Grip; m: THREE.Mesh; geo: THREE.BufferGeometry[] }[] } | null = null;
  let gripHot: Grip | null = null;
  function makeGizmo() {
    const root = new THREE.Group();
    const knob = new THREE.Group();
    const mesh: NonNullable<typeof gizmo>["mesh"] = [];
    const mat = topMat();
    mat.vertexColors = true;
    const put = (geo: THREE.BufferGeometry, to: THREE.Object3D, order: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = order;
      m.frustumCulled = false;
      to.add(m);
      return m;
    };
    const add = (k: Grip, geo: THREE.BufferGeometry[], to: THREE.Object3D, order = 41) => {
      const m = put(geo[0], to, order);
      mesh.push({ k, m, geo });
      return m;
    };
    const edged = (o: XZ[], c: string): Tris => [{ tris: innerTris(inset(o, -3)), c: "#ffffff" }, { tris: innerTris(o), c }];
    const both = (f: (c: string) => Tris) => [f("#6750a4"), f("#a855f7")].map(geoOf); // at rest, under the pointer
    const band = (w: number, c: string) => ({ tris: bandTris(circle(KNOB + w, 72), circle(KNOB - w, 72)), c });
    put(geoOf([band(3.5, "#ffffff"), band(1.5, "#6750a4")]), root, 40);
    const arrow = both((c) => edged(pts([[30, -4.5], [47, -4.5], [47, -14], [72, 0], [47, 14], [47, 4.5], [30, 4.5]]), c));
    for (let q = 0; q < 4; q++) add(q % 2 ? "z" : "x", arrow, root).rotation.y = (q * Math.PI) / 2;
    const four = [0, 1, 2, 3].flatMap((q) => innerTris(pts([[0, -1.6], [9, -1.6], [9, -5.5], [16, 0], [9, 5.5], [9, 1.6], [0, 1.6]], (q * Math.PI) / 2)));
    add("pad", both((c) => [...edged(circle(21), c), { tris: four, c: "#ffffff" }]), root);
    add("turn", both((c) => [...edged(circle(14), c), { tris: turnIcon(14), c: "#ffffff" }]), knob, 42).position.x = KNOB;
    const block = both((c) => [...edged(pts([[-10, -10], [10, -10], [10, 10], [-10, 10]]), c), { tris: innerTris(pts([[-6, -1.6], [6, -1.6], [6, 1.6], [-6, 1.6]])), c: "#ffffff" }]);
    add("w", block, root, 42);
    add("d", block, root, 42);
    add("s", both((c) => [...edged(pts([[-10, -10], [10, -10], [10, 10], [-10, 10]]), c), { tris: innerTris(pts([[-5, -5], [5, -5], [5, 5], [-5, 5]])), c: "#ffffff" }]), root, 42);
    root.add(knob);
    scene.add(root);
    return { root, knob, mesh };
  }
  function setGrip(k: Grip | null) {
    if (k === gripHot) return;
    gripHot = k;
    for (const q of gizmo?.mesh ?? []) {
      q.m.geometry = q.geo[q.k === k ? 1 : 0];
      q.m.scale.setScalar(q.k === k ? 1.12 : 1);
    }
    invalidate();
  }
  const knobAt = () => M[sel].rotY + Math.PI / 4; // turns with the machine, off the arrows while it stands straight
  /** own axis of the selected item on the floor: w = its +X, d = its +Z */
  const sizeAxis = (k: "w" | "d", rotY = M[sel].rotY): [number, number] => (k === "w" ? [Math.cos(rotY), -Math.sin(rotY)] : [Math.sin(rotY), Math.cos(rotY)]);
  const sizeLen = (k: "w" | "d", i = sel) => (k === "w" ? (lbox[i].max.x - lbox[i].min.x) * M[i].sx : (lbox[i].max.z - lbox[i].min.z) * M[i].sz);
  /** size handles of the selected floor frame (a line: only its length), in gizmo units from the middle: on its edge, never inside the ring */
  function sizeGrips(): { k: "w" | "d" | "s"; x: number; z: number }[] {
    if (sel < 0 || !gizmo) return [];
    const f = floorSpec(M[sel].file);
    const sized = f ? (f.line ? (["w"] as const) : (["w", "d"] as const)) : structSpec(M[sel].file) ? (["w", "d"] as const) : [];
    const out: { k: "w" | "d" | "s"; x: number; z: number }[] = sized.map((k) => {
      const [ax, az] = sizeAxis(k);
      const r = Math.max(sizeLen(k) / 2 / gizmo!.root.scale.x, KNOB + 26);
      return { k, x: ax * r, z: az * r };
    });
    if (FLOOR_OPT.structures && (M[sel] as Machine & Rules).scale) {
      // at its corner opposite the turn knob
      const [a, r] = [knobAt() + Math.PI, Math.max(Math.hypot(sizeLen("w"), sizeLen("d")) / 2 / gizmo.root.scale.x, KNOB + 26)];
      out.push({ k: "s", x: Math.cos(a) * r, z: -Math.sin(a) * r });
    }
    return out;
  }
  function gripAt(cx: number, cy: number, kind: string): Grip | null {
    if (!edit || sel < 0 || !gizmo?.root.visible) return null;
    const { x, y, z } = gizmo.root.position;
    const s = gizmo.root.scale.x;
    const at = (k: Grip, dx: number, dz: number) => ({ k, x: x + dx * s, y, z: z + dz * s });
    const a = knobAt();
    return nearest([...sizeGrips().map((q) => at(q.k, q.x, q.z)), at("turn", Math.cos(a) * KNOB, -Math.sin(a) * KNOB), at("pad", 0, 0), at("x", 54, 0), at("x", -54, 0), at("z", 0, 54), at("z", 0, -54)], cx, cy, reach(kind) + 3)?.k ?? null;
  }

  // the area being shaped · hold = its handle is in the hand
  let se: ShapeEdit | null = null;
  let hold: { id: number; h: Handle; from: Shape; at: XZ; e: PointerEvent; moved: boolean; dirty: boolean } | null = null;
  let handleHot: Handle | null = null;
  let topDirty = false;
  let topCursor = false;
  const topCam = new THREE.Matrix4();
  const disc = keep(new THREE.CircleGeometry(1, 32));
  const stem = layerOf(flat, topMat(), 43);
  const discEdge = layerOf(disc, topMat(), 44);
  const discFace = layerOf(disc, topMat(), 45);
  const discIcon = layerOf(geoOf([{ tris: turnIcon(1), c: "#ffffff" }]).rotateX(Math.PI / 2), topMat(), 46);
  const sameHandle = (a: Handle | null, b: Handle | null) => a?.k === b?.k && a?.i === b?.i;
  function handlesOf(e: ShapeEdit): (Handle & XZ)[] {
    const { m, n } = topEdge(e.shape);
    const far = 58 * pxAt(m.x, m.z);
    return [
      ...e.shape.map((c, i) => (e.mode === "CURVE" ? { k: "edge" as const, i, ...edgeAt(e.shape, i, 0.5) } : { k: "corner" as const, i, x: c[0], z: c[1] })),
      { k: "turn", i: 0, x: m.x + n.x * far, z: m.z + n.z * far },
    ];
  }
  function drawHandles() {
    const list = se ? handlesOf(se) : [];
    const c = se?.color ?? "";
    // discs face the camera: round and easy to hit from any angle
    const put = (l: Layer, hs: typeof list, r: (h: Handle) => number, col: (h: Handle) => string) =>
      fill(l, hs.length, (k) => {
        const h = hs[k];
        tmpM.compose(tmpV.set(h.x, 0.1, h.z), camera.quaternion, tmpS.setScalar(r(h) * pxAt(h.x, h.z) * (sameHandle(h, handleHot) ? 1.25 : 1)));
        tmpC.set(col(h));
      });
    const knobs = list.slice(-1);
    fill(stem, knobs.length, () => {
      const { m } = topEdge(se!.shape);
      const [dx, dz] = [knobs[0].x - m.x, knobs[0].z - m.z];
      tmpM.makeRotationY(Math.atan2(-dz, dx)).scale(tmpV.set(Math.hypot(dx, dz), 1, 2.5 * pxAt(m.x, m.z))).setPosition(m.x + dx / 2, 0.1, m.z + dz / 2);
      tmpC.set(c);
    });
    put(discEdge, list, (h) => (h.k === "turn" ? 15 : 11), (h) => (h.k === "turn" ? "#ffffff" : c));
    put(discFace, list, (h) => (h.k === "turn" ? 12.5 : 7.5), (h) => (h.k === "turn" || sameHandle(h, handleHot) ? c : "#ffffff"));
    put(discIcon, knobs, () => 12.5, () => "#ffffff");
  }
  /** before the render: sizes follow the camera · nothing to do while neither is on */
  function placeTop() {
    dressGhost();
    const on = edit && sel >= 0 && !held();
    if (on) gizmo ??= makeGizmo();
    if (gizmo) gizmo.root.visible = on;
    if (!on && !se && !topDirty) return;
    camera.updateMatrixWorld();
    if (gizmo && on) {
      const y = liftOf(sel) + 0.1;
      gizmo.root.position.set(wc[sel].x, y, wc[sel].z);
      gizmo.root.scale.setScalar(1.3 * pxAt(wc[sel].x, wc[sel].z, y));
      gizmo.knob.rotation.y = knobAt();
      const grips = sizeGrips();
      for (const q of gizmo.mesh) {
        if (q.k !== "w" && q.k !== "d" && q.k !== "s") continue;
        const at = grips.find((p) => p.k === q.k);
        q.m.visible = !!at;
        if (at) q.m.position.set(at.x, 0, at.z);
        q.m.rotation.y = M[sel].rotY + (q.k === "d" ? -Math.PI / 2 : 0);
      }
    }
    if (!topDirty && (!se || topCam.equals(camera.matrixWorld))) return;
    topDirty = false;
    topCam.copy(camera.matrixWorld);
    drawHandles();
  }
  /** at most once per frame while an area is dragged */
  function stepShape() {
    if (!se || !hold?.dirty) return;
    hold.dirty = false;
    drawEdit();
    const c = shapeCentre(se.shape);
    for (const z of dbZones) {
      if (!z.always) continue;
      const k = zoneParts(z).findIndex((a) => a.key === se!.key);
      const lb = k === 0 && z.boxes.length ? zoneLabels.get(z.id) : subLabels.get(subKey(z.id, k - z.boxes.length));
      if (k >= 0) lb?.p.set(c.x, 0.5, c.z);
    }
    topDirty = true;
    emit("shape", se.key, se.shape, false);
  }
  /** a handle / machine is in the hand: the camera rests and loaded models wait */
  const grabbing = (on: boolean) => {
    controls.enabled = !on;
    dragging = on;
    if (!on) schedJobs();
  };
  function endHold(back: boolean) {
    const g = hold;
    if (!g) return null;
    if (back && se) se = { ...se, shape: g.from };
    hold = null;
    grabbing(false);
    topDirty = true;
    drawZones();
    invalidate();
    if (g.moved && se) emit("shape", se.key, se.shape, true);
    return g;
  }
  function setShapeEdit(e: ShapeEdit | null) {
    const was = se;
    if (hold && e && e.key === was?.key) se = { ...e, shape: was.shape };
    else {
      if (hold) grabbing(false);
      hold = null;
      se = e;
    }
    if (e?.key !== was?.key) {
      handleHot = null;
      drawZones();
    } else drawEdit();
    topDirty = true;
    invalidate();
  }
  function shapeGripAt(cx: number, cy: number, kind: string): Handle | null {
    if (!se || pick) return null;
    const h = nearest(handlesOf(se), cx, cy, reach(kind));
    if (h) return { k: h.k, i: h.i };
    const p = floorAt(cx, cy);
    return p && inShape(p, se.shape) ? { k: "move", i: 0 } : null;
  }
  function setHandleHot(h: Handle | null) {
    if (sameHandle(h, handleHot)) return;
    handleHot = h;
    topDirty = true;
    invalidate();
  }
  /** pointer on a handle: its cursor and highlight, and no machine is hovered under it */
  function hoverTop(): boolean {
    const g = gripAt(hx, hy, "mouse");
    const h = g ? null : shapeGripAt(hx, hy, "mouse");
    setGrip(g);
    setHandleHot(h);
    if (!g && !h) {
      if (topCursor) canvas.style.cursor = idleCursor();
      return (topCursor = false);
    }
    if (hover >= 0) {
      hover = -1;
      hoverBox.visible = false;
      invalidate();
    }
    const c = g ? wc[sel] : shapeCentre(se!.shape);
    const own = g === "w" || g === "d" ? sizeAxis(g) : null;
    const to = own ? { x: c.x + own[0], z: c.z + own[1] } : g === "x" ? { x: c.x + 1, z: c.z } : g === "z" ? { x: c.x, z: c.z + 1 } : h?.k === "corner" ? { x: se!.shape[h.i][0], z: se!.shape[h.i][1] } : h?.k === "edge" ? edgeAt(se!.shape, h.i, 0.5) : null;
    canvas.style.cursor = g === "turn" || h?.k === "turn" ? "grab" : to ? lineCursor(c, to) : "move";
    emit("hover", null, hx, hy);
    return (topCursor = true);
  }

  /* ---------- layout ---------- */
  function placeSlot(i: number, m: Machine) {
    M[i] = m;
    if (PROP_ID.has(m.id)) propNow.set(m.id, m);
    xf[i].compose(tmpV.set(m.x, m.y, m.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.rotY), new THREE.Vector3(m.sx, m.sy, m.sz));
    wbox[i].copy(lbox[i]).applyMatrix4(xf[i]);
    wbox[i].getCenter(wc[i]);
    wbox[i].getSize(wsz[i]);
  }
  function moveSlot(i: number, m: Machine, fit = true) {
    placeSlot(i, m);
    const g = shown.get(i)?.group;
    g?.position.set(m.x, m.y, m.z);
    g?.scale.set(m.sx, m.sy, m.sz);
    if (g) g.rotation.y = m.rotY;
    if (fit) farFit(m.file);
    attFollow(m.id);
    writeShadow(i);
    lines.touch();
    conveyor.touch();
    const r = recs.get(i);
    if (r) {
      r.lb.p.set(wc[i].x, wbox[i].max.y + 0.9, wc[i].z);
      writePad(r);
    }
    if (i === sel) {
      placeBox(selBox, i, 0.3);
      ring.position.set(wc[i].x, liftOf(i) + 0.08, wc[i].z);
    }
    if (i === hover) placeBox(hoverBox, i, 0.15);
  }
  /** a machine and what stands on it, in one go */
  function moveSlots(list: [number, Machine][]) {
    for (const [i, m] of list) moveSlot(i, m, false);
    for (const f of new Set(list.map(([, m]) => m.file))) farFit(f);
    if (marks.in.length) drawMarks(); // its feeder / press is marked: the mark goes along
  }

  /* ---------- ghost: what is dragged in from the page ---------- */
  let ghost: { m: Machine; mesh: THREE.Mesh }[] = [];
  let ghostFrom: Pose | null = null;
  const ghostMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.85 }));
  const ghostBox = keep(new THREE.MeshLambertMaterial({ color: ACCENT, transparent: true, opacity: 0.35 })); // until its model is here
  function setGhost(group: Machine[] | null, from?: Pose) {
    for (const g of ghost) scene.remove(g.mesh);
    if (!group) dropTopGeo();
    ghostFrom = from ?? null;
    ghost = (group ?? []).map((m) => {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(proxyGeo, ghostBox);
      mesh.matrixAutoUpdate = mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      if (!unitsOf.has(m.file)) {
        // its far model loads first, the item that is dropped then uses it too
        unitsOf.set(m.file, []);
        unitsOn.set(m.file, 0);
        FILES.push(m.file);
        if (isMade(m.file)) makeFar(m.file);
        else if (farStarted) farQueue.unshift(m.file);
      }
      return { m, mesh };
    });
    if (group) pumpFar();
    invalidate();
  }
  function ghostAt(at: Pose | null) {
    for (const g of ghost) {
      g.mesh.visible = !!at;
      if (at && ghostFrom) {
        const m = carry(g.m, ghostFrom, at, Math.PI / 180);
        g.mesh.matrix.makeRotationY(m.rotY).scale(tmpV.set(m.sx, m.sy, m.sz)).setPosition(m.x, m.y, m.z);
        g.mesh.userData.at = g.mesh.matrix.clone();
      }
    }
    dressGhost();
    invalidate();
  }
  function dressGhost() {
    for (const { m, mesh } of ghost) {
      const at = mesh.userData.at as THREE.Matrix4 | undefined;
      if (!mesh.visible || !at) continue;
      const geo = farMesh.get(m.file)?.geometry;
      mesh.geometry = geo ?? proxyGeo;
      mesh.material = geo ? ghostMat : ghostBox;
      mesh.matrix.copy(at);
      if (!geo) mesh.matrix.multiply(tmpM.makeScale(m.b[3] - m.b[0], m.b[4] - m.b[1], m.b[5] - m.b[2]).setPosition((m.b[0] + m.b[3]) / 2, (m.b[1] + m.b[4]) / 2, (m.b[2] + m.b[5]) / 2));
      mesh.matrixWorldNeedsUpdate = true;
    }
  }
  /** picture of one model for the toolbox: drawn alone into its own target, the plant on the screen is not touched */
  async function snapshot(file: string, size = 256): Promise<Blob | null> {
    const made = isMade(file);
    const parts: [THREE.BufferGeometry, THREE.Material][] = [];
    try {
      if (made) {
        const id = propOfMade(file);
        const g = id ? propGeo(id) : floorGeo(file);
        if (g) parts.push([g, madeMat]);
      } else {
        const gltf = await loadModel(file);
        if (disposed) return null;
        const e = buildEntry(gltf.scene, null, undefined, dressOf(file));
        if (!isDressed(file)) disposeGltf(gltf.scene);
        for (const g of [e.mv, e.lt, e.arm?.geo, e.la, e.mx, e.pin]) g?.dispose();
        if (e.st) parts.push([e.st, madeMat]);
        if (e.gl) parts.push([e.gl, matGlass]);
      }
      if (!parts.length || disposed) return null;
      const box = new THREE.Box3();
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xffffff, 0x9aa0a8, 2.2));
      const sun = new THREE.DirectionalLight(0xffffff, 1.6);
      sun.position.set(0.4, 1, 0.7);
      sc.add(sun);
      for (const [g, m] of parts) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
        sc.add(new THREE.Mesh(g, m));
      }
      const ball = box.getBoundingSphere(new THREE.Sphere());
      const r = Math.max(0.05, ball.radius);
      const cam = new THREE.PerspectiveCamera(30, 1, r * 0.2, r * 12);
      cam.position.copy(ball.center).addScaledVector(new THREE.Vector3(1, 0.75, 1).normalize(), (r / Math.sin(THREE.MathUtils.degToRad(15))) * 1.04);
      cam.lookAt(ball.center);
      const out = size;
      size *= 2; // drawn twice as large, then made smaller: smooth edges without a multisample target
      const rt = new THREE.WebGLRenderTarget(size, size);
      const px = new Uint8Array(size * size * 4);
      const [old, oldC, oldA] = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
      renderer.setRenderTarget(old);
      renderer.setClearColor(oldC, oldA);
      rt.dispose();
      invalidate();
      // the target holds linear light, bottom row first: to sRGB, top row first
      const cv = document.createElement("canvas");
      cv.width = cv.height = size;
      const ctx = cv.getContext("2d");
      if (!ctx) return null;
      const img = ctx.createImageData(size, size);
      const srgb = Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * (v / 255 <= 0.0031308 ? (v / 255) * 12.92 : 1.055 * (v / 255) ** (1 / 2.4) - 0.055)));
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const [a, b] = [((size - 1 - y) * size + x) * 4, (y * size + x) * 4];
          img.data[b] = srgb[px[a]];
          img.data[b + 1] = srgb[px[a + 1]];
          img.data[b + 2] = srgb[px[a + 2]];
          img.data[b + 3] = px[a + 3];
        }
      ctx.putImageData(img, 0, 0);
      const small = document.createElement("canvas");
      small.width = small.height = out;
      small.getContext("2d")?.drawImage(cv, 0, 0, out, out);
      return await new Promise<Blob | null>((done) => small.toBlob(done, "image/png"));
    } catch {
      return null;
    } finally {
      for (const [g] of parts) g.dispose();
    }
  }
  // triangles of the props a box was held over (made once, gone when the hand lets go)
  const topGeo = new Map<number, THREE.BufferGeometry | null>();
  const topWas = { i: -1, x: 0, z: 0, t: 0, y: undefined as number | undefined }; // last answer of topAt
  function dropTopGeo() {
    for (const g of topGeo.values()) g?.dispose();
    topGeo.clear();
    topWas.i = -1;
  }
  /** equipment i has no `decks` (a pipe rack, a table): the height of its level surface the ray hits first, so a box can be put on any shelf · the ray is set */
  function topAt(i: number, x: number, z: number): number | undefined {
    const m = M[i] as Machine & Rules;
    if (m.cat !== EQUIPMENT || m.decks?.length || m.stack || floorSpec(m.file)) return; // floor paint carries nothing
    // a ray against every triangle of a large prop on each pointer move would stutter: the same item, and the pointer went under 5 cm or the last ray is under 50 ms old = the last answer
    const now = performance.now();
    if (topWas.i === i && (now - topWas.t < 50 || (Math.abs(x - topWas.x) < 0.05 && Math.abs(z - topWas.z) < 0.05))) return topWas.y;
    topWas.i = i;
    topWas.x = x;
    topWas.z = z;
    topWas.t = now;
    topWas.y = undefined;
    const near = m.file ? shown.get(i) : undefined;
    let hits: THREE.Intersection[];
    if (near) hits = ray.intersectObject(near.group);
    else {
      let g = m.file ? farMesh.get(m.file)?.geometry : topGeo.get(i);
      if (g === undefined && !m.file) topGeo.set(i, (g = propGeo(m.id)));
      if (!g) return;
      probe.geometry = g;
      probe.material = madeMat; // both sides: triangles of a prop can be wound either way
      probe.matrixWorld.copy(xf[i]);
      hits = ray.intersectObject(probe);
      probe.material = farMat;
    }
    // nearest first already · the normal of the face as it stands on the plant (a turned node)
    for (const h of hits)
      if (h.face && Math.abs(tmpV.copy(h.face.normal).transformDirection(h.object.matrixWorld).y) > 0.7) {
        topWas.y = h.point.y;
        break;
      }
    return topWas.y;
  }
  /** plant under the pointer · on an item: the spot that was hit, so the side of a pile counts as the pile */
  function aim(cx: number, cy: number, skip?: number[]) {
    const p = floorAt(cx, cy);
    const i = pickMachine(skip, true);
    if (i < 0 || (!M[i].file && !PROP_ID.has(M[i].id)) || M[i].cat !== EQUIPMENT || !ray.ray.intersectBox(wbox[i], hitPt)) return p; // a prop too: a rack / pallet of the plant carries boxes
    const { x, y, z } = hitPt;
    return { x, y, z, over: M[i].id, top: topAt(i, x, z) };
  }
  function spotAt(cx: number, cy: number) {
    const el = document.elementFromPoint(cx, cy);
    return el && (el === canvas || layer.contains(el)) ? aim(cx, cy) : null;
  }
  function addSlot(m: Machine) {
    const i = M.findIndex((q, k) => q === VOID && !recs.has(k)); // a slot with a live badge keeps its badge
    if (i < 0) return;
    lbox[i].min.set(m.b[0], m.b[1], m.b[2]);
    lbox[i].max.set(m.b[3], m.b[4], m.b[5]);
    placeSlot(i, m);
    idxOf.set(m.id, i);
    hid[i] = 0;
    mem[i] = 1;
    statusOfIdx[i] = statusOf(m.id);
    phase[i] = hash01(m.id) * Math.PI * 2;
    const f = m.file;
    if (!unitsOf.has(f)) {
      unitsOf.set(f, []);
      unitsOn.set(f, 0);
      FILES.push(f);
      farFailed.delete(f);
      if (farStarted && !isMade(f)) farQueue.push(f);
    }
    unitsOf.get(f)!.push(i);
    unitsOn.set(f, unitsOn.get(f)! + 1);
    const fm = farMesh.get(f);
    if (fm) farBuild(f, fm.geometry);
    else sync(i);
    if (!fm && isMade(f)) makeFar(f);
    attFollow(m.id);
    lines.touch();
    conveyor.touch();
    writeColor(i);
    writeShadow(i);
  }
  function dropSlot(i: number) {
    const { id, file: f } = M[i];
    if (sel === i) setSel(-1);
    if (hover === i) onLeave();
    if (!hid[i]) unitsOn.set(f, unitsOn.get(f)! - 1);
    hid[i] = 1;
    mem[i] = 0;
    if (shown.has(i)) hide(i);
    playOne.delete(i);
    const r = recs.get(i);
    if (r) {
      r.it = null;
      r.lb.on = false;
      writePad(r);
    }
    unitsOf.set(f, unitsOf.get(f)!.filter((k) => k !== i));
    const fm = farMesh.get(f);
    if ((isMade(f) || isDressed(f)) && !unitsOf.get(f)!.length && !ghost.some((g) => g.m.file === f)) {
      dropMade(f); // every colour / text is its own, like every size of a frame
      const e = cache.get(f);
      if (e) {
        disposeEntry(e);
        cache.delete(f);
        cacheTris -= e.tris;
      }
    }
    else if (fm) farBuild(f, fm.geometry);
    idxOf.delete(id);
    M[i] = VOID;
    lines.touch();
    conveyor.touch();
    attFollow(id);
    wbox[i].makeEmpty();
    writeProxy(i, true);
    writeShadow(i);
  }
  function setMachines(list: Machine[], props?: Machine[]) {
    endGrab(true);
    const now = new Map((props ?? PROPS).map((p) => [p.id, p]));
    if (props) list = [...list, ...props]; // only then they take slots: on the other pages nothing can pick or count them
    const ids = new Set(list.map((m) => m.id));
    let n = 0;
    M.forEach((m, i) => {
      if (m === VOID || ids.has(m.id)) return;
      dropSlot(i);
      n++;
    });
    for (const m of list) {
      const i = idxOf.get(m.id);
      const o = i === undefined ? null : M[i];
      if (i !== undefined && o && o.file !== m.file) {
        const was = sel === i;
        dropSlot(i); // another model was uploaded for it · a floor frame got another size
        addSlot(m);
        if (was) setSel(idxOf.get(m.id) ?? -1);
      } else if (i === undefined || !o) addSlot(m);
      else if (o.x !== m.x || o.y !== m.y || o.z !== m.z || o.rotY !== m.rotY || o.sx !== m.sx) moveSlot(i, m);
      else {
        M[i] = m; // only its name
        continue;
      }
      n++;
    }
    for (const id of PROP_ID.keys()) {
      const [a, b] = [propNow.get(id), now.get(id)];
      if (a === b || (a && b && a.x === b.x && a.z === b.z && a.rotY === b.rotY)) continue;
      if (b) propNow.set(id, b);
      else propNow.delete(id);
      attFollow(id);
      lines.touch();
      n++;
    }
    if (!n) return;
    lodDirty = true;
    if (region && !region.zone) setRegion(region.id, 0.3, true);
    setZones(dbZones); // zones frame their machines
    drawMarks();
    pumpFar();
    invalidate();
  }
  // moving by hand: only the selected machine, so turning the camera with a finger never shifts one
  let edit = false;
  let grab: { id: number; i: number; grip: Grip | "body"; from: Machine; cx: number; cz: number; dx: number; dz: number; e: PointerEvent; moved: boolean; y: number; drag: Drag | null; all: [number, Machine][]; at?: Pose } | null = null; // all = it and what stands on it, as they were
  let settleOf: ((id: string) => Drag | null) | null = null;
  let fixed: ReadonlySet<string> = new Set();
  let multi = false;
  const held = () => sel >= 0 && fixed.has(M[sel].id);
  function endGrab(back: boolean) {
    const g = grab;
    if (!g) return null;
    grab = null;
    dropTopGeo();
    grabbing(false);
    lodDirty = true;
    if (back && g.moved) moveSlots(g.all);
    invalidate();
    return g;
  }
  // capture phase: runs before OrbitControls takes the press
  let handing = false;
  const onEditDown = (e: PointerEvent) => {
    if (handing) return;
    const first = (grab ?? hold)?.e;
    if (first && first.pointerId !== e.pointerId) {
      // a second finger: both belong to the camera now, what was dragged goes back
      endGrab(true);
      endHold(true);
      handing = true;
      canvas.dispatchEvent(new PointerEvent("pointerdown", first));
      handing = false;
      return;
    }
    if (first || e.button !== 0 || fingers.size) return;
    const grip = gripAt(e.clientX, e.clientY, e.pointerType);
    castFrom(e.clientX, e.clientY);
    const body = !grip && edit && sel >= 0 && !held() && pickMachine() === sel;
    const h = grip || body ? null : shapeGripAt(e.clientX, e.clientY, e.pointerType);
    const y = grip || body ? liftOf(sel) : 0;
    const p = grip || body || h ? floorAt(e.clientX, e.clientY, y) : null;
    if (!p) return;
    grabbing(true);
    canvas.setPointerCapture?.(e.pointerId);
    if (h) {
      hold = { id: e.pointerId, h, from: se!.shape, at: p, e, moved: false, dirty: false };
      return setHandleHot(h);
    }
    const drag = settleOf?.(M[sel].id) ?? null;
    const all = [...new Set([sel, ...(drag?.ids ?? []).map((id) => idxOf.get(id) ?? sel)])].map((i): [number, Machine] => [i, M[i]]);
    grab = { id: e.pointerId, i: sel, grip: grip ?? "body", from: M[sel], cx: wc[sel].x, cz: wc[sel].z, dx: wc[sel].x - p.x, dz: wc[sel].z - p.z, e, moved: false, y, drag, all };
    setGrip(grip);
  };
  function moveGrab(p: XZ, free: boolean) {
    const g = grab!;
    // about its middle: the GLB origin can be off it
    const was: Pose = { x: g.cx, y: g.drag?.from.y ?? 0, z: g.cz, rotY: THREE.MathUtils.radToDeg(g.from.rotY) };
    const to = (q: Pose) => moveSlots(g.all.map(([i, m]) => [i, carry(m, was, q, Math.PI / 180)]));
    if (g.grip === "w" || g.grip === "d") {
      // both sides at once, its middle stays · stretched until the page answers "size" with the real model
      const [ax, az] = sizeAxis(g.grip, g.from.rotY);
      const was = sizeLen(g.grip, g.i) / (g.grip === "w" ? M[g.i].sx : M[g.i].sz);
      const by = (p.x - g.cx + g.dx) * ax + (p.z - g.cz + g.dz) * az; // metres the pointer went along that axis
      const k = clamp(Math.round((was + 2 * by) * 10) / 10, FLOOR_LIMIT.size[0], FLOOR_LIMIT.size[1]) / was;
      return moveSlots([[g.i, { ...g.from, ...(g.grip === "w" ? { sx: k } : { sz: k }) }]]);
    }
    if (g.grip === "s") {
      // as far from its middle as the pointer went, in 5 % steps · the page answers "scale"
      const n = clamp(Math.round(((g.from.sx * Math.hypot(p.x - g.cx, p.z - g.cz)) / Math.max(0.05, Math.hypot(g.dx, g.dz))) * 20) / 20, SCALE_LIMIT[0], SCALE_LIMIT[1]);
      return moveSlots([[g.i, { ...g.from, sx: n, sy: n, sz: n }]]);
    }
    if (g.grip === "turn") {
      const by = Math.atan2(g.cz - p.z, p.x - g.cx) - Math.atan2(g.dz, -g.dx); // +rotY turns +X to -Z
      return to({ ...was, rotY: snapDeg(THREE.MathUtils.radToDeg(g.from.rotY + by), free) });
    }
    const at = (v: number) => Math.round(v * 10) / 10; // 10 cm steps
    const want = { ...was, x: g.grip === "z" ? g.cx : at(p.x + g.dx), z: g.grip === "x" ? g.cz : at(p.z + g.dz) };
    if (!g.drag) return to(want);
    const up = g.grip === "body" || g.grip === "pad" ? pickMachine(g.all.map(([i]) => i), true) : -1; // held over a pile: on it, also when its foot is further away
    const spot = g.drag.settle({ ...want, over: up >= 0 ? M[up].id : undefined, y: up >= 0 && ray.ray.intersectBox(wbox[up], hitPt) ? hitPt.y : undefined, top: up >= 0 ? topAt(up, want.x, want.z) : undefined });
    if (!spot) return; // the pile would be too high: it waits where it last fitted
    g.at = spot;
    to(spot);
  }
  canvas.addEventListener("pointerdown", onEditDown, true);

  const onMove = (e: PointerEvent) => {
    const held = grab ?? hold;
    if (held) {
      if (held.id !== e.pointerId || (!held.moved && Math.hypot(e.clientX - held.e.clientX, e.clientY - held.e.clientY) < 5)) return;
      const p = floorAt(e.clientX, e.clientY, grab?.y);
      if (!p) return;
      held.moved = true;
      if (grab) moveGrab(p, e.shiftKey);
      else {
        const n = dragShape(hold!.from, hold!.h, se!.mode, hold!.at, p, e.shiftKey);
        if (n) {
          se = { ...se!, shape: n };
          hold!.dirty = true;
        }
      }
      return invalidate();
    }
    if (drawFrom?.id === e.pointerId) {
      const p = floorAt(e.clientX, e.clientY);
      if (p && pick?.mode === "line") pick.cb(drawFrom as XZ as AnyHit, p, false, e.shiftKey);
      else if (p) drawBox(normBox(drawFrom, p));
      return;
    }
    if (e.buttons || e.pointerType === "touch") return;
    touch = false;
    hx = e.clientX;
    hy = e.clientY;
    if (!hoverRaf) hoverRaf = requestAnimationFrame(doHover);
  };
  const onUp = (e: PointerEvent) => {
    const d = down;
    down = null;
    const lb = labelDown;
    labelDown = null;
    fingers.delete(e.pointerId);
    if (grab) {
      if (grab.id !== e.pointerId) return;
      const g = endGrab(false)!;
      if (e.pointerType !== "mouse") setGrip(null);
      if (g.moved && (g.grip === "w" || g.grip === "d")) {
        const [w, d] = [Math.round(sizeLen("w", g.i) * 100) / 100, Math.round(sizeLen("d", g.i) * 100) / 100];
        const id = M[g.i].id;
        moveSlots(g.all); // back as it was: the page gives it the new size (or not)
        emit("size", id, w, d);
      } else if (g.moved && g.grip === "s") {
        const [id, k] = [M[g.i].id, M[g.i].sx];
        moveSlots(g.all);
        if (k !== g.from.sx) emit("scale", id, k);
      } else if (g.moved && g.grip === "turn") {
        if (M[g.i].rotY !== g.from.rotY) emit("turn", M[g.i].id, THREE.MathUtils.radToDeg(M[g.i].rotY));
      } else if (g.moved) emit("move", M[g.i].id, wc[g.i].x, wc[g.i].z, g.at);
      return;
    }
    if (hold) {
      if (hold.id !== e.pointerId) return;
      const g = endHold(false)!;
      if (e.pointerType !== "mouse") setHandleHot(null);
      if (g.moved || g.h.k !== "move") return; // a tap inside the area goes on: it can mean a sub zone in it
    }
    if (pick?.mode === "line") {
      const from = drawFrom?.id === e.pointerId ? drawFrom : null;
      if (!from) return stopDraw();
      drawFrom = null;
      pick.cb(from as XZ as AnyHit, floorAt(e.clientX, e.clientY), true, e.shiftKey);
      return;
    }
    if (pick?.mode === "area") {
      const from = drawFrom?.id === e.pointerId ? drawFrom : null;
      const p = from && floorAt(e.clientX, e.clientY);
      stopDraw();
      if (!from || !p) return;
      const b = normBox(from, p);
      if (b.x1 - b.x0 >= 0.5 && b.z1 - b.z0 >= 0.5) pick.cb(b as AnyHit); // smaller = a tap
      return;
    }
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 5) return; // a drag = orbit, never select
    if (locked && (pinch || e.button !== 0)) return; // a resting finger of a pinch is not a tap
    if (pick?.mode === "surface") {
      const p = surfaceAt(e.clientX, e.clientY);
      if (p) pick.cb(p as AnyHit);
      return;
    }
    if (pick) {
      if (e.button === 0) pickPoint(e.clientX, e.clientY, lb);
      return;
    }
    if (edit) {
      if (e.button !== 0 || pinch) return;
      castFrom(e.clientX, e.clientY);
      const i = pickMachine();
      if ((e.shiftKey || multi) && i >= 0 && sel >= 0) return i === sel ? undefined : emit("also", M[i].id);
      return setSel(i);
    }
    const tapArea = e.button === 0 && !pinch && !!listeners.get("area")?.size;
    if (lb) {
      if (!lb.on) return; // fading out
      const pin = [...pinLabels.keys()].indexOf(lb.id);
      if (pin >= 0) return emit("mark", pin);
      const sub = subOf.get(lb.id);
      const z = sub?.z ?? dbZones.find((q) => q.id === lb.id);
      const key = z?.always && tapArea ? (sub ? z.subs![sub.k].key : z.keys?.[0]) : undefined;
      if (key) return emit("area", key);
      if (z && listeners.get("zone")?.size) return emit("zone", z.id, sub && lb.id);
      if (lb.kind === 2) goMachine(idxOf.get(lb.id)!);
      else focusBay(lb.id); // factory or zone
      return;
    }
    const pin = pinAt(e.clientX, e.clientY);
    if (pin >= 0) return emit("mark", pin);
    const own = tapArea ? dbZones.filter((z) => z.always) : [];
    if (own.length) {
      const p = floorAt(e.clientX, e.clientY);
      const hit = p && zoneUnder(p, own);
      const shaping = !!se;
      emit("area", hit?.key ?? null);
      if (hit || shaping) return; // beside the area being shaped: only lets go of it, the camera stays
    }
    castFrom(e.clientX, e.clientY);
    const i = locked ? -1 : pickMachine();
    if (i >= 0) {
      setSel(i);
      return frameMachine(i);
    }
    if (!region) {
      const b = pickBay();
      const p = tapZones && floorAt(e.clientX, e.clientY);
      const z = p && zoneUnder(p, dbZones);
      if (z || b) focusBay(z ? z.id : b!.id);
    } // isolated: a floor click keeps the camera where the user put it (the chip frames it again)
  };
  const onLeave = () => {
    if (hoverRaf) cancelAnimationFrame(hoverRaf); // its spot is old: it would bring the hover back
    hoverRaf = 0;
    if (!touch) setHot(null);
    if (!grab && !hold) {
      setGrip(null);
      setHandleHot(null);
      if (topCursor) canvas.style.cursor = idleCursor();
      topCursor = false;
    }
    if (hover >= 0) {
      hover = -1;
      hoverBox.visible = false;
      canvas.style.cursor = idleCursor();
      invalidate();
    }
    emit("hover", null, 0, 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "Home") return resetView();
    const f = e.code === "Equal" || e.code === "NumpadAdd" ? 0.8 : e.code === "Minus" || e.code === "NumpadSubtract" ? 1.25 : 0;
    if (!f) return;
    touched = true;
    const off = camera.position.clone().sub(controls.target);
    const len = clamp(off.length() * f, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).addScaledVector(off.normalize(), len);
    invalidate();
  };
  const onCancel = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    labelDown = down = null;
    if (grab?.id === e.pointerId) endGrab(true);
    if (hold?.id === e.pointerId) endHold(true);
    stopDraw();
  };
  function focusBay(id: string | null, isolate = true) {
    // a factory (BAYS) or a zone (setZones): frame the rectangle from the default side (FACTORY 1 left / portrait turned)
    const b = id ? (bayOf(id) ?? zoneOf(id)) : undefined;
    if (!b) return resetView();
    setRegion(isolate ? b.id : null, 0.9);
    frameBox(b);
  }
  function focusBox(b: Box) {
    setRegion(null, 0.9);
    frameBox(b);
  }
  function frameBox(b: Box) {
    framed = -1;
    if (locked) {
      const v = lockView(b);
      return flyTo(v.target, Math.max(40, v.dist), v.az);
    }
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    // the near edge is closer than the centre: add its half depth so a deep bay fits too
    const front = fitDist(w, d) + (d / 2) * Math.cos(EL) * 1.12;
    const side = fitDist(d, w) + (w / 2) * Math.cos(EL) * 1.12;
    const turn = vh > vw && side < front; // upright screen: turn 90° only when that shows the area larger
    flyTo(new THREE.Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2), Math.max(25, turn ? side : front), turn ? Math.PI / 2 : 0);
  }

  function lockAngle() {
    locked = true;
    controls.enableRotate = false;
    controls.mouseButtons.LEFT = controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    controls.touches.ONE = THREE.TOUCH.PAN;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    if (!touched) resetView(true);
  }
  // free vehicle (TP-MAN route): the raw GLB, not batched / LOD'd - one small model the page moves while it plays
  let vehicle: { file: string; root: THREE.Object3D | null } | null = null;
  function setVehicle(file: string | null) {
    if (vehicle?.file === file) return;
    if (vehicle?.root) {
      scene.remove(vehicle.root);
      if (!isDressed(vehicle.file)) disposeGltf(vehicle.root);
    }
    vehicle = file ? { file, root: null } : null;
    invalidate();
    if (!file || !vehicle) return;
    const mine = vehicle;
    loadModel(file)
      .then((gltf) => {
        const root = isDressed(file) ? gltf.scene.clone() : gltf.scene; // dressed = shared raw copy: never disposed here
        if (disposed || vehicle !== mine) return void (isDressed(file) || disposeGltf(root));
        root.visible = false;
        mine.root = root;
        scene.add(root);
        invalidate();
      })
      .catch(() => {}); // no model: the route still plays without it
  }
  function moveVehicle(x: number, z: number, yaw: number) {
    const r = vehicle?.root;
    if (!r) return;
    r.position.set(x, 0, z);
    r.rotation.set(0, yaw, 0);
    r.visible = true;
    invalidate();
  }
  function focusSpot(x: number, z: number) {
    setRegion(null, 0.9);
    framed = -1;
    flyTo(new THREE.Vector3(x, 0, z), 90, locked ? lockAz() : azimuth());
  }

  // a machine outside the isolated area: the isolation follows it to its factory (none = whole plant)
  function goMachine(i: number, isolate = false) {
    if (isolate || !mem[i]) setRegion(bayOf(M[i].bay)?.id ?? null, 0.7);
    setSel(i);
    frameMachine(i);
  }

  const onChange = () => invalidate();
  const onStart = () => {
    touched = true;
    fly = null;
    dragging = true;
  };
  const onEnd = () => {
    dragging = false;
    schedJobs();
  };
  controls.addEventListener("change", onChange);
  controls.addEventListener("start", onStart);
  controls.addEventListener("end", onEnd);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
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
  const io = new IntersectionObserver((list) => {
    offscreen = !list[list.length - 1].isIntersecting; // several at once after a fast scroll: the last one is now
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
    setTapZones: (on) => void (tapZones = on),
    focusMachine(id, isolate) {
      const i = idxOf.get(id);
      if (i !== undefined) goMachine(i, isolate);
    },
    setLive,
    select(id) {
      setSel(id ? (idxOf.get(id) ?? -1) : -1);
    },
    setPlaying(all, ids) {
      playAll = all;
      playOne.clear();
      for (const id of ids) {
        const i = idxOf.get(id);
        if (i !== undefined) playOne.add(i);
      }
      invalidate();
    },
    lineOf(id) {
      const i = idxOf.get(id);
      return i === undefined ? [id] : lines.lineOf(i).map((k) => M[k].id);
    },
    setFilter(cats) {
      filter = new Set(cats);
      for (let i = 0; i < N; i++) {
        writeColor(i);
        sync(i);
      }
      for (const r of recs.values()) writePad(r);
      if (hover >= 0 && dimmed(hover)) onLeave();
      lodDirty = true;
      invalidate();
    },
    setInset(right, bottom) {
      if (right === insetR && bottom === insetB) return;
      insetR = right;
      insetB = bottom;
      offAnim = { x0: offX, y0: offY, start: performance.now() };
      // panel opened right after a click: re-aim the running fly for the new visible area
      if (fly && framed === sel && sel >= 0) retargetFly(sel);
      invalidate();
    },
    resetView,
    setZones,
    setPick,
    lockAngle,
    setMachines,
    setEdit(on) {
      edit = on;
      endGrab(true);
      if (!on) setSel(-1);
      setGrip(null);
      invalidate();
    },
    setShapeEdit,
    setSettle(fn) {
      settleOf = fn;
    },
    setFloorOnly(on) {
      if (floorOnly === on) return;
      floorOnly = on;
      plantRoot.visible = !on;
      camera.layers.set(0);
      if (!on) camera.layers.enable(PLANT_L);
      if (on && hover >= 0) onLeave();
      if (on && sel >= 0 && !flatOf(sel)) setSel(-1);
      invalidate();
    },
    setFixed(ids) {
      fixed = ids;
      if (grab && held()) endGrab(true);
      invalidate();
    },
    setMulti: (on) => void (multi = on),
    snapshot,
    spotAt,
    setGhost,
    ghostAt,
    viewCentre: () => ({ x: controls.target.x, z: controls.target.z }),
    viewRight: () => {
      const r = tmpV.setFromMatrixColumn(camera.matrixWorld, 0);
      return Math.abs(r.x) >= Math.abs(r.z) ? { x: Math.sign(r.x), z: 0 } : { x: 0, z: Math.sign(r.z) };
    },
    setPins,
    focusBox,
    focusSpot,
    setVehicle,
    moveVehicle,
    setMarks,
    setFlows,
    setShow(part, on) {
      if (part === "zones" || part === "subs") {
        if (showZone[part] === on) return;
        showZone[part] = on;
        for (const lb of labels) if (lb.kind === 1) lb.on = labelOn(lb);
        slots.forEach(drawSlot);
        return invalidate();
      }
      showPart[part] = on;
      applyShellVis();
      invalidate();
    },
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
      canvas.removeEventListener("pointerdown", onEditDown, true);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      controls.removeEventListener("change", onChange);
      controls.removeEventListener("start", onStart);
      controls.removeEventListener("end", onEnd);
      layer.removeEventListener("pointerdown", onLabelDown);
      document.fonts?.removeEventListener?.("loadingdone", measureLabels);
      if (jobT) {
        if (window.cancelIdleCallback) window.cancelIdleCallback(jobT);
        else clearTimeout(jobT);
      }
      for (const j of jobs.splice(0)) j(); // disposed = true: each job only frees its loaded GLB
      controls.dispose();
      draco.dispose();
      for (const s of shown.values()) s.play.arm?.mesh.skeleton.dispose();
      lines.dispose();
      conveyor.dispose();
      setVehicle(null);
    for (const e of cache.values()) disposeEntry(e);
      cache.clear();
      for (const g of shellGeos) g.dispose();
      for (const m of farMesh.values()) {
        m.geometry.dispose();
        m.dispose();
      }
      layer.remove();
      proxy.dispose();
      shadow.dispose();
      for (const m of [pads]) m?.dispose();
      for (const l of [tints, rims, editTint, editRim, ...slots.flatMap((s) => [s.tint, s.rim])]) l.mesh?.geometry.dispose();
      for (const l of [hulls, spots, pins, ribbonEdge, headEdge, ribbon, heads, drawFill, drawRim, stem, discEdge, discFace, discIcon]) l.mesh?.dispose();
      htmlPins = [];
      document.fonts?.removeEventListener?.("loadingdone", measurePins);
      canvas.style.cursor = "";
      clearTimeout(wakeT);
      for (const t of trash) t.dispose();
      renderer.dispose(); // no forceContextLoss: the same canvas is reused on remount (StrictMode / ลองใหม่)
      listeners.clear();
    },
  };
}
