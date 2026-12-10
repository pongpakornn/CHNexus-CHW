"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { PdfFrame } from "@/components/files/PdfFrame";
import { api, deviceName } from "@/lib/api";
import { stamp } from "@/lib/format";

// 📄 MASTER DATA › DOCUMENT CONTROL: 5 production documents per part, several files per type (script 124: ไฟล์ 1, 2, 3 ... each versioned) · view = MASTER DATA · IMPORT = MASTER DATA edit (server checks again)
type Customer = { code: string; name: string; parts: number };
type Part = { partId: number; partA: string | null; partB: string | null; partNumber: string | null; name: string | null; customer: string };
type Doc = { docId: number; docType: string; seq: number; fileName: string; contentType: string; sizeBytes: number; version: number; isActive: boolean; uploadedBy: string | null; uploadedAt: string };
type Slot = { docType: string; current: Doc | null; files?: Doc[]; versions: number };

const TYPES: { type: string; label: string }[] = [
  { type: "QPOINT", label: "Q-POINT" },
  { type: "WI_OP", label: "WI - การปฏิบัติงาน" },
  { type: "WI_ABN", label: "WI - สิ่งผิดปกติ" },
  { type: "SKILL", label: "OPERATOR SKILL" },
  { type: "PACKING", label: "PACKING STANDARD" },
];
const MAX = 20 * 1024 * 1024;
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fileUrl = (id: number) => `/api/master/documents/file/${id}`;

// XHR instead of fetch: upload progress (api() has no progress callback)
function upload(path: string, file: File, onProgress: (pct: number) => void) {
  return new Promise<{ message: string }>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", `/api${path}`);
    x.withCredentials = true;
    x.setRequestHeader("X-Client-Device", deviceName());
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onerror = () => reject(new Error("เชื่อมต่อ Server ไม่ได้ - ตรวจสอบเครือข่ายแล้วลองใหม่"));
    x.onload = () => {
      let d: { message?: string } = {};
      try {
        d = JSON.parse(x.responseText);
      } catch {
        /* not json */
      }
      if (x.status === 401) {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/login";
        return reject(new Error("Session หมดอายุ"));
      }
      if (x.status >= 200 && x.status < 300) resolve({ message: d.message ?? "อัพโหลดแล้ว" });
      else reject(new Error(d.message ?? `เกิดข้อผิดพลาด (${x.status})`));
    };
    const f = new FormData();
    f.append("file", file);
    x.send(f);
  });
}

