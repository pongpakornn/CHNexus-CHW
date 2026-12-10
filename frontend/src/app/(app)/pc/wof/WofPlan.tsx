"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Empty, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { DeliveryFile } from "./DeliveryFile";
import { WofBack } from "./WofBack";
import { WoGroup, WofTile, SignTile, type WoActs } from "./WoGroup";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { MonthField } from "@/components/forms/MonthField";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { api, deviceName, download, upload } from "@/lib/api";
import { ImportReview } from "@/components/import/ImportReview";
import type { ImportPreview } from "@/components/import/types";
import { sameData, useLive } from "@/lib/live";
import { useDebounced } from "@/lib/useDebounced";
import { thisMonth } from "@/lib/pp";
import { PAGE_SIZE, PROD_SOURCES, daysIn, initials, parseQty, type PcDetail, type PcItem, type PcMeta, type PcPart, type PcUser } from "@/lib/pcwof";
import "./wof.css";

// 🗂 PC › WORK ORDER FOLLOW › แผน : ตารางแบบ WORKLOAD (ชิ้นงาน x แถว Excel x วัน) · 6 ชิ้นงาน / หน้า · เปลี่ยนเดือน = ชิ้นงานเดิม ตัวเลขของเดือนนั้น
//   หนึ่งเดือนมีได้หลาย W/O NO. (กลุ่มละหนึ่งตาราง + ลายเซ็นของตัวเอง) · กรอกได้เมื่อเป็น OWNER / EDITOR และ W/O นั้น DRAFT / REJECTED
//   บันทึกอัตโนมัติ · ↑ ↓ Enter = ช่องล่าง / บน · ← → ที่ขอบข้อความ = ช่องซ้าย / ขวา
type Save = "idle" | "saving" | "saved" | "error";
type Pend = { seq: number; itemId: number; rowKey: string; day: number; qty: number | null };

