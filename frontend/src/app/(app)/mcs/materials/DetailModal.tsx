"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { Select } from "@/components/dropdowns/Select";
import { PartPicker, type PartOption } from "@/components/dropdowns/PartPicker";
import { Empty, Loading } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { USE_COL, type McsDetail, type McsUse } from "@/lib/mcs";

type Form = { code: string; name: string; spec: string; unit: string; priceThb: string; lotSize: string; boxQty: string; stockDays: string; supplier: string; category: string; origin: string; isActive: boolean };
type UseRow = { fgPartId: number; fgCode: string; fgName: string; qtyPerFg: string; blankKg: string; lengthMm: string; lifetimeQty: string };
const USE_KEYS = ["qtyPerFg", "blankKg", "lengthMm", "lifetimeQty"] as const;

const num = (s: string) => (s.trim() === "" ? null : Number(s));
const bad = (s: string) => s.trim() !== "" && !Number.isFinite(Number(s));
// digits and ONE dot only
const clean = (v: string) => v.replace(/[^\d.]/g, "").replace(/^([^.]*\.)(.*)$/, (_, a: string, b: string) => a + b.replace(/\./g, ""));
const s = (v: number | null | undefined) => (v == null ? "" : String(v));
const EMPTY: Form = { code: "", name: "", spec: "", unit: "", priceThb: "", lotSize: "", boxQty: "", stockDays: "", supplier: "", category: "", origin: "", isActive: true };
const NUMS: [keyof Form, string][] = [["priceThb", "PRICE THB"], ["lotSize", "LOT"], ["boxQty", "BOX"], ["stockDays", "STOCK DAYS"]];
const TEXTS: [keyof Form, string][] = [["code", "CODE"], ["name", "NAME"], ["spec", "SPEC"], ["unit", "UNIT"], ["supplier", "SUPPLIER"], ["category", "CATEGORY"]];

