"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { QrImage } from "@/components/print/QrImage";
import { type CardOpts, type Layout, LAYOUTS, LayoutOption, SheetPreview, Sheets, fitTexts, makePdf } from "@/components/print/PickSheets";
import { LOGOS, type Logo, logoKey, readJson, writeJson } from "@/app/(app)/master/product/PickingExport";
import type { PackCard } from "./types";

// 🏷 PRINT PACKING (MANAGE STOCK of a general stock): LOGO + layout + PRINT / EXPORT PDF, same step as PantaPickExport step 2
//   Card = Pick List frame · rows PART A / PART B · MODEL · CUSTOMER · PART NO · PRODUCT NAME · DATE · QUANTITY/PACK · QR = item.qr
type Printed = PackCard & { logo: Logo; date: string };
type Req = { stkId: number; stockName: string; items: PackCard[] };

const LAYOUT_KEY = "packing-layout";
const keyOf = (c: Printed) => String(c.partId);
const card = (c: Printed, o: CardOpts) => <PackCardView c={c} {...o} />;
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const today = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")} ${MON[d.getMonth()]} ${d.getFullYear()}`;
};

export function PackingPrint({ req, onClose }: { req: Req | null; onClose: () => void }) {
  // remount per request so the layout / logo start fresh
  return req ? <Inner key={req.items.map((i) => i.partId).join("|")} req={req} onClose={onClose} /> : null;
}

