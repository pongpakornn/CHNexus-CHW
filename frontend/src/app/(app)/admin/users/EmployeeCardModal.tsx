"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { Checkbox } from "@/components/forms/Checkbox";
import { useToast } from "@/components/notifications/Toasts";
import { QrImage } from "@/components/print/QrImage";
import { type CardOpts, BIG_LAYOUTS, LAYOUTS, type Layout, LayoutOption, SheetPreview, Sheets, fitTexts, makePdf } from "@/components/print/PickSheets";
import { api } from "@/lib/api";
import type { User } from "./types";

// 🪪 PRINT EMPLOYEE CARD: pick users · cards per A4 (4 / 6 / 8 / 10) · live preview · PRINT / EXPORT PDF
//   QR = "CHR-EMP:<UserID>[:<version>]:<sig>" signed by the server (POST /users/employee-cards) so a typed UserID is not a login card
//   lost card: CANCEL CARD (old card stops working) -> the next PRINT issues version + 1 (REISSUE) · script 121
type Card = { userId: string; fullName: string; position: string; division: string; section: string; department: string; qr: string; version: number; cancelled: boolean };
const OPTIONS: Layout[] = ["A4-4", "A4-6", "A4-8", "A4-10"];
const layoutOf = (k: Layout) => [...BIG_LAYOUTS, ...LAYOUTS].find((l) => l.key === k)!;
const LAYOUT_KEY = "chr.empcard.layout";

