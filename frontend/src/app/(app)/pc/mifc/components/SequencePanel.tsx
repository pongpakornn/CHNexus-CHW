"use client";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CircleCheck,
  Info,
  Link2,
  ListOrdered,
  MinusCircle,
  MousePointerClick,
  Play,
  StepForward,
  Unlink2,
  Plus,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import { useTools } from "./ToolsContext";
import { getSequence, getStepGroups, type FlowIssue } from "../lib/sequence";
import { resolveToken, TokenIcon } from "../lib/tokens";
import { SymbolPreview } from "../lib/symbols";
import type { EdgeKind, MifcEdge, MifcNode } from "../lib/types";

export function SequencePanel({
  nodes,
  edges,
  issues,
  editable,
  activeEdgeIds,
  edgeKind,
  pickStage,
  onSelectEdge,
  onMove,
  onToggle,
  onRunWithPrevious,
  onAutoNumber,
  onAddStep,
  onStartPick,
  onCancelPick,
  onTestRun,
  onStepRun,
  onPlayStep,
  canPlay,
}: {
  nodes: MifcNode[];
  edges: MifcEdge[];
  issues: FlowIssue[];
  editable: boolean;
  activeEdgeIds: Set<string>;
  edgeKind: EdgeKind;
  pickStage: 0 | 1 | 2;
  onSelectEdge: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onToggle: (id: string, include: boolean) => void;
  onRunWithPrevious: (id: string, together: boolean) => void;
  onAutoNumber: () => void;
  onAddStep: (from: string, to: string, kind: EdgeKind) => void;
  onStartPick: () => void;
  onCancelPick: () => void;
  onTestRun: () => void;
  onStepRun: () => void;
  onPlayStep: (groupIndex: number) => void;
  canPlay: boolean;
}) {
  const tools = useTools();
  const seq = getSequence(edges);
  const groups = getStepGroups(edges);
  const listRef = useRef<HTMLOListElement>(null);
  const activeKey = [...activeEdgeIds].join(",");
  // keep the current step visible while stepping through a long flow
  useEffect(() => {
    if (!activeKey) return;
    const el = listRef.current?.querySelector<HTMLElement>("[data-current='true']");
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeKey]);
  const others = edges.filter((e) => !seq.includes(e));
  const label = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? n.data.label || tools.symbol(n.data.symbol).name : "?";
  };
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState<EdgeKind>(edgeKind);
  const sortedNodes = [...nodes].sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y);

  return (
    <div className="min-w-0">
      {editable && (
        <div className="space-y-2 border-b border-gray-100 px-4 py-3">
          <p className="text-[11px] font-bold tracking-wider text-gray-500 uppercase">เพิ่มขั้นตอน: จุดที่ 1 → จุดที่ 2</p>
          {pickStage > 0 ? (
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-800">
              <p className="font-bold">
                {pickStage === 1 ? "① คลิกสัญลักษณ์ต้นทาง (จุดที่ 1) บน Canvas" : "② คลิกสัญลักษณ์ปลายทาง (จุดที่ 2) บน Canvas"}
              </p>
              <button onClick={onCancelPick} className="mt-1.5 font-semibold text-sky-700 underline">ยกเลิก</button>
            </div>
          ) : (
            <button onClick={onStartPick} className="btn-dark w-full py-1.5 text-xs">
              <MousePointerClick className="h-3.5 w-3.5" /> เลือกจุดจาก Canvas
            </button>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <select value={from} onChange={(e) => setFrom(e.target.value)} className="input px-2 py-1.5 text-xs">
              <option value="">จุดที่ 1…</option>
              {sortedNodes.map((n) => (
                <option key={n.id} value={n.id}>{n.data.label || tools.symbol(n.data.symbol).name}</option>
              ))}
            </select>
            <select value={to} onChange={(e) => setTo(e.target.value)} className="input px-2 py-1.5 text-xs">
              <option value="">จุดที่ 2…</option>
              {sortedNodes.filter((n) => n.id !== from).map((n) => (
                <option key={n.id} value={n.id}>{n.data.label || tools.symbol(n.data.symbol).name}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-1.5">
            <select value={kind} onChange={(e) => setKind(e.target.value as EdgeKind)} className="input min-w-0 flex-1 px-2 py-1.5 text-xs">
              {tools.edgeKinds.map((k) => (
                <option key={k.kind} value={k.kind}>{k.nameTh}</option>
              ))}
            </select>
            <button
              disabled={!from || !to || from === to}
              onClick={() => {
                onAddStep(from, to, kind);
                setFrom(to);
                setTo("");
              }}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> เพิ่ม
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-gray-500 uppercase">
          <ListOrdered className="h-3.5 w-3.5" /> ลำดับ Flow ({groups.length} ขั้น)
        </p>
        {editable && edges.length > 0 && (
          <button onClick={onAutoNumber} className="flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline" title="เรียงลำดับตามทิศทางลูกศรอัตโนมัติ">
            <Wand2 className="h-3.5 w-3.5" /> เรียงอัตโนมัติ
          </button>
        )}
      </div>

      <ol ref={listRef} className="space-y-1.5 px-3 pb-2">
        {seq.length === 0 && (
          <li className="rounded-lg border border-dashed border-gray-300 px-3 py-4 text-center text-xs text-gray-500">
            ยังไม่มีลำดับ — ลากลูกศรเชื่อมสัญลักษณ์ หรือใช้ &quot;เพิ่มขั้นตอน&quot;
          </li>
        )}
        {groups.map((g, gi) => (
          <li key={g[0].id} className={clsx(g.length > 1 && "rounded-xl border border-sky-200 bg-sky-50/50 p-1")}>
            {g.length > 1 && <p className="px-1.5 pb-1 text-[10px] font-bold text-sky-700">ขั้นที่ {g[0].data?.order} · วิ่งพร้อมกัน {g.length} เส้น</p>}
            <ul className="space-y-1">
              {g.map((e) => {
                const def = tools.edge(e.data?.kind);
                const isActive = activeEdgeIds.has(e.id);
                const idx = seq.indexOf(e);
                return (
                  <li
                    key={e.id}
                    data-current={isActive ? "true" : undefined}
                    onClick={() => onSelectEdge(e.id)}
                    className={clsx(
                      "group flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-2 py-1.5 text-xs transition",
                      isActive ? "border-accent bg-accent/10 shadow-sm" : "border-gray-200 hover:bg-gray-50",
                    )}
                  >
                    <span className={clsx("flex h-6 min-w-6 items-center justify-center rounded-full text-[11px] font-extrabold text-white transition", isActive ? "scale-110 bg-accent" : "bg-gray-800")}>
                      {e.data?.order}
                    </span>
                    {(() => { const img = e.data?.tokenSymbol ? tools.symbol(e.data.tokenSymbol) : tools.tokenImage(resolveToken(e.data?.token, e.data?.kind)); return img ? <SymbolPreview def={img} size={22} /> : <TokenIcon token={resolveToken(e.data?.token, e.data?.kind)} size={22} />; })()}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-gray-800">
                        {label(e.source)} <span className="text-gray-400">→</span> {label(e.target)}
                      </span>
                      <span className="flex items-center gap-1 text-[10px] text-gray-500">
                        <span className="inline-block h-1.5 w-3 rounded-full" style={{ background: e.data?.color || def.color }} />
                        {def.nameTh}
                        {e.data?.label ? ` · ${e.data.label}` : ""}
                      </span>
                    </span>
                    {canPlay && (
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onPlayStep(gi);
                        }}
                        className="rounded-full p-1 text-emerald-600 transition hover:bg-emerald-50"
                        title={`เล่นเฉพาะขั้นที่ ${e.data?.order}`}
                        aria-label={`เล่นขั้นที่ ${e.data?.order}`}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                    )}
                    {editable && (
                      <span className="flex items-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100" onClick={(ev) => ev.stopPropagation()}>
                        {g.length > 1 ? (
                          <button onClick={() => onRunWithPrevious(e.id, false)} className="rounded p-0.5 text-sky-600 hover:bg-sky-100" title="แยกเป็นขั้นตอนของตัวเอง">
                            <Unlink2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          gi > 0 && (
                            <button onClick={() => onRunWithPrevious(e.id, true)} className="rounded p-0.5 text-gray-500 hover:bg-sky-100 hover:text-sky-700" title="วิ่งพร้อมกับขั้นก่อนหน้า">
                              <Link2 className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                        <button disabled={idx === 0} onClick={() => onMove(e.id, -1)} className="rounded p-0.5 text-gray-500 hover:bg-gray-200 disabled:opacity-30" aria-label="ขึ้น">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button disabled={idx === seq.length - 1} onClick={() => onMove(e.id, 1)} className="rounded p-0.5 text-gray-500 hover:bg-gray-200 disabled:opacity-30" aria-label="ลง">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => onToggle(e.id, false)} className="rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="เอาออกจากลำดับ">
                          <MinusCircle className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      {others.length > 0 && (
        <div className="px-3 pb-2">
          <p className="px-1 pb-1 text-[10.5px] font-semibold text-gray-500">เส้นที่ไม่อยู่ในลำดับ ({others.length})</p>
          <ul className="space-y-1">
            {others.map((e) => (
              <li key={e.id} onClick={() => onSelectEdge(e.id)} className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-gray-300 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50">
                <span className="min-w-0 flex-1 truncate">{label(e.source)} → {label(e.target)}</span>
                {editable && (
                  <button onClick={(ev) => { ev.stopPropagation(); onToggle(e.id, true); }} className="rounded p-0.5 text-accent hover:bg-accent/10" aria-label="เพิ่มเข้าลำดับ">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1.5 border-t border-gray-100 px-4 py-3">
        <p className="text-[11px] font-bold tracking-wider text-gray-500 uppercase">ตรวจสอบ Flow</p>
        {issues.length === 0 ? (
          <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700">
            <CircleCheck className="h-4 w-4" /> Flow ถูกต้อง พร้อม Test Run
          </p>
        ) : (
          issues.map((iss, i) => (
            <p
              key={i}
              onClick={() => iss.refId && onSelectEdge(iss.refId)}
              className={clsx(
                "flex gap-1.5 rounded-lg px-2.5 py-1.5 text-xs",
                iss.refId && "cursor-pointer",
                iss.level === "error" && "bg-red-50 text-red-700",
                iss.level === "warning" && "bg-amber-50 text-amber-800",
                iss.level === "info" && "bg-sky-50 text-sky-800",
              )}
            >
              {iss.level === "error" ? <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" /> : iss.level === "warning" ? <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" /> : <Info className="mt-px h-3.5 w-3.5 shrink-0" />}
              {iss.message}
            </p>
          ))
        )}
        {editable && (
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <button onClick={onTestRun} disabled={seq.length === 0} className="btn-primary py-1.5 text-xs">
              <Play className="h-3.5 w-3.5" /> Test Run ทั้งหมด
            </button>
            <button onClick={onStepRun} disabled={seq.length === 0} className="btn-dark py-1.5 text-xs">
              <StepForward className="h-3.5 w-3.5" /> ทีละขั้น (Step)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
