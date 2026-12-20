"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { overlayOpen } from "@/lib/overlayStack";
import { api, ApiError, upload } from "@/lib/api";
import { CAT_COLOR, type Engine } from "../../model-line/engine";
import { Icon } from "../../model-line/hud";
import { addFloor, addRun, BASE_ID, byCat, centreOf, copyOf, dragOf, editItem, EQUIP_TOOLS, fileOf, fitStairs, FLOOR_COLORS, FLOOR_FILL, FLOOR_FRAME, FLOOR_ID, FLOOR_LIMIT, FLOOR_LINE, FLOOR_OPT, FLOOR_TOOLS, floorOf, type FloorSize, groupIdOf, groupItems, groupOf, isFence, isFloor, isStruct, itemOf, labelOf, LAYER_LIMIT, layerStep, layoutDiff, layoutMachines, layoutProps, machineList, machineOf, matesOf, MAX_ADDED, MEZZANINE, moveItem, newGroup, nextOf, numbersOf, ownTools, PROP_ID, propFile, putGroup, raiseOf, rebase, removeItem, resetItem, rulesFor, SCALE_LIMIT, setCoupled, SITE, spanOf, STAIRS, STRUCT_LIMIT, STRUCT_TOOLS, structOf, TINTS, ungroupItems, withMembers, type Item, type LayoutRes, type Tool, type ToolRow } from "../../model-line/plantLayout";
import { runLine, runSpans, snapAxis } from "../../model-line/snapping";
import { type Aim, type Pose, STACK_MAX } from "../../model-line/stacking";
import { risers } from "../../model-line/structures";
import { EQUIPMENT, PLACES } from "../../model-line/zoneModel";
import { COIL_GROUPS } from "./coilGroups";
import { Label, Num } from "./steps";

