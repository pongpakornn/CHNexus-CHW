"use client";

import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { Checkbox } from "@/components/forms/Checkbox";
import { GroupRow, useCollapsed } from "@/components/tables/GroupRow";
import { QrImage } from "@/components/print/QrImage";
import { type CardOpts, type Layout, LAYOUTS, LayoutOption, SheetPreview, Sheets, fitTexts, makePdf } from "@/components/print/PickSheets";
import { LOGOS, type Logo, logoKey, readJson, writeJson } from "@/app/(app)/master/product/PickingExport";
import { api } from "@/lib/api";

// 🏷 PICKLIST PANTA (IMPORT PENTA STOCK review): step 1 = pick rows, step 2 = LOGO + layout + PRINT / EXPORT PDF
//   Card = Pick List frame (CH logo + QR top right) · rows PRODUCT CODE · PRODUCT NAME · MASTER COIL · NUMBER COIL · DATE · COIL · WEIGHT KG
//   Cards come ready from POST /store/{stkId}/penta/picking (qr built by the server from the PICKLIST PANTA layout) · no RUNNING
export type PantaCard = { key: string; ptId: number; code: string; name: string; master: string; coilNo: string; date: string; coil: string; weight: number | string; qr: string };
// tickAll false = start with nothing ticked (PRINT PICK LIST of the whole stock)
export type PantaReq = { stkId: number; stockName: string; items: PantaCard[]; tickAll?: boolean };
type Printed = PantaCard & { logo: Logo };

const LAYOUT_KEY = "panta-layout";
const keyOf = (c: Printed) => c.key;
const card = (c: Printed, o: CardOpts) => <PantaCardView c={c} {...o} />;
const kg = (w: number | string) => Number(w).toLocaleString(undefined, { maximumFractionDigits: 3 });

export function PantaPickExport({ req, onClose, startAt = 1 }: { req: PantaReq | null; onClose: () => void; startAt?: 1 | 2 }) {
  // remount per request so the ticks / step start fresh
  return req ? <Inner key={req.items.map((i) => i.key).join("|")} req={req} onClose={onClose} startAt={startAt} /> : null;
}

