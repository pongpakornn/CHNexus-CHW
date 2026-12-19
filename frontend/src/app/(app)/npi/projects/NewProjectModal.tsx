"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/modals/Modal";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { useToast } from "@/components/notifications/Toasts";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { PROJECT_TYPE_LABEL, type Lookups, type ProjectType } from "@/lib/npi";
import { createProject } from "@/lib/npiApi";

// ✨ NEW PROJECT (port of ProjectDevHub "สร้างโครงการทีมใหม่") · no priority / status / department · starts as PLANNING
export function NewProjectModal({ lookups, onClose, onCreated }: { lookups: Lookups; onClose: () => void; onCreated?: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState<ProjectType | "">("NEW_MODEL");
  const [customer, setCustomer] = useState("");
  const [model, setModel] = useState("");
  const [leader, setLeader] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [tried, setTried] = useState(false);
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);

  const err = {
    name: !name.trim() ? "กรุณากรอกชื่อโครงการ" : null,
    type: !type ? "กรุณาเลือกประเภทโครงการ" : null,
    customer: !customer ? "กรุณาเลือกลูกค้า" : null,
    leader: !leader ? "กรุณาเลือกหัวหน้าโครงการ" : null,
    members: members.length === 0 ? "กรุณาเลือกสมาชิกอย่างน้อย 1 คน" : null,
    end: start && end && end < start ? "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม" : null,
  };
  const customers = useMemo(() => lookups.customers.map((c) => ({ value: c.code, label: `${c.code} - ${c.name}` })), [lookups]);
  const leaders = useMemo(() => lookups.leaders.map((u) => ({ value: u.userID, label: [u.fullName, u.position, u.department].filter(Boolean).join(" · ") })), [lookups]);
  const memberOpts = useMemo(() => lookups.users.filter((u) => !members.includes(u.userID)).map((u) => ({ value: u.userID, label: u.fullName, sub: u.position ?? undefined })), [lookups, members]);
  const nameOf = (id: string) => lookups.users.find((u) => u.userID === id)?.fullName ?? id;

  const save = async () => {
    setTried(true);
    if (Object.values(err).some(Boolean) || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const r = await createProject({ projectName: name.trim(), description: desc.trim(), projectType: type as ProjectType, customerCode: customer, modelCode: model.trim(), leaderUserID: leader, memberUserIDs: members, startDate: start || null, endDate: end || null });
      toast.show("SUCCESS", "สร้างโครงการแล้ว", "ok");
      onCreated?.();
      onClose();
      router.push(`/npi/projects/${r.projectID}`);
    } catch (e) {
      toast.show("ERROR", e instanceof Error ? e.message : "สร้างโครงการไม่สำเร็จ", "error"); // the form stays as typed
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="NEW PROJECT"
      footer={
        <>
          <span className="mr-auto text-xs font-semibold text-ink-soft">สถานะเริ่มต้น: วางแผนงาน (Planning)</span>
          <button className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button className="btn bg-accent" disabled={saving} onClick={save}>
            {saving ? "กำลังบันทึก..." : "CREATE"}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="PROJECT NAME *" error={tried ? err.name : null} className="sm:col-span-2">
          <input className="field" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="DESCRIPTION" className="sm:col-span-2">
          <textarea className="field" rows={3} maxLength={1000} value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <Field label="PROJECT TYPE *" error={tried ? err.type : null}>
          <div className="flex gap-2" role="group" aria-label="PROJECT TYPE">
            {(Object.keys(PROJECT_TYPE_LABEL) as ProjectType[]).map((t) => (
              <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`h-10 flex-1 rounded-xl border-2 px-3 text-xs font-extrabold uppercase tracking-wide transition active:scale-95 ${type === t ? "border-[#4f46e5] bg-[#4f46e5] text-white" : "border-[#e2e4f0] bg-surface hover:bg-surface-2"}`}>
                {PROJECT_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </Field>
        <Field label="CUSTOMER *" error={tried ? err.customer : null}>
          <ComboBox ariaLabel="CUSTOMER" value={customer} onChange={setCustomer} options={customers} placeholder="พิมพ์รหัสหรือชื่อลูกค้า" />
        </Field>
        <Field label="MODEL" note="รหัสรุ่น (Model lock) เช่น 640A">
          <input className="field font-mono" value={model} maxLength={50} onChange={(e) => setModel(e.target.value)} />
        </Field>
        <Field label="PROJECT LEADER *" error={tried ? err.leader : null} note={lookups.leaders.length ? "ผู้จัดการและหัวหน้างานทุกแผนก" : "ยังไม่มีรายชื่อผู้จัดการ / หัวหน้างาน — แจ้งผู้ดูแลระบบเพื่อตั้งค่าตำแหน่งในหน้า USER MANAGEMENT"}>
          <ComboBox ariaLabel="PROJECT LEADER" value={leader} onChange={setLeader} options={leaders} placeholder={leaders.length ? "เลือกหัวหน้าโครงการ" : "ไม่มีรายชื่อให้เลือก"} />
        </Field>
        <Field label="TEAM MEMBERS *" error={tried ? err.members : null} className="sm:col-span-2">
          {members.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {members.map((id) => (
                <span key={id} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-3 pr-1 text-xs font-bold text-accent">
                  {nameOf(id)}
                  <button type="button" aria-label={`ลบ ${nameOf(id)}`} className="grid size-5 place-items-center rounded-full hover:bg-white/70" onClick={() => setMembers((m) => m.filter((x) => x !== id))}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <ComboBox ariaLabel="TEAM MEMBERS" value="" onChange={(v) => v && setMembers((m) => [...m, v])} options={memberOpts} placeholder="พิมพ์ชื่อเพื่อเพิ่มสมาชิก" />
        </Field>
        <Field label="START DATE">
          <input type="date" className="field" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="END DATE" error={tried ? err.end : null}>
          <input type="date" className="field" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
