"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { RowAction, RowActions } from "@/components/button-action/RowAction";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { api } from "@/lib/api";
import { stamp } from "@/lib/format";
import { useDebounced } from "@/lib/useDebounced";
import { PartDocs } from "./PartDocs";
import { Seg, SetupFields, WithdrawFields, type KItem, type KMachines } from "./TypeFields";
import { describe, FormulaModal } from "./FormulaModal";
import { formulaOf, KanbanCard, n0, PartImg, Rise, TypePill, useKanbanData, useParts, useRun, type Kanban, type Part } from "./shared";

// 🧩 KANBAN › KANBAN MANAGEMENT
//   SUB KANBAN only (no flow): form (part picture left · job data · card preview like the Pick List) -> SAVE; the MAIN Kanban tab links these to its flow steps
//     CUSTOMER filters the parts · PART (PART A + PART B) / PART NO / PRODUCT NAME = one Part Information row: pick one = the other two + picture + PACKING fill in
//     สูตรคำนวณ KANBAN (⚙ FORMULAS, like Max-Min): the order qty -> number of cards is worked out by the picked formula when the order is placed
//   table: row click = preview · ACTION = view / edit / delete (server checks rights again) · MAIN rows hidden
type Form = { code: string; partId: number | null; customer: string; perBox: string; formulaId: string; zone: string; subZone: string; kanbanType: string; withdrawKind: string; machineName: string; machineCode: string; itemLabel: string };
const EMPTY: Form = { code: "", partId: null, customer: "", perBox: "", formulaId: "", zone: "", subZone: "", kanbanType: "PRODUCTION", withdrawKind: "", machineName: "", machineCode: "", itemLabel: "" };
type KType = { code: string; name: string; sortOrder: number; isActive: boolean };
const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : 0);
const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();

/** the SETTINGS gear of Store (Max-Min) cards · spins on hover via .gear-btn */
const Gear = () => (
  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <g strokeWidth="1.5" strokeLinecap="round" stroke="currentColor">
      <circle r="2.5" cy="10" cx="10" />
      <path fillRule="evenodd" clipRule="evenodd" d="m8.39079 2.80235c.53842-1.51424 2.67991-1.51424 3.21831-.00001.3392.95358 1.4284 1.40477 2.3425.97027 1.4514-.68995 2.9657.82427 2.2758 2.27575-.4345.91407.0166 2.00334.9702 2.34248 1.5143.53842 1.5143 2.67996 0 3.21836-.9536.3391-1.4047 1.4284-.9702 2.3425.6899 1.4514-.8244 2.9656-2.2758 2.2757-.9141-.4345-2.0033.0167-2.3425.9703-.5384 1.5142-2.67989 1.5142-3.21831 0-.33914-.9536-1.4284-1.4048-2.34247-.9703-1.45148.6899-2.96571-.8243-2.27575-2.2757.43449-.9141-.01669-2.0034-.97028-2.3425-1.51422-.5384-1.51422-2.67994.00001-3.21836.95358-.33914 1.40476-1.42841.97027-2.34248-.68996-1.45148.82427-2.9657 2.27575-2.27575.91407.4345 2.00333-.01669 2.34247-.97026z" />
    </g>
  </svg>
);

