"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { Modal } from "@/components/modals/Modal";
import { MenuSelect } from "@/components/dropdowns/MenuSelect";
import { RowAction } from "@/components/button-action/RowAction";
import { useToast } from "@/components/notifications/Toasts";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { DEPTS, STAGES, SYMBOL_LABEL, type SymbolDef, type SymbolShape } from "@/lib/npi";
import { NpiSymbol } from "../_kit/NpiSymbol";
import { ResponsePool } from "./ResponsePool";
import { loadSymbols, loadTemplate, saveSymbols, saveTemplate, type TemplateRow } from "./data";

// NPI > SETUP (npiAdmin): SPTT TASK TEMPLATE editor (drag to sort, active toggle) + STATUS SYMBOLS editor (UI copied from mfg PLAN STATUS)
const HEX = /^#[0-9a-fA-F]{6}$/;
const SHAPES: SymbolShape[] = ["CIRCLE", "TRIANGLE", "SQUARE", "DIAMOND", "CROSS", "PILL"];
const lbl = "text-xs font-extrabold uppercase tracking-wide text-ink-soft";

function TplRow({ r, onEdit, onToggle }: { r: TemplateRow; onEdit: () => void; onToggle: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: r.templateID });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }} className={`flex flex-wrap items-center gap-2 border-b border-line/40 px-3 py-2 ${r.isActive ? "" : "opacity-50"}`}>
      <button className="cursor-grab touch-none px-1 text-lg leading-none text-ink-soft" aria-label="DRAG TO SORT" {...attributes} {...listeners}>⋮⋮</button>
      <div className="min-w-0 flex-1">
        <div className="font-bold">{r.taskTitle}</div>
        <div className="text-xs text-ink-soft">{r.sectionName}</div>
      </div>
      <div className="flex flex-wrap gap-1">{r.depts.split(",").filter(Boolean).map((d) => <span key={d} className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-extrabold">{d}</span>)}</div>
      <button role="switch" aria-checked={r.isActive} aria-label="ACTIVE" onClick={onToggle} className={`h-6 w-11 rounded-full p-0.5 transition ${r.isActive ? "bg-accent" : "bg-slate-300"}`}>
        <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${r.isActive ? "translate-x-5" : ""}`} />
      </button>
      <RowAction kind="edit" onClick={onEdit} />
    </div>
  );
}

function TplModal({ row, sections, onSave, onClose }: { row: TemplateRow; sections: string[]; onSave: (r: TemplateRow) => void; onClose: () => void }) {
  const [f, setF] = useState(row);
  const [tried, setTried] = useState(false);
  const depts = f.depts.split(",").filter(Boolean);
  const errT = !f.taskTitle.trim() ? "กรุณากรอกชื่องาน" : null;
  const errS = !f.sectionName.trim() ? "กรุณากรอกหัวข้อ" : null;
  const errD = !depts.length ? "เลือกอย่างน้อย 1 แผนก" : null;
  const save = () => { setTried(true); if (errT || errS || errD) return; onSave({ ...f, taskTitle: f.taskTitle.trim(), sectionName: f.sectionName.trim() }); };
  return (
    <Modal open onClose={onClose} title={row.templateID < 0 ? "NEW TEMPLATE TASK" : "EDIT TEMPLATE TASK"} footer={<div className="ml-auto flex gap-2"><button className="btn-ghost" onClick={onClose}>CANCEL</button><button className="btn bg-accent" onClick={save}>SAVE</button></div>}>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1"><span className={lbl}>STAGE</span>
          <MenuSelect ariaLabel="STAGE" compact label="STAGE" value={String(f.stage)} onChange={(v) => setF({ ...f, stage: Number(v) as TemplateRow["stage"] })} options={STAGES.map((s) => ({ value: String(s.n), label: s.label }))} />
        </label>
        <label className="flex flex-col gap-1"><span className={lbl}>SECTION</span>
          <input className="field" list="npi-sections" maxLength={200} value={f.sectionName} onChange={(e) => setF({ ...f, sectionName: e.target.value })} />
          <datalist id="npi-sections">{sections.map((s) => <option key={s} value={s} />)}</datalist>
          {tried && errS && <span className="text-xs font-bold text-danger">{errS}</span>}
        </label>
        <label className="flex flex-col gap-1"><span className={lbl}>TASK TITLE</span>
          <input className="field" maxLength={500} value={f.taskTitle} onChange={(e) => setF({ ...f, taskTitle: e.target.value })} />
          {tried && errT && <span className="text-xs font-bold text-danger">{errT}</span>}
        </label>
        <div className="flex flex-col gap-1"><span className={lbl}>DEPTS</span>
          <div className="flex flex-wrap gap-1.5">
            {DEPTS.map((d) => (
              <button key={d} type="button" aria-pressed={depts.includes(d)} onClick={() => setF({ ...f, depts: (depts.includes(d) ? depts.filter((x) => x !== d) : DEPTS.filter((x) => x === d || depts.includes(x))).join(",") })} className={`rounded-full border px-3 py-1 text-xs font-extrabold transition ${depts.includes(d) ? "border-accent bg-accent text-white" : "border-line/60 bg-surface"}`}>{d}</button>
            ))}
          </div>
          {tried && errD && <span className="text-xs font-bold text-danger">{errD}</span>}
        </div>
      </div>
    </Modal>
  );
}

function SymModal({ s, onSave, onClose }: { s: SymbolDef; onSave: (s: SymbolDef) => void; onClose: () => void }) {
  const [f, setF] = useState({ ...s, days: String(s.atRiskDays ?? 7) });
  const [tried, setTried] = useState(false);
  const errL = !f.label.trim() || !f.labelTh.trim() ? "กรุณากรอกชื่อทั้งสองภาษา" : null;
  const errC = !HEX.test(f.color) ? "สีต้องเป็น Hex เช่น #0b9e01" : null;
  const days = Number(f.days);
  const errD = s.code === "AT_RISK" && (!Number.isInteger(days) || days < 1 || days > 60) ? "วันต้องเป็นจำนวนเต็ม 1-60" : null;
  const save = () => { setTried(true); if (errL || errC || errD) return; onSave({ ...s, label: f.label.trim().toUpperCase(), labelTh: f.labelTh.trim(), shape: f.shape, color: f.color.toLowerCase(), atRiskDays: s.code === "AT_RISK" ? days : null }); };
  return (
    <Modal open onClose={onClose} title={`EDIT SYMBOL: ${SYMBOL_LABEL[s.code].en}`} footer={<div className="ml-auto flex gap-2"><button className="btn-ghost" onClick={onClose}>CANCEL</button><button className="btn bg-accent" onClick={save}>SAVE</button></div>}>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1"><span className={lbl}>LABEL</span><input className="field" maxLength={30} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className={lbl}>THAI LABEL</span><input className="field" maxLength={60} value={f.labelTh} onChange={(e) => setF({ ...f, labelTh: e.target.value })} />{tried && errL && <span className="text-xs font-bold text-danger">{errL}</span>}</label>
        <label className="flex flex-col gap-1"><span className={lbl}>SHAPE</span><MenuSelect ariaLabel="SHAPE" compact label="SHAPE" value={f.shape} onChange={(v) => setF({ ...f, shape: v as SymbolShape })} options={SHAPES.map((x) => ({ value: x, label: x }))} /></label>
        <div className="flex flex-col gap-1"><span className={lbl}>COLOR</span>
          <div className="flex items-center gap-2">
            <input type="color" aria-label="COLOR PICKER" className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-line/60 bg-surface p-1" value={HEX.test(f.color) ? f.color : "#000000"} onChange={(e) => setF({ ...f, color: e.target.value })} />
            <input className="field font-mono" maxLength={7} value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} />
          </div>
          {tried && errC && <span className="text-xs font-bold text-danger">{errC}</span>}
        </div>
        {s.code === "AT_RISK" && (
          <label className="flex flex-col gap-1"><span className={lbl}>AT RISK DAYS (เหลือกี่วันก่อนครบกำหนดถึงเสี่ยง)</span><input className="field" inputMode="numeric" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />{tried && errD && <span className="text-xs font-bold text-danger">{errD}</span>}</label>
        )}
        <div className="flex items-center gap-2 text-sm font-bold">PREVIEW <NpiSymbol code={s.code} size={24} shape={f.shape} color={HEX.test(f.color) ? f.color : "#000"} />{f.shape}</div>
      </div>
    </Modal>
  );
}

export default function SetupPage() {
  const me = useAuth().me;
  const toast = useToast();
  const [rows, setRows] = useState<TemplateRow[] | null>(null);
  const [syms, setSyms] = useState<SymbolDef[] | null>(null);
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [dirty, setDirty] = useState(false);
  const [edTpl, setEdTpl] = useState<TemplateRow | null>(null);
  const [edSym, setEdSym] = useState<SymbolDef | null>(null);
  const dirtyRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const admin = !!me?.can.npiAdmin;
  const seq = useRef(0);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const refresh = useCallback(async () => {
    if (!admin) return; // no right = no fetch
    const n = ++seq.current;
    try {
      const [t, s] = await Promise.all([loadTemplate(), loadSymbols()]);
      if (n !== seq.current) return;
      setFailed(false);
      if (!dirtyRef.current) setRows(t); // never overwrite unsaved edits
      setSyms(s);
    } catch {
      if (n === seq.current) setFailed(true);
    }
  }, [admin]);
  useLive(["npi"], refresh);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);

  const mark = (next: TemplateRow[]) => { dirtyRef.current = true; setDirty(true); setRows(next); };
  const list = (rows ?? []).filter((r) => r.stage === stage).sort((a, b) => a.sortNo - b.sortNo);
  const sections = [...new Set(list.map((r) => r.sectionName))];

  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id || !rows) return;
    const from = list.findIndex((r) => r.templateID === ev.active.id), to = list.findIndex((r) => r.templateID === ev.over!.id);
    const re = arrayMove(list, from, to).map((r, i) => ({ ...r, sortNo: i + 1 }));
    mark([...rows.filter((r) => r.stage !== stage), ...re]);
  };
  const upsert = (r: TemplateRow) => {
    if (!rows) return;
    const lastNo = Math.max(0, ...rows.filter((x) => x.stage === r.stage).map((x) => x.sortNo));
    mark(r.templateID < 0 ? [...rows, { ...r, templateID: Math.min(0, ...rows.map((x) => x.templateID)) - 1, sortNo: lastNo + 1 }] : rows.map((x) => (x.templateID === r.templateID ? { ...r, sortNo: x.stage === r.stage ? x.sortNo : lastNo + 1 } : x)));
    setStage(r.stage);
    setEdTpl(null);
  };
  const saveTpl = async () => {
    if (!rows) return;
    try {
      await saveTemplate(rows);
      dirtyRef.current = false; setDirty(false);
      toast.show("SUCCESS", "บันทึกแม่แบบงานแล้ว (มีผลกับโครงการใหม่เท่านั้น)", "ok");
      void refresh();
    } catch (e) { toast.show("ERROR", e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", "error"); }
  };
  const saveSym = async (s: SymbolDef) => {
    if (!syms) return;
    try {
      const next = syms.map((x) => (x.code === s.code ? s : x));
      await saveSymbols(next);
      setSyms(next); setEdSym(null);
      toast.show("SUCCESS", "บันทึกสัญลักษณ์แล้ว", "ok");
    } catch (e) { toast.show("ERROR", e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", "error"); }
  };

  if (me && !me.can.npiAdmin) return <PageBody><Empty>คุณไม่มีสิทธิ์ตั้งค่าระบบ NPI</Empty></PageBody>;
  if (!rows || !syms) return <PageBody>{failed ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void refresh()}>RETRY</button></div> : <Loading />}</PageBody>;

  return (
    <PageBody>
      <PageHeader icon="/icons/ProductControl.png" title="NPI • SETUP" subtitle="แม่แบบงาน SPTT และสัญลักษณ์สถานะ" />
      <Reveal>
        <Card
          title="SPTT TASK TEMPLATE"
          actions={
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => setEdTpl({ templateID: -1, stage, sectionName: sections[0] ?? "", sortNo: 0, taskTitle: "", depts: "", isActive: true })}>+ ADD</button>
              <button className="btn bg-accent" disabled={!dirty} onClick={saveTpl}>SAVE</button>
            </div>
          }
        >
          <div className="flex flex-wrap gap-2 border-b border-line/40 p-3">
            {STAGES.map((s) => (
              <button key={s.n} aria-pressed={stage === s.n} onClick={() => setStage(s.n)} className={`rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${stage === s.n ? "border-accent bg-accent text-white" : "border-line/60 bg-surface"}`}>
                SPTT#{s.n} ({rows.filter((r) => r.stage === s.n).length})
              </button>
            ))}
          </div>
          {!list.length ? <Empty>ยังไม่มีงานใน Stage นี้</Empty> : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={list.map((r) => r.templateID)} strategy={verticalListSortingStrategy}>
                {list.map((r) => <TplRow key={r.templateID} r={r} onEdit={() => setEdTpl(r)} onToggle={() => mark(rows.map((x) => (x.templateID === r.templateID ? { ...x, isActive: !x.isActive } : x)))} />)}
              </SortableContext>
            </DndContext>
          )}
        </Card>
      </Reveal>
      <Reveal i={1}>
        <Card title="STATUS SYMBOLS">
          <table className="data-table w-full">
            <thead><tr>{["SYMBOL", "CODE", "LABEL", "THAI", "COLOR", "AT RISK DAYS", "ACTIONS"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {[...syms].sort((a, b) => a.sortNo - b.sortNo).map((s) => (
                <tr key={s.code}>
                  <td data-label="SYMBOL"><NpiSymbol code={s.code} size={24} /></td>
                  <td data-label="CODE" className="font-mono">{s.code}</td>
                  <td data-label="LABEL">{s.label}</td>
                  <td data-label="THAI">{s.labelTh}</td>
                  <td data-label="COLOR"><span className="inline-flex items-center gap-2 font-mono"><span className="inline-block h-3 w-3 rounded-full" style={{ background: s.color }} />{s.color}</span></td>
                  <td data-label="AT RISK DAYS">{s.atRiskDays ?? "-"}</td>
                  <td data-label="ACTIONS"><RowAction kind="edit" onClick={() => setEdSym(s)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Reveal>
      <Reveal i={2}><ResponsePool /></Reveal>
      {edTpl && <TplModal key={edTpl.templateID} row={edTpl} sections={sections} onSave={upsert} onClose={() => setEdTpl(null)} />}
      {edSym && <SymModal key={edSym.code} s={edSym} onSave={saveSym} onClose={() => setEdSym(null)} />}
    </PageBody>
  );
}
