"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Card, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { useAuth } from "@/lib/auth";
import "../../pc/wof/wof.css";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";

type Line = { k: number; detail: string };
type Step = {
  k: number;
  open: boolean;
  kanbanType: string;
  machine: string;
  material: string;
  partB: string;
  process: string;
  output: "WIP" | "FG";
  condition: string;
  remark: string;
  lines: Line[];
  // PW (WITHDRAWAL): what is withdrawn · PI / SETUP: machine type, zone, station (all optional: an old API may not send them)
  withdrawKind: string;
  itemPartId: string;
  itemLabel: string;
  packSize: number;
  motherCoil: string;
  coilNo: string;
  qty: string;
  qtyMode: "STD" | "CUSTOM";
  machineType: string;
  kanbanId: string;
  kanbanFlow: { zone: string; point: string }[] | null;
};
type Item = { partId: number; code: string; name: string | null; packSize: number | null; unit: string | null };
type Coil = { coilNo: string; motherCoil: string | null; weightKg: number | null; status: string | null };
const KINDS = ["MAT", "COMPONENT", "SUB", "FG"] as const;
const isPW = (t: string) => t === "WITHDRAWAL";
const isPI = (t: string) => t === "PRODUCTION" || t === "SETUP";
type Routing = {
  head: {
    id: number;
    partId: number;
    customer: string | null;
    partA: string | null;
    partNo: string | null;
    partName: string | null;
    perBox?: number | null;
    packSize?: number | null;
    finalId?: number | null;
  };
  steps: {
    id: number;
    seqNo: number;
    kanbanType: string | null;
    machine: string | null;
    material: string | null;
    partB: string | null;
    process: string | null;
    output: string | null;
    condition: string | null;
    remark: string | null;
    withdrawKind?: string | null;
    itemPartId?: number | null;
    itemCode?: string | null;
    itemName?: string | null;
    packSize?: number | null;
    motherCoil?: string | null;
    coilNo?: string | null;
    qty?: number | null;
    qtyMode?: string | null;
    machineType?: string | null;
    kanbanId?: number | null;
    kanbanCode?: string | null;
    kanbanName?: string | null;
    kanbanPerBox?: number | null;
    kanbanFlow?: { zone: string; point: string }[] | null;
    lines: { id: number; seqNo: number; detail: string }[];
  }[];
  options: {
    kanbanTypes: { code: string; name: string }[];
    machines: { code: string; name: string; type?: string | null; setupMin?: number | null; zone?: string | null }[];
    machineTypes?: string[];
    zones?: { id: number; code: string; name: string | null }[];
    kanbans?: { id: number; code: string; name: string | null; type: string; partId?: number | null; partA?: string | null; perBox?: number | null; flow?: { zone: string; point: string }[] | null }[];
    finals?: { id: number; code: string; name: string | null; type?: string | null }[];
  };
};

