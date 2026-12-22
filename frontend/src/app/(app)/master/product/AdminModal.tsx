"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { Checkbox } from "@/components/forms/Checkbox";
import { useDialogs } from "@/components/modals/Dialogs";
import { MenuSelect } from "@/components/dropdowns/MenuSelect";
import { Loading } from "@/components/layout/Page";
import { QrImage } from "@/components/print/QrImage";
import { api } from "@/lib/api";
import { pathAllowed } from "@/lib/editionMenu";
import { stockIcon, tileStyle } from "@/lib/stockIcons";
import type { Layout } from "./types";

type Opt = { key: string; label: string };
type COpt = { id: number; value: string; uses: number };
type CField = { fieldId: number; stockId: number; key: string; label: string; type: string; values: number; unit: string | null; options: COpt[]; suggest?: boolean; autoFrom?: string | null; isNew?: boolean };
// หน่วยที่ใช้บ่อยของช่อง NUMBER (กดเลือก หรือพิมพ์เอง)
const UNITS = ["KG", "TON", "G", "PCS", "BOX", "SET", "M", "CM", "MM", "L", "SEC", "MIN", "HR", "DAY", "WEEK", "MONTH", "YEAR"];
// กลุ่มหน่วย (TYPES & UNITS)
const UNIT_GROUPS = [
  { value: "WEIGHT", label: "น้ำหนัก (WEIGHT)" },
  { value: "COUNT", label: "จำนวน (COUNT)" },
  { value: "LENGTH", label: "ความยาว (LENGTH)" },
  { value: "VOLUME", label: "ปริมาตร (VOLUME)" },
  { value: "TIME", label: "เวลา (TIME)" },
  { value: "OTHER", label: "อื่นๆ (OTHER)" },
];
type FType = { id: number; name: string; baseType: string; unit: string | null };
type FUnit = { id: number; unit: string; group: string };
// ช่องของระบบที่ใช้เป็นต้นทางของการเติมอัตโนมัติ
const AUTO_SRC: Opt[] = [
  { key: "SUPPLIER", label: "SUPPLIER" },
  { key: "CUSTOMER", label: "CUSTOMER" },
  { key: "CATEGORY", label: "CATEGORY" },
  { key: "MODEL", label: "MODEL" },
  { key: "CODE", label: "PRODUCT CODE" },
  { key: "NAME", label: "PRODUCT NAME" },
  { key: "PARTA", label: "PART A" },
  { key: "PARTB", label: "PART B" },
  { key: "PARTNO", label: "PART NO" },
  { key: "BIN", label: "BIN" },
  { key: "PACKSIZE", label: "PACKING" },
];
// ป้าย NEW (ช่องที่สร้างไม่เกิน 4 สัปดาห์ - Server ตัดสิน)
const NewDot = () => <span className="cf-new" title="ช่องใหม่ (แสดง 4 สัปดาห์)">NEW</span>;
// 🏭 ช่องข้อมูลที่ระบบ EDP PLANNING ใช้ (ช่องเพิ่มเองของ STORE-PC) -> เลือกเป็นคอลัมน์ของตาราง Part Information ได้ (ไม่ไปแสดงที่ Store (Max-Min))
const EDP_LABELS = ["HG TYPE", "PCS/HG", "HG QTY", "CT (SEC)", "STD TIME (MIN.)"];
const CF_TYPES = [
  { value: "TEXT", label: "TEXT (ข้อความ)" },
  { value: "NUMBER", label: "NUMBER (ตัวเลข + หน่วย)" },
  { value: "DATE", label: "DATE (วันที่)" },
  { value: "SELECT", label: "DROPDOWN (เลือกจากรายการ)" },
];
const typeName = (t: string) => (t === "SELECT" ? "DROPDOWN" : t);
type Data = {
  stocks: { stkId: number; code: string; name: string; count: number; stockType: string | null; isMain: boolean; sharePartsFrom?: string | null }[];
  layouts: { stkId: number; code: string; layout: Layout }[];
  columns: Opt[];
  qrFields: Opt[];
  groups: string[];
  defaultOrder: string[];
  formFields: Opt[];
  hasFormFields: boolean;
  hasCustomFields: boolean;
  hasDropdown: boolean;
  hasHelpers?: boolean;
  hasPresets?: boolean;
  fieldTypes?: FType[];
  fieldUnits?: FUnit[];
  customFields: CField[];
  hasQrFields: boolean;
  hasQrSep?: boolean;
  pantaFields?: Opt[];
  pantaStocks?: number[];
  hasPantaQr?: boolean;
  pantaFormat?: { name: string; delimiter: string; positions: Record<string, number> } | null;
};
// ▣ ตัวคั่นช่องใน QR ระบบ (รูปแบบที่ 2) - เลือกสำเร็จรูป หรือพิมพ์เอง (สูงสุด 5 ตัว)
const QR_SEPS = [
  { value: "|", label: "|" },
  { value: " ", label: "SPACE" },
  { value: ";", label: ";" },
  { value: ",", label: "," },
  { value: "\t", label: "TAB" },
];
const sepOf = (l: Layout) => l.qrSep || "|";
const sepText = (s: string) => QR_SEPS.find((x) => x.value === s)?.label ?? s;
type Tab = "DELETE" | "FIELDS" | "LISTS" | "FORM" | "COLUMNS" | "QR" | "PANTA";
const PANTA_SAMPLE: Record<string, string> = { CODE: "A250-00017", NAME: "SAMPLE COIL", MOTHER: "M1234", COILNO: "C01", DATE: "08/12/2026", COIL: "1", WEIGHT: "1250.500" };
const PANTA_DEF = ["CODE", "NAME", "MOTHER", "COILNO", "DATE", "COIL", "WEIGHT"];
const pantaSepOf = (l: Layout) => l.pantaSep || ";";
const pantaOf = (l: Layout) => (l.pantaFields?.length ? l.pantaFields : PANTA_DEF);
const SIDE_KEY = "inv-admin-side";

