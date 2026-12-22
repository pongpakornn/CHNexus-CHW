"use client";

import { useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { FlowPreview } from "./FlowPreview";
import { ModelPreview } from "./ModelPreview";
import { SubKanbanPicker } from "./SubKanbanPicker";
import { ALL_STATIONS, FlowChips, FlowEditor, n0, TypePill, useRun, type Kanban, type KanbanData, type Step, zonePoint } from "./shared";

// SET FLOW of a MAIN kanban: zone / point per step (auto-mapped to the Model Line) · drag to reorder · SUB KANBAN chips under every step
export const EYE = (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const FLOW_ICON = (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="6" cy="6" r="2.5" />
    <circle cx="18" cy="18" r="2.5" />
    <path d="M6 8.5v3a3 3 0 0 0 3 3h6" />
  </svg>
);
export function FlowBtn({ icon, children, ...p }: { icon: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...p} className={`cta-btn is-sm is-teal ${p.className ?? ""}`}>
      {icon}
      {children}
    </button>
  );
}

export function MainFlowModal({ k, all, options, canSave, onClose, onSaved }: { k: Kanban; all: Kanban[]; options: KanbanData["options"]; canSave: boolean; onClose: () => void; onSaved: () => void }) {
  const run = useRun();
  const [zone, setZone] = useState(k.steps[0]?.zone ?? k.zone ?? "");
  const [steps, setSteps] = useState<Step[]>(k.steps.length ? k.steps : [{ zone: k.zone ?? "", point: "", subs: [] }]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [model, setModel] = useState(false);
  const [pick, setPick] = useState<number | "new" | null>(null); // step index whose sub kanbans are being picked · "new" = every picked kanban becomes a new step
  const subs = all.filter((x) => !x.isMain);
  const byId = (id: number) => subs.find((x) => x.id === id);
  const setCount = (n: number) => setSteps((s) => (n > s.length ? [...s, ...Array.from({ length: n - s.length }, () => ({ zone, point: "", subs: [] }))] : s.slice(0, n)));
  const zoneOpts = options.zones.map((z) => ({ value: z, label: z, sub: options.zoneInfo.find((x) => x.code === z)?.name ?? undefined }));
  const ok = steps.length > 0 && steps.every((s) => s.zone.trim() && s.point.trim());
  const setSubs = (i: number, ids: number[]) => setSteps((a) => a.map((s, j) => (j === i ? { ...s, subs: ids } : s)));

  // zone / point of a step taken from its sub kanban (no zone -> empty, the user fills it)
  const fromKanban = (x: Kanban): Pick<Step, "zone" | "point" | "subZone"> => {
    const z = x.zone ?? "";
    if (!z) return { zone: "", point: "" };
    if (x.kanbanType === "SETUP" && x.machineCode) return { zone: z, subZone: x.subZone ?? null, point: x.machineCode };
    return { zone: z, subZone: x.subZone ?? null, point: options.stations.some((t) => t.zone === z) ? ALL_STATIONS : zonePoint(z, options.zoneInfo) }; // no station -> the whole zone, not a random machine
  };
  const done = (ids: number[]) => {
    if (pick === "new") {
      const add = ids.map((id) => byId(id)).filter((x): x is Kanban => !!x).map((x) => ({ ...fromKanban(x), subs: [x.id] }));
      setSteps((a) => [...(a.length === 1 && !a[0].point.trim() && !(a[0].subs ?? []).length ? [] : a), ...add].slice(0, 20));
    } else if (pick !== null) {
      setSteps((a) => a.map((s, j) => { const f = byId(ids[0]); return j !== pick ? s : { ...s, subs: ids, ...(!s.zone.trim() && f ? fromKanban(f) : {}) }; }));
    }
    setPick(null);
  };

  // a saved subZone / mapPoint the master no longer has would make the API answer 400 -> drop it
  const clean = (s: Step): Step => ({ ...s, subs: (s.subs ?? []).filter((id) => byId(id)), subZone: s.subZone && options.subZones?.some((x) => x.zone === s.zone && x.name === s.subZone) ? s.subZone : null, mapPoint: s.mapPoint && options.mapPoints?.some((m) => `${m.zone}/${m.name}` === s.mapPoint) ? s.mapPoint : null });
  async function save() {
    setBusy(true);
    const r = await run(`/kanban/kanbans/${k.id}/flow`, "PUT", { steps: steps.map(clean) });
    setBusy(false);
    if (r) onSaved();
  }

  const extra = (i: number) => (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 border-t border-dashed border-line/70 pt-2">
      <span className="text-[10px] font-extrabold uppercase text-ink-soft">SUB KANBAN</span>
      {(steps[i].subs ?? []).map((id) => {
        const s = byId(id);
        return (
          <span key={id} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line/70 bg-white py-0.5 pl-2 pr-1 text-[11px] font-bold">
            <span className="font-mono">{s?.code ?? `#${id}`}</span>
            {s && <TypePill type={s.kanbanType} name={s.kanbanType === "WITHDRAWAL" ? "เบิก" : s.kanbanType === "SETUP" ? "SETUP" : "ผลิต"} />}
            {s && <span className="max-w-[160px] truncate text-ink-soft">{s.name}</span>}
            {canSave && (
              <button type="button" className="grid size-5 place-items-center rounded-full text-[10px] text-[#b91c1c] hover:bg-[#fee2e2]" aria-label={`เอา ${s?.code ?? id} ออกจากจุดที่ ${i + 1}`} onClick={() => setSubs(i, (steps[i].subs ?? []).filter((x) => x !== id))}>
                ✕
              </button>
            )}
          </span>
        );
      })}
      {!(steps[i].subs ?? []).length && <span className="text-[11px] font-semibold text-ink-soft">ยังไม่มี</span>}
      {canSave && (
        <button type="button" className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setPick(i)}>
          ＋ เพิ่ม KANBAN ย่อย
        </button>
      )}
    </div>
  );

  return (
    <Modal
      open
      wide
      title={`🔀 SET FLOW • ${k.code}`}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-xs font-bold text-ink-soft">บันทึกแล้วสถานะจะเป็น &quot;พร้อมใช้งาน&quot;</span>
          <button type="button" className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <FlowBtn icon={EYE} disabled={!steps.some((s) => s.zone.trim())} onClick={() => setPreview(true)}>
            PREVIEW FLOW
          </FlowBtn>
          <FlowBtn icon={EYE} disabled={!steps.some((s) => s.zone.trim() && s.point.trim())} onClick={() => setModel(true)}>
            PREVIEW MODEL LINE
          </FlowBtn>
          {canSave && (
            <button type="button" className="btn bg-accent min-w-[160px]" disabled={busy || !ok} onClick={save}>
              {busy ? "…" : "💾 SAVE FLOW"}
            </button>
          )}
        </>
      }
    >
      <div className="kb grid gap-4">
        <div className="rounded-2xl border border-line/70 bg-[radial-gradient(120%_120%_at_0%_0%,#eff6ff,transparent_60%)] p-4">
          <p className="mb-2 text-[11px] font-extrabold uppercase text-ink-soft">
            ภาพรวม FLOW · {k.partA || k.code} · {n0(steps.length)} จุด
          </p>
          <FlowChips steps={steps.filter((s) => s.point.trim())} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-[11px] font-extrabold uppercase text-ink-soft">ZONE (ค่าเริ่มต้นของจุดใหม่)</span>
            <ComboBox value={zone} onChange={setZone} options={zoneOpts} free={options.zoneMaster ? undefined : (t) => t.trim().toUpperCase().slice(0, 50) || null} disabled={!canSave} ariaLabel="ZONE" placeholder={options.zoneMaster ? "เลือก ZONE" : "เลือก / พิมพ์ ZONE"} />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[11px] font-extrabold uppercase text-ink-soft">จำนวนจุดใน FLOW (1 - 20)</span>
            <input className="field font-mono" type="number" min={1} max={20} readOnly={!canSave} value={steps.length} onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
          </label>
        </div>
        <FlowEditor steps={steps} onChange={setSteps} options={options} disabled={!canSave} reorder
          stepExtra={extra}
          addSlot={canSave && steps.length < 20 ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn-ghost w-fit" onClick={() => setPick("new")}>＋ เพิ่มจุด (เลือก KANBAN ย่อย)</button>
              <button type="button" className="btn-ghost w-fit !text-xs" onClick={() => setSteps((a) => [...a, { zone: a.at(-1)?.zone ?? "", point: "", subs: [] }])}>＋ เพิ่มจุดเปล่า</button>
            </div>
          ) : null}
        />
        <p className="text-xs font-bold text-ink-soft">ลากที่ ⠿ (หรือกด ▲ ▼) เพื่อเรียงลำดับจุด · แต่ละจุดเลือก KANBAN ย่อยได้หลายใบ</p>
      </div>
      {preview && <FlowPreview k={k} steps={steps.filter((s) => s.zone.trim())} options={options} onClose={() => setPreview(false)} />}
      {model && <ModelPreview steps={steps} title={k.code} onClose={() => setModel(false)} />}
      {pick !== null && <SubKanbanPicker main={k} subs={subs} picked={pick === "new" ? [] : steps[pick]?.subs ?? []} step={pick === "new" ? steps.length + 1 : pick + 1} onClose={() => setPick(null)} onDone={done} />}
    </Modal>
  );
}