// 🏭 LAYOUT view: move / turn / add / remove machines and equipment on the plant. Everything is a draft until SAVE, then every page follows.
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const URL = "/master/model-items";
setCoupled(COIL_GROUPS);
const ROWS = 60; // rows drawn at once: machines (the search finds the rest), changes (MORE)
const I_TURN_L = "M3 12a9 9 0 1 0 3-6.7M3 4v5h5";
const I_TURN_R = "M21 12a9 9 0 1 1-3-6.7M21 4v5h-5";
const I_COPY = "M9 9h11v11H9zM5 15H4V4h11v1";
const I_TWICE = "M4 4h10v10H4zM10 18h10M15 13v10";
const I_PASTE = "M8 5H5v16h14V5h-3M8 3h8v4H8zM12 11v6M9 14l3 3 3-3";
const I_MACHINE = "M4 20V9h9v11M13 13h7v7M2 20h20M7 13h3M6 9V5h5v4";
const I_DEL = "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5";
const I_TOOL: Record<string, string> = {
  "EQ_RollerRack1.glb": "M4 20V5h16v15M4 15h16M7 12v3M12 12v3M17 12v3",
  "EQ_RollerRack2.glb": "M4 20V4h16v16M4 10h16M4 16h16M8 8v2M16 8v2M8 14v2M16 14v2",
  "EQ_Shelf2.glb": "M5 20V4M19 20V4M5 9h14M5 16h14",
  "EQ_Fence2m.glb": "M4 20V5M20 20V5M4 8h16M4 17h16M8 8v9M12 8v9M16 8v9",
  "EQ_Column.glb": "M7 4h10M7 20h10M12 4v16",
  "EQ_Office.glb": "M4 20V5h16v15zM4 11h9v9M16 14v.01",
  [FLOOR_FRAME]: "M4 6h16v12H4zM7 9h10v6H7z",
  [FLOOR_LINE]: "M3 13h18M3 11h18",
  [FLOOR_FILL]: "M4 6h16v12H4zM8 6v12M12 6v12M16 6v12",
  [MEZZANINE]: "M3 9h18v3H3zM5 12v8M19 12v8M3 5v4M21 5v4M3 5h18",
  [STAIRS]: "M3 20h4v-4h4v-4h4V8h4V4",
};
const I_FLOOR = "M3 8l9-4 9 4-9 4zM3 12l9 4 9-4M3 16l9 4 9-4";
const I_RAISE = "M12 19V6M7 11l5-5 5 5M5 21h14";
const I_DOWN = "M12 5v13M7 13l5 5 5-5M5 3h14";
/** toolbox groups in Thai (title of the chips) */
const CAT_TH: Record<string, string> = { ALL: "ทั้งหมด", PALLET: "พาเลท", BOX: "กล่อง", BIN: "ถัง", RACK: "ชั้นวาง", SLIDE: "สไลด์", CART: "รถราง", VEHICLE: "รถ", FENCE: "รั้ว", FLOOR: "พื้น", MARK: "เครื่องหมาย", OFFICE: "ออฟฟิศ", STRUCTURE: "โครงสร้าง", OTHER: "อื่นๆ", CUSTOM: "ของฉัน" };
const CAT_KEY = "mlm-tool-cat"; // the chip chosen last, for this visit
const STYLE_OPTS = [["SOLID", "เส้นทึบ", "#f2c81d"], ["DASH", "เส้นประ", "repeating-linear-gradient(90deg, #f2c81d 0 8px, transparent 8px 12px)"], ["REDWHITE", "ลายขาวแดง", "repeating-linear-gradient(135deg, #d63a32 0 5px, #f4f4f1 5px 10px)"], ["HAZARD", "ลายเหลืองดำ", "repeating-linear-gradient(135deg, #f2c81d 0 5px, #1b1b1b 5px 10px)"]].map(([value, th, bg]) => ({
  value,
  label: (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden className="h-2 w-10 shrink-0 rounded-sm border border-black/20" style={{ background: bg }} />
      {value === "REDWHITE" ? "RED-WHITE" : value === "HAZARD" ? "BLACK-YELLOW" : value} {th}
    </span>
  ),
}));
/** a floor tool, a floor mark: FLOOR ONLY comes on with it */
const onFloor = (t: { tcat?: string }) => t.tcat === "FLOOR" || t.tcat === "MARK";
const I_DRAW = "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3";
/** DRAW: what a drag on the floor makes · fence = a run of that tool · rect = a floor fill / frame of the box · strip = a floor fill along the line (a walkway) */
export type Draw = { kind: "fence" | "rect" | "strip"; file: string };
const STRIP_W = 1.2; // metres, width of a drawn walkway (W / D can be changed afterwards)
const DRAW_HINT: Record<Draw["kind"] | "deck", [string, string]> = {
  deck: ["DRAW MEZZANINE", "ลากเป็นสี่เหลี่ยมบนพื้นเพื่อทำชั้นสอง · ESC ออก"],
  fence: ["DRAW FENCE", "กดที่จุดเริ่มแล้วลากบนพื้นเพื่อวางรั้วเป็นแนว ปล่อยเพื่อวาง · กด Shift ค้าง = มุมอิสระ · ESC ออก"],
  rect: ["DRAW FLOOR", "ลากเป็นสี่เหลี่ยมบนพื้นเพื่อทำพื้นที่ · ESC ออก"],
  strip: ["DRAW WALKWAY", `ลากตามแนวทางเดิน (กว้าง ${STRIP_W} ม.) ปล่อยเพื่อวาง · กด Shift ค้าง = มุมอิสระ · ESC ออก`],
};
const hintOf = (d: Draw) => DRAW_HINT[d.file === MEZZANINE ? "deck" : d.kind];
const ORIGIN: Pose = { x: 0, y: 0, z: 0, rotY: 0 };
const I_UP = "M12 16V5M8 9l4-4 4 4M5 19h14";
const I_LOCK = "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3";
const I_UNLOCK = "M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.6-1.8";
const I_GROUP = "M3 3h18v18H3zM7 7h5v5H7zM12 12h5v5h-5z";
const I_UNGROUP = "M4 4h7v7H4zM13 13h7v7h-7z";
const I_NEXT = "M3 9h8v6H3zM13 12h8M17 8v8";
const THUMB_MAX = 300 * 1024; // same as the API
const TOOL_NAME = /^[A-Z0-9][A-Z0-9 \-_/().#+]{0,39}$/; // same as the API
const GLB_MAX = 25 * 1024 * 1024;
/** the prop an item shows: itself, or the one it is a copy of */
const propIdOf = (i: Item) => (PROP_ID.has(i.modelId) ? i.modelId : (/^PROP_(.+)\.glb$/.exec(i.fileName ?? "") ?? [])[1]);

const r1 = (v: number) => Math.round(v * 10) / 10; // 10 cm steps
const HOLD = 250; // ms a finger rests on a tool before it is picked up, sooner = the list scrolls

export type LayoutEdit = ReturnType<typeof useLayoutEdit>;
/** call it after the effect that creates the engine */
export function useLayoutEdit(engRef: React.RefObject<Engine | null>, tryN: number, on: boolean, layout: LayoutRes | null, patchLayout: (l: LayoutRes) => void, onPick?: () => void) {
  const toast = useToast();
  const dlg = useDialogs();
  const saved = useMemo(() => layout?.items ?? [], [layout]);
  const [draft, setDraft] = useState<Item[] | null>(null); // null = nothing changed: follows the server
  const [base, setBase] = useState<Item[]>([]); // saved rows the draft started from
  const [hist, setHist] = useState<(Item[] | null)[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const items = draft ?? saved;
  const diff = useMemo(() => (draft ? layoutDiff(base, draft) : { items: [], removed: [] }), [base, draft]);
  const count = diff.items.length + diff.removed.length;
  const dirty = count > 0;
  const canEdit = !!layout?.ready && layout.canEdit;
  const stale = useMemo(() => dirty && JSON.stringify(base) !== JSON.stringify(saved), [dirty, base, saved]);
  const next = useRef<{ id: string; fly: boolean } | null>(null); // item to select (and fly to) once the engine has it

  const heights = !!layout?.heights;
  const flex = !!layout?.flex; // script 194: floor frames / lines, own tools
  const grp = !!layout?.group; // script 195: groups, lock, labels, colours of tools
  const walkway = layout?.walkway !== false; // script 196: the WALKWAY colour
  const structs = !!layout?.structures; // script 197: line styles, scale, layers, MEZZANINE / STAIRS
  const [floorOnly, setFloorOnly] = useState(false); // only the floor and its paint are shown: painted floors are not hidden under the plant
  useEffect(() => void (FLOOR_OPT.structures = structs), [structs]);
  const floorOff = useRef(false); // turned off by hand: it stays off until the next floor tool is taken
  useEffect(() => void (FLOOR_OPT.walkway = walkway), [walkway]);
  const [draw, setDraw] = useState<Draw | null>(null);
  const read = useRef<HTMLElement | null>(null); // "6.0 M · 3 SPANS" beside DONE, written while the pointer moves
  const setRead = useCallback((el: HTMLElement | null) => {
    read.current = el;
  }, []);
  const [picked, setPicked] = useState<string[]>([]); // selected with Shift besides `sel`
  const [multi, setMulti] = useState(false); // touch: every tap adds to the selection
  const [customers, setCustomers] = useState<{ code: string; name: string }[] | null>(null);
  const [round, setRound] = useState(0); // pictures of the own tools: once more for those that came meanwhile
  const tools = useMemo(() => layout?.tools ?? [], [layout]);
  const [clip, setClip] = useState<Item[] | null>(null); // COPY: an item and what stands on it
  const pasted = useRef(""); // the next copy stands beside this one
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<{ t: Tool; x: number; y: number } | null>(null); // tool of the list in the hand
  const chip = useRef<HTMLDivElement>(null);
  const hand = useRef<{ live: boolean; stop: (drop: boolean) => void } | null>(null);
  const dragged = useRef(false); // the click that ends a drag means nothing

  const change = (list: Item[], more = false) => { // more = a held key goes on: one UNDO step
    if (busy || !canEdit || list === items) return;
    if (structs) list = fitStairs(list); // stairs at a deck are as high as it
    if (!draft) setBase(saved);
    if (!more || !draft) setHist([...hist.slice(-49), draft]);
    setDraft(list);
  };
  const undo = () => {
    setDraft(hist.at(-1) ?? null);
    setHist(hist.slice(0, -1));
  };
  const discard = () => {
    setDraft(null);
    setHist([]);
  };
  const centre = () => engRef.current?.viewCentre() ?? { x: 60, z: -30 };
  const tooHigh = (g?: Item) => {
    const max = g && rulesFor(g).maxLevels;
    toast.show("WARNING", max ? `วางซ้อนได้สูงสุด ${max} ชั้น · ถ้าวางบนพาเลทหรือชั้นวาง พื้นที่ชั้นนี้เต็มแล้ว วางเพิ่มไม่ได้` : `วางซ้อนได้สูงไม่เกิน ${STACK_MAX} เมตร`, "warn");
  };
  const isLocked = () => toast.show("WARNING", "ชิ้นนี้ (หรือชิ้นในกลุ่ม / ที่วางซ้อนอยู่) ถูกล็อกอยู่ ปลดล็อกก่อนจึงจะย้ายหรือแก้ไขได้", "warn");
  const stand = (group: Item[], p: Aim) => dragOf(items, group, heights)?.settle({ ...p, x: r1(p.x), z: r1(p.z) }) ?? null;
  /** new items of the plant: selected, and only with fly the camera goes there */
  const put = (group: Item[], at: Pose | null, fly = false, code?: string): string | undefined => {
    if (busy || !canEdit) return;
    if (!at) return void tooHigh(group[0]);
    if (items.filter((i) => i.fileName).length + group.length > MAX_ADDED) return void toast.show("WARNING", `เพิ่มอุปกรณ์ได้ไม่เกิน ${MAX_ADDED} ชิ้น`, "warn");
    const r = putGroup(items, group, at, code);
    next.current = { id: r.id, fly };
    change(r.items);
    return r.id;
  };
  /** FLOOR ONLY follows what is worked on: on with floor paint (unless it was turned off by hand), off with anything else · tool = a tool was taken: the hand choice is forgotten */
  const autoFloor = (paint: boolean, tool = false) => {
    if (tool && paint) floorOff.current = false;
    const to = paint && !floorOff.current;
    if (to === latest.current.floorOnly || (!paint && !latest.current.floorOnly)) return;
    setFloorOnly(to);
    if (to) toast.show("FLOOR ONLY", "เปิดโหมดพื้นให้แล้ว (กด F เพื่อปิด)", "ok");
  };
  const toggleFloor = () => {
    floorOff.current = floorOnly;
    setFloorOnly(!floorOnly);
    toast.show("FLOOR ONLY", floorOnly ? "แสดงทุกอย่างแล้ว" : "โหมดพื้น: แสดงและแก้ไขเฉพาะพื้น · กด F หรือปุ่มเดิมเพื่อกลับ", "ok");
  };
  const add = (file: string, code?: string) => {
    const g = newGroup(file, code);
    put(g, stand(g, { ...centre(), rotY: 0 }), true, code);
  };
  /** a machine number of the toolbox: to it when it stands on the plant, else it comes to the middle of the screen */
  const pickCode = (t: Tool) => {
    const i = itemOf(items, t.name);
    if (i && !i.hidden) engRef.current?.focusMachine(t.name);
    else if (i && matesOf(t.name).some((k) => !itemOf(items, k)?.hidden)) {
      next.current = { id: t.name, fly: true };
      change(editItem(items, t.name, { hidden: false })); // back beside its press / feeder
    } else if (i) {
      const c = centre();
      next.current = { id: t.name, fly: true };
      change(moveItem(editItem(items, t.name, { hidden: false }), t.name, { x: r1(c.x), z: r1(c.z) }));
    } else add(t.id, t.name);
  };
  const it = sel ? itemOf(items, sel) : undefined;
  const coupled = useMemo(() => (on && sel ? matesOf(sel).filter((k) => !itemOf(items, k)?.hidden) : []), [on, sel, items]); // its feeder / press
  const also = useMemo(() => picked.filter((k) => k !== sel && itemOf(items, k)?.hidden === false), [picked, sel, items]);
  const ids = useMemo(() => (sel && it ? [sel, ...also] : []), [sel, it, also]); // the selection
  const all = useMemo(() => withMembers(items, ids), [items, ids]); // with their groups
  const mates = useMemo(() => [...new Set([...coupled, ...all.filter((k) => k !== sel)])], [coupled, all, sel]); // what moves with it, marked on the plant
  const lockedN = all.filter((k) => itemOf(items, k)?.locked).length;
  const grouped = all.some((k) => groupIdOf(itemOf(items, k)!)); // a group is in the selection
  const oneGroup = grouped && new Set(all.map((k) => groupIdOf(itemOf(items, k)!))).size === 1;
  /** something that would move with it is locked (its group, the selection, what stands on them): none of them moves */
  const stuck = useMemo(() => !!sel && on && groupOf(items, sel, also).some((g) => g.locked), [sel, on, items, also]);
  const turn = (d: number) => it && (stuck ? isLocked() : change(moveItem(items, it.modelId, { rotY: it.rotY + d }, also)));
  const group = () => {
    if (!grp || !it) return;
    if (ids.length < 2) return void toast.show("WARNING", "เลือกอย่างน้อย 2 ชิ้นก่อนจัดกลุ่ม (กด Shift ค้างแล้วคลิก)", "warn");
    change(groupItems(items, ids));
    toast.show("GROUP", `จัดกลุ่ม ${all.length} ชิ้นแล้ว`, "ok");
  };
  const ungroup = () => {
    if (!grp || !grouped) return;
    change(ungroupItems(items, ids));
    toast.show("UNGROUP", "แยกกลุ่มแล้ว", "ok");
  };
  const lock = () => {
    if (!grp || !it) return;
    const to = lockedN < all.length;
    change(all.reduce((l, k) => editItem(l, k, { locked: to }), items));
    toast.show(to ? "LOCK" : "UNLOCK", to ? "ล็อกแล้ว" : "ปลดล็อกแล้ว", "ok");
  };
  /** colour of every selected tool that takes one */
  const setColor = (color: string) => grp && change(all.reduce((l, k) => (rulesFor(itemOf(l, k)!).tint && !itemOf(l, k)!.locked ? editItem(l, k, { color }) : l), items));
  /** customer code of a box / number of an NBT pallet · null = CHR / its running number */
  const setLabel = (label: string | null) => {
    const kind = it && rulesFor(it).label;
    if (!grp || !it || !kind) return;
    if (it.locked) return void isLocked();
    change(all.reduce((l, k) => (rulesFor(itemOf(l, k)!).label === kind && !itemOf(l, k)!.locked ? editItem(l, k, { label }) : l), items));
  };
  const on3d = it && PLACES.get(it.modelId)?.m;
  const file = it && (it.fileName ?? (PROP_ID.has(it.modelId) ? propFile(it.modelId) : on3d && fileOf(on3d))); // a copy of a catalog machine is an added item of the same model, of a prop = its triangles again
  const beside = (group: Item[], by: Item) => {
    const c = centreOf(by);
    return c && stand(group, { x: c.x + 2 * c.hw + 0.3, z: c.z, rotY: group[0].rotY });
  };
  const noModel = () => toast.show("WARNING", "เครื่องนี้ยังไม่มีโมเดลจริง จึงคัดลอกไม่ได้", "warn");
  const twice = () => {
    const g = it ? copyOf(items, it.modelId, file) : [];
    if (it && !g.length) noModel();
    else if (it) put(g, beside(g, it));
  };
  /** size of an item with `scale` (a floor mark) */
  const setScale = (k: number) => it && structs && rulesFor(it).scale && (it.locked ? isLocked() : change(editItem(items, it.modelId, { scale: k })));
  /** floor paint over (1) / under (-1) the paint it overlaps */
  const setLayer = (dir: 1 | -1) => {
    if (!it || !structs) return;
    if (it.locked) return void isLocked();
    const list = layerStep(items, it.modelId, dir);
    if (list === items) return void toast.show("LAYER", (it.layer ?? 0) === LAYER_LIMIT[dir > 0 ? 1 : 0] ? `ชั้นสูงสุดแล้ว (${LAYER_LIMIT[dir > 0 ? 1 : 0]})` : dir > 0 ? "อยู่บนสุดแล้ว" : "อยู่ล่างสุดแล้ว", "warn");
    change(list);
    toast.show("LAYER", dir > 0 ? "ยกขึ้นบนสุดแล้ว" : "ส่งลงล่างสุดแล้ว", "ok");
  };
  /** RAISE: on top of what covers it (floor paint: its layer) · y 0 = back down to the floor */
  const raise = (down = false) => {
    if (!it) return;
    if (isFloor(it.fileName)) return setLayer(down ? -1 : 1);
    if (stuck) return void isLocked();
    const y = down ? 0 : raiseOf(items, it.modelId);
    if (y === null) return void toast.show("RAISE", "ไม่มีของทับอยู่ด้านบน", "warn");
    change(moveItem(items, it.modelId, { y }, also));
    toast.show("RAISE", down ? "วางลงพื้นแล้ว" : `ยกขึ้นไปวางด้านบนแล้ว (สูง ${y.toFixed(2)} ม.)`, "ok");
  };
  const copy = () => {
    const g = it ? copyOf(items, it.modelId, file) : [];
    if (!it || !g.length) return it && noModel();
    setClip(g);
    pasted.current = it.modelId;
  };
  /** at the mouse on the plant, else beside the last one */
  const paste = () => {
    if (!clip) return;
    const p = mouse.current && engRef.current?.spotAt(mouse.current.x, mouse.current.y);
    const last = itemOf(items, pasted.current);
    const id = put(clip, p ? stand(clip, { ...p, rotY: clip[0].rotY }) : beside(clip, last && !last.hidden ? last : clip[0]));
    if (id) pasted.current = id;
  };
  /** the selection and its groups, without what is locked */
  const remove = () => {
    if (!it) return;
    const free = all.filter((k) => !itemOf(items, k)?.locked);
    if (!free.length) return void isLocked();
    if (free.length < all.length) toast.show("WARNING", `ข้าม ${all.length - free.length} ชิ้นที่ล็อกอยู่`, "warn");
    change(free.reduce((l, k) => removeItem(l, k), items));
  };
  /** one more of it flush at its end (a row of fences): the new one is selected, so again and again */
  const addNext = () => {
    if (!it) return;
    if (stuck) return void isLocked();
    const g = copyOf(items, it.modelId, file).slice(0, 1);
    if (!g.length) return void noModel();
    if (put(g, nextOf(items, it.modelId))) toast.show("ADD NEXT", "ต่อเพิ่มแล้ว", "ok");
  };
  const room = () => MAX_ADDED - items.filter((i) => i.fileName).length;
  const full = () => toast.show("WARNING", `เพิ่มอุปกรณ์ได้ไม่เกิน ${MAX_ADDED} ชิ้น`, "warn");
  /** DRAW let go: the run of fences (one group) / the floor fill becomes part of the draft, one UNDO step · the tool stays on for the next one */
  const drawn = (d: Draw, a: { x: number; z: number }, b: { x: number; z: number }, free: boolean) => {
    if (busy || !canEdit) return;
    if (room() < 1) return void full();
    if (d.kind === "fence") {
      const r = runSpans(a, b, spanOf(d.file), free);
      const out = addRun(items, d.file, r.spots, r.rotY, room());
      if (!out.ids.length) return;
      change(out.items);
      if (out.ids.length < r.spots.length) toast.show("WARNING", `เพิ่มอุปกรณ์ได้ไม่เกิน ${MAX_ADDED} ชิ้น วางรั้วเท่าที่ได้แล้ว`, "warn");
      else toast.show("DRAW FENCE", `วางรั้วแล้ว ${out.ids.length} ช่วง · ${(out.ids.length * spanOf(d.file)).toFixed(1)} เมตร`, "ok");
    } else if (d.kind === "strip") {
      const r = runLine(a, b, free);
      if (r.len >= 0.5) change(addFloor(items, d.file, { x: a.x + (r.dx * r.len) / 2, z: a.z + (r.dz * r.len) / 2, rotY: r.rotY }, { w: r.len, d: STRIP_W }).items);
    } else change(addFloor(items, d.file, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rotY: 0 }, { w: r1(Math.abs(b.x - a.x)), d: r1(Math.abs(b.z - a.z)) }).items);
  };
  /** the same tool again = off */
  const toggleDraw = (d: Draw) => {
    const on = !(draw?.kind === d.kind && draw.file === d.file);
    if (on) autoFloor(isFloor(d.file), true);
    setDraw(on ? d : null);
  };
  /** size / paint of the selected floor frame, line or structure · it stays selected (the engine swaps its model) */
  const resize = (p: Partial<FloorSize> & { h?: number; lineStyle?: string | null; layer?: number | null }) => it && (isFloor(it.fileName) || isStruct(it.fileName)) && (it.locked ? isLocked() : change(editItem(items, it.modelId, p)));

  /** own tools of the toolbox: saved at once for everyone, not part of the draft */
  const toolCall = async (run: () => Promise<LayoutRes>, done: string) => {
    if (busy || !canEdit) return false;
    setBusy(true);
    try {
      patchLayout(await run());
      toast.show("SAVED", done, "ok");
      return true;
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** src = a .glb file to import, or the id of a plant prop to save as a tool */
  const addTool = (name: string, nameTh: string, src: File | string) =>
    toolCall(() => {
      if (typeof src !== "string") return upload<LayoutRes>(`${URL}/tools`, src, { name, nameTh });
      const body = new FormData();
      for (const [k, v] of Object.entries({ name, nameTh, sourceId: src })) body.append(k, v);
      return api<LayoutRes>(`${URL}/tools`, { method: "POST", body });
    }, `เพิ่มเครื่องมือ ${name} แล้ว ลากจากรายการ EQUIPMENT ไปวางได้เลย`);
  const delTool = async (r: ToolRow) =>
    (await dlg.confirm({ title: "DELETE TOOL", message: `ต้องการลบเครื่องมือ ${r.name} (${r.th}) ออกจากรายการใช่หรือไม่ ทุกคนจะไม่เห็นเครื่องมือนี้อีก`, ok: "DELETE", danger: true })) &&
    toolCall(() => api<LayoutRes>(`${URL}/tools/${r.toolId}`, { method: "DELETE" }), `ลบเครื่องมือ ${r.name} แล้ว`);

  /** exactly there, no lining up: typed numbers, arrow keys */
  const shift = (at: (c: { x: number; z: number }) => { x?: number; z?: number }, more = false) => {
    const c = it && centreOf(it);
    if (!it || !c) return;
    if (stuck) return void isLocked();
    const p = dragOf(items, groupOf(items, it.modelId, also), heights)?.settle({ x: c.x, z: c.z, rotY: it.rotY, ...at(c) }, true);
    if (p) change(moveItem(items, it.modelId, p, also), more);
    else tooHigh(it);
  };

  /** a tool of the list goes to the plant in the hand · its picture follows the pointer, over the plant the engine shows the model where it would stand */
  const pickUp = (t: Tool, ev: React.PointerEvent) => {
    dragged.current = false;
    if (ev.button !== 0 || !canEdit || busy || hand.current) return;
    const paint = onFloor(t);
    const finger = ev.pointerType !== "mouse";
    const { pointerId, clientX: x0, clientY: y0 } = ev;
    const lift = finger ? 56 : 0;
    let [x, y] = [x0, y0];
    const there = t.cat === EQUIPMENT ? undefined : itemOf(items, t.name); // a machine number stands on the plant once: it comes here
    const group = there ? groupOf(items, t.name).map((g, n) => (n ? g : { ...g, hidden: false })) : t.cat === EQUIPMENT ? newGroup(t.id) : newGroup(t.id, t.name);
    const d = dragOf(items, group, heights);
    let over = false;
    let at: Pose | null = null;
    const follow = () => {
      const p = engRef.current?.spotAt(x, y - lift) ?? null; // a finger would hide the spot it points at
      over = !!p;
      at = (p && d?.settle({ ...p, x: r1(p.x), z: r1(p.z), rotY: group[0].rotY })) || null;
      engRef.current?.ghostAt(at);
      if (!chip.current) return;
      chip.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      chip.current.dataset.over = over ? (at ? "plant" : "full") : "";
    };
    const me = {
      live: false,
      stop: (drop: boolean) => {
        clearTimeout(timer);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", off);
        window.removeEventListener("blur", off);
        hand.current = null;
        if (!me.live) return;
        engRef.current?.setGhost(null);
        setDrag(null);
        if (drop && over) latest.current.drop(t, group, at);
      },
    };
    const start = () => {
      me.live = dragged.current = true;
      autoFloor(paint, true);
      engRef.current?.setGhost(group.filter((g) => !g.hidden).map((g) => machineOf(g)).filter((m) => m !== null), d?.from);
      setDrag({ t, x, y });
      follow();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      [x, y] = [e.clientX, e.clientY];
      if (me.live) return follow();
      if (Math.hypot(x - x0, y - y0) < (finger ? 10 : 6)) return;
      if (finger) me.stop(false); // it scrolls the list
      else start();
    };
    const up = (e: PointerEvent) => e.pointerId === pointerId && me.stop(true);
    const off = (e: Event) => (!(e instanceof PointerEvent) || e.pointerId === pointerId) && me.stop(false);
    const timer = finger ? setTimeout(start, HOLD) : undefined;
    hand.current = me;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", off);
    window.addEventListener("blur", off);
  };
  const drop = (t: Tool, group: Item[], at: Pose | null) => {
    const id = group[0].modelId;
    if (t.cat === EQUIPMENT || !itemOf(items, id)) put(group, at, false, t.cat === EQUIPMENT ? undefined : t.name);
    else if (at && !busy && canEdit) {
      next.current = { id, fly: false };
      change(moveItem(editItem(items, id, { hidden: false }), id, at));
    }
  };
  const holding = useCallback(() => !!hand.current?.live, []);
  const wasDrag = () => dragged.current;
  const setChip = useCallback((el: HTMLDivElement | null) => {
    chip.current = el;
  }, []);

  // shortcuts by key position (e.code), so they also work on the Thai keyboard
  const key = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (hand.current?.live) {
      if (e.code === "Escape") hand.current.stop(false);
      e.preventDefault();
      return e.stopPropagation();
    }
    if (!on || !canEdit || busy || e.altKey || overlayOpen() || t.closest?.("input, textarea, select, [contenteditable], [role=listbox], [role=combobox]")) return;
    if (draw && (e.code === "Escape" || e.code === "Enter")) {
      e.preventDefault();
      e.stopPropagation();
      return setDraw(null);
    }
    const cmd = e.ctrlKey || e.metaKey;
    const arrow = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.code];
    let run: (() => void) | undefined;
    if (cmd && it && structs && isFloor(it.fileName) && (e.code === "BracketRight" || e.code === "BracketLeft")) run = () => !e.repeat && setLayer(e.code === "BracketRight" ? 1 : -1);
    else if (!cmd && e.code === "KeyF" && !e.shiftKey) run = () => !e.repeat && toggleFloor();
    else if (cmd) run = e.code === "KeyZ" && !e.shiftKey && hist.length ? undo : e.code === "KeyD" && it && !e.repeat ? twice : grp && e.code === "KeyG" && it ? () => !e.repeat && (e.shiftKey ? ungroup() : group()) : grp && e.code === "KeyL" && it && !e.shiftKey ? () => !e.repeat && lock() : e.shiftKey ? undefined : e.code === "KeyC" && it && !window.getSelection()?.toString() ? copy : e.code === "KeyV" && clip ? () => !e.repeat && paste() : undefined;
    else if (!it) return;
    else if (arrow) {
      const r = engRef.current?.viewRight() ?? { x: 1, z: 0 }; // left / right / up / down as seen on the screen
      const step = e.shiftKey ? 1 : 0.1;
      run = () => shift((c) => ({ x: c.x + (arrow[0] * r.x + arrow[1] * r.z) * step, z: c.z + (arrow[0] * r.z - arrow[1] * r.x) * step }), e.repeat);
    } else if (e.code === "KeyR") run = () => !e.repeat && turn(e.shiftKey ? 90 : -90);
    else if (e.code === "Delete" || e.code === "Backspace") run = remove;
    else if (e.code === "Escape") run = () => engRef.current?.select(null);
    if (!run) return;
    e.preventDefault();
    e.stopPropagation(); // the camera keys of the canvas
    run();
  };
  const latest = useRef({ items, heights, change, key, drop, on, onPick, also, sel, drawn, floorOnly, autoFloor, structs });
  useEffect(() => {
    latest.current = { items, heights, change, key, drop, on, onPick, also, sel, drawn, floorOnly, autoFloor, structs };
  });
  // DRAW: a drag on the floor = a run of fences / a floor fill · the engine gives the two ends, the pale copies show what will stand there
  const drawOn = draw && on && canEdit && !busy ? draw : null; // off while saving / in another view, on again after it
  useEffect(() => {
    const eng = engRef.current;
    const d = drawOn;
    if (!eng || !d) return;
    eng.select(null);
    const say = (s: string) => read.current && (read.current.textContent = s);
    const r01 = (p: { x: number; z: number }) => ({ x: r1(p.x), z: r1(p.z) });
    if (d.kind === "rect") eng.setPick("area", (b) => latest.current.drawn(d, { x: b.x0, z: b.z0 }, { x: b.x1, z: b.z1 }, false));
    else {
      const span = spanOf(d.file);
      const strip = d.kind === "strip" ? machineOf(addFloor([], d.file, { ...ORIGIN }, { w: 1, d: STRIP_W }).items[0]) : null; // 1 m long, stretched to the run
      let was = -1; // pieces (fence) / length (strip) the pale copies were made for
      eng.setPick("line", (from, to, done, free) => {
        const a = r01(from);
        if (done || !to) {
          eng.setGhost(null);
          was = -1;
          say("");
          if (to) latest.current.drawn(d, a, to, free);
          return;
        }
        const r = strip ? runLine(a, to, free) : runSpans(a, to, span, free);
        const n = "spots" in r ? r.spots.length : r.len;
        if (n !== was) {
          was = n;
          // the run along +X from the first press: ghostAt turns it into its direction
          eng.setGhost(strip ? (r.len >= 0.5 ? [{ ...strip, x: r.len / 2, sx: r.len }] : []) : addRun([], d.file, Array.from({ length: n }, (_, k) => ({ x: (k + 0.5) * span, z: 0 })), 0).items.map((i) => machineOf(i)).filter((m) => m !== null), ORIGIN);
        }
        eng.ghostAt({ x: a.x, y: 0, z: a.z, rotY: r.rotY });
        say(strip ? `L ${r.len.toFixed(1)} M · W ${STRIP_W} M${free ? " · FREE" : ""}` : `${r.len.toFixed(1)} M · ${n} SPANS${free ? " · FREE" : ` · SNAP ${r.rotY % 180}°`}`);
      });
    }
    return () => {
      eng.setPick(null);
      eng.setGhost(null);
    };
  }, [engRef, tryN, drawOn]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => latest.current.key(e);
    const m = (e: PointerEvent) => {
      mouse.current = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null;
    };
    window.addEventListener("keydown", f, true);
    window.addEventListener("pointermove", m, { passive: true });
    return () => {
      window.removeEventListener("keydown", f, true);
      window.removeEventListener("pointermove", m);
    };
  }, []);
  useEffect(() => {
    const eng = engRef.current;
    if (!eng) return;
    const place = (id: string, at: Partial<Pose>) => latest.current.change(moveItem(latest.current.items, id, at, latest.current.also));
    eng.setSettle((id) => dragOf(latest.current.items, groupOf(latest.current.items, id, latest.current.also), latest.current.heights));
    let now: string | null = null;
    const off = [eng.on("also", (id) => setPicked((p) => (p.includes(id) ? p.filter((k) => k !== id) : [...p, id]))), eng.on("select", (s) => {
        const id = s?.id ?? null;
        // another one = a new selection · the same one again (the engine swapped its model for a new colour) keeps the others
        if (id && id !== latest.current.sel) setPicked([]);
        if (id && latest.current.on) latest.current.autoFloor(onFloor(rulesFor(itemOf(latest.current.items, id) ?? ({} as Item))));
        now = id;
        if (!id) queueMicrotask(() => now === null && setPicked([]));
        setSel(id);
        if (s && latest.current.on) latest.current.onPick?.(); // phone: the sheet steps off the plant and its handles
      }), eng.on("move", (id, x, z, at) => place(id, at ?? { x, z })), eng.on("turn", (id, rotY) => place(id, { rotY: isFloor(itemOf(latest.current.items, id)?.fileName) ? snapAxis(rotY) : rotY })), eng.on("size", (id, w, d) => latest.current.change(editItem(latest.current.items, id, { w, d }))), eng.on("scale", (id, scale) => latest.current.structs && latest.current.change(editItem(latest.current.items, id, { scale })))];
    return () => {
      off.forEach((f) => f());
      hand.current?.stop(false);
      setSel(null);
    };
  }, [engRef, tryN]);
  const shown = on ? items : saved; // the zones are always worked out on the saved plant
  useEffect(() => {
    if (layout) engRef.current?.setMachines(layoutMachines(shown), on && canEdit ? layoutProps(shown) : undefined);
    if (next.current?.fly) engRef.current?.focusMachine(next.current.id);
    else if (next.current) engRef.current?.select(next.current.id);
    next.current = null;
  }, [engRef, layout, shown, on, canEdit, tryN]);
  useEffect(() => {
    if (!on || !canEdit || busy) hand.current?.stop(false);
    engRef.current?.setEdit(on && canEdit && !busy);
  }, [engRef, on, canEdit, busy, tryN]);
  const fixed = [...items.filter((i) => i.locked).map((i) => i.modelId), ...(stuck && sel ? [sel] : [])].join("\n"); // the selected one too while a locked one would have to move with it
  useEffect(() => engRef.current?.setFixed(new Set(fixed ? fixed.split("\n") : [])), [engRef, fixed, tryN]);
  useEffect(() => engRef.current?.setMulti(multi && on), [engRef, multi, on, tryN]);
  useEffect(() => engRef.current?.setFloorOnly(floorOnly && on), [engRef, floorOnly, on, tryN]);
  // customers for the label of a box: asked once, when the first box is selected
  const box = grp && on && !!it && rulesFor(it).label === "box";
  useEffect(() => {
    if (!box || customers) return;
    let live = true;
    api<{ code: string; name: string }[]>(`${URL}/customers`).then((r) => live && setCustomers(r), () => live && setCustomers([])); // none: CHR only
    return () => void (live = false);
  }, [box, customers]);
  // own tools without a picture (saved before pictures, or just added): drawn by the engine and sent once · only the one who may change the tool
  const making = useRef(false);
  const sent = useRef(new Set<number>());
  useEffect(() => {
    const eng = engRef.current;
    const todo = tools.filter((r) => r.mine && r.thumb === null && !sent.current.has(r.toolId));
    if (!on || !canEdit || !eng || making.current || !todo.length) return;
    making.current = true;
    void (async () => {
      for (const r of todo) {
        sent.current.add(r.toolId); // once per page, also when it fails: no picture = its icon stays
        const t = ownTools([r])[0];
        const png = t && (await eng.snapshot(t.file));
        if (png && png.size <= THUMB_MAX) await upload<LayoutRes>(`${URL}/tools/${r.toolId}/thumb`, new File([png], "thumb.png", { type: "image/png" })).then(patchLayout, () => {});
      }
      making.current = false;
      setRound((n) => n + 1); // tools that came while these were made (they are not in `sent` yet)
    })();
  }, [engRef, tryN, on, canEdit, tools, patchLayout, round]);

  async function save() {
    if (!dirty || busy) return;
    const gone = diff.removed.filter((r) => base.find((b) => b.modelId === r.modelId)?.fileName).length + diff.items.filter((i) => i.hidden).length;
    if (gone && !(await dlg.confirm({ title: "SAVE LAYOUT", message: `มีการนำออกจากผัง ${gone} รายการ ทุกหน้าที่ใช้ MODEL LINE จะเปลี่ยนตาม ต้องการบันทึกใช่หรือไม่`, ok: "SAVE", danger: true }))) return;
    setBusy(true);
    try {
      patchLayout(await api<LayoutRes>(URL, { method: "PUT", body: diff }));
      discard();
      toast.show("SAVED", `บันทึกผังโรงงานแล้ว ${count} รายการ`, "ok");
    } catch (e) {
      const msg = (e as Error).message;
      if (e instanceof ApiError && e.status === 409) {
        const l = await api<LayoutRes>(URL).catch(() => null);
        if (l && draft) {
          patchLayout(l);
          setBase(l.items);
          setDraft(rebase(base, draft, l.items));
          setHist([]);
        }
        toast.show("DATA CHANGED", `${msg} · ${l ? "โหลดผังล่าสุดให้แล้ว งานที่แก้ยังอยู่ ตรวจดูแล้วกด SAVE อีกครั้ง" : "งานที่แก้ยังอยู่ กรุณาลองบันทึกอีกครั้ง"}`, "warn");
      }
      else toast.show("ERROR", msg, "error");
    } finally {
      setBusy(false);
    }
  }
  const numbers = useMemo(() => (on ? numbersOf(items) : new Map<string, number>()), [on, items]);
  const fence = it && file && isFence(rulesFor(it)) ? file : null; // the selected one is a fence: DRAW FENCE draws more of it
  return { structs, floorOnly, toggleFloor, autoFloor, setScale, setLayer, raise, walkway, draw: drawOn, setDraw, toggleDraw, setRead, fence, grp, stuck, ids, all, coupled, lockedN, grouped, oneGroup, group, ungroup, lock, addNext, setColor, setLabel, customers, numbers, multi, setMulti, items, saved, base, draft, diff, count, dirty, canEdit, ready: !!layout?.ready, loaded: !!layout, stale, busy, heights, flex, tools, sel, it, mates, hist, clip, drag, setChip, change, undo, discard, add, pickCode, pickUp, holding, wasDrag, turn, shift, twice, copy, paste, remove, resize, addTool, delTool, save };
}

