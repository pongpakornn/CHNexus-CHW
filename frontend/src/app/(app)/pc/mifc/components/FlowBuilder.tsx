"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  getNodesBounds,
  getViewportForBounds,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
} from "@xyflow/react";
import { toPng } from "html-to-image";
import clsx from "clsx";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  CircleHelp,
  FastForward,
  FileDown,
  SkipBack,
  SkipForward,
  StepForward,
  Sparkles,
  ArrowLeft,
  ImageDown,
  Loader2,
  Maximize,
  Pause,
  Pencil,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Shapes,
  SlidersHorizontal,
  Square,
  Table2,
  Undo2,
  X,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./mifc.css";
import { useToast as useHouseToast } from "@/components/notifications/Toasts";
import { useDialogs } from "@/components/modals/Dialogs";
import { Loading } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { stamp } from "@/lib/format";
import { useLive } from "@/lib/live";
import { useUnsavedGuard } from "@/lib/useUnsavedGuard";
import { ApiError, CONFLICT_MSG, mifcApi as api } from "../lib/api";
import { createEdge, createNode, newId, parseFlow, serializeFlow } from "../lib/flow";
import { autoNumber, compactSequence, getSequence, getStepGroups, moveStep, runWithPrevious, setInSequence, validateFlow } from "../lib/sequence";
import { buildSampleFlow } from "../lib/template";
import { exportFlowPdf } from "../lib/exportPdf";
import {
  DEFAULT_SETTINGS,
  type ChartDetail,
  type EdgeKind,
  type FlowSettings,
  type MifcEdge,
  type MifcEdgeData,
  type MifcNode,
  type MifcNodeData,
} from "../lib/types";
import { ToolsProvider, useTools } from "./ToolsContext";
import { StatusBadge, TypeBadge } from "./Badges";
import { MifcNode as MifcNodeView } from "./MifcNode";
import { MifcEdge as MifcEdgeView } from "./MifcEdge";
import { DND_MIME, Palette } from "./Palette";
import { EdgeInspector, NodeInspector, SettingsInspector } from "./Inspector";
import { SequencePanel } from "./SequencePanel";
import { LeadTimePanel } from "./LeadTimePanel";
import { RunContext, type RunState } from "./RunContext";
import { useFlowRunner } from "./useFlowRunner";
import { ActionGuide } from "./ActionGuide";

const nodeTypes: NodeTypes = { mifc: MifcNodeView };
const edgeTypes: EdgeTypes = { mifc: MifcEdgeView };

type Mode = "view" | "edit";
interface Snapshot {
  nodes: MifcNode[];
  edges: MifcEdge[];
}
interface Draft {
  baseVersion: number;
  json: string;
  at: string;
}

const draftKey = (id: number) => `chr-mifc-draft-${id}`;
function readDraft(id: number): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function writeDraft(id: number, d: Draft | null) {
  try {
    if (d) localStorage.setItem(draftKey(id), JSON.stringify(d));
    else localStorage.removeItem(draftKey(id));
  } catch {
    /* storage unavailable */
  }
}

