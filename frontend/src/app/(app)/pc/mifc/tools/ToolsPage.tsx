"use client";

import { useMemo, useRef, useState } from "react";
import { api, upload } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge, Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { SYMBOLS, SYMBOL_CATEGORIES, SymbolPreview, type SymbolDef } from "../lib/symbols";
import { EDGE_KINDS } from "../lib/edges";
import { DASH, applyLine, applySymbol, customLine, customSymbol, lineProps, parseProps, styleOfDash, useMifcTools, type EdgeKindDefX, type LineStyle, type ToolKind, type ToolRow } from "../lib/tools";

// 🧰 MIFC TOOLS: SYMBOLS / FLOW LINES. Built-in change = override row by key · "คืนค่าเดิม" = delete the override · hide = isActive false
type Item = { kind: ToolKind; key: string; builtin: boolean; hidden: boolean; row?: ToolRow; sym?: SymbolDef; line?: EdgeKindDefX };

const MAX_IMG = 2 * 1024 * 1024;
const LINE_GROUPS = [
  { key: "material", label: "MATERIAL FLOW / วัสดุ" },
  { key: "info", label: "INFORMATION FLOW / ข้อมูล" },
];
const STYLE_OPT = [
  { value: "solid", label: "เส้นทึบ" },
  { value: "dashed", label: "เส้นประ" },
  { value: "dotted", label: "เส้นจุด" },
];

function LinePreview({ d, w = 84 }: { d: EdgeKindDefX; w?: number }) {
  const y = 12;
  const arrow = d.arrow !== false;
  return (
    <svg width={w} height={24} aria-hidden className="shrink-0">
      <path d={`M2 ${y} L${w - (arrow ? 10 : 2)} ${y}`} fill="none" stroke={d.color} strokeWidth={Math.min(d.width, 6)} strokeDasharray={d.dash} />
      {arrow && <path d={`M${w - 12} ${y - 6} L${w - 2} ${y} L${w - 12} ${y + 6} Z`} fill={d.color} />}
    </svg>
  );
}

