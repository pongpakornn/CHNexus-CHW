"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Panel } from "./ui";
import "./bom.css";

// 🧭 BOM FLOW: every routing step as a snake map (left → right, U-turn, right → left ...) + PROCESS DETAIL under the flow
export type FlowNode = {
  key: number;
  seq: number;
  kind: string;
  kindName: string;
  sub: string;
  distanceM: number;
  facts: [string, string][];
  lines: string[];
  kanban: { code: string; name: string } | null;
  flow: { zone: string; point: string }[] | null;
};

export const KIND_GROUP: Record<string, string> = { START: "blue", WITHDRAW: "blue", STORE: "blue", DELIVERY: "blue", PARTB: "purple", PARTA: "purple", SUBCON: "amber", ASSY: "teal", QI: "slate", SHIPPING: "slate" };
export const FALLBACK_KINDS = [
  { code: "WITHDRAW", name: "WITHDRAW" },
  { code: "STORE", name: "STORE" },
  { code: "PARTA", name: "PRODUCTION" },
  { code: "SUBCON", name: "OUTSOURCE" },
  { code: "ASSY", name: "ASSY" },
  { code: "QI", name: "QC / FINAL" },
  { code: "SHIPPING", name: "SHIPPING" },
  { code: "DELIVERY", name: "DELIVERY" },
];
// fixed first node of every routing: the material is issued through the system at FACTORY 3 (not saved)
const START: FlowNode = { key: -1, seq: 0, kind: "START", kindName: "MATERIAL ISSUE", sub: "\u0e40\u0e1a\u0e34\u0e01\u0e1c\u0e48\u0e32\u0e19\u0e23\u0e30\u0e1a\u0e1a · FACTORY 3", distanceM: 0, facts: [["LOCATION", "FACTORY 3"]], lines: [], kanban: null, flow: null };
const grp = (k: string) => KIND_GROUP[k] ?? "none";
const LEGEND: [string, string][] = [["blue", "START / WITHDRAW / STORE / DELIVERY"], ["purple", "PRODUCTION"], ["amber", "OUTSOURCE"], ["teal", "ASSY"], ["slate", "QC / SHIPPING"]];
const COLOR: Record<string, string> = { blue: "#2563eb", purple: "#7c5cc4", amber: "#d97706", teal: "#0d9488", slate: "#64748b" };

const CW = 176; // card
const CH = 72;
const GAP = 64; // between cards in a row
const RG = 40; // between rows
const PAD = 60; // room for the U-turns
const RX = 36;
const fmt = (n: number) => n.toLocaleString("en-US");

const Card = memo(
  function Card({ n, x, y, on, onPick }: { n: FlowNode; x?: number; y?: number; on: boolean; onPick: (k: number) => void }) {
    const flowMode = x === undefined;
    return (
      <button type="button" aria-pressed={on} onClick={() => onPick(n.key)} className={`bf-card bf-${grp(n.kind)} ${on ? "is-on" : ""} ${flowMode ? "is-flow" : ""}`} style={flowMode ? undefined : { left: x, top: y, width: CW, height: CH }}>
        <span className="truncate text-[13px] font-extrabold">
          {n.seq > 0 ? `${n.seq} · ` : ""}{n.kindName || "-"}
        </span>
        <span className="truncate font-mono text-[11px] text-ink-soft">{n.sub || "-"}</span>
        <span className="bf-badge">{n.kind || "STEP"}</span>
      </button>
    );
  },
  (a, b) => a.on === b.on && a.x === b.x && a.y === b.y && a.n.seq === b.n.seq && a.n.kind === b.n.kind && a.n.kindName === b.n.kindName && a.n.sub === b.n.sub,
);