function bestHandles(a: MifcNode, b: MifcNode): [string, string] {
  const aw = a.width ?? a.measured?.width ?? 100;
  const ah = a.height ?? a.measured?.height ?? 100;
  const bw = b.width ?? b.measured?.width ?? 100;
  const bh = b.height ?? b.measured?.height ?? 100;
  const dx = b.position.x + bw / 2 - (a.position.x + aw / 2);
  const dy = b.position.y + bh / 2 - (a.position.y + ah / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ["r", "l"] : ["l", "r"];
  return dy >= 0 ? ["b", "t"] : ["t", "b"];
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

// repo toast kinds -> house toast (title, message, kind)
const TOAST_KIND = { success: "ok", error: "error", warning: "warn", info: "info", update: "info" } as const;

export function FlowBuilder({ id }: { id: number }) {
  return (
    <ToolsProvider>
      <ReactFlowProvider>
        <FlowBuilderInner chartId={id} />
      </ReactFlowProvider>
    </ToolsProvider>
  );
}

function FlowBuilderInner({ chartId }: { chartId: number }) {
  const router = useRouter();
  const rf = useReactFlow<MifcNode, MifcEdge>();
  const houseToast = useHouseToast();
  const toast = useMemo(
    () => ({ show: (kind: keyof typeof TOAST_KIND, title: string, message = "") => houseToast.show(title, message, TOAST_KIND[kind]) }),
    [houseToast],
  );
  const dlg = useDialogs();
  const { me } = useAuth();
  const canEdit = !!me?.can.pcMifcEdit;
  const userName = me?.userName ?? "";
  const tools = useTools();

  const [chart, setChart] = useState<ChartDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nodes, setNodes] = useState<MifcNode[]>([]);
  const [edges, setEdges] = useState<MifcEdge[]>([]);
  const [settings, setSettings] = useState<FlowSettings>({ ...DEFAULT_SETTINGS });
  const [mode, setMode] = useState<Mode>("view");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edgeKind, setEdgeKind] = useState<EdgeKind>("material-push");
  const [pick, setPick] = useState<{ stage: 0 | 1 | 2; first?: string }>({ stage: 0 });
  const [rightTab, setRightTab] = useState<"props" | "sequence">("sequence");
  const [paletteSheet, setPaletteSheet] = useState(false);
  const [panelSheet, setPanelSheet] = useState(false);
  const [leadTimeOpen, setLeadTimeOpen] = useState(false);
  const [remoteNotice, setRemoteNotice] = useState<{ by: string; version: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [, setHistTick] = useState(0);
  const [fitOnInit, setFitOnInit] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [exporting, setExporting] = useState<"" | "png" | "pdf">("");

  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const chartRef = useRef(chart);
  const modeRef = useRef(mode);
  const dirtyRef = useRef(dirty);
  const savingRef = useRef(false);
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const lastCheckpoint = useRef<{ key: string; t: number }>({ key: "", t: 0 });
  const addCount = useRef(0);
  // handlers read the latest values through refs (synced right after each render)
  useLayoutEffect(() => {
    nodesRef.current = nodes;
    edgesRef.current = edges;
    chartRef.current = chart;
    modeRef.current = mode;
    dirtyRef.current = dirty;
  });

  /* ---------------- sequence & runner ---------------- */
  const sequence = getSequence(edges);
  const seqKey = sequence
    .map((e) => `${e.id}:${e.data?.order}:${e.source}>${e.target}:${e.data?.durationMs ?? ""}`)
    .join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const steps = useMemo(() => getStepGroups(edges), [seqKey]);
  const runner = useFlowRunner({ groups: steps, stepDurationMs: settings.stepDurationMs, loopDelayMs: settings.loopDelayMs });
  const runnerRef = useRef(runner);
  useLayoutEffect(() => {
    runnerRef.current = runner;
  });
  // a finished test run ("done") no longer blocks editing; the result stays visible until the next change
  const testRunning = mode === "edit" && runner.status !== "idle" && runner.status !== "done";
  const editable = mode === "edit" && !testRunning;

  const issues = useMemo(() => validateFlow(nodes, edges), [nodes, edges]);

  /* ---------------- load ---------------- */
  const applyFlow = useCallback(
    (json: string | null) => {
      const doc = parseFlow(json);
      setNodes(doc.nodes);
      setEdges(doc.edges);
      setSettings(doc.meta.settings);
      past.current = [];
      future.current = [];
      setHistTick((t) => t + 1);
      if (doc.nodes.length > 0) setTimeout(() => void rf.fitView({ padding: 0.15, duration: 300, maxZoom: 1.2 }), 80);
      return doc;
    },
    [rf],
  );

  const load = useCallback(async () => {
    if (!chartId) {
      setLoadError("รหัส MIFC ไม่ถูกต้อง");
      return;
    }
    try {
      const c = await api.getChart(chartId);
      setChart(c);
      const doc = applyFlow(c.flowJson);
      const startEdit = doc.nodes.length === 0 && canEdit;
      setFitOnInit(!startEdit);
      setMode(startEdit ? "edit" : "view");
      setDirty(false);
      const d = readDraft(chartId);
      if (d) setDraft(d);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [chartId, applyFlow, canEdit]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  /* ---------------- run loop in view mode ---------------- */
  const { start: runStart, stop: runStop, status: runStatus } = runner;
  useEffect(() => {
    if (capturing) return; // keep the picture still while exporting
    if (mode === "view" && steps.length > 0 && runStatus === "idle") runStart(true);
    if (mode === "view" && steps.length === 0 && runStatus !== "idle") runStop();
  }, [mode, steps.length, runStatus, runStart, runStop, capturing]);

  const prevStatus = useRef(runner.status);
  useEffect(() => {
    if ((prevStatus.current === "running" || prevStatus.current === "step-wait") && runner.status === "done" && mode === "edit") {
      toast.show(
        "success",
        runner.stepMode ? "Test Run ทีละขั้น ครบแล้ว" : "Test Run เสร็จสมบูรณ์",
        `วิ่งครบ ${runner.total} ขั้นตอนตามลำดับ — กด "บันทึก" ได้เลย`,
      );
    }
    prevStatus.current = runner.status;
  }, [runner.status, runner.total, runner.stepMode, mode, toast]);

  /* ---------------- history (undo / redo) ---------------- */
  const checkpoint = useCallback((key?: string) => {
    const now = Date.now();
    if (key && lastCheckpoint.current.key === key && now - lastCheckpoint.current.t < 1200) {
      lastCheckpoint.current.t = now;
      return;
    }
    lastCheckpoint.current = { key: key ?? "", t: now };
    past.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    if (past.current.length > 60) past.current.shift();
    future.current = [];
    setHistTick((t) => t + 1);
  }, []);

  const undo = useCallback(() => {
    const s = past.current.pop();
    if (!s) return;
    future.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    setNodes(s.nodes);
    setEdges(s.edges);
    setDirty(true);
    lastCheckpoint.current = { key: "", t: 0 };
    setHistTick((t) => t + 1);
  }, []);

  const redo = useCallback(() => {
    const s = future.current.pop();
    if (!s) return;
    past.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    setNodes(s.nodes);
    setEdges(s.edges);
    setDirty(true);
    setHistTick((t) => t + 1);
  }, []);

  /* ---------------- local draft (crash protection) ---------------- */
  useEffect(() => {
    if (mode !== "edit" || !dirty || !chart) return;
    const t = setTimeout(() => {
      writeDraft(chart.id, {
        baseVersion: chart.version,
        json: serializeFlow(nodesRef.current, edgesRef.current, settings),
        at: new Date().toISOString(),
      });
    }, 800);
    return () => clearTimeout(t);
  }, [nodes, edges, settings, dirty, mode, chart]);

  useUnsavedGuard(dirty, "แผนผัง MIFC");

  /* ---------------- realtime (useLive "mifc": someone saved / deleted) ---------------- */
  useLive(["mifc"], async () => {
    const current = chartRef.current;
    if (!current || savingRef.current) return;
    let fresh: ChartDetail;
    try {
      fresh = await api.getChart(current.id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        toast.show("warning", "MIFC นี้ถูกลบแล้ว", "กลับไปหน้ารายการ");
        dirtyRef.current = false;
        setDirty(false);
        router.push("/pc/mifc");
      }
      return;
    }
    if (fresh.version <= current.version) return;
    if (fresh.flowJson === current.flowJson) {
      // header-only change: adopt silently, canvas untouched
      setChart(fresh);
      return;
    }
    if (dirtyRef.current) {
      // never clobber unsaved canvas edits
      toast.show("warning", "มีผู้อื่นบันทึกแผนผังนี้", `โดย ${fresh.updatedBy} · เวอร์ชัน ${fresh.version} — งานของคุณยังไม่ถูกแทนที่`);
      setRemoteNotice({ by: fresh.updatedBy, version: fresh.version });
      return;
    }
    setChart(fresh);
    const doc = applyFlow(fresh.flowJson);
    runnerRef.current.stop();
    if (modeRef.current === "edit" && doc.nodes.length > 0) setMode("view");
    toast.show("update", "Flow อัพเดทแล้ว", `โดย ${fresh.updatedBy} · เวอร์ชัน ${fresh.version}`);
  });

  /* ---------------- React Flow handlers ---------------- */
  const onNodesChange = useCallback(
    (changes: NodeChange<MifcNode>[]) => {
      if (runnerRef.current.status === "done" && modeRef.current === "edit" && changes.some((c) => c.type !== "select" && c.type !== "dimensions")) {
        runnerRef.current.stop();
      }
      const meaningful = changes.some(
        (c) =>
          c.type === "remove" ||
          c.type === "add" ||
          c.type === "replace" ||
          (c.type === "position" && c.dragging) ||
          (c.type === "dimensions" && c.resizing),
      );
      if (meaningful && modeRef.current === "edit") {
        const resize = changes.find((c) => c.type === "dimensions" && c.resizing);
        if (resize && "id" in resize) checkpoint(`resize-${resize.id}`);
        setDirty(true);
      }
      setNodes((nds) => applyNodeChanges(changes, nds));
    },
    [checkpoint],
  );

  const onEdgesChange = useCallback((changes: EdgeChange<MifcEdge>[]) => {
    const removed = changes.some((c) => c.type === "remove");
    if (removed) setDirty(true);
    setEdges((eds) => {
      const next = applyEdgeChanges(changes, eds);
      return removed ? compactSequence(next) : next;
    });
  }, []);

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return;
      checkpoint();
      const order = getSequence(edgesRef.current).length + 1;
      const edge = createEdge(c.source, c.target, edgeKind, order, c.sourceHandle, c.targetHandle, tools.edge(edgeKind).path);
      setEdges((eds) => [...eds.map((e) => ({ ...e, selected: false })), { ...edge, selected: true }]);
      setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
      setRightTab("props");
      setDirty(true);
    },
    [edgeKind, checkpoint, tools],
  );

  const addStep = useCallback(
    (from: string, to: string, kind: EdgeKind) => {
      const a = nodesRef.current.find((n) => n.id === from);
      const b = nodesRef.current.find((n) => n.id === to);
      if (!a || !b || from === to) return;
      checkpoint();
      const [sh, th] = bestHandles(a, b);
      const order = getSequence(edgesRef.current).length + 1;
      setEdges((eds) => [...eds, createEdge(from, to, kind, order, sh, th, tools.edge(kind).path)]);
      setDirty(true);
      toast.show("success", `เพิ่มขั้นตอนที่ ${order}`, `${a.data.label} → ${b.data.label}`);
    },
    [checkpoint, toast, tools],
  );

  const addNodeAt = useCallback(
    (symbolKey: string, flowPos?: { x: number; y: number }) => {
      const def = tools.symbol(symbolKey);
      let pos = flowPos;
      if (!pos) {
        const rect = wrapperRef.current?.getBoundingClientRect();
        const center = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 400, y: 300 };
        const p = rf.screenToFlowPosition(center);
        const off = (addCount.current++ % 6) * 24;
        pos = { x: p.x - def.width / 2 + off, y: p.y - def.height / 2 + off };
      }
      if (settings.showGrid) pos = { x: Math.round(pos.x / 10) * 10, y: Math.round(pos.y / 10) * 10 };
      checkpoint();
      const node = { ...createNode(symbolKey, pos, {}, def), selected: true };
      setNodes((nds) => [...nds.map((n) => (n.selected ? { ...n, selected: false } : n)), node]);
      setEdges((eds) => eds.map((e) => (e.selected ? { ...e, selected: false } : e)));
      setRightTab("props");
      setDirty(true);
      setPaletteSheet(false);
    },
    [rf, settings.showGrid, checkpoint, tools],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const key = e.dataTransfer.getData(DND_MIME);
      if (!key || modeRef.current !== "edit") return;
      const def = tools.symbol(key);
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addNodeAt(key, { x: p.x - def.width / 2, y: p.y - def.height / 2 });
    },
    [rf, addNodeAt, tools],
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: MifcNode) => {
      if (pick.stage === 1) {
        setPick({ stage: 2, first: node.id });
        return;
      }
      if (pick.stage === 2 && pick.first) {
        if (node.id === pick.first) return;
        addStep(pick.first, node.id, edgeKind);
        setPick({ stage: 0 });
        return;
      }
      setRightTab("props");
    },
    [pick, addStep, edgeKind],
  );

  /* ---------------- selection & editing helpers ---------------- */
  const selectedNodes = nodes.filter((n) => n.selected);
  const selectedEdges = edges.filter((e) => e.selected);
  const selNode = selectedNodes.length === 1 && selectedEdges.length === 0 ? selectedNodes[0] : null;
  const selEdge = selectedEdges.length === 1 && selectedNodes.length === 0 ? selectedEdges[0] : null;

  const updateNodeData = (id: string, patch: Partial<MifcNodeData>) => {
    checkpoint(`node-${id}`);
    setNodes((nds) => nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)));
    setDirty(true);
  };
  const resizeNode = (id: string, w: number, h: number) => {
    checkpoint(`size-${id}`);
    setNodes((nds) => nds.map((n) => (n.id === id ? { ...n, width: w, height: h } : n)));
    setDirty(true);
  };
  const updateEdgeData = (id: string, patch: Partial<MifcEdgeData>) => {
    checkpoint(`edge-${id}`);
    setEdges((eds) => eds.map((e) => (e.id === id ? { ...e, data: { ...e.data!, ...patch } } : e)));
    setDirty(true);
  };
  const deleteSelection = useCallback(() => {
    const nodeIds = new Set(nodesRef.current.filter((n) => n.selected).map((n) => n.id));
    const edgeIds = new Set(edgesRef.current.filter((e) => e.selected).map((e) => e.id));
    if (nodeIds.size === 0 && edgeIds.size === 0) return;
    checkpoint();
    setNodes((nds) => nds.filter((n) => !nodeIds.has(n.id)));
    setEdges((eds) =>
      compactSequence(eds.filter((e) => !edgeIds.has(e.id) && !nodeIds.has(e.source) && !nodeIds.has(e.target))),
    );
    setDirty(true);
  }, [checkpoint]);
  const duplicateSelected = useCallback(() => {
    const sel = nodesRef.current.filter((n) => n.selected);
    if (sel.length === 0) return;
    checkpoint();
    const copies = sel.map((n) => ({
      ...n,
      id: newId("n"),
      position: { x: n.position.x + 30, y: n.position.y + 30 },
      data: structuredClone(n.data),
      selected: true,
    }));
    setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), ...copies]);
    setDirty(true);
  }, [checkpoint]);
  const setLayer = (id: string, dir: "front" | "back") => {
    checkpoint();
    const zs = nodesRef.current.map((n) => n.zIndex ?? 0);
    const z = dir === "front" ? Math.max(0, ...zs) + 1 : Math.min(0, ...zs) - 1;
    setNodes((nds) => nds.map((n) => (n.id === id ? { ...n, zIndex: z } : n)));
    setDirty(true);
  };
  const selectEdge = (id: string) => {
    setEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === id })));
    setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    const e = edgesRef.current.find((x) => x.id === id);
    if (e) void rf.fitView({ nodes: [{ id: e.source }, { id: e.target }], padding: 0.8, duration: 400, maxZoom: 1.4 });
  };
  const updateSettings = (patch: Partial<FlowSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    setDirty(true);
  };

  /* ---------------- mode actions ---------------- */
  const enterEdit = () => {
    if (!canEdit) return;
    runner.stop();
    setMode("edit");
  };

  const discardChanges = () => {
    writeDraft(chartId, null);
    setDraft(null);
    setRemoteNotice(null);
    setDirty(false);
    runner.stop();
    setPick({ stage: 0 });
    void load();
  };

  const prepareRun = () => {
    if (steps.length === 0) {
      toast.show("error", "ยังไม่มีลำดับ Flow", "เชื่อมลูกศรแล้วกด 'เรียงอัตโนมัติ' หรือเพิ่มขั้นตอน");
      return false;
    }
    setPick({ stage: 0 });
    setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((eds) => eds.map((e) => (e.selected ? { ...e, selected: false } : e)));
    return true;
  };

  /** Test Run: play every step once */
  const startTestRun = () => {
    if (!prepareRun()) return;
    void rf.fitView({ padding: 0.15, duration: 300, maxZoom: 1.2 });
    runner.start(false);
  };

  /** Step mode: play one step, wait for "next step" */
  const startStepRun = () => {
    if (!prepareRun()) return;
    void rf.fitView({ padding: 0.15, duration: 300, maxZoom: 1.2 });
    runner.startStep();
  };

  /** play only step i (from the sequence list) */
  const playOneStep = (i: number) => {
    if (!prepareRun()) return;
    runner.playStep(i);
  };

  const doSave = useCallback(
    async () => {
      const c = chartRef.current;
      if (!c) return;
      setSaving(true);
      savingRef.current = true;
      try {
        const json = serializeFlow(nodesRef.current, edgesRef.current, settings, rf.getViewport());
        let saved: ChartDetail;
        try {
          saved = await api.saveFlow(c.id, json, c.version);
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 409)) throw e;
          // 409: someone saved a newer version while we edited -> overwrite with ours, or keep editing (banner offers "load latest")
          const ok = await dlg.confirm({ title: "SAVE CONFLICT", message: `${CONFLICT_MSG}\n${e.message}\n\nบันทึกทับด้วยงานของคุณหรือไม่?`, ok: "OVERWRITE", danger: true });
          if (!ok) {
            setRemoteNotice({ by: "ผู้ใช้อื่น", version: c.version + 1 });
            return;
          }
          const latest = await api.getChart(c.id);
          saved = await api.saveFlow(c.id, json, latest.version);
        }
        setChart(saved);
        setDirty(false);
        writeDraft(c.id, null);
        setDraft(null);
        setRemoteNotice(null);
        setPick({ stage: 0 });
        runnerRef.current.stop();
        setMode("view");
        toast.show("success", "บันทึก Flow เรียบร้อย", `${saved.code} · เวอร์ชัน ${saved.version} — กำลังแสดง Flow แบบวนลูป`);
      } catch (e) {
        toast.show("error", "บันทึกไม่สำเร็จ", e instanceof Error ? e.message : String(e));
      } finally {
        setSaving(false);
        // allow our own broadcast to arrive first
        setTimeout(() => (savingRef.current = false), 1500);
      }
    },
    [settings, rf, toast, dlg],
  );

  /** Renders the whole diagram (not just the visible part) to a PNG data URL. */
  const captureFlow = async (pixelRatio = 2): Promise<string | null> => {
    const vpEl = wrapperRef.current?.querySelector<HTMLElement>(".react-flow__viewport");
    if (!vpEl || nodesRef.current.length === 0) return null;
    const wasRunning = runnerRef.current.status !== "idle";
    runnerRef.current.stop();
    setCapturing(true);
    setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((eds) => eds.map((e) => (e.selected ? { ...e, selected: false } : e)));
    await new Promise((r) => setTimeout(r, 120));
    try {
      const bounds = getNodesBounds(nodesRef.current);
      const width = Math.min(5000, Math.max(1200, Math.round(bounds.width + 160)));
      const height = Math.min(3600, Math.max(600, Math.round(bounds.height + 160)));
      const vp = getViewportForBounds(bounds, width, height, 0.2, 2, 0.05);
      return await toPng(vpEl, {
        backgroundColor: "#ffffff",
        width,
        height,
        pixelRatio,
        style: { width: `${width}px`, height: `${height}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
      });
    } finally {
      setCapturing(false);
      if (wasRunning && modeRef.current === "view") runnerRef.current.start(true);
    }
  };

  const exportPng = async () => {
    setExporting("png");
    try {
      const url = await captureFlow(2);
      if (!url) return;
      const a = document.createElement("a");
      a.href = url;
      a.download = `${chart?.code ?? "mifc"}.png`;
      a.click();
    } catch (e) {
      toast.show("error", "Export รูปไม่สำเร็จ", e instanceof Error ? e.message : String(e));
    } finally {
      setExporting("");
    }
  };

  const exportPdf = async () => {
    if (!chart) return;
    setExporting("pdf");
    try {
      const url = await captureFlow(2);
      if (!url) {
        toast.show("warning", "ยังไม่มีแผนภาพให้ Export");
        return;
      }
      await exportFlowPdf({ chart, flowPng: url, nodes: nodesRef.current, minutesPerDay: settings.minutesPerDay, userName });
      toast.show("success", "Export PDF เรียบร้อย", `${chart.code}.pdf (A3 แนวนอน)`);
    } catch (e) {
      toast.show("error", "Export PDF ไม่สำเร็จ", e instanceof Error ? e.message : String(e));
    } finally {
      setExporting("");
    }
  };

  const loadSample = () => {
    checkpoint();
    const doc = buildSampleFlow();
    setNodes(doc.nodes);
    setEdges(doc.edges);
    setSettings(doc.meta.settings);
    setDirty(true);
    setGuideOpen(false);
    setRightTab("sequence");
    setTimeout(() => void rf.fitView({ padding: 0.08, duration: 400 }), 80);
    toast.show("success", "โหลดตัวอย่าง MIFC แล้ว", "กด Test Run เพื่อดูการไหล แล้วแก้ไขให้ตรงกับไลน์ของคุณ");
  };

  /** align / distribute the selected nodes */
  const alignSelected = (how: "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom" | "hdist" | "vdist") => {
    const sel = nodesRef.current.filter((n) => n.selected);
    if (sel.length < 2) return;
    checkpoint();
    const size = (n: MifcNode) => ({ w: n.width ?? n.measured?.width ?? tools.symbol(n.data.symbol).width, h: n.height ?? n.measured?.height ?? tools.symbol(n.data.symbol).height });
    const box = sel.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y, ...size(n) }));
    const minX = Math.min(...box.map((b) => b.x));
    const maxX = Math.max(...box.map((b) => b.x + b.w));
    const minY = Math.min(...box.map((b) => b.y));
    const maxY = Math.max(...box.map((b) => b.y + b.h));
    const pos = new Map<string, { x: number; y: number }>();
    if (how === "hdist" || how === "vdist") {
      const horiz = how === "hdist";
      const sorted = [...box].sort((a, b) => (horiz ? a.x - b.x : a.y - b.y));
      const total = sorted.reduce((s, b) => s + (horiz ? b.w : b.h), 0);
      const gap = ((horiz ? maxX - minX : maxY - minY) - total) / (sorted.length - 1);
      let cur = horiz ? minX : minY;
      for (const b of sorted) {
        pos.set(b.id, horiz ? { x: cur, y: b.y } : { x: b.x, y: cur });
        cur += (horiz ? b.w : b.h) + gap;
      }
    } else {
      for (const b of box) {
        const p = { x: b.x, y: b.y };
        if (how === "left") p.x = minX;
        if (how === "right") p.x = maxX - b.w;
        if (how === "hcenter") p.x = (minX + maxX) / 2 - b.w / 2;
        if (how === "top") p.y = minY;
        if (how === "bottom") p.y = maxY - b.h;
        if (how === "vcenter") p.y = (minY + maxY) / 2 - b.h / 2;
        pos.set(b.id, p);
      }
    }
    setNodes((nds) => nds.map((n) => (pos.has(n.id) ? { ...n, position: { x: Math.round(pos.get(n.id)!.x), y: Math.round(pos.get(n.id)!.y) } } : n)));
    setDirty(true);
  };

  // show the Action guide once for new users
  useEffect(() => {
    if (mode !== "edit") return;
    try {
      if (!localStorage.getItem("chr-mifc-guide-seen")) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time guide on first edit (localStorage flag)
        setGuideOpen(true);
        localStorage.setItem("chr-mifc-guide-seen", "1");
      }
    } catch {
      /* ignore */
    }
  }, [mode]);

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => {});
  };

  /* ---------------- keyboard shortcuts ---------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") setPick({ stage: 0 });
      // step controls while a run is shown (arrows move nodes otherwise)
      const r = runnerRef.current;
      if (r.status !== "idle" && !mod) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          r.nextStep();
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          r.prevStep();
          return;
        }
        if (e.key === " ") {
          e.preventDefault();
          if (r.status === "running") r.pause();
          else if (r.status === "paused") r.resume();
          else r.nextStep();
          return;
        }
        if (e.key === "Escape" && modeRef.current === "edit") {
          r.stop();
          return;
        }
      }
      if (modeRef.current !== "edit") return;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void doSave();
      } else if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doSave, undo, redo, duplicateSelected]);

  /* ---------------- derived render data ---------------- */
  const displayEdges = useMemo(
    () =>
      edges.map((e) => {
        const def = tools.edge(e.data?.kind);
        const marker = {
          type: MarkerType.ArrowClosed,
          color: e.data?.color || def.color,
          width: 18,
          height: 18,
          markerUnits: "userSpaceOnUse",
        };
        const arrows = e.data?.arrows ?? (def.arrow === false ? "none" : "end");
        return {
          ...e,
          markerEnd: arrows === "none" ? undefined : marker,
          markerStart: arrows === "both" ? marker : undefined,
        };
      }),
    [edges, tools],
  );

  const editLabel = useCallback(
    (nodeId: string, label: string) => {
      checkpoint();
      setNodes((nds) => nds.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, label } } : n)));
      setDirty(true);
    },
    [checkpoint],
  );

  const runState: RunState = useMemo(
    () => ({
      status: runner.status,
      activeEdgeIds: runner.activeEdgeIds,
      sourceNodeIds: runner.sourceNodeIds,
      targetNodeIds: runner.targetNodeIds,
      visitedEdgeIds: runner.visitedEdgeIds,
      visitedNodeIds: runner.visitedNodeIds,
      runKey: runner.runKey,
      stepDurationMs: runner.activeDuration,
      defaultDurationMs: settings.stepDurationMs,
      editable,
      ambient: mode === "view" && settings.ambientFlow && !capturing,
      pickSourceId: pick.stage === 2 ? (pick.first ?? null) : null,
      onEditLabel: editLabel,
    }),
    [
      runner.status,
      runner.activeEdgeIds,
      runner.sourceNodeIds,
      runner.targetNodeIds,
      runner.visitedEdgeIds,
      runner.visitedNodeIds,
      runner.runKey,
      runner.activeDuration,
      settings.stepDurationMs,
      settings.ambientFlow,
      editable,
      mode,
      capturing,
      pick,
      editLabel,
    ],
  );

  const labelOf = (id?: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? n.data.label || tools.symbol(n.data.symbol).name : "?";
  };

  /* ---------------- render ---------------- */
  if (loadError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-extrabold text-ink">ไม่สามารถเปิด MIFC ได้</p>
        <p className="text-sm font-semibold text-ink-soft">{loadError}</p>
        <div className="flex gap-2">
          <Link href="/pc/mifc" className="btn-ghost"><ArrowLeft className="h-4 w-4" /> MIFC SYSTEMS</Link>
          <button onClick={() => void load()} className="btn bg-primary">RETRY</button>
        </div>
      </div>
    );
  }
  if (!chart) {
    return <Loading label="กำลังโหลดแผนผัง MIFC…" />;
  }

  const panelContent = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 border-b border-gray-200">
        {([
          ["sequence", "ลำดับ Flow"],
          ["props", "คุณสมบัติ"],
        ] as const).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setRightTab(k)}
            className={clsx(
              "flex-1 border-b-2 py-2.5 text-xs font-bold transition",
              rightTab === k ? "border-accent text-accent" : "border-transparent text-gray-500 hover:text-gray-800",
            )}
          >
            {l}
            {k === "sequence" && <span className="ml-1 rounded-full bg-gray-100 px-1.5 text-[10px] text-gray-600">{steps.length}</span>}
          </button>
        ))}
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        {rightTab === "sequence" ? (
          <SequencePanel
            nodes={nodes}
            edges={edges}
            issues={issues}
            editable={editable}
            activeEdgeIds={runner.currentEdgeIds.size ? runner.currentEdgeIds : new Set(selEdge ? [selEdge.id] : [])}
            canPlay={mode === "view" || testRunning || editable}
            onPlayStep={playOneStep}
            onStepRun={() => {
              setPanelSheet(false);
              startStepRun();
            }}
            edgeKind={edgeKind}
            pickStage={pick.stage}
            onSelectEdge={(id) => {
              selectEdge(id);
              setPanelSheet(false);
            }}
            onMove={(id, dir) => {
              checkpoint();
              setEdges((eds) => moveStep(eds, id, dir));
              setDirty(true);
            }}
            onToggle={(id, inc) => {
              checkpoint();
              setEdges((eds) => setInSequence(eds, id, inc));
              setDirty(true);
            }}
            onRunWithPrevious={(id, together) => {
              checkpoint();
              setEdges((eds) => runWithPrevious(eds, id, together));
              setDirty(true);
            }}
            onAutoNumber={() => {
              checkpoint();
              setEdges((eds) => autoNumber(nodesRef.current, eds));
              setDirty(true);
              toast.show("success", "เรียงลำดับ Flow อัตโนมัติแล้ว", "ตามทิศทางลูกศร จากซ้ายไปขวา");
            }}
            onAddStep={addStep}
            onStartPick={() => {
              setPick({ stage: 1 });
              setPanelSheet(false);
            }}
            onCancelPick={() => setPick({ stage: 0 })}
            onTestRun={() => {
              setPanelSheet(false);
              startTestRun();
            }}
          />
        ) : selNode ? (
          <NodeInspector
            key={selNode.id}
            node={selNode}
            editable={editable}
            onChange={(p) => updateNodeData(selNode.id, p)}
            onResize={(w, h) => resizeNode(selNode.id, w, h)}
            onDelete={deleteSelection}
            onDuplicate={duplicateSelected}
            onLayer={(d) => setLayer(selNode.id, d)}
          />
        ) : selEdge ? (
          <EdgeInspector
            key={selEdge.id}
            edge={selEdge}
            nodes={nodes}
            editable={editable}
            defaultDurationMs={settings.stepDurationMs}
            runsWithPrevious={(steps.find((g) => g.some((x) => x.id === selEdge.id))?.length ?? 0) > 1}
            canRunWithPrevious={steps.findIndex((g) => g.some((x) => x.id === selEdge.id)) > 0}
            onRunWithPrevious={(together) => {
              checkpoint();
              setEdges((eds) => runWithPrevious(eds, selEdge.id, together));
              setDirty(true);
            }}
            onChange={(p) => updateEdgeData(selEdge.id, p)}
            onToggleSequence={(inc) => {
              checkpoint();
              setEdges((eds) => setInSequence(eds, selEdge.id, inc));
              setDirty(true);
            }}
            onReverse={() => {
              checkpoint();
              setEdges((eds) =>
                eds.map((e) =>
                  e.id === selEdge.id
                    ? { ...e, source: e.target, target: e.source, sourceHandle: e.targetHandle, targetHandle: e.sourceHandle }
                    : e,
                ),
              );
              setDirty(true);
            }}
            onDelete={deleteSelection}
          />
        ) : (
          <SettingsInspector settings={settings} editable={editable} onChange={updateSettings} onLoadTemplate={loadSample} />
        )}
      </div>
    </div>
  );

  const askDiscard = async () => {
    if (dirty && !(await dlg.confirm({ title: "DISCARD CHANGES", message: "การแก้ไขที่ยังไม่บันทึกจะหายไป และกลับไปใช้ Flow ที่บันทึกล่าสุด", ok: "DISCARD", danger: true }))) return;
    discardChanges();
  };

  const runningStep = runner.status === "step-wait" ? runner.current : runner.active;
  const selectedCount = nodes.reduce((n, x) => n + (x.selected ? 1 : 0), 0);

  return (
    <div ref={containerRef} className="mifc flex h-full flex-col bg-white">
      {/* ---------- top bar ---------- */}
      <div className="no-print flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-2 py-2 sm:px-3">
        <button
          onClick={async () => {
            if (dirty && !(await dlg.confirm({ title: "UNSAVED CHANGES", message: "มีการแก้ไขที่ยังไม่บันทึก\nต้องการออกจากหน้านี้โดยไม่บันทึกหรือไม่?", ok: "LEAVE" }))) return;
            setDirty(false);
            router.push("/pc/mifc");
          }}
          className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100"
          title="กลับหน้ารายการ"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-sm font-extrabold whitespace-nowrap text-accent">{chart.code}</span>
            <span className="min-w-0 truncate text-sm font-bold text-gray-900">{chart.name}</span>
            <span className="hidden shrink-0 sm:inline-flex"><TypeBadge type={chart.chartType} /></span>
            <span className="hidden shrink-0 xl:inline-flex"><StatusBadge status={chart.status} /></span>
          </div>
          <p className="hidden truncate text-[11px] text-gray-500 sm:block">
            {chart.lineName ? `LINE: ${chart.lineName}` : ""}
            {chart.partNo ? ` · PART NO: ${chart.partNo}` : ""}
            {chart.partName ? ` · PART NAME: ${chart.partName}` : ""}
            {` · v${chart.version} · ${chart.updatedBy} ${stamp(chart.updatedAt)}`}
          </p>
        </div>

        <span
          className={clsx(
            "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap",
            mode === "edit" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800",
          )}
        >
          {mode === "edit" ? (dirty ? "แก้ไข • ยังไม่บันทึก" : "โหมดแก้ไข") : "โหมดแสดงผล"}
        </span>

        <div className="flex w-full flex-wrap items-center justify-end gap-1.5 lg:w-auto">
          {mode === "edit" ? (
            <>
              <button onClick={() => setGuideOpen(true)} className="mifc-ghost px-2.5" title="วิธีใช้ Action"><CircleHelp className="h-4 w-4" /></button>
              {/* eslint-disable-next-line react-hooks/refs -- histTick state re-renders on every history change */}
              <button onClick={undo} disabled={!past.current.length || !editable} className="mifc-ghost px-2.5" title="ย้อนกลับ (Ctrl+Z)"><Undo2 className="h-4 w-4" /></button>
              {/* eslint-disable-next-line react-hooks/refs -- histTick state re-renders on every history change */}
              <button onClick={redo} disabled={!future.current.length || !editable} className="mifc-ghost hidden px-2.5 sm:inline-flex" title="ทำซ้ำ (Ctrl+Y)"><Redo2 className="h-4 w-4" /></button>
              {testRunning ? (
                <button onClick={runner.stop} className="btn-dark"><Square className="h-4 w-4" /><span className="hidden md:inline">หยุด Test</span></button>
              ) : (
                <span className="inline-flex overflow-hidden rounded-lg shadow-sm">
                  <button onClick={startTestRun} className="btn-dark rounded-none" title="Test Run ทั้งหมดตามลำดับ"><Play className="h-4 w-4" /><span className="hidden md:inline">Test Run</span></button>
                  <button onClick={startStepRun} className="btn-dark rounded-none border-l border-white/20" title="Test Run ทีละขั้น (Step)"><StepForward className="h-4 w-4" /><span className="hidden md:inline">Step</span></button>
                </span>
              )}
              <button onClick={() => setLeadTimeOpen((o) => !o)} className={clsx("mifc-ghost px-2.5", leadTimeOpen && "border-accent text-accent")} title="Lead Time"><Table2 className="h-4 w-4" /></button>
              <button onClick={() => void askDiscard()} className="mifc-ghost" title="ยกเลิกการแก้ไข">
                <X className="h-4 w-4" /><span className="hidden md:inline">ยกเลิก</span>
              </button>
              <button onClick={() => void doSave()} disabled={saving} className="btn-primary" title="บันทึก (Ctrl+S)">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>บันทึก</span>
              </button>
            </>
          ) : (
            <>
              {runner.status === "running" ? (
                <button onClick={runner.pause} className="mifc-ghost" title="หยุดชั่วคราว"><Pause className="h-4 w-4" /><span className="hidden md:inline">Pause</span></button>
              ) : (
                <button onClick={() => (runner.status === "paused" ? runner.resume() : runner.start(true))} disabled={steps.length === 0} className="mifc-ghost" title="เล่น Flow">
                  <Play className="h-4 w-4" /><span className="hidden md:inline">Play</span>
                </button>
              )}
              <button onClick={() => runner.start(true)} disabled={steps.length === 0} className="mifc-ghost px-2.5" title="เริ่มใหม่"><RotateCcw className="h-4 w-4" /></button>
              <button onClick={startStepRun} disabled={steps.length === 0} className="mifc-ghost" title="ดูทีละขั้น (Step)"><StepForward className="h-4 w-4" /><span className="hidden md:inline">Step</span></button>
              <button onClick={() => setLeadTimeOpen((o) => !o)} className={clsx("mifc-ghost px-2.5", leadTimeOpen && "border-accent text-accent")} title="Lead Time"><Table2 className="h-4 w-4" /></button>
              <button onClick={() => void exportPdf()} disabled={!!exporting} className="mifc-ghost px-2.5" title="Export PDF (A3)">
                {exporting === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                <span className="hidden md:inline">PDF</span>
              </button>
              <button onClick={() => void exportPng()} disabled={!!exporting} className="mifc-ghost px-2.5" title="Export PNG">
                {exporting === "png" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageDown className="h-4 w-4" />}
              </button>
              <button onClick={() => setGuideOpen(true)} className="mifc-ghost hidden px-2.5 sm:inline-flex" title="วิธีใช้"><CircleHelp className="h-4 w-4" /></button>
              <button onClick={toggleFullscreen} className="mifc-ghost hidden px-2.5 sm:inline-flex" title="เต็มจอ"><Maximize className="h-4 w-4" /></button>
              {canEdit && <button onClick={enterEdit} className="btn-primary"><Pencil className="h-4 w-4" /><span>แก้ไข Flow</span></button>}
            </>
          )}
          <button onClick={() => setPanelSheet(true)} className="mifc-ghost px-2.5 xl:hidden" title="แผงลำดับ / คุณสมบัติ">
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* ---------- banners ---------- */}
      {remoteNotice && (
        <div className="flex flex-wrap items-center gap-2 border-b border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <span className="font-semibold">🔄 {remoteNotice.by} บันทึกเวอร์ชันใหม่ (v{remoteNotice.version}) ระหว่างที่คุณแก้ไข</span>
          <button onClick={discardChanges} className="rounded bg-sky-600 px-2 py-1 font-bold text-white">โหลดเวอร์ชันล่าสุด</button>
          <button onClick={() => setRemoteNotice(null)} className="font-semibold underline">แก้ไขต่อ</button>
        </div>
      )}
      {draft && mode === "edit" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">พบงานที่ยังไม่ได้บันทึก ({stamp(draft.at)}) จากเวอร์ชัน v{draft.baseVersion}</span>
          <button
            onClick={() => {
              checkpoint();
              const doc = parseFlow(draft.json);
              setNodes(doc.nodes);
              setEdges(doc.edges);
              setSettings(doc.meta.settings);
              setDirty(true);
              setDraft(null);
            }}
            className="rounded bg-amber-600 px-2 py-1 font-bold text-white"
          >
            กู้คืน
          </button>
          <button onClick={() => { writeDraft(chartId, null); setDraft(null); }} className="font-semibold underline">ทิ้ง</button>
        </div>
      )}
      {draft && mode === "view" && canEdit && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">พบงานแก้ไขที่ยังไม่ได้บันทึก</span>
          <button onClick={enterEdit} className="rounded bg-amber-600 px-2 py-1 font-bold text-white">เปิดโหมดแก้ไขเพื่อกู้คืน</button>
          <button onClick={() => { writeDraft(chartId, null); setDraft(null); }} className="font-semibold underline">ทิ้ง</button>
        </div>
      )}

      {/* ---------- workspace ---------- */}
      <div className="relative flex min-h-0 flex-1">
        {mode === "edit" && (
          <aside className="hidden w-[232px] shrink-0 border-r border-gray-200 bg-gray-50/60 lg:block">
            <Palette edgeKind={edgeKind} onEdgeKindChange={setEdgeKind} onAdd={(k) => addNodeAt(k)} />
          </aside>
        )}

        <div
          ref={wrapperRef}
          className="relative min-w-0 flex-1 bg-[#fbfbfc]"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
          onDrop={onDrop}
        >
          <RunContext.Provider value={runState}>
            <ReactFlow<MifcNode, MifcEdge>
              nodes={nodes}
              edges={displayEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={onNodeClick}
              onEdgeClick={() => setRightTab("props")}
              onNodeDragStart={() => checkpoint()}
              onBeforeDelete={async () => {
                checkpoint();
                return true;
              }}
              connectionMode={ConnectionMode.Loose}
              nodesDraggable={editable}
              nodesConnectable={editable}
              edgesReconnectable={false}
              elementsSelectable={!testRunning}
              deleteKeyCode={editable ? ["Delete", "Backspace"] : null}
              multiSelectionKeyCode={["Shift", "Meta", "Control"]}
              snapToGrid={settings.showGrid}
              snapGrid={[10, 10]}
              connectionLineStyle={{ stroke: tools.edge(edgeKind).color, strokeWidth: 2.5 }}
              minZoom={0.1}
              maxZoom={3}
              fitView={fitOnInit}
              fitViewOptions={{ padding: 0.15, maxZoom: 1.2 }}
              proOptions={{ hideAttribution: true }}
              className={clsx(!editable && "mifc-viewonly", pick.stage > 0 && "cursor-crosshair")}
            >
              {settings.showGrid && <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color="#cfd3da" />}
              <Controls showInteractive={false} position="bottom-left" />
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                nodeColor={(n) => (n.data as MifcNodeData).color ?? "#999"}
                nodeStrokeWidth={2}
                style={{ width: 160, height: 110 }}
                className="overflow-hidden rounded-lg border border-gray-200"
              />
            </ReactFlow>
          </RunContext.Provider>

          {nodes.length === 0 && mode === "edit" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="pointer-events-auto max-w-md rounded-2xl border-2 border-dashed border-gray-300 bg-white/90 p-6 text-center shadow-sm backdrop-blur">
                <Shapes className="mx-auto h-10 w-10 text-gray-300" />
                <p className="mt-2 font-bold text-gray-700">Canvas ว่าง — เริ่มสร้าง MIFC ได้เลย</p>
                <p className="mt-1 text-xs text-gray-500">
                  1) ลากสัญลักษณ์จากแถบซ้ายมาวาง &nbsp;2) ลากจากจุดวงกลมของสัญลักษณ์หนึ่งไปอีกตัวเพื่อสร้างลูกศร
                  &nbsp;3) กด Test Run &nbsp;4) บันทึก
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button onClick={() => setGuideOpen(true)} className="mifc-ghost py-1.5 text-xs">
                    <CircleHelp className="h-4 w-4" /> วิธีใช้ Action
                  </button>
                  <button onClick={loadSample} className="btn-primary py-1.5 text-xs">
                    <Sparkles className="h-4 w-4" /> โหลดตัวอย่าง MIFC
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* align toolbar for multi-selection */}
          {editable && selectedCount >= 2 && pick.stage === 0 && (
            <div className="fade-in absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-gray-200 bg-white/95 p-1 shadow-lg backdrop-blur">
              <span className="px-2 text-[11px] font-bold text-gray-500">{selectedCount} ชิ้น</span>
              {(
                [
                  ["left", AlignStartVertical, "ชิดซ้าย"],
                  ["hcenter", AlignCenterVertical, "กึ่งกลางแนวนอน"],
                  ["right", AlignEndVertical, "ชิดขวา"],
                  ["top", AlignStartHorizontal, "ชิดบน"],
                  ["vcenter", AlignCenterHorizontal, "กึ่งกลางแนวตั้ง"],
                  ["bottom", AlignEndHorizontal, "ชิดล่าง"],
                  ["hdist", AlignHorizontalDistributeCenter, "เว้นระยะเท่ากัน (แนวนอน)"],
                  ["vdist", AlignVerticalDistributeCenter, "เว้นระยะเท่ากัน (แนวตั้ง)"],
                ] as const
              ).map(([k, Icon, t]) => (
                <button key={k} onClick={() => alignSelected(k)} title={t} className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          )}

          {/* pick mode hint */}
          {pick.stage > 0 && (
            <div className="fade-in absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-lg">
              {pick.stage === 1 ? "① คลิกสัญลักษณ์ต้นทาง (จุดที่ 1)" : `② คลิกปลายทาง (จุดที่ 2) จาก "${labelOf(pick.first)}"`}
              <button onClick={() => setPick({ stage: 0 })} className="rounded-full bg-white/20 p-0.5"><X className="h-3.5 w-3.5" /></button>
            </div>
          )}

          {/* run status */}
          {runner.status !== "idle" && steps.length > 0 && pick.stage === 0 && (
            <div className="fade-in absolute top-3 left-1/2 z-10 w-[min(92%,440px)] -translate-x-1/2 rounded-xl bg-primary-dark/92 px-3 py-2 text-white shadow-xl backdrop-blur">
              <div className="flex items-center gap-2 text-xs">
                <span className={clsx("h-2 w-2 rounded-full", runner.status === "running" ? "animate-pulse bg-emerald-400" : runner.status === "done" ? "bg-emerald-400" : "bg-amber-400")} />
                <span className="font-bold">{runner.stepMode ? "STEP" : mode === "edit" ? "TEST RUN" : "LIVE FLOW"}</span>
                <span className="truncate text-gray-300">
                  {runner.status === "done"
                    ? `ครบ ${runner.total} ขั้นตอน ✓`
                    : runner.stepMode
                      ? `STEP ${Math.min(runner.index + 1, runner.total)} / ${runner.total}${runner.status === "step-wait" ? " ✓" : ""}`
                      : `ขั้นตอน ${Math.min(runner.index + 1, runner.total)}/${runner.total}`}
                  {mode === "view" && !runner.stepMode && runner.cycle > 0 ? ` · รอบที่ ${runner.cycle + 1}` : ""}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-0.5">
                  <button onClick={runner.prevStep} disabled={runner.index <= 0 && runner.status !== "done"} className="rounded p-1 hover:bg-white/10 disabled:opacity-30" title="ขั้นก่อนหน้า (←)" aria-label="ขั้นก่อนหน้า">
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  {runner.status === "running" ? (
                    <button onClick={runner.pause} className="rounded p-1 hover:bg-white/10" title="Pause (Space)" aria-label="Pause"><Pause className="h-3.5 w-3.5" /></button>
                  ) : runner.status === "paused" ? (
                    <button onClick={runner.resume} className="rounded p-1 hover:bg-white/10" title="เล่นต่อ (Space)" aria-label="Resume"><Play className="h-3.5 w-3.5" /></button>
                  ) : (
                    <button
                      onClick={() => runner.playStep(Math.min(Math.max(0, runner.index), runner.total - 1))}
                      className="rounded p-1 hover:bg-white/10"
                      title="เล่นขั้นนี้ซ้ำ"
                      aria-label="เล่นขั้นนี้ซ้ำ"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button onClick={runner.nextStep} className="rounded p-1 hover:bg-white/10" title="ขั้นถัดไป (→)" aria-label="ขั้นถัดไป">
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                  {(runner.stepMode || runner.status === "done") && (
                    <button
                      onClick={() => runner.continueAuto(mode === "view")}
                      className="ml-0.5 flex items-center gap-1 rounded bg-white/10 px-1.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                      title={mode === "view" ? "เล่นวนลูปต่อ" : "รันที่เหลืออัตโนมัติ"}
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{mode === "view" ? "วนลูป" : "รันต่อ"}</span>
                    </button>
                  )}
                  {(mode === "edit" || runner.stepMode) && (
                    <button onClick={runner.stop} className="rounded p-1 hover:bg-white/10" title="ปิด (Esc)" aria-label="ปิด"><X className="h-3.5 w-3.5" /></button>
                  )}
                </span>
              </div>
              {runner.status === "step-wait" && (
                <p className="mt-1 text-[11px] text-amber-200">กด ⏭ (หรือปุ่ม → / Space) เพื่อไปขั้นถัดไป · ⏮ (←) ย้อนกลับ</p>
              )}
              {runningStep.length > 0 && (
                <div className="mt-1 space-y-0.5">
                  {runningStep.slice(0, 3).map((st) => (
                    <p key={st.id} className="truncate text-[13px] font-semibold">
                      <span className="mr-1.5 rounded bg-accent px-1.5 py-0.5 text-[11px]">{st.data?.order}</span>
                      {labelOf(st.source)} → {labelOf(st.target)}
                      <span className="ml-1.5 text-[11px] font-normal text-gray-300">({tools.edge(st.data?.kind).nameTh})</span>
                    </p>
                  ))}
                  {runningStep.length > 3 && <p className="text-[11px] text-gray-300">+ อีก {runningStep.length - 3} เส้นวิ่งพร้อมกัน</p>}
                </div>
              )}
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500"
                  style={{ width: `${(Math.min(runner.index + (runner.status === "done" ? 0 : 1), runner.total) / Math.max(1, runner.total)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* mobile floating add button */}
          {mode === "edit" && editable && (
            <button
              onClick={() => setPaletteSheet(true)}
              className="absolute right-3 bottom-36 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-accent text-white shadow-xl lg:hidden"
              aria-label="เพิ่มสัญลักษณ์"
            >
              <Shapes className="h-5 w-5" />
            </button>
          )}

          {leadTimeOpen && <LeadTimePanel nodes={nodes} minutesPerDay={settings.minutesPerDay} onClose={() => setLeadTimeOpen(false)} />}
        </div>

        {/* right panel (docked on xl) */}
        <aside className="hidden w-[310px] shrink-0 border-l border-gray-200 bg-white xl:block">{panelContent}</aside>
      </div>

      {/* ---------- mobile / tablet sheets ---------- */}
      {paletteSheet && (
        <div className="fade-in fixed inset-0 z-[60] flex items-end bg-black/40 lg:hidden" onClick={() => setPaletteSheet(false)}>
          <div className="sheet-up h-[75dvh] w-full overflow-hidden rounded-t-2xl bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <p className="text-sm font-bold">เครื่องมือ / สัญลักษณ์</p>
              <button onClick={() => setPaletteSheet(false)} className="rounded p-1 hover:bg-gray-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="h-[calc(75dvh-45px)]">
              <Palette edgeKind={edgeKind} onEdgeKindChange={setEdgeKind} onAdd={(k) => addNodeAt(k)} />
            </div>
          </div>
        </div>
      )}
      {panelSheet && (
        <div className="fade-in fixed inset-0 z-[60] flex items-end justify-end bg-black/40 md:items-stretch xl:hidden" onClick={() => setPanelSheet(false)}>
          <div
            className="sheet-up flex h-[80dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white md:h-full md:w-[360px] md:rounded-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-4 py-2">
              <p className="text-sm font-bold">แผงควบคุม Flow</p>
              <button onClick={() => setPanelSheet(false)} className="rounded p-1 hover:bg-gray-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1">{panelContent}</div>
          </div>
        </div>
      )}

      {guideOpen && <ActionGuide onClose={() => setGuideOpen(false)} onLoadSample={mode === "edit" && editable ? loadSample : undefined} />}
    </div>
  );
}

