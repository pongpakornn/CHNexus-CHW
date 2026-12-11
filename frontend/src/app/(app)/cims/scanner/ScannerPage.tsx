"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loading } from "@/components/layout/Page";
import { fmtDate } from "@/lib/format";
import { Modal } from "@/components/modals/Modal";
import { ChoiceCard } from "@/components/buttons/ChoiceCard";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { thaiLayoutFixer } from "@/lib/thaiKeyboard";
import { AdjustModal } from "./AdjustModal";
import { DeductModal } from "./DeductModal";
import { DisplayModal } from "./DisplayModal";
import { HistoryModal } from "./HistoryModal";
import { ScopeModal } from "./ScopeModal";
import { CategoryPicker } from "../store/Toolbar";
import { StatusPill } from "./Pill";
import { ReadyOutModal, readReadyPick, READY_KEY, QTY_CARDS, QTY_LABEL, type ReadyPick, type ReadyQty } from "./ReadyOutModal";
import { qtyText, type LayoutQr, type ScanFormat, type ScannerContext, type ScanResult, type ScanRow, type Today } from "./types";
import { useLive } from "@/lib/live";

// 📷 MULTI-SCANNER (ScanInView + ScanInViewModel) - เงื่อนไขทั้งหมดอยู่ที่ API (ScanProcessor) หน้านี้ส่งบาร์โค้ด + โหมด แล้วแสดงผล
const SUM_TYPE_KEY = "chr-scanner-sum-type";
const SUM_TYPES = ["IN", "OUT", "RETURN", "READY OUT", "REMAINDER"];
const SUM_TYPE_KEY_OF: Record<string, string> = { IN: "IN", OUT: "OUT", RETURN: "RETURN", "READY OUT": "READYOUT", REMAINDER: "REMAINDER" };
const SCOPE_KEY = "chr-scanner-scope"; // ฐานที่ยังไม่ให้ Admin กำหนดคลัง = จำคลังไว้ที่ Browser (แทนไฟล์ scanner_stock.txt)
const TURBO_MS = 120;
const MAX_WAIT_INCOMPLETE_MS = 1500;

type Modes = { out: boolean; return: boolean; remainder: boolean; test: boolean };
const sameModes = (a: Modes, b: Modes) => a.out === b.out && a.return === b.return && a.remainder === b.remainder && a.test === b.test;
type Pending = { barcode: string; chosenStockId?: number; enteredQty?: number };

// 📍 QR LAYOUT (ตำแหน่งจัดเก็บ): รับได้ทุกรูปแบบที่ตั้งใน LAYOUT SETUP + ป้ายเก่าที่พิมพ์ก่อนเปลี่ยนรูปแบบ
//   1) ตรงข้อความ QR ตามรูปแบบปัจจุบันเป๊ะ (ไม่สนตัวพิมพ์เล็ก / ใหญ่ · ช่องว่างหัวท้าย)
//   2) ไม่สนตัวคั่น: TYPE + NAME / NAME + TYPE (ตัวคั่นอะไรก็ได้ เช่น เว้นวรรค - _ / : |)
//   3) NAME อย่างเดียว / TYPE อย่างเดียว (เฉพาะที่ตรงตำแหน่งเดียว)
//   ตรงหลายตำแหน่ง (เช่น รูปแบบ TYPE อย่างเดียว) = ใช้ข้อความ QR นั้นเป็นตำแหน่ง
const LAYOUT_KEY = "chr-scanner-layout";
const compact = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
function matchLayout(raw: string, items: LayoutQr[]): LayoutQr | null {
  const t = raw.replace(/[\r\n\t]+/g, " ").trim().toUpperCase();
  if (!t || items.length === 0) return null;
  const pick = (list: LayoutQr[]) => (list.length === 1 ? list[0] : list.length > 1 ? { ...list[0], label: list[0].qr } : null);
  const exact = pick(items.filter((i) => i.qr.toUpperCase() === t));
  if (exact) return exact;
  const c = compact(t);
  if (!c) return null;
  const tries: ((i: LayoutQr) => string)[] = [(i) => i.type + i.name, (i) => i.name + i.type, (i) => i.name];
  for (const f of tries) {
    const hit = items.filter((i) => compact(f(i)) === c);
    if (hit.length === 1) return hit[0];
  }
  // TYPE อย่างเดียว: ประเภทที่มีตำแหน่งเดียว = ตำแหน่งนั้น · หลายตำแหน่ง = ใช้ข้อความ QR ปัจจุบันของประเภทนั้น (ทุกตำแหน่งได้ QR เดียวกัน)
  const ty = items.filter((i) => compact(i.type) === c);
  if (ty.length === 1) return ty[0];
  if (ty.length > 1 && ty.every((i) => i.qr === ty[0].qr)) return { ...ty[0], label: ty[0].qr };
  return null;
}
function readLayout() {
  try {
    return localStorage.getItem(LAYOUT_KEY) ?? "";
  } catch {
    return "";
  }
}

function readScope() {
  try {
    return localStorage.getItem(SCOPE_KEY) ?? "";
  } catch {
    return "";
  }
}

// ⌛ ป้ายยังมาไม่ครบ (ScanInViewModel.LooksIncomplete)
function looksIncomplete(raw: string, formats: ScanFormat[]) {
  const t = raw.trim();
  if (t.length < 3) return true;
  const split = (f: ScanFormat) => {
    let s = t;
    if (f.trimChars) {
      const chars = new Set(f.trimChars.split(""));
      let a = 0,
        b = s.length;
      while (a < b && chars.has(s[a])) a++;
      while (b > a && chars.has(s[b - 1])) b--;
      s = s.slice(a, b).trim();
    }
    return f.spaces ? s.split(/\s+/).filter(Boolean) : s.split(f.delimiter);
  };
  const withDelim = formats.filter((f) => !f.spaces && f.delimiter && t.includes(f.delimiter));
  if (withDelim.length === 0) return false;
  if (formats.some((f) => (f.spaces || (f.delimiter && t.includes(f.delimiter))) && split(f).length >= f.required)) return false;
  return withDelim.some((f) => split(f).length < f.minFields);
}

