"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modals/Modal";
import { Select } from "@/components/dropdowns/Select";
import { useToast } from "@/components/notifications/Toasts";
import { QrImage } from "@/components/print/QrImage";
import { type CardOpts, type Layout, LAYOUTS, LayoutOption, SMALL_LAYOUTS, SheetPreview, Sheets, fitTexts, makePdf } from "@/components/print/PickSheets";
import { download } from "@/lib/api";
import { COMPANY_EN, COMPANY_LOGO } from "@/lib/edition";
import { type QrFmt, needsCodeOnly, qrText } from "./qrText";

// PALLET QR LABELS
//   PACKING = Pick List / Packing card family: logo · big QR on the right · CUSTOMER + TYPE · PALLET CODE (PRINT / EXPORT PDF, A4 or 62 mm label)
//   SYSTEM  = the A4 QR sheet of Product Control / Layout (server PDF): QR + pallet code only
export type LabelPallet = { palletCode: string; palletType: string; customer: string; customerName: string };
type Fmt = QrFmt;
type Style = "PACKING" | "SYSTEM";
const LAYOUT_KEY = "pallet-label-layout";
const STYLE_KEY = "pallet-label-style";
// QR fills the card height (pallet card has only 2 text rows, so the QR can be much bigger than on Pick List)
// fallback only: the pallet card CSS sizes its QR from the card height (globals.css .pk-card.is-pallet --q)
const ALL = [...LAYOUTS, ...SMALL_LAYOUTS];
const QR_MM: Record<string, number> = { "A4-10": 32, "A4-12": 28, "A4-14": 24, "A4-21": 23, LABEL: 24 };
const card = (fmt: Fmt, layout: Layout) =>
  function PalletCard(c: LabelPallet, o: CardOpts) {
    return <LabelCard c={c} fmt={fmt} {...o} qrMm={QR_MM[layout] ?? o.qrMm} />;
  };
const readLs = <T,>(k: string, ok: (v: unknown) => boolean, d: T): T => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? "null");
    return ok(v) ? (v as T) : d;
  } catch {
    return d;
  }
};
const writeLs = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const PREVIEW_MAX = 40;

