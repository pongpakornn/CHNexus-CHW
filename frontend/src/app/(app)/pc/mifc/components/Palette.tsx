"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronDown, MousePointerClick, Search } from "lucide-react";
import { SymbolPreview } from "../lib/symbols";
import type { EdgeKind } from "../lib/types";
import { useTools } from "./ToolsContext";

export const DND_MIME = "application/x-mifc-symbol";

export function EdgeKindPreview({ kind, width = 56 }: { kind: EdgeKind; width?: number }) {
  const def = useTools().edge(kind);
  const y = 10;
  const d =
    kind === "info-electronic"
      ? `M2 ${y} L20 ${y} L26 ${y - 6} L32 ${y + 6} L38 ${y} L${width - 10} ${y}`
      : kind === "withdrawal"
        ? `M2 ${y + 6} Q ${width / 2} ${y - 10} ${width - 10} ${y + 4}`
        : `M2 ${y} L${width - 10} ${y}`;
  return (
    <svg width={width} height={20} aria-hidden className="shrink-0">
      <path d={d} fill="none" stroke={def.color} strokeWidth={Math.min(def.width, 5)} strokeDasharray={def.dash} />
      <path d={`M${width - 12} ${y - 6} L${width - 2} ${y} L${width - 12} ${y + 6} Z`} fill={def.color} />
    </svg>
  );
}

export function Palette({
  edgeKind,
  onEdgeKindChange,
  onAdd,
}: {
  edgeKind: EdgeKind;
  onEdgeKindChange: (k: EdgeKind) => void;
  onAdd: (symbolKey: string) => void;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [linesOpen, setLinesOpen] = useState(true);
  const { symbols, edgeKinds, categories } = useTools();

  const groups = useMemo(() => {
    const query = q.trim().toLowerCase();
    return categories.filter((c) => cat === "all" || c.key === cat || !!query)
      .map((c) => ({
        cat: c,
        items: symbols.filter(
          (s) =>
            s.category === c.key &&
            (!query ||
              s.name.toLowerCase().includes(query) ||
              s.nameTh.includes(query) ||
              s.key.includes(query) ||
              (s.keywords ?? "").includes(query)),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [q, cat, categories, symbols]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-gray-200/80 px-3 pt-3 pb-2">
        <button
          onClick={() => setLinesOpen((o) => !o)}
          className="mb-1.5 flex w-full items-center justify-between text-[11px] font-bold tracking-wider text-gray-500 uppercase"
        >
          เส้นเชื่อม (ลูกศร) ที่จะใช้
          <ChevronDown className={clsx("h-3.5 w-3.5 transition-transform", !linesOpen && "-rotate-90")} />
        </button>
        {linesOpen && (
          <div className="grid grid-cols-1 gap-0.5">
            {edgeKinds.map((k) => (
              <button
                key={k.kind}
                onClick={() => onEdgeKindChange(k.kind)}
                className={clsx(
                  "flex items-center gap-2 rounded-lg border px-2 py-1 text-left text-[11.5px] font-semibold transition",
                  edgeKind === k.kind ? "border-accent bg-white text-accent shadow-sm" : "border-transparent text-gray-700 hover:bg-white",
                )}
              >
                <EdgeKindPreview kind={k.kind} />
                <span className="truncate">{k.nameTh}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาสัญลักษณ์ เช่น kanban, รถ" className="input py-1.5 pl-8 text-xs" />
        </div>
        <div className="thin-scroll -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {[{ key: "all", nameTh: "ทั้งหมด" }, ...categories].map((c) => (
            <button
              key={c.key}
              onClick={() => setCat(c.key)}
              className={clsx(
                "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition",
                cat === c.key ? "bg-gray-900 text-white shadow" : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100",
              )}
            >
              {c.nameTh}
            </button>
          ))}
        </div>
        <p className="flex items-center gap-1 text-[10.5px] text-gray-500">
          <MousePointerClick className="h-3 w-3" /> ลากไปวางบน Canvas หรือแตะเพื่อเพิ่ม
        </p>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        {groups.length === 0 && <p className="py-6 text-center text-xs text-gray-500">ไม่พบสัญลักษณ์</p>}
        {groups.map(({ cat: c, items }) => (
          <div key={c.key} className="mb-3">
            <p className="sticky top-0 z-[1] bg-gray-50/95 py-1.5 text-[11px] font-bold tracking-wider text-gray-500 uppercase backdrop-blur">
              {c.nameTh} <span className="font-normal normal-case">({items.length})</span>
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {items.map((s) => (
                <button
                  key={s.key}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DND_MIME, s.key);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => onAdd(s.key)}
                  title={`${s.name} — ${s.nameTh}`}
                  aria-label={s.name}
                  className="group flex cursor-grab flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md active:cursor-grabbing"
                >
                  <span className="flex h-9 items-center justify-center transition-transform group-hover:scale-110">
                    <SymbolPreview def={s} size={36} />
                  </span>
                  <span className="line-clamp-2 text-center text-[9.5px] leading-tight font-semibold text-gray-700">{s.name}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