function Inner({ req, onClose, startAt }: { req: PantaReq; onClose: () => void; startAt: 1 | 2 }) {
  const toast = useToast();
  const [step, setStep] = useState<1 | 2>(startAt);
  const [on, setOn] = useState<Set<string>>(() => new Set(req.tickAll === false ? [] : req.items.map((i) => i.key)));
  const [q, setQ] = useState("");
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

  const picked = useMemo(() => req.items.filter((i) => on.has(i.key)), [req.items, on]);
  const cards = useMemo<Printed[]>(() => picked.map((c) => ({ ...c, logo })), [picked, logo]);
  const n = cards.length;
  // SEARCH: word-split AND over code / name / master coil / number coil
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? req.items.filter((r) => words.every((w) => `${r.code} ${r.name} ${r.master} ${r.coilNo}`.toLowerCase().includes(w))) : req.items;
  }, [req.items, q]);
  const allOn = shown.length > 0 && shown.every((r) => on.has(r.key));
  const tickShown = (v: boolean) =>
    setOn((s) => {
      const x = new Set(s);
      for (const r of shown) {
        if (v) x.add(r.key);
        else x.delete(r.key);
      }
      return x;
    });
  // house table like Pick List ERP: one GroupRow per MASTER COIL (fold / unfold)
  const [collapsed, toggleGroup] = useCollapsed();
  const groups = useMemo(() => {
    const m = new Map<string, PantaCard[]>();
    for (const r of shown) {
      const k = r.master || "-";
      const g = m.get(k);
      if (g) g.push(r);
      else m.set(k, [r]);
    }
    return [...m].map(([key, items]) => ({ key, items }));
  }, [shown]);

  const toggle = (k: string, v: boolean) =>
    setOn((s) => {
      const x = new Set(s);
      if (v) x.add(k);
      else x.delete(k);
      return x;
    });
  const pickLayout = (v: Layout) => {
    setLayout(v);
    writeJson(LAYOUT_KEY, v);
  };
  const go = (mode: "print" | "pdf") => n > 0 && setPrinting({ items: cards, layout, mode });

  // draw cards + QR first, then print / PDF, then write the Activity Log
  useLayoutEffect(() => {
    if (!printing) return;
    let done = false;
    const finish = () =>
      api(`/store/${req.stkId}/penta/picking/log`, {
        method: "POST",
        body: { count: printing.items.length, layout: `${printing.mode.toUpperCase()} ${printing.layout}`, coils: printing.items.map((c) => `${c.master}${c.coilNo ? ` / ${c.coilNo}` : ""}`) },
      }).catch(() => {});
    const run = async () => {
      if (done) return;
      done = true;
      fitTexts(printRef.current);
      if (printing.mode === "pdf") {
        try {
          const f = await makePdf(printRef.current!, printing.layout === "LABEL", "PICKLIST-PANTA");
          toast.show("EXPORT PDF", `บันทึกไฟล์ ${f} แล้ว (${printing.items.length} การ์ด)`, "ok");
          finish();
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
      finish();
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
  }, [printing, req.stkId, toast, onClose]);

  const L = LAYOUTS.find((l) => l.key === (printing?.layout ?? layout))!;

  return (
    <>
      <Modal
        open
        size="xl"
        title={`🏷 PICKLIST PANTA • ${req.stockName} • ${step === 1 ? `${n}/${req.items.length} ROW(S)` : `${n} CARD(S)`}`}
        onClose={onClose}
        footer={
          step === 1 ? (
            <>
              <button className="fill-btn mr-auto" onClick={onClose}>
                CANCEL
              </button>
              <button className="cta-btn is-purple" disabled={n === 0} onClick={() => setStep(2)}>
                NEXT →
              </button>
            </>
          ) : (
            <>
              <button className="fill-btn mr-auto" onClick={() => setStep(1)} disabled={!!printing}>
                ← BACK
              </button>
              <button className="cta-btn is-red" onClick={() => go("pdf")} disabled={!!printing || n === 0}>
                ⬇ EXPORT PDF
              </button>
              <button className="cta-btn is-purple" onClick={() => go("print")} disabled={!!printing || n === 0}>
                🖨 PRINT
              </button>
            </>
          )
        }
      >
        {step === 1 ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="SEARCH CODE / NAME / MASTER COIL / NUMBER COIL" aria-label="Search" className="field min-w-0 flex-1 basis-56" />
              <Checkbox checked={allOn} onChange={tickShown} label={`เลือกทั้งหมด (${shown.length.toLocaleString()})`} disabled={shown.length === 0} />
              <span className="text-xs font-bold text-ink-soft">เลือกแล้ว {n.toLocaleString()} รายการ</span>
            </div>
            {/* desktop / tablet: house table (Pick List ERP look) · phone: cards */}
            <div className="hidden overflow-auto rounded-xl border border-line sm:block" style={{ maxHeight: "60dvh" }}>
              <table className="data-table t-center w-full">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>
                      <input type="checkbox" checked={allOn} aria-label="เลือกทั้งหมด" onChange={(e) => tickShown(e.target.checked)} />
                    </th>
                    <th>PRODUCT CODE</th>
                    <th>PRODUCT NAME</th>
                    <th>MASTER COIL</th>
                    <th>NUMBER COIL</th>
                    <th>DATE</th>
                    <th>COIL</th>
                    <th>WEIGHT (KG)</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <Fragment key={g.key}>
                      <GroupRow colSpan={8} label="MASTER COIL" value={g.key} count={g.items.length} collapsed={collapsed.has(g.key)} onToggle={() => toggleGroup(g.key)} />
                      {!collapsed.has(g.key) &&
                        g.items.map((r) => {
                          const sel = on.has(r.key);
                          return (
                            <tr key={r.key} onClick={() => toggle(r.key, !sel)} className={`cursor-pointer ${sel ? "bg-accent-soft/20" : "opacity-60"}`}>
                              <td onClick={(e) => e.stopPropagation()}>
                                <input type="checkbox" checked={sel} aria-label={`เลือก ${r.coilNo || r.master}`} onChange={(e) => toggle(r.key, e.target.checked)} />
                              </td>
                              <td className="whitespace-nowrap font-extrabold text-primary">{r.code}</td>
                              <td className="min-w-[170px]">{r.name}</td>
                              <td className="whitespace-nowrap">{r.master}</td>
                              <td className="whitespace-nowrap">{r.coilNo || "-"}</td>
                              <td className="whitespace-nowrap">{r.date}</td>
                              <td>{r.coil}</td>
                              <td className="whitespace-nowrap font-bold tabular-nums">{kg(r.weight)}</td>
                            </tr>
                          );
                        })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-2 sm:hidden">
              {shown.map((r) => (
                <label key={r.key} className={`flex items-start gap-3 rounded-xl border border-line p-3 ${on.has(r.key) ? "" : "opacity-50"}`}>
                  <Checkbox checked={on.has(r.key)} onChange={(v) => toggle(r.key, v)} />
                  <span className="min-w-0 text-xs font-semibold text-ink-soft">
                    <b className="block font-mono text-sm text-ink">{r.code}</b>
                    <span className="block truncate">{r.name}</span>
                    MASTER {r.master} · NO. {r.coilNo || "-"} · <b className="text-ink">{kg(r.weight)} KG</b>
                  </span>
                </label>
              ))}
            </div>
          </div>
        ) : (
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
            <SheetPreview items={cards} layout={layout} keyOf={keyOf} card={card} foot="PICKLIST PANTA" />
          </div>
        )}
      </Modal>

      {printing &&
        createPortal(
          <div id="print-area" ref={printRef} className={L.key === "LABEL" ? "pk-print-label" : "pk-print-a4"}>
            <Sheets items={printing.items} layout={L.key} keyOf={keyOf} card={card} foot="PICKLIST PANTA" />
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

// same frame as the Pick List card (is-picking grid = 6 content rows)
function PantaCardView({ c, s, qrMm, logoMm, a4, label }: { c: Printed } & CardOpts) {
  const row = (fields: [string, string][], two?: boolean) => (
    <div className={`pk-row ${label ? "" : "is-full"}`}>
      {fields.map(([l, val], i) => (
        <div key={l} className="pk-f" style={{ flex: i === 0 && fields.length > 1 ? 1.3 : 1 }}>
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
  return (
    <div className={`pk-card is-picking ${a4 ? "is-a4" : ""} ${label ? "is-label" : ""}`} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={lg.src} alt={lg.alt} className="pk-logo" draggable={false} />
      <div className="pk-qr">{c.qr ? <QrImage text={c.qr} size={label ? 64 : 96} className="pk-qr-img" /> : <span className="pk-qr-empty" />}</div>
      <div className="pk-div" />
      {row([["Product Code", c.code]])}
      {row([["Product Name", c.name]], !label)}
      {row([["Master Coil", c.master]])}
      {row([["Number Coil", c.coilNo || "-"]])}
      {row([["Date", c.date], ["Coil", c.coil]])}
      {row([["Weight (KG)", kg(c.weight)]])}
    </div>
  );
}