export default function WofPlan({ id }: { id: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const dlg = useDialogs();
  const [month, setMonthState] = useState(() => params.get("month") || thisMonth());
  const [meta, setMeta] = useState<PcMeta | null>(null);
  const [d, setD] = useState<PcDetail | null>(null);
  const [gone, setGone] = useState(false);
  const [busyMonth, setBusyMonth] = useState(false);
  const [save, setSave] = useState<Save>("idle");
  const [partModal, setPartModal] = useState(false);
  const [mgr, setMgr] = useState(false);
  const [page, setPage] = useState(0);
  const [vw, setVw] = useState(1280); // viewport width: < 1024 shows the DAY RANGE chips, < 768 defaults to one week
  const [pick, setPick] = useState<number | "all" | null>(null);
  const [zoom, setZoom] = useState<string | null>(null); // part image lightbox
  const pend = useRef(new Map<string, Pend>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushing = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const monthRef = useRef(month);
  const last = useRef("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const importSeq = useRef(1);
  const scrolled = useRef("");
  const autoAdd = useRef(false);
  const deepDone = useRef(false);
  const dRef = useRef<PcDetail | null>(null);
  const live = useRef<WoActs | null>(null); // latest handlers for the memoised groups
  const [excelPv, setExcelPv] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [dfSeq, setDfSeq] = useState<number | null>(null); // DELIVERY FILE target W/O
  const [addWo, setAddWo] = useState(false);
  const [tgtSeq, setTgtSeq] = useState<number | null>(null); // W/O the header EXCEL + SEND FOR SIGN act on
  const [newSeq, setNewSeq] = useState<number | null>(null); // freshly added W/O (enter animation)
  const [autoOn, setAutoOn] = useState<boolean | null>(null); // per-user AUTO switch (null = loading)

  const load = useCallback(
    async (quiet = false) => {
      try {
        const r = await api<PcDetail>(`/pcwof/plans/${id}`, { query: { month: monthRef.current } });
        if (quiet && (pend.current.size > 0 || flushing.current || sameData(last, r))) return; // never overwrite what is being typed
        last.current = JSON.stringify(r);
        setD(r);
      } catch (e) {
        if (!quiet) {
          toast.show("ERROR", (e as Error).message, "error");
          setGone(true);
        }
      } finally {
        setBusyMonth(false);
      }
    },
    [id, toast],
  );
  useEffect(() => {
    api<PcMeta>("/pcwof/meta")
      .then(setMeta)
      .catch((e) => toast.show("ERROR", (e as Error).message, "error"));
  }, [toast]);
  useEffect(() => {
    if (!meta?.ready) return;
    api<{ auto: boolean }>("/pcwof/auto")
      .then((r) => setAutoOn(!!r.auto))
      .catch(() => setAutoOn(false));
  }, [meta?.ready]);
  const [srcBusy, setSrcBusy] = useState(false);
  async function changeSource(v: string) {
    setSrcBusy(true);
    try {
      await api(`/pcwof/plans/${id}`, { method: "PUT", body: { prodSource: v } });
      toast.show("Saved", "บันทึกแล้ว", "ok");
      await load();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setSrcBusy(false);
    }
  }
  async function toggleAuto(v: boolean) {
    if (!(await settle())) return toast.show("WARNING", "ยังบันทึกข้อมูลไม่สำเร็จ · ลองใหม่อีกครั้ง", "warn");
    setAutoOn(v);
    try {
      await api("/pcwof/auto", { method: "PUT", body: { auto: v } });
      await load();
    } catch (e) {
      setAutoOn(!v);
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  useEffect(() => {
    if (!meta?.ready) return;
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [meta?.ready, load, month]);
  useLive(["pcwof"], () => (meta?.ready ? load(true) : undefined));

  const flush = useCallback(async () => {
    if (flushing.current || pend.current.size === 0) return;
    flushing.current = true;
    const batch = [...pend.current.entries()].slice(0, 2000); // backend max 2000 cells per request
    batch.forEach(([k]) => pend.current.delete(k));
    setSave("saving");
    try {
      const bySeq = new Map<number, Pend[]>();
      batch.forEach(([, p]) => bySeq.set(p.seq, [...(bySeq.get(p.seq) ?? []), p]));
      for (const [seq, cells] of bySeq) await api(`/pcwof/plans/${id}/cells`, { method: "PUT", body: { month: monthRef.current, seq, cells: cells.map((c) => ({ itemId: c.itemId, rowKey: c.rowKey, day: c.day, qty: c.qty })) } });
      setSave(pend.current.size ? "saving" : "saved");
    } catch (e) {
      batch.forEach(([k, p]) => !pend.current.has(k) && pend.current.set(k, p)); // keep for retry (re-sending saved cells is harmless)
      setSave("error");
      toast.show("ERROR", "บันทึกไม่สำเร็จ: " + (e as Error).message, "error");
    } finally {
      flushing.current = false;
      if (pend.current.size && !timer.current) timer.current = setTimeout(() => ((timer.current = undefined), void flushRef.current()), 3000);
    }
  }, [id, toast]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);
  // leaving the page with unsaved edits: warn; unmount sends what is still queued with keepalive
  useEffect(() => {
    const q = pend.current; // stable Map for the whole component life
    const h = (e: BeforeUnloadEvent) => q.size > 0 && e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => {
      window.removeEventListener("beforeunload", h);
      clearTimeout(timer.current);
      const left = [...q.values()].slice(0, 2000);
      q.clear();
      const seqs = [...new Set(left.map((c) => c.seq))];
      for (const seq of seqs) {
        const cells = left.filter((c) => c.seq === seq).map((c) => ({ itemId: c.itemId, rowKey: c.rowKey, day: c.day, qty: c.qty }));
        void fetch(`/api/pcwof/plans/${id}/cells`, { method: "PUT", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Client-Device": deviceName() }, body: JSON.stringify({ month: monthRef.current, seq, cells }) }).catch(() => {});
      }
    };
  }, [id]);

  // wait until queued / in-flight cell saves are done so a reload / month switch never loses or reverts typed values
  async function settle() {
    for (let i = 0; i < 20 && (pend.current.size > 0 || flushing.current); i++) {
      if (flushing.current) await new Promise((r) => setTimeout(r, 150));
      else await flushRef.current();
    }
    return pend.current.size === 0 && !flushing.current;
  }
  async function changeMonth(m: string) {
    if (m === month) return;
    if (!(await settle())) return toast.show("WARNING", "ยังบันทึกข้อมูลเดือนนี้ไม่สำเร็จ · ลองใหม่อีกครั้งก่อนเปลี่ยนเดือน", "warn");
    monthRef.current = m;
    setBusyMonth(true);
    setMonthState(m);
    router.replace(`?month=${m}`, { scroll: false });
  }

  const plan = d?.plan;
  const wos = useMemo(() => d?.wos ?? [], [d]);
  const isOwner = !!plan && !!meta && plan.owner.userId.toLowerCase() === meta.me.userId.toLowerCase();
  const items = useMemo(() => d?.items ?? [], [d]);
  const autoRows = useMemo(() => d?.autoRows ?? [], [d]);
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pg = Math.min(page, pages - 1);
  const shown = useMemo(() => items.slice(pg * PAGE_SIZE, pg * PAGE_SIZE + PAGE_SIZE), [items, pg]);
  const anyEdit = wos.some((w) => w.canEdit);
  const canAddWo = isOwner || !!d?.canEdit || !!d?.canEditItems || anyEdit; // server re-checks (plan editor)

  useEffect(() => {
    const f = () => setVw(window.innerWidth);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const total = daysIn(month);
  const weeks = Math.ceil(total / 7);
  const today = new Date().getDate();
  const auto: number | "all" = vw >= 768 ? "all" : month === thisMonth() ? Math.min(Math.floor((today - 1) / 7), weeks - 1) : 0;
  const range = vw >= 1024 ? "all" : pick !== null && (pick === "all" || pick < weeks) ? pick : auto;
  // TOTAL / ST. always use every day (rowTotal reads the cells), only the rendered columns are limited
  const days = useMemo(() => Array.from({ length: total }, (_, i) => i + 1).filter((n) => range === "all" || Math.floor((n - 1) / 7) === range), [total, range]);
  // open: today's column centred (current month) · other months start at day 1 (every W/O table)
  const hasGrid = items.length > 0;
  const seqKey = wos.map((w) => w.seq).join(",");
  useEffect(() => {
    const root = wrapRef.current;
    if (!root || !hasGrid) return;
    const key = `${id}|${month}|${range}|${seqKey}`;
    if (scrolled.current === key) return;
    scrolled.current = key;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.querySelectorAll<HTMLElement>(".wof-wrap").forEach((w) => {
      const th = month === thisMonth() ? w.querySelector<HTMLElement>(`th[data-day="${today}"]`) : null;
      const left = th ? th.offsetLeft - w.clientWidth / 2 + th.offsetWidth / 2 : 0;
      w.scrollTo({ left: Math.max(0, left), behavior: smooth ? "smooth" : "auto" });
    });
  }, [hasGrid, id, month, range, today, seqKey]);
  // deep link ?seq=n (chat card / bell / toast) -> scroll to that W/O once
  useEffect(() => {
    const n = Number(params.get("seq"));
    if (deepDone.current || !d || !n || n < 2 || !d.wos.some((w) => w.seq === n)) return;
    deepDone.current = true;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => document.getElementById(`wof-wo-${n}`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }), 120);
  }, [d, params]);
  // freshly registered plan (no parts yet) opens straight into ADD PART once
  const canAddNow = !!d?.canEditItems;
  useEffect(() => {
    if (d && !autoAdd.current && d.items.length === 0 && canAddNow) {
      autoAdd.current = true;
      setPartModal(true);
    }
  }, [d, canAddNow]);
  useEffect(() => {
    dRef.current = d;
  }, [d]);

  function setCell(seq: number, item: PcItem, rowKey: string, day: number, raw: string) {
    const qty = parseQty(raw);
    if (qty === undefined) return toast.show("WARNING", "กรอกเป็นตัวเลข 0 ขึ้นไปเท่านั้น", "warn");
    const cur = dRef.current?.wos.find((w) => w.seq === seq)?.cells[item.itemId]?.[rowKey]?.[day] ?? null;
    if (cur === qty) return;
    setD(
      (p) =>
        p && {
          ...p,
          wos: p.wos.map((w) => {
            if (w.seq !== seq) return w;
            const ic = { ...(w.cells[item.itemId] ?? {}) };
            const row = { ...(ic[rowKey] ?? {}) };
            if (qty === null) delete row[day];
            else row[day] = qty;
            ic[rowKey] = row;
            let manual = w.manual;
            if (rowKey === "ST") {
              // typed Stock = manual (corner dot); cleared = back to AUTO
              const ms = new Set(w.manual?.[item.itemId]?.ST ?? []);
              if (qty === null) ms.delete(day);
              else ms.add(day);
              manual = { ...w.manual, [item.itemId]: { ...(w.manual?.[item.itemId] ?? {}), ST: [...ms] } };
            }
            return { ...w, cells: { ...w.cells, [item.itemId]: ic }, manual };
          }),
        },
    );
    pend.current.set(`${seq}|${item.itemId}|${rowKey}|${day}`, { seq, itemId: item.itemId, rowKey, day, qty });
    setSave("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => ((timer.current = undefined), void flushRef.current()), 800);
  }

  async function mut(fn: () => Promise<unknown>) {
    try {
      await fn();
      if (await settle()) await load();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  const setLocal = (it: PcItem, p: Partial<PcItem>) => setD((s) => s && { ...s, items: s.items.map((x) => (x.itemId === it.itemId ? { ...x, ...p } : x)) });
  const patchItem = (it: PcItem, p: Partial<Pick<PcItem, "remark">>) => {
    const n = { ...it, ...p };
    setLocal(it, p);
    return mut(() => api(`/pcwof/items/${it.itemId}`, { method: "PUT", body: { remark: n.remark, month } }));
  };
  async function move(i: number, dir: -1 | 1) {
    const ids = items.map((x) => x.itemId);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    await mut(() => api(`/pcwof/plans/${id}/items/order`, { method: "POST", body: { ids, month } }));
  }
  async function delItem(it: PcItem) {
    if (await dlg.confirm({ title: "ลบชิ้นงาน", message: `ลบ ${it.partNo || it.partName} ออกจากแผน? (ลบตั้งแต่เดือนนี้เป็นต้นไป · เดือนก่อนหน้ายังเก็บเป็นประวัติ · ชิ้นงานอื่นเลื่อนขึ้น)`, ok: "DELETE", danger: true })) await mut(() => api(`/pcwof/items/${it.itemId}`, { method: "DELETE", query: { month } }));
  }
  async function delPlan() {
    if (!(await dlg.confirm({ title: "ลบแผน", message: "ลบแผนนี้ทั้งแผน? ข้อมูลทุกชิ้นงานทุกเดือนจะหายและกู้คืนไม่ได้", ok: "DELETE", danger: true }))) return;
    try {
      await api(`/pcwof/plans/${id}`, { method: "DELETE" });
      router.replace(`/pc/wof?month=${month}`);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  async function renameWo(seq: number, workOrderNo: string) {
    await mut(() => api(`/pcwof/plans/${id}/month`, { method: "PUT", body: { month, workOrderNo, seq } }));
  }
  async function delWo(seq: number) {
    const w = dRef.current?.wos.find((x) => x.seq === seq);
    if (!(await dlg.confirm({ title: "ลบ W/O", message: `ลบ W/O #${seq}${w?.workOrderNo ? ` (${w.workOrderNo})` : ""}? ตัวเลขทุกช่องของ W/O นี้จะหายและกู้คืนไม่ได้`, ok: "DELETE", danger: true }))) return;
    if (!(await settle())) return toast.show("WARNING", "ยังบันทึกข้อมูลไม่สำเร็จ · ลองใหม่อีกครั้ง", "warn");
    await mut(() => api(`/pcwof/plans/${id}/wos/${seq}`, { method: "DELETE", query: { month } }));
  }
  async function createWo(workOrderNo: string) {
    if (!(await settle())) throw new Error("ยังบันทึกข้อมูลไม่สำเร็จ · ลองใหม่อีกครั้ง");
    const r = await api<{ seq: number }>(`/pcwof/plans/${id}/wos`, { method: "POST", body: { month, workOrderNo } });
    await load();
    setNewSeq(r.seq);
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => document.getElementById(`wof-wo-${r.seq}`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }), 150);
    setTimeout(() => setNewSeq((s) => (s === r.seq ? null : s)), 2500);
  }
  async function flow(seq: number, path: "send" | "approve" | "reject"): Promise<boolean> {
    if (!(await settle())) return toast.show("WARNING", "ยังบันทึกข้อมูลไม่สำเร็จ · ลองใหม่อีกครั้ง", "warn"), false;
    let remark = "";
    if (path === "send" && !(await dlg.confirm({ title: "SEND FOR SIGN", message: `ส่ง W/O #${seq} เพื่อลงลายเซ็น? หลังส่งจะแก้ไขตัวเลขไม่ได้จนกว่าจะถูกส่งกลับ`, ok: "SEND" }))) return false;
    if (path !== "send") {
      const r = await dlg.prompt({ title: path === "approve" ? "APPROVE" : "REJECT", message: path === "approve" ? "หมายเหตุ (ไม่บังคับ)" : "ระบุเหตุผลที่ส่งกลับ", multiline: true, ...(path === "reject" ? { required: "กรุณาระบุเหตุผล" } : {}) });
      if (r === null) return false;
      remark = r;
    }
    try {
      await api(`/pcwof/plans/${id}/${path}`, { method: "POST", body: { month, seq, remark } });
      toast.show("OK", path === "send" ? "ส่งลายเซ็นแล้ว" : path === "approve" ? "อนุมัติแล้ว" : "ส่งกลับแล้ว", "ok");
      await load();
      return true;
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      return false;
    }
  }

  // stable handlers for the memoised W/O groups (always call the latest closures)
  useEffect(() => {
    live.current = {
      cell: setCell,
      rename: (s, v) => void renameWo(s, v),
      flow: (s, p) => void flow(s, p),
      del: (s) => void delWo(s),
      template: (s) => void download(`/pcwof/plans/${id}/template`, { month, seq: s }).catch((e) => toast.show("ERROR", "สร้าง Template ไม่สำเร็จ\n" + (e as Error).message, "error")),
      importFile: (s) => ((importSeq.current = s), fileRef.current?.click()),
      delivery: (s) => setDfSeq(s),
      patchItem: (it, p) => void patchItem(it, p),
      move: (i, dir) => void move(i, dir),
      delItem: (it) => void delItem(it),
      zoom: (u) => void setZoom(u),
      warn: (m) => toast.show("WARNING", m, "warn"),
    };
  });
  const act = useMemo<WoActs>(() => {
    const g =
      <K extends keyof WoActs>(k: K) =>
      (...a: Parameters<WoActs[K]>) =>
        // eslint-disable-next-line react-hooks/refs -- only read when a handler fires, never during render
        (live.current![k] as (...x: unknown[]) => unknown)(...a);
    return { cell: g("cell"), rename: g("rename"), flow: g("flow"), del: g("del"), template: g("template"), importFile: g("importFile"), delivery: g("delivery"), patchItem: g("patchItem"), move: g("move"), delItem: g("delItem"), zoom: g("zoom"), warn: g("warn") } as WoActs;
  }, []);

  if (meta && !meta.ready)
    return (
      <PageBody>
        <div className="mr-off">รอติดตั้งฐานข้อมูล</div>
      </PageBody>
    );
  if (gone)
    return (
      <PageBody>
        <Empty>ไม่พบแผน หรือไม่มีสิทธิ์เข้าถึง</Empty>
        <WofBack href="/pc/wof" className="self-start" />
      </PageBody>
    );
  if (!d || !plan || !meta)
    return (
      <PageBody>
        <div className="grid gap-3" aria-busy>
          <div className="nx-skel h-16 rounded-2xl" />
          <div className="nx-skel h-28 rounded-2xl" />
          <div className="nx-skel h-72 rounded-2xl" />
        </div>
      </PageBody>
    );

  const me = meta.me.userId.toLowerCase();
  const editWos = wos.filter((w) => w.canEdit);
  const tgt = editWos.find((w) => w.seq === tgtSeq) ?? editWos[0];

  return (
    <PageBody className="wof-page">
      <PageHeader
        icon="/icons/ForecastOrder.png"
        title={`${plan.customerName || plan.customerCode} · ${plan.customerCode}`}
        subtitle={`${month} · ${plan.items} PARTS · ${wos.length} W/O`}
        actions={
          <>
            <span className={`wof-save is-${save}`} role="status">
              {save === "saving" ? "กำลังบันทึก…" : save === "saved" ? "บันทึกแล้ว" : save === "error" ? "บันทึกไม่สำเร็จ (ลองใหม่อัตโนมัติ)" : anyEdit ? "แก้ไขได้" : "ดูอย่างเดียว"}
            </span>
            <WofBack href={`/pc/wof?month=${month}&owner=${encodeURIComponent(plan.owner.userId)}`} className="wof-np" />
            {editWos.length > 1 && (
              <div className="wof-tgt wof-np">
                <small>W/O</small>
                <Select value={String(tgt?.seq ?? "")} onChange={(v) => setTgtSeq(Number(v))} ariaLabel="W/O ที่ EXCEL และ SEND FOR SIGN ใช้งาน" options={editWos.map((w) => ({ value: String(w.seq), label: `#${w.seq}${w.workOrderNo ? ` · ${w.workOrderNo}` : ""}` }))} />
              </div>
            )}
            <div className="wof-np">
              <ActionMenu
                actions={[
                  { key: "print", title: "EXPORT/PRINT", detail: "พิมพ์ / บันทึกเป็น PDF ตารางแผนเดือนนี้ (ทุก W/O)", color: "#16a34a", icon: "export", onClick: () => window.print() },
                  ...(tgt
                    ? [
                        { key: "file", title: "📂 DELIVERY FILE", detail: `เลือกไฟล์ DELIVERY SCHEDULE ของฝ่ายขาย กรองลูกค้า (ชีท) / Part แล้ว IMPORT ยอดแถว PLAN ลงช่อง Delivery ของ W/O #${tgt.seq}`, color: "#2563eb", icon: "import" as const, onClick: () => act.delivery(tgt.seq) },
                        { key: "template", title: "TEMPLATE EXCEL", detail: `ดาวน์โหลด Template Excel ของ W/O #${tgt.seq} (ชิ้นงาน x วัน) กรอกแล้ว IMPORT กลับ`, color: "#7c3aed", icon: "template" as const, onClick: () => act.template(tgt.seq) },
                        { key: "import", title: importing ? "IMPORTING..." : "IMPORT EXCEL", detail: `นำเข้าตัวเลขจากไฟล์ Template เข้า W/O #${tgt.seq} ตรวจตัวอย่างก่อนยืนยัน`, color: "#0284c7", icon: "import" as const, busy: importing, onClick: () => act.importFile(tgt.seq) },
                      ]
                    : []),
                ]}
              />
            </div>
            {anyEdit && <input ref={fileRef} type="file" accept=".xlsx,.xlsm" className="hidden" onChange={onFile} />}
            {canAddWo && (
              <WofTile className="wof-np" tone="teal" caption={["W/O", "ADD NO."]} label="+ ADD W/O NO." onClick={() => setAddWo(true)}>
                <path d="M6 3.5h8l4 4V20.5H6zM14 3.5v4h4M12 11v6M9 14h6" />
              </WofTile>
            )}
            {d.canEditItems && (
              <WofTile className="wof-np" tone="purple" caption={["PART", "ADD"]} label="+ ADD PART" onClick={() => setPartModal(true)}>
                <path d="M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5 12 12l8-4.5M12 12v9M17.5 2v4M15.5 4h4" />
              </WofTile>
            )}
            {tgt && <SignTile className="wof-np" title={`SEND FOR SIGN · W/O #${tgt.seq}`} onSend={() => flow(tgt.seq, "send")} />}
          </>
        }
      />

      <section className="wof-info">
        <div className="wof-owner">
          <span className="wof-av" aria-hidden>
            {initials(plan.owner.name, plan.owner.userId)}
          </span>
          <span className="wof-owner-tx">
            <b>{plan.owner.name}</b>
            <small>OWNER{plan.owner.department ? ` · ${plan.owner.department}` : ""}</small>
          </span>
        </div>
        <div>
          <span>EDITORS</span>
          <b>{plan.editors.length ? plan.editors.map((e) => e.name).join(", ") : "-"}</b>
        </div>
        <div className="wof-np">
          <span>PROD SOURCE</span>
          {isOwner ? (
            <ComboBox value={plan.prodSource || "EDP"} onChange={(v) => v !== (plan.prodSource || "EDP") && void changeSource(v)} disabled={srcBusy} ariaLabel="PROD SOURCE" options={PROD_SOURCES} />
          ) : (
            <b>{PROD_SOURCES.find((s) => s.value === (plan.prodSource || "EDP"))?.label ?? plan.prodSource}</b>
          )}
        </div>
        <label className="wof-autosw wof-np" title={plan.prodSource === "NONE" ? "แผนนี้เลือกแหล่งยอดผลิตเป็น MANUAL · ไม่ดึงยอดผลิตจาก EDP (สวิตช์นี้ไม่มีผลกับยอดผลิต)" : "บันทึก ผลิตได้ Day/Night จาก EDP และ Stock จากการสแกนรับเข้า STORE-FG ให้อัตโนมัติ (เฉพาะ W/O แรก)"}>
          <input type="checkbox" checked={!!autoOn} disabled={autoOn === null} onChange={(e) => void toggleAuto(e.target.checked)} />
          <i aria-hidden />
          <span>AUTO</span>
          <small>{plan.prodSource === "NONE" ? "แหล่งยอดผลิต = MANUAL · ไม่ดึงยอดผลิตจาก EDP (กรอกเอง)" : "บันทึก ผลิตได้ Day/Night จาก EDP และ Stock จากสแกนรับเข้า STORE-FG ให้อัตโนมัติ (W/O แรก)"}</small>
        </label>
        <MonthField value={month} onChange={changeMonth} className="wof-np" />
        {isOwner && (
          <div className="wof-np wof-info-act">
            <button type="button" className="cta-btn is-sm is-purple" onClick={() => setMgr(true)}>
              EDITORS
            </button>
            <button type="button" className="cta-btn is-sm is-red" onClick={delPlan}>
              DELETE PLAN
            </button>
          </div>
        )}
      </section>

      {vw < 1024 && (
        <div className="wof-range wof-np" role="group" aria-label="DAY RANGE">
          {Array.from({ length: weeks }, (_, i) => (
            <button key={i} type="button" className={range === i ? "is-on" : ""} onClick={() => setPick(i)}>
              {i * 7 + 1}–{Math.min(i * 7 + 7, total)}
            </button>
          ))}
          <button type="button" className={range === "all" ? "is-on" : ""} onClick={() => setPick("all")}>
            ALL
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <Empty>ยังไม่มีชิ้นงานในแผน{d.canEditItems ? " · กด + ADD PART" : ""}</Empty>
      ) : (
        <>
          <div ref={wrapRef} className="wof-groups">
            {wos.map((w, i) => (
              <WoGroup key={w.seq} w={w} idx={i} items={items} shown={shown} pgStart={pg * PAGE_SIZE} days={days} month={month} today={today} autoRows={autoRows} autoOn={!!autoOn} partEdit={d.canEditItems} me={me} busy={busyMonth} isNew={newSeq === w.seq} act={act} />
            ))}
          </div>
          {pages > 1 && (
            <nav className="wof-pager wof-np" aria-label="PAGE">
              <button type="button" disabled={pg === 0} onClick={() => setPage(pg - 1)}>
                ‹
              </button>
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} type="button" className={i === pg ? "is-on" : ""} onClick={() => setPage(i)}>
                  {i + 1}
                </button>
              ))}
              <button type="button" disabled={pg === pages - 1} onClick={() => setPage(pg + 1)}>
                ›
              </button>
              <small>
                PARTS {pg * PAGE_SIZE + 1}–{Math.min(items.length, pg * PAGE_SIZE + PAGE_SIZE)} / {items.length}
              </small>
            </nav>
          )}
        </>
      )}

      {zoom && (
        <div className="wof-zoom" role="dialog" aria-modal="true" aria-label="รูปชิ้นงาน" onClick={() => setZoom(null)} onKeyDown={(e) => e.key === "Escape" && setZoom(null)} tabIndex={-1} ref={(el) => el?.focus()}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" />
        </div>
      )}
      {dfSeq !== null && <DeliveryFile planId={id} month={month} seq={dfSeq} onClose={() => setDfSeq(null)} onDone={() => (setDfSeq(null), void load())} />}
      {excelPv && <ImportReview preview={excelPv} applyUrl={`/pcwof/plans/${id}/import/apply`} onClose={() => setExcelPv(null)} onDone={() => { setExcelPv(null); void load(); }} />}
      {partModal && <PartPicker planId={id} month={month} customer={plan.customerCode} have={new Set(items.map((x) => x.partId))} onClose={() => setPartModal(false)} onAdded={load} />}
      {mgr && <EditorsModal planId={id} d={d} onClose={() => setMgr(false)} onSaved={() => (setMgr(false), load())} />}
      {addWo && <AddWoModal month={month} next={(wos.at(-1)?.seq ?? 0) + 1} onClose={() => setAddWo(false)} onCreate={createWo} />}
    </PageBody>
  );

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!(await settle())) return toast.show("WARNING", "ยังบันทึกข้อมูลไม่สำเร็จ · ลองใหม่อีกครั้ง", "warn");
    setImporting(true);
    try {
      setExcelPv(await upload<ImportPreview>(`/pcwof/plans/${id}/import?month=${month}&seq=${importSeq.current}`, f));
    } catch (er) {
      toast.show("ERROR", (er as Error).message, "error");
    } finally {
      setImporting(false);
    }
  }
}

// + ADD W/O NO.: ask the number, create an empty DRAFT W/O (typed by hand) next to the existing ones
function AddWoModal({ month, next, onClose, onCreate }: { month: string; next: number; onClose: () => void; onCreate: (no: string) => Promise<void> }) {
  const toast = useToast();
  const [no, setNo] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    const v = no.trim();
    if (!v) return toast.show("WARNING", "กรุณากรอกเลขที่ W/O", "warn");
    setBusy(true);
    try {
      await onCreate(v);
      onClose();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      title={`+ ADD W/O NO. · ${month}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="cta-btn is-purple" disabled={busy || !no.trim()} onClick={go}>
            ADD
          </button>
        </>
      }
    >
      <label className="wof-wo">
        <span>W/O NO. (W/O #{next})</span>
        <input autoFocus value={no} maxLength={100} placeholder="เลขที่ Work Order" onChange={(e) => setNo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void go()} />
      </label>
      <small className="wof-grp-note">W/O ใหม่เริ่มว่าง กรอกยอดเอง (AUTO ลงเฉพาะ W/O แรก)</small>
    </Modal>
  );
}

// user list for pickers (GET /users); if the caller may not read it the list stays empty
function useUsers() {
  const [u, setU] = useState<PcUser[]>([]);
  useEffect(() => {
    api<{ users: PcUser[] }>("/users")
      .then((r) => setU(r.users))
      .catch(() => {});
  }, []);
  return u;
}

// + ADD PART: type-ahead over ALL parts (this plan's customer first) · image / Part No / name / A / B / pack size · tick several · ADD
function PartPicker({ planId, month, customer, have, onClose, onAdded }: { planId: number; month: string; customer: string; have: Set<number>; onClose: () => void; onAdded: () => Promise<void> }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim(), 250);
  const [rows, setRows] = useState<PcPart[] | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    api<PcPart[]>("/pcwof/parts", { query: { customer, q: dq } })
      .then((r) => on && setRows(r))
      .catch((e) => on && (toast.show("ERROR", (e as Error).message, "error"), setRows([])));
    return () => void (on = false);
  }, [dq, customer, toast]);
  async function add() {
    setBusy(true);
    let n = 0;
    try {
      for (const partId of sel) {
        await api(`/pcwof/plans/${planId}/items`, { method: "POST", body: { partId, month } });
        n++;
      }
      toast.show("Saved", `เพิ่ม ${n} ชิ้นงานแล้ว`, "ok");
      await onAdded();
      onClose();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      await onAdded();
      setBusy(false);
    }
  }
  const tick = (p: PcPart) => setSel((s) => (have.has(p.partId) ? s : (() => { const n = new Set(s); if (!n.delete(p.partId)) n.add(p.partId); return n; })()));
  return (
    <Modal
      open
      title={`+ ADD PART · ${customer}`}
      onClose={onClose}
      size="xl"
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CLOSE
          </button>
          <button type="button" className="cta-btn is-purple" disabled={sel.size === 0 || busy} onClick={add}>
            ADD {sel.size || ""}
          </button>
        </>
      }
    >
      <input className="wof-search" autoFocus value={q} placeholder="พิมพ์ค้นหา Part B / Part A / Part No / Part Code / ชื่อ (ทุกลูกค้า)" onChange={(e) => setQ(e.target.value)} />
      <div className="wof-pick">
        {rows === null ? (
          <div className="nx-skel h-16 rounded-xl" />
        ) : rows.length === 0 ? (
          <small>{dq ? "ไม่พบชิ้นงานที่ตรงกับคำค้น" : "พิมพ์เพื่อค้นหาชิ้นงาน"}</small>
        ) : (
          rows.map((p) => {
            const added = have.has(p.partId);
            return (
              <button key={p.partId} type="button" className={`wof-pick-row is-part ${sel.has(p.partId) ? "is-sel" : ""}`} disabled={added} onClick={() => tick(p)}>
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                ) : (
                  <span className="wof-noimg" />
                )}
                <span className="wof-pick-tx">
                  <b>{p.partNo}</b>
                  <span>{p.partName}</span>
                  <small>
                    B: {p.partB || "-"} · A: {p.partA || "-"} · PACK {p.packSize ?? "-"} {p.customer ? " · " + p.customer : " · ไม่มีลูกค้า"}
                  </small>
                </span>
                <i className={`wof-chip is-${added ? "ok" : sel.has(p.partId) ? "wait" : "none"}`}>{added ? "ADDED" : sel.has(p.partId) ? "✓" : "+"}</i>
              </button>
            );
          })
        )}
      </div>
    </Modal>
  );
}

function EditorsModal({ planId, d, onClose, onSaved }: { planId: number; d: PcDetail; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const users = useUsers();
  const [sel, setSel] = useState(() => new Set(d.plan.editors.map((e) => e.userId)));
  const [q, setQ] = useState("");
  const list = users.filter((u) => u.userId !== d.plan.owner.userId && `${u.userId} ${u.name}`.toLowerCase().includes(q.toLowerCase()));
  async function save() {
    try {
      await api(`/pcwof/plans/${planId}`, { method: "PUT", body: { editors: [...sel] } });
      toast.show("Saved", "บันทึกแล้ว", "ok");
      onSaved();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  return (
    <Modal
      open
      title="EDITORS"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="cta-btn is-purple" onClick={save}>
            SAVE
          </button>
        </>
      }
    >
      <input className="wof-search" value={q} placeholder="ค้นหาผู้แก้ไข" onChange={(e) => setQ(e.target.value)} />
      <div className="wof-pick">
        {users.length === 0 && <small>ไม่สามารถโหลดรายชื่อผู้ใช้ได้</small>}
        {list.map((u) => (
          <label key={u.userId} className="wof-pick-row is-check">
            <input
              type="checkbox"
              checked={sel.has(u.userId)}
              onChange={() =>
                setSel((s) => {
                  const n = new Set(s);
                  if (!n.delete(u.userId)) n.add(u.userId);
                  return n;
                })
              }
            />
            <b>{u.name}</b>
          </label>
        ))}
      </div>
    </Modal>
  );
}