// 🧭 PROCESS ROUTING page (/master/bom/<id>): numbered step cards joined by a vertical line (ProjectDevHub phase style) · one SAVE replaces the whole routing
export function RoutingPage({ id }: { id: number }) {
  const router = useRouter();
  const canEdit = useAuth().me?.can?.ppSetupEdit === true;
  const toast = useToast();
  const { confirm } = useDialogs();
  const [data, setData] = useState<Routing | null>(null);
  const [perBox, setPerBox] = useState("");
  const [coils, setCoils] = useState<Record<string, Coil[]>>({});
  const [steps, setSteps] = useState<Step[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const uid = useRef(1);
  const nk = () => uid.current++;
  const blank = (): Step => ({
    k: nk(),
    open: true,
    kanbanType: "",
    machine: "",
    material: "",
    partB: "",
    process: "",
    output: "WIP",
    condition: "",
    remark: "",
    lines: [],
    withdrawKind: "",
    itemPartId: "",
    itemLabel: "",
    packSize: 0,
    motherCoil: "",
    coilNo: "",
    qty: "",
    qtyMode: "STD",
    machineType: "",
    kanbanId: "",
    kanbanFlow: null,
  });
  const loadCoils = useCallback((partId: string) => {
    if (!partId) return;
    api<Coil[]>("/master/bom/coils", { query: { partId } })
      .then((c) => setCoils((o) => ({ ...o, [partId]: c })))
      .catch(() => setCoils((o) => ({ ...o, [partId]: [] })));
  }, []);

  useEffect(() => {
    api<Routing>(`/master/bom/${id}/routing`)
      .then((r) => {
        setData(r);
        setPerBox(r.head.perBox ? String(r.head.perBox) : "");
        for (const s of r.steps) if (s.withdrawKind === "MAT" && s.itemPartId) loadCoils(String(s.itemPartId));
        setSteps(
          r.steps.map((s) => ({
            k: nk(),
            open: false,
            kanbanType: s.kanbanType ?? "",
            machine: s.machine ?? "",
            material: s.material ?? "",
            partB: s.partB ?? "",
            process: s.process ?? "",
            output: s.output === "FG" ? "FG" : "WIP",
            condition: s.condition ?? "",
            remark: s.remark ?? "",
            lines: s.lines.map((l) => ({ k: nk(), detail: l.detail })),
            withdrawKind: s.withdrawKind ?? "",
            itemPartId: s.itemPartId ? String(s.itemPartId) : "",
            itemLabel: [s.itemCode ?? s.material ?? s.partB, s.itemName].filter(Boolean).join(" · "),
            packSize: s.packSize ?? 0,
            motherCoil: s.motherCoil ?? "",
            coilNo: s.coilNo ?? "",
            qty: s.qty != null ? String(s.qty) : "",
            qtyMode: s.qtyMode === "CUSTOM" ? "CUSTOM" : "STD",
            machineType: s.machineType ?? "",
            kanbanId: s.kanbanId ? String(s.kanbanId) : "",
            kanbanFlow: s.kanbanFlow ?? (s.kanbanId ? [] : null),
          })),
        );
      })
      .catch((e: Error) => {
        setFailed(true);
        toast.show("ERROR", e.message, "error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const typeOptsM = useMemo(() => {
    const t = data?.options.machineTypes ?? [...new Set((data?.options.machines ?? []).map((m) => m.type).filter((x): x is string => !!x))];
    return [{ value: "", label: "- ทั้งหมด -" }, ...t.map((x) => ({ value: x, label: x }))];
  }, [data]);
  const kanbanOpts = {
    // this BOM's part first (partId or partA match), then the rest
    of: (type: string) => {
      const h = data?.head;
      const mine = (k: { partId?: number | null; partA?: string | null }) => (k.partId != null && k.partId === h?.partId) || (!!k.partA && k.partA === h?.partA);
      const l = (data?.options.kanbans ?? []).filter((k) => k.type === type);
      return [...l.filter(mine), ...l.filter((k) => !mine(k))].map((k) => ({ value: String(k.id), label: k.name ? `${k.code} · ${k.name}` : k.code, sub: mine(k) ? "BOM นี้" : (k.partA ?? undefined) }));
    },
    flow: (id: string) => data?.options.kanbans?.find((k) => String(k.id) === id)?.flow ?? null,
  };
  const machOptsOf = (type: string) => (data?.options.machines ?? []).filter((m) => !type || m.type === type).map((m) => ({ value: m.code, label: m.code, sub: m.name }));
  // pick a machine: fill its type
  const pickMachine = (k: number, code: string) => {
    const m = data?.options.machines.find((x) => x.code === code);
    edit(k, { machine: code, ...(m?.type ? { machineType: m.type } : {}), });
  };

  const typeOpts = useMemo(
    () => [
      { value: "", label: "- ไม่ระบุ -" },
      ...(data?.options.kanbanTypes ?? []).map((t) => ({
        value: t.code,
        label: t.name,
      })),
    ],
    [data],
  );
  const edit = (k: number, p: Partial<Step>, touch = true) => {
    setSteps((o) => o.map((s) => (s.k === k ? { ...s, ...p } : s)));
    if (touch) setDirty(true);
  };
  const mutate = (fn: (o: Step[]) => Step[]) => {
    setSteps(fn);
    setDirty(true);
  };
  const move = (i: number, d: number) =>
    mutate((o) => {
      const n = [...o];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });

  // leaving with unsaved changes: BACK asks, closing / reloading the tab gets the browser prompt
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const close = async () => {
    if (
      dirty &&
      !(await confirm({
        title: "UNSAVED CHANGES",
        message: "มีการแก้ไขที่ยังไม่บันทึก ต้องการออกโดยไม่บันทึกใช่หรือไม่",
        ok: "DISCARD",
        danger: true,
      }))
    )
      return;
    router.push("/master/bom");
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const body = {
        perBox: perBox ? Number(perBox) : null,
        finalId: null,
        steps: steps.map((s) => ({
          withdrawKind: isPW(s.kanbanType) ? s.withdrawKind || null : null,
          itemPartId: isPW(s.kanbanType) && s.itemPartId ? Number(s.itemPartId) : null,
          motherCoil: isPW(s.kanbanType) && s.withdrawKind === "MAT" ? s.motherCoil || null : null,
          coilNo: isPW(s.kanbanType) && s.withdrawKind === "MAT" ? s.coilNo || null : null,
          qty: isPW(s.kanbanType) && s.withdrawKind !== "MAT" && s.qtyMode === "CUSTOM" && s.qty ? Number(s.qty) : null,
          qtyMode: isPW(s.kanbanType) && s.withdrawKind !== "MAT" ? s.qtyMode : null,
          machineType: isPI(s.kanbanType) ? s.machineType || null : null,
          kanbanId: s.kanbanId ? Number(s.kanbanId) : null,
          zoneId: null,
          stationId: null,
          kanbanType: s.kanbanType,
          machine: s.machine.trim(),
          material: s.material.trim(),
          partB: s.partB.trim(),
          process: s.process.trim(),
          output: s.output,
          condition: s.condition.trim(),
          remark: s.remark.trim(),
          lines: s.lines
            .map((l) => ({ detail: l.detail.trim() }))
            .filter((l) => l.detail),
        })),
      };
      const r = await api<{ message: string }>(`/master/bom/${id}/routing`, {
        method: "PUT",
        body,
      });
      toast.show("SUCCESS", r.message, "ok");
      setDirty(false);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const h = data?.head;
  const ro = !canEdit;
  return (
    <PageBody>
      <PageHeader
        icon="/icons/ProductControl.png"
        title="PROCESS ROUTING"
        subtitle={
          h
            ? `MASTER DATA • PRODUCT STRUCTURE (BOM) • ${h.partA ?? "-"} · ${h.partName ?? ""}`
            : "MASTER DATA • PRODUCT STRUCTURE (BOM)"
        }
        actions={
          <>
            <button
              type="button"
              className="wof-back"
              onClick={close}
              aria-label="BACK"
              title="BACK"
            >
              <svg
                viewBox="0 0 24 24"
                className="wof-back-ic"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="m14 6-6 6 6 6" />
              </svg>
              <span>BACK</span>
            </button>
            {!ro && (
              <button
                className="btn bg-accent"
                disabled={busy || !data || !dirty}
                onClick={save}
              >
                {busy ? "SAVING..." : dirty ? "SAVE" : "SAVED"}
              </button>
            )}
          </>
        }
      />
      <Reveal i={0}>
        <Card>
          {!data ? (
            failed ? (
              <p className="py-8 text-center text-ink-soft">โหลดข้อมูลไม่สำเร็จ</p>
            ) : (
              <Loading compact />
            )
          ) : (
            <div className="grid gap-3">
              <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span className="font-mono font-bold">{h?.partA ?? "-"}</span>
                <span className="mx-2 text-ink-soft">·</span>
                <span className="font-mono">{h?.partNo ?? "-"}</span>
                <span className="mx-2 text-ink-soft">·</span>
                <span className="font-semibold">{h?.partName ?? "-"}</span>
                {h?.customer && (
                  <span className="ml-2 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-extrabold text-accent">
                    {h.customer}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="PER BOX (PCS)">
                  <input
                    className="field font-mono"
                    inputMode="numeric"
                    readOnly={ro}
                    value={perBox}
                    placeholder={h?.packSize ? `PACK SIZE ${h.packSize}` : "PACK SIZE"}
                    onChange={(e) => {
                      setPerBox(e.target.value.replace(/\D/g, "").slice(0, 6));
                      setDirty(true);
                    }}
                  />
                </Field>
              </div>

              {steps.length === 0 && (
                <p className="py-6 text-center text-ink-soft">
                  ยังไม่มีขั้นตอน{ro ? "" : " กด + ADD STEP เพื่อเริ่ม"}
                </p>
              )}

              <ol className="relative grid gap-3">
                {steps.length > 1 && (
                  <span
                    aria-hidden
                    className="absolute bottom-6 left-[17px] top-6 w-0.5 bg-line"
                  />
                )}
                {steps.map((s, i) => (
                  <li key={s.k} className="relative flex gap-3">
                    <span className="z-[1] grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-extrabold text-white shadow-sm">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface">
                      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          aria-expanded={s.open}
                          onClick={() => edit(s.k, { open: !s.open }, false)}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className={`size-4 shrink-0 text-ink-soft transition-transform duration-200 motion-reduce:transition-none ${s.open ? "rotate-90" : ""}`}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            strokeLinecap="round"
                            aria-hidden
                          >
                            <path d="M9 6l6 6-6 6" />
                          </svg>
                          <span className="truncate font-bold">
                            {s.process ||
                              typeOpts.find(
                                (t) => t.value === s.kanbanType && t.value,
                              )?.label ||
                              `STEP ${i + 1}`}
                          </span>
                          {s.machine && (
                            <span className="hidden truncate font-mono text-xs text-ink-soft sm:inline">
                              {s.machine}
                            </span>
                          )}
                          {s.output === "FG" && (
                            <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-extrabold text-accent">
                              FG
                            </span>
                          )}
                        </button>
                        {!ro && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              className="btn-ghost !px-2 !py-1 text-xs"
                              title="MOVE UP"
                              aria-label="MOVE UP"
                              disabled={i === 0}
                              onClick={() => move(i, -1)}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="btn-ghost !px-2 !py-1 text-xs"
                              title="MOVE DOWN"
                              aria-label="MOVE DOWN"
                              disabled={i === steps.length - 1}
                              onClick={() => move(i, 1)}
                            >
                              ▼
                            </button>
                            <button
                              type="button"
                              className="btn-ghost !px-2 !py-1 text-xs text-danger"
                              title="REMOVE STEP"
                              aria-label="REMOVE STEP"
                              onClick={() =>
                                mutate((o) => o.filter((x) => x.k !== s.k))
                              }
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                      <div
                        className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${s.open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                      >
                        <div
                          className={
                            s.open ? "min-h-0" : "min-h-0 overflow-hidden"
                          }
                          inert={!s.open}
                        >
                          <div className="grid grid-cols-1 gap-3 border-t border-line px-3 py-3 sm:grid-cols-2">
                            <Field label="KANBAN TYPE">
                              {ro ? (
                                <input
                                  className="field"
                                  readOnly
                                  value={
                                    typeOpts.find(
                                      (t) => t.value === s.kanbanType,
                                    )?.label ?? s.kanbanType
                                  }
                                />
                              ) : (
                                <Select
                                  ariaLabel="KANBAN TYPE"
                                  value={s.kanbanType}
                                  onChange={(v) => edit(s.k, { kanbanType: v, kanbanId: "", kanbanFlow: null })}
                                  options={typeOpts}
                                />
                              )}
                            </Field>
                            {s.kanbanType && (
                              <Field label="KANBAN" note={s.kanbanId ? undefined : "เลือก Kanban ที่มีอยู่ (สร้าง / ตั้ง FLOW ที่ Kanban Management)"}>
                                <ComboBox
                                  ariaLabel="KANBAN"
                                  value={s.kanbanId}
                                  onChange={(v) => edit(s.k, { kanbanId: v, kanbanFlow: kanbanOpts.flow(v) })}
                                  options={kanbanOpts.of(s.kanbanType)}
                                  disabled={ro}
                                  placeholder="เลือก KANBAN"
                                  mono
                                />
                                {s.kanbanId && (
                                  <span className="flex flex-wrap items-center gap-1 pt-1">
                                    {s.kanbanFlow === null ? (
                                      <span className="text-xs text-ink-soft">กดบันทึกเพื่อดู FLOW ของ Kanban นี้</span>
                                    ) : s.kanbanFlow.length === 0 ? (
                                      <span className="text-xs font-semibold text-danger">Kanban นี้ยังไม่ได้ตั้ง FLOW ที่ Kanban Management</span>
                                    ) : (
                                      s.kanbanFlow.map((f, fi) => (
                                        <span key={fi} className="inline-flex items-center gap-1 text-[11px] font-bold">
                                          {fi > 0 && <span className="text-ink-soft">→</span>}
                                          <span className="rounded-md bg-surface-2 px-1.5 py-0.5">{f.zone} › {f.point}</span>
                                        </span>
                                      ))
                                    )}
                                  </span>
                                )}
                              </Field>
                            )}
                            {isPW(s.kanbanType) && (
                              <>
                                <Field label="WITHDRAW">
                                  <div className="inline-flex w-fit flex-wrap overflow-hidden rounded-lg border border-line" role="group" aria-label="WITHDRAW">
                                    {KINDS.map((o) => (
                                      <button
                                        key={o}
                                        type="button"
                                        disabled={ro}
                                        aria-pressed={s.withdrawKind === o}
                                        onClick={() => s.withdrawKind !== o && edit(s.k, { withdrawKind: o, itemPartId: "", itemLabel: "", packSize: 0, motherCoil: "", coilNo: "", qty: "", qtyMode: "STD" })}
                                        className={`px-3 py-1.5 text-xs font-extrabold transition-colors ${s.withdrawKind === o ? "bg-accent text-white" : "bg-surface text-ink-soft hover:bg-surface-2"}`}
                                      >
                                        {o}
                                      </button>
                                    ))}
                                  </div>
                                </Field>
                                <Field label="ITEM">
                                  {s.withdrawKind ? (
                                    <ItemPicker
                                      kind={s.withdrawKind}
                                      label={s.itemLabel}
                                      disabled={ro}
                                      onPick={(it) => {
                                        edit(s.k, { itemPartId: String(it.partId), itemLabel: [it.code, it.name].filter(Boolean).join(" · "), packSize: it.packSize ?? 0, motherCoil: "", coilNo: "", ...(s.withdrawKind === "MAT" ? { material: it.code, partB: "" } : { partB: it.code, material: "" }) });
                                        if (s.withdrawKind === "MAT") loadCoils(String(it.partId));
                                      }}
                                    />
                                  ) : (
                                    <input className="field" readOnly placeholder="เลือกประเภทที่เบิกก่อน" />
                                  )}
                                </Field>
                                {s.withdrawKind === "MAT" && s.itemPartId && (
                                  <CoilFields
                                    coils={coils[s.itemPartId]}
                                    mother={s.motherCoil}
                                    coil={s.coilNo}
                                    ro={ro}
                                    onChange={(p) => edit(s.k, p)}
                                  />
                                )}
                                {s.withdrawKind && s.withdrawKind !== "MAT" && (
                                  <>
                                    <Field label="QTY MODE">
                                      <div className="inline-flex w-fit overflow-hidden rounded-lg border border-line" role="group" aria-label="QTY MODE">
                                        {(["STD", "CUSTOM"] as const).map((o) => (
                                          <button key={o} type="button" disabled={ro} aria-pressed={s.qtyMode === o} onClick={() => edit(s.k, { qtyMode: o })} className={`px-4 py-1.5 text-xs font-extrabold transition-colors ${s.qtyMode === o ? "bg-accent text-white" : "bg-surface text-ink-soft hover:bg-surface-2"}`}>
                                            {o}
                                          </button>
                                        ))}
                                      </div>
                                    </Field>
                                    <Field label="QTY" note={s.qtyMode === "STD" ? "STD = PACK SIZE ของรายการ" : undefined}>
                                      {s.qtyMode === "STD" ? (
                                        <input className="field font-mono" readOnly value={s.packSize ? String(s.packSize) : "-"} />
                                      ) : (
                                        <input className="field font-mono" inputMode="decimal" readOnly={ro} value={s.qty} onChange={(e) => edit(s.k, { qty: e.target.value.replace(/[^\d.]/g, "").slice(0, 10) })} />
                                      )}
                                    </Field>
                                  </>
                                )}
                              </>
                            )}
                            {isPI(s.kanbanType) && (
                              <>
                                <Field label="MACHINE TYPE">
                                  {ro ? (
                                    <input className="field" readOnly value={s.machineType || "-"} />
                                  ) : (
                                    <Select ariaLabel="MACHINE TYPE" value={s.machineType} onChange={(v) => edit(s.k, { machineType: v })} options={typeOptsM} />
                                  )}
                                </Field>
                                <Field label="MACHINE">
                                  <ComboBox
                                    ariaLabel="MACHINE"
                                    value={s.machine}
                                    onChange={(v) => pickMachine(s.k, v)}
                                    options={machOptsOf(s.machineType)}
                                    disabled={ro}
                                    free={(t) => t.trim() || null}
                                    placeholder="เลือกหรือพิมพ์เครื่องจักร"
                                    mono
                                  />
                                </Field>
                                <Field label="STD SETUP TIME (MIN.)">
                                  <input className="field font-mono" readOnly value={data.options.machines.find((m) => m.code === s.machine)?.setupMin ?? "-"} />
                                </Field>
                              </>
                            )}
                            {!isPW(s.kanbanType) && !isPI(s.kanbanType) && (
                              <>
                                <Field label="MACHINE">
                                  <ComboBox ariaLabel="MACHINE" value={s.machine} onChange={(v) => edit(s.k, { machine: v })} options={machOptsOf("")} disabled={ro} free={(t) => t.trim() || null} placeholder="เลือกหรือพิมพ์เครื่องจักร" mono />
                                </Field>
                                <Field label="MATERIAL">
                                  <input className="field" readOnly={ro} value={s.material} maxLength={100} onChange={(e) => edit(s.k, { material: e.target.value })} placeholder="เหล็ก (รหัสหรือชื่อ)" />
                                </Field>
                                <Field label="PART B">
                                  <input className="field" readOnly={ro} value={s.partB} maxLength={100} onChange={(e) => edit(s.k, { partB: e.target.value })} />
                                </Field>
                              </>
                            )}
                            <Field label="PROCESS">
                              <input
                                className="field"
                                readOnly={ro}
                                value={s.process}
                                maxLength={100}
                                onChange={(e) =>
                                  edit(s.k, { process: e.target.value })
                                }
                              />
                            </Field>
                            <Field label="OUTPUT">
                              <div
                                className="inline-flex w-fit overflow-hidden rounded-lg border border-line"
                                role="group"
                                aria-label="OUTPUT"
                              >
                                {(["WIP", "FG"] as const).map((o) => (
                                  <button
                                    key={o}
                                    type="button"
                                    disabled={ro}
                                    aria-pressed={s.output === o}
                                    onClick={() => edit(s.k, { output: o })}
                                    className={`px-4 py-1.5 text-xs font-extrabold transition-colors ${s.output === o ? "bg-accent text-white" : "bg-surface text-ink-soft hover:bg-surface-2"}`}
                                  >
                                    {o}
                                  </button>
                                ))}
                              </div>
                            </Field>
                            <Field label="CONDITION" className="sm:col-span-2">
                              <textarea
                                className="field min-h-[64px]"
                                readOnly={ro}
                                value={s.condition}
                                maxLength={1000}
                                onChange={(e) =>
                                  edit(s.k, { condition: e.target.value })
                                }
                              />
                            </Field>
                            <Field label="REMARK" className="sm:col-span-2">
                              <input
                                className="field"
                                readOnly={ro}
                                value={s.remark}
                                maxLength={500}
                                onChange={(e) =>
                                  edit(s.k, { remark: e.target.value })
                                }
                              />
                            </Field>
                            <div className="grid gap-2 sm:col-span-2">
                              <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">
                                DETAIL
                              </span>
                              {s.lines.map((l) => (
                                <div
                                  key={l.k}
                                  className="flex items-center gap-2"
                                >
                                  <input
                                    className="field flex-1"
                                    readOnly={ro}
                                    aria-label="DETAIL"
                                    value={l.detail}
                                    maxLength={500}
                                    onChange={(e) =>
                                      edit(s.k, {
                                        lines: s.lines.map((x) =>
                                          x.k === l.k
                                            ? { ...x, detail: e.target.value }
                                            : x,
                                        ),
                                      })
                                    }
                                  />
                                  {!ro && (
                                    <button
                                      type="button"
                                      className="btn-ghost !px-2 !py-1 text-xs text-danger"
                                      aria-label="REMOVE DETAIL"
                                      title="REMOVE DETAIL"
                                      onClick={() =>
                                        edit(s.k, {
                                          lines: s.lines.filter(
                                            (x) => x.k !== l.k,
                                          ),
                                        })
                                      }
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              ))}
                              {!ro && s.lines.length < 50 && (
                                <button
                                  type="button"
                                  className="btn-ghost w-fit !px-3 !py-1 text-xs"
                                  onClick={() =>
                                    edit(s.k, {
                                      lines: [
                                        ...s.lines,
                                        { k: nk(), detail: "" },
                                      ],
                                    })
                                  }
                                >
                                  + DETAIL
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>

              {!ro && (
                <div className="flex flex-wrap items-center gap-2">
                  {steps.length < 100 && (
                    <button
                      type="button"
                      className="btn-ghost w-fit"
                      onClick={() => mutate((o) => [...o, blank()])}
                    >
                      + ADD STEP
                    </button>
                  )}
                  {/* second SAVE at the bottom: long routings need no scroll back up */}
                  <button
                    className="btn bg-accent ml-auto"
                    disabled={busy || !dirty}
                    onClick={save}
                  >
                    {busy ? "SAVING..." : dirty ? "SAVE" : "SAVED"}
                  </button>
                </div>
              )}
            </div>
          )}
        </Card>
      </Reveal>
    </PageBody>
  );
}


// ITEM search (type a code or name): own list because the server does the word-split search (top 30) · results drop in below the box
function ItemPicker({ kind, label, disabled, onPick }: { kind: string; label: string; disabled: boolean; onPick: (it: Item) => void }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [list, setList] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const q = useDebounced(text.trim(), 250);
  useEffect(() => {
    if (!typing) return;
    let live = true;
    api<Item[]>("/master/bom/items", { query: { kind, q } })
      .then((r) => live && setList(r))
      .catch(() => live && setList([]))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [kind, q, typing]);
  return (
    <div className="relative">
      <input
        className="field"
        aria-label="ITEM"
        readOnly={disabled}
        value={typing ? text : label}
        placeholder="พิมพ์รหัสหรือชื่อเพื่อค้นหา"
        onFocus={() => {
          setText("");
          setTyping(true);
          setLoading(true);
        }}
        onBlur={() => setTimeout(() => setTyping(false), 150)}
        onChange={(e) => {
          setText(e.target.value);
          setLoading(true);
        }}
      />
      {typing && !disabled && (
        <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-line bg-surface p-1 shadow-lg" role="listbox">
          {list.length === 0 && <li className="px-3 py-2 text-xs text-ink-soft">{loading ? "กำลังค้นหา..." : "ไม่พบรายการ"}</li>}
          {list.map((it) => (
            <li key={it.partId}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="flex w-full items-baseline gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-surface-2"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(it);
                  setTyping(false);
                }}
              >
                <span className="font-mono font-bold">{it.code}</span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{it.name}</span>
                {it.packSize ? <span className="text-[11px] font-bold text-ink-soft">x{it.packSize}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// MAT withdrawal: MOTHER COIL (whole mother = all child coils) then COIL NO · KG shown
function CoilFields({ coils, mother, coil, ro, onChange }: { coils: Coil[] | undefined; mother: string; coil: string; ro: boolean; onChange: (p: Partial<Step>) => void }) {
  const list = coils ?? [];
  const mothers = [...new Set(list.map((c) => c.motherCoil).filter((x): x is string => !!x))];
  const kids = list.filter((c) => !mother || c.motherCoil === mother);
  const cur = list.find((c) => c.coilNo === coil);
  const motherKg = list.filter((c) => c.motherCoil === mother).reduce((a, c) => a + (c.weightKg ?? 0), 0);
  return (
    <>
      <Field label="MOTHER COIL" note={coils ? undefined : "กำลังโหลดคอยล์..."}>
        <ComboBox ariaLabel="MOTHER COIL" value={mother} onChange={(v) => onChange({ motherCoil: v, coilNo: "" })} options={mothers.map((m) => ({ value: m, label: m }))} disabled={ro} placeholder="เลือก MOTHER COIL (ทั้งแม่ม้วน)" mono />
      </Field>
      <Field label="COIL NO" note={cur ? `${(cur.weightKg ?? 0).toLocaleString()} KG${cur.status ? ` · ${cur.status}` : ""}` : mother && !coil ? `ทั้งแม่ม้วน ${motherKg.toLocaleString()} KG` : undefined}>
        <ComboBox ariaLabel="COIL NO" value={coil} onChange={(v) => onChange({ coilNo: v })} options={kids.map((c) => ({ value: c.coilNo, label: c.coilNo, sub: c.weightKg != null ? `${c.weightKg.toLocaleString()} KG` : undefined }))} disabled={ro} placeholder="เลือก COIL NO" mono />
      </Field>
    </>
  );
}
