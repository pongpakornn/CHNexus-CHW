"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { useAuth } from "@/lib/auth";
import { n0, PartImg, Rise, storeStepType } from "../shared";
import "./workstation.css";

// 🏭 KANBAN › หน้างาน (WORKSTATION): one screen per step of a production order · API api/mfg/workstation (PLAN-workstation.md)
//   every POST returns the full station object = replaces local state · timers = server `since` + clock offset (serverNow), no drift
type Mode = "IDLE" | "RUN" | "BREAK" | "REPAIR" | "CHANGEOVER";
type WStep = { seq: number; zone: string; point: string };
type WOrder = { orderId: number; kanbanCode: string; name: string; partId: number | null; partA: string | null; perBox: number; cards: number; plannedStart: string | null; steps: WStep[] };
type Station = {
  order: WOrder;
  seq: number;
  total: number;
  passed: number;
  queue: number;
  pendingBefore: number;
  locked: boolean;
  current: { cardId: number; no: number } | null;
  state: { mode: Mode; since: string | null; reason: string | null };
  serverNow: string;
  stats: { run: number; brk: number; repair: number; changeover: number; idle: number; fg: number; ng: number };
  passedPerStep: number[];
};
type Held = { key: string; data: Station; off: number };

const REASONS = ["คุณภาพ (Quality)", "Robot", "เครื่องจักร", "แม่พิมพ์ / Jig", "วัตถุดิบไม่พอ", "ไฟฟ้า / ลม", "อื่นๆ"];
const OTHER = "อื่นๆ";
const fmt = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
const C = { run: "var(--success)", brk: "var(--warning)", repair: "var(--danger)", co: "var(--info)", idle: "var(--ink-soft)" };

