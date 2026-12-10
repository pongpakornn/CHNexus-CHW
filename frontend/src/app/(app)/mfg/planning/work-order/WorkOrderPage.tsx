"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Card, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Select } from "@/components/dropdowns/Select";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Checkbox } from "@/components/forms/Checkbox";
import { Reveal } from "@/components/motion/Reveal";
import { useAuth } from "@/lib/auth";
import { clashOn, fromIso, nextBatch, PLANNERS, planning, productionEnd, SETUP_LABEL, SETUP_MIN, toIso, usePlanning, type PartOpt, type SetupOption, type WorkOrder } from "../store";
import { DateTime, Dot, Field, fmtDt, InfoBanner, NO_PART, ReadOnly, Section, useMachineOptions } from "../PlanUi";

// 📋 PRODUCTION PLANNING › WORK ORDER: list + NEW / EDIT form (?id=new or ?id=<id>); state in ../store.ts only (nothing saved to the DB)
const SETUPS: SetupOption[] = ["NONE", "SETUP", "COLOR", "TRIAL"];
const addMin = (iso: string, m: number) => toIso(new Date(fromIso(iso).getTime() + m * 60000));
const validIso = (s: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s);

function StatusChip({ id }: { id: number }) {
  const s = planning.status(id);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line/60 px-2.5 py-0.5 text-xs font-extrabold">
      <Dot color={s?.color ?? "#ccc"} />
      {s?.name ?? "-"}
    </span>
  );
}

function PartBlock({ p, qty, title }: { p?: PartOpt; qty: number; title?: string }) {
  const boxes = p && p.boxQty > 0 && qty > 0 ? Math.ceil(qty / p.boxQty) : 0;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {title && <div className="col-span-full text-xs font-extrabold uppercase text-primary">{title}</div>}
      <Field label="PART NUMBER"><ReadOnly value={p?.partNo} /></Field>
      <Field label="PART DESCRIPTION"><ReadOnly value={p?.name} /></Field>
      <Field label="KANBAN"><ReadOnly value={p?.kanban} /></Field>
      <Field label="KANBAN CODE"><ReadOnly value={p?.kanbanCode} /></Field>
      <Field label="BOX NO"><ReadOnly value={boxes || ""} /></Field>
      <Field label="EMPTY BOX"><ReadOnly value={p?.boxQty} /></Field>
      <Field label="APD"><ReadOnly value={p?.apd} /></Field>
      <Field label="SPD"><ReadOnly value={p?.spd} /></Field>
      <Field label="STOCK MIN / MAX"><ReadOnly value={p ? `${p.min} / ${p.max}` : ""} /></Field>
    </div>
  );
}

