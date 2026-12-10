"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modals/Modal";
import { Select } from "@/components/dropdowns/Select";
import { useToast } from "@/components/notifications/Toasts";
import { QrImage } from "@/components/print/QrImage";
import { type CardOpts, type Layout, LAYOUTS, LayoutOption, SheetPreview, Sheets, fitTexts, makePdf } from "@/components/print/PickSheets";

// PALLET QR LABELS: same step as PackingPrint (layout + PRINT / EXPORT PDF), card = Pick List frame with CODE big · TYPE · CUSTOMER · QR
export type LabelPallet = { palletCode: string; palletType: string; customer: string; customerName: string };
type Fmt = "CODE" | "FULL";
const LAYOUT_KEY = "pallet-label-layout";
const qrText = (c: LabelPallet, f: Fmt) => (f === "CODE" ? c.palletCode : `${c.palletCode};${c.palletType};${c.customer}`);
const card = (fmt: Fmt) => function PalletCard(c: LabelPallet, o: CardOpts) { return <LabelCard c={c} fmt={fmt} {...o} />; };

export function PalletLabelPrint({ items, title, onClose }: { items: LabelPallet[]; title: string; onClose: () => void }) {
  const toast = useToast();
  const [fmt, setFmt] = useState<Fmt>("CODE");
  const [layout, setLayout] = useState<Layout>(() => {
    try {
      const l = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "null") as Layout | null;
      return l && LAYOUTS.some((x) => x.key === l) ? l : "A4-12";
    } catch {
      return "A4-12";
    }
  });
  const [printing, setPrinting] = useState<{ mode: "print" | "pdf"; layout: Layout; fmt: Fmt } | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const n = items.length;
  const cardFn = useMemo(() => card(fmt), [fmt]);
  const keyOf = (c: LabelPallet) => c.palletCode;
  const pick = (v: Layout) => {
    setLayout(v);
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(v));
    } catch {}
  };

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
      if ((printRef.current?.querySelectorAll("img.pk-qr-img").length ?? 0) >= n || Date.now() - started > 3000) {
        clearInterval(tick);
        run();
      }
    }, 80);
    return () => clearInterval(tick);
  }, [printing, toast, onClose, n]);

  const L = LAYOUTS.find((l) => l.key === (printing?.layout ?? layout))!;
  const go = (mode: "print" | "pdf") => n > 0 && setPrinting({ mode, layout, fmt });
  const busy = !!printing;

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
            <button className="cta-btn is-red" onClick={() => go("pdf")} disabled={busy || n === 0}>⬇ EXPORT PDF</button>
            <button className="cta-btn is-purple" onClick={() => go("print")} disabled={busy || n === 0}>🖨 PRINT</button>
          </>
        }
      >
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="grid content-start gap-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">FORMAT • ข้อความใน QR</div>
            <Select
              ariaLabel="QR FORMAT"
              value={fmt}
              onChange={(v) => setFmt(v as Fmt)}
              options={[
                { value: "CODE", label: "PALLET CODE" },
                { value: "FULL", label: "CODE;TYPE;CUSTOMER" },
              ]}
            />
            <p className="text-xs font-semibold text-ink-soft">PALLET CODE = QR มีแต่รหัสพาเลท โปรแกรม CheckPallet เดิมอ่านได้</p>
            <div className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">A4 LAYOUT • เครื่องพิมพ์ทั่วไป</div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {LAYOUTS.filter((l) => l.key !== "LABEL").map((l) => (
                <LayoutOption key={l.key} l={l} on={layout === l.key} count={n} onPick={() => pick(l.key)} />
              ))}
            </div>
            <div className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">LABEL • เครื่องพิมพ์ฉลาก 62 mm</div>
            <LayoutOption l={LAYOUTS[4]} on={layout === "LABEL"} count={n} onPick={() => pick("LABEL")} />
            <p className="mt-1 text-xs font-semibold text-ink-soft">PRINT: ตั้ง Margins = None / Scale = 100% และปิด Headers and footers</p>
          </div>
          <SheetPreview items={items} layout={layout} keyOf={keyOf} card={cardFn} foot="PALLET" />
        </div>
      </Modal>

      {printing &&
        createPortal(
          <div id="print-area" ref={printRef} className={L.key === "LABEL" ? "pk-print-label" : "pk-print-a4"}>
            <Sheets items={items} layout={L.key} keyOf={keyOf} card={card(printing.fmt)} foot="PALLET" />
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

// Pick List frame: header "PALLET" · QR beside the code · TYPE and CUSTOMER full width (explicit grid rows)
function LabelCard({ c, fmt, s, qrMm, a4, label }: { c: LabelPallet; fmt: Fmt } & CardOpts) {
  const style = { ...(s ? { "--s": s } : {}), ...(qrMm ? { "--qr": `${qrMm}mm` } : {}), gridTemplateRows: "auto auto 1.6fr 1fr 1fr" } as React.CSSProperties;
  const row = (r: number, l: string, v: string, big?: boolean) => (
    <div className="pk-row" style={{ gridRow: r, gridColumn: r === 3 ? 1 : "1 / -1" }}>
      <div className="pk-f" style={{ flex: 1 }}>
        {l && <span className="pk-l">{l}</span>}
        <span className="pk-u">
          <span className="pk-v" data-lines={1} style={big ? { fontSize: "calc(30px * var(--s))", fontWeight: 900 } : undefined}>{v || "-"}</span>
        </span>
      </div>
    </div>
  );
  return (
    <div className={`pk-card ${a4 ? "is-a4" : ""} ${label ? "is-label" : ""}`} style={style}>
      <div className="pk-logo" style={{ height: "auto", fontSize: "calc(15px * var(--s))", fontWeight: 900, letterSpacing: "0.12em" }}>PALLET</div>
      <div className="pk-qr"><QrImage text={qrText(c, fmt)} size={label ? 64 : 96} className="pk-qr-img" /></div>
      <div className="pk-div" />
      {row(3, "", c.palletCode, true)}
      {row(4, "Type", c.palletType)}
      {row(5, "Customer", c.customerName || c.customer)}
    </div>
  );
}