// paused = CHECK PALLET view is shown (ScannerSwitch keeps this page mounted but hidden): its global scan-capture handlers must stay off
export default function ScannerPage({ paused = false, onPallet, readyOut = false }: { paused?: boolean; onPallet?: () => void; readyOut?: boolean } = {}) {
  const toast = useToast();
  const [ctx, setCtx] = useState<ScannerContext | null>(null);
  const [today, setToday] = useState<Today | null>(null);
  const [modes, setModes] = useState<Modes>({ out: false, return: false, remainder: false, test: false });
  const [testRows, setTestRows] = useState<ScanRow[]>([]);
  const [last, setLast] = useState<ScanRow | null>(null);
  const [barcode, setBarcode] = useState("");
  const [employee, setEmployee] = useState("");
  const [department, setDepartment] = useState("");
  const [layout, setLayoutState] = useState(""); // 📍 ตำแหน่งที่สแกน QR LAYOUT ไว้ล่าสุด (จำต่อเครื่อง จนกว่าจะสแกนตำแหน่งใหม่ / กด ×)
  const [layoutFlash, setLayoutFlash] = useState(0);
  const layoutRef = useRef("");
  const [busy, setBusy] = useState(false);
  const [summaryStk, setSummaryStk] = useState<number | null>(null);
  const [summaryType, setSummaryTypeState] = useState(""); // TYPE picker of the summary table ("" = ALL), remembered per browser
  const [choose, setChoose] = useState<{ result: ScanResult; pending: Pending } | null>(null);
  const [qtyAsk, setQtyAsk] = useState<{ result: ScanResult; pending: Pending } | null>(null);
  const [qtyValue, setQtyValue] = useState("");
  // RETURN popup: TYPE = จำนวนที่พิมพ์เอง · PACK = จำนวนตาม PACKING ของสินค้า
  const [showScope, setShowScope] = useState(false);
  const [showDisplay, setShowDisplay] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [locked, setLocked] = useState<string | null>(null);
  const [deductView, setDeductView] = useState<"deducted" | "not" | null>(null);
  const [showAdjust, setShowAdjust] = useState(false);
  const [move, setMove] = useState(false); // 📍 MOVE LOCATION: สแกน QR LAYOUT ปลายทาง แล้วสแกน Coil ทีละม้วน = ย้ายตำแหน่ง (ไม่แตะยอด)
  const moveRef = useRef(false);
  // READY OUT mode (client-side only, like MOVE): null = off · pick = method + destination (remembered in localStorage)
  const [ready, setReady] = useState<ReadyPick | null>(null);
  const readyRef = useRef<ReadyPick | null>(null);
  const [pickReady, setPickReady] = useState(false);
  const [readyKey, setReadyKey] = useState(0); // new key per open = the popup starts from the saved pick
  const [readyPref, setReadyPref] = useState<ReadyPick>({ qty: "PACK", dest: "" });

  const inputRef = useRef<HTMLInputElement>(null);
  const empRef = useRef<HTMLInputElement>(null);
  const deptRef = useRef<HTMLSelectElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastChange = useRef(0);
  const lastScanAt = useRef(0);
  // RETURN method remembered per user on the server (Nexus.UserSettings SCAN_RETURN_MODE): TYPE = typed qty · PACK = PackSize per scan
  const [retSaved, setRetMode] = useState<"" | ReadyQty>("");
  // BOXES / ALL exist only at STORE-OUTS; any other stock keeps PACK / TYPE (a saved BOXES / ALL = PACK)
  const isOuts = !!ctx?.stocks.some((s) => s.code === "STORE-OUTS");
  const retMode: "" | ReadyQty = !isOuts && (retSaved === "BOXES" || retSaved === "ALL") ? "PACK" : retSaved;
  const [pickRet, setPickRet] = useState(false);
  const retModeRef = useRef(retMode);
  const modesRef = useRef(modes);
  const ctxRef = useRef(ctx);
  const sigRef = useRef<string | null>(null);
  useEffect(() => {
    modesRef.current = modes;
    ctxRef.current = ctx;
    retModeRef.current = retMode;
  }, [modes, ctx, retMode]);

  const focusScan = useCallback(() => setTimeout(() => inputRef.current?.focus(), 0), []);

  const setLayout = useCallback((v: string) => {
    layoutRef.current = v;
    setLayoutState(v);
    setLayoutFlash((n) => n + 1);
    try {
      if (v) localStorage.setItem(LAYOUT_KEY, v);
      else localStorage.removeItem(LAYOUT_KEY);
    } catch {
      /* ไม่จำก็ได้ */
    }
  }, []);
  useEffect(() => {
    const v = readLayout();
    if (v)
      queueMicrotask(() => {
        layoutRef.current = v;
        setLayoutState(v);
      });
  }, []);

  // 📌 LOCK SCAN: ช่องสแกนพร้อมรับตลอดเวลา (เปิดค้างไว้ จำค่าต่อเครื่อง)
  //   - กดปุ่ม / คลิกพื้นที่ว่างในหน้านี้เสร็จ = กลับมาที่ช่องสแกนเอง
  //   - ยิงเครื่องสแกนตอนเคอร์เซอร์ไม่ได้อยู่ในช่องไหน = ตัวอักษรเข้าช่องสแกนให้ (ไม่หายตัวแรก)
  //   - ไม่ยุ่งตอนพิมพ์ในช่องอื่น (EMPLOYEE / DEPARTMENT / ค้นหา) · ตอนเปิดหน้าต่าง / Dropdown / ปฏิทิน · ตอนลากเลือกข้อความ
  useEffect(() => {
    try {
      const v = localStorage.getItem(SUM_TYPE_KEY);
      if (v && SUM_TYPES.includes(v)) queueMicrotask(() => setSummaryTypeState(v));
    } catch {
      /* no storage = ALL */
    }
  }, []);
  const setSummaryType = (v: string) => {
    setSummaryTypeState(v);
    try {
      if (v) localStorage.setItem(SUM_TYPE_KEY, v);
      else localStorage.removeItem(SUM_TYPE_KEY);
    } catch {
      /* not remembered */
    }
  };
  const [lockScan, setLockScan] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("scan-lock") === "0") queueMicrotask(() => setLockScan(false));
    } catch {
      /* ไม่มี storage = เปิดไว้ */
    }
  }, []);
  const toggleLock = () =>
    setLockScan((v) => {
      try {
        localStorage.setItem("scan-lock", v ? "0" : "1");
      } catch {
        /* ไม่จำก็ได้ */
      }
      if (!v) focusScan();
      return !v;
    });
  useEffect(() => {
    if (!lockScan || paused) return;
    const editable = (el: Element | null) =>
      !!el && el !== inputRef.current && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable);
    // มีหน้าต่าง / ป๊อปอัพเปิดอยู่ = ปล่อยให้ใช้งานหน้าต่างนั้น
    const busyUi = () => !!document.querySelector(".modal-bg, .dlg-bg, .menu-pop, [class*='is-open'], [aria-haspopup][aria-expanded='true']");
    const refocus = () => {
      const inp = inputRef.current;
      if (!inp || inp.disabled || document.hidden || busyUi() || editable(document.activeElement)) return;
      if (window.getSelection()?.toString()) return; // กำลังลากเลือกข้อความ
      if (document.activeElement !== inp) inp.focus({ preventScroll: true });
    };
    // คลิก / แตะเสร็จ -> รอปุ่มทำงาน (เปิดหน้าต่างก่อน) แล้วค่อยกลับช่องสแกน
    const up = () => setTimeout(refocus, 250);
    // ยิงสแกนตอนโฟกัสอยู่ที่ปุ่ม / พื้นที่ว่าง -> พาตัวอักษรเข้าช่องสแกน
    const key = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      if (!inp || inp.disabled || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      if (e.key === " " && document.activeElement instanceof HTMLButtonElement) return; // Space = กดปุ่มด้วยคีย์บอร์ด
      if (document.activeElement === inp || editable(document.activeElement) || busyUi()) return;
      e.preventDefault();
      inp.focus({ preventScroll: true });
      onBarcodeChangeRef.current(inp.value + e.key);
    };
    // ช่องสแกนหลุดโฟกัสไปที่ปุ่ม / พื้นหลัง (เช่นแท็บกลับมา) -> กลับมาเอง
    const out = () => setTimeout(refocus, 400);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("focus", out);
    const inp = inputRef.current;
    inp?.addEventListener("blur", out);
    const t = setInterval(refocus, 1500);
    return () => {
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("focus", out);
      inp?.removeEventListener("blur", out);
      clearInterval(t);
    };
  }, [lockScan, paused]);

  // ---------------------------------------------------------------- โหลดข้อมูล
  const loadContext = useCallback(async (m?: Modes) => {
    const mm = m ?? modesRef.current;
    const c = await api<ScannerContext>("/scanner/context", { query: { scope: readScope(), ...mm } });
    setCtx(c);
    // a reply to a request sent with older modes (e.g. the live reload fired by POST /return-mode) must not undo a newer mode choice
    const fresh = sameModes(mm, modesRef.current);
    if (fresh) setRetMode(c.returnMode ?? "");
    // ตำแหน่งที่จำไว้เป็นข้อความรูปแบบเก่า (Admin เปลี่ยนรูปแบบ QR) = แปลงเป็นข้อความตามรูปแบบปัจจุบัน
    if (c.layout?.enabled && layoutRef.current) {
      const m = matchLayout(layoutRef.current, c.layout.items);
      if (m && m.qr !== layoutRef.current) {
        layoutRef.current = m.qr;
        setLayoutState(m.qr);
        try {
          localStorage.setItem(LAYOUT_KEY, m.qr);
        } catch {
          /* ไม่จำก็ได้ */
        }
      }
    }
    if (fresh)
      setModes((cur) => {
        const next = { out: c.modes.out, return: c.modes.return, remainder: c.modes.remainder, test: c.modes.test };
        return sameModes(cur, next) ? cur : next;
      });
    if (c.who.askDepartment) setDepartment((d) => (d && !c.who.departments.includes(d) ? "" : d));
    return c;
  }, []);

  const loadToday = useCallback(async (onlyIfChanged: boolean) => {
    const t = await api<Today>("/scanner/today", { query: { scope: readScope() } });
    if (onlyIfChanged && t.signature === sigRef.current) return;
    sigRef.current = t.signature;
    setToday(t);
  }, []);

  useEffect(() => {
    loadContext()
      .then(() => loadToday(false))
      .catch((e) => toast.show("ERROR", "ไม่สามารถโหลดรายชื่อคลังสำหรับแสกนได้\n" + e.message, "error"));
    focusScan();
  }, [loadContext, loadToday, focusScan, toast]);

  // 🔄 เรียลไทม์: ทุก 3 วินาทีดึงรายการวันนี้ (ไม่ดึงระหว่าง TEST MODE หรือภายใน 3 วินาทีหลังสแกน) + Admin เปลี่ยนคลังให้ -> ใช้เลย
  //    (ทันทีเมื่อมีการบันทึกจากเครื่องไหนก็ได้ + เช็คเองทุก 10 วินาที)
  //    หัวข้อ: scanner (สแกน / ปรับ / ตั้งค่าจอ) · users + setup (Admin กำหนดคลัง / สิทธิ์ / แผนก) · layout · products · store:{คลังที่สแกน} (STORE-PC เดิมสแกน + ตั้งค่าคลัง)
  const scopeIds = ctx?.scope.ids ?? [];
  const storeTopics = scopeIds.length > 12 ? ["store"] : scopeIds.map((id) => `store:${id}`); // เกิน 12 คลัง = ฟังทั้งหมวด (/wait รับสูงสุด 20 หัวข้อ)
  useLive(
    ["scanner", "users", "setup", "layout", "products", ...storeTopics],
    async () => {
      if (Date.now() - lastScanAt.current < 1500) return;
      const before = ctxRef.current;
      const c = await loadContext();
      if (before && before.scope.notAssigned && !c.scope.notAssigned) toast.show("MULTI-SCANNER", "Admin กำหนดคลังสแกนให้แล้ว ใช้งานได้เลย", "ok");
      if (!modesRef.current.test && !c.scope.notAssigned) await loadToday(true);
    },
    10000,
  );

  // 🎯 ตัวอักษรที่ยิงเข้ามาตอนโฟกัสไม่อยู่ในช่องพิมพ์ใด ๆ -> ส่งเข้าช่องสแกน (ป้ายไม่ขาดหัว)
  useEffect(() => {
    if (paused) return;
    const k = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (typing || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1) return;
      if (document.querySelector('[role="dialog"]')) return;
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [paused]);

  // ---------------------------------------------------------------- สแกน
  function handle(r: ScanResult, p: Pending) {
    switch (r.kind) {
      case "Saved":
      case "SavedWarning":
      case "Test":
        if (r.item) {
          // BOXES / ALL: server sends every written row in order; add each as if scanned one by one (newest first)
          const newest = [...(r.items && r.items.length > 0 ? r.items : [r.item])].reverse();
          setLast(r.item);
          if (r.kind === "Test" || r.item.status === "MOVE") setTestRows((l) => [...newest.map((it) => ({ ...it, layout: ctxRef.current?.layout?.enabled ? layoutRef.current || null : null })), ...l].slice(0, 12));
          else {
            setToday((t) => (t ? { ...t, rows: [...newest, ...t.rows] } : t));
            // multi-stock scope: both tables follow the stock just scanned (the STOCK picker still overrides)
            const c = ctxRef.current;
            if (c && (c.scope.auto ? c.stocks.length : c.scope.ids.length) > 1) setSummaryStk(r.item.stkId);
            loadToday(false).catch(() => {});
          }
        }
        if (r.kind === "SavedWarning" || (r.kind === "Test" && r.message)) toast.show(r.title ?? "WARNING", r.message ?? "", "warn");
        if (r.toastTitle) toast.show(r.toastTitle, r.toastMessage ?? "", r.toastOk ? "ok" : "warn");
        break;
      case "Error":
        toast.show(r.title ?? "ERROR", r.message ?? "", "error");
        break;
      case "Warning":
      case "Denied":
        toast.show(r.title ?? "WARNING", r.message ?? "", "warn");
        if (r.focus === "employee") setTimeout(() => empRef.current?.focus(), 0);
        if (r.focus === "department") setTimeout(() => deptRef.current?.focus(), 0);
        if (r.focus === "layout") {
          setLayoutFlash((n) => n + 1);
          break;
        }
        if (r.focus) return;
        break;
      case "Held":
        toast.show(r.title ?? "NOT DEDUCTED", r.message ?? "", "warn");
        break;
      case "Locked":
        setLocked(r.message ?? "");
        loadContext().catch(() => {});
        break;
      case "NeedStock":
        setChoose({ result: r, pending: p });
        return;
      case "NeedQty": {
        const chosenStockId = p.chosenStockId ?? r.candidates?.[0]?.stkId;
        // RETURN + PACKING: every scan = the part's PackSize, no popup (no PackSize -> typed popup for this scan only)
        if (((modesRef.current.return && retModeRef.current === "PACK") || readyRef.current?.qty === "PACK") && r.qtyUnit !== "BOX") {
          if (r.packSize && r.packSize > 0 && (r.qtyDecimal || Number.isInteger(r.packSize))) {
            send({ ...p, chosenStockId, enteredQty: r.packSize });
            return;
          }
          toast.show("PACKING", "สินค้านี้ยังไม่ได้ตั้ง PACKING กรุณากรอกจำนวนเอง", "warn");
        }
        setQtyValue("");
        setQtyAsk({ result: r, pending: { ...p, chosenStockId } });
        return;
      }
    }
    if (r.refreshDeduct) loadContext().catch(() => {});
    focusScan();
  }

  async function send(p: Pending) {
    const c = ctxRef.current;
    if (!c) return;
    if (c.scope.notAssigned) {
      setLocked(c.contacts);
      return;
    }
    lastScanAt.current = Date.now();
    setBusy(true);
    try {
      const r = await api<ScanResult>("/scanner/scan", {
        method: "POST",
        body: { ...p, ...modesRef.current, ...(modesRef.current.return && retModeRef.current ? { returnMode: retModeRef.current } : {}), ...(readyRef.current ? { readyOut: true, readyDest: readyRef.current.dest, readyQty: readyRef.current.qty } : {}), ...(moveRef.current ? { out: false, return: false, remainder: false, move: true } : {}), employeeId: employee, department, layout: c.layout?.enabled ? layoutRef.current : "", clientScope: readScope() },
      });
      handle(r, p);
    } catch (e) {
      toast.show("ERROR", "เกิดข้อผิดพลาด: " + (e as Error).message, "error");
    } finally {
      setBusy(false);
      lastScanAt.current = Date.now();
    }
  }

  function commit(raw: string) {
    if (timer.current) clearTimeout(timer.current);
    setBarcode("");
    if (!raw.trim()) return;
    // 📍 QR LAYOUT -> เปลี่ยนตำแหน่งจัดเก็บทันที (ไม่ส่งเป็นรายการสแกน) · ป้ายถัดไปบันทึกตำแหน่งนี้ให้
    const lay = ctxRef.current?.layout;
    if (lay?.enabled) {
      const m = matchLayout(raw, lay.items);
      if (m) {
        const changed = m.qr !== layoutRef.current;
        setLayout(m.qr);
        toast.show("📍 LAYOUT", changed ? `ตำแหน่งจัดเก็บ : ${m.label}\nสแกนป้ายลูกค้าต่อได้เลย` : `ตำแหน่งเดิม : ${m.label}`, "ok");
        focusScan();
        return;
      }
    }
    send({ barcode: raw });
  }

  const onBarcodeChangeRef = useRef<(v: string) => void>(() => {});
  useEffect(() => {
    onBarcodeChangeRef.current = onBarcodeChange;
  });
  const fixLayout = useRef(thaiLayoutFixer());
  function onBarcodeChange(v: string) {
    v = fixLayout.current(v);
    setBarcode(v);
    if (!v) return;
    // typed by hand on the phone keyboard (finger tap opened it): commit on Enter / Go only, no auto-commit timer
    if (inputRef.current?.inputMode === "text") return;
    // ✨ ป้ายที่ลงท้ายด้วย "piece" (เช่น StorePC) -> ตัดรอบทันที
    if (v.trimEnd().toLowerCase().endsWith("piece")) return commit(v);
    lastChange.current = Date.now();
    if (timer.current) clearTimeout(timer.current);
    const tick = () => {
      const cur = inputRef.current?.value ?? "";
      if (!cur.trim()) return;
      if (Date.now() - lastChange.current < MAX_WAIT_INCOMPLETE_MS && looksIncomplete(cur, ctxRef.current?.formats ?? [])) {
        timer.current = setTimeout(tick, 150);
        return;
      }
      commit(cur);
    };
    timer.current = setTimeout(tick, TURBO_MS);
  }

  // ---------------------------------------------------------------- โหมด (กฎเดียวกับ setter ใน ViewModel)
  function toggle(key: keyof Modes) {
    const m = { ...modes };
    if (moveRef.current && key !== "test") {
      moveRef.current = false;
      setMove(false);
      setTestRows([]);
    } // เปิดโหมดอื่น = ออกจาก MOVE
    if (readyRef.current && key !== "test") setReadyOn(null); // any other mode turns READY OUT off
    if (key === "out") {
      if (m.out && ctx?.modes.outOnly) return;
      m.out = !m.out;
      if (m.out) m.return = false;
    } else if (key === "return") {
      m.return = !m.return;
      if (m.return) {
        m.out = ctx?.modes.outOnly ? m.out : false;
        m.remainder = false;
      }
    } else if (key === "remainder") {
      m.remainder = !m.remainder;
      if (m.remainder) m.return = false;
    } else m.test = !m.test;
    modesRef.current = m; // now, not after the render: a live reload / scan sent before the commit must see the new mode
    setModes(m);
    if (key === "test" && !m.test) setTestRows([]);
    loadContext(m).catch(() => {});
    focusScan();
  }

  // RETURN button: off -> ask the method first (remembered one is pre-selected) · on -> turn off
  function pressReturn() {
    if (modes.return) return toggle("return");
    setPickRet(true);
  }

  async function chooseReturn(m: ReadyQty) {
    setPickRet(false);
    // save first: toggle() reloads the context, which would otherwise overwrite the mode with the old server value
    try {
      await api("/scanner/return-mode", { method: "POST", body: { mode: m } });
    } catch {
      toast.show("RETURN", "บันทึกวิธีรับคืนไม่สำเร็จ ใช้โหมดเดิมต่อ", "warn");
      focusScan();
      return;
    }
    setRetMode(m);
    retModeRef.current = m;
    toggle("return");
  }

  function setReadyOn(v: ReadyPick | null) {
    readyRef.current = v;
    setReady(v);
  }

  // READY OUT button: off -> popup (method + destination) · on -> turn off
  function pressReady() {
    if (ready) {
      setReadyOn(null);
      return focusScan();
    }
    setReadyPref(readReadyPick());
    setReadyKey((k) => k + 1);
    setPickReady(true);
  }

  function confirmReady(p: ReadyPick) {
    setPickReady(false);
    try {
      localStorage.setItem(READY_KEY, JSON.stringify(p));
    } catch {
      /* not remembered */
    }
    if (moveRef.current) {
      moveRef.current = false;
      setMove(false);
      setTestRows([]);
    }
    const m = { ...modesRef.current, out: false, return: false, remainder: false };
    modesRef.current = m;
    setModes(m);
    setReadyOn(p);
    loadContext(m).catch(() => {});
    focusScan();
  }

  function toggleMove() {
    const on = !moveRef.current;
    moveRef.current = on;
    setMove(on);
    if (on) {
      if (readyRef.current) setReadyOn(null);
      const m = { ...modes, out: false, return: false, remainder: false };
      modesRef.current = m;
      setModes(m);
      loadContext(m).catch(() => {});
      toast.show("📍 MOVE LOCATION", layoutRef.current ? `ย้ายไปที่ : ${layoutRef.current}
สแกนป้าย Coil ได้เลย` : "สแกน QR LAYOUT (ตำแหน่งปลายทาง) แล้วสแกนป้าย Coil ทีละม้วน", "ok");
    } else setTestRows([]);
    focusScan();
  }

  // ---------------------------------------------------------------- แสดงผล
  const modeStatus = ready ? "READYOUT" : modes.out ? "OUT" : modes.return ? "RETURN" : "IN";
  const qtyBox = qtyAsk?.result.qtyUnit === "BOX";
  const retLabel = retMode ? QTY_LABEL[retMode] : "";
  const retHint = { BOXES: "กรอกจำนวนกล่องที่รับกลับ", PACK: "คืนเข้าคลังทีละ PACKING (สแกนต่อเนื่อง ไม่ต้องกรอก)", ALL: "สแกน 1 กล่อง = รับกลับทั้งหมดที่ส่งออกไป", TYPE: "คืนเข้าคลัง (กรอกจำนวนเอง)", "": "คืนเข้าคลัง (กรอกจำนวนเอง)" }[retMode];
  const rows = useMemo(
    // the STOCK picker filters BOTH tables (daily scan + movement summary) · นนท์ 2026-12-01
    () => (today?.rows ?? []).filter((r) => (r.status === modeStatus || (r.isDeductOut && modeStatus === "IN") || (r.status === "READYOUT" && modeStatus === "OUT")) && (summaryStk == null || r.stkId === summaryStk)),
    [today, modeStatus, summaryStk],
  );
  const scopeStocks = useMemo(
    () => (ctx ? (ctx.scope.auto ? ctx.stocks : ctx.stocks.filter((s) => ctx.scope.ids.includes(s.stkId))) : []),
    [ctx],
  );
  const summary = useMemo(() => {
    const list = (today?.summary ?? []).filter((s) => summaryStk == null || s.stkId === summaryStk);
    if (!summaryType) return list;
    const key = SUM_TYPE_KEY_OF[summaryType];
    const inSide = key === "IN" || key === "RETURN" || key === "REMAINDER";
    return list.flatMap((s) => {
      const t = s.types?.[key];
      if (!t || t.count === 0) return [];
      return [{ ...s, inCount: inSide ? t.count : 0, totalInQty: inSide ? t.qty : 0, outCount: inSide ? 0 : t.count, totalOutQty: inSide ? 0 : t.qty }];
    });
  }, [today, summaryStk, summaryType]);
  const multi = !!ctx?.scope.isMulti;
  const notAssigned = !!ctx?.scope.notAssigned;
  // สีประจำโหมด (ช่องสแกน / ป้ายโหมด / ตัวเลข QTY) + ชื่อโหมดบนหัว
  const tone = move ? "var(--info)" : modes.test ? "var(--warning)" : ready ? "var(--teal)" : modes.out ? "var(--scanout)" : modes.return ? "var(--return)" : modes.remainder ? "var(--teal)" : "var(--success)";
  const modeLabel = move ? "MOVE" : modes.test ? "TEST" : ready ? "READY OUT" : modes.out ? "OUT" : modes.return ? "RETURN" : modes.remainder ? "REMAINDER" : "IN";
  const codeHeader = ctx?.codeHeader ?? "PRODUCT CODE";
  const layoutOn = !!ctx?.layout?.enabled;
  const extras = (ctx?.who.askEmployee ? 1 : 0) + (ctx?.who.askDepartment ? 1 : 0) + (layoutOn ? 1 : 0);

  if (!ctx) return <div className="grid h-full place-items-center"><Loading /></div>;

  return (
    <div className="sc-page page-in flex flex-col gap-4 p-3 md:p-5" style={{ "--tone": tone } as React.CSSProperties}>
      {/* หัวหน้า + ปุ่มโหมด / เครื่องมือ */}
      <section className="sc-card sc-in relative z-20 p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="sc-logo grid size-12 shrink-0 place-items-center rounded-[16px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/MultiScanner.png" alt="" className="size-7 object-contain brightness-0 invert" />
          </span>
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-extrabold tracking-tight text-primary md:text-2xl">
              MULTI-SCANNER
              <span key={modeLabel} className="sc-chip">
                <span className="sc-dot" />
                {modeLabel}
              </span>
            </h2>
            <div className="mt-0.5 text-[12px] font-semibold text-ink-soft">ยิงบาร์โค้ด / QR เพื่อรับเข้า · จ่ายออก · คืน — ยอดคลังอัพเดททันทีทุกจอ</div>
          </div>
          <div className="sc-tools ml-auto flex flex-wrap gap-2">
            {ctx.buttons.scanOut && (
              <ModeBtn color="var(--scanout)" on={modes.out} icon="out" onClick={() => toggle("out")} disabled={notAssigned || (modes.out && ctx.modes.outOnly)}>
                {modes.out ? "CANCEL SCAN OUT" : "SCAN OUT"}
              </ModeBtn>
            )}
            {ctx.buttons.return && (
              <ModeBtn color="var(--return)" on={modes.return} icon="return" onClick={pressReturn} disabled={notAssigned}>
                {modes.return ? "CANCEL RETURN" : "RETURN"}{modes.return && retLabel ? ` · ${retLabel}` : ""}
              </ModeBtn>
            )}
            {ctx.buttons.remainder && (
              <ModeBtn color="var(--teal)" on={modes.remainder} icon="remainder" onClick={() => toggle("remainder")} disabled={notAssigned}>
                {modes.remainder ? "CANCEL REMAINDER" : "REMAINDER"}
              </ModeBtn>
            )}
            {layoutOn && (
              <ModeBtn color="var(--info)" on={move} icon="adjust" onClick={toggleMove} disabled={notAssigned}>
                {move ? "EXIT MOVE" : "MOVE LOCATION"}
              </ModeBtn>
            )}
            <ModeBtn color="var(--warning)" on={modes.test} icon="test" onClick={() => toggle("test")} disabled={notAssigned}>
              {modes.test ? "EXIT TEST" : "TEST MODE"}
            </ModeBtn>
            <span className="sc-sep hidden self-stretch sm:block" aria-hidden />
            <ToolBtn color="var(--info)" icon="history" onClick={() => setShowHistory(true)} disabled={notAssigned}>
              HISTORY
            </ToolBtn>
            {onPallet && (
              <ToolBtn color="var(--teal)" icon="adjust" onClick={onPallet}>
                CHECK PALLET
              </ToolBtn>
            )}
            {readyOut && (
              <ModeBtn color="var(--teal)" on={!!ready} icon="return" onClick={pressReady} disabled={notAssigned}>
                {ready ? `CANCEL READY OUT · ${ready.qty === "PACK" ? "PACKING" : "TYPE QTY"} → ${ready.dest}` : "READY OUT"}
              </ModeBtn>
            )}
            {ctx.buttons.display && (
              <ToolBtn color="var(--accent)" icon="display" onClick={() => setShowDisplay(true)} disabled={notAssigned}>
                DISPLAY
              </ToolBtn>
            )}
            {ctx.buttons.deducted && (
              <ToolBtn color="var(--success)" icon="deducted" title="ป้ายที่รับเข้าแล้วตัดคลังต้นทางได้ วันนี้" count={ctx.counts.deductedToday} onClick={() => setDeductView("deducted")} disabled={notAssigned}>
                DEDUCTED
              </ToolBtn>
            )}
            {ctx.buttons.notDeducted && (
              <ToolBtn color="var(--danger)" icon="not" title="ป้ายที่ยังไม่รับเข้า รอผู้มีสิทธิ์ APPROVE" count={ctx.counts.notDeducted} alert={ctx.counts.notDeducted > 0} onClick={() => setDeductView("not")} disabled={notAssigned}>
                NOT DEDUCTED
              </ToolBtn>
            )}
            {ctx.buttons.adjust && (
              <ToolBtn color="var(--primary)" icon="adjust" onClick={() => setShowAdjust(true)} disabled={notAssigned}>
                ADJUST SCAN
              </ToolBtn>
            )}
          </div>
        </div>

        {/* แถบโหมดที่เปิดอยู่ (เลื่อนลงมา) */}
        <div className="mt-3 flex flex-col gap-2 empty:hidden">
          {modes.test && <Banner color="var(--warning)" icon="test">TEST MODE ACTIVE (NOT SAVED) — ทดลองสแกน ไม่บันทึกยอด</Banner>}
          {move && <Banner color="var(--info)" icon="adjust">MOVE LOCATION MODE — สแกน QR LAYOUT ปลายทาง แล้วสแกนป้าย Coil ทีละม้วน (ไม่เปลี่ยนยอดคลัง)</Banner>}
          {ready && <Banner color="var(--teal)" icon="return">READY OUT MODE · {QTY_LABEL[ready.qty]} → {ready.dest} — ตัดยอดพร้อมใช้งาน STORE-OUTS {ready.dest === "PRODUCTION" ? "แล้วส่งออกไปผลิต" : `แล้วรับเข้า ${ready.dest}`}</Banner>}
          {modes.out && !move && <Banner color="var(--scanout)" icon="out">SCAN OUT MODE — ตัดสต็อกออก</Banner>}
          {modes.return && <Banner color="var(--return)" icon="return">RETURN MODE{retLabel ? ` · ${retLabel}` : ""} — {retHint}</Banner>}
          {modes.remainder && <Banner color="var(--teal)" icon="remainder">REMAINDER MODE — กรอกจำนวนเศษเอง ไม่นับกล่อง</Banner>}
          {notAssigned && <Banner color="var(--danger)" icon="not">{ctx?.scope.canChange ? "ยังไม่ได้เลือกคลังที่จะสแกน กดที่ช่อง STOCK เพื่อเลือกคลัง" : "ยังไม่ได้เลือกคลังของ UserID นี้ กรุณาติดต่อ Admin"}</Banner>}
        </div>

        {/* ช่องสแกน + EMPLOYEE / DEPARTMENT + LAYOUT + STOCK */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className={`sm:col-span-2 ${extras === 3 ? "lg:col-span-4" : "lg:col-span-5"}`}>
            <div className="flex items-center gap-2">
              <label className="sc-label">SCAN BARCODE</label>
              <button
                type="button"
                className={`sc-lock ${lockScan ? "is-on" : ""}`}
                onClick={toggleLock}
                aria-pressed={lockScan}
                title={lockScan ? "ช่องสแกนพร้อมรับตลอดเวลา (คลิก = ปิด)" : "เปิดให้ช่องสแกนพร้อมรับตลอดเวลา"}
              >
                {lockScan ? "📌 ALWAYS READY" : "📌 OFF"}
              </button>
            </div>
            <div className={`sc-scan ${busy ? "is-busy" : ""} ${notAssigned ? "is-off" : ""}`}>
              <svg viewBox="0 0 24 24" className="sc-scan-ic" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                <path d="M7 8v8M10 8v8M13 8v8M16 8v8" />
              </svg>
              <input
                ref={inputRef}
                value={barcode}
                disabled={notAssigned}
                autoComplete="off"
                spellCheck={false}
                inputMode="none"
                // phone: a finger tap on the box shows the keyboard (auto-focus / scanner guns keep it hidden)
                onPointerDown={(e) => {
                  if (e.pointerType === "touch") e.currentTarget.inputMode = "text";
                }}
                onBlur={(e) => {
                  e.currentTarget.inputMode = "none";
                }}
                placeholder={busy ? "กำลังบันทึก..." : "ยิงบาร์โค้ด / QR ที่นี่"}
                onChange={(e) => onBarcodeChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    commit(e.currentTarget.value);
                  }
                }}
                className="sc-scan-input"
              />
              <span className="sc-ready">
                <span className="sc-dot" />
                {busy ? "SAVING" : notAssigned ? "LOCKED" : "READY"}
              </span>
            </div>
          </div>
          {ctx.who.askEmployee && (
            <div className="lg:col-span-2">
              <label className="sc-label">
                EMPLOYEE ID <span className="font-semibold normal-case text-accent">{ctx.who.employeeHint}</span>
              </label>
              <input
                ref={empRef}
                value={employee}
                maxLength={30}
                onChange={(e) => setEmployee(e.target.value)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === "Tab") && (e.preventDefault(), focusScan())}
                className="field !h-14 !text-lg"
              />
            </div>
          )}
          {ctx.who.askDepartment && (
            <div className="lg:col-span-2">
              <label className="sc-label">
                DEPARTMENT <span className="font-semibold normal-case text-accent">{ctx.who.departmentHint}</span>
              </label>
              <select ref={deptRef} value={department} onChange={(e) => (setDepartment(e.target.value), focusScan())} className="field !h-14 !text-base">
                <option value="">-- เลือกแผนก --</option>
                {ctx.who.departments.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
          )}
          {layoutOn && (
            <div className="lg:col-span-2">
              <label className="sc-label">
                📍 LAYOUT <span className="font-semibold normal-case text-accent">{ctx.layout?.hint}</span>
              </label>
              <div
                key={layoutFlash}
                className={`sc-layout ${layout ? "is-set" : "is-empty"} ${layoutFlash ? "is-flash" : ""}`}
                title={layout ? "ตำแหน่งจัดเก็บปัจจุบัน - สแกน QR LAYOUT ใหม่เพื่อเปลี่ยน" : "สแกน QR LAYOUT (ตำแหน่งจัดเก็บ) ก่อนสแกนป้ายลูกค้า"}
              >
                <span className="sc-layout-ic" aria-hidden>
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                    <circle cx="12" cy="9.5" r="2.5" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1 truncate">{layout || "สแกน QR LAYOUT"}</span>
                {layout && (
                  <button type="button" className="sc-layout-x" aria-label="ล้างตำแหน่ง" onClick={() => (setLayout(""), focusScan())}>
                    ×
                  </button>
                )}
              </div>
            </div>
          )}
          <div className={`sm:col-span-2 ${STOCK_SPAN[extras]}`}>
            <label className="sc-label">STOCK</label>
            <button
              onClick={() => (ctx.scope.canChange ? setShowScope(true) : notAssigned ? setLocked(ctx.contacts) : null)}
              title={notAssigned && !ctx.scope.canChange ? "ยังไม่ได้กำหนดคลังสแกน กรุณาติดต่อ Admin" : notAssigned ? "กดเพื่อเลือกคลังที่จะสแกน" : ctx.scope.assignMode && !ctx.scope.canChange ? "Stocks are set by the Admin (User Management)" : "Choose the stocks to scan"}
              className={`sc-stock ${notAssigned ? "is-off" : ""} ${ctx.scope.canChange || notAssigned ? "is-click" : ""}`}
            >
              <span className="sc-stock-ic">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 9.5 12 4l9 5.5V20H3z" />
                  <path d="M7 20v-6h10v6M7 17h10" />
                </svg>
              </span>
              <span className="flex min-w-0 flex-1 flex-col items-start">
                <span className="max-w-full truncate text-base font-extrabold">{ctx.scope.text}</span>
                {ctx.scope.subText && <span className="max-w-full truncate text-[11px] font-semibold opacity-75">{ctx.scope.subText}</span>}
              </span>
              {(ctx.scope.canChange || notAssigned) && (
                <svg viewBox="0 0 24 24" className="sc-stock-chev size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m9 6 6 6-6 6" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* รายการล่าสุด (สแกนใหม่ = การ์ดเด้ง + แสงวาบ) */}
      <section key={last?.time ?? "none"} className={`sc-card sc-last grid grid-cols-1 gap-4 p-4 sm:grid-cols-[150px_1fr] md:grid-cols-[180px_1fr_220px] ${last ? "has-scan" : ""}`}>
        <div className="sc-photo grid aspect-square place-items-center overflow-hidden rounded-2xl max-sm:mx-auto max-sm:w-40">
          {last?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={last.imageUrl} alt="" className="h-full w-full object-contain p-2" onError={(e) => (e.currentTarget.style.display = "none")} />
          ) : (
            <svg viewBox="0 0 24 24" className="size-12 text-[#cfcbe0]" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 15-5-5L5 21" />
            </svg>
          )}
        </div>
        <div className="min-w-0 self-center">
          <div className="sc-label">{codeHeader}</div>
          <div className="break-all text-2xl font-extrabold text-primary md:text-4xl">{last?.code || "-"}</div>
          <div className="sc-label mt-3">PART DESCRIPTION</div>
          <div className="text-base font-bold text-ink md:text-lg">{last?.partName || "-"}</div>
          {last && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {last.stockCode && <span className="sc-tag">🏬 {last.stockCode}</span>}
              {last.layout && <span className="sc-layout-tag">📍 {last.layout}</span>}
              <StatusPill status={last.status} deduct={last.isDeductOut} />
              <span className="text-[11px] font-bold text-ink-soft">{fmtDate(last.time, "th-TH", undefined, "time")}</span>
            </div>
          )}
        </div>
        <div className="sc-qty flex flex-col items-center justify-center rounded-2xl p-3 sm:col-span-2 md:col-span-1">
          <div className="sc-label !mb-0">{modes.out ? "QTY OUT" : "QTY IN"}</div>
          <div className="sc-qty-num text-5xl font-extrabold tabular-nums md:text-6xl">{last ? qtyText(last.qty) : "0"}</div>
        </div>
      </section>

      {/* ตารางวันนี้ + สรุป */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={`sc-card sc-in overflow-hidden ${modes.test ? "is-test" : ""}`} style={{ animationDelay: "80ms" }}>
          <div className="sc-tbl-head flex items-center justify-between gap-2 px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
              <span className="sc-tbl-ic">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8" />
                </svg>
              </span>
              {modes.test ? "TEST SCAN RESULT (NOT SAVED)" : move ? "MOVE LOCATION RESULT" : "DAILY SCAN ( IN / OUT )"}
            </h3>
            <span className="sc-count">{(modes.test || move ? testRows : rows).length.toLocaleString()} รายการ</span>
          </div>
          <div className="max-h-[min(520px,60dvh)] overflow-auto">
            <table className="data-table t-center w-full">
              <thead className="sticky top-0 z-[1]">
                <tr>
                  {layoutOn && <th>LAYOUT</th>}
                  <th>{codeHeader}</th>
                  <th>QTY</th>
                  <th>STATUS</th>
                  <th>DATETIME</th>
                </tr>
              </thead>
              <tbody>
                {(modes.test || move ? testRows : rows).map((r, i) => (
                  <tr key={`${r.time}-${r.code}-${i}`} className="sc-row">
                    {layoutOn && <td className="whitespace-nowrap">{r.layout ? <span className="sc-layout-tag">📍 {r.layout}</span> : <span className="text-ink-soft">-</span>}</td>}
                    <td>
                      <div className="break-all font-extrabold text-primary">{r.code}</div>
                      {multi && <div className="text-[11px] font-bold text-accent">{r.stockCode}</div>}
                      <div className="text-[11px] font-medium text-ink-soft">{r.partName}</div>
                    </td>
                    <td className="text-right text-base font-extrabold tabular-nums">{qtyText(r.qty)}</td>
                    <td>
                      <StatusPill status={r.status} deduct={r.isDeductOut} />
                    </td>
                    <td className="whitespace-nowrap text-xs font-bold text-ink-soft">{fmtDate(r.time, "th-TH", undefined, "time")}</td>
                  </tr>
                ))}
                {(modes.test || move ? testRows : rows).length === 0 && (
                  <tr>
                    <td colSpan={layoutOn ? 5 : 4}>
                      <EmptyRow />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sc-card sc-in overflow-hidden" style={{ animationDelay: "140ms" }}>
          <div className="sc-tbl-head flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
              <span className="sc-tbl-ic">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                </svg>
              </span>
              Daily Stock Movement Summary
            </h3>
            {multi && scopeStocks.length > 1 && (
              <CategoryPicker
                label="STOCK"
                allLabel="ALL STOCKS"
                options={scopeStocks.map((s) => s.code)}
                value={scopeStocks.find((s) => s.stkId === summaryStk)?.code ?? ""}
                onChange={(code) => setSummaryStk(scopeStocks.find((s) => s.code === code)?.stkId ?? null)}
              />
            )}
            <CategoryPicker label="TYPE" allLabel="ALL" options={SUM_TYPES} value={summaryType} onChange={setSummaryType} />
          </div>
          <div className="max-h-[min(520px,60dvh)] overflow-auto">
            <table className="data-table t-center w-full">
              <thead className="sticky top-0 z-[1]">
                <tr>
                  <th>{summaryStk != null ? ctx.stocks.find((s) => s.stkId === summaryStk)?.codeHeader : codeHeader}</th>
                  <th>IN (FREQ.)</th>
                  <th>OUT (FREQ.)</th>
                  <th>IN (QTY)</th>
                  <th>OUT (QTY)</th>
                  <th>INVENTORY BALANCE</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={`${s.stkId}-${s.partId}-${s.partCode}`}>
                    <td>
                      <div className="break-all font-extrabold text-primary">{s.code}</div>
                      {multi && <div className="text-[11px] font-bold text-accent">{s.stockCode}</div>}
                    </td>
                    <td className="text-right tabular-nums">{s.inCount}</td>
                    <td className="text-right tabular-nums">{s.outCount}</td>
                    <td className="text-right font-extrabold tabular-nums text-success">{qtyText(s.totalInQty)}</td>
                    <td className="text-right font-extrabold tabular-nums text-danger">{qtyText(s.totalOutQty)}</td>
                    <td className="text-right text-base font-extrabold tabular-nums text-primary">{qtyText(s.finalStock)}</td>
                  </tr>
                ))}
                {summary.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <EmptyRow />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 🏬 เลือกคลังตอนสินค้าอยู่หลายคลัง (StockPickerWindow.ShowChoose) */}
      <Modal open={!!choose} title={choose?.result.title ?? ""} onClose={() => (setChoose(null), focusScan())}>
        <p className="mb-4 whitespace-pre-line text-sm font-semibold">{choose?.result.message}</p>
        <div className="grid gap-2">
          {choose?.result.candidates?.map((c) => (
            <button
              key={c.stkId}
              className="flex items-center justify-between rounded-xl border-2 border-line p-4 text-left hover:border-accent hover:bg-surface-2"
              onClick={() => {
                const p = { ...choose.pending, chosenStockId: c.stkId };
                setChoose(null);
                send(p);
              }}
            >
              <span className="text-lg font-extrabold text-primary">{c.code}</span>
              <span className="text-sm text-ink-soft">{c.name}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* RETURN method (asked each time RETURN is pressed; the remembered choice is pre-selected) */}
      <Modal open={pickRet} title="RETURN" onClose={() => (setPickRet(false), focusScan())} footer={<button className="btn-ghost" onClick={() => (setPickRet(false), focusScan())}>CANCEL</button>}>
        <p className="mb-3 text-sm font-semibold">เลือกวิธีรับคืน</p>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="RETURN METHOD">
          {QTY_CARDS.filter((c) => isOuts || c.code === "PACK" || c.code === "TYPE").map((c, i) => (
            <ChoiceCard key={c.code} color={c.color} icon={<span aria-hidden>{c.icon}</span>} title={c.title} detail={c.detail} on={retMode === c.code} delay={i} onClick={() => chooseReturn(c.code)} />
          ))}
        </div>
      </Modal>

      <ReadyOutModal key={readyKey} open={pickReady} pick={readyPref} dests={ctx.readyDests} onClose={() => (setPickReady(false), focusScan())} onConfirm={confirmReady} />

      {/* 🔢 กรอกจำนวน (เศษ / คืนเหล็ก) */}
      <Modal
        open={!!qtyAsk}
        title={qtyAsk?.result.title ?? ""}
        onClose={() => (setQtyAsk(null), focusScan())}
        footer={
          <>
            <button className="btn-ghost" onClick={() => (setQtyAsk(null), focusScan())}>
              CANCEL
            </button>
            <button className="btn bg-success" form="qty-form">
              CONFIRM
            </button>
          </>
        }
      >
        <form
          id="qty-form"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Number(qtyValue);
            if (!Number.isFinite(v) || v <= 0) return toast.show("WARNING", "กรุณากรอกจำนวนที่มากกว่า 0", "warn");
            if (qtyBox && !Number.isInteger(v)) return toast.show("WARNING", "กรอกจำนวนกล่องเป็นเลขจำนวนเต็ม", "warn");
            if (!(qtyBox || qtyAsk!.result.qtyDecimal) && !Number.isInteger(v)) return toast.show("WARNING", "คลังนี้กรอกได้เฉพาะจำนวนเต็ม", "warn");
            const p = { ...qtyAsk!.pending, enteredQty: v };
            setQtyAsk(null);
            send(p);
          }}
        >
          <p className="mb-4 whitespace-pre-line text-sm font-semibold">{qtyAsk?.result.message}</p>
            <input
              autoFocus
              className="field !h-14 !text-center !text-2xl"
              inputMode={qtyBox ? "numeric" : "decimal"}
              aria-label={qtyBox ? "BOXES" : "QTY"}
              value={qtyValue}
              onChange={(e) => setQtyValue(e.target.value.replace(qtyBox ? /[^0-9]/g : /[^0-9.]/g, ""))}
            />
          {qtyBox && (
            <p className="mt-2 text-center text-sm font-semibold text-ink-soft">
              {qtyAsk?.result.packSize && Number(qtyValue) > 0 ? `= ${qtyText(Number(qtyValue))} × ${qtyText(qtyAsk.result.packSize)} = ${qtyText(Number(qtyValue) * qtyAsk.result.packSize)} pcs` : "กรอกจำนวนกล่อง (เลขจำนวนเต็ม)"}
            </p>
          )}
        </form>
      </Modal>

      {/* ⛔ ยังไม่ได้กำหนดคลังสแกน */}
      <Modal open={locked !== null} title="NO SCAN STOCK" onClose={() => setLocked(null)}>
        <p className="whitespace-pre-line text-sm font-semibold">{locked || "ยังไม่ได้กำหนดคลังสแกน กรุณาติดต่อ Admin"}</p>
      </Modal>

      {showScope && (
        <ScopeModal
          ctx={ctx}
          onClose={() => (setShowScope(false), focusScan())}
          onSaved={async (serialized) => {
            try {
              localStorage.setItem(SCOPE_KEY, serialized);
            } catch {}
            setShowScope(false);
            await loadContext();
            sigRef.current = null;
            await loadToday(false);
            focusScan();
          }}
        />
      )}
      {showDisplay && (
        <DisplayModal
          onClose={() => (setShowDisplay(false), focusScan())}
          onSaved={async () => {
            setShowDisplay(false);
            await loadContext();
            sigRef.current = null;
            await loadToday(false);
            focusScan();
          }}
        />
      )}
      {showHistory && <HistoryModal initialStkId={scopeStocks.length === 1 ? scopeStocks[0].stkId : undefined} onClose={() => (setShowHistory(false), focusScan())} />}
      {deductView && (
        <DeductModal
          deducted={deductView === "deducted"}
          onClose={() => (setDeductView(null), focusScan())}
          onChanged={() => {
            loadContext().catch(() => {});
            sigRef.current = null;
            loadToday(false).catch(() => {});
          }}
        />
      )}
      {showAdjust && (
        <AdjustModal
          onClose={() => (setShowAdjust(false), focusScan())}
          onChanged={() => {
            sigRef.current = null;
            loadToday(false).catch(() => {});
          }}
        />
      )}
    </div>
  );
}

