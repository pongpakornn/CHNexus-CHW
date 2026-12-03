"use client";

import { useState } from "react";
import { Card, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Reveal } from "@/components/motion/Reveal";
import { planning, usePlanning, type PlanStatus } from "../store";
import { Dot, Field, InfoBanner } from "../PlanUi";
import { useAuth } from "@/lib/auth";

// 🎨 PRODUCTION PLANNING › PLAN STATUS: ID / NAME / COLOR table, VIEW (read-only) / EDIT / ADD / DELETE (not for system rows)
const HEX = /^#[0-9a-fA-F]{6}$/;

function StModal({ st, view, onClose }: { st?: PlanStatus; view: boolean; onClose: () => void }) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [name, setName] = useState(st?.name ?? "");
  const [color, setColor] = useState(st?.color ?? "#6750a4");
  const [tried, setTried] = useState(false);
  const errName = !name.trim() ? "กรุณากรอกชื่อสถานะ" : null;
  const errColor = !HEX.test(color) ? "สีต้องเป็น Hex เช่น #0b9e01" : null;

  const save = () => {
    setTried(true);
    if (errName || errColor) return;
    planning.saveStatus({ id: st?.id ?? planning.nextStatusId(), name: name.trim(), color: color.toLowerCase(), system: st?.system });
    toast.show("SUCCESS", "บันทึกสถานะแล้ว", "ok");
    onClose();
  };
  const del = async () => {
    if (!st || st.system || !(await confirm({ title: "ลบสถานะ", message: `ลบสถานะ "${st.name}" ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
    planning.removeStatus(st.id);
    toast.show("SUCCESS", "ลบสถานะแล้ว", "ok");
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={view ? "VIEW PLAN STATUS" : st ? "EDIT PLAN STATUS" : "NEW PLAN STATUS"}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          {!view && st && !st.system && (
            <button className="btn-ghost text-danger" onClick={del}>
              DELETE
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button className="btn-ghost" onClick={onClose}>
              {view ? "CLOSE" : "CANCEL"}
            </button>
            {!view && (
              <button className="btn bg-accent" onClick={save}>
                SAVE
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {st && (
          <Field label="ID">
            <div className="field bg-accent-soft/40">{st.id}</div>
          </Field>
        )}
        <Field label="STATUS NAME" error={tried ? errName : null}>
          <input className="field" value={name} readOnly={view} onChange={(e) => setName(e.target.value)} placeholder="เช่น Change Mold" />
        </Field>
        <Field label="COLOR" error={tried ? errColor : null}>
          <div className="flex items-center gap-2">
            <input type="color" aria-label="COLOR PICKER" className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-line/60 bg-surface p-1 disabled:cursor-default" disabled={view} value={HEX.test(color) ? color : "#000000"} onChange={(e) => setColor(e.target.value)} />
            <input className="field font-mono" value={color} readOnly={view} maxLength={7} onChange={(e) => setColor(e.target.value)} placeholder="#rrggbb" />
          </div>
        </Field>
      </div>
    </Modal>
  );
}

export default function StatusPage() {
  const { statuses } = usePlanning();
  const canEdit = !!useAuth().me?.can.mfgPlanningEdit; // MFG_PLANNING EDIT (UserSession)
  const [ed, setEd] = useState<{ id: number | "new"; view: boolean } | null>(null);
  const st = ed && ed.id !== "new" ? statuses.find((s) => s.id === ed.id) : undefined;

  return (
    <PageBody>
      <PageHeader
        icon="/icons/ProductControl.png"
        title="PLAN STATUS"
        subtitle="PRODUCTION PLANNING"
        actions={
          canEdit && (
            <button className="btn bg-accent" onClick={() => setEd({ id: "new", view: false })}>
              + ADD
            </button>
          )
        }
      />
      <InfoBanner />
      <Reveal>
        <Card title="PLAN STATUS">
          <table className="data-table w-full">
            <thead>
              <tr>
                {["ID", "STATUS NAME", "COLOR", "ACTIONS"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {statuses.map((s) => (
                <tr key={s.id}>
                  <td data-label="ID">{s.id}</td>
                  <td data-label="STATUS NAME">{s.name}</td>
                  <td data-label="COLOR">
                    <span className="inline-flex items-center gap-2 font-mono">
                      <Dot color={s.color} />
                      {s.color}
                    </span>
                  </td>
                  <td data-label="ACTIONS">
                    <div className="flex gap-2">
                      <button className="btn bg-info px-2 py-1 text-xs" onClick={() => setEd({ id: s.id, view: true })}>
                        VIEW
                      </button>
                      {canEdit && (
                        <button className="btn bg-accent px-2 py-1 text-xs" onClick={() => setEd({ id: s.id, view: false })}>
                          EDIT
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Reveal>
      {ed && (ed.id === "new" || st) && <StModal key={`${ed.id}${ed.view}`} st={st} view={ed.view} onClose={() => setEd(null)} />}
    </PageBody>
  );
}