/** a prop: what it is in both languages */
const titleOf = (i: Item) => {
  const p = PROP_ID.get(i.modelId);
  return p ? `${p.name} · ${p.th}` : (i.name ?? i.modelId);
};
const shortOf = (id: string) => (BASE_ID.get(id)?.name ?? id).replace(/ (FEEDER|STRIP GUIDE)\b.*/, "");
/** the selected one first, then what moves with it: PM-200-19 + FM 200 08 */
const groupTitle = (it: Item, mates: string[]) => (mates.length ? [...new Set([it.modelId, ...mates].map(shortOf))].join(" + ") : titleOf(it));
/** one item: its name · more: how many (with their groups) */
const selTitle = (e: Pick<LayoutEdit, "it" | "coupled" | "all">) => (e.all.length > 1 ? `${e.all.length} ITEMS SELECTED` : e.it ? groupTitle(e.it, e.coupled) : "");
const COLOR_OPTS = Object.entries(FLOOR_COLORS).map(([value, c]) => ({
  value,
  label: (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden className="size-3 shrink-0 rounded-sm border border-black/20" style={{ background: value === "HAZARD" ? `repeating-linear-gradient(135deg, ${c} 0 3px, #1b1b1b 3px 6px)` : c, ...(value === "WALKWAY" && { borderColor: "#f3ecb0", borderWidth: 2 }) }} />
      {value}
    </span>
  ),
}));
/** BLACK / GREY need script 195, WALKWAY script 196 · the colour an item already has is always shown */
const colorOpts = (e: Pick<LayoutEdit, "grp" | "walkway">, now: string) => COLOR_OPTS.filter((o) => o.value === now || (o.value === "WALKWAY" ? e.walkway : o.value === "BLACK" || o.value === "GREY" ? e.grp : true));
/** quick tools of the selected machine, over the plant */
export function LayoutBar({ e, compact, onDone }: { e: LayoutEdit; compact: boolean; onDone: () => void }) {
  const { setRead } = e;
  if (e.draw && e.canEdit)
    return (
      <div className={cx("mlm-tool is-layout pointer-events-auto", compact && "is-compact")} role="toolbar" aria-label={hintOf(e.draw)[0]}>
        <span className="min-w-0 flex-1 truncate" title={hintOf(e.draw)[1]}>
          {hintOf(e.draw)[0]}
          <span className="font-semibold opacity-70"> · {hintOf(e.draw)[1]}</span>
        </span>
        <b ref={setRead} className="shrink-0 font-mono text-[11px] font-extrabold" aria-live="off" />
        <button type="button" className="is-main" title="จบการวาด (ESC / ENTER)" onClick={() => e.setDraw(null)}>
          DONE
        </button>
      </div>
    );
  if (!e.it || !e.canEdit) return null;
  const b = (label: string, k: string, d: string, fn: () => void, text?: string, off = false, pressed?: boolean) => (
    <button type="button" className="inline-flex items-center justify-center gap-1 !px-2.5" aria-label={label} aria-pressed={pressed} title={`${label} (${k})`} disabled={e.busy || off} onClick={fn}>
      <Icon d={d} />
      {text}
    </button>
  );
  const locked = e.stuck;
  const title = selTitle(e);
  return (
    <div className={cx("mlm-tool is-layout pointer-events-auto", compact && "is-compact")} role="toolbar" aria-label={`จัดวาง ${title}`}>
      <span className="min-w-0 flex-1 truncate" title="ลากวงกลมกลางหรือลูกศรเพื่อย้าย · ลากปุ่มบนวงแหวนเพื่อหมุน">
        {title}
        {locked ? <span className="font-semibold opacity-70"> · LOCKED ล็อกอยู่ ย้ายไม่ได้</span> : !compact && <span className="font-semibold opacity-70"> · ลากลูกศรเพื่อย้าย ลากวงแหวนเพื่อหมุน</span>}
      </span>
      <div className="mlm-tools">
        {b("หมุนซ้าย 90°", "Shift+R", I_TURN_L, () => e.turn(90), "90°", locked)}
        {b("หมุนขวา 90°", "R", I_TURN_R, () => e.turn(-90), "90°", locked)}
        {b("COPY · คัดลอกพร้อมของที่ซ้อนอยู่", "Ctrl+C", I_COPY, e.copy, "COPY")}
        {b("PASTE · วางสำเนา", "Ctrl+V", I_PASTE, e.paste, "PASTE", !e.clip)}
        {b("ทำซ้ำไว้ข้าง ๆ", "Ctrl+D", I_TWICE, e.twice)}
        {e.grp && (e.grouped && (e.oneGroup || e.ids.length < 2) ? b("UNGROUP · แยกกลุ่ม", "Ctrl+Shift+G", I_UNGROUP, e.ungroup) : b("GROUP · จัดกลุ่มที่เลือก (Shift+คลิก เลือกหลายชิ้น)", "Ctrl+G", I_GROUP, e.group, undefined, e.ids.length < 2))}
        {e.grp && b(e.lockedN ? "UNLOCK · ปลดล็อก" : "LOCK · ล็อกตำแหน่ง", "Ctrl+L", e.lockedN ? I_LOCK : I_UNLOCK, e.lock, undefined, false, e.lockedN > 0)}
        {b(e.coupled.length ? `เอา ${titleOf(e.it)} ออกจากผัง (เฉพาะตัวนี้)` : "เอาออกจากผัง", "Delete", I_DEL, e.remove, undefined, e.lockedN === e.all.length)}
      </div>
      <button type="button" className="is-main" onClick={onDone}>
        DONE
      </button>
    </div>
  );
}

