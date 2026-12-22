"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { Checkbox } from "@/components/forms/Checkbox";
import { Loading } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { ChoiceCard, Glyph, GLYPH } from "@/components/buttons/ChoiceCard";
import { api } from "@/lib/api";
import { STOCK_TYPES, tileStyle } from "@/lib/stockIcons";
import { FormatsModal } from "./FormatsModal";
import type { Stock } from "./types";

type Fmt = { fmtId: number; name: string; isActive: boolean };

const COLUMNS: [string, string][] = [
  ["NO", "No."],
  ["IMAGE", "IMAGE"],
  ["CUSTOMER", "CUSTOMER"],
  ["CODE", "PD CODE"],
  ["PARTA", "PART A"],
  ["PARTB", "PART B"],
  ["PARTAB", "PART A / B"],
  ["PARTNO", "PART NO"],
  ["MODEL", "MODEL"],
  ["NAME", "PRODUCT NAME"],
  ["MAXMIN", "MAX / MIN"],
  ["QTY", "QTY"],
  ["BOX", "STOCK (BOX)"],
  ["COIL", "STOCK (COIL)"],
  ["PCS", "STOCK (PCS)"],
  ["REMARK", "REMARK"],
  // ช่องข้อมูลสินค้าจาก Product Control
  ["SUPPLIER", "SUPPLIER"],
  ["CATEGORY", "CATEGORY"],
  ["PACKSIZE", "PACKING"],
  ["BIN", "BIN"],
];
const SUB_ROWS: [string, string][] = [
  ["COILNO", "NUMBER COIL"],
  ["MOTHER", "MASTER COIL"],
  ["WEIGHT", "WEIGHT (KG)"],
  ["COIL", "COIL"],
  ["TON", "TON"],
  ["RECEIVED", "RECEIVED"],
];
const SUB_DEFAULT = SUB_ROWS.map(([k]) => k);
// MANAGE STOCK menus (script 131) · coil = works on the Coil register / Coil log -> only for stocks with STOCK (COIL)
const MANAGE_GROUPS: { title: string; coil: boolean; hint: string; menus: { key: string; label: string }[] }[] = [
  {
    title: "COIL (STORE-MAT / STORE-PANTA)",
    coil: true,
    hint: "ใช้ได้เฉพาะคลังที่เปิด STOCK (COIL)",
    menus: [
      { key: "ADD", label: "ADD MASTER COIL" },
      { key: "ADJUST", label: "ADJUST STOCK (EDIT / TRANSFER / ADJUST)" },
      { key: "HIDE", label: "HIDE PRODUCT" },
      { key: "HISTORY", label: "HISTORY" },
      { key: "PICKLIST", label: "PRINT PICKLIST" },
    ],
  },
  {
    title: "GENERAL (คลังทั่วไป)",
    coil: false,
    hint: "ใช้ได้เฉพาะคลังที่ปิด STOCK (COIL)",
    menus: [
      { key: "ADJUST", label: "ADJUST STOCK (ตัดยอด / สแกนออกทีละรายการ)" },
      { key: "PACKING", label: "PRINT PACKING" },
      { key: "HIDE", label: "HIDE PRODUCT" },
      { key: "HISTORY", label: "HISTORY" },
    ],
  },
];
// NULL ManageMenus = default: coil stock ADD / ADJUST / HIDE / HISTORY · other stock none
const DEFAULT_COIL_MENUS = ["ADD", "ADJUST", "HIDE", "HISTORY", "PICKLIST"];
const DEFAULT_GENERAL_MENUS = ["ADJUST", "HIDE", "HISTORY", "PACKING"];


const NEW_STOCK: Partial<Stock> = {
  stkId: 0,
  code: "",
  name: "",
  unit: "KG",
  groupBy: "CATEGORY",
  maxMinBasis: "KG",
  allowDecimal: false,
  maxMinDecimalSetting: false,
  notSetButton: false,
  showCoilRowsSetting: true,
  cardStyleSetting: "IMAGE",
  inExcel: true,
  inSupplierImport: false,
  pentaPicking: false,
  showManageStock: true,
  inSysQr: true,
  outSysQr: true,
  inPickList: false,
  inSupplier: false,
  outPickList: false,
  outSupplier: false,
  formatIds: [],
  stockType: null,
};