// 🛠 ADMIN ของ Inventory Registration (ProductControlAdminWindow - Level 1): STOCK DELETE / TABLE COLUMNS / QR CODE
export function AdminModal({ ticked, onClose, initialTab }: { ticked: number[]; onClose: (changed: boolean) => void; initialTab?: Tab }) {
  const toast = useToast();
  const dlg = useDialogs();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab ?? "DELETE");
  const [changed, setChanged] = useState(false);
  const [layouts, setLayouts] = useState<Record<number, Layout>>({});
  const [dirty, setDirty] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const [chosen, setChosen] = useState<number[]>([]);
  const [all, setAll] = useState(ticked.length === 0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // ➕ CUSTOM FIELDS: ช่องใหม่ / ช่องที่กำลังแก้
  const [nf, setNf] = useState({ label: "", type: "TEXT", unit: "", suggest: false, auto: false, autoFrom: "", preset: "" });
  // แท็บบนของ CUSTOM FIELDS: ตามคลัง / ช่องทั้งหมด / ชนิด + หน่วย
  const [cfMode, setCfMode] = useState<"STOCK" | "ALL" | "TYPES">("STOCK");
  const [nt, setNt] = useState({ name: "", baseType: "NUMBER", unit: "" });
  const [et, setEt] = useState<FType | null>(null);
  const [nu, setNu] = useState({ unit: "", group: "TIME" });
  const [eu, setEu] = useState<FUnit | null>(null);
  const [ef, setEf] = useState<{ id: number; label: string; type: string; unit: string; suggest: boolean; auto: boolean; autoFrom: string } | null>(null);
  // ▾ DROPDOWN LISTS: ช่องที่เลือก / รายการใหม่ / รายการที่กำลังแก้
  const [lf, setLf] = useState(0);
  const [nopt, setNopt] = useState("");
  const [eo, setEo] = useState<{ id: number; value: string } | null>(null);
  const [mini, setMini] = useState(false); // Sidebar พับ = ไอคอนอย่างเดียว
  const [drawer, setDrawer] = useState(false); // มือถือ: เมนูเลื่อนออกจากซ้าย
  useEffect(() => {
    try {
      if (localStorage.getItem(SIDE_KEY) === "1") queueMicrotask(() => setMini(true));
    } catch {
      /* ไม่มี storage */
    }
  }, []);
  const toggleMini = () =>
    setMini((m) => {
      try {
        localStorage.setItem(SIDE_KEY, m ? "0" : "1");
      } catch {
        /* ไม่จำก็ได้ */
      }
      return !m;
    });

  const load = () =>
    api<Data>("/products/admin")
      .then((d0) => {
        // stocks that share another stock's parts are not Master Data stocks
        const shared = new Set(d0.stocks.filter((x) => x.sharePartsFrom).map((x) => x.stkId));
        const d: Data = { ...d0, stocks: d0.stocks.filter((s) => !shared.has(s.stkId)), layouts: d0.layouts.filter((l) => !shared.has(l.stkId)) };
        setData(d);
        // opened straight on PANTA (Setup Center): start on the first PANTA stock
        if (initialTab === "PANTA") setCur((c) => (d.pantaStocks?.includes(c) ? c : (d.pantaStocks?.[0] ?? 0)));
        setLayouts(Object.fromEntries(d.layouts.map((l) => [l.stkId, { ...l.layout, qrFields: l.layout.qrFields.includes("CODE") ? l.layout.qrFields : ["CODE", ...l.layout.qrFields] }])));
        setDirty([]);
      })
      .catch((e) => toast.show("ERROR", e.message, "error"));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = async () => {
    if (dirty.length > 0 && !(await dlg.confirm({ title: "UNSAVED CHANGES", message: "มีการตั้งค่าที่ยังไม่ได้กด SAVE\nต้องการปิดหน้าต่างโดยไม่บันทึกหรือไม่?" }))) return;
    onClose(changed);
  };

  const edit = (fn: (l: Layout) => Layout) => {
    setLayouts((m) => ({ ...m, [cur]: fn(m[cur]) }));
    setDirty((d) => (d.includes(cur) ? d : [...d, cur]));
  };

  async function saveLayouts(kind: "COLUMNS" | "QR" | "FORM" | "PANTA") {
    const list = dirty.map((id) => {
      const l = layouts[id];
      return kind === "COLUMNS" ? { stkId: id, columns: l.columns, groupBy: l.groupBy } : kind === "FORM" ? { stkId: id, formFields: l.formFields } : kind === "PANTA" ? { stkId: id, pantaFields: pantaOf(l), pantaSep: pantaSepOf(l) } : { stkId: id, qrFields: l.qrFields, qrLabel: l.qrLabel, qrSep: sepOf(l) };
    });
    if (kind === "COLUMNS") {
      const empty = dirty.find((id) => layouts[id].columns.length === 0);
      if (empty !== undefined) return toast.show("WARNING", `${data?.layouts.find((x) => x.stkId === empty)?.code}: กรุณาเลือกคอลัมน์อย่างน้อย 1 คอลัมน์`, "warn");
    }
    try {
      await api("/products/admin/layouts", { method: "POST", body: list });
      toast.show("SAVED", "บันทึกการตั้งค่าแล้ว", "ok");
      setChanged(true);
      load();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }

  async function doDelete() {
    if (!data) return;
    const stocks = data.stocks.filter((s) => chosen.includes(s.stkId));
    const what = all ? `สินค้าทั้งหมดในคลัง ${stocks.map((s) => s.code).join(", ")}` : `สินค้าที่ติ๊กไว้ ${ticked.length} รายการ (เฉพาะที่อยู่ในคลัง ${stocks.map((s) => s.code).join(", ")})`;
    const ok = await dlg.confirm({
      title: "CONFIRM DELETE",
      danger: true,
      ok: "DELETE",
      message: `ยืนยันการลบ${what}\n\nสินค้าจะถูกลบออกจากระบบทั้งหมด (ทุกคลัง ประวัติสแกน ค่า Max-Min และ Coil) แม้ยังมียอดคงเหลือ\nลบแล้วกู้คืนไม่ได้\n\nเหตุผล: ${reason.trim()}`,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api<{ level: "ok" | "warn"; message: string }>("/products/admin/delete", { method: "POST", body: { stockIds: chosen, all, partIds: ticked, reason } });
      if (r.level === "ok") toast.show("STOCK DELETE", r.message, "ok");
      else await dlg.alert({ title: "STOCK DELETE", message: r.message, tone: r.level });
      setChanged(true);
      setReason("");
      load();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  // ช่วยกรอก: แสดงค่าที่เคยกรอก + เติมอัตโนมัติจากช่องต้นทาง (ส่งเฉพาะเมื่อฐานรองรับ)
  const helperBody = (h: { suggest: boolean; auto: boolean; autoFrom: string }) =>
    data?.hasHelpers ? { suggest: h.suggest, autoFrom: h.auto && h.autoFrom ? h.autoFrom : null } : {};
  // 🧩 TYPES & UNITS: เพิ่ม / แก้ / ลบ ชนิดสำเร็จรูป + หน่วย
  async function presetRun(fn: () => Promise<{ message: string }>) {
    try {
      const r = await fn();
      toast.show("TYPES & UNITS", r.message, "ok");
      setChanged(true);
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }
  const saveType = (t: { name: string; baseType: string; unit: string | null }, id?: number) =>
    presetRun(() => api(id ? `/products/admin/field-types/${id}` : "/products/admin/field-types", { method: id ? "PUT" : "POST", body: { name: t.name, baseType: t.baseType, unit: t.baseType === "NUMBER" ? t.unit : null } })).then(() => (id ? setEt(null) : setNt({ name: "", baseType: t.baseType, unit: "" })));
  const saveUnit = (u: { unit: string; group: string }, id?: number) =>
    presetRun(() => api(id ? `/products/admin/field-units/${id}` : "/products/admin/field-units", { method: id ? "PUT" : "POST", body: u })).then(() => (id ? setEu(null) : setNu({ unit: "", group: u.group })));
  async function delPreset(kind: "types" | "units", id: number, name: string) {
    if (!(await dlg.confirm({ title: "DELETE", danger: true, ok: "🗑 DELETE", message: `ลบ "${name}"?\n\nช่องที่สร้าง / ใช้อยู่แล้วไม่เปลี่ยน` }))) return;
    presetRun(() => api(`/products/admin/field-${kind}/${id}/delete`, { method: "POST" }));
  }
  // หน่วยให้เลือก: จากตั้งค่า (TYPES & UNITS) · ฐานยังไม่รองรับ = รายการเริ่มต้น
  const unitList = (data?.fieldUnits?.length ? data.fieldUnits.map((u) => u.unit) : UNITS);
  // TYPE ตอนเพิ่มช่อง: ชนิดพื้นฐาน + ชนิดสำเร็จรูป (P:id = ชนิดพื้นฐาน + หน่วยเริ่มต้น)
  const typeOptions = [
    ...(data?.hasDropdown ? CF_TYPES : CF_TYPES.filter((t) => t.value !== "SELECT")),
    ...(data?.fieldTypes ?? []).map((t) => ({ value: `P:${t.id}`, label: `🧩 ${t.name} (${typeName(t.baseType)}${t.unit ? ` • ${t.unit}` : ""})` })),
  ];
  const pickType = (v: string) => {
    const p = v.startsWith("P:") ? data?.fieldTypes?.find((t) => `P:${t.id}` === v) : null;
    setNf(p ? { ...nf, preset: v, type: p.baseType, unit: p.unit ?? "" } : { ...nf, preset: "", type: v });
  };

  // ใช้ช่องที่มีอยู่แล้วของคลังอื่น
  async function copyField(f: CField) {
    const code = stockOf(cur)?.code ?? "";
    if (!(await dlg.confirm({ title: "USE FIELD", ok: "＋ ADD", message: `เพิ่มช่อง "${f.label}" (${typeName(f.type)}${f.unit ? ` • ${f.unit}` : ""}) จากคลัง ${stockOf(f.stockId)?.code ?? ""} ให้คลัง ${code}?\n\nชนิด / หน่วย / รายการ DROPDOWN / การช่วยกรอก เหมือนเดิม · ค่าของสินค้าแยกตามคลัง` }))) return;
    try {
      const r = await api<{ message: string }>(`/products/admin/fields/${f.fieldId}/copy`, { method: "POST", body: { stkId: cur } });
      toast.show("CUSTOM FIELD", r.message, "ok");
      setChanged(true);
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }

  // ➕ เพิ่ม / แก้ / ลบ ช่องกรอกของคลัง (ยืนยันก่อนทุกครั้ง)
  async function addField() {
    if (!data || !cur) return;
    const label = nf.label.trim();
    if (!label) return toast.show("WARNING", "กรุณากรอกชื่อช่อง", "warn");
    const code = stockOf(cur)?.code ?? "";
    if (!(await dlg.confirm({ title: "ADD FIELD", ok: "＋ ADD", message: `เพิ่มช่อง "${label.toUpperCase()}" (${typeName(nf.type)}${nf.type === "NUMBER" && nf.unit.trim() ? ` • หน่วย ${nf.unit.trim().toUpperCase()}` : ""}) ให้คลัง ${code}?

แล้วเลือกให้แสดงได้ที่ FORM FIELDS / TABLE COLUMNS และหน้า Store (EDIT STOCK) · Template Excel ใช้ตาม FORM FIELDS` }))) return;
    try {
      const r = await api<{ message: string }>("/products/admin/fields", { method: "POST", body: { stkId: cur, label, type: nf.type, unit: nf.type === "NUMBER" ? nf.unit : null, ...helperBody(nf) } });
      toast.show("CUSTOM FIELD", r.message + (nf.type === "SELECT" ? "\nเพิ่มรายการให้เลือกได้ที่เมนู DROPDOWN LISTS" : ""), "ok");
      setNf({ label: "", type: nf.type, unit: "", suggest: false, auto: false, autoFrom: "", preset: "" });
      setChanged(true);
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }
  async function saveField() {
    if (!ef) return;
    try {
      if (ef.type === "SELECT" && data?.customFields.find((f) => f.fieldId === ef.id)?.type !== "SELECT"
        && !(await dlg.confirm({ title: "CHANGE TO DROPDOWN", ok: "CHANGE", message: "เปลี่ยนเป็น DROPDOWN?\nค่าที่สินค้ากรอกไว้แล้วจะกลายเป็นรายการให้เลือกให้อัตโนมัติ" }))) return;
      const r = await api<{ message: string }>(`/products/admin/fields/${ef.id}`, { method: "PUT", body: { stkId: cur, label: ef.label, type: ef.type, unit: ef.type === "NUMBER" ? ef.unit : null, ...helperBody(ef) } });
      toast.show("CUSTOM FIELD", r.message, "ok");
      setEf(null);
      setChanged(true);
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }
  async function deleteField(f: CField) {
    if (
      !(await dlg.confirm({
        title: "DELETE FIELD",
        danger: true,
        ok: "🗑 DELETE",
        message: `ลบช่อง "${f.label}" ของคลัง ${stockOf(f.stockId)?.code ?? ""}?

ค่าที่เคยกรอกไว้ ${f.values.toLocaleString()} รายการจะถูกลบด้วย และเอาออกจาก FORM FIELDS / TABLE COLUMNS / หน้า Store ให้อัตโนมัติ
ลบแล้วกู้คืนไม่ได้`,
      }))
    )
      return;
    try {
      const r = await api<{ message: string }>(`/products/admin/fields/${f.fieldId}/delete`, { method: "POST" });
      toast.show("CUSTOM FIELD", r.message, "ok");
      setChanged(true);
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }

  // ▾ รายการของ DROPDOWN
  const listField = data?.customFields.find((f) => f.fieldId === lf && f.stockId === cur && f.type === "SELECT") ?? data?.customFields.find((f) => f.stockId === cur && f.type === "SELECT");
  async function optRun(fn: () => Promise<{ message: string }>) {
    try {
      const r = await fn();
      toast.show("DROPDOWN", r.message, "ok");
      setChanged(true);
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }
  const addOpt = () => {
    if (!listField || !nopt.trim()) return;
    const v = nopt.trim();
    setNopt("");
    optRun(() => api(`/products/admin/fields/${listField.fieldId}/options`, { method: "POST", body: { value: v } }));
  };
  const saveOpt = () => {
    if (!eo || !eo.value.trim()) return;
    const o = eo;
    setEo(null);
    optRun(() => api(`/products/admin/options/${o.id}`, { method: "PUT", body: { value: o.value } }));
  };
  async function delOpt(o: COpt) {
    if (!listField) return;
    if (
      !(await dlg.confirm({
        title: "DELETE ITEM",
        danger: true,
        ok: "🗑 DELETE",
        message: `ลบรายการ "${o.value}" ออกจาก ${listField.label}?` + (o.uses > 0 ? `\n\nสินค้าที่เลือกค่านี้อยู่ ${o.uses.toLocaleString()} รายการจะกลายเป็นค่าว่าง` : ""),
      }))
    )
      return;
    optRun(() => api(`/products/admin/options/${o.id}/delete`, { method: "POST" }));
  }
  const moveOpt = (i: number, d: number) => {
    if (!listField) return;
    const ids = listField.options.map((o) => o.id);
    if (i + d < 0 || i + d >= ids.length) return;
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    optRun(() => api(`/products/admin/fields/${listField.fieldId}/options/order`, { method: "POST", body: ids }));
  };

  // ชื่อช่องต้นทางของการเติมอัตโนมัติ
  const autoName = (k: string) => AUTO_SRC.find((o) => o.key === k)?.label ?? data?.customFields.find((f) => f.key === k)?.label ?? k;
  // ☑ ช่วยกรอก: แสดงค่าที่เคยกรอก / เติมอัตโนมัติจากช่องอื่น (เลือกต้นทางได้ 1 ช่อง)
  const helperUi = (h: { suggest: boolean; auto: boolean; autoFrom: string }, set: (p: Partial<{ suggest: boolean; auto: boolean; autoFrom: string }>) => void, self?: string) => (
    <div className="cf-help">
      <Checkbox checked={h.suggest} onChange={(v) => set({ suggest: v })} label="แสดงค่าที่เคยกรอกไว้ให้เลือก" />
      <Checkbox checked={h.auto} onChange={(v) => set({ auto: v, autoFrom: v ? h.autoFrom || "SUPPLIER" : h.autoFrom })} label="เติมอัตโนมัติจากช่อง" />
      {h.auto && (
        <MenuSelect
          compact
          className="w-full"
          value={h.autoFrom || "SUPPLIER"}
          options={[...AUTO_SRC, ...(data?.customFields ?? []).filter((f) => f.stockId === cur && f.key !== self).map((f) => ({ key: f.key, label: `${f.label} (ช่องเพิ่มเอง)` }))].map((o) => ({ value: o.key, label: o.label }))}
          onChange={(v) => set({ autoFrom: v })}
        />
      )}
      {h.auto && <p className="text-[11px] font-semibold text-ink-soft">กรอก {autoName(h.autoFrom || "SUPPLIER")} แล้วช่องนี้เติมค่าจากสินค้าที่เคยกรอก {autoName(h.autoFrom || "SUPPLIER")} เดียวกันให้เอง</p>}
    </div>
  );

  const l = layouts[cur];
  // ช่องกรอกเพิ่มเองของคลังที่เลือก -> ตัวเลือกใน FORM FIELDS / TABLE COLUMNS
  const cfOpts = (stk: number): Opt[] => (data?.customFields ?? []).filter((f) => f.stockId === stk).map((f) => ({ key: f.key, label: f.label }));
  const newKeys = new Set((data?.customFields ?? []).filter((f) => f.isNew).map((f) => f.key));
  const labelOf = (opts: Opt[], k: string) => opts.find((o) => o.key === k)?.label ?? data?.customFields.find((f) => f.key === k)?.label ?? k;
  const stockOf = (id: number) => data?.stocks.find((s) => s.stkId === id);
  const picked = data ? data.stocks.filter((s) => chosen.includes(s.stkId)) : [];

  // ปุ่มเลือก (GROUP BY / คอลัมน์): ขอบสี ชี้แล้วสีเต็มขยายจากกลางปุ่ม · on = เลือกอยู่
  const fill = (on: boolean, text: React.ReactNode, onClick: () => void, key: string, extra = "") => (
    <button key={key} type="button" onClick={onClick} className={`fill-btn ${on ? "is-on" : ""} ${extra}`}>
      {text}
    </button>
  );

  // ลำดับที่เลือก (ตัวเลข + ◀ เลื่อนขึ้นก่อน + × เอาออก) · ที่ยังไม่เลือก = ＋ เพิ่มต่อท้าย
  const orderList = (list: string[], opts: Opt[], onChange: (v: string[]) => void, locked?: string | string[]) => (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {list.length === 0 && <span className="text-xs font-bold text-ink-soft">ยังไม่ได้เลือก</span>}
        {list.map((k, i) => (
          <span key={k} className="ord-chip">
            <b className="ord-no">{i + 1}</b>
            <button type="button" disabled={i === 0} title="เลื่อนขึ้นก่อน" onClick={() => onChange(list.map((x, j) => (j === i - 1 ? k : j === i ? list[i - 1] : x)))} className="ord-mv">
              ◀
            </button>
            <span className="px-0.5">{labelOf(opts, k)}</span>
            {newKeys.has(k) && <NewDot />}
            {(Array.isArray(locked) ? locked.includes(k) : k === locked) ? (
              <span className="ord-lock" title="จำเป็นต้องมี">
                🔒
              </span>
            ) : (
              <button type="button" title="เอาออก" onClick={() => onChange(list.filter((x) => x !== k))} className="ord-x">
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      {opts.some((o) => !list.includes(o.key)) && (
        <div className="flex flex-wrap gap-2 border-t border-dashed border-line pt-3">
          {opts.filter((o) => !list.includes(o.key)).map((o) => fill(false, <>＋ {o.label}{newKeys.has(o.key) && <NewDot />}</>, () => onChange([...list, o.key]), o.key, "is-add"))}
        </div>
      )}
    </div>
  );

  // การ์ดคลังแบบหน้า Store (Max-Min): แถบสี · ไอคอนประจำคลัง · รหัส / ชื่อ · จำนวน · ติ๊กถูกเมื่อเลือก
  const stockCard = (o: { id: number; code: string; name?: string; count?: number; type?: string | null; i: number }, on: boolean, onClick: () => void, tone: "danger" | "accent", mark?: boolean) => {
    const [ic, c0] = o.id === 0 ? ["", "#6750a4"] : stockIcon(o.code, o.i, o.type);
    const col = tone === "danger" && on ? "#ef4444" : c0;
    return (
      <button key={o.id} type="button" onClick={onClick} className={`adm-card ${on ? "is-on" : ""}`} style={{ "--c": col } as React.CSSProperties}>
        <span className="adm-bar" />
        <span className="adm-ic" style={tileStyle(c0)}>
          {o.id === 0 ? (
            <svg viewBox="0 0 24 24" className="size-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
              <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
              <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
              <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
            </svg>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ic} alt="" className="size-6 object-contain" draggable={false} />
          )}
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-1.5 truncate text-[15px] font-extrabold text-[#1f2350]">
            {o.code} {mark && <span className="adm-dirty" title="ยังไม่ได้ SAVE" />}
          </span>
          {o.name && <span className="block truncate text-[11px] font-semibold text-ink-soft">{o.name}</span>}
          {o.count !== undefined && (
            <span className="mt-1 block text-[11px] font-extrabold" style={{ color: c0 }}>
              <span className="text-lg tabular-nums">{o.count.toLocaleString()}</span> ITEMS
            </span>
          )}
        </span>
        <span className="adm-check" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 12.5 4 4 8-9" />
          </svg>
        </span>
      </button>
    );
  };

  const TABS: [Tab, string, string, React.ReactNode][] = [
    ["DELETE", "STOCK DELETE", "ลบสินค้าตามคลัง", <path key="d" d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />],
    ["FIELDS", "CUSTOM FIELDS", "เพิ่ม / แก้ / ลบ ช่องกรอกของคลัง", <path key="cf" d="M12 5v14M5 12h14M4 4h4M16 4h4M4 20h4M16 20h4" />],
    ["LISTS", "DROPDOWN LISTS", "รายการให้เลือกของช่อง DROPDOWN", <path key="dl" d="M4 6h11M4 12h11M4 18h7M18 15l2.5 3 2.5-3" />],
    ["FORM", "FORM FIELDS", "ช่องกรอกลงทะเบียน / Template", <path key="f" d="M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4" />],
    ["COLUMNS", "TABLE COLUMNS", "คอลัมน์ / จัดกลุ่ม", <path key="c" d="M4 5h16v14H4zM4 10h16M10 10v9M15 10v9" />],
    ["QR", "QR CODE", "ข้อมูลใน QR / ข้อความใต้ QR", <path key="q" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5" />],
    ["PANTA", "PICKLIST PANTA", "ข้อมูลใน QR ใบ Pick List Panta", <path key="pp" d="M5 4h14v16H5zM8.5 8h7M8.5 12h7M8.5 16h4" />],
  ];

  const tabName = TABS.find((x) => x[0] === tab)?.[1] ?? "";
  const pick = (t: Tab) => {
    setTab(t);
    setDrawer(false);
    if ((t === "FORM" || t === "FIELDS" || t === "LISTS") && cur === 0 && data) setCur(data.stocks[0]?.stkId ?? 0);
    if (t === "PANTA" && data && !data.pantaStocks?.includes(cur)) setCur(data.pantaStocks?.[0] ?? 0);
    setEf(null);
    setEo(null);
  };
  const burger = (onClick: () => void, label: string) => (
    <button type="button" className="adm-burger" onClick={onClick} aria-label={label} title={label}>
      <span />
      <span />
      <span />
    </button>
  );
  const foot =
    tab === "FIELDS" || tab === "LISTS" ? (
      <span className="text-xs font-bold text-ink-soft">เพิ่ม / แก้ / ลบ มีผลทันที (ไม่ต้องกด SAVE) · ลง Activity Log ทุกครั้ง</span>
    ) : tab === "DELETE" ? (
      <button className="cta-btn is-red ml-auto" disabled={busy || chosen.length === 0 || !reason.trim() || (!all && ticked.length === 0)} onClick={doDelete}>
        🗑 DELETE
      </button>
    ) : (
      <>
        {tab === "FORM" && l && (
          <button className="fill-btn is-sm" onClick={() => data && edit((x) => ({ ...x, formFields: data.formFields.map((o) => o.key) }))}>
            ALL FIELDS
          </button>
        )}
        {tab === "COLUMNS" && l && (
          <button className="fill-btn is-sm" onClick={() => data && edit((x) => ({ ...x, columns: [...data.defaultOrder], groupBy: "CATEGORY" }))}>
            RESET
          </button>
        )}
        <button className="cta-btn is-purple ml-auto" disabled={dirty.length === 0} onClick={() => saveLayouts(tab as "COLUMNS" | "QR" | "FORM" | "PANTA")}>
          💾 SAVE {dirty.length > 0 ? `(${dirty.length})` : ""}
        </button>
      </>
    );

  return (
    <Modal open size="xl" flush title={`🛠 ADMIN • ${tabName}`} onClose={close}>
      {/* Sidebar ติดขอบซ้ายสูงเต็มหน้าต่าง (แบบเมนูหลัก) · พับเหลือไอคอนได้ · มือถือ = เมนูเลื่อนออกจากซ้าย */}
      <div className={`adm-shell ${mini ? "is-mini" : ""} ${drawer ? "is-drawer" : ""}`}>
        <nav className="adm-nav">
          <div className="adm-nav-head">
            {burger(() => (window.matchMedia("(max-width: 767px)").matches ? setDrawer(false) : toggleMini()), mini ? "กางเมนู" : "พับเมนู")}
            <span className="adm-nav-title">
              ADMIN
              <small>INVENTORY REGISTRATION</small>
            </span>
          </div>
          {TABS.map(([t, txt, hint, path]) => (
            <button key={t} type="button" onClick={() => pick(t)} title={mini ? txt : undefined} className={`adm-item ${tab === t ? "is-on" : ""}`}>
              <svg viewBox="0 0 24 24" className="adm-item-ic" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {path}
              </svg>
              <span className="adm-item-txt">
                <span className="block truncate text-[13.5px] font-extrabold">{txt}</span>
                <span className="adm-item-hint">{hint}</span>
              </span>
            </button>
          ))}
        </nav>
        {drawer && <div className="adm-scrim" onClick={() => setDrawer(false)} />}

        <section className="adm-main">
          <div className="adm-main-head">
            {burger(() => setDrawer(true), "เมนู")}
            <b>{tabName}</b>
          </div>
          <div className="adm-scroll">
            {!data ? (
              <Loading />
            ) : (
              <>
          {tab === "DELETE" && (
            <div key="del" className="adm-pane grid content-start gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="adm-title">SELECT STOCK</div>
                <span className="ml-auto" />
                {fill(
                  chosen.length === data.stocks.length && data.stocks.length > 0,
                  chosen.length === data.stocks.length && data.stocks.length > 0 ? "✓ ALL STOCKS" : "SELECT ALL STOCKS",
                  () => setChosen(chosen.length === data.stocks.length ? [] : data.stocks.map((s) => s.stkId)),
                  "all",
                  "is-sm is-danger",
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 xl:grid-cols-4">
                {data.stocks.map((s, i) =>
                  stockCard(
                    { id: s.stkId, code: s.code, name: s.name, count: s.count, type: s.stockType, i },
                    chosen.includes(s.stkId),
                    () => setChosen((c) => (c.includes(s.stkId) ? c.filter((x) => x !== s.stkId) : [...c, s.stkId])),
                    "danger",
                  ),
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    [false, "DELETE THE TICKED PRODUCTS", `สินค้าที่ติ๊กไว้ในตาราง (${ticked.length} ticked)`, ticked.length === 0],
                    [true, "DELETE ALL PRODUCTS", "สินค้าทั้งหมดในคลังที่เลือก", false],
                  ] as [boolean, string, string, boolean][]
                ).map(([v, t, h, off]) => (
                  <button key={t} type="button" disabled={off} onClick={() => setAll(v)} className={`adm-opt ${all === v ? "is-on" : ""}`}>
                    <span className="adm-radio" />
                    <span className="min-w-0 text-left">
                      <b className="block text-[13px] font-extrabold">{t}</b>
                      <span className="block text-[11px] font-semibold text-ink-soft">{h}</span>
                    </span>
                  </button>
                ))}
              </div>
              <textarea className="field" rows={2} placeholder="เหตุผล (REASON)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className={`adm-sum ${chosen.length > 0 ? "is-warn" : ""}`}>
                {chosen.length === 0
                  ? "Select at least 1 stock."
                  : all
                    ? `All products in ${picked.map((s) => s.code).join(", ")} will be deleted from the system (up to ${picked.reduce((a, s) => a + s.count, 0).toLocaleString()} product(s)).`
                    : `${ticked.length} ticked product(s) will be deleted if they are in ${picked.map((s) => s.code).join(", ")}.`}
              </div>
            </div>
          )}

          {tab === "FIELDS" && (
            <div key="fields" className="adm-pane grid content-start gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold text-ink-soft">VIEW</span>
                {(
                  [
                    ["STOCK", "🏬 FIELDS BY STOCK"],
                    ["ALL", `☰ ALL FIELDS (${data.customFields.length})`],
                    ["TYPES", "🧩 TYPES & UNITS"],
                  ] as const
                ).map(([k, t]) => fill(cfMode === k, t, () => (setCfMode(k), setEf(null), setEt(null), setEu(null)), `cfm-${k}`))}
              </div>
              {cfMode === "ALL" && (
                <div className="adm-box grid content-start gap-3">
                  <div className="adm-title">ช่องกรอกเพิ่มเองทั้งหมด • กด EDIT เพื่อแก้ (ชื่อ / ชนิด / หน่วย / ช่วยกรอก) หรือ DELETE เพื่อลบ</div>
                  {data.customFields.length === 0 && <div className="py-3 text-sm font-bold text-ink-soft">ยังไม่มีช่องเพิ่มเอง</div>}
                  {data.stocks
                    .filter((st) => data.customFields.some((f) => f.stockId === st.stkId))
                    .map((st) => (
                      <div key={st.stkId} className="grid gap-2">
                        <div className="text-[12px] font-extrabold text-accent">{st.code}</div>
                        {data.customFields
                          .filter((f) => f.stockId === st.stkId)
                          .map((f, i) => (
                            <div key={f.fieldId} className="cf-row" style={{ "--i": i } as React.CSSProperties}>
                              <span className="cf-key">{f.key}</span>
                              <b className="min-w-0 flex-1 truncate text-[14px] text-[#1f2350]">
                                {f.label}
                                {f.isNew && <NewDot />}
                              </b>
                              {f.suggest && <span className="cf-type">☰ SUGGEST</span>}
                              {f.autoFrom && <span className="cf-type">⚡ AUTO ← {autoName(f.autoFrom)}</span>}
                              <span className="cf-type">
                                {typeName(f.type)}
                                {f.unit ? ` • ${f.unit}` : ""}
                              </span>
                              <span className="text-[11px] font-bold text-ink-soft">{f.values.toLocaleString()} ค่า</span>
                              <button
                                className="fill-btn is-xs"
                                onClick={() => (setCur(f.stockId), setCfMode("STOCK"), setEf({ id: f.fieldId, label: f.label, type: f.type, unit: f.unit ?? "", suggest: !!f.suggest, auto: !!f.autoFrom, autoFrom: f.autoFrom ?? "" }))}
                              >
                                ✏ EDIT
                              </button>
                              <button className="fill-btn is-xs text-danger" onClick={() => deleteField(f)}>
                                🗑 DELETE
                              </button>
                            </div>
                          ))}
                      </div>
                    ))}
                </div>
              )}
              {cfMode === "TYPES" &&
                (!data.hasPresets ? (
                  <div className="adm-sum is-warn">ฐานข้อมูลยังไม่รองรับ - รัน database/nexus/15_Custom_Field_Types_Units.sql บนฐานข้อมูลของระบบ</div>
                ) : (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <div className="adm-box grid content-start gap-2">
                      <div className="adm-title mb-1">🧩 ชนิดข้อมูลสำเร็จรูป (TYPE) • เลือกได้ในช่อง TYPE ตอนเพิ่มช่อง</div>
                      <p className="text-[11px] font-semibold text-ink-soft">ชนิดพื้นฐาน TEXT / NUMBER / DATE / DROPDOWN มีเสมอ · สร้างชนิดของตัวเองได้ เช่น WEIGHT = NUMBER + KG · CYCLE TIME = NUMBER + SEC</p>
                      {(data.fieldTypes ?? []).length === 0 && <div className="py-2 text-sm font-bold text-ink-soft">ยังไม่มีชนิดสำเร็จรูป - เพิ่มได้ด้านล่าง</div>}
                      {(data.fieldTypes ?? []).map((t, i) =>
                        et?.id === t.id ? (
                          <div key={t.id} className="cf-row is-edit">
                            <input className="field fx-in min-w-0 flex-1" autoFocus maxLength={40} value={et.name} onChange={(e) => setEt({ ...et, name: e.target.value })} />
                            <MenuSelect compact className="w-[170px]" value={et.baseType} options={CF_TYPES} onChange={(v) => setEt({ ...et, baseType: v })} />
                            {et.baseType === "NUMBER" && <MenuSelect compact className="w-[110px]" value={et.unit ?? ""} options={[{ value: "", label: "— ไม่มี —" }, ...unitList.map((u) => ({ value: u, label: u }))]} onChange={(v) => setEt({ ...et, unit: v })} />}
                            <button className="cta-btn is-purple is-sm" onClick={() => saveType(et, et.id)}>
                              💾 SAVE
                            </button>
                            <button className="fill-btn is-xs" onClick={() => setEt(null)}>
                              CANCEL
                            </button>
                          </div>
                        ) : (
                          <div key={t.id} className="cf-row" style={{ "--i": i } as React.CSSProperties}>
                            <b className="min-w-0 flex-1 truncate text-[14px] text-[#1f2350]">🧩 {t.name}</b>
                            <span className="cf-type">
                              {typeName(t.baseType)}
                              {t.unit ? ` • ${t.unit}` : ""}
                            </span>
                            <button className="fill-btn is-xs" onClick={() => setEt(t)}>
                              ✏ EDIT
                            </button>
                            <button className="fill-btn is-xs text-danger" onClick={() => delPreset("types", t.id, t.name)}>
                              🗑 DELETE
                            </button>
                          </div>
                        ),
                      )}
                      <div className="cf-row is-edit mt-2">
                        <input className="field fx-in min-w-0 flex-1" maxLength={40} placeholder="ชื่อชนิด เช่น WEIGHT / CYCLE TIME" value={nt.name} onChange={(e) => setNt({ ...nt, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && nt.name.trim() && saveType(nt)} />
                        <MenuSelect compact className="w-[170px]" value={nt.baseType} options={CF_TYPES} onChange={(v) => setNt({ ...nt, baseType: v })} />
                        {nt.baseType === "NUMBER" && <MenuSelect compact className="w-[110px]" value={nt.unit} options={[{ value: "", label: "— ไม่มี —" }, ...unitList.map((u) => ({ value: u, label: u }))]} onChange={(v) => setNt({ ...nt, unit: v })} />}
                        <button className="cta-btn is-purple is-sm" disabled={!nt.name.trim()} onClick={() => saveType(nt)}>
                          ＋ ADD TYPE
                        </button>
                      </div>
                    </div>
                    <div className="adm-box grid content-start gap-2">
                      <div className="adm-title mb-1">📏 หน่วย (UNIT) ของช่อง NUMBER</div>
                      {UNIT_GROUPS.filter((g) => (data.fieldUnits ?? []).some((u) => u.group === g.value)).map((g) => (
                        <div key={g.value} className="grid gap-1.5">
                          <span className="text-[11px] font-extrabold text-ink-soft">{g.label}</span>
                          <div className="flex flex-wrap gap-2">
                            {(data.fieldUnits ?? [])
                              .filter((u) => u.group === g.value)
                              .map((u) =>
                                eu?.id === u.id ? (
                                  <span key={u.id} className="flex items-center gap-1.5">
                                    <input className="field fx-in w-[90px]" autoFocus maxLength={20} value={eu.unit} onChange={(e) => setEu({ ...eu, unit: e.target.value })} onKeyDown={(e) => (e.key === "Enter" ? saveUnit(eu, eu.id) : e.key === "Escape" && setEu(null))} />
                                    <MenuSelect compact className="w-[150px]" value={eu.group} options={UNIT_GROUPS} onChange={(v) => setEu({ ...eu, group: v })} />
                                    <button className="cta-btn is-purple is-sm" onClick={() => saveUnit(eu, eu.id)}>
                                      💾
                                    </button>
                                    <button className="fill-btn is-xs" onClick={() => setEu(null)}>
                                      ✕
                                    </button>
                                  </span>
                                ) : (
                                  <span key={u.id} className="unit-chip is-edit">
                                    <button type="button" title="แก้ไข" onClick={() => setEu(u)}>
                                      {u.unit}
                                    </button>
                                    <button type="button" className="unit-x" title="ลบ" onClick={() => delPreset("units", u.id, u.unit)}>
                                      ×
                                    </button>
                                  </span>
                                ),
                              )}
                          </div>
                        </div>
                      ))}
                      <div className="cf-row is-edit mt-2">
                        <input className="field fx-in min-w-0 flex-1" maxLength={20} placeholder="หน่วยใหม่ เช่น RPM / %" value={nu.unit} onChange={(e) => setNu({ ...nu, unit: e.target.value })} onKeyDown={(e) => e.key === "Enter" && nu.unit.trim() && saveUnit(nu)} />
                        <MenuSelect compact className="w-[170px]" value={nu.group} options={UNIT_GROUPS} onChange={(v) => setNu({ ...nu, group: v })} />
                        <button className="cta-btn is-purple is-sm" disabled={!nu.unit.trim()} onClick={() => saveUnit(nu)}>
                          ＋ ADD UNIT
                        </button>
                      </div>
                      <p className="text-[11px] font-semibold text-ink-soft">กดที่หน่วยเพื่อแก้ไข · × เพื่อลบ · ช่องที่ใช้หน่วยอยู่แล้วไม่เปลี่ยน</p>
                    </div>
                  </div>
                ))}
              {cfMode === "STOCK" && (<>
              <div className="adm-title">SELECT STOCK</div>
              <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {data.stocks.map((st, i) =>
                  stockCard({ id: st.stkId, code: st.code, name: `${data.customFields.filter((f) => f.stockId === st.stkId).length} CUSTOM FIELD(S)`, type: st.stockType, i }, cur === st.stkId, () => (setCur(st.stkId), setEf(null)), "accent"),
                )}
              </div>
              {!data.hasCustomFields ? (
                <div className="adm-sum is-warn">ฐานข้อมูลยังไม่รองรับ - รัน database/nexus/12_Custom_Fields.sql บนฐานข้อมูลของระบบ</div>
              ) : cur ? (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                  <div className="adm-box grid content-start gap-2">
                    <div className="adm-title mb-1">ช่องกรอกเพิ่มเองของ {stockOf(cur)?.code}</div>
                    {data.customFields.filter((f) => f.stockId === cur).length === 0 && <div className="py-3 text-sm font-bold text-ink-soft">ยังไม่มีช่องเพิ่มเอง - เพิ่มได้ที่กล่องด้านขวา</div>}
                    {data.customFields
                      .filter((f) => f.stockId === cur)
                      .map((f, i) =>
                        ef?.id === f.fieldId ? (
                          <div key={f.fieldId} className="cf-row is-edit">
                            <input className="field fx-in min-w-0 flex-1" autoFocus maxLength={60} value={ef.label} onChange={(e) => setEf({ ...ef, label: e.target.value })} onKeyDown={(e) => (e.key === "Enter" ? saveField() : e.key === "Escape" && setEf(null))} />
                            <MenuSelect compact className="w-[210px]" value={ef.type} options={CF_TYPES} onChange={(v) => setEf({ ...ef, type: v })} />
                            {ef.type === "NUMBER" && <input className="field fx-in w-[110px]" maxLength={20} list="cf-units" placeholder="หน่วย เช่น KG" value={ef.unit} onChange={(e) => setEf({ ...ef, unit: e.target.value })} />}
                            <button className="cta-btn is-purple is-sm" onClick={saveField}>
                              💾 SAVE
                            </button>
                            <button className="fill-btn is-xs" onClick={() => setEf(null)}>
                              CANCEL
                            </button>
                            {data.hasHelpers && <div className="basis-full">{helperUi(ef, (p) => setEf({ ...ef, ...p }), f.key)}</div>}
                          </div>
                        ) : (
                          <div key={f.fieldId} className="cf-row" style={{ "--i": i } as React.CSSProperties}>
                            <span className="cf-key">{f.key}</span>
                            <b className="min-w-0 flex-1 truncate text-[14px] text-[#1f2350]">
                              {f.label}
                              {f.isNew && <NewDot />}
                            </b>
                            {f.suggest && <span className="cf-type" title="ตอนกรอกแสดงค่าที่เคยกรอกให้เลือก">☰ SUGGEST</span>}
                            {f.autoFrom && <span className="cf-type" title="เติมค่าให้อัตโนมัติจากช่องนี้">⚡ AUTO ← {autoName(f.autoFrom)}</span>}
                            <span className="cf-type">
                              {typeName(f.type)}
                              {f.unit ? ` • ${f.unit}` : ""}
                            </span>
                            {f.type === "SELECT" && (
                              <button className="cf-type is-list" onClick={() => (setLf(f.fieldId), setTab("LISTS"))} title="จัดการรายการให้เลือก">
                                ▾ {f.options.length} รายการ
                              </button>
                            )}
                            <span className="text-[11px] font-bold text-ink-soft">{f.values.toLocaleString()} ค่า</span>
                            <button className="fill-btn is-xs" onClick={() => setEf({ id: f.fieldId, label: f.label, type: f.type, unit: f.unit ?? "", suggest: !!f.suggest, auto: !!f.autoFrom, autoFrom: f.autoFrom ?? "" })}>
                              ✏ EDIT
                            </button>
                            <button className="fill-btn is-xs text-danger" onClick={() => deleteField(f)}>
                              🗑 DELETE
                            </button>
                          </div>
                        ),
                      )}
                  </div>
                  <div className="adm-box grid content-start gap-3">
                    <div className="adm-title">＋ เพิ่มช่องใหม่ให้ {stockOf(cur)?.code}</div>
                    <label className="fx">
                      <span className="fx-cap">ชื่อช่อง (FIELD NAME)</span>
                      <input className="field fx-in" maxLength={60} placeholder="เช่น COLOR / LOT SIZE / EXPIRE DATE" value={nf.label} onChange={(e) => setNf({ ...nf, label: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addField()} />
                    </label>
                    <div className="fx">
                      <span className="fx-cap">ชนิดข้อมูล (TYPE)</span>
                      <MenuSelect compact className="w-full" value={nf.preset || nf.type} options={typeOptions} onChange={pickType} />
                    </div>
                    {nf.type === "NUMBER" && (
                      <label className="fx">
                        <span className="fx-cap">หน่วย (UNIT) - ไม่บังคับ</span>
                        <input className="field fx-in" maxLength={20} list="cf-units" placeholder="เลือกด้านล่าง หรือพิมพ์เอง" value={nf.unit} onChange={(e) => setNf({ ...nf, unit: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addField()} />
                        <span className="unit-chips">
                          {unitList.map((u) => (
                            <button key={u} type="button" className={`unit-chip ${nf.unit.trim().toUpperCase() === u ? "is-on" : ""}`} onClick={() => setNf({ ...nf, unit: nf.unit.trim().toUpperCase() === u ? "" : u })}>
                              {u}
                            </button>
                          ))}
                        </span>
                      </label>
                    )}
                    {data.hasHelpers && helperUi(nf, (p) => setNf({ ...nf, ...p }))}
                    {nf.type === "SELECT" && <p className="text-[11px] font-bold text-accent">▾ เพิ่มแล้วไปเพิ่มรายการให้เลือกที่เมนู DROPDOWN LISTS</p>}
                    <button className="cta-btn is-purple" onClick={addField} disabled={!nf.label.trim()}>
                      ＋ ADD FIELD
                    </button>
                    {(() => {
                      // ช่องของคลังอื่นที่คลังนี้ยังไม่มี (ชื่อไม่ซ้ำ) -> กดเพื่อใช้กับคลังนี้
                      const mine = new Set(data.customFields.filter((f) => f.stockId === cur).map((f) => f.label));
                      const seen = new Set<string>();
                      const others = data.customFields.filter((f) => f.stockId !== cur && !mine.has(f.label) && !seen.has(f.label) && (seen.add(f.label), true));
                      return others.length > 0 ? (
                        <div className="grid gap-2 border-t border-dashed border-line pt-3">
                          <span className="fx-cap">ใช้ช่องที่มีอยู่แล้วของคลังอื่น</span>
                          <div className="flex flex-wrap gap-2">
                            {others.map((f) =>
                              fill(false, <>＋ {f.label}<small className="ml-1 opacity-60">{stockOf(f.stockId)?.code}</small>{f.isNew && <NewDot />}</>, () => copyField(f), `cp-${f.fieldId}`, "is-add"),
                            )}
                          </div>
                        </div>
                      ) : null;
                    })()}
                    <datalist id="cf-units">
                      {unitList.map((u) => (
                        <option key={u} value={u} />
                      ))}
                    </datalist>
                    <p className="text-[11px] font-semibold leading-relaxed text-ink-soft">
                      เพิ่มแล้ว: เลือกให้แสดงที่ FORM FIELDS (ช่องกรอก + Template / Import Excel ใช้ชื่อช่องเป็นหัวคอลัมน์) · TABLE COLUMNS (ตารางหน้านี้) · หน้า Store &gt; EDIT STOCK &gt; TABLE COLUMNS (ตารางคลัง)
                    </p>
                  </div>
                </div>
              ) : null}
              </>)}
            </div>
          )}

          {tab === "LISTS" && (
            <div key="lists" className="adm-pane grid content-start gap-4">
              <div className="adm-title">SELECT STOCK</div>
              <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {data.stocks.map((st, i) =>
                  stockCard({ id: st.stkId, code: st.code, name: `${data.customFields.filter((f) => f.stockId === st.stkId && f.type === "SELECT").length} DROPDOWN`, type: st.stockType, i }, cur === st.stkId, () => (setCur(st.stkId), setEo(null)), "accent"),
                )}
              </div>
              {!data.hasDropdown ? (
                <div className="adm-sum is-warn">ฐานข้อมูลยังไม่รองรับ - รัน database/nexus/13_Custom_Field_Unit_Dropdown.sql บนฐานข้อมูลของระบบ</div>
              ) : !listField ? (
                <div className="adm-sum">คลัง {stockOf(cur)?.code} ยังไม่มีช่อง DROPDOWN - เพิ่มที่เมนู CUSTOM FIELDS (เลือกชนิด DROPDOWN)</div>
              ) : (
                <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
                  <div className="adm-box grid content-start gap-2">
                    <div className="adm-title mb-1">ช่อง DROPDOWN ของ {stockOf(cur)?.code}</div>
                    {data.customFields
                      .filter((f) => f.stockId === cur && f.type === "SELECT")
                      .map((f, i) => (
                        <button key={f.fieldId} type="button" className={`fm-item ${listField.fieldId === f.fieldId ? "is-on" : ""}`} style={{ "--i": i } as React.CSSProperties} onClick={() => (setLf(f.fieldId), setEo(null))}>
                          <span className="fm-dot" />
                          <span className="min-w-0 flex-1 truncate">{f.label}</span>
                          <span className="fm-tag">{f.options.length}</span>
                        </button>
                      ))}
                  </div>
                  <div className="adm-box grid content-start gap-3">
                    <div className="adm-title">รายการให้เลือกของ {listField.label} (เรียงตามที่แสดงใน DROPDOWN)</div>
                    <div className="flex gap-2">
                      <input className="field fx-in min-w-0 flex-1" maxLength={200} placeholder="รายการใหม่ แล้วกด Enter / ＋ ADD" value={nopt} onChange={(e) => setNopt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addOpt()} />
                      <button className="cta-btn is-purple" disabled={!nopt.trim()} onClick={addOpt}>
                        ＋ ADD
                      </button>
                    </div>
                    {listField.options.length === 0 && <div className="py-2 text-sm font-bold text-ink-soft">ยังไม่มีรายการ - พิมพ์ด้านบนแล้วกด ＋ ADD</div>}
                    <div className="grid gap-1.5">
                      {listField.options.map((o, i) => (
                        <div key={o.id} className="dept-row" style={{ "--i": i } as React.CSSProperties}>
                          <span className="dept-no">{i + 1}</span>
                          {eo?.id === o.id ? (
                            <input className="field fx-in !h-9 min-w-0 flex-1" autoFocus maxLength={200} value={eo.value} onChange={(e) => setEo({ ...eo, value: e.target.value })} onKeyDown={(e) => (e.key === "Enter" ? saveOpt() : e.key === "Escape" && setEo(null))} onBlur={saveOpt} />
                          ) : (
                            <button type="button" className="min-w-0 flex-1 truncate text-left text-sm font-bold text-[#1f2350]" title="คลิกเพื่อแก้ไข" onClick={() => setEo({ id: o.id, value: o.value })}>
                              {o.value}
                            </button>
                          )}
                          {o.uses > 0 && <span className="cf-type">{o.uses.toLocaleString()} ใช้อยู่</span>}
                          <span className="dept-acts">
                            <button type="button" className="dept-btn" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => moveOpt(i, -1)}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="m6 15 6-6 6 6" />
                              </svg>
                            </button>
                            <button type="button" className="dept-btn" aria-label="Move down" title="Move down" disabled={i === listField.options.length - 1} onClick={() => moveOpt(i, 1)}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="m6 9 6 6 6-6" />
                              </svg>
                            </button>
                            <button type="button" className="dept-btn" aria-label="Edit" title="แก้ไข" onClick={() => setEo({ id: o.id, value: o.value })}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
                              </svg>
                            </button>
                            <button type="button" className="dept-btn is-del" aria-label="Delete" title="ลบ" onClick={() => delOpt(o)}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
                              </svg>
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] font-semibold text-ink-soft">แก้ชื่อรายการ = สินค้าที่เลือกค่าเดิมเปลี่ยนตามให้ · ลบรายการ = สินค้าที่เลือกค่านั้นเป็นค่าว่าง · Import Excel ต้องใส่ค่าที่ตรงกับรายการ</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "FORM" && (
            <div key="form" className="adm-pane grid content-start gap-4">
              <div className="adm-title">SELECT STOCK</div>
              <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {data.layouts
                  .filter((x) => x.stkId !== 0)
                  .map((x, i) => {
                    const st = stockOf(x.stkId);
                    return stockCard({ id: x.stkId, code: x.code, name: st?.name, type: st?.stockType, i }, cur === x.stkId, () => setCur(x.stkId), "accent", dirty.includes(x.stkId));
                  })}
              </div>
              {l && cur !== 0 ? (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="adm-box grid content-start gap-3">
                    <div className="adm-title">ช่องกรอกลงทะเบียนสินค้า (ลำดับตามที่เลือก) • TEMPLATE EXCEL ของคลังนี้ใช้ช่องชุดเดียวกัน</div>
                    {orderList(l.formFields ?? [], [...data.formFields, ...cfOpts(cur)], (v) => edit((x) => ({ ...x, formFields: v })), ["CODE", "NAME"])}
                    <p className="text-[11px] font-semibold text-ink-soft">
                      MASTER COIL / NUMBER COIL / WEIGHT ของคลังที่นับ Coil = ของแต่ละ Coil (MASTER COIL อย่างเดียว = Master ทั้งม้วน) · คลังอื่น WEIGHT = น้ำหนักสินค้า · ช่องที่ไม่ได้เลือก ค่าเดิมของสินค้าไม่ถูกลบ
                    </p>
                    {!data.hasFormFields && <div className="text-xs font-bold text-warning">ฐานข้อมูลยังไม่รองรับ (database/nexus/09_ProductControl_FormFields.sql)</div>}
                  </div>
                  {/* ตัวอย่างฟอร์ม */}
                  <div className="adm-box">
                    <div className="adm-title mb-3">PREVIEW • {data.layouts.find((x) => x.stkId === cur)?.code}</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(l.formFields ?? []).map((k, i) => (
                        <div key={k} className={`fm-prev ${k === "IMAGE" ? "col-span-2" : ""}`} style={{ animationDelay: `${i * 25}ms` }}>
                          <span>{labelOf([...data.formFields, ...cfOpts(cur)], k)}</span>
                          <i />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="adm-sum">เลือกคลังเพื่อตั้งช่องกรอก</div>
              )}
            </div>
          )}

          {(tab === "COLUMNS" || tab === "QR" || tab === "PANTA") && (
            <div key={tab} className="adm-pane grid content-start gap-4">
              <div className="adm-title">SELECT STOCK</div>
              <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                {data.layouts.filter((x) => tab !== "PANTA" || (x.stkId !== 0 && data.pantaStocks?.includes(x.stkId))).map((x, i) => {
                  const st = stockOf(x.stkId);
                  return stockCard({ id: x.stkId, code: x.code, name: x.stkId === 0 ? "ค่าเริ่มต้นของทุกคลัง" : st?.name, type: st?.stockType, i }, cur === x.stkId, () => setCur(x.stkId), "accent", dirty.includes(x.stkId));
                })}
              </div>
              {l && tab === "COLUMNS" && (
                <div className="adm-box grid gap-5">
                  <div>
                    <div className="adm-title mb-2">GROUP BY</div>
                    <div className="flex flex-wrap gap-2">{data.groups.map((g) => fill(l.groupBy === g, g, () => edit((x) => ({ ...x, groupBy: g })), g))}</div>
                  </div>
                  <div>
                    <div className="adm-title mb-2">COLUMNS (ลำดับตามที่เลือก)</div>
                    {orderList(l.columns, [...data.columns, ...cfOpts(cur)], (v) => edit((x) => ({ ...x, columns: v })))}
                  </div>
                  {(() => {
                    const edp = cfOpts(cur).filter((o) => EDP_LABELS.includes(o.label.trim().toUpperCase()));
                    if (edp.length === 0 || !pathAllowed("/edp/planning")) return null;
                    const keys = edp.map((o) => o.key);
                    const on = keys.filter((k) => l.columns.includes(k)).length;
                    return (
                      <div className="rounded-xl border border-dashed border-line p-3">
                        <div className="adm-title mb-1">🏭 EDP COLUMNS ({on}/{keys.length})</div>
                        <p className="mb-2 text-xs font-bold text-ink-soft">ข้อมูลที่ระบบ EDP PLANNING ใช้ · แสดงเป็นคอลัมน์ในตาราง Part Information เท่านั้น (หน้า Store (Max-Min) ไม่เปลี่ยน) · กดเพื่อเปิด / ปิดทีละคอลัมน์ · ลำดับจัดได้ที่ COLUMNS ด้านบน</p>
                        <div className="flex flex-wrap gap-2">
                          {edp.map((o) =>
                            fill(
                              l.columns.includes(o.key),
                              <>
                                {l.columns.includes(o.key) ? "✓ " : "＋ "}
                                {o.label}
                              </>,
                              () => edit((x) => ({ ...x, columns: x.columns.includes(o.key) ? x.columns.filter((k) => k !== o.key) : [...x.columns, o.key] })),
                              "edp-" + o.key,
                            ),
                          )}
                          {on < keys.length && fill(false, "＋ ALL EDP", () => edit((x) => ({ ...x, columns: [...x.columns, ...keys.filter((k) => !x.columns.includes(k))] })), "edp-all", "is-add")}
                          {on > 0 && fill(false, "✕ HIDE EDP", () => edit((x) => ({ ...x, columns: x.columns.filter((k) => !keys.includes(k)) })), "edp-none")}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
              {l && tab === "PANTA" && (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
                  <div className="adm-box grid content-start gap-5">
                    <div>
                      <div className="adm-title mb-2">ข้อมูลใน QR ใบ PICKLIST PANTA (หน้าสแกนอ่าน คั่นด้วย {sepText(pantaSepOf(l))})</div>
                      {orderList(pantaOf(l), data.pantaFields ?? [], (v) => edit((x) => ({ ...x, pantaFields: v.includes("CODE") ? v : ["CODE", ...v] })), "CODE")}
                    </div>
                    <div>
                      <div className="adm-title mb-2">ตัวคั่นช่องใน QR (SEPARATOR)</div>
                      <div className="flex flex-wrap items-center gap-2">
                        {QR_SEPS.map((s) => fill(pantaSepOf(l) === s.value, s.label, () => edit((x) => ({ ...x, pantaSep: s.value })), `psep-${s.label}`))}
                        <input
                          className="field w-24 font-mono"
                          maxLength={5}
                          placeholder="กำหนดเอง"
                          value={QR_SEPS.some((s) => s.value === pantaSepOf(l)) ? "" : pantaSepOf(l)}
                          onChange={(e) => edit((x) => ({ ...x, pantaSep: e.target.value.replace(/[\r\n]/g, "") || ";" }))}
                        />
                      </div>
                    </div>
                    {!data.hasPantaQr && <div className="text-xs font-bold text-warning">ฐานข้อมูลยังไม่รองรับ PICKLIST PANTA (database/nexus/147_Panta_Picklist.sql)</div>}
                    {data.pantaFormat ? (
                      (() => {
                        const f = data.pantaFormat;
                        const same = f.delimiter === pantaSepOf(l) && Object.entries(f.positions).every(([k, p]) => pantaOf(l).indexOf(k) + 1 === p);
                        return (
                          <div className={`rounded-lg px-3 py-2 text-xs font-bold ${same ? "bg-surface-2 text-ink-soft" : "bg-warning/10 text-warning"}`}>
                            <div>BARCODE FORMAT {f.name}: ตัวคั่น {sepText(f.delimiter)} · {Object.entries(f.positions).map(([k, p]) => `${labelOf(data.pantaFields ?? [], k)} = ช่อง ${p}`).join(" · ")}</div>
                            {!same && <div className="mt-1">ลำดับ / ตัวคั่นที่ตั้งไว้ต่างจาก Barcode Format นี้ — สแกนรับเข้าอาจอ่านผิดช่อง ต้องแก้ Barcode Format ให้ตรงกันด้วย</div>}
                          </div>
                        );
                      })()
                    ) : (
                      <div className="text-xs font-bold text-warning">ยังไม่มี Barcode Format Picklist-Panta (สแกนรับเข้าไม่ได้ จนกว่าจะรันสคริปต์ 147)</div>
                    )}
                  </div>
                  <div className="adm-box">
                    <div className="adm-title mb-3">PREVIEW</div>
                    <div className="mx-auto w-fit rounded-2xl bg-white p-3 shadow-[0_10px_24px_-14px_rgb(55_48_107/0.45)]">
                      <QrImage text={pantaOf(l).map((k) => PANTA_SAMPLE[k] ?? k).join(pantaSepOf(l))} size={140} />
                    </div>
                    <div className="mt-3 break-all rounded-lg bg-surface-2 px-2 py-1.5 text-center font-mono text-[10px] text-ink-soft">{pantaOf(l).map((k) => PANTA_SAMPLE[k] ?? k).join(pantaSepOf(l))}</div>
                  </div>
                </div>
              )}
              {l && tab === "QR" && (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
                  <div className="adm-box grid content-start gap-5">
                    <div>
                      <div className="adm-title mb-2">รูปแบบที่ 2 • ข้อมูลใน QR (หน้าสแกนอ่าน คั่นด้วย {sepText(sepOf(l))})</div>
                      {orderList(l.qrFields, data.qrFields, (v) => edit((x) => ({ ...x, qrFields: v.includes("CODE") ? v : ["CODE", ...v] })), "CODE")}
                    </div>
                    <div>
                      <div className="adm-title mb-2">ตัวคั่นช่องใน QR (SEPARATOR)</div>
                      <div className="flex flex-wrap items-center gap-2">
                        {QR_SEPS.map((s) => fill(sepOf(l) === s.value, s.label, () => edit((x) => ({ ...x, qrSep: s.value })), `sep-${s.label}`))}
                        <input
                          className="field w-24 font-mono"
                          maxLength={5}
                          placeholder="กำหนดเอง"
                          value={QR_SEPS.some((s) => s.value === sepOf(l)) ? "" : sepOf(l)}
                          onChange={(e) => edit((x) => ({ ...x, qrSep: e.target.value.replace(/[\r\n]/g, "") || "|" }))}
                        />
                      </div>
                      {!data.hasQrSep && sepOf(l) !== "|" && <div className="mt-2 text-xs font-bold text-warning">ฐานข้อมูลยังไม่รองรับการตั้งตัวคั่น (database/nexus/16_Qr_Separator.sql)</div>}
                    </div>
                    <div>
                      <div className="adm-title mb-2">รูปแบบที่ 1 • ข้อความใต้ QR (บรรทัดแรกตัวหนา)</div>
                      {orderList(l.qrLabel, data.qrFields, (v) => edit((x) => ({ ...x, qrLabel: v })))}
                    </div>
                    {!data.hasQrFields && <div className="text-xs font-bold text-warning">ฐานข้อมูลยังไม่รองรับรูปแบบ QR แบบกำหนดเอง (Update_20261017b.sql)</div>}
                  </div>
                  {/* ตัวอย่างป้าย QR */}
                  <div className="adm-box">
                    <div className="adm-title mb-3">PREVIEW</div>
                    <div className="mx-auto w-fit rounded-2xl bg-white p-3 shadow-[0_10px_24px_-14px_rgb(55_48_107/0.45)]">
                      <QrImage text={l.qrFields.map((k) => (k === "CODE" ? "A250-00017" : k === "NAME" ? "SAMPLE NAME" : k)).join(sepOf(l))} size={140} />
                    </div>
                    <div className="mt-3 text-center text-sm">
                      {l.qrLabel.map((k, i) => (
                        <div key={k} className={i === 0 ? "font-extrabold text-[#1f2350]" : "font-semibold text-ink-soft"}>
                          {labelOf(data.qrFields, k)}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 break-all rounded-lg bg-surface-2 px-2 py-1.5 text-center font-mono text-[10px] text-ink-soft">{l.qrFields.map((k) => labelOf(data.qrFields, k)).join(` ${sepText(sepOf(l))} `)}</div>
                  </div>
                </div>
              )}
            </div>
          )}
              </>
            )}
          </div>
          <div className="adm-foot">{foot}</div>
        </section>
      </div>
    </Modal>
  );
}
