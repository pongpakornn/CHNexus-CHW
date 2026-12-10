"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Empty, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { MonthField } from "@/components/forms/MonthField";
import { RowAction } from "@/components/button-action/RowAction";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { api, deviceName, download } from "@/lib/api";
import { sameData, useLive } from "@/lib/live";
import { mergeList } from "@/lib/liveRows";
import { useDebounced } from "@/lib/useDebounced";
import { DOW, dowOf, f0, thisMonth } from "@/lib/pp";
import { PAGE_SIZE, daysIn } from "@/lib/pcwof";
import { KINDS, filterRows, fmt, parseCell, totalOf, withCell, type Kind, type LgCustomer, type LgMeta, type LgPart, type LgRow } from "@/lib/logistics";
import { WofBack } from "../../pc/wof/WofBack";
import "../../pc/wof/wof.css";
import "./delivery.css";

// 🚚 LOGISTICS › DELIVERY SCHEDULE › customer: editable grid like WORK ORDER FOLLOW (part x PLAN / ACTL / BAL / STOCK x day)
//   parts = the ones the user selects (+ ADD PART) · cells save by themselves (debounced batch) · ↑ ↓ Enter = cell below / above · ← → at the text edge = left / right
type Save = "idle" | "saving" | "saved" | "error";
type Pend = { itemId: number; kind: Kind; day: number; qty: number | null };
type Acts = { cell: (r: LgRow, kind: Kind, day: number, raw: string) => void; del: (r: LgRow) => void; zoom: (u: string) => void };
const ckey = (p: Pend) => `${p.itemId}|${p.kind}|${p.day}`;
const body = (month: string, cells: Pend[]) => ({ month, cells: cells.map((c) => ({ itemId: c.itemId, kind: c.kind.toUpperCase(), day: c.day, qty: c.qty })) });

const ItemRows = memo(function ItemRows({ r, si, days, month, editable, act }: { r: LgRow; si: number; days: number[]; month: string; editable: boolean; act: Acts }) {
  return (
    <tbody className="wof-item" style={{ "--i": si } as React.CSSProperties}>
      {KINDS.map((k, ri) => {
        const d = r[k.key];
        const t = totalOf(k.key, d);
        return (
          <tr key={k.key} className={`lg-k-${k.key}`}>
            {ri === 0 && (
              <td rowSpan={KINDS.length} className="wof-s1 wof-part">
                <div className="wof-part-h">
                  {r.imageUrl && (
                    <button type="button" className="wof-part-imgbtn" onClick={() => act.zoom(r.imageUrl!)} aria-label="ขยายรูป" title="คลิกเพื่อขยายรูป">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="wof-part-img" src={r.imageUrl} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} />
                    </button>
                  )}
                  <span className="wof-part-id">
                    <b>{r.partNo}</b>
                    <span className="wof-part-n" title={r.partName}>
                      {r.partName}
                    </span>
                  </span>
                </div>
                <div className="wof-part-tags">
                  <i className="wof-tag is-pack" title="PACK / BOX">
                    PACK/BOX · {r.packSize ?? "-"}
                  </i>
                  {!r.matched && (
                    <i className="wof-tag lg-tag-warn" title="Part นี้ไม่พบใน Master Parts (นำเข้าจากไฟล์)">
                      NOT IN MASTER
                    </i>
                  )}
                </div>
                {editable && (
                  <div className="lg-del wof-np">
                    <RowAction kind="delete" onClick={() => act.del(r)} title="ลบชิ้นงาน" />
                  </div>
                )}
              </td>
            )}
            {ri === 0 && <td rowSpan={KINDS.length} className="wof-sg" />}
            <td className="wof-s2 wof-rl">{k.label}</td>
            {days.map((n) => {
              const w = dowOf(month, n);
              const v = d[String(n)];
              return (
                <td key={n} className={`${w === 0 || w === 6 ? "is-we" : ""} ${k.key === "bal" && v !== undefined && v < 0 ? "neg" : ""}`}>
                  {editable ? (
                    <input
                      key={v ?? ""}
                      className="wof-cell"
                      inputMode="decimal"
                      data-r={si * KINDS.length + ri}
                      data-c={n}
                      defaultValue={v ?? ""}
                      aria-label={`${r.partNo} ${k.label} วันที่ ${n}`}
                      onFocus={(e) => e.target.select()}
                      onBlur={(e) => act.cell(r, k.key, n, e.target.value)}
                    />
                  ) : (
                    fmt(v)
                  )}
                </td>
              );
            })}
            <td className={`wof-tot${k.key === "bal" && t < 0 ? " neg" : ""}`}>{fmt(t)}</td>
          </tr>
        );
      })}
    </tbody>
  );
});

