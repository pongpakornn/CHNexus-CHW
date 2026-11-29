"use client";

import { useMemo, useState } from "react";
import { Card, Empty, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Reveal } from "@/components/motion/Reveal";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Checkbox } from "@/components/forms/Checkbox";
import { useAuth } from "@/lib/auth";
import { Field, InfoBanner } from "../planning/PlanUi";
import { fmtUpdated, isDuplicate, problems, useProblems, type Problem } from "./store";

// 📋 MANUFACTURING › PROBLEM CHECKLIST: PROBLEM TYPE / NAME / UPDATE DATE / ACTIVE table + ADD / EDIT / DELETE (in-memory, see store.ts)

function ProblemModal({ row, types, user, onClose }: { row?: Problem; types: string[]; user: string; onClose: () => void }) {
  const toast = useToast();
  const [type, setType] = useState(row?.type ?? "");
  const [name, setName] = useState(row?.name ?? "");
  const [active, setActive] = useState(row?.active ?? true);
  const [tried, setTried] = useState(false);
  const errType = !type.trim() ? "กรุณาเลือกหรือพิมพ์ประเภทปัญหา" : null;
  const errName = !name.trim() ? "กรุณากรอกชื่อปัญหา" : isDuplicate(type, name, row?.id) ? "มีชื่อปัญหานี้ในประเภทนี้แล้ว" : null;

  const save = () => {
    setTried(true);
    if (errType || errName) return;
    problems.save({ id: row?.id, type, name, active, updatedBy: user });
    toast.show("SUCCESS", "บันทึกรายการปัญหาแล้ว", "ok");
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={row ? "EDIT PROBLEM" : "NEW PROBLEM"}
      footer={
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button className="btn bg-accent" onClick={save}>
            SAVE
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="PROBLEM TYPE" error={tried ? errType : null} note="เลือกประเภทที่มีอยู่ หรือพิมพ์ชื่อใหม่">
          <ComboBox ariaLabel="PROBLEM TYPE" value={type} onChange={setType} options={types.map((t) => ({ value: t, label: t }))} free={(t) => t.trim() || null} placeholder="เลือกหรือพิมพ์ประเภทปัญหา" />
        </Field>
        <Field label="PROBLEM NAME" error={tried ? errName : null}>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น ชิ้นงานไม่เต็ม" />
        </Field>
        <Checkbox checked={active} onChange={setActive} label="ACTIVE" />
        {row && <span className="text-xs font-semibold text-ink-soft">UPDATE DATE ล่าสุด {fmtUpdated(row.updatedAt)} · บันทึกแล้วจะอัปเดตเป็นเวลาปัจจุบันอัตโนมัติ</span>}
      </div>
    </Modal>
  );
}

export default function ProblemChecklist() {
  const rows = useProblems();
  const { me } = useAuth();
  const user = me?.userName ?? "-";
  const toast = useToast();
  const { confirm } = useDialogs();
  const [ed, setEd] = useState<number | "new" | null>(null);
  const [q, setQ] = useState("");
  const [typeF, setTypeF] = useState("");
  const [actF, setActF] = useState("");

  const types = useMemo(() => [...new Set(rows.map((r) => r.type))].sort((a, b) => a.localeCompare(b)), [rows]);
  const tf = types.includes(typeF) ? typeF : ""; // type deleted / renamed -> back to ALL instead of an empty list
  const view = useMemo(() => {
    const k = q.trim().toLowerCase();
    return rows
      .filter((r) => (!tf || r.type === tf) && (!actF || r.active === (actF === "on")) && (!k || `${r.type} ${r.name}`.toLowerCase().includes(k)))
      .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  }, [rows, q, tf, actF]);
  const editing = typeof ed === "number" ? rows.find((r) => r.id === ed) : undefined;

  const del = async (r: Problem) => {
    if (!(await confirm({ title: "ลบรายการปัญหา", message: `ลบ "${r.name}" ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
    problems.remove(r.id);
    toast.show("SUCCESS", "ลบรายการปัญหาแล้ว", "ok");
  };

  return (
    <PageBody>
      <PageHeader
        icon="/icons/registration.png"
        title="PROBLEM CHECKLIST"
        subtitle="MANUFACTURING"
        actions={
          <button className="btn bg-accent" onClick={() => setEd("new")}>
            + ADD
          </button>
        }
      />
      <InfoBanner />
      <Reveal>
        <Card title="PROBLEM CHECKLIST">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหาประเภท / ชื่อปัญหา" className="w-[280px] max-w-full" />
            <div className="w-56 max-w-full">
              <Select ariaLabel="FILTER PROBLEM TYPE" value={tf} onChange={setTypeF} options={[{ value: "", label: "ALL PROBLEM TYPES" }, ...types.map((t) => ({ value: t, label: t }))]} />
            </div>
            <div className="w-40 max-w-full">
              <Select ariaLabel="FILTER ACTIVE" value={actF} onChange={setActF} options={[{ value: "", label: "ALL STATUS" }, { value: "on", label: "ACTIVE" }, { value: "off", label: "INACTIVE" }]} />
            </div>
          </div>
          {view.length === 0 ? (
            <Empty>{rows.length === 0 ? "ยังไม่มีรายการปัญหา · กด + ADD เพื่อเพิ่ม" : "ไม่พบรายการที่ตรงกับตัวกรอง"}</Empty>
          ) : (
            <table className="data-table w-full">
              <thead>
                <tr>
                  {["PROBLEM TYPE", "PROBLEM NAME", "UPDATE DATE", "ACTIVE", "ACTIONS"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r.id}>
                    <td data-label="PROBLEM TYPE">{r.type}</td>
                    <td data-label="PROBLEM NAME">{r.name}</td>
                    <td data-label="UPDATE DATE">{fmtUpdated(r.updatedAt)}</td>
                    <td data-label="ACTIVE">
                      <Checkbox checked={r.active} onChange={() => problems.toggle(r.id, user)} label={r.active ? "ACTIVE" : "INACTIVE"} />
                    </td>
                    <td data-label="ACTIONS">
                      <div className="flex gap-2">
                        <button className="btn bg-accent px-2 py-1 text-xs" onClick={() => setEd(r.id)}>
                          EDIT
                        </button>
                        <button className="btn bg-danger px-2 py-1 text-xs" onClick={() => del(r)}>
                          DELETE
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </Reveal>
      {ed !== null && (ed === "new" || editing) && <ProblemModal key={String(ed)} row={editing} types={types} user={user} onClose={() => setEd(null)} />}
    </PageBody>
  );
}