// ช่อง STOCK กินที่ที่เหลือของแถว (ช่องสแกน 5 / 4 + ช่องละ 2)
const STOCK_SPAN = ["lg:col-span-7", "lg:col-span-5", "lg:col-span-3", "lg:col-span-2"];

type Ic = "out" | "return" | "remainder" | "test" | "history" | "display" | "deducted" | "not" | "adjust";
const ICON: Record<Ic, React.ReactNode> = {
  out: <path d="M12 15V3m0 0L7 8m5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />,
  return: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />,
  remainder: <path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18" />,
  test: <path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10" />,
  history: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />,
  display: <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01" />,
  deducted: <path d="M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3" />,
  not: <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" />,
  adjust: <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />,
};
function Svg({ icon, className = "size-4" }: { icon: Ic; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON[icon]}
    </svg>
  );
}

// ปุ่มโหมด (SCAN OUT / RETURN / REMAINDER / TEST): ปิด = ขอบสี · เปิด = พื้นสีเต็ม + แสง + จุดกะพริบ
export function ModeBtn({ color, on, icon, children, ...rest }: { color: string; on: boolean; icon: Ic; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`sc-mode ${on ? "is-on" : ""}`} style={{ "--c": color } as React.CSSProperties} aria-pressed={on} {...rest}>
      <Svg icon={icon} />
      {children}
      {on && <span className="sc-dot" />}
    </button>
  );
}