/** picture of a tool (public/model-line/thumb), its icon while there is none */
function Thumb({ t, src }: { t: Tool; src?: string | null }) {
  const [none, setNone] = useState("");
  const url = src ?? (!t.file || t.file[0] === "/" ? "" : `/model-line/thumb/${encodeURIComponent(t.file.replace(/\.glb$/i, ""))}.webp`); // src = picture of an own tool (API) · "/..." = uploaded or made in the engine: no picture file
  return (
    <span className="mlm-thumb">
      {!url || none === url ? (
        <Icon d={I_TOOL[t.id] ?? I_MACHINE} className="size-5" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- small static file, no optimizer on the plant server
        <img src={url} alt="" width={44} height={44} loading="lazy" decoding="async" draggable={false} style={src ? { objectFit: "contain" } : undefined} onError={() => setNone(url)} />
      )}
    </span>
  );
}

export function LayoutPanel({ e, engRef, tablet, onPlaced }: { e: LayoutEdit; engRef: React.RefObject<Engine | null>; tablet: boolean; onPlaced: () => void }) {
  const dlg = useDialogs();
  const [kind, setKind] = useState<"EQUIPMENT" | "MACHINES" | "CHANGES">("EQUIPMENT");
  const [cat, setCat] = useState("");
  const [tc, setTc] = useState(""); // chip of the EQUIPMENT list
  useEffect(() => {
    const t = setTimeout(() => setTc(window.sessionStorage.getItem(CAT_KEY) ?? ""), 0); // after the first paint: the same HTML as the server
    return () => clearTimeout(t);
  }, []);
  const [q, setQ] = useState("");
  const [more, setMore] = useState(ROWS); // rows of CHANGES
  const [name, setName] = useState<{ id: string; v: string } | null>(null);
  const [form, setForm] = useState<{ src: string | null; name: string; th: string; file: File | null } | null>(null); // new own tool: src = prop id, null = a GLB file
  const [cust, setCust] = useState<string | null>(null); // the box whose CUSTOMER list is open before a code is chosen
  const [no, setNo] = useState<{ id: string; v: string } | null>(null); // NBT number being typed
  const equip = useMemo(() => [...(e.flex ? FLOOR_TOOLS : []), ...(e.structs ? STRUCT_TOOLS : []), ...EQUIP_TOOLS, ...ownTools(e.tools)], [e.flex, e.structs, e.tools]);
  const rowOf = useMemo(() => new Map(e.tools.map((r) => [r.file, r])), [e.tools]);
  const chips = useMemo(() => byCat(equip, "", new Set(rowOf.keys())).counts, [equip, rowOf]);
  const chip = chips.some(([k]) => k === tc) ? tc : ""; // a group that is gone = ALL
  const equipOn = useMemo(() => byCat(equip, chip, new Set(rowOf.keys())).list, [equip, chip, rowOf]);
  const pickChip = (k: string) => {
    setTc(k);
    window.sessionStorage.setItem(CAT_KEY, k);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the uploaded models come with the layout (setModels)
  const machines = useMemo(() => machineList(), [e.saved]);
  const onPlant = useMemo(() => new Map(e.items.map((i) => [i.modelId, !i.hidden])), [e.items]);
  const tools = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/);
    return machines.filter((t) => (!cat || t.cat === cat) && words.every((w) => `${t.name} ${t.model} ${t.cat} ${t.th ?? ""}`.toLowerCase().includes(w)));
  }, [machines, q, cat]);
  const cats = useMemo(() => [...new Set(machines.map((t) => t.cat))].sort(), [machines]);
  const unsaved = new Set(e.diff.items.map((i) => i.modelId));
  const { it } = e;
  const c = it && centreOf(it);
  const ro = !e.canEdit || e.busy;
  const locked = e.stuck;
  const many = e.all.length > 1;
  const rules = it && e.grp ? rulesFor(it) : {};
  const byCust = !!it && (!!it.label || cust === it.modelId);
  const floor = it && isFloor(it.fileName) ? floorOf(it) : null;
  const struct = it && isStruct(it.fileName) ? structOf(it) : null;
  const lim = struct && STRUCT_LIMIT[struct.stairs ? STAIRS : MEZZANINE];
  const scaled = !!it && e.structs && !!rulesFor(it).scale;
  const propId = it && propIdOf(it);
  const canTool = e.flex && !ro && !!propId && PROP_ID.has(propId) && !rowOf.has(propFile(propId));
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form || e.busy) return;
    const [n, th] = [form.name.trim().replace(/\s+/g, " ").toUpperCase(), form.th.trim()];
    const bad = !TOOL_NAME.test(n) ? "NAME ต้องเป็นภาษาอังกฤษตัวพิมพ์ใหญ่ ตัวเลข หรือ - _ / ( ) . # + ไม่เกิน 40 ตัวอักษร" : !th ? "กรุณากรอกชื่อภาษาไทย" : form.src ? "" : !form.file ? "กรุณาเลือกไฟล์ .GLB" : !/\.glb$/i.test(form.file.name) ? "รองรับเฉพาะไฟล์ .GLB" : form.file.size > GLB_MAX ? "ไฟล์ใหญ่เกิน 25 MB" : "";
    if (bad) return void dlg.alert({ title: "WARNING", message: bad });
    if (await e.addTool(n, th, form.src ?? form.file!)) setForm(null);
  };
  const { holding, setChip, drag } = e;
  // a finger that holds a tool must not scroll the list (React listeners are passive)
  const listRef = useCallback(
    (el: HTMLDivElement | null) => {
      const f = (ev: TouchEvent) => holding() && ev.cancelable && ev.preventDefault();
      el?.addEventListener("touchmove", f, { passive: false });
      return () => el?.removeEventListener("touchmove", f);
    },
    [holding],
  );

  const tile = (t: Tool, i: number) => {
    const eq = t.cat === EQUIPMENT;
    const there = !eq && (onPlant.get(t.name) ?? BASE_ID.has(t.name));
    return (
    <button key={t.id} type="button" className={cx("mlm-zone", !ro && "is-tool", drag?.t.id === t.id && "is-held")} disabled={ro && !there} style={{ ["--c" as string]: CAT_COLOR[t.cat] ?? "#8d8468", ["--i" as string]: Math.min(i, 8) }} onPointerDown={(ev) => e.pickUp(t, ev)} onContextMenu={(ev) => holding() && ev.preventDefault()} onClick={(ev) => {
      if (ev.detail && e.wasDrag()) return;
      e.autoFloor(eq && onFloor(t), true);
      if (eq) e.add(t.id);
      else e.pickCode(t);
      onPlaced();
    }} title={there ? "อยู่บนผังแล้ว · แตะเพื่อไปที่เครื่อง หรือลากไปวางตำแหน่งใหม่" : "ลากไปวางบนผังตรงที่ต้องการ หรือแตะเพื่อวางกลางจอ"}>
      {!eq && <i aria-hidden />}
      <Thumb t={t} src={rowOf.get(t.id)?.thumb} />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[12.5px] font-extrabold">{t.name}</b>
        <span className="block truncate text-[11px] font-semibold text-ink-soft">{eq ? t.th : t.placeholder ? `${t.cat} · ยังไม่มีโมเดลจริง` : `${t.cat} · ${t.th ?? t.model}`}</span>
      </span>
      <span className="shrink-0 text-right font-mono text-[10.5px] font-bold text-ink-soft">
        {t.w.toFixed(1)} × {t.d.toFixed(1)} ม.
      </span>
      {there ? (
        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-extrabold text-ink-soft">บนผัง</span>
      ) : (
        <b className="text-accent" aria-hidden>
          ＋
        </b>
      )}
    </button>
    );
  };
  const KINDS = ["EQUIPMENT", "MACHINES", "CHANGES"] as const;

  return (
    <>
      <header className="p-3 pb-2">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-[15px] font-extrabold">LAYOUT</h2>
          <button type="button" className={cx("mlm-add inline-flex items-center gap-1", e.floorOnly && "!bg-accent !text-white")} aria-pressed={e.floorOnly} aria-label="FLOOR ONLY" title="FLOOR ONLY · แสดงและแก้ไขเฉพาะพื้น ซ่อนเครื่องจักรและของในโรงงาน (F)" onClick={e.toggleFloor}>
            <Icon d={I_FLOOR} className="size-3.5" /> {!tablet && "FLOOR ONLY"}
          </button>
        </div>
        <p className="text-[11px] font-semibold text-ink-soft">ลากอุปกรณ์จากรายการไปวางบนผังได้เลย (จอสัมผัส แตะค้างแล้วลาก) · แตะเครื่อง หรือของที่วางอยู่ในโรงงาน เพื่อเลือก ย้าย หมุน · บันทึกแล้วทุกหน้าเปลี่ยนตาม</p>
      </header>
      <div className="grid gap-2 px-3 pb-2">
        {e.loaded && !e.ready && (
          <p role="alert" className="mlm-note is-warn">
            ยังไม่ได้รัน script 174 (174_Model_Items.sql) จึงยังแก้ผังไม่ได้
          </p>
        )}
        {!e.loaded && <p className="mlm-note">กำลังโหลดผังโรงงาน หรือ API ยังไม่รองรับ</p>}
        {e.ready && !e.heights && <p className="mlm-note is-warn">ยังไม่ได้รัน script 179 (179_Model_Item_Height.sql) จึงยังวางซ้อนกันไม่ได้ ส่วนอื่นใช้ได้ตามปกติ</p>}
        {e.ready && !e.flex && <p className="mlm-note is-warn">ยังไม่ได้รัน script 194 (194_Model_Line_Flex.sql) จึงยังไม่มี FLOOR FRAME / FLOOR LINE / IMPORT GLB / SAVE AS TOOL ส่วนอื่นใช้ได้ตามปกติ</p>}
        {e.ready && e.flex && !e.grp && <p className="mlm-note is-warn">ยังไม่ได้รัน script 195 (195_Model_Line_Group_Lock.sql) จึงยังไม่มี GROUP / LOCK / สี / LABEL ส่วนอื่นใช้ได้ตามปกติ</p>}
        {e.ready && !e.canEdit && <p className="mlm-note">ดูได้อย่างเดียว (ไม่มีสิทธิ์แก้ไข MODEL LINE)</p>}
        {e.ready && e.flex && e.grp && !e.structs && <p className="mlm-note is-warn">ยังไม่ได้รัน script 197 (197_Model_Line_Structures.sql) จึงยังไม่มี LINE STYLE / SCALE / LAYER / MEZZANINE / STAIRS ส่วนอื่นใช้ได้ตามปกติ</p>}
        {e.floorOnly && (
          <p className="mlm-note" role="status">
            <b>FLOOR ONLY</b> · โหมดพื้น: แสดงและแก้ไขเฉพาะพื้น{" "}
            <button type="button" onClick={e.toggleFloor}>
              แสดงทั้งหมด (F)
            </button>
          </p>
        )}
        {e.stale && <p role="alert" className="mlm-note is-warn">มีคนบันทึกผังระหว่างที่คุณแก้อยู่ · บันทึกต่อได้ ถ้าแก้เครื่องเดียวกันระบบจะแจ้งก่อน</p>}
        {e.draw && (
          <p className="mlm-note" role="status">
            <b>{hintOf(e.draw)[0]}</b> · {hintOf(e.draw)[1]}{" "}
            <button type="button" onClick={() => e.setDraw(null)}>
              DONE
            </button>
          </p>
        )}
        {it && c ? (
          <div className="mlm-card is-open" key={it.modelId}>
            {many ? (
              <b className="block truncate font-mono text-[13px] font-extrabold">{selTitle(e)}</b>
            ) : it.fileName ? (
              <input
                className="field !px-2 !text-xs font-extrabold"
                aria-label="NAME"
                maxLength={100}
                readOnly={ro}
                value={name?.id === it.modelId ? name.v : (it.name ?? "")}
                onChange={(ev) => setName({ id: it.modelId, v: ev.target.value })}
                onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
                onBlur={() => {
                  if (name?.id === it.modelId && name.v.trim() && name.v.trim() !== it.name) e.change(editItem(e.items, it.modelId, { name: name.v.trim() }));
                  setName(null);
                }}
              />
            ) : (
              <b className="block truncate font-mono text-[13px] font-extrabold">{groupTitle(it, e.coupled)}</b>
            )}
            {e.lockedN > 0 && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-extrabold text-ink-soft">
                <Icon d={I_LOCK} className="size-3" /> LOCKED{many ? ` ${e.lockedN}/${e.all.length}` : ""}
              </span>
            )}
            {(e.mates.length > 0 || many) && <p className="text-[10.5px] font-semibold text-ink-soft">{many ? "ย้ายและหมุนไปด้วยกัน · กด Shift ค้างแล้วคลิกเพื่อเพิ่ม/เอาออก" : `กลุ่มเดียวกัน ย้ายและหมุนไปด้วยกัน · ตำแหน่งด้านล่างเป็นของ ${it.modelId}`}</p>}
            {e.grp && !ro && (
              <div className="mt-2 flex flex-wrap gap-1.5" role="toolbar" aria-label="SELECTION">
                {e.grouped && (e.oneGroup || e.ids.length < 2) ? (
                  <button type="button" className="mlm-add inline-flex items-center gap-1" title="แยกกลุ่ม ให้ย้ายทีละชิ้นได้ (Ctrl+Shift+G)" onClick={e.ungroup}>
                    <Icon d={I_UNGROUP} className="size-3.5" /> UNGROUP
                  </button>
                ) : (
                  <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={e.ids.length < 2} title={e.ids.length < 2 ? "เลือกอย่างน้อย 2 ชิ้นก่อนจัดกลุ่ม (กด Shift ค้างแล้วคลิก)" : "จัดกลุ่ม ให้ย้ายไปด้วยกัน (Ctrl+G)"} onClick={e.group}>
                    <Icon d={I_GROUP} className="size-3.5" /> GROUP
                  </button>
                )}
                <button type="button" className="mlm-add inline-flex items-center gap-1" aria-pressed={e.lockedN === 0 ? false : e.lockedN === e.all.length ? true : "mixed"} title="ล็อกตำแหน่ง: ย้าย หมุน ลบไม่ได้จนกว่าจะปลดล็อก (Ctrl+L)" onClick={e.lock}>
                  <Icon d={e.lockedN ? I_LOCK : I_UNLOCK} className="size-3.5" /> {e.lockedN === e.all.length ? "UNLOCK" : "LOCK"}
                </button>
                <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={locked || many} title="ต่อเพิ่มอีกชิ้นชิดปลายตามแนวยาว เช่น รั้ว ราวท่อ (กดซ้ำเพื่อต่อไปเรื่อย ๆ)" onClick={e.addNext}>
                  <Icon d={I_NEXT} className="size-3.5" /> ADD NEXT
                </button>
                {e.fence && (
                  <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={many} title="วาดรั้วแบบนี้เป็นแนว: ลากบนพื้นแล้วปล่อย วางต่อกันให้เองทั้งแนว" onClick={() => e.toggleDraw({ kind: "fence", file: e.fence! })}>
                    <Icon d={I_DRAW} className="size-3.5" /> DRAW FENCE
                  </button>
                )}
                {!many && (floor ? e.structs : e.heights) && (
                  <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={locked} title={floor ? "ยกพื้นนี้ขึ้นบนสุดของพื้นที่ทับกันอยู่ (Ctrl+])" : "ถูกของอื่นทับอยู่: ยกขึ้นไปวางบนของที่ทับ"} onClick={() => e.raise()}>
                    <Icon d={I_RAISE} className="size-3.5" /> RAISE
                  </button>
                )}
                {!many && !floor && e.heights && (it.y ?? 0) > 0 && (
                  <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={locked} title="วางกลับลงพื้น" onClick={() => e.raise(true)}>
                    <Icon d={I_DOWN} className="size-3.5" /> TO FLOOR
                  </button>
                )}
                <button type="button" className="mlm-add inline-flex items-center gap-1" aria-pressed={e.multi} title="เลือกหลายชิ้น: แตะชิ้นอื่นเพื่อเพิ่ม/เอาออก (จอสัมผัส) · บนคอมกด Shift ค้างแล้วคลิก" onClick={() => e.setMulti(!e.multi)}>
                  {e.multi ? "SELECT+ ON" : "SELECT+"}
                </button>
              </div>
            )}
            {many ? (
              <p className="mt-2 text-[10.5px] font-semibold text-ink-soft">ตำแหน่งแก้ได้ทีละชิ้น · ลากชิ้นที่เลือกเพื่อย้ายทั้งหมด</p>
            ) : (
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                <Num label="X (ม.)" value={c.x} lo={SITE.x0} hi={SITE.x1} ro={ro || locked} onCommit={(x) => e.shift(() => ({ x }))} />
                <Num label="Z (ม.)" value={c.z} lo={SITE.z0} hi={SITE.z1} ro={ro || locked} onCommit={(z) => e.shift(() => ({ z }))} />
                <Num label="Y สูง (ม.)" value={Math.round((it.y ?? 0) * 100) / 100} lo={0} hi={STACK_MAX} ro onCommit={() => {}} />
                <Num label="ROT (°)" value={it.rotY} lo={-360} hi={360} ro={ro || locked} onCommit={(rotY) => e.turn(rotY - it.rotY)} />
              </div>
            )}
            {rules.tint && (
              <div className="mt-2">
                <Label>COLOR</Label>
                <div role="radiogroup" aria-label="COLOR" className="flex flex-wrap gap-1.5">
                  {Object.entries(TINTS).map(([v, hex]) => (
                    <button key={v} type="button" role="radio" aria-checked={(it.color ?? "BLACK") === v} aria-label={v} title={v} disabled={ro || locked} className={cx("mlm-color", !many && (it.color ?? "BLACK") === v && "is-on", v === "WHITE" && "outline outline-1 outline-black/20")} style={{ ["--c" as string]: hex }} onClick={() => e.setColor(v)} />
                  ))}
                </div>
              </div>
            )}
            {rules.label === "box" && !many && (
              <div className="mt-2 grid grid-cols-[1fr_1.4fr] gap-1.5">
                <div className="min-w-0">
                  <Label>LABEL</Label>
                  {ro || locked ? (
                    <b className="text-xs">{labelOf(rules, it)}</b>
                  ) : (
                    <Select
                      value={byCust ? "CUSTOMER" : "CHR"}
                      ariaLabel="LABEL"
                      options={[{ value: "CHR", label: "CHR" }, { value: "CUSTOMER", label: "CUSTOMER" }]}
                      onChange={(v) => {
                        setCust(v === "CUSTOMER" ? it.modelId : null);
                        if (v === "CHR" && it.label) e.setLabel(null);
                      }}
                    />
                  )}
                </div>
                {byCust && !ro && !locked && (
                  <div className="min-w-0">
                    <Label>CUSTOMER CODE · {labelOf(rules, it)}</Label>
                    <ComboBox value={it.label ?? ""} options={(e.customers ?? []).map((k) => ({ value: k.code.trim().toUpperCase(), label: k.code, sub: k.name }))} onChange={(v) => e.setLabel(v.trim().toUpperCase() || null)} placeholder="ค้นหารหัสลูกค้า" ariaLabel="CUSTOMER CODE" mono />
                  </div>
                )}
              </div>
            )}
            {rules.label === "number" && !many && (
              <label className="mt-2 block min-w-0">
                <Label>NBT NO. · มีจริง {e.numbers.size} ตัว</Label>
                <input
                  className="field !px-2 !text-xs font-extrabold uppercase"
                  aria-label="NBT NO."
                  inputMode="numeric"
                  maxLength={40}
                  readOnly={ro || locked}
                  placeholder={`${e.numbers.get(it.modelId) ?? ""} (เลขรันอัตโนมัติ)`}
                  value={no?.id === it.modelId ? no.v : (it.label ?? "")}
                  onChange={(ev) => setNo({ id: it.modelId, v: ev.target.value })}
                  onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
                  onBlur={() => {
                    const v = no?.id === it.modelId ? no.v.trim().replace(/\s+/g, " ").toUpperCase() : null;
                    setNo(null);
                    if (v === null || v === (it.label ?? "")) return;
                    if (v && !/^[A-Z0-9][A-Z0-9 ./#()_-]{0,39}$/.test(v)) return void dlg.alert({ title: "WARNING", message: "NBT NO. ต้องเป็นตัวเลข หรือภาษาอังกฤษ - _ . / # ( ) ไม่เกิน 40 ตัวอักษร" });
                    e.setLabel(v || null);
                  }}
                />
              </label>
            )}
            {floor && (
              <div className={cx("mt-2 grid gap-1.5", floor.line ? "grid-cols-[1fr_1fr_2fr]" : "grid-cols-[1fr_1fr_1fr_1.7fr]")}>
                <Num label={floor.line ? "LENGTH (ม.)" : "W (ม.)"} value={floor.w} lo={FLOOR_LIMIT.size[0]} hi={FLOOR_LIMIT.size[1]} ro={ro} onCommit={(w) => e.resize({ w })} />
                {!floor.line && <Num label="D (ม.)" value={floor.d} lo={FLOOR_LIMIT.size[0]} hi={FLOOR_LIMIT.size[1]} ro={ro} onCommit={(d) => e.resize({ d })} />}
                {floor.fill ? (
                  <Num label="EDGE (ม.) 0 = ไม่มี" value={floor.lineW} lo={0} hi={FLOOR_LIMIT.lineW[1]} ro={ro} onCommit={(v) => e.resize({ lineW: v < FLOOR_LIMIT.lineW[0] ? null : v })} />
                ) : (
                  <Num label="LINE (ม.)" value={floor.lineW} lo={FLOOR_LIMIT.lineW[0]} hi={FLOOR_LIMIT.lineW[1]} ro={ro} onCommit={(lineW) => e.resize({ lineW })} />
                )}
                <div className="min-w-0">
                  <Label>COLOR</Label>
                  {ro ? <b className="text-xs">{floor.color}</b> : <Select value={floor.color} onChange={(color) => e.resize({ color, ...(floor.fill && color === "WALKWAY" && !floor.lineW && { lineW: 0.12 }) })} ariaLabel="COLOR" options={colorOpts(e, floor.color)} />}
                </div>
              </div>
            )}
            {floor && e.structs && (
              <div className="mt-2 grid grid-cols-[1.9fr_0.8fr_auto_auto] items-end gap-1.5">
                <div className="min-w-0">
                  <Label>{floor.fill ? "EDGE STYLE" : "LINE STYLE"}</Label>
                  {ro ? <b className="text-xs">{floor.style ?? "SOLID"}</b> : <Select value={floor.style ?? "SOLID"} onChange={(v) => e.resize({ lineStyle: v === "SOLID" ? null : v })} ariaLabel="LINE STYLE" options={STYLE_OPTS} />}
                </div>
                <Num label="LAYER" value={it.layer ?? 0} lo={LAYER_LIMIT[0]} hi={LAYER_LIMIT[1]} ro={ro} onCommit={(v) => e.resize({ layer: Math.round(v) })} />
                <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={ro} aria-label="BRING UP" title="BRING UP · ขึ้นบน: อยู่เหนือพื้นที่ทับกัน (Ctrl+])" onClick={() => e.setLayer(1)}>
                  <Icon d={I_RAISE} className="size-3.5" /> UP
                </button>
                <button type="button" className="mlm-add inline-flex items-center gap-1" disabled={ro} aria-label="SEND DOWN" title="SEND DOWN · ลงล่าง: อยู่ใต้พื้นที่ทับกัน (Ctrl+[)" onClick={() => e.setLayer(-1)}>
                  <Icon d={I_DOWN} className="size-3.5" /> DOWN
                </button>
              </div>
            )}
            {struct && lim && (
              <>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  <Num label="W (ม.)" value={struct.w} lo={lim.w[0]} hi={lim.w[1]} ro={ro} onCommit={(w) => e.resize({ w })} />
                  <Num label={struct.stairs ? "D RUN (ม.)" : "D (ม.)"} value={struct.d} lo={lim.d[0]} hi={lim.d[1]} ro={ro} onCommit={(d) => e.resize({ d })} />
                  <Num label={struct.stairs ? "H RISE (ม.)" : "H DECK (ม.)"} value={struct.h} lo={lim.h[0]} hi={lim.h[1]} ro={ro} onCommit={(h) => e.resize({ h })} />
                </div>
                {struct.stairs ? (
                  <p className="mt-1.5 text-[10.5px] font-semibold text-ink-soft">ขึ้นได้ {risers(struct.h)} ขั้น · ลากบันไดให้ชนขอบชั้นสอง (MEZZANINE) ระบบจะปรับความสูงให้เท่าชั้นและเว้นราวกันตกให้ · วางใต้ชั้นสอง = เจาะช่องบันไดให้</p>
                ) : (
                  <div className="mt-2">
                    <Label>DECK COLOR · ราวกันตกอยู่ขอบเปิดอัตโนมัติ</Label>
                    <div role="radiogroup" aria-label="DECK COLOR" className="flex flex-wrap gap-1.5">
                      {Object.entries(TINTS).map(([v, hex]) => (
                        <button key={v} type="button" role="radio" aria-checked={struct.color === v} aria-label={v} title={v} disabled={ro || locked} className={cx("mlm-color", struct.color === v && "is-on", v === "WHITE" && "outline outline-1 outline-black/20")} style={{ ["--c" as string]: hex }} onClick={() => e.resize({ color: v })} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
            {scaled && !many && (
              <div className="mt-2 grid grid-cols-[1fr_auto_auto_auto] items-end gap-1.5">
                <Num label="SCALE (เท่า)" value={it.scale ?? 1} lo={SCALE_LIMIT[0]} hi={SCALE_LIMIT[1]} ro={ro || locked} onCommit={(k) => e.setScale(k)} />
                {[0.5, 1, 2].map((k) => (
                  <button key={k} type="button" className="mlm-add" disabled={ro || locked} aria-pressed={(it.scale ?? 1) === k} title={`ขนาด ${k} เท่า · หรือลากปุ่มสี่เหลี่ยมที่มุมบนผัง`} onClick={() => e.setScale(k)}>
                    {k}x
                  </button>
                ))}
              </div>
            )}
            {canTool && !form && (
              <button type="button" className="mlm-add mt-2" title="บันทึกของชิ้นนี้เป็นเครื่องมือในรายการ EQUIPMENT ให้ทุกคนลากไปวางได้" onClick={() => setForm({ src: propId!, name: PROP_ID.get(propId!)!.name, th: PROP_ID.get(propId!)!.th, file: null })}>
                SAVE AS TOOL
              </button>
            )}
            {!tablet && !ro && (
              <p className="mt-2 text-[10.5px] font-semibold leading-relaxed text-ink-soft">
                <b>R</b> หมุนขวา · <b>Shift+R</b> หมุนซ้าย · <b>ลูกศร</b> เลื่อน 10 ซม. (กด Shift = 1 ม.) · <b>Shift+ลากวงแหวน</b> หมุนอิสระ ·{(floor || struct || scaled) && <> <b>ลากปุ่มสี่เหลี่ยม</b> ปรับขนาด ·</>}{floor && e.structs && <> <b>Ctrl+] / Ctrl+[</b> ขึ้นบน / ลงล่าง ·</>} <b>F</b> โหมดพื้น · <b>Delete</b> เอาออก · <b>Ctrl+C</b> คัดลอก · <b>Ctrl+V</b> วางตรงที่เมาส์ชี้ · <b>Ctrl+D</b> ทำซ้ำ · <b>Ctrl+Z</b> ย้อน{e.grp && <> · <b>Shift+คลิก</b> เลือกหลายชิ้น · <b>Ctrl+G</b> จัดกลุ่ม · <b>Ctrl+Shift+G</b> แยกกลุ่ม · <b>Ctrl+L</b> ล็อก</>}
              </p>
            )}
          </div>
        ) : ( // as high as the card of a selected item: the list never jumps under the pointer
          e.canEdit && <p className={cx("mlm-empty", tablet ? "!py-2" : "grid min-h-[172px] place-items-center")}>ยังไม่ได้เลือกเครื่องหรือของ</p>
        )}
        {form && (
          <form className="mlm-card is-open mlm-step" onSubmit={submit}>
            <b className="block text-[12.5px] font-extrabold">{form.src ? "SAVE AS TOOL" : "IMPORT GLB"}</b>
            <p className="text-[10.5px] font-semibold text-ink-soft">{form.src ? "ของชิ้นนี้จะอยู่ในรายการ EQUIPMENT ให้ทุกคนลากไปวางได้" : "ไฟล์ .glb หน่วยเมตร ไม่เกิน 25 MB (Export จาก Blender) · ทุกคนจะเห็นเครื่องมือนี้ในรายการ EQUIPMENT"}</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <label className="block min-w-0">
                <Label>NAME (EN)</Label>
                <input className="field !px-2 !text-xs font-extrabold uppercase" maxLength={40} required autoFocus value={form.name} onChange={(ev) => setForm({ ...form, name: ev.target.value.toUpperCase() })} />
              </label>
              <label className="block min-w-0">
                <Label>NAME (TH)</Label>
                <input className="field !px-2 !text-xs" maxLength={100} required value={form.th} onChange={(ev) => setForm({ ...form, th: ev.target.value })} />
              </label>
            </div>
            {!form.src && (
              <label className="mt-2 block min-w-0">
                <Label>FILE (.GLB)</Label>
                <input className="field !px-2 !text-xs" type="file" accept=".glb,model/gltf-binary" required onChange={(ev) => setForm({ ...form, file: ev.target.files?.[0] ?? null })} />
              </label>
            )}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="btn-ghost !px-3" disabled={e.busy} onClick={() => setForm(null)}>
                CANCEL
              </button>
              <button type="submit" className="btn !px-4" disabled={e.busy}>
                {e.busy ? "…" : form.src ? "SAVE" : "IMPORT"}
              </button>
            </div>
          </form>
        )}
        <div className="mlm-seg is-steps" role="tablist" aria-label="รายการ" style={{ ["--n" as string]: KINDS.indexOf(kind), ["--c" as string]: 3 }}>
          <span aria-hidden />
          {KINDS.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
              {k} <b>{k === "EQUIPMENT" ? equip.length : k === "MACHINES" ? machines.length : e.items.length}</b>
            </button>
          ))}
        </div>
        {kind === "EQUIPMENT" && (
          <div className="mlm-seg !flex snap-x gap-0.5 overflow-x-auto [scrollbar-width:none]" role="radiogroup" aria-label="CATEGORY">
            {[["", equip.length] as [string, number], ...chips].map(([k, n]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={chip === k}
                tabIndex={chip === k ? 0 : -1}
                title={CAT_TH[k || "ALL"]}
                className={cx("shrink-0 snap-start !h-7 px-2.5 max-md:!h-10", chip === k && "is-on bg-accent")}
                onClick={() => pickChip(k)}
                onKeyDown={(ev) => {
                  const to = ev.key === "ArrowRight" ? ev.currentTarget.nextElementSibling : ev.key === "ArrowLeft" ? ev.currentTarget.previousElementSibling : null;
                  if (!(to instanceof HTMLElement)) return;
                  to.focus();
                  to.click();
                }}
                ref={(el) => void (chip === k && el?.scrollIntoView({ block: "nearest", inline: "nearest" }))}
              >
                {k || "ALL"} <b className="font-mono">{n}</b>
              </button>
            ))}
          </div>
        )}
        {kind === "MACHINES" && (
          <div className="grid grid-cols-[minmax(0,1fr)_130px] gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="หมายเลขเครื่อง / รุ่น" />
            <Select value={cat} onChange={setCat} ariaLabel="CATEGORY" options={[{ value: "", label: "ALL" }, ...cats.map((x) => ({ value: x, label: x }))]} />
          </div>
        )}
      </div>
      <div key={`${kind} ${kind === "EQUIPMENT" ? chip : ""}`} ref={listRef} data-dragging={drag ? "" : undefined} role="tabpanel" aria-label={kind} className="mlm-step min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {kind === "EQUIPMENT" && e.flex && !ro && !form && (
          <button type="button" className="btn-ghost mb-2 inline-flex w-full items-center justify-center gap-1.5" onClick={() => setForm({ src: null, name: "", th: "", file: null })}>
            <Icon d={I_UP} /> IMPORT GLB
          </button>
        )}
        {kind === "EQUIPMENT" &&
          equipOn.map((t, i) => {
            const r = rowOf.get(t.id);
            const draws: Draw[] = ro ? [] : isFence(t) ? [{ kind: "fence", file: t.id }] : t.id === FLOOR_FILL ? [{ kind: "rect", file: t.id }, { kind: "strip", file: t.id }] : t.id === FLOOR_FRAME || t.id === MEZZANINE ? [{ kind: "rect", file: t.id }] : [];
            if (draws.length && !r?.mine)
              return (
                <div key={t.id} className="flex items-start gap-1.5">
                  <div className="min-w-0 flex-1">{tile(t, i)}</div>
                  {draws.map((d) => (
                    <button key={d.kind} type="button" className="mlm-add !h-12" aria-pressed={e.draw?.kind === d.kind && e.draw.file === d.file} aria-label={`${hintOf(d)[0]} ${t.name}`} title={hintOf(d)[1]} onClick={() => (e.toggleDraw(d), onPlaced())}>
                      {d.kind === "strip" ? "STRIP" : "DRAW"}
                    </button>
                  ))}
                </div>
              );
            return r?.mine && !ro ? (
              <div key={t.id} className="flex items-start gap-1.5">
                <div className="min-w-0 flex-1">{tile(t, i)}</div>
                <button type="button" className="mlm-add !h-12" aria-label={`ลบเครื่องมือ ${t.name}`} title="ลบเครื่องมือที่เพิ่มเอง" onClick={() => void e.delTool(r)}>
                  ลบ
                </button>
              </div>
            ) : (
              tile(t, i)
            );
          })}
        {kind === "EQUIPMENT" && equipOn.length === 0 && <p className="mlm-empty">ยังไม่มีรายการในหมวดนี้</p>}
        {kind === "MACHINES" && (
          <>
            {tools.slice(0, ROWS).map(tile)}
            {tools.length === 0 && <p className="mlm-empty">ไม่พบเครื่องที่ค้นหา · เพิ่มโมเดลของเครื่องได้ที่ MACHINE INFORMATION</p>}
            {tools.length > ROWS && <p className="mlm-empty">แสดง {ROWS} จาก {tools.length} เครื่อง · พิมพ์ค้นหาเพื่อดูเพิ่ม</p>}
          </>
        )}
        {kind === "CHANGES" &&
          (e.items.length === 0 ? (
            <p className="mlm-empty">ยังไม่มีเครื่องหรือของที่ย้าย เพิ่ม หรือเอาออก</p>
          ) : (
            e.items.slice(0, more).map((i) => (
              <div key={i.modelId} className="mlm-m flex items-center gap-2">
                <button type="button" className="min-w-0 flex-1 text-left" disabled={i.hidden} onClick={() => engRef.current?.focusMachine(i.modelId)}>
                  <b className="block truncate text-xs font-extrabold">{titleOf(i)}</b>
                  <span className={cx("text-[10.5px] font-bold", i.hidden ? "text-danger" : "text-ink-soft")}>
                    {i.hidden ? "เอาออกจากผัง" : FLOOR_ID.has(i.modelId) ? "แก้พื้นเดิม" : i.fileName ? "เพิ่มใหม่" : "ย้ายตำแหน่ง"}
                    {unsaved.has(i.modelId) && " · ยังไม่บันทึก"}
                  </span>
                </button>
                {!ro && (
                  <button type="button" className="mlm-add" onClick={() => e.change(i.fileName && !FLOOR_ID.has(i.modelId) ? removeItem(e.items, i.modelId) : resetItem(e.items, i.modelId))}>
                    {i.fileName && !FLOOR_ID.has(i.modelId) ? "ลบ" : "กลับที่เดิม"}
                  </button>
                )}
              </div>
            ))
          ))}
        {kind === "CHANGES" && e.items.length > more && (
          <button type="button" className="btn-ghost" onClick={() => setMore(more + ROWS)}>
            MORE ({e.items.length - more})
          </button>
        )}
      </div>
      {e.canEdit && (
        <footer className="flex items-center gap-2 border-t border-line/60 p-3 pr-[68px]">
          <span className={tablet ? "flex-1 text-[0px]" : "min-w-0 flex-1 truncate text-[11px] font-bold text-ink-soft"} aria-live="polite">
            {e.dirty ? `แก้ ${e.count}` : ""}
          </span>
          <button type="button" className="btn-ghost !px-3" disabled={!e.hist.length || e.busy} onClick={e.undo}>
            UNDO
          </button>
          <button
            type="button"
            className="btn-ghost !px-3"
            disabled={!e.draft || e.busy}
            onClick={async () => (!e.dirty || (await dlg.confirm({ title: "UNSAVED CHANGES", message: `ต้องการทิ้งการแก้ไขผัง ${e.count} รายการใช่หรือไม่`, ok: "DISCARD", danger: true }))) && e.discard()}
          >
            CANCEL
          </button>
          <button type="button" className="btn bg-success !px-4" disabled={!e.dirty || e.busy} onClick={() => void e.save()}>
            {e.busy ? "…" : "SAVE"}
          </button>
        </footer>
      )}
      {drag &&
        createPortal(
          <div ref={setChip} className="mlm-drag" style={{ transform: `translate3d(${drag.x}px, ${drag.y}px, 0)` }} aria-hidden>
            <div>
              <Thumb t={drag.t} src={rowOf.get(drag.t.id)?.thumb} />
              <b>{drag.t.name}</b>
              <em>วางตรงนี้ไม่ได้ (เต็ม หรือซ้อนสูงเกิน)</em>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