export function EmployeeCardModal({ open, users, onClose }: { open: boolean; users: User[]; onClose: () => void }) {
  const toast = useToast();
  const dlg = useDialogs();
  const [reload, setReload] = useState(0);
  const [key, setKey] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState<Layout>("A4-6");
  const [cards, setCards] = useState<Card[]>([]);
  const [printing, setPrinting] = useState<{ items: Card[]; layout: Layout; mode: "print" | "pdf" } | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  // reset on open · remember the last cards-per-page
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setKey("");
      setSel(new Set());
      setCards([]);
      try {
        const v = localStorage.getItem(LAYOUT_KEY) as Layout | null;
        if (v && OPTIONS.includes(v)) setLayout(v);
      } catch {}
    });
  }, [open]);

  const shown = useMemo(() => {
    const w = key.toLowerCase().split(/\s+/).filter(Boolean);
    return users.filter((u) => {
      const h = `${u.userId} ${u.name} ${u.position} ${u.division} ${u.section} ${u.department}`.toLowerCase();
      return w.every((x) => h.includes(x));
    });
  }, [users, key]);
  const ids = useMemo(() => users.filter((u) => sel.has(u.userId)).map((u) => u.userId), [users, sel]);
  const allShown = shown.length > 0 && shown.every((u) => sel.has(u.userId));

  function toggle(id: string, on: boolean) {
    setSel((p) => {
      const n = new Set(p);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  }
  function toggleAll(on: boolean) {
    setSel((p) => {
      const n = new Set(p);
      shown.forEach((u) => (on ? n.add(u.userId) : n.delete(u.userId)));
      return n;
    });
  }

  // preview data: debounced fetch of the signed cards of the selected users (no Activity Log)
  useEffect(() => {
    if (!open || ids.length === 0) {
      queueMicrotask(() => setCards([]));
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      api<Card[]>("/users/employee-cards", { method: "POST", body: { userIds: ids } })
        .then((r) => alive && setCards(r))
        .catch((e) => alive && toast.show("ERROR", "โหลดข้อมูลบัตรไม่สำเร็จ\n" + (e as Error).message, "error"));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [open, ids, toast, reload]);

  async function cancelCard(u: User) {
    if (!(await dlg.confirm({ title: "CANCEL CARD", message: `ยกเลิกบัตรพนักงานของ ${u.userId} ${u.name} ?
บัตรเดิมจะสแกนเข้างานไม่ได้อีก · พิมพ์บัตรใหม่ได้ทันที (REISSUE)`, ok: "CANCEL CARD", danger: true }))) return;
    try {
      const r = await api<{ message: string }>(`/users/employee-cards/${encodeURIComponent(u.userId)}/cancel`, { method: "POST" });
      toast.show("CANCEL CARD", r.message, "ok");
      setReload((x) => x + 1);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  const cardOf = useMemo(() => new Map(cards.map((c) => [c.userId, c])), [cards]);

  function pick(v: Layout) {
    setLayout(v);
    try {
      localStorage.setItem(LAYOUT_KEY, v);
    } catch {}
  }

  // PRINT / PDF: fetch again with log = true (one Activity Log row), then draw off-screen
  async function go(mode: "print" | "pdf") {
    try {
      const items = await api<Card[]>("/users/employee-cards", { method: "POST", body: { userIds: ids, log: true } });
      setPrinting({ items, layout, mode });
    } catch (e) {
      toast.show("ERROR", "สร้างบัตรไม่สำเร็จ\n" + (e as Error).message, "error");
    }
  }

  // wait for every QR + logo, then print / save PDF
  useLayoutEffect(() => {
    if (!printing) return;
    let done = false;
    const run = async () => {
      if (done) return;
      done = true;
      fitTexts(printRef.current);
      if (printing.mode === "pdf") {
        try {
          const n = await makePdf(printRef.current!, false, "EMPLOYEE_CARD");
          toast.show("EXPORT PDF", `บันทึกไฟล์ ${n} แล้ว (${printing.items.length} บัตร)`, "ok");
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
      toast.show("PRINT", `ส่งพิมพ์ ${printing.items.length} บัตรแล้ว`, "ok");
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

  const n = ids.length;
  const busy = !!printing;

  return (
    <>
      <Modal
        open={open}
        size="xl"
        title={`🪪 EMPLOYEE CARD • ${n.toLocaleString()} SELECTED`}
        onClose={onClose}
        footer={
          <>
            <button className="fill-btn mr-auto" onClick={onClose}>
              CANCEL
            </button>
            <button className="cta-btn is-red" onClick={() => go("pdf")} disabled={busy || n === 0}>
              ⬇ EXPORT PDF
            </button>
            <button className="cta-btn is-purple" onClick={() => go("print")} disabled={busy || n === 0}>
              🖨 PRINT
            </button>
          </>
        }
      >
        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="grid content-start gap-2">
            <input className="field !h-10" value={key} placeholder="Search ID, name, position, division, section..." onChange={(e) => setKey(e.target.value)} />
            <div className="flex items-center justify-between gap-2 px-1">
              <Checkbox checked={allShown} onChange={toggleAll} label={`SELECT ALL (${shown.length})`} />
              {n > 0 && (
                <button type="button" className="text-xs font-extrabold text-accent" onClick={() => setSel(new Set())}>
                  CLEAR
                </button>
              )}
            </div>
            <div className="max-h-[260px] overflow-y-auto rounded-xl border border-line lg:max-h-[300px]">
              {shown.length === 0 && <div className="p-4 text-center text-xs font-bold text-ink-soft">NO USER</div>}
              {shown.map((u) => (
                <div key={u.userId} className="border-b border-line px-3 py-1.5 last:border-b-0">
                  <Checkbox
                    checked={sel.has(u.userId)}
                    onChange={(v) => toggle(u.userId, v)}
                    label={
                      <span className="grid leading-tight">
                        <b className="font-mono text-[13px]">{u.userId}</b>
                        <span className="text-[11px] font-semibold text-ink-soft">{u.name}</span>
                      </span>
                    }
                  />
                  {sel.has(u.userId) && cardOf.get(u.userId) && (
                    <div className="mt-1 flex items-center justify-between gap-2 pl-7">
                      {cardOf.get(u.userId)!.cancelled ? (
                        <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-extrabold text-[#b45309]">REISSUE · บัตรใหม่ V{cardOf.get(u.userId)!.version}</span>
                      ) : (
                        <>
                          <span className="font-mono text-[10px] font-bold text-ink-soft">CARD V{cardOf.get(u.userId)!.version}</span>
                          <button type="button" className="text-[11px] font-extrabold text-[var(--danger)]" onClick={() => cancelCard(u)}>
                            CANCEL CARD
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-1 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">CARDS PER A4</div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {OPTIONS.map((k) => (
                <LayoutOption key={k} l={layoutOf(k)} on={layout === k} count={n} onPick={() => pick(k)} />
              ))}
            </div>
            <p className="text-xs font-semibold text-ink-soft">PRINT: ตั้ง Margins = None / Scale = 100% และปิด Headers and footers · PDF: บันทึกไฟล์ลงเครื่องได้เลย</p>
          </div>
          <div className="min-w-0">
            {n === 0 ? (
              <div className="grid min-h-[260px] place-items-center rounded-xl border border-dashed border-line text-sm font-bold text-ink-soft">เลือกผู้ใช้เพื่อดูตัวอย่างบัตร</div>
            ) : (
              <SheetPreview items={cards} layout={layout} keyOf={keyOf} card={empCard} foot="EMPLOYEE CARD" fitPage />
            )}
          </div>
        </div>
      </Modal>

      {printing &&
        createPortal(
          <div id="print-area" ref={printRef} className="pk-print-a4">
            <Sheets items={printing.items} layout={printing.layout} keyOf={keyOf} card={empCard} foot="EMPLOYEE CARD" />
            <style>{`
              #print-area { position: fixed; left: -10000px; top: 0; }
              @media print {
                body > *:not(#print-area) { display: none !important; }
                #print-area { position: static; left: auto; }
                @page { size: A4 portrait; margin: 0; }
              }
            `}</style>
          </div>,
          document.body,
        )}
    </>
  );
}

const keyOf = (c: Card) => c.userId;
const empCard = (c: Card, o: CardOpts) => <EmployeeCardView c={c} {...o} />;

// Card = the Pick List card (logo left, QR right, label / underline rows) with every employee field · fills its A4 cell at any cards-per-page
function EmployeeCardView({ c, s, qrMm, logoMm }: { c: Card } & CardOpts) {
  const style = { ...(s ? { "--s": s } : {}), ...(qrMm ? { "--qr": `${qrMm}mm` } : {}), ...(logoMm ? { "--logo": `${logoMm}mm` } : {}) } as React.CSSProperties;
  const row = (fields: [string, string][], opt: { stars?: number[]; big?: boolean; full?: boolean } = {}) => (
    <div className={`pk-row ${opt.full === false ? "" : "is-full"}`}>
      {fields.map(([l, val], i) => (
        <div key={l} className="pk-f" style={{ flex: opt.stars?.[i] ?? 1 }}>
          <span className="pk-l">{l}</span>
          <span className="pk-u">
            <span className={`pk-v ${opt.big ? "emp-big" : ""}`} data-lines="1">
              {val || "-"}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <div className="pk-card is-a4 is-emp" style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/picklist/ch-logo.png" alt="CH. RADIATORS CO.,LTD." className="pk-logo" draggable={false} />
      <div className="pk-qr">
        <QrImage text={c.qr} size={96} className="pk-qr-img" />
      </div>
      <div className="pk-div" />
      {row([["รหัสพนักงาน", c.userId]], { big: true, full: false })}
      {row([["ชื่อ - สกุล", c.fullName]], { big: true })}
      {row([["ตำแหน่ง", c.position]])}
      {row([["ฝ่าย", c.division]])}
      {row([["แผนก", c.section]])}
      {row([["หน่วยงาน", c.department]])}
    </div>
  );
}
