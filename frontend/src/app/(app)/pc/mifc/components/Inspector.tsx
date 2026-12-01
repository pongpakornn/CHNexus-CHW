"use client";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  Bold,
  BringToFront,
  Copy,
  Italic,
  Link2,
  Plus,
  SendToBack,
  Trash2,
  Unlink2,
  X,
} from "lucide-react";
import clsx from "clsx";
import { SymbolPreview } from "../lib/symbols";
import { useTools } from "./ToolsContext";
import { useMemo, useState } from "react";
import { resolveToken, TokenIcon, TOKENS } from "../lib/tokens";
import type {
  DataField,
  FlowSettings,
  LeadTimeData,
  MifcEdge,
  MifcEdgeData,
  MifcNode,
  MifcNodeData,
  PathStyle,
  StrokeStyle,
} from "../lib/types";
import { EdgeKindPreview } from "./Palette";

const SWATCHES = ["#111827", "#2563eb", "#1d4ed8", "#dc2626", "#16a34a", "#ca8a04", "#7c3aed", "#0891b2", "#ea580c", "#ff4fd8", "#64748b"];
const FILLS = ["#ffffff", "transparent", "#fde68a", "#fef3c7", "#dbeafe", "#e0f2fe", "#dcfce7", "#fce7f3", "#ede9fe", "#c7d2fe", "#fee2e2", "#f1f5f9"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-gray-100 px-4 py-3">
      <p className="mb-2 text-[11px] font-bold tracking-wider text-gray-500 uppercase">{title}</p>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function ColorPicker({ value, onChange, palette = SWATCHES }: { value: string; onChange: (c: string) => void; palette?: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {palette.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          title={c === "transparent" ? "โปร่งใส" : c}
          className={clsx(
            "h-6 w-6 rounded-full border border-black/10 ring-offset-1 transition",
            value === c ? "ring-2 ring-gray-900" : "hover:scale-110",
            c === "transparent" && "bg-[linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%),linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%)] bg-[length:8px_8px] bg-[position:0_0,4px_4px]",
          )}
          style={c === "transparent" ? undefined : { background: c }}
          aria-label={c}
        />
      ))}
      <input
        type="color"
        value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-9 cursor-pointer rounded border border-gray-300"
        title="เลือกสีเอง"
      />
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: React.ReactNode; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          title={o.title}
          onClick={() => onChange(o.v)}
          className={clsx("rounded-md px-2 py-1 text-xs font-semibold transition", value === o.v ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// any symbol (built-in + custom MIFC TOOLS) as the runner: grouped by category, searchable
function SymbolTokenPicker({ value, onPick }: { value?: string; onPick: (key: string) => void }) {
  const { symbols, categories } = useTools();
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const k = q.trim().toLowerCase();
    return categories
      .map((c) => ({ c, items: symbols.filter((s) => s.category === c.key && (!k || `${s.name} ${s.nameTh} ${s.key} ${s.keywords ?? ""}`.toLowerCase().includes(k))) }))
      .filter((g) => g.items.length > 0);
  }, [symbols, categories, q]);
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-extrabold uppercase text-ink-soft">SYMBOL AS RUNNER</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาสัญลักษณ์" className="input py-1.5 text-xs" />
      <div className="thin-scroll max-h-56 space-y-2 overflow-y-auto pr-1">
        {groups.length === 0 && <p className="py-3 text-center text-xs text-gray-500">ไม่พบสัญลักษณ์</p>}
        {groups.map(({ c, items }) => (
          <div key={c.key}>
            <p className="pb-1 text-[10px] font-bold uppercase text-gray-500">{c.nameTh}</p>
            <div className="grid grid-cols-5 gap-1">
              {items.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  title={`${s.name} — ${s.nameTh}`}
                  onClick={() => onPick(s.key)}
                  className={clsx("flex h-10 items-center justify-center rounded-lg border transition", value === s.key ? "border-accent bg-accent/10" : "border-gray-200 hover:bg-gray-50")}
                >
                  <SymbolPreview def={s} size={28} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const numOrUndef = (v: string) => (v === "" ? undefined : Number.isFinite(Number(v)) ? Number(v) : undefined);

export function NodeInspector({
  node,
  editable,
  onChange,
  onResize,
  onDelete,
  onDuplicate,
  onLayer,
}: {
  node: MifcNode;
  editable: boolean;
  onChange: (patch: Partial<MifcNodeData>) => void;
  onResize: (w: number, h: number) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onLayer: (dir: "front" | "back") => void;
}) {
  const def = useTools().symbol(node.data.symbol);
  const d = node.data;
  const fields = d.fields ?? [];
  const setField = (i: number, patch: Partial<DataField>) => onChange({ fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const lt = d.leadTime ?? {};
  const setLT = (patch: Partial<LeadTimeData>) => onChange({ leadTime: { ...lt, ...patch } });
  const inLeadTime = typeof d.includeInLeadTime === "boolean" ? d.includeInLeadTime : def.kind === "process";
  const w = Math.round(node.width ?? node.measured?.width ?? def.width);
  const h = Math.round(node.height ?? node.measured?.height ?? def.height);
  const styled = def.kind === "shape" || def.kind === "text";
  const multiline = def.kind === "text" || def.kind === "shape";

  return (
    <fieldset disabled={!editable} className="min-w-0">
      <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-50 ring-1 ring-gray-200">
          <SymbolPreview def={def} size={34} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-gray-900">{def.name}</p>
          <p className="truncate text-xs text-gray-500">{def.nameTh} · ดับเบิลคลิกที่ภาพเพื่อแก้ข้อความ</p>
        </div>
      </div>

      <Section title="ข้อความ">
        <div>
          <label className="label">{def.kind === "process-line" ? "หัวข้อ (เช่น Zone J)" : "ชื่อ / Label"}</label>
          {multiline ? (
            <textarea className="input min-h-16" value={d.label} onChange={(e) => onChange({ label: e.target.value })} />
          ) : (
            <input className="input" value={d.label} onChange={(e) => onChange({ label: e.target.value })} />
          )}
        </div>
        {!styled && (
          <div>
            <label className="label">ข้อความรอง / จำนวน (แสดงสีน้ำเงิน)</label>
            <input className="input" value={d.subLabel ?? ""} placeholder="เช่น 7800 Pcs, 1 SHIFT" onChange={(e) => onChange({ subLabel: e.target.value })} />
          </div>
        )}
        {def.kind === "process-line" && (
          <div>
            <label className="label">สถานี (1 บรรทัด = 1 ช่อง)</label>
            <textarea
              className="input min-h-24 font-mono text-xs"
              value={(d.stations ?? []).join("\n")}
              onChange={(e) => onChange({ stations: e.target.value.split("\n") })}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Seg
            value={(d.align ?? "center") as "left" | "center" | "right"}
            onChange={(v) => onChange({ align: v })}
            options={[
              { v: "left", label: <AlignLeft className="h-3.5 w-3.5" />, title: "ชิดซ้าย" },
              { v: "center", label: <AlignCenter className="h-3.5 w-3.5" />, title: "กึ่งกลาง" },
              { v: "right", label: <AlignRight className="h-3.5 w-3.5" />, title: "ชิดขวา" },
            ]}
          />
          <button type="button" onClick={() => onChange({ bold: d.bold === false })} className={clsx("rounded-lg border px-2 py-1.5", d.bold !== false ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 text-gray-600")} title="ตัวหนา">
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onChange({ italic: !d.italic })} className={clsx("rounded-lg border px-2 py-1.5", d.italic ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 text-gray-600")} title="ตัวเอียง">
            <Italic className="h-3.5 w-3.5" />
          </button>
        </div>
        <div>
          <label className="label">ขนาดตัวอักษร (px)</label>
          <div className="flex items-center gap-1.5">
            <button type="button" className="mifc-ghost px-2.5 py-1" aria-label="เล็กลง" onClick={() => onChange({ fontSize: Math.max(8, (d.fontSize ?? 12) - 1) })}>
              −
            </button>
            <input
              type="number"
              min={8}
              max={48}
              className="input w-20 px-2 py-1.5 text-center text-xs"
              placeholder="AUTO"
              value={d.fontSize ?? ""}
              onChange={(e) => onChange({ fontSize: e.target.value === "" ? undefined : Math.min(48, Math.max(8, Number(e.target.value) || 12)) })}
            />
            <button type="button" className="mifc-ghost px-2.5 py-1" aria-label="ใหญ่ขึ้น" onClick={() => onChange({ fontSize: Math.min(48, (d.fontSize ?? 12) + 1) })}>
              +
            </button>
            {d.fontSize !== undefined && (
              <button type="button" className="text-[11px] font-bold text-accent underline" onClick={() => onChange({ fontSize: undefined })}>
                AUTO
              </button>
            )}
          </div>
        </div>
        <div>
          <label className="label">สีตัวอักษร</label>
          <ColorPicker value={d.textColor ?? "#111827"} onChange={(c) => onChange({ textColor: c })} />
        </div>
      </Section>

      {styled ? (
        <Section title="รูปแบบ (พื้น / ขอบ)">
          <div>
            <label className="label">สีพื้น</label>
            <ColorPicker value={d.fill ?? "#ffffff"} onChange={(c) => onChange({ fill: c })} palette={FILLS} />
          </div>
          <div>
            <label className="label">สีขอบ / เส้น</label>
            <ColorPicker value={d.stroke ?? "#111827"} onChange={(c) => onChange({ stroke: c })} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Seg
              value={(d.strokeStyle ?? "solid") as StrokeStyle}
              onChange={(v) => onChange({ strokeStyle: v })}
              options={[
                { v: "solid", label: "━━", title: "เส้นทึบ" },
                { v: "dashed", label: "╍╍", title: "เส้นประ" },
                { v: "dotted", label: "┈┈", title: "จุด" },
              ]}
            />
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
              หนา
              <input type="number" min={0} max={12} step={0.5} className="input w-16 px-2 py-1 text-xs" value={d.strokeWidth ?? (def.kind === "text" ? 0 : 2)} onChange={(e) => onChange({ strokeWidth: Math.max(0, Number(e.target.value) || 0) })} />
            </label>
          </div>
        </Section>
      ) : (
        <Section title="สีสัญลักษณ์">
          <ColorPicker value={d.color ?? def.color} onChange={(c) => onChange({ color: c })} />
        </Section>
      )}

      {!styled && def.kind !== "area" && def.kind !== "process-line" && (
        <Section title="ข้อมูล (Data Box)">
          {fields.map((f, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input className="input min-w-0 flex-1 px-2 py-1.5 text-xs" placeholder="หัวข้อ เช่น C/T" value={f.key} onChange={(e) => setField(i, { key: e.target.value })} />
              <input className="input min-w-0 flex-1 px-2 py-1.5 text-xs" placeholder="ค่า" value={f.value} onChange={(e) => setField(i, { value: e.target.value })} />
              <button type="button" onClick={() => onChange({ fields: fields.filter((_, j) => j !== i) })} className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="ลบแถว">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => onChange({ fields: [...fields, { key: "", value: "" }] })} className="flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
            <Plus className="h-3.5 w-3.5" /> เพิ่มแถวข้อมูล
          </button>
        </Section>
      )}

      {(!styled || def.key === "process-box") && def.kind !== "area" && (
        <Section title="Lead Time (นาที)">
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
            <input type="checkbox" checked={inLeadTime} onChange={(e) => onChange({ includeInLeadTime: e.target.checked })} className="h-4 w-4 accent-accent" />
            นับรวมในตาราง Lead Time
          </label>
          {inLeadTime && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Shift</label>
                <input className="input px-2 py-1.5 text-xs" value={lt.shift ?? ""} placeholder="1 SHIFT" onChange={(e) => setLT({ shift: e.target.value })} />
              </div>
              <div>
                <label className="label">Working time</label>
                <input className="input px-2 py-1.5 text-xs" value={lt.workingTimeText ?? ""} placeholder="08.00-17.00" onChange={(e) => setLT({ workingTimeText: e.target.value })} />
              </div>
              <div>
                <label className="label">Information LT</label>
                <input type="number" min={0} className="input px-2 py-1.5 text-xs" value={lt.infoLT ?? ""} onChange={(e) => setLT({ infoLT: numOrUndef(e.target.value) })} />
              </div>
              <div>
                <label className="label">Process LT</label>
                <input type="number" min={0} className="input px-2 py-1.5 text-xs" value={lt.processLT ?? ""} onChange={(e) => setLT({ processLT: numOrUndef(e.target.value) })} />
              </div>
              <div className="col-span-2">
                <label className="label">Stock LT</label>
                <input type="number" min={0} className="input px-2 py-1.5 text-xs" value={lt.stockLT ?? ""} onChange={(e) => setLT({ stockLT: numOrUndef(e.target.value) })} />
              </div>
            </div>
          )}
        </Section>
      )}

      <Section title="ขนาด / ชั้น">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">กว้าง (px)</label>
            <input type="number" min={8} className="input px-2 py-1.5 text-xs" value={w} onChange={(e) => onResize(Math.max(8, Number(e.target.value) || 8), h)} />
          </div>
          <div>
            <label className="label">สูง (px)</label>
            <input type="number" min={8} className="input px-2 py-1.5 text-xs" value={h} onChange={(e) => onResize(w, Math.max(8, Number(e.target.value) || 8))} />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => onLayer("front")} className="mifc-ghost flex-1 px-2 py-1.5 text-xs"><BringToFront className="h-3.5 w-3.5" /> ไว้ด้านหน้า</button>
          <button type="button" onClick={() => onLayer("back")} className="mifc-ghost flex-1 px-2 py-1.5 text-xs"><SendToBack className="h-3.5 w-3.5" /> ไว้ด้านหลัง</button>
        </div>
      </Section>

      {editable && (
        <div className="flex gap-2 px-4 py-3">
          <button type="button" onClick={onDuplicate} className="mifc-ghost flex-1 px-2 text-xs"><Copy className="h-3.5 w-3.5" /> ทำสำเนา</button>
          <button type="button" onClick={onDelete} className="btn-danger flex-1 px-2 text-xs"><Trash2 className="h-3.5 w-3.5" /> ลบ</button>
        </div>
      )}
    </fieldset>
  );
}

export function EdgeInspector({
  edge,
  nodes,
  editable,
  runsWithPrevious,
  canRunWithPrevious,
  defaultDurationMs,
  onChange,
  onToggleSequence,
  onRunWithPrevious,
  onReverse,
  onDelete,
}: {
  edge: MifcEdge;
  nodes: MifcNode[];
  editable: boolean;
  runsWithPrevious: boolean;
  canRunWithPrevious: boolean;
  defaultDurationMs: number;
  onChange: (patch: Partial<MifcEdgeData>) => void;
  onToggleSequence: (include: boolean) => void;
  onRunWithPrevious: (together: boolean) => void;
  onReverse: () => void;
  onDelete: () => void;
}) {
  const d = edge.data!;
  const tools = useTools();
  const def = tools.edge(d.kind);
  const src = nodes.find((n) => n.id === edge.source);
  const tgt = nodes.find((n) => n.id === edge.target);
  const inSeq = typeof d.order === "number" && d.order > 0;
  const autoToken = resolveToken("auto", d.kind);

  return (
    <fieldset disabled={!editable} className="min-w-0">
      <div className="border-b border-gray-100 px-4 py-3">
        <p className="text-sm font-bold text-gray-900">Action: ลูกศร / เส้นเชื่อม</p>
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-gray-50 p-2 text-xs ring-1 ring-gray-200">
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-gray-800 px-1 font-bold text-white">1</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{src?.data.label || "?"}</span>
          <span className="text-gray-400">→</span>
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1 font-bold text-white">2</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{tgt?.data.label || "?"}</span>
        </div>
      </div>

      <Section title="ลำดับการวิ่ง (Run)">
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
          <input type="checkbox" checked={inSeq} onChange={(e) => onToggleSequence(e.target.checked)} className="h-4 w-4 accent-accent" />
          อยู่ในลำดับการวิ่ง
        </label>
        {inSeq && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">ขั้นตอนที่</label>
                <input type="number" min={1} className="input px-2 py-1.5 text-xs" value={d.order ?? ""} onChange={(e) => onChange({ order: Math.max(1, Number(e.target.value) || 1) })} />
              </div>
              <div>
                <label className="label">เวลาวิ่ง (วินาที)</label>
                <input
                  type="number"
                  min={0.4}
                  step={0.1}
                  className="input px-2 py-1.5 text-xs"
                  placeholder={(defaultDurationMs / 1000).toFixed(1)}
                  value={d.durationMs ? d.durationMs / 1000 : ""}
                  onChange={(e) => onChange({ durationMs: e.target.value === "" ? undefined : Math.max(400, Number(e.target.value) * 1000) })}
                />
              </div>
            </div>
            <button
              type="button"
              disabled={!canRunWithPrevious && !runsWithPrevious}
              onClick={() => onRunWithPrevious(!runsWithPrevious)}
              className={clsx("mifc-ghost w-full py-1.5 text-xs", runsWithPrevious && "border-sky-400 bg-sky-50 text-sky-800")}
            >
              {runsWithPrevious ? <Unlink2 className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              {runsWithPrevious ? "แยกเป็นขั้นตอนของตัวเอง" : "วิ่งพร้อมกับขั้นตอนก่อนหน้า"}
            </button>
          </>
        )}
      </Section>

      <Section title="ตัววิ่งตามเส้น (Token)">
        <div className="grid grid-cols-4 gap-1.5">
          {TOKENS.map((t) => (
            <button
              type="button"
              key={t.kind}
              title={t.nameTh}
              onClick={() => onChange({ token: t.kind, tokenSymbol: undefined })}
              className={clsx(
                "flex flex-col items-center gap-0.5 rounded-lg border p-1 text-[9.5px] leading-tight font-semibold transition",
                !d.tokenSymbol && (d.token ?? "auto") === t.kind ? "border-accent bg-accent/10 text-accent" : "border-gray-200 text-gray-600 hover:bg-gray-50",
              )}
            >
              {(() => {
                const k = t.kind === "auto" ? autoToken : t.kind;
                const pic = tools.tokenImage(k);
                return pic ? <SymbolPreview def={pic} size={26} /> : <TokenIcon token={k} size={26} />;
              })()}
              <span className="line-clamp-2 text-center">{t.kind === "auto" ? "อัตโนมัติ" : t.nameTh}</span>
            </button>
          ))}
        </div>
        <div>
          <label className="label">ขนาดตัววิ่ง: {d.tokenSize ?? 40}px</label>
          <input type="range" min={24} max={120} step={2} value={d.tokenSize ?? 40} onChange={(e) => onChange({ tokenSize: Number(e.target.value) })} className="w-full accent-accent" />
        </div>
        <SymbolTokenPicker value={d.tokenSymbol} onPick={(key) => onChange({ tokenSymbol: key })} />
      </Section>

      <Section title="ประเภทเส้น">
        <div className="grid grid-cols-1 gap-1">
          {tools.edgeKinds.map((k) => (
            <button
              type="button"
              key={k.kind}
              onClick={() => onChange({ kind: k.kind, pathStyle: k.path, color: undefined, dash: undefined, width: undefined })}
              className={clsx(
                "flex items-center gap-2 rounded-lg border px-2 py-1 text-left text-[11.5px] font-semibold",
                d.kind === k.kind ? "border-accent bg-accent/10 text-accent" : "border-gray-200 text-gray-700 hover:bg-gray-50",
              )}
            >
              <EdgeKindPreview kind={k.kind} />
              {k.nameTh}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">รูปแบบเส้น</label>
            <select className="input px-2 py-1.5 text-xs" value={d.pathStyle ?? def.path} onChange={(e) => onChange({ pathStyle: e.target.value as PathStyle })}>
              <option value="smoothstep">หักมุม</option>
              <option value="bezier">โค้ง</option>
              <option value="straight">ตรง{d.kind === "info-electronic" ? " / ซิกแซก" : ""}</option>
            </select>
          </div>
          <div>
            <label className="label">ลายเส้น</label>
            <select className="input px-2 py-1.5 text-xs" value={d.dash ?? "auto"} onChange={(e) => onChange({ dash: e.target.value as MifcEdgeData["dash"] })}>
              <option value="auto">ตามประเภท</option>
              <option value="solid">ทึบ</option>
              <option value="dashed">ประ</option>
              <option value="dotted">จุด</option>
            </select>
          </div>
          <div>
            <label className="label">หัวลูกศร</label>
            <select className="input px-2 py-1.5 text-xs" value={d.arrows ?? "end"} onChange={(e) => onChange({ arrows: e.target.value as MifcEdgeData["arrows"] })}>
              <option value="end">ปลายทาง →</option>
              <option value="both">สองทาง ↔</option>
              <option value="none">ไม่มี</option>
            </select>
          </div>
          <div>
            <label className="label">ความหนา</label>
            <input type="number" min={1} max={12} step={0.5} className="input px-2 py-1.5 text-xs" value={d.width ?? def.width} onChange={(e) => onChange({ width: Math.max(1, Number(e.target.value) || def.width) })} />
          </div>
        </div>
        <div>
          <label className="label">ข้อความบนเส้น</label>
          <input className="input py-1.5 text-xs" value={d.label ?? ""} placeholder="เช่น Daily order, 2 times/day" onChange={(e) => onChange({ label: e.target.value })} />
        </div>
        <div>
          <label className="label">สีเส้น</label>
          <ColorPicker value={d.color ?? def.color} onChange={(c) => onChange({ color: c })} />
        </div>
      </Section>

      {editable && (
        <div className="flex gap-2 px-4 py-3">
          <button type="button" onClick={onReverse} className="mifc-ghost flex-1 px-2 text-xs"><ArrowLeftRight className="h-3.5 w-3.5" /> กลับทิศ</button>
          <button type="button" onClick={onDelete} className="btn-danger flex-1 px-2 text-xs"><Trash2 className="h-3.5 w-3.5" /> ลบเส้น</button>
        </div>
      )}
    </fieldset>
  );
}

export function SettingsInspector({
  settings,
  editable,
  onChange,
  onLoadTemplate,
}: {
  settings: FlowSettings;
  editable: boolean;
  onChange: (patch: Partial<FlowSettings>) => void;
  onLoadTemplate?: () => void;
}) {
  return (
    <fieldset disabled={!editable}>
      <div className="border-b border-gray-100 px-4 py-3">
        <p className="text-sm font-bold text-gray-900">ตั้งค่า Flow</p>
        <p className="text-xs text-gray-500">คลิกสัญลักษณ์หรือลูกศรเพื่อแก้ไขคุณสมบัติ</p>
      </div>
      <Section title="การเคลื่อนไหว (Run)">
        <div>
          <label className="label">ความเร็ว: {(settings.stepDurationMs / 1000).toFixed(1)} วินาที / ขั้นตอน</label>
          <input type="range" min={600} max={6000} step={100} value={settings.stepDurationMs} onChange={(e) => onChange({ stepDurationMs: Number(e.target.value) })} className="w-full accent-accent" />
        </div>
        <div>
          <label className="label">พักก่อนวนรอบใหม่: {(settings.loopDelayMs / 1000).toFixed(1)} วินาที</label>
          <input type="range" min={0} max={6000} step={200} value={settings.loopDelayMs} onChange={(e) => onChange({ loopDelayMs: Number(e.target.value) })} className="w-full accent-accent" />
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
          <input type="checkbox" checked={settings.ambientFlow} onChange={(e) => onChange({ ambientFlow: e.target.checked })} className="h-4 w-4 accent-accent" />
          แสดงจุดไหลบนทุกเส้นในโหมดแสดงผล
        </label>
      </Section>
      <Section title="Lead Time / Canvas">
        <div>
          <label className="label">นาทีทำงานต่อวัน (ใช้คำนวณ Lead Time เป็นวัน)</label>
          <input type="number" min={1} className="input py-1.5 text-xs" value={settings.minutesPerDay} onChange={(e) => onChange({ minutesPerDay: Math.max(1, Number(e.target.value) || 450) })} />
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
          <input type="checkbox" checked={settings.showGrid} onChange={(e) => onChange({ showGrid: e.target.checked })} className="h-4 w-4 accent-accent" />
          แสดงตาราง (Grid) และจัดให้ตรงตาราง
        </label>
      </Section>
      {onLoadTemplate && editable && (
        <Section title="ตัวอย่าง">
          <button type="button" onClick={onLoadTemplate} className="mifc-ghost w-full py-1.5 text-xs">
            โหลดตัวอย่าง MIFC (Back Plate) มาแก้ไข
          </button>
        </Section>
      )}
    </fieldset>
  );
}