function Inner({ req, onClose }: { req: Req; onClose: () => void }) {
  const toast = useToast();
  const [layout, setLayout] = useState<Layout>(() => {
    const l = readJson<Layout>(LAYOUT_KEY);
    return l && LAYOUTS.some((x) => x.key === l) ? l : "A4-10";
  });
  const [logo, setLogo] = useState<Logo>(() => {
    const lg = readJson<Logo>(logoKey(req.stkId));
    return lg === "CHR" || lg === "CHW" ? lg : /CHW/i.test(req.stockName) ? "CHW" : "CHR";
  });
  const [printing, setPrinting] = useState<{ items: Printed[]; layout: Layout; mode: "print" | "pdf" } | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  const cards = useMemo<Printed[]>(() => {
    const date = today();
    return req.items.map((c) => ({ ...c, logo, date }));
  }, [req.items, logo]);
  const n = cards.length;
  const pickLayout = (v: Layout) => {
    setLayout(v);
    writeJson(LAYOUT_KEY, v);
  };
  const go = (mode: "print" | "pdf") => n > 0 && setPrinting({ items: cards, layout, mode });

  // draw cards + QR first, then print / PDF
  useLayoutEffect(() => {
    if (!printing) return;
    let done = false;
    const run = async () => {
      if (done) return;
      done = true;
      fitTexts(printRef.current);
      if (printing.mode === "pdf") {
        try {
          const f = await makePdf(printRef.current!, printing.layout === "LABEL", "PACKING");
          toast.show("EXPORT PDF", `บันทึกไฟล์ ${f} แล้ว (${printing.items.length} การ์ด)`, "ok");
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
      toast.show("PRINT", `ส่งพิมพ์ ${printing.items.length} การ์ดแล้ว`, "ok");
    };
    const started = Date.now();
    const tick = setInterval(() => {
      const box = printRef.current;
      const ready = box && box.querySelectorAll("img.pk-qr-img").length >= printing.items.length;
      const logos = box ? [...box.querySelectorAll<HTMLImageElement>("img.pk-logo")].every((i) => i.complete) : false;
      if ((ready && logos) || Date.now() - started > 3000) {
        clearInterval(tick);
        run();
      }
    }, 80);
    return () => clearInterval(tick);
  }, [printing, toast, onClose]);

  const L = LAYOUTS.find((l) => l.key === (printing?.layout ?? layout))!;

  return (
    <>
      <Modal
        open
        size="xl"
        title={`🏷 PRINT PACKING • ${req.stockName} • ${n} CARD(S)`}
        onClose={onClose}
        footer={
          <>
            <button className="fill-btn mr-auto" onClick={onClose} disabled={!!printing}>
              CANCEL
            </button>
            <button className="cta-btn is-red" onClick={() => go("pdf")} disabled={!!printing || n === 0}>
              ⬇ EXPORT PDF
            </button>
            <button className="cta-btn is-purple" onClick={() => go("print")} disabled={!!printing || n === 0}>
              🖨 PRINT
            </button>
          </>
        }
      >
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="grid content-start gap-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">LOGO</div>
            <div className="grid grid-cols-2 gap-2">
              {LOGOS.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  title={l.alt}
                  className={`pk-opt !p-2 ${logo === l.key ? "is-on" : ""}`}
                  onClick={() => {
                    setLogo(l.key);
                    writeJson(logoKey(req.stkId), l.key);
                  }}
                >
                  <span className="grid w-full gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={l.src} alt={l.alt} className="h-7 w-full object-contain" draggable={false} />
                    <b className="text-center text-[12px] font-black text-primary">{l.key}</b>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">A4 LAYOUT • เครื่องพิมพ์ทั่วไป</div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {LAYOUTS.filter((l) => l.key !== "LABEL").map((l) => (
                <LayoutOption key={l.key} l={l} on={layout === l.key} count={n} onPick={() => pickLayout(l.key)} />
              ))}
            </div>
            <div className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">LABEL • เครื่องพิมพ์ฉลาก 62 mm</div>
            <LayoutOption l={LAYOUTS[4]} on={layout === "LABEL"} count={n} onPick={() => pickLayout("LABEL")} />
            <p className="mt-1 text-xs font-semibold text-ink-soft">PRINT: ตั้ง Margins = None / Scale = 100% และปิด Headers and footers · PDF: บันทึกไฟล์ลงเครื่องได้เลย</p>
          </div>
          <SheetPreview items={cards} layout={layout} keyOf={keyOf} card={card} foot="PACKING" />
        </div>
      </Modal>

      {printing &&
        createPortal(
          <div id="print-area" ref={printRef} className={L.key === "LABEL" ? "pk-print-label" : "pk-print-a4"}>
            <Sheets items={printing.items} layout={L.key} keyOf={keyOf} card={card} foot="PACKING" />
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

// same frame as the Pick List card (is-picking grid = 6 content rows); company name comes from the logo image
function PackCardView({ c, s, qrMm, logoMm, a4, label }: { c: Printed } & CardOpts) {
  const row = (fields: [string, string][], two?: boolean) => (
    <div className={`pk-row ${label ? "" : "is-full"}`}>
      {fields.map(([l, val]) => (
        <div key={l} className="pk-f" style={{ flex: 1 }}>
          <span className="pk-l">{l}</span>
          <span className="pk-u">
            <span className="pk-v" data-lines={two ? 2 : 1}>
              {val}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
  const lg = LOGOS.find((x) => x.key === c.logo) ?? LOGOS[0];
  const style = { ...(s ? { "--s": s } : {}), ...(qrMm ? { "--qr": `${qrMm}mm` } : {}), ...(logoMm ? { "--logo": `${logoMm}mm` } : {}) } as React.CSSProperties;
  const v = (x: string | null | undefined) => (x && x.trim() ? x : "-");
  return (
    <div className={`pk-card is-picking ${a4 ? "is-a4" : ""} ${label ? "is-label" : ""}`} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={lg.src} alt={lg.alt} className="pk-logo" draggable={false} />
      <div className="pk-qr">{c.qr ? <QrImage text={c.qr} size={label ? 64 : 96} className="pk-qr-img" /> : <span className="pk-qr-empty" />}</div>
      <div className="pk-div" />
      {row([["Part A", v(c.partA)], ["Part B", v(c.partB)]])}
      {row([["Model", v(c.model)], ["Customer", v(c.customer)]])}
      {row([["Part No", v(c.partNo)]])}
      {row([["Product Name", v(c.name)]], !label)}
      {row([["Date", c.date]])}
      {row([["Quantity / Pack", c.packSize == null ? "-" : String(c.packSize)]])}
    </div>
  );
}
