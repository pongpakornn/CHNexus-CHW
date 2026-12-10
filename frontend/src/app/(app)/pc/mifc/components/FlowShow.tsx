"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { applyNodeChanges, Background, BackgroundVariant, ConnectionMode, ReactFlow, ReactFlowProvider, useReactFlow, type EdgeTypes, type NodeTypes } from "@xyflow/react";
import { ChevronLeft, ChevronRight, Maximize, Pause, Play, RotateCcw, StepForward, Table2, X } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./mifc.css";
import { Loading } from "@/components/layout/Page";
import { isTopOverlay, pushOverlay } from "@/lib/overlayStack";
import { mifcApi } from "../lib/api";
import { parseFlow, withMarkers } from "../lib/flow";
import { getStepGroups } from "../lib/sequence";
import type { ChartDetail, FlowDocument, MifcEdge, MifcNode } from "../lib/types";
import { MifcNode as MifcNodeView } from "./MifcNode";
import { MifcEdge as MifcEdgeView } from "./MifcEdge";
import { LeadTimePanel } from "./LeadTimePanel";
import { RunContext, type RunState } from "./RunContext";
import { useFlowRunner } from "./useFlowRunner";
import { ToolsProvider, useTools } from "./ToolsContext";
import { TypeBadge } from "./Badges";

const nodeTypes: NodeTypes = { mifc: MifcNodeView };
const edgeTypes: EdgeTypes = { mifc: MifcEdgeView };
const FIT = { padding: 0.04, maxZoom: 2.5, duration: 250 };

