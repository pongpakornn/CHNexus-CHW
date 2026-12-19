"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { MenuSelect } from "@/components/dropdowns/MenuSelect";
import { useToast } from "@/components/notifications/Toasts";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { EASE } from "@/lib/motion";
import { MILESTONES, SYMBOL_LABEL, type StatusSymbol } from "@/lib/npi";
import { NpiSymbol } from "../_kit/NpiSymbol";
import { useSymbols } from "../_kit/npiApi";
import { loadTooling, saveTooling, type HShape, type HSymbol, type Heading } from "./data";

// NPI > TOOLING SETUP (npiAdmin): the PREP grid headings per milestone (group, label, RESULT cell, head colour, active) + 5 status symbols per heading
const HEX = /^#[0-9a-fA-F]{6}$/;
const SHAPES: HShape[] = ["CIRCLE", "TRIANGLE", "SQUARE", "DIAMOND", "CROSS", "PILL"];
const CODES: StatusSymbol[] = ["NOT_STARTED", "ON_TIME", "AT_RISK", "DELAY", "COMPLETED"];
const err = (e: unknown) => (e instanceof Error ? e.message : "ดำเนินการไม่สำเร็จ");

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} title={label} onClick={onChange} className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition ${on ? "bg-accent" : "bg-slate-300"}`}>
      <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

function SymbolRows({ h, onChange }: { h: Heading; onChange: (s: HSymbol[] | null) => void }) {
  const globals = useSymbols();
  const cur = h.symbols ?? [];
  const patch = (code: StatusSymbol, p: Partial<HSymbol>) => {
    const g = globals?.find((s) => s.code === code);
    const old = cur.find((s) => s.code === code);
    const next: HSymbol = { code, shape: g?.shape ?? "CIRCLE", color: g?.color ?? "#94a3b8", ...old, ...p };
    onChange([...cur.filter((s) => s.code !== code), next]);
  };
  return (
    <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
      {CODES.map((code) => {
        const g = globals?.find((s) => s.code === code);
        const o = cur.find((s) => s.code === code) ?? g;
        const differs = !!o && !!g && (o.shape !== g.shape || o.color.toLowerCase() !== g.color.toLowerCase());
        return (
          <div key={code} className="flex flex-col gap-2 rounded-xl border border-line/60 bg-surface p-3">
            <div className="flex items-center gap-2">
              <NpiSymbol code={code} size={24} shape={o?.shape} color={o?.color} />
              <span className="text-sm font-extrabold">{SYMBOL_LABEL[code].en}</span>
              <span className="text-xs text-ink-soft">{differs ? "OVERRIDE" : "GLOBAL"}</span>
              {differs && g && <button className="ml-auto text-xs font-bold underline" onClick={() => patch(code, { shape: g.shape, color: g.color })}>RESET</button>}
            </div>
            <MenuSelect ariaLabel={`SHAPE ${code}`} compact label={`SHAPE ${code}`} value={o?.shape ?? "CIRCLE"} onChange={(v) => patch(code, { shape: v as HShape })} options={SHAPES.map((s) => ({ value: s, label: s }))} />
            <div className="flex items-center gap-2">
              <input type="color" aria-label={`COLOR ${code}`} className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-line/60 bg-surface p-1" value={HEX.test(o?.color ?? "") ? o!.color : "#000000"} onChange={(e) => patch(code, { color: e.target.value })} />
              <input className="field font-mono" maxLength={7} aria-label={`HEX ${code}`} value={o?.color ?? ""} placeholder="#rrggbb" onChange={(e) => patch(code, { color: e.target.value })} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Item({ h, open, onToggleOpen, onPatch }: { h: Heading; open: boolean; onToggleOpen: () => void; onPatch: (p: Partial<Heading>) => void }) {
  const reduce = useReducedMotion();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: h.headingId });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }} className={`border-b border-line/40 ${h.isActive ? "" : "opacity-50"}`}>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <button className="cursor-grab touch-none px-1 text-lg leading-none text-ink-soft" aria-label="DRAG TO SORT" {...attributes} {...listeners}>⋮⋮</button>
        <input className="field w-40 min-w-0 flex-1" aria-label="GROUP" placeholder="GROUP" maxLength={100} value={h.groupName} onChange={(e) => onPatch({ groupName: e.target.value })} />
        <input className="field w-40 min-w-0 flex-1" aria-label="LABEL" placeholder="LABEL" maxLength={100} value={h.label} onChange={(e) => onPatch({ label: e.target.value })} />
        <span className="font-mono text-xs text-ink-soft">{h.itemKey || "NEW"}</span>
        <label className="flex items-center gap-1 text-xs font-extrabold">RESULT <Switch on={h.hasResult} label="RESULT" onChange={() => onPatch({ hasResult: !h.hasResult })} /></label>
        <label className="flex items-center gap-1 text-xs font-extrabold">ACTIVE <Switch on={h.isActive} label="ACTIVE" onChange={() => onPatch({ isActive: !h.isActive })} /></label>
        <input type="color" aria-label="HEAD COLOR" title="HEAD COLOR" className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-line/60 bg-surface p-1" value={HEX.test(h.headColor ?? "") ? h.headColor! : "#ffffff"} onChange={(e) => onPatch({ headColor: e.target.value })} />
        {h.headColor && <button className="text-xs font-bold underline" onClick={() => onPatch({ headColor: null })}>CLEAR</button>}
        <div className="flex items-center gap-1">{CODES.map((c) => { const o = h.symbols?.find((s) => s.code === c); return <NpiSymbol key={c} code={c} shape={o?.shape} color={o?.color} size={18} />; })}</div>
        <button className="btn-ghost px-3 py-1 text-xs" aria-expanded={open} onClick={onToggleOpen}>{open ? "CLOSE" : "SYMBOLS"}</button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)", opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { clipPath: "inset(0 0 0% 0)", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)", opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="bg-accent-soft/20"
          >
            <SymbolRows h={h} onChange={(s) => onPatch({ symbols: s })} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function ToolingSetupPage() {
  const me = useAuth().me;
  const toast = useToast();
  const admin = !!me?.can.npiAdmin;
  const [rows, setRows] = useState<Heading[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [ms, setMs] = useState<Heading["milestone"]>("TOOLING");
  const [open, setOpen] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirtyRef = useRef(false);
  const seq = useRef(0);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const refresh = useCallback(async () => {
    if (!admin) return; // no right = no fetch
    const n = ++seq.current;
    try {
      const d = await loadTooling();
      if (n !== seq.current) return;
      setFailed(false);
      if (!dirtyRef.current) setRows(d); // never overwrite unsaved edits
    } catch {
      if (n === seq.current) setFailed(true);
    }
  }, [admin]);
  useLive(["npi"], refresh);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);

  const mark = (next: Heading[]) => { dirtyRef.current = true; setDirty(true); setRows(next); };
  const list = (rows ?? []).filter((r) => r.milestone === ms).sort((a, b) => a.sortNo - b.sortNo);
  const patch = (id: number, p: Partial<Heading>) => rows && mark(rows.map((r) => (r.headingId === id ? { ...r, ...p } : r)));
  const add = () => {
    if (!rows) return;
    const id = Math.min(0, ...rows.map((r) => r.headingId)) - 1;
    mark([...rows, { headingId: id, milestone: ms, itemKey: "", groupName: list[list.length - 1]?.groupName ?? "", label: "", sortNo: Math.max(0, ...list.map((r) => r.sortNo)) + 1, hasResult: false, headColor: null, isActive: true, symbols: null }]);
    setOpen(id);
  };
  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id || !rows) return;
    const from = list.findIndex((r) => r.headingId === ev.active.id), to = list.findIndex((r) => r.headingId === ev.over!.id);
    const re = arrayMove(list, from, to).map((r, i) => ({ ...r, sortNo: i + 1 }));
    mark([...rows.filter((r) => r.milestone !== ms), ...re]);
  };
  const save = async () => {
    if (!rows) return;
    const bad = rows.find((r) => !r.label.trim() || !r.groupName.trim() || (r.headColor && !HEX.test(r.headColor)) || r.symbols?.some((s) => !HEX.test(s.color)));
    if (bad) { setMs(bad.milestone); return toast.show("WARNING", "กรุณากรอก GROUP / LABEL ให้ครบ และสีเป็น Hex เช่น #92d050", "warn"); }
    setBusy(true);
    try {
      await saveTooling(rows);
      dirtyRef.current = false; setDirty(false);
      toast.show("SUCCESS", "บันทึกหัวข้อ PREP แล้ว", "ok");
      void refresh();
    } catch (e) {
      toast.show("ERROR", err(e), "error");
    } finally {
      setBusy(false);
    }
  };

  if (me && !admin) return <PageBody><Empty>คุณไม่มีสิทธิ์ตั้งค่าระบบ NPI</Empty></PageBody>;
  if (!rows) return <PageBody>{failed ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void refresh()}>RETRY</button></div> : <Loading />}</PageBody>;

  return (
    <PageBody>
      <PageHeader icon="/icons/ProductControl.png" title="NPI • TOOLING SETUP" subtitle="หัวข้อตาราง PREP แต่ละ Milestone: กลุ่ม / ชื่อ / ช่อง RESULT / สีหัวตาราง / สัญลักษณ์สถานะ" />
      <Reveal>
        <Card title="PREP HEADINGS" actions={<div className="flex gap-2"><button className="btn-ghost" onClick={add}>+ ADD</button><button className="btn bg-accent" disabled={!dirty || busy} onClick={save}>SAVE</button></div>}>
          <div className="flex flex-wrap gap-2 border-b border-line/40 p-3">
            {MILESTONES.map((m) => (
              <button key={m} aria-pressed={ms === m} onClick={() => { setMs(m); setOpen(null); }} className={`rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${ms === m ? "border-accent bg-accent text-white" : "border-line/60 bg-surface"}`}>
                {m} ({rows.filter((r) => r.milestone === m).length})
              </button>
            ))}
          </div>
          {!list.length ? <Empty>ยังไม่มีหัวข้อใน Milestone นี้</Empty> : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={list.map((r) => r.headingId)} strategy={verticalListSortingStrategy}>
                {list.map((h) => <Item key={h.headingId} h={h} open={open === h.headingId} onToggleOpen={() => setOpen(open === h.headingId ? null : h.headingId)} onPatch={(p) => patch(h.headingId, p)} />)}
              </SortableContext>
            </DndContext>
          )}
        </Card>
      </Reveal>
    </PageBody>
  );
}
