"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading, SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Select } from "@/components/dropdowns/Select";
import { api, ApiError } from "@/lib/api";
import { stamp } from "@/lib/format";
import { overlayOpen } from "@/lib/overlayStack";
import { BAYS } from "../../model-line/catalog";
import { createEngine, type Engine, type Part, type PickHit } from "../../model-line/engine";
import type { ShapeMode } from "../../model-line/handles";
import { I_RESET, Icon, PARTS, PHONE, TABLET, useMedia } from "../../model-line/hud";
import { areaShape, moveShape, shapeOfBox, turnShape, type Shape } from "../../model-line/shape";
import { useZoneModel } from "../../model-line/useZoneModel";
import { draftOf, driftOf, editPoint, EQUIPMENT, flowStep, isSub, LIMIT, mergeMachines, ownersOf, PLACES, toEngineFlows, toEnginePoints, toEngineZones, toggleMachine, zoneColor, zoneKey, type Area, type Box, type Draft, type ModelZone } from "../../model-line/zoneModel";
import { AreaBar } from "./AreaBar";
import { LayoutBar, LayoutPanel, useLayoutEdit } from "./LayoutPanel";
import { StepBody, STEPS, type Sel, type Step, type Tool } from "./steps";
import { areaAt, areaName, clipToAreas, holderOf, nextSubName, ownAreas, placeArea, shapeProblem, subAreas, subProblem } from "./subZones";
import { deleteZoneText, ZoneModal } from "./ZoneForm";
import "../../model-line/ModelLine.module.css"; // mln-* motion (house drop)

// 🏭 MODEL view: the plant + a panel. One zone is edited as a draft; nothing leaves the browser before SAVE.
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const hud = "rounded-xl border border-line/60 bg-white/[0.92] shadow-sm";
const chip = "mln-chip h-8 shrink-0 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";
const keyOf = (d: Draft) => JSON.stringify(d);
const HINT: Record<Tool["k"], string> = {
  draw: "ลากบนพื้นเพื่อวาดกรอบ แล้วปรับต่อได้ทันที · เลื่อนกล้อง = สองนิ้ว / คลิกขวา / ล้อเมาส์",
  pin: "แตะพื้นหรือเครื่องเพื่อปักจุด · ลาก = หมุนกล้อง",
  flow: "แตะเครื่อง / จุด / พื้น ตามลำดับทางเดิน · ลาก = หมุนกล้อง",
};
const HINT_SUB = "ลากกรอบ SUB ZONE ภายในพื้นที่ของ ZONE · ส่วนที่เกินพื้นที่จะถูกตัดออก";