function Detail({ n }: { n: FlowNode }) {
  const [i0, i1, i2, i3] = [0, 1, 2, 3].map((i) => ({ "--i": i }) as React.CSSProperties);
  return (
    <section className={`bf-detail bf-${grp(n.kind)}`} aria-label="PROCESS DETAIL" aria-live="polite">
      <div className="bf-d-item flex flex-wrap items-center gap-2" style={i0}>
        <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">PROCESS DETAIL</span>
        <span className="bf-badge">{n.kind || "STEP"}</span>
        <h4 className="text-base font-extrabold">
          {n.seq > 0 ? `${n.seq} · ` : ""}{n.kindName || "-"}
        </h4>
      </div>
      {n.facts.length > 0 && (
        <dl className="bf-d-item mt-3 grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-4" style={i1}>
          {n.facts.map(([l, v]) => (
            <div key={l} className="min-w-0">
              <dt className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{l}</dt>
              <dd className="break-words text-sm font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {n.lines.length > 0 && (
        <div className="bf-d-item mt-3" style={i2}>
          <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">DETAIL</span>
          <ol className="mt-1 grid gap-1 text-sm">
            {n.lines.map((l, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-mono text-xs font-bold text-ink-soft">{i + 1}.</span>
                <span className="min-w-0 break-words">{l}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {n.kind !== "START" && <div className="bf-d-item mt-3 rounded-xl bg-surface-2 p-3" style={i3}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">KANBAN</span>
          {n.kanban ? (
            <span className="text-sm font-bold">
              <span className="font-mono">{n.kanban.code}</span>
              {n.kanban.name && <span className="text-ink-soft"> · {n.kanban.name}</span>}
            </span>
          ) : (
            <span className="text-xs text-ink-soft">ยังไม่ได้เลือก KANBAN</span>
          )}
        </div>
        {n.kanban && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {n.flow === null ? (
              <span className="text-xs text-ink-soft">กดบันทึกเพื่อดู FLOW ของ Kanban นี้</span>
            ) : n.flow.length === 0 ? (
              <span className="text-xs font-semibold text-danger">Kanban นี้ยังไม่ได้ตั้ง FLOW ที่ Kanban Management</span>
            ) : (
              n.flow.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 text-[11px] font-bold">
                  {i > 0 && <span className="text-ink-soft">→</span>}
                  <span className="rounded-md border border-line bg-surface px-1.5 py-0.5">
                    {f.zone} › {f.point}
                  </span>
                </span>
              ))
            )}
          </div>
        )}
      </div>}
    </section>
  );
}

export function BomFlow({ nodes: steps }: { nodes: FlowNode[] }) {
  const nodes = useMemo(() => (steps.length ? [START, ...steps] : steps), [steps]);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pick = useMemo(() => (k: number) => setSel((o) => (o === k ? null : k)), []);
  const total = nodes.slice(0, -1).reduce((a, n) => a + (n.distanceM || 0), 0); // last step has no next step
  const cur = nodes.find((n) => n.key === sel) ?? null;
  const phone = w > 0 && w < 520;
  const cols = Math.max(1, Math.floor((w - 2 * PAD + GAP) / (CW + GAP)));
  const rows = Math.ceil(nodes.length / cols);
  const pos = (i: number) => {
    const r = Math.floor(i / cols);
    const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    return { x: PAD + c * (CW + GAP), y: r * (CH + RG), r };
  };
  const segs =
    phone || w === 0
      ? []
      : nodes.slice(0, -1).map((n, i) => {
      const a = pos(i);
      const b = pos(i + 1);
      const rightward = a.r % 2 === 0;
      const sy = a.y + CH / 2;
      if (a.r === b.r) {
        const sx = rightward ? a.x + CW : a.x;
        const ex = rightward ? b.x : b.x + CW;
        return { d: `M${sx} ${sy}H${ex}`, lx: (sx + ex) / 2, ly: sy, m: n.distanceM };
      }
      const sx = rightward ? a.x + CW : a.x;
      return { d: `M${sx} ${sy}A${RX} ${(CH + RG) / 2} 0 0 ${rightward ? 1 : 0} ${sx} ${sy + CH + RG}`, lx: sx + (rightward ? RX : -RX), ly: sy + (CH + RG) / 2, m: n.distanceM };
    });

  return (
    <Panel
      title={`PROCESS FLOW • ${steps.length}`}
      actions={
        nodes.length > 0 && (
          <span className="rounded-lg bg-white/15 px-3 py-1 text-[11px] font-extrabold">PATH TOTAL {fmt(total)} M</span>
        )
      }
    >
      <div className="p-3 md:p-4">
        <div ref={box} />
        {nodes.length === 0 ? (
          <p className="py-6 text-center text-ink-soft">ยังไม่มีขั้นตอน จึงยังไม่มีแผนผัง FLOW</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-ink-soft" aria-label="LEGEND">
              {LEGEND.map(([g, l]) => (
                <span key={g} className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: COLOR[g] }} />
                  {l}
                </span>
              ))}
            </div>
            <div className="relative">
              {phone ? (
                <ol>
                  {nodes.map((n, i) => (
                    <li key={n.key}>
                      <Card n={n} on={n.key === sel} onPick={pick} />
                      {n.key === sel && <Detail key={n.key} n={n} />}
                      {i < nodes.length - 1 && (
                        <div className="bf-vline" aria-hidden>
                          {n.distanceM > 0 && <span className="bf-dist">{fmt(n.distanceM)} M</span>}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                w > 0 && (
                  <div className="relative" style={{ height: rows * CH + (rows - 1) * RG }}>
                    <svg className="pointer-events-none absolute inset-0 overflow-visible" width={w} height={rows * CH + (rows - 1) * RG} aria-hidden>
                      <defs>
                        <marker id="bf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                          <path d="M0 1 10 5 0 9z" fill="#8a8695" />
                        </marker>
                      </defs>
                      {segs.map((s, i) => (
                        <path key={i} d={s.d} fill="none" stroke="#a8a3b3" strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" markerEnd="url(#bf-arrow)" />
                      ))}
                    </svg>
                    {segs.map((s, i) => s.m > 0 && <span key={i} className="bf-dist" style={{ left: s.lx, top: s.ly }}>{fmt(s.m)} M</span>)}
                    {nodes.map((n, i) => {
                      const p = pos(i);
                      return <Card key={n.key} n={n} x={p.x} y={p.y} on={n.key === sel} onPick={pick} />;
                    })}
                  </div>
                )
              )}
            </div>
            {!phone && cur && <Detail key={cur.key} n={cur} />}
          </>
        )}
      </div>
    </Panel>
  );
}