// 👁 FLOW SHOW (MIFC SYSTEMS list): full-screen read-only player of the SAVED flow - LIVE FLOW loop / STEP · ESC closes
export function FlowShow({ id, canEdit, onClose }: { id: number; canEdit: boolean; onClose: () => void }) {
  const [chart, setChart] = useState<ChartDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    mifcApi.getChart(id).then(setChart, (e: Error) => setError(e.message));
  }, [id]);

  // on top of the page: ESC closes only this window
  const ovId = useRef<symbol | null>(null);
  useEffect(() => {
    const ov = pushOverlay();
    ovId.current = ov.id;
    return () => ov.pop();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && ovId.current && isTopOverlay(ovId.current) && closeRef.current();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const doc = useMemo(() => (chart ? parseFlow(chart.flowJson) : null), [chart]);

  return (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label="MIFC FLOW SHOW" className="mifc fixed inset-0 z-[92] flex flex-col bg-white">
      {error ? (
        <ShowMessage title="เปิดแผนผัง MIFC ไม่ได้" text={error} onClose={onClose} />
      ) : !chart || !doc ? (
        <div className="grid flex-1 place-items-center">
          <Loading label="กำลังโหลดแผนผัง MIFC…" />
        </div>
      ) : doc.nodes.length === 0 ? (
        <ShowMessage
          title="ยังไม่มีแผนผัง MIFC สำหรับแสดงผล"
          text="แผนผังนี้ยังไม่ได้สร้างหรือยังไม่ได้บันทึกขั้นตอนการไหล (Flow) กรุณาสร้างแผนผังและกำหนด Action แล้วกด บันทึก ก่อนเปิดการแสดงผล"
          onClose={onClose}
          editHref={canEdit ? `/pc/mifc/${id}` : undefined}
        />
      ) : (
        <ToolsProvider>
          <ReactFlowProvider>
            <Player chart={chart} doc={doc} rootRef={rootRef} onClose={onClose} />
          </ReactFlowProvider>
        </ToolsProvider>
      )}
    </div>
  );
}

function ShowMessage({ title, text, onClose, editHref }: { title: string; text: string; onClose: () => void; editHref?: string }) {
  return (
    <div className="grid flex-1 place-items-center p-6">
      <div className="max-w-lg rounded-2xl border border-line/60 bg-surface p-6 text-center shadow-sm">
        <p className="text-lg font-extrabold text-primary">{title}</p>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-ink-soft">{text}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            CLOSE
          </button>
          {editHref && (
            <Link href={editHref} className="btn bg-accent">
              เปิดหน้าแก้ไขแผนผัง
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Player({ chart, doc, rootRef, onClose }: { chart: ChartDetail; doc: FlowDocument; rootRef: React.RefObject<HTMLDivElement | null>; onClose: () => void }) {
  const rf = useReactFlow<MifcNode, MifcEdge>();
  const tools = useTools();
  const { meta } = doc;
  // own node state so React Flow can store measured sizes (edges + fitView need them); nothing else changes nodes here
  const [nodes, setNodes] = useState<MifcNode[]>(doc.nodes);
  const settings = meta.settings;
  const edges = useMemo(() => withMarkers(doc.edges, tools.edge), [doc.edges, tools]);
  const steps = useMemo(() => getStepGroups(doc.edges), [doc.edges]);
  const runner = useFlowRunner({ groups: steps, stepDurationMs: settings.stepDurationMs, loopDelayMs: settings.loopDelayMs });
  const [leadTime, setLeadTime] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { start } = runner;

  // LIVE FLOW starts by itself
  useEffect(() => {
    const t = setTimeout(() => start(true), 300);
    return () => clearTimeout(t);
  }, [start]);

  // the whole chart fills the window: refit on resize / fullscreen
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => void rf.fitView(FIT));
    });
    ro.observe(el);
    return () => (ro.disconnect(), cancelAnimationFrame(raf));
  }, [rf]);

  // ← → space = step controls (stepping switches to STEP mode)
  const runnerRef = useRef(runner);
  useEffect(() => {
    runnerRef.current = runner;
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const r = runnerRef.current;
      if (r.total === 0) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        r.nextStep();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        r.prevStep();
      } else if (e.key === " ") {
        e.preventDefault();
        if (r.status === "running") r.pause();
        else if (r.status === "paused") r.resume();
        else r.nextStep();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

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
      editable: false,
      ambient: settings.ambientFlow,
      pickSourceId: null,
    }),
    [runner.status, runner.activeEdgeIds, runner.sourceNodeIds, runner.targetNodeIds, runner.visitedEdgeIds, runner.visitedNodeIds, runner.runKey, runner.activeDuration, settings.stepDurationMs, settings.ambientFlow],
  );

  const hasSteps = steps.length > 0;
  const auto = !runner.stepMode && (runner.status === "running" || runner.status === "paused");
  const toggleAuto = () => {
    if (runner.stepMode || runner.status === "idle" || runner.status === "done") runner.continueAuto(true);
    else if (runner.status === "running") runner.pause();
    else runner.resume();
  };
  const fullscreen = () => (document.fullscreenElement ? void document.exitFullscreen() : void rootRef.current?.requestFullscreen?.().catch(() => {}));
  const stepNo = Math.min(runner.index + 1, runner.total);
  const btn = "mifc-ghost px-2.5";

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="shrink-0 font-mono text-sm font-extrabold text-accent">{chart.code}</span>
            <span className="min-w-0 truncate text-sm font-extrabold text-ink">{chart.name}</span>
            <span className="hidden sm:inline-flex">
              <TypeBadge type={chart.chartType} />
            </span>
          </div>
          <p className="hidden truncate text-[11px] font-semibold text-ink-soft sm:block">
            FLOW SHOW · v{chart.version}
            {chart.lineName ? ` · LINE: ${chart.lineName}` : ""}
            {chart.partNo ? ` · PART NO: ${chart.partNo}` : ""}
          </p>
        </div>
        {hasSteps && (
          <>
            <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-extrabold text-white" aria-live="polite">
              {runner.stepMode ? `STEP ${stepNo} / ${runner.total}` : runner.status === "done" ? `ครบ ${runner.total} ขั้นตอน` : `LIVE FLOW · ${stepNo} / ${runner.total}`}
            </span>
            <button type="button" onClick={toggleAuto} className={btn} title="AUTO (วนลูป)">
              {auto && runner.status === "running" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span className="hidden md:inline">AUTO</span>
            </button>
            <button type="button" onClick={runner.startStep} className={btn} title="STEP (ทีละขั้น)">
              <StepForward className="h-4 w-4" />
              <span className="hidden md:inline">STEP</span>
            </button>
            <button type="button" onClick={runner.prevStep} disabled={runner.stepMode && runner.index <= 0} className={btn} title="PREV (←)" aria-label="PREV">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={runner.nextStep} className={btn} title="NEXT (→)" aria-label="NEXT">
              <ChevronRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => (runner.stepMode ? runner.startStep() : runner.start(true))} className={btn} title="RESTART" aria-label="RESTART">
              <RotateCcw className="h-4 w-4" />
            </button>
          </>
        )}
        <button type="button" onClick={() => setLeadTime((v) => !v)} className={`${btn} ${leadTime ? "border-accent text-accent" : ""}`} title="LEAD TIME">
          <Table2 className="h-4 w-4" />
          <span className="hidden lg:inline">LEAD TIME</span>
        </button>
        <button type="button" onClick={fullscreen} className={btn} title="FULLSCREEN" aria-label="FULLSCREEN">
          <Maximize className="h-4 w-4" />
        </button>
        <button type="button" onClick={onClose} className="btn bg-primary px-3" title="ปิด (ESC)" aria-label="ปิด">
          <X className="h-4 w-4" />
        </button>
      </div>
      {!hasSteps && <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">ยังไม่ได้กำหนดลำดับการไหล (Action) จึงแสดงได้เฉพาะแผนผัง</div>}
      <div ref={wrapRef} className="relative min-h-0 flex-1 bg-[#fbfbfc]">
        <RunContext.Provider value={runState}>
          <ReactFlow<MifcNode, MifcEdge>
            nodes={nodes}
            onNodesChange={(c) => setNodes((n) => applyNodeChanges(c, n))}
            edges={edges}
            connectionMode={ConnectionMode.Loose}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            edgesReconnectable={false}
            deleteKeyCode={null}
            minZoom={0.05}
            maxZoom={3}
            fitView
            fitViewOptions={FIT}
            proOptions={{ hideAttribution: true }}
            className="mifc-viewonly"
          >
            {settings.showGrid && <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color="#cfd3da" />}
          </ReactFlow>
        </RunContext.Provider>
        {leadTime && <LeadTimePanel nodes={nodes} minutesPerDay={settings.minutesPerDay} onClose={() => setLeadTime(false)} />}
      </div>
    </>
  );
}