export function DocumentsPage() {
  const toast = useToast();
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [customer, setCustomer] = useState("");
  const [parts, setParts] = useState<Part[]>([]);
  const [partId, setPartId] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState<Doc | null>(null);
  const [history, setHistory] = useState<{ type: string; rows: Doc[] } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const target = useRef("");

  useEffect(() => {
    api<{ can: { upload: boolean }; customers: Customer[] }>("/master/documents/customers")
      .then((r) => {
        setCustomers(r.customers);
        setCanUpload(r.can.upload);
      })
      .catch((e: Error) => {
        setCustomers([]);
        toast.show("ERROR", "โหลดรายชื่อลูกค้าไม่สำเร็จ\n" + e.message, "error");
      });
  }, [toast]);

  const chooseCustomer = (c: string) => {
    setCustomer(c);
    setPartId("");
    setSlots(null);
    setParts([]);
    if (c) api<Part[]>("/master/documents/parts", { query: { customer: c } }).then(setParts).catch((e: Error) => toast.show("ERROR", e.message, "error"));
  };

  const loadSlots = useCallback(
    (id: string) => {
      if (!id) return;
      api<Slot[]>(`/master/documents/${id}`)
        .then(setSlots)
        .catch((e: Error) => toast.show("ERROR", "โหลดเอกสารไม่สำเร็จ\n" + e.message, "error"));
    },
    [toast],
  );
  const choosePart = (id: string) => {
    setPartId(id);
    setSlots(null);
    loadSlots(id);
  };

  const part = parts.find((p) => String(p.partId) === partId);
  const opts = useMemo(() => {
    const o = (f: (p: Part) => string | null) =>
      parts.filter((p) => f(p)).map((p) => ({ value: String(p.partId), label: f(p) as string, sub: [p.partA, p.partB, p.partNumber].filter(Boolean).join(" · ") }));
    return { a: o((p) => p.partA), b: o((p) => p.partB), no: o((p) => p.partNumber), name: o((p) => p.name) };
  }, [parts]);

  // seq = re-import file N (new version of that file) · undefined = + ADD FILE (next number)
  const startImport = (type: string, seq?: number) => {
    target.current = seq ? `${type}:${seq}` : `${type}:ADD`;
    if (pick.current) {
      pick.current.value = "";
      pick.current.click();
    }
  };
  const onFile = async (f: File | undefined) => {
    const type = target.current;   // progress key "QPOINT:2" / "QPOINT:ADD"
    if (!f || !partId || !type) return;
    const [docType, seq] = type.split(":");
    if (f.size > MAX) return toast.show("WARNING", "ไฟล์ใหญ่เกิน 20 MB", "warn");
    if (!/\.(pdf|png|jpe?g|webp)$/i.test(f.name)) return toast.show("WARNING", "รองรับเฉพาะไฟล์ PDF / PNG / JPG / WEBP", "warn");
    setProgress((p) => ({ ...p, [type]: 0 }));
    try {
      const r = await upload(`/master/documents/${partId}/${docType}${seq === "ADD" ? "" : `?seq=${seq}`}`, f, (pct) => setProgress((p) => ({ ...p, [type]: pct })));
      toast.show("SAVED", r.message, "ok");
      loadSlots(partId);
    } catch (e) {
      toast.show("ERROR", "อัพโหลดไม่สำเร็จ\n" + (e as Error).message, "error");
    } finally {
      setProgress((p) => {
        const n = { ...p };
        delete n[type];
        return n;
      });
    }
  };
  const openHistory = (type: string) =>
    api<Doc[]>(`/master/documents/${partId}/${type}/history`)
      .then((rows) => setHistory({ type, rows }))
      .catch((e: Error) => toast.show("ERROR", e.message, "error"));
  const label = (t: string) => TYPES.find((x) => x.type === t)?.label ?? t;

  return (
    <PageBody>
      <PageHeader icon="/icons/Kanban.png" title="DOCUMENT CONTROL" subtitle="MASTER DATA · เอกสารการผลิตของแต่ละสินค้า (Q-POINT · WI · OPERATOR SKILL · PACKING)" />
      {!customers ? (
        <Loading />
      ) : (
        <>
          <Card title="SELECT PART" clip={false} bodyClass="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <Field label="CUSTOMER">
                <Select
                  ariaLabel="CUSTOMER"
                  value={customer}
                  onChange={chooseCustomer}
                  options={[{ value: "", label: "— เลือกลูกค้า —" }, ...customers.map((c) => ({ value: c.code, label: `${c.name} (${c.parts})` }))]}
                />
              </Field>
              {(
                [
                  ["PART A", opts.a],
                  ["PART B", opts.b],
                  ["PART NO", opts.no],
                  ["PRODUCT NAME", opts.name],
                ] as const
              ).map(([l, o]) => (
                <Field key={l} label={l}>
                  <ComboBox ariaLabel={l} value={partId} options={o} onChange={choosePart} disabled={!customer} placeholder={customer ? "พิมพ์เพื่อค้นหา..." : "เลือก CUSTOMER ก่อน"} />
                </Field>
              ))}
            </div>
          </Card>

          {part && (
            <Card className="nx-fade" bodyClass="flex flex-wrap items-center gap-4 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/images/part/${part.partId}`} alt="" className="h-24 w-24 rounded-xl border border-line bg-white object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
              <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
                {(
                  [
                    ["PART A", part.partA],
                    ["PART B", part.partB],
                    ["PART NO", part.partNumber],
                    ["PRODUCT NAME", part.name],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-[10px] font-extrabold text-ink-soft">{k}</dt>
                    <dd className="truncate font-bold text-primary">{v || "-"}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}

          {!part ? (
            <Empty>เลือก CUSTOMER แล้วเลือกสินค้า เพื่อดู / นำเข้าเอกสาร</Empty>
          ) : !slots ? (
            <Loading compact />
          ) : (
            <Card title="DOCUMENTS" className="nx-fade">
              <div className="overflow-auto">
                <table className="data-table t-center w-full">
                  <thead>
                    <tr>
                      <th>TYPE</th>
                      <th>FILE</th>
                      <th>VERSION</th>
                      <th>UPLOADED BY</th>
                      <th>DATE</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slots.map((s) => {
                      const files = s.files?.length ? s.files : s.current ? [s.current] : [];
                      const addPct = progress[`${s.docType}:ADD`];
                      const rows: (Doc | null)[] = files.length ? files : [null];
                      return rows.map((d, k) => {
                        const pct = d ? progress[`${s.docType}:${d.seq}`] : addPct;
                        const last = k === rows.length - 1;
                        return (
                          <tr key={`${s.docType}-${d?.docId ?? "none"}`} className={k > 0 ? "[&>td]:border-t-0" : ""}>
                            <td data-l="TYPE" className="font-extrabold">
                              {k === 0 ? label(s.docType) : <span className="text-ink-soft">↳</span>}
                              {files.length > 1 && <span className="ml-1.5 rounded-full bg-[#eef2ff] px-2 py-0.5 text-[10.5px] text-[#2563eb]">ไฟล์ {k + 1}</span>}
                            </td>
                            <td data-l="FILE" className="max-w-[260px] truncate" title={d?.fileName}>
                              {d ? `${d.fileName} (${kb(d.sizeBytes)})` : <span className="text-ink-soft">ยังไม่มีเอกสาร</span>}
                            </td>
                            <td data-l="VERSION">{d ? `v${d.version}` : "-"}</td>
                            <td data-l="UPLOADED BY">{d?.uploadedBy ?? "-"}</td>
                            <td data-l="DATE">{d ? stamp(d.uploadedAt) : "-"}</td>
                            <td data-l="ACTION">
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <button type="button" className="btn-ghost" disabled={!d} onClick={() => d && setPreview(d)}>
                                  PREVIEW
                                </button>
                                {canUpload && (
                                  <button type="button" className="btn bg-accent" title={d ? `อัพโหลดไฟล์ ${k + 1} ใหม่ (เวอร์ชันใหม่)` : "นำเข้าเอกสาร"} disabled={pct !== undefined} onClick={() => startImport(s.docType, d?.seq)}>
                                    {pct !== undefined ? `${pct}%` : "IMPORT"}
                                  </button>
                                )}
                                {canUpload && d && last && (
                                  <button type="button" className="btn-ghost" title="เพิ่มไฟล์ถัดไปของเอกสารชนิดนี้" disabled={addPct !== undefined} onClick={() => startImport(s.docType)}>
                                    {addPct !== undefined ? `${addPct}%` : "＋ ADD FILE"}
                                  </button>
                                )}
                                {k === 0 && (
                                  <button type="button" className="btn-ghost" disabled={s.versions === 0} onClick={() => openHistory(s.docType)}>
                                    HISTORY{s.versions ? ` (${s.versions})` : ""}
                                  </button>
                                )}
                              </div>
                              {pct !== undefined && (
                                <div className="mt-1 h-1 w-full overflow-hidden rounded bg-gray-200">
                                  <div className="h-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      <input ref={pick} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

      <Modal open={!!preview} size="xl" title={preview ? `${label(preview.docType)} · v${preview.version} · ${preview.fileName}` : ""} onClose={() => setPreview(null)}>
        {preview &&
          (preview.contentType === "application/pdf" ? (
            <PdfFrame src={fileUrl(preview.docId)} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(preview.docId)} alt={preview.fileName} className="mx-auto max-h-[78vh] max-w-full object-contain" />
          ))}
      </Modal>

      <Modal open={!!history} title={history ? `HISTORY · ${label(history.type)}` : ""} onClose={() => setHistory(null)}>
        <div className="overflow-auto">
          <table className="data-table t-center w-full">
            <thead>
              <tr>
                <th>FILE NO.</th>
                <th>VERSION</th>
                <th>FILE</th>
                <th>UPLOADED BY</th>
                <th>DATE</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {history?.rows.map((d) => (
                <tr key={d.docId} className={d.isActive ? "" : "opacity-70"}>
                  <td data-l="FILE NO.">ไฟล์ {d.seq ?? 1}</td>
                  <td data-l="VERSION">
                    v{d.version}
                    {d.isActive ? " (CURRENT)" : ""}
                  </td>
                  <td data-l="FILE" className="max-w-[220px] truncate" title={d.fileName}>
                    {d.fileName}
                  </td>
                  <td data-l="UPLOADED BY">{d.uploadedBy ?? "-"}</td>
                  <td data-l="DATE">{stamp(d.uploadedAt)}</td>
                  <td data-l="ACTION">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setHistory(null);
                        setPreview(d);
                      }}
                    >
                      PREVIEW
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </PageBody>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-extrabold text-ink-soft">{label}</span>
      {children}
    </label>
  );
}