// ⚙ ตั้งค่าคลัง (StockEditorWindow): ข้อมูลคลัง / คอลัมน์ตาราง (ลำดับตามที่ติ๊ก) / แถว Coil ย่อย / การ์ด / ช่องทางสแกน / รูปแบบป้าย
export function StockEditor({ stkId, canFormats, onClose, onSaved }: { stkId: number | null; canFormats: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [s, setS] = useState<Partial<Stock> | null>(stkId ? null : NEW_STOCK);
  const [cols, setCols] = useState<string[]>(stkId ? [] : ["IMAGE", "CODE", "NAME", "MAXMIN", "QTY", "REMARK"]);
  const [subs, setSubs] = useState<string[]>(SUB_DEFAULT);
  const [formats, setFormats] = useState<Fmt[]>([]);
  const [busy, setBusy] = useState(false);
  const [manage, setManage] = useState(false);
  const [allCodes, setAllCodes] = useState<string[]>([]);
  // NEW (separate) vs SHARED stock; ADD STOCK starts with a choice step (null = not chosen yet)
  const [shared, setShared] = useState<boolean | null>(stkId ? false : null);
  // ➕ ช่องกรอกเพิ่มเองของคลังนี้ (Inventory Registration > ADMIN > CUSTOM FIELDS) - เลือกแสดงเป็นคอลัมน์ได้
  const [cfCols, setCfCols] = useState<[string, string][]>([]);
  const [dragCol, setDragCol] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);

  const loadFormats = () => api<Fmt[]>("/store/formats/brief").then(setFormats).catch(() => {});

  useEffect(() => {
    api<{ stocks: { stkId: number; code: string; sharePartsFrom?: string | null }[] }>("/store/stocks")
      .then((r) => setAllCodes(r.stocks.filter((x) => x.stkId !== stkId && !x.sharePartsFrom).map((x) => x.code))) // only separate stocks can be shared with
      .catch(() => {});
  }, [stkId]);
  useEffect(() => {
    if (!stkId) {
      api<Fmt[]>("/store/formats/brief").then(setFormats).catch(() => {});
      return;
    }
    api<{ stock: Stock; columns: string[]; coilRowOrder: string[]; formats: Fmt[]; customFields?: { key: string; label: string }[] }>(`/store/stocks/${stkId}/settings`)
      .then((r) => {
        setS({ ...r.stock, maxMinBasis: ["KG", "PCS", "SHEET", "BOX", "COIL"].includes(r.stock.maxMinUnit) ? r.stock.maxMinUnit : "KG", maxMinDecimalSetting: r.stock.maxMinDecimal, showCoilRowsSetting: r.stock.showCoilRowsSetting ?? true, cardStyleSetting: r.stock.cardStyle });
        setShared(!!r.stock.sharePartsFrom);
        setCols(r.columns);
        setCfCols((r.customFields ?? []).map((f) => [f.key, `➕ ${f.label}`]));
        setSubs(r.stock.coilRowColumns === "-" ? [] : r.coilRowOrder);
        setFormats(r.formats);
      })
      .catch((e) => toast.show("ERROR", e.message, "error"));
  }, [stkId, toast]);

  if (!s)
    return (
      <Modal open wide title="EDIT STOCK" onClose={onClose}>
        <Loading />
      </Modal>
    );

  const set = <K extends keyof Stock>(k: K, v: Stock[K]) => setS({ ...s, [k]: v });
  const toggleCol = (k: string) => setCols((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  const toggleSub = (k: string) => setSubs((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  const supplier = !!(s.inSupplier || s.outSupplier);
  // MANAGE STOCK menus ticked: null = default (coil stock = all · other = ADJUST/HIDE/HISTORY/PACKING) · the API stores the default back as null
  const coil = cols.includes("COIL");
  const menusOn = s.manageMenus == null ? (coil ? DEFAULT_COIL_MENUS : DEFAULT_GENERAL_MENUS) : s.manageMenus.split(",").filter(Boolean);
  const toggleMenu = (k: string) => set("manageMenus", (menusOn.includes(k) ? menusOn.filter((x) => x !== k) : [...menusOn, k]).join(","));

  async function save() {
    if (!s) return;
    if (!s.code?.trim()) return toast.show("WARNING", "กรุณากรอกรหัสคลัง (STOCK CODE)", "warn");
    if (!s.name?.trim()) return toast.show("WARNING", "กรุณากรอกชื่อคลัง (STOCK NAME)", "warn");
    if (!stkId && !s.stockType) return toast.show("WARNING", "กรุณาเลือกประเภทคลัง (STOCK TYPE)", "warn");
    if (shared && !(s.sharePartsFrom ?? "").split(",").some(Boolean)) return toast.show("WARNING", "คลังร่วม (SHARED) ต้องเลือกคลังที่ใช้สินค้าร่วมกันอย่างน้อย 1 คลัง", "warn");
    if (cols.length === 0) return toast.show("WARNING", "กรุณาเลือกคอลัมน์ที่ต้องการแสดงอย่างน้อย 1 คอลัมน์", "warn");
    if (supplier && (s.formatIds ?? []).length === 0) return toast.show("WARNING", "เปิดช่องทาง SUPPLIER LABEL แล้ว กรุณาเลือกรูปแบบบาร์โค้ด Supplier อย่างน้อย 1 รูปแบบ", "warn");
    const body = {
      ...s,
      sharePartsFrom: shared ? s.sharePartsFrom : null,
      stockGroup: s.stockGroup || null,
      columnOrder: cols.join(","),
      coilRowColumns: subs.join(",") === SUB_DEFAULT.join(",") ? null : subs.length === 0 ? "-" : subs.join(","),
    };
    setBusy(true);
    try {
      const r = await api<{ message: string }>(stkId ? `/store/stocks/${stkId}` : "/store/stocks", { method: stkId ? "PUT" : "POST", body });
      toast.show("Stock", r.message, "ok");
      onSaved();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  // ชิปเลือก: วงเลขลำดับ (no) / เครื่องหมายถูก · เลือก = ไล่สีเต็มชิป
  const chip = (key: string | number, on: boolean, label: React.ReactNode, onClick: () => void, disabled = false, no?: number) => (
    <button key={key} type="button" disabled={disabled} onClick={onClick} aria-pressed={on} className={`col-chip ${on ? "is-on" : ""}`}>
      <span className="col-no" key={on ? `on-${no ?? ""}` : "off"}>
        {on ? (no ?? "✓") : ""}
      </span>
      {label}
    </button>
  );
  // ORDER strip: drag a chip onto another to move it (desktop) · ‹ › nudge one step (tablet / phone, no HTML5 drag there)
  const moveCol = (from: number, to: number) =>
    setCols((l) => {
      if (from === to || from < 0 || to < 0 || from >= l.length || to >= l.length) return l;
      const n = [...l];
      const [x] = n.splice(from, 1);
      n.splice(to, 0, x);
      return n;
    });
  const order = (keys: string[], all: [string, string][]) => (
    <div className="col-order">
      ORDER <em className="!text-[10px] font-bold">(ลากเพื่อสลับลำดับ)</em>:
      {keys.length === 0
        ? " -"
        : keys.map((k, i) => (
            <span
              key={k}
              draggable
              onDragStart={(e) => (setDragCol(k), e.dataTransfer.setData("text/plain", k), (e.dataTransfer.effectAllowed = "move"))}
              onDragOver={(e) => (e.preventDefault(), dragCol && dragCol !== k && setOverCol(k))}
              onDragLeave={() => setOverCol((o) => (o === k ? null : o))}
              onDrop={(e) => (e.preventDefault(), dragCol && moveCol(keys.indexOf(dragCol), i), setDragCol(null), setOverCol(null))}
              onDragEnd={() => (setDragCol(null), setOverCol(null))}
              className={`co-chip ${dragCol === k ? "is-drag" : ""} ${overCol === k ? "is-over" : ""}`}
              style={{ animationDelay: `${i * 25}ms` }}
            >
              <button type="button" className="co-nudge" aria-label="ย้ายไปก่อนหน้า" disabled={i === 0} onClick={() => moveCol(i, i - 1)}>‹</button>
              {all.find((c) => c[0] === k)?.[1]}
              <button type="button" className="co-nudge" aria-label="ย้ายไปถัดไป" disabled={i === keys.length - 1} onClick={() => moveCol(i, i + 1)}>›</button>
            </span>
          ))}
    </div>
  );
  const check = (k: keyof Stock, label: string) => <Checkbox variant="round" checked={!!s[k]} onChange={(v) => set(k, v as never)} label={label} />;
  // sub-group inside a section (SCAN · EXCEL · MANAGE STOCK)
  const sub = (title: string, children: React.ReactNode, note?: string) => (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 text-[11px] font-extrabold tracking-wider text-ink-soft">
        {title}
        {note && <span className="ml-1 font-semibold tracking-normal">· {note}</span>}
      </div>
      {children}
    </div>
  );
  const section = (title: string, children: React.ReactNode, hint?: string) => (
    <div className="se-sec">
      <div className="se-sec-head">{title}</div>
      {children}
      {hint && <div className="mt-2 text-xs font-semibold text-ink-soft">{hint}</div>}
    </div>
  );

  const choices = (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Stock kind">
      <ChoiceCard
        color="#2563eb"
        icon={<Glyph d={GLYPH.grid} />}
        title="NEW STOCK"
        detail="คลังแยก (มีข้อมูลสินค้าของตัวเอง แสดงใน Master Data)"
        on={shared === false}
        onClick={() => (setShared(false), set("sharePartsFrom", null))}
      />
      <ChoiceCard
        color="#7c3aed"
        icon={<Glyph d={GLYPH.sheet} />}
        title="SHARED STOCK"
        detail="ใช้สินค้าร่วมกับคลังอื่น (ไม่แสดงใน Master Data)"
        on={shared === true}
        delay={1}
        onClick={() => setShared(true)}
      />
    </div>
  );

  if (!stkId && shared === null)
    return (
      <Modal open wide title="ADD STOCK" onClose={onClose}>
        <p className="mb-4 text-sm font-semibold text-ink-soft">เลือกประเภทคลังที่ต้องการสร้าง</p>
        {choices}
      </Modal>
    );

  return (
    <Modal
      open
      wide
      title={stkId ? "EDIT STOCK" : "ADD STOCK"}
      onClose={onClose}
      footer={
        <>
          <button className="fill-btn" onClick={onClose}>
            CANCEL
          </button>
          <button className="cta-btn is-purple" onClick={save} disabled={busy}>
            {busy ? "⏳ SAVING..." : stkId ? "💾 SAVE" : "＋ CREATE STOCK"}
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm font-semibold text-ink-soft">
        {stkId ? `${s.code} • ${s.name}${s.isMain ? " • MAIN STOCK" : ""}` : "Create a new stock - every user gets VIEW permission automatically"}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {section(
          "STOCK",
          <div className="grid grid-cols-2 gap-3">
            <label className="fx col-span-2 sm:col-span-1">
              <span className="fx-cap">STOCK CODE</span>
              <input
                className={`field fx-in ${stkId ? "cursor-not-allowed opacity-70" : ""}`}
                maxLength={30}
                value={s.code ?? ""}
                readOnly={!!stkId}
                aria-readonly={!!stkId}
                title={stkId ? "เปลี่ยน STOCK CODE หลังสร้างคลังแล้วไม่ได้" : undefined}
                onChange={(e) => set("code", e.target.value)}
              />
              {!!stkId && <span className="mt-1 block text-[11px] font-semibold text-ink-soft">🔒 ล็อกหลังสร้างคลัง (ผูกกับ FLOW / คลังร่วม / Kanban / สิทธิ์) · แก้ได้เฉพาะชื่อคลัง</span>}
            </label>
            <label className="fx col-span-2 sm:col-span-1">
              <span className="fx-cap">STOCK NAME</span>
              <input className="field fx-in" value={s.name ?? ""} onChange={(e) => set("name", e.target.value)} />
            </label>
            <div className="col-span-2">
              <span className="mb-1.5 block text-xs font-bold text-ink-soft">STOCK TYPE {stkId ? "" : "*"} (ไอคอนของคลัง)</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Stock type">
                {STOCK_TYPES.map((t) => {
                  const on = s.stockType === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={t.hint}
                      onClick={() => set("stockType", t.value)}
                      className={`group flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-extrabold uppercase transition duration-200 hover:-translate-y-0.5 ${
                        on ? "border-transparent text-white shadow-[0_8px_18px_-8px_rgba(37,99,235,.8)]" : "border-line bg-surface text-ink hover:border-[#2563eb]"
                      }`}
                      style={on ? { background: `linear-gradient(145deg, color-mix(in srgb, ${t.color} 62%, white), ${t.color})` } : undefined}
                    >
                      <span className="grid size-9 place-items-center rounded-[11px] transition-transform duration-300 group-hover:scale-110" style={on ? { background: "rgb(255 255 255 / .22)" } : tileStyle(t.color)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={t.icon} alt="" className="size-6 object-contain" />
                      </span>
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-ink-soft">GROUP</span>
              <Select ariaLabel="Group" value={s.stockGroup ?? ""} onChange={(v) => set("stockGroup", v || null)} options={[["", "STORE (MAX-MIN)"], ["COATING", "SUBCONTRACT STORE"]].map(([value, label]) => ({ value, label }))} />
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-ink-soft">UNIT</span>
              <Select ariaLabel="Unit" value={s.unit ?? "KG"} onChange={(v) => set("unit", v)} options={["KG", "PCS", "SHEET"].map((u) => ({ value: u, label: u }))} />
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-ink-soft">GROUP BY</span>
              <Select ariaLabel="Group by" value={s.groupBy ?? "CATEGORY"} onChange={(v) => set("groupBy", v)} options={["CATEGORY", "CUSTOMER", "SUPPLIER", "MATERIAL", "STEEL"].map((u) => ({ value: u, label: u === "MATERIAL" ? "MATERIAL (เกรดจากชื่อสินค้า)" : u === "STEEL" ? "STEEL TYPE (COIL / SLIT / SHEET)" : u }))} />
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-ink-soft">MAX / MIN UNIT</span>
              <Select ariaLabel="Max / min unit" value={s.maxMinBasis ?? "KG"} onChange={(v) => set("maxMinBasis", v)} options={["KG", "PCS", "SHEET", "BOX", "COIL"].map((u) => ({ value: u, label: u === "COIL" ? s.countUnit || "COIL" : u }))} />
            </div>
            {cols.includes("COIL") && (
              <div>
                <span className="mb-1 block text-xs font-bold text-ink-soft">COUNT UNIT (นับป้ายในทะเบียน Coil)</span>
                <Select ariaLabel="Count unit" value={s.countUnit || "COIL"} onChange={(v) => set("countUnit", v === "COIL" ? null : v)} options={["COIL", "LOT", "TAG"].map((u) => ({ value: u, label: u }))} />
              </div>
            )}
            <div className="col-span-2 mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {check("allowDecimal", "DECIMAL QTY")}
              {check("maxMinDecimalSetting", "MAX / MIN DECIMAL")}
              {check("notSetButton", "3rd button = MAX-MIN NOT SET")}
            </div>
          </div>,
        )}
        {section(
          "TABLE COLUMNS (order = order ticked)",
          <>
            {/* ticked chips can be dragged onto another ticked chip to swap display order (e.g. 4 -> 3); click still ticks / unticks */}
            <div className="flex flex-wrap gap-2">
              {[...COLUMNS, ...cfCols].map(([k, l]) => {
                const on = cols.includes(k);
                return (
                  <span
                    key={k}
                    draggable={on}
                    onDragStart={on ? (e) => (setDragCol(k), e.dataTransfer.setData("text/plain", k), (e.dataTransfer.effectAllowed = "move")) : undefined}
                    onDragOver={(e) => on && dragCol && (e.preventDefault(), dragCol !== k && setOverCol(k))}
                    onDragLeave={() => setOverCol((o) => (o === k ? null : o))}
                    onDrop={(e) => (e.preventDefault(), on && dragCol && moveCol(cols.indexOf(dragCol), cols.indexOf(k)), setDragCol(null), setOverCol(null))}
                    onDragEnd={() => (setDragCol(null), setOverCol(null))}
                    className={`col-drag ${on ? "is-on" : ""} ${dragCol === k ? "is-drag" : ""} ${overCol === k ? "is-over" : ""}`}
                    title={on ? "ลากไปวางบนช่องอื่นเพื่อสลับลำดับ" : undefined}
                  >
                    {chip(k, on, l, () => toggleCol(k), false, cols.indexOf(k) + 1)}
                  </span>
                );
              })}
            </div>
            {order(cols, [...COLUMNS, ...cfCols])}
            <div className="mt-2 text-[11px] font-semibold text-ink-soft">
              ➕ = ช่องกรอกเพิ่มเองของคลัง · เพิ่ม / แก้ / ลบ ช่องได้ที่ MASTER DATA &gt; Product Control &gt; ADMIN &gt; CUSTOM FIELDS{stkId ? "" : " (สร้างคลังก่อนแล้วค่อยเพิ่มช่อง)"}
            </div>
          </>,
          "STOCK (COIL) = นับ Coil (คลัง KG) • ติ๊กก่อน = แสดงก่อน",
        )}
        {section(
          "COIL SUB ROWS",
          <>
            <div className="mb-3">
              <Checkbox variant="round" checked={s.showCoilRowsSetting ?? true} onChange={(v) => set("showCoilRowsSetting", v)} disabled={!cols.includes("COIL")} label="Click PD CODE shows the coils" />
            </div>
            <div className="flex flex-wrap gap-2">
              {SUB_ROWS.map(([k, l]) => chip(k, subs.includes(k), l, () => toggleSub(k), !cols.includes("COIL"), subs.indexOf(k) + 1))}
            </div>
          </>,
          "ใช้กับคลังที่เปิด STOCK (COIL)",
        )}
        {section(
          "STOCK TYPE (NEW / SHARED)",
          <div className="grid gap-3">
            {choices}
            {shared && (
              <div className="flex flex-wrap gap-2">
                {allCodes.length === 0 && <span className="text-sm text-ink-soft">ยังไม่มีคลังแยกให้เลือก</span>}
                {allCodes.map((c) => {
                  const sel = (s.sharePartsFrom ?? "").split(",").filter(Boolean);
                  const on = sel.includes(c);
                  return chip(c, on, c, () => set("sharePartsFrom", (on ? sel.filter((x) => x !== c) : [...sel, c]).join(",") || null));
                })}
              </div>
            )}
          </div>,
          shared ? "SHARED: ใช้สินค้าของคลังที่เลือก (ต้องเลือกอย่างน้อย 1 คลัง) · สแกนรับเข้าได้ทันที ไม่ต้องลงทะเบียนใหม่ · ไม่แสดงใน Master Data" : "NEW: คลังแยก มีข้อมูลสินค้าของตัวเอง แสดงใน Master Data · การเปลี่ยนประเภทแก้เฉพาะ SHARE PARTS FROM ไม่ลบข้อมูลใด ๆ",
        )}
        {section(
          "SCAN CHANNELS",
          <div className="grid gap-3">
            {sub(
              "SCAN",
              <div className="grid grid-cols-2 gap-4">
                <div className="grid content-start gap-2">
                  <div className="text-xs font-extrabold text-success">IN (รับเข้า)</div>
                  {check("inPickList", "PICK LIST QR")}
                  {check("inSupplier", "SUPPLIER LABEL")}
                  {check("inSysQr", "SYSTEM QR")}
                </div>
                <div className="grid content-start gap-2">
                  <div className="text-xs font-extrabold text-danger">OUT (จ่ายออก)</div>
                  {check("outPickList", "PICK LIST QR")}
                  {check("outSupplier", "SUPPLIER LABEL")}
                  {check("outSysQr", "SYSTEM QR")}
                </div>
              </div>,
            )}
            {sub(
              "EXCEL",
              <div className="grid gap-2">
                {check("inExcel", "IMPORT EXCEL (TEMPLATE MAX-MIN / COIL)")}
                {check("inSupplierImport", "IMPORT PENTA STOCK (แทน TEMPLATE COIL)")}
                {check("pentaPicking", "PICKLIST SYSTEMS • PICKLIST PANTA (ในหน้า IMPORT PENTA STOCK)")}
              </div>,
            )}
            {sub(
              "MANAGE STOCK",
              <div className="grid gap-2">
                {check("showManageStock", "แสดงปุ่ม MANAGE STOCK (ผู้มีสิทธิ์ EDIT + APPROVE ของคลังนี้)")}
                <div className={`grid gap-2 border-l-2 border-line pl-3 sm:grid-cols-2 ${s.showManageStock ? "" : "opacity-50"}`}>
                  {MANAGE_GROUPS.map((g) => {
                    const live = g.coil === coil;
                    return (
                      <div key={g.title} className={`grid content-start gap-2 ${live ? "" : "opacity-50"}`}>
                        <div className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">{g.title}</div>
                        {g.menus.map((m) => (
                          <Checkbox variant="round" key={m.key} checked={live && menusOn.includes(m.key)} disabled={!s.showManageStock || !live} onChange={() => toggleMenu(m.key)} label={m.label} />
                        ))}
                        {!live && <span className="text-[11px] font-semibold text-ink-soft">{g.hint}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>,
              "ปุ่มพิมพ์ใน MANAGE STOCK: คลังนับ Coil = PICKLIST · คลังทั่วไป = PACKING",
            )}
          </div>,
        )}
        <div className="grid content-start gap-4">
          {section(
            "PRODUCT CARDS",
            <Select
              ariaLabel="Product cards"
              value={s.cardStyleSetting ?? "OFF"}
              onChange={(v) => set("cardStyleSetting", v)}
              options={[
                { value: "IMAGE", label: "WITH IMAGE" },
                { value: "TEXT", label: "NO IMAGE" },
                { value: "OFF", label: "OFF" },
              ]}
            />,
            s.cardStyleSetting === "IMAGE" && !cols.includes("IMAGE")
              ? "IMAGE column is off - cards will show as NO IMAGE. Tick IMAGE in TABLE COLUMNS to show pictures on the cards."
              : "Cards that scroll above the table (SHOW CARDS on the Store page).",
          )}
          {section(
            "SUPPLIER LABEL FORMATS",
            <>
              <div className={`flex flex-wrap gap-2 ${supplier ? "" : "opacity-50"}`}>
                {formats.length === 0 && <span className="text-sm text-ink-soft">ยังไม่มีรูปแบบบาร์โค้ด</span>}
                {formats.map((f) =>
                  chip(
                    f.fmtId,
                    (s.formatIds ?? []).includes(f.fmtId),
                    f.isActive ? f.name : `${f.name} (INACTIVE)`,
                    () => set("formatIds", (s.formatIds ?? []).includes(f.fmtId) ? (s.formatIds ?? []).filter((x) => x !== f.fmtId) : [...(s.formatIds ?? []), f.fmtId]),
                    !supplier,
                  ),
                )}
              </div>
              {canFormats && (
                <button type="button" className="fill-btn is-xs mt-3" onClick={() => setManage(true)}>
                  🏷️ MANAGE FORMATS
                </button>
              )}
            </>,
            "เลือกได้เมื่อเปิดช่องทาง SUPPLIER LABEL",
          )}
        </div>
      </div>
      {manage && (
        <FormatsModal
          onClose={() => {
            setManage(false);
            loadFormats();
          }}
        />
      )}
    </Modal>
  );
}