// ปุ่มเครื่องมือ (HISTORY / DISPLAY / DEDUCTED / NOT DEDUCTED / ADJUST): ปุ่มขาว ไอคอนสี · count = ป้ายจำนวน (alert = กะพริบเตือน)
export function ToolBtn({ color, icon, count, alert, children, ...rest }: { color: string; icon: Ic; count?: number; alert?: boolean; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="sc-tool" style={{ "--c": color } as React.CSSProperties} {...rest}>
      <span className="sc-tool-ic">
        <Svg icon={icon} />
      </span>
      {children}
      {count !== undefined && <span className={`sc-badge ${alert ? "is-alert" : ""}`}>{count.toLocaleString()}</span>}
    </button>
  );
}

function EmptyRow() {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-ink-soft">
      <svg viewBox="0 0 24 24" className="size-9 text-[#d4d0e2]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8" />
      </svg>
      <span className="text-sm font-bold">ยังไม่มีรายการ</span>
    </div>
  );
}

function Banner({ color, icon, children }: { color: string; icon: Ic; children: React.ReactNode }) {
  return (
    <div className="sc-banner" style={{ "--c": color } as React.CSSProperties}>
      <span className="sc-banner-ic">
        <Svg icon={icon} />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      <span className="sc-dot" />
    </div>
  );
}
