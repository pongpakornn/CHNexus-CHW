"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { today } from "@/lib/format";
import { useLive } from "@/lib/live";
import { mergeByKey } from "@/lib/liveRows";
import { fromThaiLayout, hasThai, thaiLayoutFixer } from "@/lib/thaiKeyboard";
import { ModeBtn, ToolBtn } from "./ScannerPage";
import { ACTION_TH, Lamp, dtBoth } from "../pallet/Signal";
import { sig } from "../pallet/types";
import { PalletHistoryModal } from "./PalletHistoryModal";
import { ACTION_COLOR, type Move, type Summary } from "./PalletMoves";
import { PALLET_TYPES, PalletScanTables } from "./PalletScanTables";

// CHECK PALLET panel (Multi-Scanner page in pallet mode, ?view=pallet, no window): scan ANY pallet code, mode = IN / OUT / REPAIR. No stock / customer picker.
type Mode = "IN" | "OUT" | "REPAIR";
type ScanRes = { pallet: { palletCode: string; palletType: string; customer: string; status: string; statusText: string }; action: Mode; statusBefore: string; sameStatus: boolean; movedAt: string };
type Day = { rows: Move[]; summary: Summary };

export function PalletScanPanel({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("IN");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [lock, setLock] = useState(true);
  const [last, setLast] = useState<(ScanRes & { key: number }) | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [hist, setHist] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const failRef = useRef(false);
  const histRef = useRef(false);
  const lockRef = useRef(true);
  useEffect(() => {
    lockRef.current = lock;
  }, [lock]);
  useEffect(() => {
    histRef.current = hist;
  }, [hist]);
  const tone = ACTION_COLOR[mode];

  // table filters, remembered per browser ("" = ALL)
  const [cust, setCust] = useState("");
  const [ptype, setPtype] = useState("");
  const custRef = useRef("");
  useEffect(() => {
    try {
      const c = localStorage.getItem("pallet-scan-customer");
      const t = localStorage.getItem("pallet-scan-type");
      queueMicrotask(() => {
        if (c) {
          setCust(c);
          custRef.current = c;
        }
        if (t && PALLET_TYPES.includes(t)) setPtype(t);
      });
    } catch {}
  }, []);
  const remember = (k: string, v: string) => {
    try {
      if (v) localStorage.setItem(k, v);
      else localStorage.removeItem(k);
    } catch {}
  };
  const setCustomer = (v: string) => (setCust(v), (custRef.current = v), remember("pallet-scan-customer", v));
  const setType = (v: string) => (setPtype(v), remember("pallet-scan-type", v));

  const loadDay = useCallback(async () => {
    try {
      const r = await api<Day>("/pallets/moves", { query: { date: today() } });
      setDay((prev) => {
        if (!prev) return r;
        const rows = mergeByKey(prev.rows, r.rows, (x) => String(x.moveId));
        return rows === prev.rows && JSON.stringify(prev.summary) === JSON.stringify(r.summary) ? prev : { rows, summary: r.summary };
      });
      failRef.current = false;
    } catch (e) {
      setDay((p) => p ?? { rows: [], summary: { in: 0, out: 0, repair: 0 } });
      if (!failRef.current) toast.show("ERROR", "โหลดรายการสแกนวันนี้ไม่สำเร็จ\n" + (e as Error).message, "error");
      failRef.current = true;
    }
  }, [toast]);
  useEffect(() => {
    const t = setTimeout(loadDay, 0);
    return () => clearTimeout(t);
  }, [loadDay]);
  useLive(["pallets"], loadDay, 30000);

  // own focus handling (ScannerPage is paused while this is shown): stray scanner keystrokes go to the scan input unless a window / field has focus
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!lockRef.current || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1 || histRef.current) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (document.querySelector("[role=dialog]")) return;
      inputRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, []);
  const focus = useCallback(() => setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 0), []);
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 120);
    return () => clearTimeout(t);
  }, []);

  // scans queue up (code + the mode it was scanned in) and are sent one at a time: never dropped, input is free for the next scan at once
  const queue = useRef<{ code: string; mode: Mode }[]>([]);
  async function drain() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      for (let it = queue.current.shift(); it; it = queue.current.shift()) {
        try {
          const r = await api<ScanRes>("/pallets/scan", { method: "POST", body: { code: it.code, action: it.mode } });
          setLast({ ...r, key: Date.now() });
          if (r.sameStatus) toast.show("CHECK PALLET", `${r.pallet.palletCode} มีสถานะ ${ACTION_TH[it.mode]} อยู่แล้ว (สแกนซ้ำ)`, "warn");
          if (custRef.current && r.pallet.customer && r.pallet.customer !== custRef.current) setCustomer(r.pallet.customer); // follow the scanned pallet
          loadDay();
        } catch (e) {
          toast.show("ERROR", (e as Error).message, "error");
        }
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  // same helpers as the Multi-Scanner box: Thai layout -> English as it arrives, label ending "piece" = done,
  // auto-commit when the scanner stops typing (guns that send no Enter) - not while typing by hand on the phone keyboard
  const autoT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(autoT.current), []);
  const fixLayout = useRef(thaiLayoutFixer());
  function onCodeChange(v: string) {
    v = fixLayout.current(v);
    setCode(v);
    clearTimeout(autoT.current);
    if (!v.trim() || inputRef.current?.inputMode === "text") return;
    if (v.trimEnd().toLowerCase().endsWith("piece")) return commit(v);
    autoT.current = setTimeout(() => commit(inputRef.current?.value ?? ""), 120);
  }
  function commit(raw: string) {
    clearTimeout(autoT.current);
    let c = raw.trim();
    if (!c) return;
    if (hasThai(c)) c = fromThaiLayout(c); // scanner typed on the Thai layout
    queue.current.push({ code: c, mode });
    setCode("");
    if (lock) focus();
    drain();
  }

  const s = day?.summary;
  const g = last ? sig(last.pallet.status) : null;

  return (
    <>
      <div className="sc-page page-in flex flex-col gap-4 p-3 md:p-5" style={{ "--tone": tone } as React.CSSProperties}>
        <section className="sc-card sc-in relative z-20 p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="back-btn" onClick={onBack} title="กลับไปหน้า MULTI-SCANNER" aria-label="Back to Multi-Scanner">
              <span className="back-ic">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
              </span>
              <span className="back-txt">MULTI-SCANNER</span>
            </button>
            <span className="sc-logo grid size-12 shrink-0 place-items-center rounded-[16px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/MultiScanner.png" alt="" className="size-7 object-contain brightness-0 invert" />
            </span>
            <div className="min-w-0">
              <h2 className="flex flex-wrap items-center gap-2 text-xl font-extrabold tracking-tight text-primary md:text-2xl">
                CHECK PALLET
                <span key={mode} className="sc-chip"><span className="sc-dot" />{mode}</span>
              </h2>
              <div className="mt-0.5 text-[12px] font-semibold text-ink-soft">ยิงรหัสพาเลทเพื่อรับเข้า · ส่งออก · ส่งซ่อม — สถานะอัพเดททันทีทุกจอ</div>
            </div>
            <div className="sc-tools ml-auto flex flex-wrap gap-2">
              {/* like the Store scanner: IN is the default, no button; OUT / REPAIR toggle (press again = back to IN) */}
              {(["OUT", "REPAIR"] as Mode[]).map((m) => (
                <ModeBtn key={m} color={ACTION_COLOR[m]} on={mode === m} icon={m === "OUT" ? "out" : "adjust"} onClick={() => (setMode(mode === m ? "IN" : m), focus())}>
                  SCAN {m}
                </ModeBtn>
              ))}
              <span className="sc-sep hidden self-stretch sm:block" aria-hidden />
              <ToolBtn color="var(--info)" icon="history" onClick={() => setHist(true)}>HISTORY</ToolBtn>
            </div>
          </div>
            <div className="mt-4">
              <div className="flex items-center gap-2">
                <label className="sc-label" htmlFor="pallet-scan">SCAN PALLET CODE</label>
                <button type="button" className={`sc-lock ${lock ? "is-on" : ""}`} aria-pressed={lock} onClick={() => (setLock((v) => !v), focus())} title={lock ? "ช่องสแกนพร้อมรับตลอดเวลา (คลิก = ปิด)" : "เปิดให้ช่องสแกนพร้อมรับตลอดเวลา"}>
                  {lock ? "📌 ALWAYS READY" : "📌 OFF"}
                </button>
              </div>
              <div className={`sc-scan ${busy ? "is-busy" : ""}`}>
                <svg viewBox="0 0 24 24" className="sc-scan-ic" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                  <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                  <path d="M7 8v8M10 8v8M13 8v8M16 8v8" />
                </svg>
                <input
                  id="pallet-scan"
                  ref={inputRef}
                  value={code}
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="none"
                  // phone: a finger tap shows the keyboard (scanner guns / auto-focus keep it hidden)
                  onPointerDown={(e) => {
                    if (e.pointerType === "touch") e.currentTarget.inputMode = "text";
                  }}
                  placeholder={busy ? "กำลังบันทึก..." : "ยิงบาร์โค้ด / QR พาเลทที่นี่"}
                  onChange={(e) => onCodeChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Tab") {
                      e.preventDefault();
                      commit(e.currentTarget.value);
                    }
                  }}
                  onBlur={(e) => {
                    e.currentTarget.inputMode = "none";
                    if (lock) setTimeout(() => !histRef.current && document.activeElement === document.body && inputRef.current?.focus({ preventScroll: true }), 60);
                  }}
                  className="sc-scan-input"
                />
                <span className="sc-ready"><span className="sc-dot" />{busy ? "SAVING" : "READY"}</span>
              </div>
            </div>
          </section>

          <section key={last?.key ?? "none"} className={`sc-card sc-last grid grid-cols-1 gap-4 p-4 md:grid-cols-[1fr_260px] ${last ? "has-scan" : ""}`}>
            <div className="min-w-0 self-center">
              <div className="sc-label">PALLET CODE</div>
              <div className="break-all text-2xl font-extrabold text-primary md:text-4xl">{last?.pallet.palletCode ?? "-"}</div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div><div className="sc-label">TYPE</div><div className="text-base font-bold md:text-lg">{last?.pallet.palletType || "-"}</div></div>
                <div><div className="sc-label">CUSTOMER</div><div className="text-base font-bold md:text-lg">{last?.pallet.customer || "-"}</div></div>
              </div>
              {last && <div className="mt-2 text-[11px] font-bold text-ink-soft">{ACTION_TH[last.action]} · {dtBoth(last.movedAt)}</div>}
            </div>
            <div className="sc-qty flex flex-col items-center justify-center gap-2 rounded-2xl p-3" style={g ? ({ "--tone": g.color } as React.CSSProperties) : undefined}>
              <div className="sc-label !mb-0">STATUS</div>
              {last && g ? (
                <>
                  <Lamp status={last.pallet.status} size={64} />
                  <div className="text-center text-lg font-extrabold" style={{ color: g.color }}>{g.glyph} {g.label}</div>
                  <div className="text-xs font-bold text-ink-soft">{last.pallet.statusText}</div>
                </>
              ) : <div className="text-4xl font-extrabold text-ink-soft">-</div>}
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
            {(["IN", "OUT", "REPAIR"] as Mode[]).map((m) => (
              <span key={m} className="sc-pill" style={{ "--c": ACTION_COLOR[m] } as React.CSSProperties}>
                <span className="sc-pill-dot" />{m} {(m === "IN" ? s?.in : m === "OUT" ? s?.out : s?.repair)?.toLocaleString() ?? 0}
              </span>
            ))}
          </div>
          <PalletScanTables day={day} customer={cust} onCustomer={setCustomer} type={ptype} onType={setType} />
      </div>
      {hist && <PalletHistoryModal onClose={() => (setHist(false), focus())} />}
    </>
  );
}
