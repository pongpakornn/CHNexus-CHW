"use client";

import { useId, useState } from "react";
import { Select } from "@/components/dropdowns/Select";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import type { ModelZone } from "../../model-line/zoneModel";
import { ownAreas, subAreas } from "./subZones";

export type ZoneForm = { code: string; name: string; division: string; status: string };

const Fld = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block min-w-0">
    <span className="mb-1 block text-[11px] font-extrabold uppercase text-ink-soft">{label}</span>
    {children}
  </label>
);

/** the fields of a ZONE: TABLE form + ADD / EDIT ZONE on the model */
export function ZoneFields({ f, set, ro = false, divisions, onEnter }: { f: ZoneForm; set: (p: Partial<ZoneForm>) => void; ro?: boolean; divisions: string[]; onEnter: () => void }) {
  const list = useId();
  const key = (e: React.KeyboardEvent) => e.key === "Enter" && !ro && onEnter();
  return (
    <>
      <Fld label="ZONE CODE *">
        <input className="field font-mono font-bold uppercase" readOnly={ro} title="แก้รหัสได้เมื่อยังไม่มี KANBAN / เครื่องจักร / ข้อมูลอื่นใช้รหัสนี้" maxLength={50} value={f.code} placeholder="รหัสโซน (ห้ามซ้ำ)" onChange={(e) => set({ code: e.target.value.toUpperCase() })} onKeyDown={key} />
      </Fld>
      <Fld label="ZONE NAME">
        <input className="field" readOnly={ro} maxLength={200} value={f.name} placeholder="ชื่อโซนการผลิต (ไม่บังคับ)" onChange={(e) => set({ name: e.target.value })} onKeyDown={key} />
      </Fld>
      <Fld label="แผนก (DIVISION)">
        <input className="field" list={list} readOnly={ro} maxLength={100} value={f.division} placeholder="เช่น แผนกผลิต 1" onChange={(e) => set({ division: e.target.value })} onKeyDown={key} />
        <datalist id={list}>{divisions.map((d) => <option key={d} value={d} />)}</datalist>
      </Fld>
      <Fld label="STATUS">
        {ro ? <input className="field" readOnly value={f.status} /> : <Select value={f.status} onChange={(v) => set({ status: v })} ariaLabel="STATUS" options={[{ value: "ACTIVE", label: "ACTIVE" }, { value: "INACTIVE", label: "INACTIVE" }]} />}
      </Fld>
    </>
  );
}

/** confirm text of DELETE ZONE: what is drawn on the model goes with it */
export function deleteZoneText(code: string, m?: ModelZone) {
  const subs = m ? subAreas(m.areas).length : 0;
  const drawn = m && m.areas.length + m.machines.length + m.points.length + m.flows.length > 0 ? ` · MODEL ที่วาดไว้จะถูกลบด้วย (${ownAreas(m.areas).length} พื้นที่ · ${subs ? `${subs} SUB ZONE · ` : ""}${m.machines.length} เครื่อง · ${m.points.length} จุดใช้งาน · ${m.flows.length} FLOW) และกู้คืนไม่ได้` : "";
  return `ลบ ZONE "${code}" ?${drawn}`;
}

/** ADD ZONE (zone null) / EDIT ZONE without leaving the model */
export function ZoneModal({ zone, divisions, onClose, onSaved }: { zone: ModelZone | null; divisions: string[]; onClose: () => void; onSaved: (code: string) => void }) {
  const toast = useToast();
  const [f, setF] = useState<ZoneForm>({ code: zone?.code ?? "", name: zone?.name ?? "", division: zone?.department ?? "", status: zone && !zone.active ? "INACTIVE" : "ACTIVE" });
  const [busy, setBusy] = useState(false);
  async function save() {
    const code = f.code.trim();
    if (busy) return;
    if (!code) return toast.show("WARNING", "กรุณากรอก ZONE CODE", "warn");
    setBusy(true);
    try {
      const res = await api<{ message: string }>(zone ? `/master/zones/${zone.zoneId}` : "/master/zones", { method: zone ? "PUT" : "POST", body: f });
      toast.show("SAVED", res.message, "ok");
      onSaved(code);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      title={zone ? `EDIT ZONE • ${zone.code}` : "ADD ZONE"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className={`btn min-w-[140px] ${zone ? "bg-success" : "bg-accent"}`} disabled={busy} onClick={save}>
            {busy ? "…" : zone ? "SAVE" : "ADD ZONE"}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ZoneFields f={f} set={(p) => setF((o) => ({ ...o, ...p }))} divisions={divisions} onEnter={save} />
      </div>
    </Modal>
  );
}