export function PalletLabelPrint({ items, title, onClose }: { items: LabelPallet[]; title: string; onClose: () => void }) {
  const toast = useToast();
  const [fmt, setFmt] = useState<Fmt>("CODE");
  const [style, setStyle] = useState<Style>(() => readLs<Style>(STYLE_KEY, (v) => v === "PACKING" || v === "SYSTEM", "PACKING"));
  const [layout, setLayout] = useState<Layout>(() => readLs<Layout>(LAYOUT_KEY, (v) => ALL.some((x) => x.key === v), "A4-21"));
  const [printing, setPrinting] = useState<{ mode: "print" | "pdf"; layout: Layout; fmt: Fmt } | null>(null);
  const [exporting, setExporting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const n = items.length;
  const cardFn = useMemo(() => card(fmt, layout), [fmt, layout]);
  const keyOf = (c: LabelPallet) => c.palletCode;
  const pick = (v: Layout) => (setLayout(v), writeLs(LAYOUT_KEY, v));
  const pickStyle = (v: Style) => (setStyle(v), writeLs(STYLE_KEY, v));

  useLayoutEffect(() => {
    if (!printing) return;
    let done = false;
    const run = async () => {
      if (done) return;
      done = true;
      fitTexts(printRef.current);
      if (printing.mode === "pdf") {
        try {
          const f = await makePdf(printRef.current!, printing.layout === "LABEL", "PALLET");
          toast.show("EXPORT PDF", `บันทึกไฟล์ ${f} แล้ว (${n} ป้าย)`, "ok");
          onClose();
        } catch (e) {
          toast.show("ERROR", "สร้าง PDF ไม่สำเร็จ\n" + (e as Error).message, "error");
        } finally {
          setPrinting(null);
        }
        return;
      }
      window.print();
      setPrinting(null);
      onClose();
      toast.show("PRINT", `ส่งพิมพ์ ${n} ป้ายแล้ว`, "ok");
    };
    const started = Date.now();
    const tick = setInterval(() => {
      const box = printRef.current;
      const qrs = (box?.querySelectorAll("img.pk-qr-img").length ?? 0) >= n;
      const logos = box ? [...box.querySelectorAll<HTMLImageElement>("img.pk-logo")].every((i) => i.complete) : false;
      if ((qrs && logos) || Date.now() - started > 3000) {
        clearInterval(tick);
        run();
      }
    }, 80);
    return () => clearInterval(tick);
  }, [printing, toast, onClose, n]);

  async function exportSystem() {
    if (exporting || n === 0) return;
    setExporting(true);
    try {
      await download("/pallets/export-qr", undefined, { codes: items.map((c) => c.palletCode) });
      toast.show("EXPORT QR", `ส่งออก QR ${n.toLocaleString()} รายการแล้ว`, "ok");
      onClose();
    } catch (e) {
      toast.show("ERROR", "Export ไม่สำเร็จ\n" + (e as Error).message, "error");
    } finally {
      setExporting(false);
    }
  }

  const L = ALL.find((l) => l.key === (printing?.layout ?? layout))!;
  const go = (mode: "print" | "pdf") => n > 0 && setPrinting({ mode, layout, fmt });
  const busy = !!printing || exporting;
  const sys = style === "SYSTEM";
  const head = "text-[11px] font-extrabold uppercase tracking-wide text-ink-soft";

  return (
    <>
      <Modal
        open
        size="xl"
        title={`🏷 ${title} • ${n.toLocaleString()} LABEL(S)`}
        onClose={onClose}
        footer={
          <>
            <button className="fill-btn mr-auto" onClick={onClose} disabled={busy}>CANCEL</button>
            {sys ? (
              <button className="cta-btn is-red" onClick={exportSystem} disabled={busy || n === 0}>{exporting ? "EXPORTING..." : "⬇ EXPORT PDF"}</button>
            ) : (
              <>
                <button className="cta-btn is-red" onClick={() => go("pdf")} disabled={busy || n === 0}>⬇ EXPORT PDF</button>
                <button className="cta-btn is-purple" onClick={() => go("print")} disabled={busy || n === 0}>🖨 PRINT</button>
              </>
            )}
          </>
        }
      >
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="grid content-start gap-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="grid content-start gap-1">
                <div className={head}>FORMAT • ข้อความใน QR</div>
                {sys ? (
                  <div className="field flex items-center font-bold text-ink-soft">PALLET CODE</div>
                ) : (
                  <Select
                    ariaLabel="QR FORMAT"
                    value={fmt}
                    onChange={(v) => setFmt(v as Fmt)}
                    options={[
                      { value: "CODE", label: "PALLET CODE" },
                      { value: "FULL", label: "CODE;TYPE;CUSTOMER" },
                    ]}
                  />
                )}
              </div>
              <div className="grid content-start gap-1">
                <div className={head}>STYLE • รูปแบบป้าย</div>
                <Select
                  ariaLabel="LABEL STYLE"
                  value={style}
                  onChange={(v) => pickStyle(v as Style)}
                  options={[
                    { value: "PACKING", label: "PACKING" },
                    { value: "SYSTEM", label: "SYSTEM" },
                  ]}
                />
              </div>
            </div>
            <p className="text-xs font-semibold text-ink-soft">
              {sys
                ? "SYSTEM = แผ่น QR แบบ Product Control (A4 4 ดวงต่อแถว) ใต้ QR มีแต่ PALLET CODE"
                : "PALLET CODE = QR มีแต่รหัสพาเลท"}
            </p>
            {!sys && fmt === "FULL" && items.some(needsCodeOnly) && (
              <p className="text-xs font-bold text-red-600">ป้ายที่ TYPE หรือ CUSTOMER มีตัวอักษรไทย QR จะมีแต่รหัสพาเลท</p>
            )}
            {!sys && (
              <>
                <div className={`mt-2 ${head}`}>A4 LAYOUT • เครื่องพิมพ์ทั่วไป</div>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                  {[...LAYOUTS.filter((l) => l.key !== "LABEL"), ...SMALL_LAYOUTS].map((l) => (
                    <LayoutOption key={l.key} l={l} on={layout === l.key} count={n} onPick={() => pick(l.key)} />
                  ))}
                </div>
                <div className={`mt-2 ${head}`}>LABEL • เครื่องพิมพ์ฉลาก 62 MM</div>
                <LayoutOption l={LAYOUTS[4]} on={layout === "LABEL"} count={n} onPick={() => pick("LABEL")} />
                <p className="mt-1 text-xs font-semibold text-ink-soft">PRINT: ตั้ง Margins = None / Scale = 100% และปิด Headers and footers</p>
              </>
            )}
          </div>
          {sys ? <SystemPreview items={items} /> : <SheetPreview items={items} layout={layout} keyOf={keyOf} card={cardFn} foot="PALLET" />}
        </div>
      </Modal>

      {printing &&
        createPortal(
          <div id="print-area" ref={printRef} className={L.key === "LABEL" ? "pk-print-label" : "pk-print-a4"}>
            <Sheets items={items} layout={L.key} keyOf={keyOf} card={card(printing.fmt, L.key)} foot="PALLET" />
            <style>{`
              #print-area { position: fixed; left: -10000px; top: 0; }
              @media print {
                body > *:not(#print-area) { display: none !important; }
                #print-area { position: static; left: auto; }
                @page { size: ${L.key === "LABEL" ? "62mm 40mm" : "A4 portrait"}; margin: 0; }
              }
            `}</style>
          </div>,
          document.body,
        )}
    </>
  );
}

// SYSTEM preview: what the server PDF draws (QR + code, 4 per row, dashed cut lines)
function SystemPreview({ items }: { items: LabelPallet[] }) {
  const shown = items.slice(0, PREVIEW_MAX);
  return (
    <div className="grid content-start gap-2 rounded-2xl border border-line/60 bg-surface-2 p-4">
      <div className="text-[11px] font-extrabold uppercase tracking-wide text-accent">PREVIEW • A4 • 4 / ROW</div>
      <div className="grid grid-cols-2 gap-0 bg-white p-3 sm:grid-cols-4">
        {shown.map((c) => (
          <div key={c.palletCode} className="grid justify-items-center gap-1 border border-dashed border-[#b8b8b8] px-2 py-3">
            <QrImage text={c.palletCode} size={84} />
            <span className="max-w-full truncate text-xs font-extrabold text-[#111]">{c.palletCode}</span>
          </div>
        ))}
      </div>
      {items.length > PREVIEW_MAX && <p className="text-xs font-semibold text-ink-soft">แสดงตัวอย่าง {PREVIEW_MAX} ดวงแรก จากทั้งหมด {items.length.toLocaleString()} ดวง</p>}
    </div>
  );
}

// PACKING card: left = logo · divider · Customer · Type · Pallet Code · QR right, full card height
function LabelCard({ c, fmt, s, qrMm, logoMm, a4, label }: { c: LabelPallet; fmt: Fmt } & CardOpts) {
  const style = { ...(s ? { "--s": s } : {}), ...(qrMm ? { "--qr": `${qrMm}mm` } : {}), ...(logoMm ? { "--logo": `${logoMm}mm` } : {}) } as React.CSSProperties;
  const f = (l: string, v: string, flex = 1) => (
    <div className="pk-f" style={{ flex }}>
      {l && <span className="pk-l">{l}</span>}
      <span className="pk-u">
        <span className="pk-v" data-lines={1}>{v || "-"}</span>
      </span>
    </div>
  );
  return (
    <div className={`pk-card is-pallet ${a4 ? "is-a4" : ""} ${label ? "is-label" : ""}`} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COMPANY_LOGO} alt={COMPANY_EN} className="pk-logo" draggable={false} />
      <div className="pk-qr"><QrImage text={qrText(c, fmt)} size={label ? 96 : 128} className="pk-qr-img" /></div>
      <div className="pk-div" />
      <div className="pk-row">{f("Customer", c.customer)}</div>
      <div className="pk-row">{f("Type", c.palletType)}</div>
      <div className="pk-row pk-code">{f("Pallet Code", c.palletCode)}</div>
    </div>
  );
}