// zones / sub zones on the plant: on / off like the building parts
const AREAS = [
  { part: "zones", name: "ZONES", th: "พื้นที่ ZONE", d: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" },
  { part: "subs", name: "SUB ZONES", th: " SUB ZONE", d: "M4 4h16v16H4zM4 13h8v7M12 13V4" },
] as const;

export function ModelEditor({ tabs, active, layoutOn, startZone, onLayout, onAddStation }: { tabs: React.ReactNode; active: boolean; layoutOn: boolean; startZone: string | null; onLayout: () => void; onAddStation: (zoneId: number) => void }) {
  const toast = useToast();
  const dlg = useDialogs();
  const router = useRouter();
  const phone = useMedia(PHONE);
  const tablet = useMedia(TABLET);
  const { data, error, reload, patch, layout, patchLayout } = useZoneModel();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const [tryN, setTryN] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const [bay, setBay] = useState<string | null>(null);
  const [parts, setParts] = useState<Record<Part, boolean>>({ walls: true, columns: true, buildings: true, cranes: false }); // cranes hide the floor being drawn on
  const [areasOn, setAreasOn] = useState({ zones: true, subs: true });

  const [asked, setAsked] = useState(startZone); // ?zone=CODE, or a zone just added: opened as soon as it is in the data
  const [zid, setZid] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [base, setBase] = useState({ key: "", revision: 0 });
  const [step, setStep] = useState<Step>("AREA");
  const [group, setGroup] = useState(""); // workstation id, "" = whole zone
  const [tool, setTool] = useState<Tool | null>(null);
  const [focused, setFocused] = useState<string | null>(null); // machine row opened
  const [openPin, setOpenPin] = useState<number | null>(null);
  const [sel, setSel] = useState<Sel>(null); // selected area / sub zone: handles on the plant, open row
  const [mode, setMode] = useState<ShapeMode>("SIZE");
  const [hist, setHist] = useState<{ list: Area[][]; tag: string }>({ list: [], tag: "" }); // areas before each change · tag = what the last one was
  const [redraw, setRedraw] = useState(0); // a refused drag: the plant gets the kept shape again
  const liveRef = useRef<((s: Shape | null) => void) | null>(null);
  const [flowNo, setFlowNo] = useState(0);
  const [undo, setUndo] = useState<number[]>([]); // flow length before each tap (a tap can add a corner too)
  const [square, setSquare] = useState(true);
  const [sheet, setSheet] = useState(true); // phone: bottom sheet open
  const [form, setForm] = useState<"add" | "edit" | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const zones = useMemo(() => data?.zones ?? [], [data]);
  const zone = zones.find((z) => z.zoneId === zid) ?? null;
  const ready = !!data?.ready;
  const canEdit = ready && !!data?.canEdit;
  const canAdd = ready && !!(data?.canAdd ?? data?.canEdit); // canAdd: new GET field, older API = canEdit
  const canDelete = ready && !!data?.canDelete;
  const canSub = !!(data as { subZones?: boolean } | null)?.subZones; // false = no DB column yet, missing = older API that would drop the name
  const canShape = !!(data as { shapes?: boolean } | null)?.shapes; // same for slanted / curved areas (script 178)
  const dirty = !!draft && keyOf(draft) !== base.key;
  const owners = useMemo(() => ownersOf(zones, zid ?? -1), [zones, zid]);
  const merged = useMemo(() => (draft ? mergeMachines(draft, owners) : { rows: [], other: [] }), [draft, owners]);
  const drift = useMemo(() => (zone ? driftOf(zone, owners) : { added: [], missing: [] }), [zone, owners]);
  const drifted = drift.added.length + drift.missing.length;
  const stale = dirty && !!zone && zone.revision !== base.revision;
  const divisions = useMemo(() => [...new Set(zones.map((z) => z.department?.trim()).filter(Boolean))] as string[], [zones]);

  const load = (z: ModelZone) => {
    const d = draftOf(z);
    setDraft(d);
    setBase({ key: keyOf(d), revision: z.revision });
    setTool(null);
    setUndo([]);
    setFlowNo(0);
    setOpenPin(null);
    setSel(null);
    setHist({ list: [], tag: "" });
    setFocused(null);
  };
  const openZone = (z: ModelZone | null) => {
    setZid(z?.zoneId ?? null);
    setGroup("");
    setStep("AREA");
    if (z) load(z);
    else {
      setDraft(null);
      setTool(null);
    }
  };
  // Next keeps a left page alive: a new ?zone= link arrives as a changed prop, not as a new mount (an edit in progress stays)
  const [link, setLink] = useState(startZone);
  if (link !== startZone) {
    setLink(startZone);
    if (startZone && !dirty) setAsked(startZone);
  }
  if (asked && data) {
    setAsked(null);
    const z = zones.find((x) => x.code.toUpperCase() === asked.toUpperCase());
    if (z) openZone(z);
  }
  // live: nothing changed here = follow the server · an edit in progress is never replaced (notice + RELOAD)
  if (zone && draft && !dirty) {
    const d = draftOf(zone);
    const key = keyOf(d);
    if (key !== base.key) {
      setDraft(d);
      setSel(null); // the rows may have moved
      setHist({ list: [], tag: "" });
    }
    if (key !== base.key || zone.revision !== base.revision) setBase({ key, revision: zone.revision });
  }
  const groupGone = !!group && !!zone && !zone.stations.some((s) => String(s.stationId) === group);
  if (groupGone) setGroup("");

  const leave = async () =>
    !dirty || (await dlg.confirm({ title: "UNSAVED CHANGES", message: `ZONE ${zone?.code ?? ""} มีการแก้ไขที่ยังไม่บันทึก ต้องการทิ้งการแก้ไขใช่หรือไม่`, ok: "DISCARD", danger: true }));
  const pickZone = async (z: ModelZone | null) => {
    if (busy) return;
    if ((z?.zoneId ?? null) === zid || !(await leave())) return;
    openZone(z);
    setSheet(true);
  };
  const removeZone = async (z: ModelZone) => {
    if (busy || !(await dlg.confirm({ title: "DELETE ZONE", message: deleteZoneText(z.code, z), ok: "DELETE", danger: true }))) return;
    setBusy(true);
    try {
      const res = await api<{ message: string }>(`/master/zones/${z.zoneId}`, { method: "DELETE" });
      toast.show("DELETED", res.message, "ok");
      openZone(null);
      await reload();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const up = (fn: (d: Draft) => Draft) => !busy && setDraft((d) => d && fn(d)); // while SAVE runs nothing changes the draft
  const stationId = group ? Number(group) : null;

  /* ---------- areas: selected, changed, undone ---------- */
  const startTool = (t: Tool | null) => {
    setTool(t);
    if (t) setSel(null); // drawing: no handles in the way
  };
  const selectArea = (v: Sel) => {
    setSel(v);
    if (!v) return;
    setTool(null);
    setStep("AREA");
    const a = draft?.areas[v.i];
    if (!a) return; // just drawn
    if (!isSub(a) && stationId !== null && a.stationId !== stationId) setGroup(""); // its row must not stay hidden by the filter
  };
  /** every change of the areas goes through here · same tag again = it goes on (typing, held key): one UNDO step */
  const editAreas = (areas: Area[], tag = "", fresh = false) => {
    if (!draft || busy) return;
    if (!tag || fresh || tag !== hist.tag) setHist({ list: [...hist.list.slice(-49), draft.areas], tag });
    up((d) => ({ ...d, areas }));
  };
  const undoAreas = () => {
    const prev = hist.list.at(-1);
    if (!prev || !draft || busy) return;
    setHist({ list: hist.list.slice(0, -1), tag: "" });
    if (prev.length !== draft.areas.length) setSel(null);
    up((d) => ({ ...d, areas: prev }));
  };
  const putShape = (i: number, s: Shape, key?: { held: boolean }) => {
    const a = draft?.areas[i];
    if (!draft || !a || busy) return;
    if (JSON.stringify(areaShape(a)) === JSON.stringify(s)) return;
    const bad = shapeProblem(draft.areas, i, s, canShape);
    if (!bad) return editAreas(placeArea(draft.areas, i, s), key && "key", !key?.held);
    setRedraw((n) => n + 1);
    if (!key?.held) toast.show("WARNING", bad, "warn");
  };
  const removeArea = (i: number) => {
    if (!draft || busy) return;
    setSel(null); // the indexes behind it move
    editAreas(draft.areas.filter((_, k) => k !== i));
  };
  const tapArea = (key: string | null) => {
    if (!active || !zone || busy || tool) return;
    const i = key === null ? -1 : Number(key.slice(1));
    const hit = !!draft?.areas[i];
    if (hit && phone) setSheet(false); // room for the handles
    selectArea(hit ? { i } : null);
  };
  const onShape = (key: string, s: Shape, done: boolean) => {
    liveRef.current?.(done ? null : s);
    if (done) putShape(Number(key.slice(1)), s);
  };

  /* ---------- what a drag / tap on the model does (the lists call the same functions) ---------- */
  const addArea = (b: Box) => {
    if ((draft?.areas.length ?? 0) >= LIMIT.areas) return toast.show("WARNING", `กำหนดพื้นที่ได้ไม่เกิน ${LIMIT.areas} กรอบ`, "warn");
    if (!draft || busy) return;
    editAreas([...draft.areas, { stationId, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }]);
    selectArea({ i: draft.areas.length });
  };
  const addSub = (b: Box) => {
    if (!draft || busy) return;
    if (draft.areas.length >= LIMIT.areas) return toast.show("WARNING", `กำหนดพื้นที่รวม SUB ZONE ได้ไม่เกิน ${LIMIT.areas} กรอบ`, "warn");
    const c = clipToAreas(b, draft.areas);
    if (!c || !holderOf(c, draft.areas)) return toast.show("WARNING", "กรอบอยู่นอกพื้นที่ของ ZONE · วาด SUB ZONE ภายในพื้นที่ของ ZONE เท่านั้น", "warn");
    editAreas([...draft.areas, { stationId: null, name: nextSubName(draft.areas), ...c }]);
    selectArea({ i: draft.areas.length, focus: true }); // one box, then its name
  };
  const tapMachine = async (id: string) => {
    if (!canEdit || !draft || busy || PLACES.get(id)?.m.cat === EQUIPMENT) return;
    const own = owners.get(id);
    const isIn = merged.rows.some((r) => r.modelId === id && r.source !== "REMOVE");
    if (own && !isIn) {
      const ok = await dlg.confirm({ title: "MOVE MACHINE", message: `${PLACES.get(id)?.m.name ?? id} เป็นของ ZONE ${own.code} อยู่ ต้องการย้ายมา ZONE ${zone?.code} ใช่หรือไม่ (ZONE ${own.code} จะไม่มีเครื่องนี้หลังกด SAVE)`, ok: "MOVE" });
      if (!ok) return;
    } else if (!isIn && merged.rows.length >= LIMIT.machines) return toast.show("WARNING", `เครื่องใน ZONE ได้ไม่เกิน ${LIMIT.machines} เครื่อง`, "warn");
    up((d) => toggleMachine(d, owners, id, stationId, !!own));
  };
  const addPoint = (p: { x: number; z: number }) => {
    const n = draft?.points.length ?? 0;
    if (n >= LIMIT.points) return toast.show("WARNING", `ปักจุดได้ไม่เกิน ${LIMIT.points} จุด`, "warn");
    up((d) => ({ ...d, points: [...d.points, { stationId, name: `POINT ${n + 1}`, type: "WORK", x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 }] }));
    setOpenPin(n);
  };
  const addFlowPoint = (hit: PickHit) => {
    const f = draft?.flows[flowNo];
    if (!draft || !f) return;
    const pin = hit.point === undefined ? undefined : draft.points[hit.point];
    const next = flowStep(f.points, { modelId: hit.machineId ?? null, x: hit.x, z: hit.z, label: pin?.name ?? null }, square);
    if (next === f.points) return;
    if (next.length > LIMIT.flowPoints) return toast.show("WARNING", `เส้นหนึ่งมีได้ไม่เกิน ${LIMIT.flowPoints} จุด`, "warn");
    setUndo([...undo, f.points.length]);
    up((d) => ({ ...d, flows: d.flows.map((x, i) => (i === flowNo ? { ...x, points: next } : x)) }));
  };
  const undoLast = () => {
    const n = undo.at(-1) ?? (draft?.flows[flowNo]?.points.length ?? 1) - 1;
    setUndo(undo.slice(0, -1));
    up((d) => ({ ...d, flows: d.flows.map((f, k) => (k === flowNo ? { ...f, points: f.points.slice(0, Math.max(0, n)) } : f)) }));
  };
  const onPick = (v: Box & PickHit) => {
    if (busy) return;
    if (tool?.k === "draw") {
      if (tool.sub) return addSub(v);
      if (phone) setSheet(false); // the new area with its handles, not the list over it
      return addArea(v);
    }
    if (tool?.k === "flow") return addFlowPoint(v);
    if (tool?.k === "pin") {
      setTool(null);
      if (tool.i === null) return addPoint(v);
      const i = tool.i;
      return up((d) => editPoint(d, i, { x: v.x, z: v.z }));
    }
    if (step !== "MACHINES") return;
    if (v.machineId) return void tapMachine(v.machineId);
    const i = areaAt(v, draft?.areas ?? []); // the floor of an area: edit that area
    if (i >= 0) tapArea(`a${i}`);
  };
  const pickMode = !zone || !canEdit || !active || busy ? null : tool?.k === "draw" ? "area" : tool || step === "MACHINES" ? "point" : null;

  const zoomTo = (id: string) => {
    setFocused(focused === id ? null : id);
    if (focused !== id) engRef.current?.focusMachine(id);
  };

  const selArea = sel ? draft?.areas[sel.i] : undefined;
  const shaping = active && canEdit && !busy && !tool && step === "AREA" && !!selArea;
  // keys like LAYOUT, by position (e.code): they also work on the Thai keyboard
  const onKey = (e: KeyboardEvent) => {
    if (!active || !zone || !canEdit || busy || step !== "AREA" || e.altKey || overlayOpen() || (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable], [role=listbox], [role=combobox]")) return;
    const arrow = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.code];
    let run: (() => void) | undefined;
    if (e.ctrlKey || e.metaKey) run = e.code === "KeyZ" && !e.shiftKey && hist.list.length ? undoAreas : undefined;
    else if (!shaping || !sel || !selArea) return;
    else if (arrow) {
      const r = engRef.current?.viewRight() ?? { x: 1, z: 0 }; // left / right / up / down as seen on the screen
      const by = e.shiftKey ? 1 : 0.1;
      run = () => putShape(sel.i, moveShape(areaShape(selArea), (arrow[0] * r.x + arrow[1] * r.z) * by, (arrow[0] * r.z - arrow[1] * r.x) * by), { held: e.repeat });
    } else if (e.code === "Escape") run = () => setSel(null);
    if (!run) return;
    e.preventDefault();
    e.stopPropagation(); // the camera keys of the canvas
    run();
  };

  // newest handlers for the engine callbacks (the engine is created once)
  const discardLayout = useRef(() => {});
  const latest = useRef({ onPick, pickZone, tapArea, onShape, onKey, zones, zid, busy, discard: () => {} });
  useEffect(() => {
    latest.current = { onPick, pickZone, tapArea, onShape, onKey, zones, zid, busy, discard: () => {
        if (zone) load(zone);
        discardLayout.current();
      } };
  });

  /* ---------- engine ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const eng = createEngine(canvas);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    const off = [
      eng.on("bay", setBay),
      eng.on("zone", (id) => {
        const z = latest.current.zones.find((x) => zoneKey(x) === id);
        if (z) void latest.current.pickZone(z);
      }),
      eng.on("mark", (i) => {
        if (latest.current.busy) return;
        setGroup(""); // a point of another GROUP must not stay hidden by the filter
        setStep("POINTS");
        setTool(null);
        setSel(null);
        setOpenPin(i);
        setSheet(true);
      }),
      eng.on("area", (key) => latest.current.tapArea(key)),
      eng.on("shape", (key, shape, done) => latest.current.onShape(key, shape, done)),
      eng.on("context", (lost) => lost && toast.show("MODEL LINE", "การแสดงผล 3D หยุดชั่วคราว กำลังกู้คืน…", "warn")),
    ];
    return () => {
      off.forEach((f) => f());
      eng.dispose();
      engRef.current = null;
      setBay(null); // a new engine (page shown again) starts on the whole plant
    };
    // toast.show is stable (useCallback in ToastProvider)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tryN]);

  const le = useLayoutEdit(engRef, tryN, layoutOn, layout, patchLayout, () => phone && setSheet(false));
  const sheetOn = sheet && !tool;
  useEffect(() => {
    for (const p of PARTS) engRef.current?.setShow(p.part, parts[p.part]);
  }, [parts, tryN]);
  useEffect(() => {
    for (const { part } of AREAS) engRef.current?.setShow(part, areasOn[part]);
  }, [areasOn, tryN]);
  useEffect(() => {
    engRef.current?.setInset(phone ? 0 : tablet ? 332 : 392, phone && sheetOn ? Math.round(window.innerHeight * 0.45) : 0);
  }, [phone, tablet, sheetOn, tryN]);
  // the zone being edited in its own colour, the others grey
  const engineZones = useMemo(() => {
    if (!active || !zone || !draft) return toEngineZones(zones);
    const me = toEngineZones([{ ...zone, active: true, areas: draft.areas, machines: merged.rows }]);
    return [...toEngineZones(zones.filter((z) => z.zoneId !== zone.zoneId)).map((z) => ({ ...z, color: "#94a3b8" })), ...me.map((z) => ({ ...z, always: true }))]; // its frame stays, the others show under the pointer
  }, [active, zones, zone, draft, merged]);
  // before setZones: the engine draws and labels the selected area from the shape given here
  const color = zone ? zoneColor(zone) : "";
  useEffect(() => {
    engRef.current?.setShapeEdit(shaping && selArea && sel ? { key: `a${sel.i}`, shape: areaShape(selArea), mode: canShape ? mode : "SIZE", color } : null);
  }, [shaping, selArea, sel, mode, canShape, color, redraw, tryN]);
  useEffect(() => engRef.current?.setZones(engineZones), [engineZones, redraw, tryN]);
  const draftPoints = draft?.points;
  useEffect(() => {
    engRef.current?.setMarks(active && draftPoints ? { in: merged.rows.filter((r) => r.source !== "REMOVE").map((r) => r.modelId), other: merged.other, points: toEnginePoints(draftPoints) } : null);
  }, [active, draftPoints, merged, tryN]);
  const draftFlows = active ? draft?.flows : undefined;
  const played = useRef<number | null>(null);
  useEffect(() => {
    engRef.current?.setFlows(toEngineFlows(draftFlows ?? []), played.current !== zid); // draws itself when a zone opens, stays still while editing
    played.current = zid;
  }, [draftFlows, zid, tryN]);
  useEffect(() => {
    const z = latest.current.zones.find((x) => x.zoneId === zid);
    if (zid === null) engRef.current?.resetView();
    else if (z && toEngineZones([{ ...z, active: true }]).length) engRef.current?.focusBay(zoneKey(z), false);
  }, [zid, tryN]);
  useEffect(() => {
    const cb = (v: unknown) => latest.current.onPick(v as Box & PickHit);
    if (pickMode === "area") engRef.current?.setPick("area", cb);
    else if (pickMode === "point") engRef.current?.setPick("point", cb);
    else engRef.current?.setPick(null);
  }, [pickMode, tryN]);

  // ESC ends the drawing tool
  useEffect(() => {
    if (!tool || !active) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setTool(null);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [tool, active]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => latest.current.onKey(e);
    window.addEventListener("keydown", f, true);
    return () => window.removeEventListener("keydown", f, true);
  }, []);

  // leaving with unsaved changes: closing the tab = browser prompt · a link of the app = our own question
  const unsaved = dirty || le.dirty;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = async (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (await dlg.confirm({ title: "UNSAVED CHANGES", message: "มีการแก้ไขที่ยังไม่บันทึก ต้องการออกโดยไม่บันทึกใช่หรือไม่", ok: "DISCARD", danger: true })) {
        latest.current.discard(); // the page stays alive behind the next one
        router.push(a.pathname + a.search + a.hash);
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [unsaved, dlg, router]);

  useEffect(() => {
    discardLayout.current = le.discard;
  });

  /* ---------- save ---------- */
  const reloadZone = async () => {
    const z = (await reload())?.zones.find((x) => x.zoneId === zid);
    if (z) load(z);
  };
  async function save() {
    if (!zone || !draft || busy) return;
    const short = draft.flows.find((f) => f.points.length < 2);
    if (short) return toast.show("WARNING", `เส้น FLOW "${short.name || "-"}" ต้องมีอย่างน้อย 2 จุด`, "warn");
    if (draft.flows.some((f) => !f.name.trim()) || draft.points.some((p) => !p.name.trim())) return toast.show("WARNING", "กรุณาตั้งชื่อจุดใช้งานและเส้น FLOW ให้ครบ", "warn");
    const badSub = draft.areas.findIndex((a) => isSub(a) && subProblem(a, draft.areas));
    if (badSub >= 0) {
      selectArea({ i: badSub, focus: true });
      return toast.show("WARNING", `SUB ZONE "${draft.areas[badSub].name?.trim() || "-"}": ${subProblem(draft.areas[badSub], draft.areas)}`, "warn");
    }
    const ids = new Set(merged.rows.map((r) => r.modelId));
    setBusy(true);
    setTool(null);
    try {
      const body = { revision: base.revision, areas: draft.areas.map((a) => (isSub(a) ? { ...a, name: a.name!.trim() } : a)), machines: merged.rows, points: draft.points, flows: draft.flows, moves: draft.moves.filter((m) => ids.has(m) && owners.has(m)) };
      const z = await api<ModelZone>(`/master/zones/${zone.zoneId}/model`, { method: "PUT", body });
      patch(z);
      if (latest.current.zid === z.zoneId) {
        // only when the same zone is still open
        const d = draftOf(z);
        setDraft(d);
        setSel(null);
        setHist({ list: [], tag: "" });
        setBase({ key: keyOf(d), revision: z.revision });
        setUndo([]);
      }
      toast.show("SAVED", `บันทึก MODEL ของ ZONE ${z.code} แล้ว`, "ok");
      void reload(); // a moved machine also changed the other zone
    } catch (e) {
      const msg = (e as Error).message;
      if (!(e instanceof ApiError) || e.status !== 409) toast.show("ERROR", msg, "error");
      else if (await dlg.confirm({ title: "DATA CHANGED", message: `${msg} · RELOAD = ทิ้งการแก้ไขและใช้ข้อมูลล่าสุด · CANCEL = เก็บการแก้ไขไว้ก่อน แต่ต้อง RELOAD ก่อนจึงจะบันทึกอีกครั้งได้`, ok: "RELOAD", danger: true })) await reloadZone();
      else void reload();
    } finally {
      setBusy(false);
    }
  }

  /* ---------- pieces ---------- */
  const sections = useMemo(() => {
    const t = q.trim().toUpperCase();
    const m = new Map<string, ModelZone[]>();
    for (const z of zones) {
      if (t && ![z.code, z.name, z.department, ...z.stations.flatMap((s) => [s.code, s.name]), ...subAreas(z.areas).map((a) => a.name)].some((x) => x?.toUpperCase().includes(t))) continue;
      const d = z.department?.trim() || "OTHER";
      m.set(d, [...(m.get(d) ?? []), z]);
    }
    return [...m].sort(([a], [b]) => Number(a === "OTHER") - Number(b === "OTHER"));
  }, [zones, q]);

  const list = (
    <>
      <div className="flex items-center gap-2 p-3 pb-2">
        <SearchBox value={q} onChange={setQ} placeholder="ค้นหา ZONE / SUB ZONE / GROUP" className="min-w-0 flex-1" />
        {canAdd && (
          <button type="button" className="btn h-10 shrink-0 bg-accent !px-3" onClick={() => setForm("add")}>
            ＋ ADD ZONE
          </button>
        )}
      </div>
      {canEdit && (
        <div className="px-3 pb-2">
          <button type="button" className="btn-ghost min-h-11 w-full" onClick={onLayout} title="เปิดแท็บ LAYOUT">
            ＋ เพิ่ม / ย้ายเครื่องและของ
          </button>
        </div>
      )}
      {data && !ready && (
        <p role="alert" className="mlm-note is-warn mx-3 mb-2">
          ยังไม่ได้รัน script 171 (171_Model_Line_Master.sql) จึงยังกำหนดพื้นที่บนโมเดลไม่ได้ · ใช้แท็บ TABLE ได้ตามปกติ
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {!data ? (
          error ? (
            <div role="alert" className="py-8 text-center">
              <p className="text-sm font-bold text-danger">{error}</p>
              <button type="button" className="btn-ghost mt-3" onClick={() => void reload()}>
                ลองใหม่
              </button>
            </div>
          ) : (
            <Loading />
          )
        ) : sections.length === 0 ? (
          <Empty>{zones.length ? "ไม่พบ ZONE ที่ค้นหา" : ready ? "ยังไม่มี ZONE · กด ADD ZONE เพื่อเริ่ม" : "ไม่มีข้อมูล ZONE"}</Empty>
        ) : (
          sections.map(([d, rows]) => (
            <section key={d} aria-label={`แผนก ${d}`}>
              <h3 className="mlm-dep">
                {d} <b>{rows.length}</b>
              </h3>
              {rows.map((z, i) => {
                const n = z.machines.filter((m) => m.source !== "REMOVE").length;
                const subs = subAreas(z.areas).length;
                return (
                  <button key={z.zoneId} type="button" className={cx("mlm-zone", !z.active && "is-off")} style={{ ["--c" as string]: zoneColor(z), ["--i" as string]: Math.min(i, 8) }} onClick={() => void pickZone(z)}>
                    <i aria-hidden />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-mono text-[13px] font-extrabold">{z.code}</b>
                      <span className="block truncate text-[11px] font-semibold text-ink-soft">{z.name || "-"}</span>
                    </span>
                    <span className="shrink-0 text-right text-[10.5px] font-bold text-ink-soft">
                      {!z.active ? (
                        "INACTIVE"
                      ) : n || z.areas.length ? (
                        <>
                          {n} เครื่อง
                          <br />
                          {z.flows.length} FLOW
                          {subs > 0 && (
                            <>
                              <br />
                              {subs} SUB
                            </>
                          )}
                        </>
                      ) : (
                        <span className="text-[#b45309]">ยังไม่กำหนด</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </section>
          ))
        )}
      </div>
    </>
  );

  const total = merged.rows.filter((r) => r.source !== "REMOVE").length;
  const replay = () => {
    if (phone) setSheet(false);
    engRef.current?.setFlows(toEngineFlows(draft?.flows ?? []), true);
  };
  const pickFlow = (i: number) => {
    setFlowNo(i);
    setUndo([]);
    setTool(null);
  };
  const editor = zone && draft && (
    <>
      <header className="flex items-start gap-2 p-3 pb-2">
        <button type="button" className="mlm-icon" onClick={() => void pickZone(null)} aria-label="กลับไปรายการ ZONE" title="กลับไปรายการ ZONE">
          <Icon d="m14 6-6 6 6 6" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-mono text-[15px] font-extrabold">
            <i className="size-3 shrink-0 rounded" style={{ background: zoneColor(zone) }} aria-hidden />
            <span className="truncate">{zone.code}</span>
          </h2>
          <p className="truncate text-[11px] font-semibold text-ink-soft" title={zone.updatedBy ? `โดย ${zone.updatedBy}` : undefined}>
            {zone.name || "-"}
            {zone.updatedDate && ` · ${stamp(zone.updatedDate)}`}
          </p>
        </div>
        <Link href={`/model-line/zones?zone=${encodeURIComponent(zone.code)}`} className="mlm-link" title="เปิดหน้าดู ZONE นี้">
          ZONE VIEW
        </Link>
        {canEdit && (
          <button type="button" className="mlm-icon" onClick={() => setForm("edit")} aria-label="EDIT ZONE" title="แก้รหัส / ชื่อ / แผนก / สถานะ">
            <Icon d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />
          </button>
        )}
        {canDelete && (
          <button type="button" className="mlm-icon is-danger" disabled={busy} onClick={() => void removeZone(zone)} aria-label="DELETE ZONE" title="ลบ ZONE นี้">
            <Icon d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
          </button>
        )}
      </header>
      <div className="grid gap-2 px-3 pb-2">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select value={group} onChange={setGroup} ariaLabel="GROUP (WORKSTATION)" options={[{ value: "", label: "GROUP : ทั้ง ZONE" }, ...zone.stations.map((s) => ({ value: String(s.stationId), label: `${s.code}${s.name ? ` · ${s.name}` : ""}${s.active ? "" : " (INACTIVE)"}` }))]} />
          </div>
          {canEdit && (
            <button type="button" className="mlm-icon" onClick={() => onAddStation(zone.zoneId)} aria-label="เพิ่ม WORKSTATION ของ ZONE นี้" title="เพิ่ม WORKSTATION (GROUP) ของ ZONE นี้ ในแท็บ TABLE">
              <Icon d="M12 5v14M5 12h14" />
            </button>
          )}
        </div>
        <div className="mlm-seg is-steps" role="tablist" aria-label="ขั้นตอน" style={{ ["--n" as string]: STEPS.indexOf(step), ["--c" as string]: 4 }}>
          <span aria-hidden />
          {STEPS.map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={step === s}
              className={step === s ? "is-on" : ""}
              onClick={() => {
                setStep(s);
                setTool(null);
                setSel(null);
              }}
            >
              {s} <b>{s === "AREA" ? ownAreas(draft.areas).length : s === "MACHINES" ? total : s === "POINTS" ? draft.points.length : draft.flows.length}</b>
            </button>
          ))}
        </div>
        {stale && (
          <p role="alert" className="mlm-note is-warn">
            มีคนบันทึก ZONE นี้ระหว่างที่คุณแก้อยู่ งานที่แก้ยังอยู่ครบ{" "}
            <button type="button" onClick={async () => (await leave()) && void reloadZone()}>
              RELOAD
            </button>
          </p>
        )}
        {drifted > 0 && (
          <p className="mlm-note is-warn" title={[...drift.added, ...drift.missing].join(", ")}>
            ไม่ตรงกับที่บันทึกไว้: ในพื้นที่มีเครื่องเพิ่ม {drift.added.length} · หาย {drift.missing.length}
            {canEdit && " · ตรวจที่ MACHINES แล้วกด SAVE เพื่ออัพเดท"}
          </p>
        )}
        {error && (
          <p role="alert" className="mlm-note is-warn">
            อัพเดทข้อมูลล่าสุดไม่ได้: {error}
          </p>
        )}
        {!canEdit && <p className="mlm-note">ดูได้อย่างเดียว {ready ? "(ไม่มีสิทธิ์แก้ไข MODEL LINE)" : "(ยังไม่ได้รัน script 171)"}</p>}
      </div>
      <div key={step} role="tabpanel" aria-label={step} className="mlm-step min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <StepBody
          step={step}
          zone={zone}
          draft={draft}
          rows={merged.rows}
          other={merged.other}
          owners={owners}
          up={up}
          canEdit={canEdit}
          group={stationId}
          tool={tool}
          setTool={startTool}
          addArea={addArea}
          addSub={addSub}
          canSub={canSub}
          canShape={canShape}
          sel={sel}
          setSel={selectArea}
          setArea={(i, p, tag) => editAreas(draft.areas.map((a, k) => (k === i ? { ...a, ...p } : a)), tag)}
          putShape={putShape}
          removeArea={removeArea}
          locate={(b) => {
            if (phone) setSheet(false);
            engRef.current?.focusBox(b);
          }}
          addPoint={addPoint}
          tapMachine={(id) => void tapMachine(id)}
          zoomTo={zoomTo}
          focused={focused}
          openPin={openPin}
          setOpenPin={setOpenPin}
          flowNo={flowNo}
          pickFlow={pickFlow}
          addFlowPoint={addFlowPoint}
          undoLast={undoLast}
          clearUndo={() => setUndo([])}
          square={square}
          setSquare={setSquare}
          replay={replay}
        />
      </div>
      {canEdit && (
        <footer className="flex items-center gap-2 border-t border-line/60 p-3 pr-[68px]">
          <span className={tablet ? "flex-1 text-[0px]" : "min-w-0 flex-1 truncate text-[11px] font-bold text-ink-soft"} aria-live="polite">
            {dirty ? "ยังไม่ได้บันทึก" : zone.revision ? "บันทึกแล้ว" : "ยังไม่กำหนด"}
          </span>
          {step === "AREA" && (
            <button type="button" className="btn-ghost !px-3" disabled={!hist.list.length || busy} onClick={undoAreas} title="ย้อนการแก้พื้นที่ (Ctrl+Z)">
              UNDO
            </button>
          )}
          <button type="button" className="btn-ghost !px-3" disabled={!dirty || busy} onClick={async () => (await leave()) && load(zone)}>
            CANCEL
          </button>
          <button type="button" className="btn bg-success !px-4" disabled={busy || (!dirty && !drifted)} onClick={() => void save()}>
            {busy ? "…" : "SAVE"}
          </button>
        </footer>
      )}
    </>
  );
  const gone = zid !== null && !zone && ready && (
    <div className="grid justify-items-center gap-3 p-6 text-sm font-bold">
      ZONE นี้ถูกลบไปแล้ว
      <button type="button" className="btn-ghost" onClick={() => openZone(null)}>
        กลับไปรายการ ZONE
      </button>
    </div>
  );

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#e9ecf1]">
      <canvas key={tryN} ref={canvasRef} role="application" aria-label="แผนผังโรงงาน 3 มิติ · กำหนดทุกอย่างจากรายการด้านข้างได้" tabIndex={0} className="absolute inset-0 block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent" />
      {noGl && (
        <div className={cx(hud, "absolute left-3 top-32 z-10 max-w-sm p-4")} role="alert">
          <b className="text-sm">แสดงผล 3D ไม่ได้</b>
          <p className="mt-1 text-xs font-semibold text-ink-soft">เบราว์เซอร์หรือการ์ดจอนี้ไม่รองรับ WebGL · ยังกำหนดทุกอย่างจากรายการได้</p>
          <button
            type="button"
            className="btn-ghost mt-2"
            onClick={() => {
              setNoGl(false);
              setTryN((n) => n + 1);
            }}
          >
            ลองใหม่
          </button>
        </div>
      )}

      {/* TOP-LEFT: title + MODEL | TABLE + building parts + factory chips + running tool */}
      <div className={cx("pointer-events-none absolute z-20 flex flex-col gap-2", phone ? "inset-x-2 top-2" : tablet ? "left-3 right-[344px] top-3" : "left-3 right-[404px] top-3")}>
        <div className="flex flex-wrap items-center gap-2">
          {!phone && !tablet && <h1 className={cx(hud, "flex h-10 items-center px-3 text-sm font-extrabold uppercase tracking-wide")}>MODEL LINE • MASTER</h1>}
          <div className="pointer-events-auto">{tabs}</div>
          <div className="pointer-events-auto flex gap-1.5">
            <button type="button" className={cx(hud, "grid size-10 place-items-center hover:text-accent")} onClick={() => engRef.current?.resetView()} aria-label="RESET VIEW" title="กลับมุมมองเริ่มต้น">
              <Icon d={I_RESET} />
            </button>
            {PARTS.filter((p) => !phone || p.part === "walls" || p.part === "buildings").map(({ part, th, d }) => (
              <button key={part} type="button" aria-pressed={parts[part]} aria-label={part.toUpperCase()} title={`${part.toUpperCase()} · ${parts[part] ? "ซ่อน" : "แสดง"}${th}`} onClick={() => setParts({ ...parts, [part]: !parts[part] })} className={cx("mln-chip grid size-10 place-items-center rounded-xl border shadow-sm", parts[part] ? "border-accent bg-accent text-white" : "border-line/60 bg-white/[0.92] hover:text-accent")}>
                <Icon d={d} />
              </button>
            ))}
            {AREAS.map(({ part, name, th, d }) => (
              <button key={part} type="button" aria-pressed={areasOn[part]} aria-label={name} title={`${name} · ${areasOn[part] ? "ซ่อน" : "แสดง"}${th}`} onClick={() => setAreasOn({ ...areasOn, [part]: !areasOn[part] })} className={cx("mln-chip grid size-10 place-items-center rounded-xl border shadow-sm", areasOn[part] ? "border-accent bg-accent text-white" : "border-line/60 bg-white/[0.92] hover:text-accent")}>
                <Icon d={d} />
              </button>
            ))}
          </div>
        </div>
        <div className="mln-scroll pointer-events-auto flex gap-1.5 overflow-x-auto pb-1" role="toolbar" aria-label="เลือกอาคาร">
          {[{ id: null as string | null, name: "ALL" }, ...BAYS].map((b) => (
            <button key={b.name} type="button" aria-pressed={bay === b.id} onClick={() => engRef.current?.focusBay(b.id)} className={cx(chip, bay === b.id ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] hover:bg-surface-2")}>
              {b.name}
            </button>
          ))}
        </div>
        {tool && (
          <div className="mlm-tool pointer-events-auto" role="status">
            <span className="min-w-0 flex-1">{tool.k === "draw" && tool.sub ? HINT_SUB : HINT[tool.k]}</span>
            {tool.k === "flow" && (
              <button type="button" disabled={!draft?.flows[flowNo]?.points.length} onClick={undoLast}>
                UNDO
              </button>
            )}
            <button type="button" className="is-main" onClick={() => setTool(null)}>
              {tool.k === "pin" ? "CANCEL" : "DONE"}
            </button>
          </div>
        )}
        {shaping && sel && selArea && draft && (
          <AreaBar
            name={areaName(draft.areas, sel.i)}
            shape={areaShape(selArea)}
            shaped={!!selArea.shape}
            canShape={canShape}
            compact={phone || tablet}
            mode={canShape ? mode : "SIZE"}
            setMode={setMode}
            liveRef={liveRef}
            onTurn={(deg) => putShape(sel.i, turnShape(areaShape(selArea), deg))}
            onReset={() => putShape(sel.i, shapeOfBox(selArea))}
            onDelete={() => removeArea(sel.i)}
            onDone={() => setSel(null)}
          />
        )}
        {layoutOn && <LayoutBar e={le} compact={phone || tablet} onDone={() => engRef.current?.select(null)} />}
      </div>

      {/* PANEL: side panel (desktop / tablet) · bottom sheet (phone) */}
      <aside className={cx("mlm-panel", phone ? "is-sheet" : tablet ? "w-[320px]" : "w-[380px]", (!phone || sheetOn) && "is-open")} aria-label="MODEL LINE" inert={(phone && !sheetOn) || busy}>
        {phone && (
          <button type="button" className="mlm-grab" onClick={() => setSheet(false)} aria-label="ย่อรายการ">
            <i />
          </button>
        )}
        <div key={layoutOn ? "layout" : (zid ?? "list")} className="mlm-body">
          {layoutOn ? <LayoutPanel e={le} engRef={engRef} tablet={tablet || phone} onPlaced={() => setSheet(false)} /> : gone || editor || list}
        </div>
      </aside>
      {phone && !sheetOn && !tool && (
        <button type="button" className="mlm-open" onClick={() => setSheet(true)}>
          {layoutOn ? "LAYOUT" : zone ? `${zone.code} · ${step}` : "ZONES"}
          {(layoutOn ? le.dirty : dirty) && " · ยังไม่บันทึก"}
        </button>
      )}

      {form && (
        <ZoneModal
          zone={form === "edit" ? zone : null}
          divisions={divisions}
          onClose={() => setForm(null)}
          onSaved={(code) => {
            setForm(null);
            void reload().then(() => form === "add" && setAsked(code));
          }}
        />
      )}
    </div>
  );
}