export default function ToolsPage() {
  const { me } = useAuth();
  const canEdit = !!me?.can.pcMifcEdit;
  const canDel = !!me?.can.pcMifcDelete;
  const dlg = useDialogs();
  const toast = useToast();
  const { rows, loading, reload } = useMifcTools();
  const [tab, setTab] = useState<ToolKind>("SYMBOL");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ item?: Item; kind: ToolKind } | null>(null);

  const items = useMemo(() => {
    const out: Item[] = [];
    const rowOf = (kind: ToolKind, key: string) => rows.find((r) => r.kind === kind && r.key === key);
    for (const b of SYMBOLS) {
      const row = rowOf("SYMBOL", b.key);
      out.push({ kind: "SYMBOL", key: b.key, builtin: true, hidden: !!row && !row.isActive, row, sym: applySymbol(b, row) });
    }
    for (const b of EDGE_KINDS) {
      const row = rowOf("LINE", b.kind);
      out.push({ kind: "LINE", key: b.kind, builtin: true, hidden: !!row && !row.isActive, row, line: applyLine(b, row) });
    }
    for (const row of rows) {
      const builtin = row.kind === "SYMBOL" ? SYMBOLS.some((s) => s.key === row.key) : EDGE_KINDS.some((e) => e.kind === row.key);
      if (builtin) continue;
      out.push(row.kind === "SYMBOL" ? { kind: "SYMBOL", key: row.key, builtin: false, hidden: !row.isActive, row, sym: customSymbol(row) } : { kind: "LINE", key: row.key, builtin: false, hidden: !row.isActive, row, line: customLine(row) });
    }
    return out;
  }, [rows]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((i) => {
    if (i.kind !== tab || (i.hidden && !canEdit)) return false;
    const hay = i.sym ? `${i.sym.name} ${i.sym.nameTh} ${i.key} ${i.sym.keywords ?? ""}` : `${i.line!.name} ${i.line!.nameTh} ${i.key}`;
    return words.every((w) => hay.toLowerCase().includes(w));
  });
  const count = (k: ToolKind) => items.filter((i) => i.kind === k && (canEdit || !i.hidden)).length;

  const fail = (e: unknown) => toast.show("ERROR", (e as Error).message, "error");

  // a built-in without an override row gets one first (POST with its key)
  async function ensureRow(i: Item): Promise<ToolRow> {
    if (i.row) return i.row;
    const name = i.sym ? i.sym.nameTh : i.line!.nameTh;
    const category = i.sym ? i.sym.category : i.line!.group;
    return api<ToolRow>("/mifc/tools", { method: "POST", body: { kind: i.kind, key: i.key, name, category } });
  }

  async function toggleHidden(i: Item) {
    const hide = !i.hidden;
    if (hide && !(await dlg.confirm({ title: "ซ่อนรายการ", message: "ซ่อน “" + (i.sym?.nameTh ?? i.line!.nameTh) + "” จากหน้าสร้างแผนผัง? (แผนผังเดิมที่ใช้อยู่ไม่เสีย กดแสดงกลับได้)", ok: "ซ่อน" }))) return;
    try {
      const r = await ensureRow(i);
      await api(`/mifc/tools/${r.id}`, { method: "PUT", body: { name: r.name, category: r.category, props: parseProps(r.props), isActive: !hide, sortNo: r.sortNo } });
      toast.show("Saved", hide ? "ซ่อนแล้ว" : "แสดงแล้ว", "ok");
      reload();
    } catch (e) {
      fail(e);
    }
  }

  async function remove(i: Item) {
    if (!i.row) return;
    const name = i.sym?.nameTh ?? i.line!.nameTh;
    const msg = i.builtin ? `คืนค่าเดิมของ “${name}” (ชื่อ / รูป / ค่าเส้นที่แก้ไว้จะหาย)?` : `ลบ “${name}” ถาวร? (แผนผังที่ใช้รายการนี้อยู่จะแสดงเป็นสัญลักษณ์ทั่วไป)`;
    if (!(await dlg.confirm({ title: i.builtin ? "คืนค่าเดิม" : "ลบรายการ", message: msg, ok: i.builtin ? "คืนค่าเดิม" : "ลบ" }))) return;
    try {
      await api(`/mifc/tools/${i.row.id}`, { method: "DELETE" });
      toast.show("Saved", i.builtin ? "คืนค่าเดิมแล้ว" : "ลบแล้ว", "ok");
      reload();
    } catch (e) {
      fail(e);
    }
  }

  const groups =
    tab === "SYMBOL"
      ? [...SYMBOL_CATEGORIES.map((c) => ({ key: c.key, label: `${c.nameTh} / ${c.name}` })), { key: "_other", label: "อื่น ๆ / Other" }]
      : LINE_GROUPS;
  const groupOf = (i: Item) => (i.sym ? (SYMBOL_CATEGORIES.some((c) => c.key === i.sym!.category) ? i.sym.category : "_other") : i.line!.group);

  return (
    <PageBody>
      <PageHeader
        icon="/icons/DashboardChart.png"
        title="MIFC • เครื่องมือ"
        subtitle="สัญลักษณ์และเส้นเชื่อมที่ใช้ในหน้าสร้างแผนผัง (ลากไปวางบน Canvas)"
        actions={
          canEdit && (
            <button type="button" className="cta-btn is-purple" onClick={() => setEdit({ kind: tab })}>
              + ADD {tab === "SYMBOL" ? "SYMBOL" : "LINE TYPE"}
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-line/60 bg-surface p-1 shadow-sm" role="tablist">
          {(["SYMBOL", "LINE"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`rounded-lg px-4 py-1.5 text-sm font-extrabold tracking-wide transition-colors ${tab === k ? "bg-accent text-white shadow" : "text-ink-soft hover:bg-accent/10"}`}
            >
              {k === "SYMBOL" ? "SYMBOLS" : "FLOW LINES"} <span className="opacity-70">({count(k)})</span>
            </button>
          ))}
        </div>
        <SearchBox value={q} onChange={setQ} placeholder="ค้นหาชื่อ / รหัส เช่น kanban, รถ" className="w-[320px] max-w-full" />
      </div>

      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty />
      ) : (
        groups.map((g) => {
          const list = shown.filter((i) => groupOf(i) === g.key);
          if (!list.length) return null;
          return (
            <Card key={g.key} title={`${g.label} (${list.length})`}>
              <div className={`grid gap-3 p-3 ${tab === "SYMBOL" ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"}`}>
                {list.map((i) => (
                  <div key={`${i.kind}:${i.key}`} className={`flex flex-col gap-2 rounded-xl border border-line/60 p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${i.hidden ? "opacity-50" : ""} ${tab === "SYMBOL" ? "items-center text-center" : ""}`}>
                    <div className={`flex items-center gap-3 ${tab === "SYMBOL" ? "flex-col" : ""}`}>
                      {i.sym ? <SymbolPreview def={i.sym} size={56} /> : <LinePreview d={i.line!} />}
                      <div className="min-w-0">
                        <p className="break-words text-xs font-extrabold text-ink">{i.sym?.nameTh ?? i.line!.nameTh}</p>
                        <p className="break-words text-[11px] text-ink-soft">{i.sym?.name ?? i.line!.name}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {!i.builtin && <Badge color="#2563eb">CUSTOM</Badge>}
                      {i.builtin && i.row && <Badge color="#d97706">EDITED</Badge>}
                      {i.hidden && <Badge color="#71717a">HIDDEN</Badge>}
                    </div>
                    {(canEdit || canDel) && (
                      <div className="mt-auto flex flex-wrap justify-center gap-1.5">
                        {canEdit && (
                          <button type="button" className="cta-btn is-sm is-purple" onClick={() => setEdit({ item: i, kind: i.kind })}>
                            EDIT
                          </button>
                        )}
                        {canEdit && i.builtin && (
                          <button type="button" className="cta-btn is-sm is-gray" onClick={() => toggleHidden(i)}>
                            {i.hidden ? "SHOW" : "HIDE"}
                          </button>
                        )}
                        {canDel && i.row && (
                          <button type="button" className="cta-btn is-sm is-red" onClick={() => remove(i)}>
                            {i.builtin ? "คืนค่าเดิม" : "DELETE"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          );
        })
      )}

      {edit && (
        <ToolForm
          kind={edit.kind}
          item={edit.item}
          ensureRow={ensureRow}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            reload();
          }}
        />
      )}
    </PageBody>
  );
}

function ToolForm({ kind, item, ensureRow, onClose, onDone }: { kind: ToolKind; item?: Item; ensureRow: (i: Item) => Promise<ToolRow>; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const isSym = kind === "SYMBOL";
  const lp = item?.line ? { style: styleOfDash(item.line.dash), width: item.line.width, arrow: item.line.arrow !== false, color: item.line.color, group: item.line.group } : lineProps(undefined);
  const [name, setName] = useState((isSym ? item?.sym?.nameTh : item?.line?.nameTh) ?? "");
  const [cat, setCat] = useState(item?.sym?.category ?? "shape");
  const [group, setGroup] = useState<string>(lp.group ?? "material");
  const [style, setStyle] = useState<LineStyle>(lp.style ?? "solid");
  const [width, setWidth] = useState(String(lp.width ?? 3));
  const [arrow, setArrow] = useState(lp.arrow ?? true);
  const [color, setColor] = useState(lp.color ?? "#111827");
  const [file, setFile] = useState<File | null>(null);
  const [dropImg, setDropImg] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const curImg = dropImg ? null : (preview ?? item?.row?.imageUrl ?? null);
  const hasImg = !!(item?.row?.imageUrl && !dropImg) || !!file;

  function pick(f?: File) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return void toast.show("ERROR", "รองรับเฉพาะไฟล์ PNG / JPG / WEBP", "error");
    if (f.size > MAX_IMG) return void toast.show("ERROR", "ไฟล์ใหญ่เกิน 2 MB", "error");
    setFile(f);
    setDropImg(false);
  }

  const w = Number(width);
  const valid = name.trim().length > 0 && (isSym ? (item ? true : !!file) : w > 0 && w <= 12);

  async function save() {
    setBusy(true);
    try {
      const props = isSym ? {} : { style, width: w, arrow, color, group };
      const category = isSym ? cat : group;
      let row: ToolRow;
      if (!item) {
        row = await api<ToolRow>("/mifc/tools", { method: "POST", body: { kind, name: name.trim(), category, props: isSym ? undefined : props } });
      } else {
        row = await ensureRow(item);
        row = await api<ToolRow>(`/mifc/tools/${row.id}`, { method: "PUT", body: { name: name.trim(), category, props: isSym ? parseProps(row.props) : props, isActive: row.isActive, sortNo: row.sortNo } });
      }
      if (isSym) {
        if (dropImg && !file && row.imageUrl) await api(`/mifc/tools/${row.id}/image`, { method: "DELETE" });
        if (file) await upload(`/mifc/tools/${row.id}/image`, file);
      }
      toast.show("Saved", "บันทึกแล้ว", "ok");
      onDone();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={`${item ? "EDIT" : "+ ADD"} ${isSym ? "SYMBOL" : "LINE TYPE"}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="cta-btn is-purple" disabled={!valid || busy} onClick={save}>
            SAVE
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-extrabold text-ink-soft">NAME</span>
          <input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="ชื่อที่แสดงในแผนผัง" />
        </label>

        {isSym ? (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold text-ink-soft">CATEGORY</span>
              <Select value={cat} onChange={setCat} ariaLabel="CATEGORY" options={SYMBOL_CATEGORIES.map((c) => ({ value: c.key, label: `${c.nameTh} / ${c.name}` }))} />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold text-ink-soft">IMAGE (PNG / JPG / WEBP ≤ 2 MB)</span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="grid size-20 place-items-center rounded-xl border border-dashed border-line bg-surface">
                  {curImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={curImg} alt="" className="size-[72px] object-contain" />
                  ) : item?.sym && !dropImg && !item.row?.imageUrl ? (
                    <SymbolPreview def={item.sym} size={64} />
                  ) : (
                    <span className="text-[11px] text-ink-soft">NO IMAGE</span>
                  )}
                </div>
                <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
                <button type="button" className="cta-btn is-sm is-purple" onClick={() => input.current?.click()}>
                  {hasImg ? "CHANGE IMAGE" : "UPLOAD IMAGE"}
                </button>
                {hasImg && (
                  <button type="button" className="cta-btn is-sm is-gray" onClick={() => (setFile(null), setDropImg(true))}>
                    REMOVE IMAGE
                  </button>
                )}
              </div>
              {!item && !file && <span className="text-[11px] text-ink-soft">สัญลักษณ์ใหม่ต้องมีรูป</span>}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold text-ink-soft">GROUP</span>
              <Select value={group} onChange={setGroup} ariaLabel="GROUP" options={LINE_GROUPS.map((g) => ({ value: g.key, label: g.label }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-extrabold text-ink-soft">STYLE</span>
                <Select value={style} onChange={(v) => setStyle(v as LineStyle)} ariaLabel="STYLE" options={STYLE_OPT} />
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-extrabold text-ink-soft">WIDTH (1-12)</span>
                <input className="field" type="number" min={1} max={12} step={0.5} value={width} onChange={(e) => setWidth(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-extrabold text-ink-soft">COLOR</span>
                <input type="color" className="h-10 w-full cursor-pointer rounded-lg border border-line bg-surface p-1" value={color} onChange={(e) => setColor(e.target.value)} />
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm font-bold text-ink">
                <input type="checkbox" checked={arrow} onChange={(e) => setArrow(e.target.checked)} /> ARROW HEAD
              </label>
            </div>
            <div className="rounded-xl border border-line/60 p-3">
              <LinePreview d={{ kind: "material-flow", name: "", nameTh: "", color, width: w || 3, dash: DASH[style], path: "smoothstep", group: "material", arrow }} w={160} />
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
