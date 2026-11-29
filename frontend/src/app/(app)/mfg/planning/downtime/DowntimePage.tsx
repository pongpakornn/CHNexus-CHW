"use client";

import { useState } from "react";
import { Card, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Select } from "@/components/dropdowns/Select";
import { Checkbox } from "@/components/forms/Checkbox";
import { Reveal } from "@/components/motion/Reveal";
import { useAuth } from "@/lib/auth";
import { clashOn, DOWNTIME_TYPES, planning, usePlanning, type Downtime } from "../store";
import { DateTime, Field, fmtDt, InfoBanner, ReadOnly, useMachineOptions } from "../PlanUi";

// ⏸ PRODUCTION PLANNING › MACHINE DOWNTIME: list + form; state in ../store.ts only (nothing saved to the DB)
const validIso = (s: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s);

function DtModal({ old, onClose }: { old?: Downtime; onClose: () => void }) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const { me } = useAuth();
  const { options, empty } = useMachineOptions();
  const [f, setF] = useState({ machine: old?.machine ?? "", types: old?.types ?? ([] as Downtime["types"]), begin: old?.begin ?? "", end: old?.end ?? "" });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const ok = validIso(f.begin) && validIso(f.end);
  const order = ok && f.end <= f.begin ? "เวลาสิ้นสุดต้องหลังเวลาเริ่ม" : null;
  const clash = f.machine && ok && !order ? clashOn(f.machine, f.begin, f.end, old ? { dt: old.id } : undefined) : null;
  const err = {
    machine: !f.machine && "กรุณาเลือกเครื่องจักร",
    types: f.types.length === 0 && "กรุณาเลือกประเภท Plan Down อย่างน้อย 1 รายการ",
    begin: !validIso(f.begin) && "กรุณากรอกเวลาเริ่ม",
    end: !validIso(f.end) && "กรุณากรอกเวลาสิ้นสุด",
  };
  const show = (m: string | false) => (tried && m ? m : null);

  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean) || order || clash) return;
    planning.saveDowntime({ id: old?.id, machine: f.machine, types: f.types, begin: f.begin, end: f.end, createdBy: old?.createdBy ?? me?.userName ?? "-" });
    toast.show("SUCCESS", "บันทึก Machine Downtime แล้ว", "ok");
    onClose();
  };
  const del = async () => {
    if (!old || !(await confirm({ title: "ลบ Machine Downtime", message: `ลบ Downtime ของเครื่อง ${old.machine} ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
    planning.removeDowntime(old.id);
    toast.show("SUCCESS", "ลบ Machine Downtime แล้ว", "ok");
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={old ? "EDIT MACHINE DOWNTIME" : "NEW MACHINE DOWNTIME"}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          {old && (
            <button className="btn-ghost text-danger" onClick={del}>
              DELETE
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button className="btn-ghost" onClick={onClose}>
              CANCEL
            </button>
            <button className="btn bg-accent" onClick={save}>
              SAVE
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="TARGET MACHINE" error={show(err.machine)} note={empty ? "ยังไม่ได้เชื่อมข้อมูลเครื่องจักร" : undefined}>
          <Select ariaLabel="TARGET MACHINE" value={f.machine} onChange={(v) => set("machine", v)} options={options} />
        </Field>
        <Field label="PLANDOWN TYPE" error={show(err.types)}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DOWNTIME_TYPES.map((t) => (
              <Checkbox key={t} label={t} checked={f.types.includes(t)} onChange={(v) => set("types", v ? [...f.types, t] : f.types.filter((x) => x !== t))} />
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <DateTime label="DOWNTIME BEGIN" value={f.begin} onChange={(v) => set("begin", v)} error={show(err.begin) ?? clash} />
          <DateTime label="DOWNTIME END" value={f.end} onChange={(v) => set("end", v)} error={show(err.end) ?? order} />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="CREATED BY">
            <ReadOnly value={old?.createdBy ?? me?.userName} />
          </Field>
          <Field label="CREATED DATE">
            <ReadOnly value={old ? fmtDt(old.createdAt) : ""} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export default function DowntimePage() {
  const { downtimes } = usePlanning();
  const { confirm } = useDialogs();
  const toast = useToast();
  const [editing, setEditing] = useState<"new" | number | null>(null);
  const rows = [...downtimes].sort((a, b) => a.begin.localeCompare(b.begin));
  const old = typeof editing === "number" ? downtimes.find((d) => d.id === editing) : undefined;
  const remove = async (d: Downtime) => {
    if (!(await confirm({ title: "ลบ Machine Downtime", message: `ลบ Downtime ของเครื่อง ${d.machine} ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
    planning.removeDowntime(d.id);
    toast.show("SUCCESS", "ลบ Machine Downtime แล้ว", "ok");
  };

  return (
    <PageBody>
      <PageHeader
        icon="/icons/64engine_motorFF.png"
        title="MACHINE DOWNTIME"
        subtitle="PRODUCTION PLANNING"
        actions={
          <button className="btn bg-accent" onClick={() => setEditing("new")}>
            + NEW
          </button>
        }
      />
      <InfoBanner />
      <Reveal>
        <Card title="MACHINE DOWNTIME">
          <table className="data-table w-full">
            <thead>
              <tr>
                {["MACHINE", "PLANDOWN TYPE", "BEGIN", "END", "CREATED BY", "ACTIONS"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-ink-soft">
                    ยังไม่มี Machine Downtime กด + NEW เพื่อสร้าง
                  </td>
                </tr>
              ) : (
                rows.map((d) => (
                  <tr key={d.id}>
                    <td data-label="MACHINE">{d.machine}</td>
                    <td data-label="PLANDOWN TYPE">{d.types.join(", ")}</td>
                    <td data-label="BEGIN">{fmtDt(d.begin)}</td>
                    <td data-label="END">{fmtDt(d.end)}</td>
                    <td data-label="CREATED BY">{d.createdBy}</td>
                    <td data-label="ACTIONS">
                      <div className="flex gap-2">
                        <button className="btn bg-info px-2 py-1 text-xs" onClick={() => setEditing(d.id)}>
                          EDIT
                        </button>
                        <button className="btn bg-danger px-2 py-1 text-xs" onClick={() => remove(d)}>
                          DELETE
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      </Reveal>
      {editing !== null && (editing === "new" || old) && <DtModal key={String(editing)} old={old} onClose={() => setEditing(null)} />}
    </PageBody>
  );
}