// material window: fields + FG use list (usage per FG). id "new" = add. Writes only with canEdit (API enforces mcsEdit too).
export function DetailModal({ id, family, canEdit, onClose, onSaved, onCreated }: { id: number | "new"; family: string; canEdit: boolean; onClose: () => void; onSaved: () => void; onCreated: (id: number) => void }) {
  const toast = useToast();
  const isNew = id === "new";
  const col = USE_COL(family);
  const [form, setForm] = useState<Form>(EMPTY);
  const [uses, setUses] = useState<UseRow[]>([]);
  const [stock, setStock] = useState("");
  const [loaded, setLoaded] = useState(isNew);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<PartOption | null>(null);

  useEffect(() => {
    if (isNew) return;
    let alive = true;
    api<McsDetail>(`/mcs/materials/${id}`)
      .then((d) => {
        if (!alive) return;
        setForm({ code: d.code, name: d.name ?? "", spec: d.spec ?? "", unit: d.unit ?? "", priceThb: s(d.priceThb), lotSize: s(d.lotSize), boxQty: s(d.boxQty), stockDays: s(d.stockDays), supplier: d.supplier ?? "", category: d.category ?? "", origin: d.origin ?? "", isActive: d.isActive });
        setUses(d.uses.map((u: McsUse) => ({ fgPartId: u.fgPartId, fgCode: u.fgCode, fgName: u.fgName, qtyPerFg: s(u.qtyPerFg), blankKg: s(u.blankKg), lengthMm: s(u.lengthMm), lifetimeQty: s(u.lifetimeQty) })));
        setStock(d.stockQty == null ? "" : `${d.stockQty.toLocaleString()}${d.stockName ? ` · ${d.stockName}` : ""}`);
        setLoaded(true);
      })
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [id, isNew]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const ro = !canEdit;

  async function saveMaterial() {
    if (!form.code.trim()) return toast.show("MCS", "กรุณากรอก CODE", "warn");
    if (NUMS.some(([k]) => bad(form[k] as string))) return toast.show("MCS", "ตัวเลขไม่ถูกต้อง", "warn");
    setBusy(true);
    try {
      const body = { ...form, code: form.code.trim(), priceThb: num(form.priceThb), lotSize: num(form.lotSize), boxQty: num(form.boxQty), stockDays: num(form.stockDays) };
      if (isNew) {
        const r = await api<{ id: number }>("/mcs/materials", { method: "POST", body: { ...body, family } });
        toast.show("MCS", "เพิ่มวัสดุแล้ว", "ok");
        onCreated(r.id);
      } else {
        await api(`/mcs/materials/${id}`, { method: "PUT", body });
        toast.show("MCS", "บันทึกวัสดุแล้ว", "ok");
        onSaved();
      }
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function saveUses() {
    if (isNew) return;
    if (uses.some((u) => USE_KEYS.some((k) => bad(u[k])))) return toast.show("MCS", "ตัวเลขไม่ถูกต้อง", "warn");
    setBusy(true);
    try {
      const body = uses.map((u) => ({ fgPartId: u.fgPartId, qtyPerFg: num(u.qtyPerFg), blankKg: num(u.blankKg), lengthMm: num(u.lengthMm), lifetimeQty: num(u.lifetimeQty) }));
      await api(`/mcs/materials/${id}/uses`, { method: "PUT", body });
      toast.show("MCS", "บันทึกรายการ FG แล้ว", "ok");
      onSaved();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  function addUse(p: PartOption | null) {
    setAdding(null);
    if (!p) return;
    if (uses.some((u) => u.fgPartId === p.partId)) return toast.show("MCS", "มี FG นี้ในรายการแล้ว", "warn");
    setUses((l) => [...l, { fgPartId: p.partId, fgCode: p.partCode, fgName: p.partName, qtyPerFg: "", blankKg: "", lengthMm: "", lifetimeQty: "" }]);
  }

  return (
    <Modal open title={isNew ? `ADD MATERIAL · ${family}` : `MATERIAL · ${form.code || "..."}`} onClose={onClose} wide>
      {err ? (
        <Empty>โหลดข้อมูลไม่สำเร็จ: {err}</Empty>
      ) : !loaded ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TEXTS.map(([k, l]) => (
              <label key={k} className="flex flex-col gap-1 text-xs font-bold text-ink-soft">
                {l}
                <input className="field" value={form[k] as string} readOnly={ro} onChange={(e) => set(k, e.target.value)} />
              </label>
            ))}
            {NUMS.map(([k, l]) => (
              <label key={k} className="flex flex-col gap-1 text-xs font-bold text-ink-soft">
                {l}
                <input className="field font-mono" inputMode="decimal" aria-invalid={bad(form[k] as string)} value={form[k] as string} readOnly={ro} onChange={(e) => set(k, clean(e.target.value))} />
                {bad(form[k] as string) && <span className="text-[11px] text-danger">ตัวเลขไม่ถูกต้อง</span>}
              </label>
            ))}
            <div className="flex flex-col gap-1 text-xs font-bold text-ink-soft">
              ORIGIN
              <Select ariaLabel="ORIGIN" value={form.origin} onChange={(v) => !ro && set("origin", v)} options={[{ value: "", label: "— ไม่ระบุ —" }, { value: "IMPORT", label: "IMPORT" }, { value: "LOCAL", label: "LOCAL" }]} />
            </div>
            <div className="flex flex-col gap-1 text-xs font-bold text-ink-soft">
              STATUS
              <Select ariaLabel="STATUS" value={form.isActive ? "1" : "0"} onChange={(v) => !ro && set("isActive", v === "1")} options={[{ value: "1", label: "ACTIVE" }, { value: "0", label: "INACTIVE" }]} />
            </div>
            {stock && (
              <div className="flex flex-col gap-1 text-xs font-bold text-ink-soft">
                STOCK
                <input className="field font-mono" value={stock} readOnly />
              </div>
            )}
          </div>
          {canEdit && (
            <div className="flex justify-end">
              <button type="button" className="btn bg-success min-w-[160px]" disabled={busy || NUMS.some(([k]) => bad(form[k] as string))} onClick={saveMaterial}>
                {busy ? "…" : isNew ? "＋ ADD MATERIAL" : "💾 SAVE MATERIAL"}
              </button>
            </div>
          )}

          {!isNew && (
            <div className="flex flex-col gap-3">
              <div className="text-sm font-extrabold text-primary">USES · {uses.length.toLocaleString()} FG</div>
              {canEdit && (
                <div className="max-w-md">
                  <PartPicker value={adding} onChange={addUse} placeholder="ค้นหา FG (PD CODE / ชื่อ) เพื่อเพิ่ม" />
                </div>
              )}
              {uses.length === 0 ? (
                <Empty>ยังไม่มี FG ที่ใช้วัสดุนี้</Empty>
              ) : (
                <div className="max-h-[40vh] overflow-auto">
                  <table className="data-table t-center w-full">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th>FG CODE</th>
                        <th>FG NAME</th>
                        <th>{col.label}</th>
                        {canEdit && <th className="w-16">DEL</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {uses.map((u, i) => (
                        <tr key={u.fgPartId}>
                          <td data-l="FG CODE" className="font-mono font-extrabold">{u.fgCode}</td>
                          <td data-l="FG NAME">{u.fgName}</td>
                          <td data-l={col.label}>
                            <input className="field w-28 text-center font-mono" inputMode="decimal" aria-invalid={bad(u[col.key])} value={u[col.key]} readOnly={ro} onChange={(e) => setUses((l) => l.map((x, j) => (j === i ? { ...x, [col.key]: clean(e.target.value) } : x)))} />
                          </td>
                          {canEdit && (
                            <td data-l="DEL">
                              <button type="button" className="btn-ghost px-3 py-1" aria-label="ลบ" onClick={() => setUses((l) => l.filter((_, j) => j !== i))}>
                                ✕
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {canEdit && (
                <div className="flex justify-end">
                  <button type="button" className="btn bg-success min-w-[160px]" disabled={busy || uses.some((u) => USE_KEYS.some((k) => bad(u[k])))} onClick={saveUses}>
                    {busy ? "…" : "💾 SAVE USES"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