export default function SetKanban() {
  const toast = useToast();
  const dlg = useDialogs();
  const run = useRun();
  const { data, reload } = useKanbanData();
  const parts = useParts();
  const [customers, setCustomers] = useState<{ code: string; name: string | null; isActive: boolean }[]>([]);
  const [f, setF] = useState<Form>(EMPTY);
  const [row, setRow] = useState<Kanban | null>(null);
  const [view, setView] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const q = useDebounced(key, 200);
  const [types, setTypes] = useState<KType[]>([]);
  const [typeF, setTypeF] = useState("ALL");
  const [machines, setMachines] = useState<KMachines | null>(null);
  const [item, setItem] = useState<KItem | null>(null); // picked WITHDRAWAL item (FG shows its model / code / packing)
  const [prodKind, setProdKind] = useState<"WIP" | "FG">("FG"); // สั่งผลิต: WIP = PART B, FG = PART A
  const [next, setNext] = useState<{ code: string | null; message?: string }>({ code: null });
  const formRef = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Form>) => setF((o) => ({ ...o, ...p }));

  useEffect(() => {
    api<KType[]>("/kanban/types").then(setTypes).catch(() => setTypes([]));
  }, []);
  useEffect(() => {
    api<KMachines>("/kanban/machines").then(setMachines).catch(() => setMachines(null));
  }, []);
  useEffect(() => {
    api<{ rows: { code: string; name: string | null; isActive: boolean }[] }>("/master/customers")
      .then((r) => setCustomers(r.rows))
      .catch(() => setCustomers([]));
  }, []);

  // KANBAN CODE is made by the server: preview follows type + zone / customer / machine (new Kanban only)
  const codeKey = useDebounced(`${f.kanbanType}|${f.zone}|${f.customer}|${f.machineCode}`, 250);
  useEffect(() => {
    if (row) return;
    const [type, zone, customer, machine] = codeKey.split("|");
    let live = true;
    api<{ code: string | null; message?: string }>("/kanban/next-code", { query: { type, zone, customer, machine } })
      .then((r) => live && setNext(r))
      .catch(() => live && setNext({ code: null }));
    return () => {
      live = false;
    };
  }, [codeKey, row]);

  const can = data?.can ?? { add: false, edit: false, delete: false };
  const all = useMemo(() => (data?.kanbans ?? []).filter((k) => !(k as Kanban & { isMain?: boolean }).isMain), [data]);
  const rows = useMemo(() => {
    const t = q.trim().toUpperCase();
    return all.filter((k) => (typeF === "ALL" || k.kanbanType === typeF) && (!t || [k.code, k.partA, k.partNo, k.name, k.customer, k.zone].some((v) => (v ?? "").toUpperCase().includes(t))));
  }, [all, q, typeF]);
  // SETUP is not created here any more (setup comes from the BOM machine); an old SETUP row still shows its own type
  const subTypes = useMemo(() => types.filter((x) => x.code !== "MAIN" && (x.code !== "SETUP" || f.kanbanType === "SETUP")), [types, f.kanbanType]);
  const typeName = (c: string) => types.find((x) => x.code === c)?.name ?? c;
  const typeOpts = useMemo(() => [{ value: "ALL", label: `ALL ประเภท (${n0(all.length)})` }, ...subTypes.map((x) => ({ value: x.code, label: `${x.name} (${n0(all.filter((k) => k.kanbanType === x.code).length)})` }))], [subTypes, all]);
  const custOpts = useMemo(() => customers.filter((c) => c.isActive || c.code === f.customer).map((c) => ({ value: c.code, label: c.code, sub: c.name ?? undefined })), [customers, f.customer]);
  const zoneOpts = useMemo(() => (data?.options.zones ?? []).map((z) => ({ value: z, label: z, sub: data?.options.zoneInfo.find((x) => x.code === z)?.name ?? undefined })), [data]);
  const formulas = useMemo(() => data?.formulas ?? [], [data]);
  const fxOpts = useMemo(() => formulas.map((x) => ({ value: String(x.id), label: x.name, sub: (x.isDefault ? "DEFAULT · " : "") + describe(x) })), [formulas]);
  const fx = formulas.find((x) => String(x.id) === f.formulaId) ?? formulaOf(null, formulas);

  // parts of the picked customer (none picked = all) · each field shows its own text, the other two as the hint
  const part = useMemo(() => parts?.find((p) => p.id === f.partId) ?? null, [parts, f.partId]);
  const pool = useMemo(() => (parts ?? []).filter((p) => (!f.customer || same(p.customer, f.customer)) && p.kind === (prodKind === "WIP" ? "B" : "A")), [parts, f.customer, prodKind]);
  const opts = useMemo(() => {
    const mk = (label: (p: Part) => string, sub: (p: Part) => string) => pool.filter((p) => label(p)).map((p) => ({ value: String(p.id), label: label(p), sub: sub(p) }));
    return {
      a: mk((p) => p.partA, (p) => [`PART ${p.kind}`, p.partNo, p.name, f.customer ? "" : p.customer].filter(Boolean).join(" · ")),
      no: mk((p) => p.partNo, (p) => [p.partA, p.name].filter(Boolean).join(" · ")),
      name: mk((p) => p.name, (p) => [p.partA, p.partNo].filter(Boolean).join(" · ")),
    };
  }, [pool, f.customer]);
  // pick a part = PART / PART NO / PRODUCT NAME + picture + PACKING (PackSize) follow · empty customer takes the part's customer
  const pickPart = (v: string) => {
    const p = parts?.find((x) => String(x.id) === v);
    if (!p) return set({ partId: null });
    set({
      partId: p.id,
      ...(p.packing > 0 ? { perBox: String(p.packing) } : {}),
      ...(!f.customer && p.customer && customers.some((c) => same(c.code, p.customer)) ? { customer: customers.find((c) => same(c.code, p.customer))!.code } : {}),
    });
  };
  // KANBAN TYPE first: the form below follows it; a changed type clears the fields of the old one (the item = the part of a WITHDRAWAL)
  const pickType = (v: string) => {
    if (v === f.kanbanType) return;
    setItem(null);
    setProdKind("FG");
    set({ kanbanType: v, withdrawKind: v === "WITHDRAWAL" ? "MAT" : "", machineName: "", machineCode: "", itemLabel: "", partId: null, perBox: "", formulaId: "", ...(v === "SETUP" ? { customer: "" } : {}) });
  };
  // picker shows ONLY the product name (FG list = PART A, so its code)
  const pickItem = (it: KItem) => {
    setItem(it);
    set({ partId: it.partId, itemLabel: f.withdrawKind === "FG" || f.withdrawKind === "WIP" ? it.code : it.name ?? it.code });
  };
  // another customer = the picked part no longer fits -> clear it
  const pickCustomer = (v: string) => {
    if (f.kanbanType === "WITHDRAWAL") setItem(null);
    set({ customer: v, ...(f.kanbanType === "WITHDRAWAL" ? { partId: null, itemLabel: "" } : part && v && !same(part.customer, v) ? { partId: null } : {}) });
  };
  // another zone = a picked machine of a different zone is dropped
  const pickZone = (v: string) => {
    const m = machines?.machines.find((x) => x.code === f.machineCode);
    set({ zone: v, ...(v !== f.zone ? { subZone: "" } : {}), ...(m && v && (m.zone ?? "").toUpperCase() !== v.toUpperCase() ? { machineCode: "", machineName: "" } : {}) });
  };
  // SUB ZONE = Model Line sub zones of the picked ZONE (a saved one the master no longer has stays selectable)
  const subOpts = useMemo(() => {
    const names = (data?.options.subZones ?? []).filter((x) => x.zone === f.zone).map((x) => x.name);
    if (f.subZone && !names.includes(f.subZone)) names.push(f.subZone);
    return names.length ? [{ value: "", label: "- ทั้ง ZONE -" }, ...names.map((x) => ({ value: x, label: x }))] : [];
  }, [data, f.zone, f.subZone]);
  const setupM = f.kanbanType === "SETUP" ? machines?.machines.find((x) => x.code === f.machineCode) : undefined;
  const codeShown = row ? f.code : next.code ?? "";

  const ro = view;
  const showForm = can.add || !!row;

  // preview = what is on the form now (old Kanban without a part keeps its saved names)
  const preview = {
    code: codeShown,
    partId: f.partId,
    partA: f.kanbanType === "SETUP" ? f.machineCode || null : f.kanbanType === "WITHDRAWAL" ? item?.partA ?? item?.code ?? (row && f.partId ? row.partA : null) : part?.partA ?? (row && !f.partId ? row.partA : null),
    partNo: f.kanbanType === "SETUP" ? null : f.kanbanType === "WITHDRAWAL" ? item?.partNo ?? (row && f.partId ? row.partNo : null) : part?.partNo ?? (row && !f.partId ? row.partNo : null),
    name: f.kanbanType === "SETUP" ? setupM?.name ?? "" : f.kanbanType === "WITHDRAWAL" ? item?.name ?? (row && f.partId ? row.name : "") : part?.name ?? (row && !f.partId ? row.name : ""),
    customer: f.customer || null,
    zone: f.zone || null,
    subZone: f.subZone || null,
    perBox: f.kanbanType === "PRODUCTION" ? int(f.perBox) : 0,
    formula: f.kanbanType === "PRODUCTION" ? fx?.name ?? null : null,
  };

  function reset() {
    setRow(null);
    setView(false);
    setF(EMPTY);
    setProdKind("FG");
    setItem(null);
  }
  function open(k: Kanban, asView: boolean) {
    setRow(k);
    setView(asView);
    setF({ code: k.code, partId: k.partId, customer: k.customer ?? "", perBox: String(k.perBox), formulaId: k.formulaId ? String(k.formulaId) : "", zone: k.zone ?? "", subZone: k.subZone ?? "", kanbanType: k.kanbanType || "PRODUCTION", withdrawKind: k.withdrawKind ?? "", machineName: machines?.machines.find((x) => x.code === k.machineCode)?.name ?? "", machineCode: k.machineCode ?? "", itemLabel: k.withdrawKind === "FG" || k.withdrawKind === "WIP" ? k.partA ?? "" : k.name ?? "" });
    setProdKind(parts?.find((p) => p.id === k.partId)?.kind === "B" ? "WIP" : "FG");
    setItem(k.kanbanType === "WITHDRAWAL" && k.partId ? { partId: k.partId, code: k.partA ?? "", name: k.name, packSize: k.perBox, unit: null, partA: k.partA, partNo: k.partNo } : null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function save() {
    const t = f.kanbanType;
    if (t === "WITHDRAWAL") {
      if (!f.zone) return toast.show("WARNING", "กรุณาเลือก ZONE (คลังที่ไปเบิก)", "warn");
      if (!f.withdrawKind) return toast.show("WARNING", "กรุณาเลือกประเภทที่เบิก (MAT / COMPONENT / WIP / FG)", "warn");
      if ((f.withdrawKind === "FG" || f.withdrawKind === "WIP") && !f.customer) return toast.show("WARNING", "กรุณาเลือก CUSTOMER (ใช้กรองรายการของ " + f.withdrawKind + ")", "warn");
      if (!f.partId) return toast.show("WARNING", "กรุณาเลือกรายการที่เบิก (" + (f.withdrawKind === "FG" ? "PART A" : f.withdrawKind === "WIP" ? "PART B" : "PRODUCT") + ")", "warn");
    } else if (t === "SETUP") {
      if (!f.zone) return toast.show("WARNING", "กรุณาเลือก ZONE ของเครื่องจักร", "warn");
      if (!f.machineCode) return toast.show("WARNING", "กรุณาเลือกเครื่องจักร (MACHINE)", "warn");
    } else {
      if (!f.partId) return toast.show("WARNING", "กรุณาเลือก PART / PART NO / PRODUCT NAME", "warn");
      if (!int(f.perBox)) return toast.show("WARNING", "PACKING ต้องเป็นจำนวนเต็มมากกว่า 0 (PART นี้ยังไม่มี PackSize ใน Part Information · กรอกเองได้)", "warn");
    }
    if (!row && !next.code) return toast.show("WARNING", next.message || "ยังสร้างรหัส KANBAN CODE ไม่ได้ · กรอกข้อมูลให้ครบก่อน", "warn");
    setBusy(true);
    const prod = t === "PRODUCTION";
    // shortcut: WITHDRAWAL / SETUP send perBox 1 (server stores 1, no packing / formula for them)
    const body = {
      code: row ? f.code : "", partId: t === "SETUP" ? null : f.partId, customer: t === "SETUP" ? null : f.customer || null, perBox: prod ? int(f.perBox) : 1, formulaId: prod && f.formulaId ? Number(f.formulaId) : null, zone: f.zone, subZone: f.subZone || null, kanbanType: t,
      withdrawKind: t === "WITHDRAWAL" ? f.withdrawKind || null : null,
      machineCode: t === "SETUP" ? f.machineCode || null : null,
    };
    const r = await run<{ id: number; message: string }>(row ? `/kanban/kanbans/${row.id}` : "/kanban/kanbans", row ? "PUT" : "POST", body);
    setBusy(false);
    if (!r) return;
    reset();
    await reload();
  }

  async function remove(k: Kanban) {
    if (k.used > 0) return toast.show("ลบไม่ได้", `Kanban ${k.code} มีประวัติการใช้งานแล้ว (สะสมยอด / รับยอด / สั่งผลิต)`, "warn");
    if (!(await dlg.confirm({ title: "DELETE KANBAN", message: `ลบ Kanban "${k.code}" (${k.partA ?? k.name}) ?`, ok: "DELETE", danger: true }))) return;
    if (await run(`/kanban/kanbans/${k.id}`, "DELETE")) {
      if (row?.id === k.id) reset();
      reload();
    }
  }

  const fld = (label: string, node: React.ReactNode, cls = "") => (
    <label className={`block min-w-0 ${cls}`}>
      <span className="mb-1 block text-[11px] font-extrabold uppercase text-ink-soft">{label}</span>
      {node}
    </label>
  );
  const partBox = (label: string, list: { value: string; label: string; sub?: string }[], has: boolean, aria: string) =>
    fld(
      label,
      <ComboBox
        value={f.partId && has ? String(f.partId) : ""}
        onChange={pickPart}
        options={list}
        disabled={ro || !parts}
        ariaLabel={aria}
        placeholder={!parts ? "กำลังโหลดรายการ PART…" : list.length ? `พิมพ์ค้นหา ${aria}` : f.customer ? `ลูกค้า ${f.customer} ยังไม่มี PART` : "ไม่มีรายการ PART"}
        mono={aria !== "PRODUCT NAME"}
      />,
    );

  return (
    <PageBody className="md-gray md-partner kb">
      <PageHeader
        icon="/icons/Kanban.png"
        title="KANBAN MANAGEMENT"
        subtitle="KANBAN ย่อย · สั่งเบิก / สั่ง Setup / สั่งผลิต · ใช้ผูกกับขั้นตอนใน Kanban หลัก"
        actions={
          data ? (
            <button type="button" className="gear-btn" onClick={() => setFxOpen(true)} title="สูตรคำนวณจำนวนใบ KANBAN จากจำนวนที่สั่งผลิต">
              <Gear />
              สูตรคำนวณ KANBAN
            </button>
          ) : undefined
        }
      />
      {!data ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-4">
          {showForm && (
            <Rise>
              <div ref={formRef} className="scroll-mt-4">
                <Card title={view ? `👁 VIEW KANBAN` : row ? `✏️ EDIT KANBAN` : "＋ CREATE KANBAN"} bodyClass="p-4 md:p-5">
                  <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] 2xl:grid-cols-[200px_minmax(0,1fr)_minmax(340px,400px)]">
                    <div className={`kb-photo mx-auto w-full max-w-[200px] ${preview.partId ? "has-img" : ""}`}>
                      {preview.partId ? (
                        <PartImg partId={preview.partId} />
                      ) : (
                        <div>
                          <b aria-hidden>📦</b>
                          <p className="mt-2 font-mono text-sm font-extrabold text-primary">{f.code || "KANBAN"}</p>
                          <p className="text-[11px] font-bold">รูปภาพงาน · เลือก PART แล้วแสดงเอง</p>
                        </div>
                      )}
                    </div>
                    <div className="grid content-start gap-3 sm:grid-cols-2">
                      {fld("KANBAN TYPE *", <Seg label="KANBAN TYPE" value={f.kanbanType} ro={ro || !!row} opts={subTypes.filter((x) => x.isActive || x.code === f.kanbanType).map((x) => ({ v: x.code, l: x.name }))} onPick={pickType} />, "sm:col-span-2")}
                      {fld("รหัสงาน (KANBAN CODE)", <div className="field select-none font-mono font-bold" aria-readonly="true">{codeShown || <span className="font-sans font-semibold text-ink-soft">{row ? "" : next.message || "ระบบสร้างให้อัตโนมัติ · เลือกข้อมูลให้ครบ"}</span>}</div>)}
                      {f.kanbanType === "PRODUCTION" && fld("CUSTOMER", <ComboBox value={f.customer} onChange={pickCustomer} options={custOpts} disabled={ro} ariaLabel="CUSTOMER" placeholder="พิมพ์ค้นหา / เลือกลูกค้า (กรอง PART ให้)" />)}
                      {fld(
                        f.kanbanType === "PRODUCTION" ? "ZONE" : "ZONE *",
                        <ComboBox
                          value={f.zone}
                          onChange={pickZone}
                          options={zoneOpts}
                          free={data.options.zoneMaster ? undefined : (t) => t.trim().toUpperCase().slice(0, 50) || null}
                          disabled={ro}
                          ariaLabel="ZONE"
                          placeholder={data.options.zoneMaster ? (zoneOpts.length ? "เลือก ZONE" : "ยังไม่มี ZONE · เพิ่มที่ Master Data") : "เลือก / พิมพ์ ZONE"}
                        />,
                      )}
                      {subOpts.length > 1 && fld("SUB ZONE", <ComboBox value={f.subZone} onChange={(v) => set({ subZone: v })} options={subOpts} disabled={ro} ariaLabel="SUB ZONE" placeholder="- ทั้ง ZONE -" />)}
                      {f.kanbanType === "WITHDRAWAL" && (
                        <WithdrawFields
                          kind={f.withdrawKind}
                          customer={f.customer}
                          itemLabel={f.itemLabel}
                          item={item}
                          ro={ro}
                          onKind={(k) => {
                            setItem(null);
                            set({ withdrawKind: k, partId: null, itemLabel: "", customer: "" });
                          }}
                          onItem={pickItem}
                        >
                          {fld("CUSTOMER *", <ComboBox value={f.customer} onChange={pickCustomer} options={custOpts} disabled={ro} ariaLabel="CUSTOMER" placeholder="พิมพ์ค้นหา / เลือกลูกค้า" />)}
                        </WithdrawFields>
                      )}
                      {f.kanbanType === "PRODUCTION" && (
                        <>
                          {fld("WIP / FG *", <Seg label="WIP / FG" value={prodKind} ro={ro} opts={[{ v: "WIP", l: "WIP" }, { v: "FG", l: "FG" }]} onPick={(v) => { setProdKind(v); if (part && part.kind !== (v === "WIP" ? "B" : "A")) set({ partId: null, perBox: "" }); }} />, "sm:col-span-2")}
                          {partBox(`PART *${part ? ` · PART ${part.kind}` : ""}`, opts.a, !!part?.partA, "PART")}
                          {partBox("PART NO", opts.no, !!part?.partNo, "PART NO")}
                          {partBox("PRODUCT NAME", opts.name, !!part?.name, "PRODUCT NAME")}
                        </>
                      )}
                      {f.kanbanType === "SETUP" && <SetupFields m={machines} zone={f.zone} machineName={f.machineName} machine={f.machineCode} ro={ro || !!row} onName={(n) => set({ machineName: n })} onMachine={(c, n) => set({ machineCode: c, ...(n ? { machineName: n } : {}) })} />}
                      {f.kanbanType === "PRODUCTION" && (
                        <>
                      {fld(
                        "PACKING (ชิ้น / กล่อง) *",
                        <input
                          className="field font-mono"
                          inputMode="numeric"
                          readOnly={ro}
                          value={f.perBox}
                          placeholder={part ? "PART นี้ยังไม่มี PackSize · กรอกเอง" : "เลือก PART แล้วดึง PACKING ให้เอง"}
                          onChange={(e) => set({ perBox: e.target.value.replace(/\D/g, "") })}
                        />,
                      )}
                      {fld(
                        "สูตรคำนวณ KANBAN *",
                        <div className="flex gap-2">
                          <div className="min-w-0 flex-1">
                            <ComboBox value={fx ? String(fx.id) : ""} onChange={(v) => set({ formulaId: v })} options={fxOpts} disabled={ro || !fxOpts.length} ariaLabel="สูตรคำนวณ KANBAN" placeholder={fxOpts.length ? "เลือกสูตร" : "ยังไม่มีสูตร (script 75)"} />
                          </div>
                          <button type="button" className="gear-btn shrink-0 self-center !px-2.5" onClick={() => setFxOpen(true)} aria-label="ตั้งค่าสูตรคำนวณ KANBAN" title="ตั้งค่าสูตร">
                            <Gear />
                          </button>
                        </div>,
                      )}
                      {fx && <p className="self-end pb-2 text-[11px] font-bold text-ink-soft">ƒx {describe(fx)} · ใช้ตอนสั่งผลิต</p>}
                        </>
                      )}
                      {row && f.kanbanType === "PRODUCTION" && !row.partId && !f.partId && <p className="text-xs font-bold text-warning sm:col-span-2">Kanban นี้สร้างก่อนมีช่อง PART · กรุณาเลือก PART ก่อนบันทึก (เดิม: {row.name})</p>}
                      {f.kanbanType !== "SETUP" && <PartDocs partId={f.partId} partLabel={part?.partA ?? item?.partA ?? part?.partNo ?? part?.name ?? ""} />}
                    </div>
                    {/* card preview (like the Pick List label preview) + creation steps */}
                    <div className="grid content-start gap-3 rounded-2xl border border-line/70 bg-[radial-gradient(120%_100%_at_100%_0%,#eff6ff,transparent_60%)] p-3 lg:col-span-2 2xl:col-span-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">KANBAN PREVIEW</p>
                      <div className="grid place-items-center">
                        <KanbanCard k={preview} stage={2} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col gap-3 border-t border-line/60 pt-4 lg:flex-row lg:items-center">
                    <span className="min-w-0 flex-1 text-xs font-bold text-ink-soft">
                      {row ? `UPDATE DATE ${stamp(row.updatedDate)}${row.updatedBy ? ` · ${row.updatedBy}` : ""}` : ""}
                    </span>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button type="button" className="btn-ghost min-w-[120px]" disabled={busy} onClick={reset}>
                        {row ? "✕ CLOSE" : "↺ RESET"}
                      </button>
                      {view ? (
                        can.edit && (
                          <button type="button" className="btn bg-accent min-w-[160px]" onClick={() => setView(false)}>
                            ✏ EDIT
                          </button>
                        )
                      ) : (
                        <button type="button" className={`btn min-w-[180px] ${row ? "bg-success" : "bg-accent"}`} disabled={busy} onClick={save}>
                          {busy ? "…" : row ? "💾 SAVE CHANGES" : "💾 SAVE"}
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              </div>
            </Rise>
          )}

          <Rise i={1}>
            <Card title={`ตาราง KANBAN • ${n0(rows.length)}`}>
              <div className="md-toolbar">
                <div className="w-[220px] max-w-full">
                  <Select value={typeF} onChange={setTypeF} ariaLabel="KANBAN TYPE" options={typeOpts} />
                </div>
                <SearchBox value={key} onChange={setKey} placeholder="ค้นหา CODE / PART / PART NO / PRODUCT / CUSTOMER / ZONE" className="md-search ml-auto w-[360px] max-w-full" />
              </div>
              {rows.length === 0 ? (
                <Empty>{all.length ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มีรายการ Kanban"}</Empty>
              ) : (
                <div className="overflow-auto">
                  <table data-stack className="data-table t-center kb-mt w-full">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="w-12 text-center">NO.</th>
                        <th>KANBAN</th>
                        <th>PART</th>
                        <th>PRODUCT NAME</th>
                        <th>PACKING · สูตร</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((k, i) => (
                        <tr key={k.id} className={`cursor-pointer ${row?.id === k.id ? "is-picked" : ""}`} title="คลิกเพื่อดู PREVIEW" onClick={() => row?.id !== k.id && open(k, true)}>
                          <td className="text-center">{i + 1}</td>
                          <td>
                            <b className="block whitespace-nowrap font-mono">{k.code}</b>
                            <TypePill type={k.kanbanType} name={typeName(k.kanbanType)} className="mt-1" />
                            {(k.withdrawKind || k.machineCode) && <span className="mt-0.5 block whitespace-nowrap font-mono text-[10px] font-extrabold text-ink-soft">{k.withdrawKind ?? k.machineCode}</span>}
                          </td>
                          <td className="text-left">
                            <span className="inline-flex items-center gap-2">
                              <span className="size-10 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-white p-0.5">
                                <PartImg partId={k.partId} className="size-full !text-lg" />
                              </span>
                              <span className="min-w-0">
                                <b className="block whitespace-nowrap font-mono">{k.partA || k.machineCode || "-"}</b>
                                <span className="block whitespace-nowrap font-mono text-[11px] font-bold text-ink-soft">{k.partNo || "-"}</span>
                              </span>
                            </span>
                          </td>
                          <td className="text-left font-semibold">
                            <span className="block min-w-[180px]">{k.name}</span>
                            <span className="text-[11px] font-bold text-ink-soft" title={k.customerName ?? undefined}>
                              {k.customer || "-"}
                              {k.zone ? ` · ${k.zone}` : ""}{k.subZone ? ` / ${k.subZone}` : ""}
                            </span>
                          </td>
                          <td>
                            {k.kanbanType === "PRODUCTION" ? (
                              <>
                                <b className="block font-mono">{n0(k.perBox)}</b>
                                <span className="text-[11px] font-bold text-ink-soft">{k.formulaName ?? "-"}</span>
                              </>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="kb-act">
                              <RowActions>
                                <RowAction kind="view" active={row?.id === k.id && view} onClick={() => (row?.id === k.id && view ? reset() : open(k, true))} />
                                {can.edit && !k.bomId && <RowAction kind="edit" active={row?.id === k.id && !view} onClick={() => (row?.id === k.id && !view ? reset() : open(k, false))} />}
                                {can.delete && !k.bomId && <RowAction kind="delete" title={k.used ? "มีประวัติการใช้งานแล้ว ลบไม่ได้" : "DELETE"} onClick={() => remove(k)} />}
                              </RowActions>
                              {k.bomId && (
                                <span className="kb-pill is-blue" title="สร้างอัตโนมัติจาก BOM ROUTING แก้ที่ MASTER DATA › PRODUCT STRUCTURE (BOM)">
                                  AUTO · BOM
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </Rise>
        </div>
      )}
      {fxOpen && data && <FormulaModal formulas={formulas} selectId={fx?.id} canEdit={can.edit} onClose={() => setFxOpen(false)} onChanged={reload} />}
    </PageBody>
  );
}