export function DeliveryCustomer({ customer }: { customer: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const dlg = useDialogs();
  const [month, setMonthState] = useState(() => params.get("month") || thisMonth());
  const [meta, setMeta] = useState<LgMeta | null>(null);
  const [d, setD] = useState<LgCustomer | null>(null);
  const [gone, setGone] = useState(false);
  const [busyMonth, setBusyMonth] = useState(false);
  const [save, setSave] = useState<Save>("idle");
  const [partModal, setPartModal] = useState(false);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const [vw, setVw] = useState(1280);
  const [pick, setPick] = useState<number | "all" | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const pend = useRef(new Map<string, Pend>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushing = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const monthRef = useRef(month);
  const last = useRef("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef("");
  const autoAdd = useRef(false);
  const dRef = useRef<LgCustomer | null>(null);
  const live = useRef<Acts | null>(null);

  const load = useCallback(
    async (quiet = false) => {
      try {
        const r = await api<LgCustomer>("/logistics/delivery/customer", { query: { customer, month: monthRef.current } });
        if (quiet && (pend.current.size > 0 || flushing.current || sameData(last, r))) return; // never overwrite what is being typed
        last.current = JSON.stringify(r);
        setD((p) => mergeList(p, r, "rows", (x) => x.itemId));
      } catch (e) {
        if (!quiet) {
          toast.show("ERROR", (e as Error).message, "error");
          setGone(true);
        }
      } finally {
        setBusyMonth(false);
      }
    },
    [customer, toast],
  );
  useEffect(() => {
    api<LgMeta>("/logistics/meta")
      .then(setMeta)
      .catch((e) => toast.show("ERROR", (e as Error).message, "error"));
  }, [toast]);
  const ready = meta?.ready === true && meta.can.view;
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [ready, load, month]);
  useLive(["logistics"], () => (ready ? load(true) : undefined));

  const flush = useCallback(async () => {
    if (flushing.current || pend.current.size === 0) return;
    flushing.current = true;
    const batch = [...pend.current.entries()].slice(0, 2000); // backend max 2000 cells per request
    batch.forEach(([k]) => pend.current.delete(k));
    setSave("saving");
    try {
      await api("/logistics/delivery/cells", { method: "PUT", body: body(monthRef.current, batch.map(([, p]) => p)) });
      setSave(pend.current.size ? "saving" : "saved");
    } catch (e) {
      batch.forEach(([k, p]) => !pend.current.has(k) && pend.current.set(k, p)); // keep for retry
      setSave("error");
      toast.show("ERROR", "บันทึกไม่สำเร็จ: " + (e as Error).message, "error");
    } finally {
      flushing.current = false;
      if (pend.current.size && !timer.current) timer.current = setTimeout(() => ((timer.current = undefined), void flushRef.current()), 3000);
    }
  }, [toast]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);
  // leaving with unsaved edits: warn; unmount sends what is still queued with keepalive
  useEffect(() => {
    const qd = pend.current;
    const h = (e: BeforeUnloadEvent) => qd.size > 0 && e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => {
      window.removeEventListener("beforeunload", h);
      clearTimeout(timer.current);
      const left = [...qd.values()].slice(0, 2000);
      qd.clear();
      if (left.length)
        void fetch("/api/logistics/delivery/cells", { method: "PUT", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Client-Device": deviceName() }, body: JSON.stringify(body(monthRef.current, left)) }).catch(() => {});
    };
  }, []);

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
    router.replace(`?customer=${encodeURIComponent(customer)}&month=${m}`, { scroll: false });
  }

  const rows = useMemo(() => filterRows(d?.rows ?? [], dq), [d, dq]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pg = Math.min(page, pages - 1);
  const shown = useMemo(() => rows.slice(pg * PAGE_SIZE, pg * PAGE_SIZE + PAGE_SIZE), [rows, pg]);
  const editable = !!meta?.can.add;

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
  const days = useMemo(() => Array.from({ length: total }, (_, i) => i + 1).filter((n) => range === "all" || Math.floor((n - 1) / 7) === range), [total, range]);
  const hasGrid = (d?.rows.length ?? 0) > 0;
  const nowDay = month === thisMonth() ? today : 0;
  useEffect(() => {
    const root = wrapRef.current;
    if (!root || !hasGrid) return;
    const key = `${customer}|${month}|${range}`;
    if (scrolled.current === key) return;
    scrolled.current = key;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w = root.querySelector<HTMLElement>(".wof-wrap");
    if (!w) return;
    const th = month === thisMonth() ? w.querySelector<HTMLElement>(`th[data-day="${today}"]`) : null;
    w.scrollTo({ left: Math.max(0, th ? th.offsetLeft - w.clientWidth / 2 + th.offsetWidth / 2 : 0), behavior: smooth ? "smooth" : "auto" });
  }, [hasGrid, customer, month, range, today]);
  // a freshly picked customer (no parts yet) opens straight into ADD PART once
  useEffect(() => {
    if (d && !autoAdd.current && d.rows.length === 0 && editable) {
      autoAdd.current = true;
      setPartModal(true);
    }
  }, [d, editable]);
  useEffect(() => {
    dRef.current = d;
  }, [d]);

  const setCell = useCallback(
    (r: LgRow, kind: Kind, day: number, raw: string) => {
      const qty = parseCell(kind, raw);
      if (qty === undefined) return toast.show("WARNING", kind === "bal" || kind === "stock" ? "กรอกเป็นตัวเลขเท่านั้น" : "กรอกเป็นตัวเลข 0 ขึ้นไปเท่านั้น", "warn");
      const cur = dRef.current?.rows.find((x) => x.itemId === r.itemId)?.[kind][String(day)] ?? null;
      if (cur === qty) return;
      setD((p) => p && { ...p, rows: withCell(p.rows, r.itemId, kind, day, qty) });
      const p: Pend = { itemId: r.itemId, kind, day, qty };
      pend.current.set(ckey(p), p);
      setSave("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => ((timer.current = undefined), void flushRef.current()), 800);
    },
    [toast],
  );
  async function delItem(r: LgRow) {
    if (!(await dlg.confirm({ title: "ลบชิ้นงาน", message: `ลบ ${r.partNo} ออกจากตารางของลูกค้านี้? (ตัวเลขที่กรอกไว้ยังเก็บอยู่ ถ้าเพิ่มชิ้นงานนี้กลับมาจะเห็นอีกครั้ง)`, ok: "DELETE", danger: true }))) return;
    try {
      if (!(await settle())) return toast.show("WARNING", "ยังบันทึกข้อมูลไม่สำเร็จ · ลองใหม่อีกครั้ง", "warn");
      await api(`/logistics/delivery/items/${r.itemId}`, { method: "DELETE" });
      toast.show("Saved", "ลบชิ้นงานแล้ว", "ok");
      await load();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  async function exportXlsx() {
    if (exporting) return;
    setExporting(true);
    try {
      await download("/logistics/delivery/export", { month, customer });
    } catch (e) {
      toast.show("ERROR", "Export ไม่สำเร็จ\n" + (e as Error).message, "error");
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    live.current = { cell: setCell, del: (r) => void delItem(r), zoom: (u) => setZoom(u) };
  });
  const act = useMemo<Acts>(() => {
    const g =
      <K extends keyof Acts>(k: K) =>
      (...a: Parameters<Acts[K]>) =>
        // eslint-disable-next-line react-hooks/refs -- only read when a handler fires, never during render
        (live.current![k] as (...x: unknown[]) => unknown)(...a);
    return { cell: g("cell"), del: g("del"), zoom: g("zoom") } as Acts;
  }, []);

  function nav(e: React.KeyboardEvent<HTMLTableElement>) {
    const el = e.target as HTMLInputElement;
    if (el.tagName !== "INPUT" || el.dataset.r === undefined) return;
    const r = Number(el.dataset.r), c = Number(el.dataset.c);
    let to: [number, number] | null = null;
    if (e.key === "Enter" || e.key === "ArrowDown") to = [r + 1, c];
    else if (e.key === "ArrowUp") to = [r - 1, c];
    else if (e.key === "ArrowLeft" && el.selectionStart === 0 && el.selectionEnd === 0) to = [r, c - 1];
    else if (e.key === "ArrowRight" && el.selectionStart === el.value.length) to = [r, c + 1];
    if (!to) return;
    const n = e.currentTarget.querySelector<HTMLInputElement>(`input[data-r="${to[0]}"][data-c="${to[1]}"]`);
    if (!n) return;
    e.preventDefault();
    n.focus();
    n.select();
  }

  const back = `/logistics/delivery?month=${month}`;
  const sums = useMemo(
    () =>
      (["plan", "actl"] as const).map((k) => ({ k, label: k.toUpperCase(), by: Object.fromEntries(Array.from({ length: total }, (_, i) => [i + 1, rows.reduce((a, r) => a + (r[k][String(i + 1)] || 0), 0)])) as Record<number, number> })),
    [rows, total],
  );

  if (meta && !meta.ready)
    return (
      <PageBody>
        <Empty>ยังไม่ได้ติดตั้งฐานข้อมูล (สคริปต์ 91 + 96)</Empty>
      </PageBody>
    );
  if (meta && !meta.can.view)
    return (
      <PageBody>
        <Empty>ไม่มีสิทธิ์ดูหน้านี้</Empty>
      </PageBody>
    );
  if (gone)
    return (
      <PageBody>
        <Empty>ไม่พบลูกค้านี้ หรือไม่มีสิทธิ์เข้าถึง</Empty>
        <WofBack href={back} className="self-start" />
      </PageBody>
    );
  if (!d || !meta)
    return (
      <PageBody>
        <div className="grid gap-3" aria-busy>
          <div className="nx-skel h-16 rounded-2xl" />
          <div className="nx-skel h-72 rounded-2xl" />
        </div>
      </PageBody>
    );

  return (
    <PageBody className="wof-page">
      <PageHeader
        icon="/icons/ForecastOrder.png"
        title={`${d.name} · ${d.customer}`}
        subtitle={`${month} · ${d.rows.length} PARTS`}
        actions={
          <>
            <span className={`wof-save is-${save}`} role="status">
              {save === "saving" ? "กำลังบันทึก…" : save === "saved" ? "บันทึกแล้ว" : save === "error" ? "บันทึกไม่สำเร็จ (ลองใหม่อัตโนมัติ)" : editable ? "แก้ไขได้" : "ดูอย่างเดียว"}
            </span>
            <WofBack href={back} className="wof-np" />
            <MonthField value={month} onChange={changeMonth} className="wof-np" />
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหา Part" className="wof-np" />
            <div className="wof-np">
              <ActionMenu actions={[{ key: "export", title: exporting ? "EXPORTING..." : "EXPORT EXCEL", detail: "ดาวน์โหลดตารางของลูกค้านี้ เดือนนี้ เป็น Excel", color: "#16a34a", icon: "export", busy: exporting, onClick: () => void exportXlsx() }]} />
            </div>
            {editable && (
              <button type="button" className="cta-btn is-purple wof-np" onClick={() => setPartModal(true)}>
                + ADD PART
              </button>
            )}
          </>
        }
      />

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

      {d.rows.length === 0 ? (
        <Empty>ยังไม่มีชิ้นงานของลูกค้านี้{editable ? " · กด + ADD PART" : ""}</Empty>
      ) : rows.length === 0 ? (
        <Empty>ไม่พบ Part ที่ค้นหา</Empty>
      ) : (
        <>
          <div ref={wrapRef} className="wof-groups">
            <div className={`wof-wrap ${busyMonth ? "is-busy" : ""}`}>
              <table className="wof-table" onKeyDown={nav} style={{ "--nd": days.length } as React.CSSProperties}>
                <colgroup>
                  <col className="wof-c1" />
                  <col className="wof-cg" />
                  <col className="wof-c2" />
                  {days.map((n) => (
                    <col key={n} className="wof-cd" />
                  ))}
                  <col className="wof-ct" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="wof-s1" rowSpan={2} style={{ textAlign: "center", verticalAlign: "middle" }}>
                      PART
                    </th>
                    <th className="wof-sg" rowSpan={2} />
                    <th className="wof-s2" rowSpan={2} />
                    <th className="wof-band" colSpan={days.length}>
                      {month} · {d.name}
                    </th>
                    <th className="wof-tot" rowSpan={2}>
                      TOTAL
                    </th>
                  </tr>
                  <tr className="wof-h2">
                    {days.map((n) => {
                      const w = dowOf(month, n);
                      return (
                        <th key={n} data-day={n} className={`${w === 0 || w === 6 ? "is-we" : ""} ${n === nowDay ? "is-today" : ""}`}>
                          {n}
                          <small>{DOW[w]}</small>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                {shown.map((r, si) => (
                  <ItemRows key={r.itemId} r={r} si={si} days={days} month={month} editable={editable} act={act} />
                ))}
                <tfoot>
                  {sums.map((r, i) => (
                    <tr key={r.k} className="wof-sum">
                      {i === 0 && (
                        <td className="wof-s1 wof-sumlab" rowSpan={sums.length}>
                          TOTAL · ทุกชิ้นงาน
                        </td>
                      )}
                      {i === 0 && <td className="wof-sg" rowSpan={sums.length} />}
                      <td className="wof-s2 wof-rl">{r.label}</td>
                      {days.map((n) => {
                        const w = dowOf(month, n);
                        return (
                          <td key={n} className={w === 0 || w === 6 ? "is-we" : ""}>
                            {r.by[n] ? f0(r.by[n]) : ""}
                          </td>
                        );
                      })}
                      <td className="wof-tot">{f0(Object.values(r.by).reduce((a, b) => a + b, 0))}</td>
                    </tr>
                  ))}
                </tfoot>
              </table>
            </div>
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
                PARTS {pg * PAGE_SIZE + 1}–{Math.min(rows.length, pg * PAGE_SIZE + PAGE_SIZE)} / {rows.length}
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
      {partModal && <PartPicker customer={d.customer} have={new Set(d.rows.map((x) => x.partId).filter((x): x is number => x !== null))} onClose={() => setPartModal(false)} onAdded={load} />}
    </PageBody>
  );
}

// + ADD PART: type-ahead over ALL parts (this customer first) · tick several · ADD (same picker as WOF)
function PartPicker({ customer, have, onClose, onAdded }: { customer: string; have: Set<number>; onClose: () => void; onAdded: () => Promise<void> }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim(), 250);
  const [rows, setRows] = useState<LgPart[] | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    api<LgPart[]>("/logistics/delivery/parts", { query: { customer, q: dq } })
      .then((r) => on && setRows(r))
      .catch((e) => on && (toast.show("ERROR", (e as Error).message, "error"), setRows([])));
    return () => void (on = false);
  }, [dq, customer, toast]);
  async function add() {
    setBusy(true);
    let n = 0;
    try {
      for (const partId of sel) {
        await api("/logistics/delivery/items", { method: "POST", body: { customer, partId } });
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
  const tick = (p: LgPart) =>
    setSel((s) => {
      if (have.has(p.partId)) return s;
      const n = new Set(s);
      if (!n.delete(p.partId)) n.add(p.partId);
      return n;
    });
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