function WoModal({ idParam, onClose }: { idParam: string; onClose: () => void }) {
  const { orders, parts, statuses } = usePlanning();
  const toast = useToast();
  const { me } = useAuth();
  const { confirm } = useDialogs();
  const { options: machineOpts, empty: noMachine } = useMachineOptions();
  const old = idParam === "new" ? undefined : orders.find((o) => o.id === Number(idParam));
  const [f, setF] = useState(() => ({
    machine: old?.machine ?? "",
    planner: old?.planner ?? "",
    statusId: old?.statusId ?? 10,
    partA: old?.partA ?? "",
    related: !!old?.relatedPartA,
    qty: old ? String(old.qty) : "",
    setup: (old?.setup ?? "NONE") as SetupOption,
    setupStart: old?.setupStart ?? "",
    start: old?.start ?? "",
    batchNo: old?.batchNo ?? nextBatch(),
  }));
  const [tried, setTried] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const part = planning.part(f.partA);
  const relPart = part?.related ? planning.part(part.related) : undefined;
  const qty = Number(f.qty) || 0;
  const min = SETUP_MIN[f.setup];
  const hasSetup = min > 0;
  const setupEnd = hasSetup && validIso(f.setupStart) ? addMin(f.setupStart, min) : "";
  const prodStart = hasSetup ? setupEnd : f.start;
  const prodEnd = part && qty > 0 && validIso(prodStart) ? productionEnd(prodStart, qty, part.secPerItem) : "";
  const winStart = hasSetup ? f.setupStart : f.start;
  const clash = f.machine && validIso(winStart) && prodEnd ? clashOn(f.machine, winStart, prodEnd, old ? { wo: old.id } : undefined) : null;

  const err = {
    machine: !f.machine && "กรุณาเลือกเครื่องจักร",
    planner: !f.planner && "กรุณาเลือก Planner",
    part: !f.partA && "กรุณาเลือก Part",
    qty: qty <= 0 && "กรุณากรอกจำนวนมากกว่า 0",
    setup: hasSetup && !validIso(f.setupStart) && "กรุณากรอกเวลาเริ่ม Setup",
    start: !hasSetup && !validIso(f.start) && "กรุณากรอกเวลาเริ่มผลิต",
  };
  const bad = Object.values(err).some(Boolean) || !!clash;
  const show = (m: string | false) => (tried && m ? m : null);

  const save = () => {
    setTried(true);
    if (bad || !part) return;
    planning.saveOrder({
      id: old?.id,
      machine: f.machine,
      planner: f.planner,
      partA: f.partA,
      relatedPartA: f.related && part.related ? part.related : undefined,
      qty,
      actualQty: old?.actualQty ?? 0,
      batchNo: f.batchNo,
      setup: f.setup,
      setupStart: hasSetup ? f.setupStart : undefined,
      setupEnd: hasSetup ? setupEnd : undefined,
      start: prodStart,
      end: prodEnd,
      statusId: f.statusId,
      createdBy: old?.createdBy ?? me?.userName ?? "-",
    });
    toast.show("SUCCESS", "บันทึกแผนผลิตแล้ว", "ok");
    onClose();
  };
  const del = async () => {
    if (!old || !(await confirm({ title: "ลบแผนผลิต", message: `ลบแผนผลิต Batch ${old.batchNo} ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
    planning.removeOrder(old.id);
    toast.show("SUCCESS", "ลบแผนผลิตแล้ว", "ok");
    onClose();
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={old ? `EDIT WORK ORDER • ${old.batchNo}` : "NEW WORK ORDER"}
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
      <div className="flex flex-col gap-4">
        <Section title="MACHINE / PLANNER INFORMATION">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Field label="MACHINE" error={show(err.machine)} note={noMachine ? "ยังไม่ได้เชื่อมข้อมูลเครื่องจักร" : undefined}>
              <Select ariaLabel="MACHINE" value={f.machine} onChange={(v) => set("machine", v)} options={machineOpts} />
            </Field>
            <Field label="PLANNER" error={show(err.planner)}>
              <Select ariaLabel="PLANNER" value={f.planner} onChange={(v) => set("planner", v)} options={[{ value: "", label: "— เลือก Planner —" }, ...PLANNERS.map((p) => ({ value: p, label: p }))]} />
            </Field>
            <Field label="STATUS">
              <Select
                ariaLabel="STATUS"
                value={String(f.statusId)}
                onChange={(v) => set("statusId", Number(v))}
                options={statuses.map((s) => ({
                  value: String(s.id),
                  label: (
                    <span className="flex items-center gap-2">
                      <Dot color={s.color} />
                      {s.name}
                    </span>
                  ),
                }))}
              />
            </Field>
          </div>
        </Section>

        <Section title="PART INFORMATION">
          <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            <Field label="PART" error={show(err.part)} note={parts.length === 0 ? NO_PART : undefined} className="md:col-span-2">
              <ComboBox
                ariaLabel="PART"
                value={f.partA}
                onChange={(v) => setF((x) => ({ ...x, partA: v, related: false }))}
                options={parts.map((p) => ({ value: p.partA, label: p.partNo, sub: p.name }))}
                placeholder={parts.length === 0 ? NO_PART : "พิมพ์เพื่อค้นหา Part"}
              />
            </Field>
            <Field label="QTY (LOT SIZE)" error={show(err.qty)} note={part ? `= ${part.secPerItem} second/item` : "= - second/item"}>
              <input className="field" inputMode="numeric" value={f.qty} onChange={(e) => set("qty", e.target.value.replace(/\D/g, ""))} placeholder="0" />
            </Field>
          </div>
          <PartBlock p={part} qty={qty} />
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="ACTUAL QTY">
              <ReadOnly value={old?.actualQty ?? 0} />
            </Field>
            <Field label="BATCH NUMBER">
              <ReadOnly value={f.batchNo} />
            </Field>
          </div>
          <div className="mt-3">
            <Checkbox checked={f.related} disabled={!part?.related} onChange={(v) => set("related", v)} label="INCLUDE RELATED PART (OPTIONAL)" />
            {f.related && relPart && (
              <div className="mt-3 rounded-xl bg-accent-soft/20 p-3">
                <PartBlock p={relPart} qty={qty} title="RELATED PART" />
              </div>
            )}
          </div>
        </Section>

        <Section title="MACHINE SETUP OPTION">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {SETUPS.map((s) => (
              <label key={s} className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold">
                <input type="radio" name="setup" checked={f.setup === s} onChange={() => set("setup", s)} /> {SETUP_LABEL[s]}
                {SETUP_MIN[s] > 0 && <span className="rounded-full bg-accent-soft/50 px-2 py-0.5 text-[11px] font-extrabold text-primary">{SETUP_MIN[s]} MIN</span>}
              </label>
            ))}
          </div>
          {hasSetup && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <DateTime label="SETUP START (PLAN)" value={f.setupStart} onChange={(v) => set("setupStart", v)} error={show(err.setup)} />
              <DateTime label="SETUP COMPLETE (PLAN)" value={setupEnd} readOnly />
            </div>
          )}
        </Section>

        <Section title="PRODUCTION INFORMATION">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <DateTime label="PRODUCTION START (PLAN)" value={prodStart} onChange={(v) => set("start", v)} readOnly={hasSetup} error={show(err.start) ?? clash} />
            <DateTime label="PRODUCTION COMPLETE (PLAN)" value={prodEnd} readOnly />
          </div>
          <p className="mt-2 text-xs font-semibold text-ink-soft">หากช่วงเวลาที่เลือกตรงกับช่วงเวลาพัก 12:00-13:00 และ 00:30-01:30 ระบบจะบวกเวลา Production Complete เพิ่มตามช่วงพัก</p>
        </Section>
      </div>
    </Modal>
  );
}

export default function WorkOrderPage() {
  const { orders } = usePlanning();
  const { confirm } = useDialogs();
  const toast = useToast();
  const router = useRouter();
  const path = usePathname();
  const idParam = useSearchParams().get("id");
  const open = (id: string) => router.push(`${path}?id=${id}`);
  const close = () => router.replace(path);
  const rows = [...orders].sort((a, b) => (a.setupStart ?? a.start).localeCompare(b.setupStart ?? b.start));
  const remove = async (o: WorkOrder) => {
    if (!(await confirm({ title: "ลบแผนผลิต", message: `ลบแผนผลิต Batch ${o.batchNo} ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
    planning.removeOrder(o.id);
    toast.show("SUCCESS", "ลบแผนผลิตแล้ว", "ok");
  };

  return (
    <PageBody>
      <PageHeader
        icon="/icons/ForecastOrder.png"
        title="WORK ORDER"
        subtitle="PRODUCTION PLANNING"
        actions={
          <button className="btn bg-accent" onClick={() => open("new")}>
            + NEW
          </button>
        }
      />
      <InfoBanner />
      <Reveal>
        <Card title="WORK ORDERS">
          <table className="data-table w-full">
            <thead>
              <tr>
                {["MACHINE", "PART", "QTY", "BATCH NO.", "SETUP", "START", "END", "STATUS", "ACTIONS"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-ink-soft">
                    ยังไม่มีแผนผลิต กด + NEW เพื่อสร้าง
                  </td>
                </tr>
              ) : (
                rows.map((o) => (
                  <tr key={o.id}>
                    <td data-label="MACHINE">{o.machine}</td>
                    <td data-label="PART">{planning.part(o.partA)?.partNo ?? o.partA}</td>
                    <td data-label="QTY">{o.qty.toLocaleString()}</td>
                    <td data-label="BATCH NO.">{o.batchNo}</td>
                    <td data-label="SETUP">{SETUP_LABEL[o.setup]}</td>
                    <td data-label="START">{fmtDt(o.setupStart ?? o.start)}</td>
                    <td data-label="END">{fmtDt(o.end)}</td>
                    <td data-label="STATUS">
                      <StatusChip id={o.statusId} />
                    </td>
                    <td data-label="ACTIONS">
                      <div className="flex gap-2">
                        <button className="btn bg-info px-2 py-1 text-xs" onClick={() => open(String(o.id))}>
                          EDIT
                        </button>
                        <button className="btn bg-danger px-2 py-1 text-xs" onClick={() => remove(o)}>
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
      {idParam && (idParam === "new" || orders.some((o) => String(o.id) === idParam)) && <WoModal key={idParam} idParam={idParam} onClose={close} />}
    </PageBody>
  );
}
