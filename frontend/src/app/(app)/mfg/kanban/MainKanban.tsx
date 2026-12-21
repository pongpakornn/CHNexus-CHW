"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { RowAction, RowActions } from "@/components/button-action/RowAction";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { api } from "@/lib/api";
import { stamp } from "@/lib/format";
import { useDebounced } from "@/lib/useDebounced";
import { FlowPreview } from "./FlowPreview";
import { EYE, FLOW_ICON, FlowBtn, MainFlowModal } from "./MainFlowModal";
import { Seg } from "./TypeFields";
import { FlowChips, isReady, KanbanCard, n0, PartImg, ReadyPill, Rise, useKanbanData, useParts, useRun, type Kanban } from "./shared";

// 🧩 KANBAN › KANBAN หลัก: WIP / FG -> CUSTOMER -> PART (WIP = PART B · FG = PART A) -> code KB-<customer>-00001 -> SAVE + SET FLOW
//   table = MAIN kanbans only · READY = has a flow · ACTION = view / edit / SET FLOW / PREVIEW / delete
type Form = { partId: number | null; customer: string };
const EMPTY: Form = { partId: null, customer: "" };
const STATUSES = ["ALL", "READY", "NOT READY"] as const;
const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();

export default function MainKanban() {
  const toast = useToast();
  const dlg = useDialogs();
  const run = useRun();
  const { data, reload } = useKanbanData();
  const parts = useParts();
  const [customers, setCustomers] = useState<{ code: string; name: string | null; isActive: boolean }[]>([]);
  const [f, setF] = useState<Form>(EMPTY);
  const [kind, setKind] = useState<"WIP" | "FG">("FG");
  const [row, setRow] = useState<Kanban | null>(null);
  const [view, setView] = useState(false);
  const [flowFor, setFlowFor] = useState<number | null>(null);
  const [previewFor, setPreviewFor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const q = useDebounced(key, 200);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("ALL");
  const [next, setNext] = useState<{ code: string | null; message?: string }>({ code: null });
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ rows: { code: string; name: string | null; isActive: boolean }[] }>("/master/customers")
      .then((r) => setCustomers(r.rows))
      .catch(() => setCustomers([]));
  }, []);

  // KANBAN CODE is made by the server (smallest free number of the customer) · preview only, new Kanban only
  const codeKey = useDebounced(f.customer, 250);
  useEffect(() => {
    if (row || !codeKey) return;
    let live = true;
    api<{ code: string | null; message?: string }>("/kanban/next-code", { query: { type: "MAIN", customer: codeKey } })
      .then((r) => live && setNext(r))
      .catch(() => live && setNext({ code: null }));
    return () => {
      live = false;
    };
  }, [codeKey, row]);

  const can = data?.can ?? { add: false, edit: false, delete: false };
  const mains = useMemo(() => (data?.kanbans ?? []).filter((k) => k.isMain), [data]);
  const rows = useMemo(() => {
    const t = q.trim().toUpperCase();
    return mains.filter((k) => (status === "ALL" || (status === "READY") === isReady(k)) && (!t || [k.code, k.partA, k.partNo, k.name, k.customer].some((v) => (v ?? "").toUpperCase().includes(t))));
  }, [mains, q, status]);
  const counts = { ALL: mains.length, READY: mains.filter(isReady).length, "NOT READY": mains.filter((k) => !isReady(k)).length };
  const custOpts = useMemo(() => customers.filter((c) => c.isActive || c.code === f.customer).map((c) => ({ value: c.code, label: c.code, sub: c.name ?? undefined })), [customers, f.customer]);
  const part = useMemo(() => parts?.find((p) => p.id === f.partId) ?? null, [parts, f.partId]);
  const partOpts = useMemo(
    () =>
      (parts ?? [])
        .filter((p) => p.kind === (kind === "WIP" ? "B" : "A") && (!f.customer || same(p.customer, f.customer)) && p.partA)
        .map((p) => ({ value: String(p.id), label: p.partA, sub: [`PART ${p.kind}`, p.partNo, p.name, f.customer ? "" : p.customer].filter(Boolean).join(" · ") })),
    [parts, kind, f.customer],
  );
  const codeShown = row ? row.code : f.customer ? (next.code ?? "") : ""; // customer cleared -> no stale code
  const ro = view;
  const showForm = can.add || !!row;
  const kindOf = (k: Kanban) => (parts?.find((p) => p.id === k.partId)?.kind === "B" ? "WIP" : "FG");

  const flowK = mains.find((k) => k.id === flowFor) ?? null;
  const previewK = mains.find((k) => k.id === previewFor) ?? null;
  const stage: 0 | 1 | 2 = row ? (isReady(row) ? 2 : 1) : 0;
  const pv = {
    code: codeShown,
    partId: f.partId,
    partA: part?.partA ?? (row && !f.partId ? row.partA : null),
    partNo: part?.partNo ?? (row && !f.partId ? row.partNo : null),
    name: part?.name ?? (row && !f.partId ? row.name : ""),
    customer: f.customer || null,
    zone: null,
    perBox: part?.packing || 1,
    formula: null,
  };

  const pickKind = (v: "WIP" | "FG") => {
    setKind(v);
    if (part && part.kind !== (v === "WIP" ? "B" : "A")) setF((o) => ({ ...o, partId: null }));
  };
  // another customer = a picked part of a different customer is dropped · an empty customer takes the part's customer
  const pickCustomer = (v: string) => setF((o) => ({ ...o, customer: v, ...(part && v && !same(part.customer, v) ? { partId: null } : {}) }));
  const pickPart = (v: string) => {
    const p = parts?.find((x) => String(x.id) === v);
    if (!p) return setF((o) => ({ ...o, partId: null }));
    const c = customers.find((x) => same(x.code, p.customer));
    setF((o) => ({ ...o, partId: p.id, ...(!o.customer && c ? { customer: c.code } : {}) }));
  };

  function reset() {
    setRow(null);
    setView(false);
    setF(EMPTY);
    setNext({ code: null });
  }
  function open(k: Kanban, asView: boolean) {
    setRow(k);
    setView(asView);
    setKind(kindOf(k));
    setF({ partId: k.partId, customer: k.customer ?? "" });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function save() {
    if (!f.customer) return toast.show("WARNING", "กรุณาเลือก CUSTOMER", "warn");
    if (!f.partId) return toast.show("WARNING", `กรุณาเลือก PART (${kind === "WIP" ? "PART B" : "PART A"})`, "warn");
    if (!row && !next.code) return toast.show("WARNING", next.message || "ยังสร้างรหัส KANBAN CODE ไม่ได้ · เลือกข้อมูลให้ครบก่อน", "warn");
    setBusy(true);
    // shortcut: MAIN sends perBox from the part (server falls back to 1) · no zone / formula / type fields
    const body = { code: row ? row.code : "", partId: f.partId, customer: f.customer, perBox: part?.packing || 1, formulaId: null, zone: row?.zone ?? "", kanbanType: "MAIN", withdrawKind: null, machineCode: null };
    const r = await run<{ id: number; message: string }>(row ? `/kanban/kanbans/${row.id}` : "/kanban/kanbans", row ? "PUT" : "POST", body);
    setBusy(false);
    if (!r) return;
    const isNew = !row;
    reset();
    await reload();
    if (isNew) setFlowFor(r.id); // new MAIN kanban -> SET FLOW right away
  }

  async function remove(k: Kanban) {
    if (k.used > 0) return toast.show("ลบไม่ได้", `Kanban ${k.code} มีประวัติการใช้งานแล้ว`, "warn");
    if (!(await dlg.confirm({ title: "DELETE KANBAN หลัก", message: `ลบ Kanban หลัก "${k.code}" (${k.partA ?? k.name}) ?`, ok: "DELETE", danger: true }))) return;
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

  return (
    <div className="flex flex-col gap-4">
      {!data ? (
        <Loading />
      ) : (
        <>
          {showForm && (
            <Rise>
              <div ref={formRef} className="scroll-mt-4">
                <Card title={view ? "👁 VIEW KANBAN หลัก" : row ? "✏️ EDIT KANBAN หลัก" : "＋ CREATE KANBAN หลัก"} actions={row ? <ReadyPill ready={isReady(row)} /> : undefined} bodyClass="p-4 md:p-5">
                  <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] 2xl:grid-cols-[200px_minmax(0,1fr)_minmax(340px,400px)]">
                    <div className={`kb-photo mx-auto w-full max-w-[200px] ${pv.partId ? "has-img" : ""}`}>
                      {pv.partId ? (
                        <PartImg partId={pv.partId} />
                      ) : (
                        <div>
                          <b aria-hidden>📦</b>
                          <p className="mt-2 font-mono text-sm font-extrabold text-primary">KANBAN หลัก</p>
                          <p className="text-[11px] font-bold">รูปภาพงาน · เลือก PART แล้วแสดงเอง</p>
                        </div>
                      )}
                    </div>
                    <div className="grid content-start gap-3 sm:grid-cols-2">
                      {fld("WIP / FG *", <Seg label="WIP / FG" value={kind} ro={ro || !!row} opts={[{ v: "WIP", l: "WIP" }, { v: "FG", l: "FG" }]} onPick={pickKind} />, "sm:col-span-2")}
                      {fld("CUSTOMER *", <ComboBox value={f.customer} onChange={pickCustomer} options={custOpts} disabled={ro || !!row} ariaLabel="CUSTOMER" placeholder="พิมพ์ค้นหา / เลือกลูกค้า (กรอง PART ให้)" />)}
                      {fld(`PART *${part ? ` · PART ${part.kind}` : ` (${kind === "WIP" ? "PART B" : "PART A"})`}`, <ComboBox value={f.partId && part?.partA ? String(f.partId) : ""} onChange={pickPart} options={partOpts} disabled={ro || !parts || !!row} ariaLabel="PART" mono placeholder={!parts ? "กำลังโหลดรายการ PART…" : partOpts.length ? "พิมพ์ค้นหา PART" : f.customer ? `ลูกค้า ${f.customer} ยังไม่มี ${kind === "WIP" ? "PART B" : "PART A"}` : "ไม่มีรายการ PART"} />)}
                      {fld("รหัสงาน (KANBAN CODE)", <div className="field select-none font-mono font-bold" aria-readonly="true">{codeShown || <span className="font-sans font-semibold text-ink-soft">{next.message || "ระบบสร้างให้อัตโนมัติ · เลือก CUSTOMER ก่อน"}</span>}</div>)}
                      {part && (
                        <p className="self-end pb-2 text-[11px] font-bold text-ink-soft sm:col-span-2">
                          {[part.partNo, part.name].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="grid content-start gap-3 rounded-2xl border border-line/70 bg-[radial-gradient(120%_100%_at_100%_0%,#eff6ff,transparent_60%)] p-3 lg:col-span-2 2xl:col-span-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">KANBAN PREVIEW</p>
                      <div className="grid place-items-center">
                        <KanbanCard k={pv} stage={stage} />
                      </div>
                      <p className="text-center text-[11px] font-bold text-ink-soft">{stage === 0 ? "บันทึกแล้วจะเปิด SET FLOW ต่อทันที" : stage === 1 ? "ยังไม่พร้อมใช้งาน · กด SET FLOW" : "ตั้งค่า FLOW แล้ว · พร้อมใช้งาน"}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col gap-3 border-t border-line/60 pt-4 lg:flex-row lg:items-center">
                    <span className="min-w-0 flex-1 text-xs font-bold text-ink-soft">{row ? `UPDATE DATE ${stamp(row.updatedDate)}${row.updatedBy ? ` · ${row.updatedBy}` : ""}` : "บันทึกแล้วจะเปิด SET FLOW ต่อทันที"}</span>
                    <div className="flex flex-wrap justify-end gap-2">
                      {row && can.edit && (
                        <FlowBtn icon={FLOW_ICON} onClick={() => setFlowFor(row.id)}>
                          SET FLOW
                        </FlowBtn>
                      )}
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
                          {busy ? "…" : row ? "💾 SAVE CHANGES" : "💾 SAVE + SET FLOW"}
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              </div>
            </Rise>
          )}

          <Rise i={1}>
            <Card title={`ตาราง KANBAN หลัก • ${n0(rows.length)}`}>
              <div className="md-toolbar">
                <div className="md-seg" role="tablist" style={{ "--n": STATUSES.indexOf(status) } as React.CSSProperties}>
                  <span className="md-seg-glider" aria-hidden />
                  {STATUSES.map((s2) => (
                    <button key={s2} type="button" role="tab" aria-selected={status === s2} className={status === s2 ? "is-on" : ""} onClick={() => setStatus(s2)}>
                      {s2}
                      <b>{n0(counts[s2])}</b>
                    </button>
                  ))}
                </div>
                <SearchBox value={key} onChange={setKey} placeholder="ค้นหา CODE / PART / PART NO / PRODUCT / CUSTOMER" className="md-search ml-auto w-[360px] max-w-full" />
              </div>
              {rows.length === 0 ? (
                <Empty>{mains.length ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มี Kanban หลัก"}</Empty>
              ) : (
                <div className="overflow-auto">
                  <table data-stack className="data-table t-center kb-mt w-full">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="w-12 text-center">NO.</th>
                        <th>KANBAN</th>
                        <th>PART</th>
                        <th>PRODUCT NAME</th>
                        <th>FLOW</th>
                        <th>สถานะ</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((k, i) => (
                        <tr key={k.id} className={`cursor-pointer ${row?.id === k.id ? "is-picked" : ""}`} title="คลิกเพื่อดู PREVIEW" onClick={() => row?.id !== k.id && open(k, true)}>
                          <td className="text-center">{i + 1}</td>
                          <td>
                            <b className="block whitespace-nowrap font-mono">{k.code}</b>
                            <span className="kb-pill is-blue mt-1">{kindOf(k)}</span>
                          </td>
                          <td className="text-left">
                            <span className="inline-flex items-center gap-2">
                              <span className="size-10 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-white p-0.5">
                                <PartImg partId={k.partId} className="size-full !text-lg" />
                              </span>
                              <span className="min-w-0">
                                <b className="block whitespace-nowrap font-mono">{k.partA || "-"}</b>
                                <span className="block whitespace-nowrap font-mono text-[11px] font-bold text-ink-soft">{k.partNo || "-"}</span>
                              </span>
                            </span>
                          </td>
                          <td className="text-left font-semibold">
                            <span className="block min-w-[180px]">{k.name}</span>
                            <span className="text-[11px] font-bold text-ink-soft" title={k.customerName ?? undefined}>
                              {k.customer || "-"}
                            </span>
                          </td>
                          <td className="text-left">
                            <FlowChips steps={k.steps} />
                            {k.steps.some((s) => s.subs?.length) && <span className="mt-1 block text-[11px] font-bold text-ink-soft">KANBAN ย่อย {n0(k.steps.reduce((a, s) => a + (s.subs?.length ?? 0), 0))} ใบ</span>}
                          </td>
                          <td>
                            <ReadyPill ready={isReady(k)} />
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="kb-act">
                              <RowActions>
                                <RowAction kind="view" active={row?.id === k.id && view} onClick={() => (row?.id === k.id && view ? reset() : open(k, true))} />
                                {can.edit && <RowAction kind="edit" active={row?.id === k.id && !view} onClick={() => (row?.id === k.id && !view ? reset() : open(k, false))} />}
                                {can.delete && <RowAction kind="delete" title={k.used ? "มีประวัติการใช้งานแล้ว ลบไม่ได้" : "DELETE"} onClick={() => remove(k)} />}
                              </RowActions>
                              <FlowBtn icon={FLOW_ICON} onClick={() => setFlowFor(k.id)} title="SET FLOW">
                                SET FLOW
                              </FlowBtn>
                              <FlowBtn icon={EYE} disabled={!isReady(k)} onClick={() => setPreviewFor(k.id)} title={isReady(k) ? "PREVIEW FLOW" : "ต้อง SET FLOW ก่อน"}>
                                PREVIEW
                              </FlowBtn>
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
        </>
      )}
      {previewK && data && <FlowPreview k={previewK} steps={previewK.steps} options={data.options} onClose={() => setPreviewFor(null)} />}
      {flowK && data && (
        <MainFlowModal
          k={flowK}
          all={data.kanbans}
          options={data.options}
          canSave={can.edit || (can.add && !isReady(flowK))}
          onClose={() => setFlowFor(null)}
          onSaved={() => {
            setFlowFor(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