function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const r = 15.9155;
  let acc = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 42 42" className="size-32 shrink-0 -rotate-90" role="img" aria-label="สัดส่วนเวลา">
        <circle cx="21" cy="21" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="6" />
        {total > 0 &&
          parts.map((p) => {
            const pct = (p.value / total) * 100;
            const el = <circle key={p.label} cx="21" cy="21" r={r} fill="none" stroke={p.color} strokeWidth="6" strokeDasharray={`${pct} ${100 - pct}`} strokeDashoffset={-acc} />;
            acc += pct;
            return el;
          })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-xs font-semibold">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="flex-1 truncate text-ink-soft">{p.label}</span>
            <span className="font-mono">{total ? Math.round((p.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bars({ parts }: { parts: { label: string; value: number; display: string; color: string }[] }) {
  const max = Math.max(1, ...parts.map((p) => p.value));
  return (
    <div className="flex h-36 items-end gap-3">
      {parts.map((p) => (
        <div key={p.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="font-mono text-[10px] font-bold text-ink-soft">{p.display}</span>
          <div className="ws-bar w-full" style={{ height: `${(p.value / max) * 75}%`, background: p.color }} />
          <span className="w-full truncate text-center text-[10px] font-semibold text-ink-soft">{p.label}</span>
        </div>
      ))}
    </div>
  );
}

const Key = ({ k }: { k: string }) => <kbd>{k}</kbd>;

export default function Workstation() {
  const toast = useToast();
  const params = useSearchParams();
  const [orders, setOrders] = useState<WOrder[] | null>(null);
  const [ordersErr, setOrdersErr] = useState<string | null>(null);
  const [orderSel, setOrderSel] = useState<string | null>(null);
  const [seqSel, setSeqSel] = useState<number | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [err, setErr] = useState<{ key: string; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // VIEW only (no ADD on MFG_WORKSTATION) = watch the station, buttons off (server checks again)
  const canUse = useAuth().me?.can?.mfgWorkstationUse === true;
  const lock = busy || !canUse;
  const [repairOpen, setRepairOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[2]);
  const [note, setNote] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const reqId = useRef(0);

  // deep link (?order=&seq=) → falls back to the first order that still has cards
  const qOrder = params.get("order");
  const qSeq = Number(params.get("seq")) || null;
  const orderId = orderSel ?? (orders?.some((o) => String(o.orderId) === qOrder) ? qOrder : null) ?? (orders?.[0] ? String(orders[0].orderId) : null);
  const seq = seqSel ?? (orderSel === null ? qSeq : null) ?? 1;
  // opening an order without a chosen step: land on its first unfinished step (not step 1 that is already done)
  const autoPick = useRef(qSeq === null);
  const key = `${orderId}:${seq}`;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      setOrders(await api<WOrder[]>("/mfg/workstation/orders"));
      setOrdersErr(null);
    } catch (e) {
      setOrdersErr((e as Error).message);
    }
  }, []);

  const accept = (k: string, d: Station) => setHeld({ key: k, data: d, off: Date.parse(d.serverNow) - Date.now() });

  const loadStation = useCallback(async (k: string, oid: string, s: number) => {
    const id = ++reqId.current;
    try {
      const d = await api<Station>(`/mfg/workstation/${oid}/${s}`);
      if (id !== reqId.current) return; // an older answer arrived after a newer one / after a POST
      setHeld({ key: k, data: d, off: Date.parse(d.serverNow) - Date.now() });
      setErr(null);
      if (autoPick.current) {
        autoPick.current = false;
        const i = d.passedPerStep.findIndex((n) => n < d.order.cards);
        if (i >= 0 && i + 1 !== s) setSeqSel(i + 1);
      }
    } catch (e) {
      if (id === reqId.current) setErr({ key: k, msg: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(loadOrders, 0);
    return () => clearTimeout(t);
  }, [loadOrders]);
  useEffect(() => {
    if (!orderId) return;
    const t = setTimeout(() => loadStation(key, orderId, seq), 0);
    return () => clearTimeout(t);
  }, [key, orderId, seq, loadStation]);
  // other screens / tablets changed something: refresh quietly (not while our own POST is in flight)
  useLive(["kanban"], () => {
    if (busy) return;
    loadOrders();
    if (orderId) loadStation(key, orderId, seq);
  });

  const cur = held?.key === key ? held : null;
  const s = cur?.data ?? null;
  const steps = useMemo(() => orders?.find((o) => String(o.orderId) === orderId)?.steps ?? s?.order.steps ?? [], [orders, orderId, s]);
  const step = steps.find((x) => x.seq === seq);
  const mode = s?.state.mode ?? "IDLE";
  const since = s?.state.since ? Date.parse(s.state.since) : null;
  const el = since !== null && cur ? Math.max(0, Math.floor((now + cur.off - since) / 1000)) : 0;
  const live = (m: Mode) => (mode === m ? el : 0);
  // server stats already include the running mode up to serverNow: add only the seconds since that response
  const elAtServer = since !== null && s ? Math.max(0, Math.floor((Date.parse(s.serverNow) - since) / 1000)) : 0;
  const grow = (m: Mode) => (mode === m ? Math.max(0, el - elAtServer) : 0);
  const store = step ? storeStepType(step.zone) === "STORE" : false;

  // POST → response replaces the station state
  const post = useCallback(
    async (path: string, body?: unknown): Promise<Station | null> => {
      if (!orderId || busy || !canUse) return null;
      setBusy(true);
      reqId.current++; // drop pending GETs
      try {
        const d = await api<Station>(`/mfg/workstation/${orderId}/${seq}/${path}`, { method: "POST", body });
        accept(key, d);
        return d;
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [orderId, seq, key, busy, canUse, toast],
  );

  const start = async () => {
    if (!s?.current) return;
    if (await post("start")) toast.show("START", `เริ่มงานที่จุด ${seq} · ${step?.point ?? ""}`, "ok");
  };
  const update = async (result: "FG" | "NG") => {
    if (!s?.current || mode !== "RUN") return;
    const no = s.current.no;
    const d = await post("update", { result });
    if (!d) return;
    const next = d.queue === 0 && d.passed >= d.order.cards && seq < d.order.steps.length;
    const msg = d.queue === 0 ? (next ? `จุด ${seq} ครบแล้ว · ไปจุดที่ ${seq + 1} กด START (F) เพื่อเริ่ม` : seq < d.order.steps.length ? `จุด ${seq} หมดคิวแล้ว` : "ครบทุกจุดแล้ว") : `เหลือที่จุดนี้ ${d.queue} ใบ`;
    toast.show(`${result} · ใบที่ ${no}/${d.order.cards}`, msg, result === "FG" ? "ok" : "error");
    // step finished → the screen moves to the next step by itself (no need to click the chip)
    if (next) setSeqSel(seq + 1);
  };
  const setMode = async (m: Exclude<Mode, "IDLE">, text: string, kind: "ok" | "warn" | "error", why?: string) => {
    if (await post("mode", { mode: m, reason: why })) toast.show(m, text, kind);
  };
  const toggleBreak = () => (mode === "BREAK" ? setMode("RUN", "เริ่มงานต่อ", "ok") : mode === "RUN" ? setMode("BREAK", "พักงาน · หยุดเวลาผลิต", "warn") : undefined);
  const toggleCo = () => (mode === "CHANGEOVER" ? setMode("RUN", "เปลี่ยนรุ่นเสร็จ", "ok") : mode === "RUN" ? setMode("CHANGEOVER", "เริ่มเปลี่ยนรุ่น / ตั้งเครื่อง", "warn") : undefined);
  const finishRepair = () => setMode("RUN", "ซ่อมเสร็จ · กลับมาผลิตต่อ", "ok");
  const startRepair = async () => {
    const why = reason === OTHER ? `${OTHER}: ${note.trim() || "-"}` : reason;
    setRepairOpen(false);
    await setMode("REPAIR", `แจ้งซ่อมแล้ว · เริ่มจับเวลาเครื่องเสีย\n${why}`, "error", why);
  };

  // keyboard F / N / B / M (ignored while typing or a modal is open)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    // only a dialog that is really on screen blocks the keys (hidden alert markup must not)
    const dialogOpen = [...document.querySelectorAll<HTMLElement>("[role=dialog]")].some((d) => d.getClientRects().length > 0);
    if (repairOpen || busy || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || dialogOpen) return;
    // physical key (e.code): F / N / B / M work on the Thai layout too (e.key would be ด / ื / ิ / ท)
    const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    if (k === "f") {
      e.preventDefault();
      if (mode === "IDLE") start();
      else update("FG");
    } else if (k === "n") update("NG");
    else if (k === "b") toggleBreak();
    else if (k === "m") {
      if (mode === "REPAIR") finishRepair();
      else if (mode === "RUN") setRepairOpen(true);
    }
  };
  useEffect(() => {
    keyRef.current = onKey;
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // stats = logged seconds + the running segment
  const st = s?.stats;
  const tRun = (st?.run ?? 0) + grow("RUN");
  const tBrk = (st?.brk ?? 0) + grow("BREAK");
  const tRep = (st?.repair ?? 0) + grow("REPAIR");
  const tCo = (st?.changeover ?? 0) + grow("CHANGEOVER");
  const tIdle = (st?.idle ?? 0) + grow("IDLE");
  const allT = tRun + tBrk + tRep + tCo + tIdle;
  const fg = st?.fg ?? 0;
  const ng = st?.ng ?? 0;
  const eff = allT ? Math.round((tRun / allT) * 100) : 0;
  const yld = fg + ng ? Math.round((fg / (fg + ng)) * 100) : 0;
  const cycle = fg + ng ? Math.round(tRun / (fg + ng)) : 0;
  const cards = s?.order.cards ?? 0;
  const stationDone = (i: number) => !!s && cards > 0 && (s.passedPerStep[i] ?? 0) >= cards;

  const statusText = !s ? "" : s.locked ? `รอจุดก่อนหน้าทำให้ครบ · ค้างอยู่ ${s.pendingBefore} ใบ` : mode === "RUN" ? "กำลังผลิต" : mode === "BREAK" ? "พักงาน (BREAK)" : mode === "REPAIR" ? `เครื่องเสีย · ${s.state.reason ?? "-"}` : mode === "CHANGEOVER" ? "เปลี่ยนรุ่น / ตั้งเครื่อง" : "รอเริ่มงาน · กำลังนับเวลาสูญเสีย";
  const statusColor = !s ? "" : s.locked ? C.brk : mode === "RUN" ? C.run : mode === "BREAK" ? C.brk : mode === "REPAIR" ? C.repair : mode === "CHANGEOVER" ? C.co : C.idle;
  const stack = Math.min(s?.queue ?? 0, 3);

  const header = <PageHeader icon="/icons/MultiScanner.png" title="หน้างาน (WORKSTATION)" subtitle="KANBAN · อัพเดทงานตามจุดของใบสั่งผลิต · จับเวลาผลิต พักงาน แจ้งซ่อม เปลี่ยนรุ่น" />;

  if (ordersErr && !orders) return <PageBody className="md-gray md-partner kb">{header}<Empty>{ordersErr}</Empty></PageBody>;
  if (!orders) return <PageBody className="md-gray md-partner kb">{header}<Loading /></PageBody>;
  if (orders.length === 0 || !orderId) return <PageBody className="md-gray md-partner kb">{header}<Empty>ไม่มีใบสั่งผลิตที่ค้างอยู่</Empty></PageBody>;

  return (
    <PageBody className="md-gray md-partner kb">
      {header}
      <div className="flex flex-col gap-4">
        <Rise>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:w-80">
              <Select
                ariaLabel="ใบสั่งผลิต"
                value={orderId}
                onChange={(v) => {
                  setOrderSel(v);
                  setSeqSel(null);
                  autoPick.current = true;
                }}
                options={orders.map((o) => ({ value: String(o.orderId), label: `#${o.orderId} · ${o.kanbanCode} · ${o.name}` }))}
              />
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="จุดงาน">
              {steps.map((x, i) => (
                <button key={x.seq} type="button" aria-pressed={x.seq === seq} className={`ws-chip ${x.seq === seq ? "is-on" : ""}`} onClick={() => setSeqSel(x.seq)}>
                  <b className={stationDone(i) ? "is-done" : ""}>{stationDone(i) ? "✓" : x.seq}</b>
                  {x.point}
                </button>
              ))}
            </div>
          </div>
        </Rise>

        {err && err.key === key && !s ? (
          <Card>
            <Empty>{err.msg}</Empty>
          </Card>
        ) : !s ? (
          <Loading />
        ) : (
          <Rise i={1}>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
              <Card className="xl:col-span-3" title={`KANBAN CARDS · จุดที่ ${seq}`} actions={<span className="font-mono text-xs font-bold text-ink-soft">ที่จุดนี้ {n0(s.queue)} ใบ · ผ่านแล้ว {n0(s.passed)}/{n0(cards)}</span>} clip={false} bodyClass="p-4">
                <div className="ws-stack">
                  {stack > 2 && <div className="ws-ghost" style={{ transform: "translate(12px,12px)" }} />}
                  {stack > 1 && <div className="ws-ghost" style={{ transform: "translate(6px,6px)", opacity: 0.8 }} />}
                  {s.current ? (
                    <div key={s.current.cardId} className="ws-card">
                      <span className="ws-img">
                        <PartImg partId={s.order.partId} className="size-full !text-3xl" />
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <b className="block font-mono text-base" style={{ color: "var(--info)" }}>{s.order.kanbanCode}</b>
                            <span className="block truncate text-sm font-semibold">{s.order.name}</span>
                          </div>
                          <span className="font-mono text-xl font-extrabold">{String(s.current.no).padStart(2, "0")}/{String(cards).padStart(2, "0")}</span>
                        </div>
                        <div className="mt-auto flex items-center justify-between gap-2">
                          <span className="inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-[11px] font-bold" style={{ color: C.run, background: "color-mix(in srgb, var(--success) 12%, var(--surface))" }}>
                            <span className="size-1.5 rounded-full" style={{ background: C.run }} /> จุด {seq} · {step?.point}
                          </span>
                          <span className="truncate font-mono text-[11px] font-bold text-ink-soft">{store ? "STORE" : "ZONE"} · {step?.zone}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="ws-card is-empty">{s.locked ? `รอจุดที่ ${seq - 1} ทำให้ครบก่อน (ค้าง ${n0(s.pendingBefore)} ใบ)` : "จุดนี้ทำครบทุกใบแล้ว ✓"}</div>
                  )}
                  {s.queue > 3 && s.current && <span className="ws-more">+{s.queue - 3}</span>}
                </div>

                <div className="rounded-2xl border border-line/60 bg-surface-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold">{step?.point} <span className="font-mono text-xs text-ink-soft">· {store ? "STORE" : "ZONE"} {step?.zone}</span></p>
                      <p className={`text-xs font-bold ${mode === "IDLE" && !s.locked ? "ws-pulse" : ""}`} style={{ color: statusColor }}>{statusText}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">RUN TIME</p>
                      <p className="font-mono text-4xl font-extrabold leading-none" style={{ color: C.run }}>{fmt(live("RUN"))}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                    {([["BREAK", live("BREAK"), C.brk], ["REPAIR", live("REPAIR"), C.repair], ["CHANGEOVER", live("CHANGEOVER"), C.co], ["LOST", live("IDLE"), C.idle]] as const).map(([l, v, c]) => (
                      <div key={l} className="rounded-xl border border-line/60 bg-surface px-3 py-2">
                        <p className="text-[10px] font-extrabold tracking-wide text-ink-soft">{l}</p>
                        <p className="font-mono text-lg font-extrabold" style={{ color: c }}>{fmt(v)}</p>
                      </div>
                    ))}
                  </div>
                  {mode === "IDLE" ? (
                    <button type="button" className="ws-btn is-solid mt-4 w-full" style={{ "--c": "var(--info)" } as React.CSSProperties} disabled={lock || !s.current} onClick={start}>
                      START<Key k="F" />
                    </button>
                  ) : (
                    <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-5">
                      <button type="button" className="ws-btn" style={{ "--c": C.run } as React.CSSProperties} disabled={lock || !s.current || mode !== "RUN"} onClick={() => update("FG")}>UPDATE FG<Key k="F" /></button>
                      <button type="button" className="ws-btn" style={{ "--c": C.repair } as React.CSSProperties} disabled={lock || !s.current || mode !== "RUN"} onClick={() => update("NG")}>UPDATE NG<Key k="N" /></button>
                      <button type="button" className="ws-btn" style={{ "--c": C.brk } as React.CSSProperties} disabled={lock || (mode !== "RUN" && mode !== "BREAK")} onClick={toggleBreak}>{mode === "BREAK" ? "ทำงานต่อ" : "BREAK"}<Key k="B" /></button>
                      <button type="button" className="ws-btn" style={{ "--c": C.repair } as React.CSSProperties} disabled={lock || (mode !== "RUN" && mode !== "REPAIR")} onClick={() => (mode === "REPAIR" ? finishRepair() : setRepairOpen(true))}>{mode === "REPAIR" ? "ซ่อมเสร็จ" : "แจ้งซ่อม"}<Key k="M" /></button>
                      <button type="button" className="ws-btn col-span-2 lg:col-span-1" style={{ "--c": C.co } as React.CSSProperties} disabled={lock || (mode !== "RUN" && mode !== "CHANGEOVER")} onClick={toggleCo}>{mode === "CHANGEOVER" ? "เปลี่ยนเสร็จ" : "เปลี่ยนรุ่น"}</button>
                    </div>
                  )}
                  {s.order.plannedStart && seq === 1 && (
                    <p className="mt-3 text-[11px] font-semibold text-ink-soft">แผนเริ่ม <span className="font-mono">{new Date(s.order.plannedStart).toLocaleString("th-TH", { hour12: false })}</span></p>
                  )}
                </div>
              </Card>

              <Card className="xl:col-span-2" title={`ประสิทธิภาพจุดที่ ${seq}`} bodyClass="space-y-4 p-4">
                <div className="grid grid-cols-3 gap-2">
                  {([["ประสิทธิภาพเวลา", `${eff}%`, C.run], ["FG / NG", `${n0(fg)} / ${n0(ng)}`, "var(--ink)"], ["YIELD", `${yld}%`, C.co]] as const).map(([l, v, c]) => (
                    <div key={l} className="rounded-xl border border-line/60 bg-surface-2 p-2.5">
                      <p className="text-[10px] font-bold text-ink-soft">{l}</p>
                      <p className="font-mono text-lg font-extrabold" style={{ color: c }}>{v}</p>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="mb-2 text-[11px] font-bold text-ink-soft">สัดส่วนเวลาทั้งหมด</p>
                  <Donut parts={[{ label: "ผลิต", value: tRun, color: C.run }, { label: "พัก", value: tBrk, color: C.brk }, { label: "ซ่อม", value: tRep, color: C.repair }, { label: "เปลี่ยนรุ่น", value: tCo, color: C.co }, { label: "สูญเสีย", value: tIdle, color: C.idle }]} />
                </div>
                <div>
                  <p className="mb-2 text-[11px] font-bold text-ink-soft">เวลาแยกประเภท</p>
                  <Bars parts={[["ผลิต", tRun, C.run], ["พัก", tBrk, C.brk], ["ซ่อม", tRep, C.repair], ["เปลี่ยนรุ่น", tCo, C.co], ["สูญเสีย", tIdle, C.idle]].map(([l, v, c]) => ({ label: l as string, value: v as number, display: fmt(v as number), color: c as string }))} />
                </div>
                <div>
                  <p className="mb-2 text-[11px] font-bold text-ink-soft">ผลผลิตทุกจุด (ใบที่ผ่าน)</p>
                  <Bars parts={steps.map((x, i) => ({ label: `จุด ${x.seq}`, value: s.passedPerStep[i] ?? 0, display: `${s.passedPerStep[i] ?? 0}/${cards}`, color: "var(--info)" }))} />
                </div>
                <p className="text-[11px] font-bold text-ink-soft">รอบเวลาเฉลี่ยต่อใบ <span className="font-mono text-ink">{fmt(cycle)}</span></p>
              </Card>
            </div>
          </Rise>
        )}
      </div>

      <Modal
        open={repairOpen}
        title="แจ้งซ่อม · เลือกสาเหตุที่เครื่องเดินต่อไม่ได้"
        onClose={() => setRepairOpen(false)}
        footer={
          <>
            <button type="button" className="ws-btn" style={{ "--c": "var(--ink-soft)" } as React.CSSProperties} onClick={() => setRepairOpen(false)}>ยกเลิก</button>
            <button type="button" className="ws-btn is-solid" style={{ "--c": C.repair } as React.CSSProperties} disabled={lock} onClick={startRepair}>แจ้งซ่อม</button>
          </>
        }
      >
        <p className="mb-3 text-xs font-bold text-ink-soft">{step?.point} · {step?.zone}</p>
        <div className="grid grid-cols-2 gap-2">
          {REASONS.map((r) => (
            <button key={r} type="button" aria-pressed={reason === r} className="ws-btn text-left" style={{ "--c": reason === r ? C.repair : "var(--ink-soft)" } as React.CSSProperties} onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        {reason === OTHER && (
          <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="ระบุปัญหา..." maxLength={150} className="mt-3 h-12 w-full rounded-xl border border-line px-3 text-sm" />
        )}
      </Modal>
    </PageBody>
  );
}
