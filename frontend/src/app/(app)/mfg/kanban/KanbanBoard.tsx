"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { mergeList } from "@/lib/liveRows";
import { n0, PartImg, Rise } from "./shared";
import { deptOf, groupOf } from "./zoneKey";
import "./board.css";

// 🗂 KANBAN › KANBAN BOARD (PLAN-production-floor.md S8) · API GET api/kanban/board?date= · live topic "kanban"
//   BY ZONE / BY GROUP (GROUP = part after the dash of ZoneCode DEPT-GROUP) · lanes (rows) = points of the zone (QUEUE, STORE buffers, workstations, FINAL)
//   default = today · a past day is read-only · สั่งผลิต / ปิดงาน / เรียกกลับ on a card or a whole stack (MFG_KANBAN_ASSIGN, enforced by the API: the board only sends dispatchTo / recall to those users)
//   open cards of earlier days stay on today's board (first column) until DONE
//   live answers keep the object of every unchanged card (memo cards do not render) and flash only the changed ones
type Status = "WAIT" | "RUN" | "HOLD" | "DONE";
type BCard = {
  cardId: number;
  orderId: number;
  no: number;
  total: number;
  kanbanCode: string;
  name: string;
  partId: number | null;
  partA: string | null;
  perBox: number;
  fg: number;
  ng: number;
  plannedStart: string | null;
  status: Status;
  zone: string;
  point: string | null;
  operator: string | null;
  step: number;
  dispatchTo: number | null;
  close: boolean;
  dispatchPoint: string | null;
  assignable: boolean;
  // เรียกกลับ: dispatched / assigned and not started yet
  recall: boolean;
};
type BZone = { code: string; name: string | null; points: { code: string; name: string | null; kind: string }[] };
type Board = { date: string; today: boolean; can: { assign: boolean }; truncated: boolean; zones: BZone[]; cards: BCard[] };

const ST: Record<Status, { label: string; cls: string }> = {
  WAIT: { label: "รอผลิต", cls: "is-wait" },
  RUN: { label: "กำลังผลิต", cls: "is-run" },
  HOLD: { label: "รอสั่งผลิต", cls: "is-hold" },
  DONE: { label: "DONE", cls: "is-done" },
};
const QUEUE = "";
const localDay = () => new Date().toLocaleDateString("sv-SE"); // yyyy-MM-dd of this device
const when = (s: string | null, day: string) => {
  if (!s) return "-";
  const d = new Date(s);
  const hm = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return s.slice(0, 10) === day ? hm : `${d.toLocaleDateString("en-GB").slice(0, 5)} ${hm}`;
};

type Act = { onDispatch: (s: Stack) => void; onRecall: (s: Stack) => void; onAssign: (c: BCard) => void; onDrop: (cardId: number, point: string) => void };

// ⏱ time grid (look of the WORKLOAD table, นนท์ 2026-12-03): columns = 30-minute slots of the day, the card sits in its planned-start slot
const SLOT = 30 * 60_000;
const slotOf = (t: number) => Math.floor(t / SLOT) * SLOT;
const hm = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dm = (t: number) => new Date(t).toLocaleDateString("en-GB").slice(0, 5);
const dayStart = (day: string) => new Date(`${day}T00:00:00`).getTime();
const RANK: Record<Status, number> = { RUN: 0, HOLD: 1, WAIT: 2, DONE: 3 };

/** live clock in its own component (ticks every second without re-rendering the board) */
function Clock() {
  const [t, setT] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setT(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => (clearTimeout(first), clearInterval(id));
  }, []);
  return <b className="font-mono">{t ? `${new Date(t).toLocaleDateString("en-GB")} : ${new Date(t).toLocaleTimeString("en-GB")}` : "--"}</b>;
}

// cards of one order in the same slot / machine / state / step = ONE stacked card "x N ใบ" · สั่งผลิต / เรียกกลับ act on the whole stack, ASSIGN / drag on its first card
type Stack = { key: string; cards: BCard[]; late: boolean };
const stackText = (s: Stack) => (s.cards.length > 1 ? `${s.cards.length} ใบ (ใบที่ ${s.cards[0].no}–${s.cards[s.cards.length - 1].no}/${s.cards[0].total})` : `ใบที่ ${s.cards[0].no}/${s.cards[0].total}`);
const sameStack = (a: Stack, b: Stack) => a.late === b.late && a.cards.length === b.cards.length && a.cards.every((c, i) => c === b.cards[i]);

type CardProps = { s: Stack; day: string; canAct: boolean; canRecall: boolean; act: Act };
const KCard = memo(
  function KCard({ s, day, canAct, canRecall, act }: CardProps) {
    const c = s.cards[0];
    const n = s.cards.length;
    const fg = s.cards.reduce((a, x) => a + x.fg, 0);
    const box = s.cards.reduce((a, x) => a + x.perBox, 0);
    const ng = s.cards.reduce((a, x) => a + x.ng, 0);
    const pct = box ? Math.min(100, Math.round((fg / box) * 100)) : 0;
    const drag = canAct && c.assignable;
    // live: a changed stack flashes once (not on first paint)
    const el = useRef<HTMLDivElement>(null);
    const seen = useRef(false);
    useEffect(() => {
      if (!seen.current) return void (seen.current = true);
      const e = el.current;
      if (!e) return;
      e.classList.remove("live-flash");
      void e.offsetWidth;
      e.classList.add("live-flash");
    }, [s]);
    return (
      <div
        ref={el}
        data-card={c.cardId}
        className={`kbb-card ${s.late ? "is-late" : ST[c.status].cls} ${n > 1 ? "is-stack" : ""} ${drag ? "cursor-grab" : ""}`}
        title={`${c.kanbanCode} · ${s.late ? "เลยเวลาเริ่มตามแผน ยังไม่เริ่มผลิต" : ST[c.status].label} · เริ่มตามแผน ${when(c.plannedStart, day)}`}
        draggable={drag}
        onDragStart={drag ? (e) => { e.dataTransfer.setData("text/kbb-card", String(c.cardId)); e.dataTransfer.effectAllowed = "move"; } : undefined}
        onAnimationEnd={(e) => e.target === e.currentTarget && e.animationName === "live-flash" && e.currentTarget.classList.remove("live-flash")}
      >
        <span className="kbb-x">{n > 1 ? `x${n} ใบ` : `${c.no}/${c.total}`}</span>
        <div className="flex items-center gap-2 pr-9">
          <span className="kbb-img">
            <PartImg partId={c.partId} className="size-full !text-lg" />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block truncate font-mono text-[12px]">{c.kanbanCode}</b>
            <small className="block truncate">{c.partA || c.name}</small>
          </div>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="kb-track flex-1">
            <span className="kb-fill block" style={{ width: `${pct}%` }} />
          </span>
          <b className="font-mono text-[10.5px]">
            {n0(fg)}/{n0(box)}
          </b>
        </div>
        <div className="kbb-meta">
          <span className="kbb-st">{s.late ? "เลยเวลา" : ST[c.status].label}</span>
          <span title="เริ่มตามแผน">⏱ {when(c.plannedStart, day)}</span>
          {n > 1 && <span>ใบ {s.cards[0].no}–{s.cards[n - 1].no}/{c.total}</span>}
          {ng > 0 && <span className="text-danger">NG {n0(ng)}</span>}
        </div>
        {c.operator && <p className="kbb-op">👤 {c.operator}</p>}
        {drag && (
          <button type="button" className="kbb-go" onClick={() => act.onAssign(c)}>
            ASSIGN{c.point && <small> · {c.point}</small>}
          </button>
        )}
        {canAct && c.dispatchTo != null && (
          <button type="button" className="kbb-go" onClick={() => act.onDispatch(s)}>
            {c.close ? "ปิดงาน" : "สั่งผลิต"}
            {n > 1 && ` ทั้งหมด ${n} ใบ`}
            {c.dispatchPoint && <small> → {c.dispatchPoint}</small>}
          </button>
        )}
        {canRecall && c.recall && (
          <button type="button" className="kbb-go is-back" onClick={() => act.onRecall(s)}>
            เรียกกลับ{n > 1 && ` ทั้งหมด ${n} ใบ`}
          </button>
        )}
      </div>
    );
  },
  (a, b) => sameStack(a.s, b.s) && a.day === b.day && a.canAct === b.canAct && a.canRecall === b.canRecall && a.act === b.act,
);

type Row = { key: string; label: string; tag?: string; cards: BCard[] };

const ZoneBlock = memo(function ZoneBlock({ z, cards, day, canAct, canRecall, act, slots, nowSlot }: { z: BZone; cards: BCard[]; day: string; canAct: boolean; canRecall: boolean; act: Act; slots: number[]; nowSlot: number | null }) {
  const rows = useMemo(() => {
    const by = new Map<string, BCard[]>();
    for (const c of cards) by.set(c.point ?? QUEUE, [...(by.get(c.point ?? QUEUE) ?? []), c]);
    const known = new Set(z.points.map((p) => p.code));
    const out: Row[] = [];
    if (by.has(QUEUE)) out.push({ key: QUEUE, label: "QUEUE", tag: "รอเครื่อง", cards: by.get(QUEUE)! });
    // STORE buffers first (a full box waits there before the point), then workstations, FINAL last
    for (const k of [...by.keys()].filter((k) => k !== QUEUE && !known.has(k)).sort()) out.push({ key: k, label: k, tag: "BUFFER", cards: by.get(k)! });
    for (const p of [...z.points].sort((a, b) => Number(a.kind === "FINAL") - Number(b.kind === "FINAL") || a.code.localeCompare(b.code)))
      out.push({ key: p.code, label: p.code, tag: p.kind === "FINAL" ? "FINAL" : undefined, cards: by.get(p.code) ?? [] });
    return out;
  }, [z, cards]);

  // stacks per row and column (older / later than the window = first / last column; no planned time = first column)
  const cells = useMemo(() => {
    if (slots.length === 0) return rows.map(() => [] as Stack[][]);
    const first = slots[0];
    const last = slots[slots.length - 1];
    const colOf = (c: BCard) => (c.plannedStart ? Math.round((Math.min(last, Math.max(first, slotOf(new Date(c.plannedStart).getTime()))) - first) / SLOT) : 0);
    return rows.map((r) => {
      const m = new Map<string, Stack & { col: number }>();
      for (const c of [...r.cards].sort((a, b) => a.orderId - b.orderId || a.no - b.no)) {
        const col = colOf(c);
        const late = nowSlot != null && c.status === "WAIT" && !!c.plannedStart && slotOf(new Date(c.plannedStart).getTime()) < nowSlot;
        const k = `${c.orderId}|${col}|${c.status}|${late}|${c.step}|${c.dispatchTo}|${c.dispatchPoint}|${c.assignable}|${c.recall}|${c.close}|${c.operator}`;
        const s = m.get(k);
        if (s) s.cards.push(c);
        else m.set(k, { key: k, cards: [c], late, col });
      }
      const byCol: Stack[][] = slots.map(() => []);
      for (const s of m.values()) byCol[s.col].push(s);
      for (const list of byCol) list.sort((a, b) => RANK[a.cards[0].status] - RANK[b.cards[0].status] || a.cards[0].orderId - b.cards[0].orderId);
      return byCol;
    });
  }, [rows, slots, nowSlot]);

  // opens at NOW (today) or at the first card (another day)
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const firstUsed = Math.min(...cells.map((r) => r.findIndex((l) => l.length > 0)).filter((i) => i >= 0), slots.length - 1);
    const target = nowSlot ?? slots[Math.max(0, firstUsed)];
    scrollToSlot(scroller.current, target, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  // the axis grew / shrank at its start (an earlier card came or went): keep the same times on screen (no jump)
  const firstSlot = useRef({ t: slots[0], day });
  useLayoutEffect(() => {
    const el = scroller.current;
    const old = firstSlot.current;
    firstSlot.current = { t: slots[0], day };
    if (old.day !== day) return; // another day: the [day] effect above already placed it
    const th = el?.querySelector<HTMLElement>("th[data-slot]");
    if (el && th && old.t != null && old.t !== slots[0]) el.scrollLeft += ((old.t - slots[0]) / SLOT) * th.offsetWidth;
  }, [slots, day]);

  return (
    <section className="kbb-zone">
      <h3>
        <span>{z.code}</span>
        {z.name && <i>{z.name}</i>}
        <b>{n0(cards.length)} ใบ</b>
      </h3>
      <div ref={scroller} className="kbt-scroll">
        <table className="kbt">
          <thead>
            <tr>
              <th className="kbt-stick kbt-corner">MACHINE</th>
              {slots.map((t, i) => (
                <th key={t} data-slot={t} className={t === nowSlot ? "is-now" : nowSlot != null && t < nowSlot ? "is-past" : ""}>
                  {(i === 0 || hm(t) === "00:00") && <span className="kbt-day">{dm(t)}</span>}
                  {hm(t)}
                  {t === nowSlot && <span className="kbt-now">NOW</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => {
              const drop = canAct && r.key !== QUEUE && r.tag !== "BUFFER";
              return (
                <tr
                  key={r.key}
                  className={r.tag === "BUFFER" ? "is-buffer" : ""}
                  // desktop: drop a queued card on a machine row = ASSIGN (the API checks zone / not started)
                  onDragOver={drop ? (e) => e.dataTransfer.types.includes("text/kbb-card") && e.preventDefault() : undefined}
                  onDrop={drop ? (e) => { const id = Number(e.dataTransfer.getData("text/kbb-card")); if (id) act.onDrop(id, r.key); } : undefined}
                >
                  <th scope="row" className="kbt-stick kbt-name">
                    <span className="font-mono">{r.label}</span>
                    {r.tag && <em>{r.tag}</em>}
                    <small>{n0(r.cards.length)} ใบ</small>
                  </th>
                  {slots.map((t, i) => (
                    <td key={t} className={t === nowSlot ? "is-now" : nowSlot != null && t < nowSlot ? "is-past" : ""}>
                      {cells[ri][i]?.map((s) => (
                        <KCard key={s.key} s={s} day={day} canAct={canAct} canRecall={canRecall} act={act} />
                      ))}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
});

/** nearest scrolling ancestor (the app's main panel) or the page itself */
function scrollParent(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

/** scroll one zone table so the slot is the first column after the sticky MACHINE column */
function scrollToSlot(el: HTMLElement | null, t: number, smooth = true) {
  const th = el?.querySelector<HTMLElement>(`[data-slot="${t}"]`);
  const stick = el?.querySelector<HTMLElement>(".kbt-corner");
  if (el && th) el.scrollTo({ left: th.offsetLeft - (stick?.offsetWidth ?? 0), behavior: smooth ? "smooth" : "auto" });
}

export default function KanbanBoard() {
  const dlg = useDialogs();
  const toast = useToast();
  const { me } = useAuth();
  const [date, setDate] = useState(""); // "" = today
  const [by, setBy] = useState<"zone" | "group">("zone");
  const [zone, setZone] = useState("ALL");
  const [data, setData] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = useRef(false);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const b = await api<Board>("/kanban/board", { query: date ? { date } : undefined });
      if (id !== reqId.current) return;
      // unchanged cards keep their object -> only changed stacks re-render (and flash themselves)
      setData((prev) => (prev && prev.date === b.date ? mergeList(prev, b, "cards", (x) => x.cardId) : b));
      setErr(null);
    } catch (e) {
      if (id === reqId.current) setErr((e as Error).message);
    }
  }, [date]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["kanban"], load);

  // one confirm + one POST per press: busy is taken BEFORE the dialog, so a double click cannot send twice (the API re-checks every card under lock too)
  const run = useCallback(
    async (title: string, message: string, ok: string, send: () => Promise<{ message: string }>, danger = false) => {
      if (busy.current) return;
      busy.current = true;
      try {
        if (!(await dlg.confirm({ title, message, ok, danger }))) return;
        toast.show(title, (await send()).message, "ok");
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      } finally {
        busy.current = false;
        load();
      }
    },
    [dlg, toast, load],
  );
  const onDispatch = useCallback(
    (s: Stack) => {
      const c = s.cards[0];
      if (c.dispatchTo == null) return;
      const title = c.close ? "ปิดงาน" : "สั่งผลิต";
      const text = c.close ? `ปิดการ์ด ${c.kanbanCode} ${stackText(s)} (ครบทุกจุดแล้ว) ?` : `ส่งการ์ด ${c.kanbanCode} ${stackText(s)} ไปผลิตที่ ${c.dispatchPoint} ?`;
      run(title, text, title, () =>
        s.cards.length > 1
          ? api(`/mfg/kanban/orders/${c.orderId}/dispatch`, { method: "POST", body: { fromStep: c.step, toStep: c.dispatchTo, cardIds: s.cards.map((x) => x.cardId) } })
          : api(`/mfg/kanban/cards/${c.cardId}/dispatch`, { method: "POST", body: { toStep: c.dispatchTo } }),
      );
    },
    [run],
  );
  const onRecall = useCallback(
    (s: Stack) => {
      const c = s.cards[0];
      run("เรียกกลับ", `เรียกการ์ด ${c.kanbanCode} ${stackText(s)} กลับไปที่เดิม (BUFFER / QUEUE) ? ทำได้เฉพาะใบที่ยังไม่เริ่มผลิต`, "เรียกกลับ", () =>
        s.cards.length > 1
          ? api(`/mfg/kanban/orders/${c.orderId}/recall`, { method: "POST", body: { step: c.step, cardIds: s.cards.map((x) => x.cardId) } })
          : api(`/mfg/kanban/cards/${c.cardId}/recall`, { method: "POST" }),
        true,
      );
    },
    [run],
  );

  // ASSIGN: pick a machine of the card's zone (button) or drop on its column (desktop)
  const [assign, setAssign] = useState<{ c: BCard; point: string } | null>(null);
  // read in the drop handler so `act` stays stable (memo zone blocks do not re-render on each live refresh)
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const doAssign = useCallback(
    async (cardId: number, point: string) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const r = await api<{ message: string }>(`/mfg/kanban/cards/${cardId}/assign`, { method: "POST", body: { pointCode: point } });
        toast.show("ASSIGN", r.message, "ok");
        setAssign(null);
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      } finally {
        busy.current = false;
        load();
      }
    },
    [toast, load],
  );
  const act = useMemo<Act>(
    () => ({
      onDispatch,
      onRecall,
      onAssign: (c) => setAssign({ c, point: c.point ?? "" }),
      onDrop: (id, point) => {
        const c = dataRef.current?.cards.find((x) => x.cardId === id);
        if (c?.assignable && c.point !== point) doAssign(id, point);
      },
    }),
    [onDispatch, onRecall, doAssign],
  );
  const assignOpts = useMemo(() => {
    const z = assign ? data?.zones.find((x) => x.code === assign.c.zone) : null;
    return (z?.points ?? []).map((p) => ({ value: p.code, label: p.name ? `${p.code} · ${p.name}` : p.code }));
  }, [assign, data]);

  const day = data?.date ?? localDay();
  const today = data?.today ?? !date;
  const canAct = !!data?.can.assign && today;
  const canRecall = (canAct || !!me?.can.mfgKanbanRecall) && today; // recall has its own right (MFG_KANBAN_RECALL), allowed server-side without assign

  // NOW column moves every 30 minutes: re-check twice a minute (today only)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  // today's board always has NOW (also when this device passed midnight before the server answered with the new day)
  const nowSlot = today ? slotOf(now) : null;
  // midnight: a board left open on "today" reloads itself into the new day (นนท์ 2026-12-04: opened at 00:30 and saw 16:00)
  //   once per 30-s tick at most (a device clock ahead of the server must not hammer the API)
  const rolled = useRef(0);
  useEffect(() => {
    if (date || !data?.today || data.date === new Date(now).toLocaleDateString("sv-SE") || rolled.current === now) return;
    rolled.current = now;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [now, date, data, load]);

  // zones that have cards (or the picked zone) · BY GROUP = sections per GROUP, BY ZONE = one section per zone
  const blocks = useMemo(() => {
    if (!data) return [];
    const m = new Map<string, BCard[]>();
    for (const c of data.cards) m.set(c.zone, [...(m.get(c.zone) ?? []), c]);
    const zones = new Map(data.zones.map((z) => [z.code, z]));
    for (const k of m.keys()) if (!zones.has(k)) zones.set(k, { code: k, name: null, points: [] });
    return [...zones.values()]
      .filter((z) => (zone === "ALL" ? m.has(z.code) : z.code === zone))
      .sort((a, b) => (by === "group" ? groupOf(a.code).localeCompare(groupOf(b.code)) : 0) || a.code.localeCompare(b.code))
      .map((z) => ({ z, cards: m.get(z.code) ?? [] }));
  }, [data, zone, by]);

  // one time axis for every zone
  //   today = the whole day + open cards of up to one day back (scroll left to see them) + NOW · the start stays put while time passes (no jumps)
  //   another day = 08:00-17:00 + that day's cards, inside the day
  const slots = useMemo(() => {
    const d0 = dayStart(day);
    const ts = blocks.flatMap((b) => b.cards).map((c) => (c.plannedStart ? slotOf(new Date(c.plannedStart).getTime()) : NaN)).filter(Number.isFinite);
    let a: number, z: number;
    if (nowSlot != null) {
      a = Math.max(d0 - 48 * SLOT, Math.min(d0, nowSlot, ...ts));
      z = Math.max(d0 + 47 * SLOT, nowSlot + 4 * SLOT); // later cards sit in the last column
    } else {
      a = Math.max(d0, Math.min(d0 + 16 * SLOT, ...ts));
      z = Math.min(d0 + 47 * SLOT, Math.max(a, d0 + 34 * SLOT, ...ts));
    }
    return Array.from({ length: (z - a) / SLOT + 1 }, (_, i) => a + i * SLOT);
  }, [blocks, day, nowSlot]);
  const toNow = useCallback((smooth = true) => {
    if (nowSlot != null) document.querySelectorAll<HTMLElement>(".kbt-scroll").forEach((el) => scrollToSlot(el, nowSlot, smooth));
  }, [nowSlot]);

  // 🔁 SHOW (TV monitor, like Store SHOW PRODUCTION): every zone follows NOW + the page glides down through the zones and starts over
  //    wheel / touch / key = pause 5 s · remembered on this device
  const [show, setShow] = useState(() => {
    try {
      return localStorage.getItem("kbb.show") === "1";
    } catch {
      return false;
    }
  });
  const flipShow = (v: boolean) => {
    setShow(v);
    try {
      localStorage.setItem("kbb.show", v ? "1" : "0");
    } catch {}
  };
  useEffect(() => {
    if (show && today) toNow();
  }, [show, today, toNow]);
  const pageRef = useRef<HTMLDivElement>(null);
  const ready = !!data;
  useEffect(() => {
    if (!show || !ready) return;
    const sc = scrollParent(pageRef.current);
    let pause = performance.now() + 1500;
    let pos = sc.scrollTop;
    let last = performance.now();
    let raf = 0;
    const hold = () => {
      pause = performance.now() + 5000;
    };
    const opts = { passive: true } as const;
    sc.addEventListener("wheel", hold, opts);
    sc.addEventListener("touchstart", hold, opts);
    sc.addEventListener("pointerdown", hold, opts);
    window.addEventListener("keydown", hold);
    const step = (t: number) => {
      const dt = Math.min(100, t - last);
      last = t;
      if (t < pause) pos = sc.scrollTop;
      else {
        const end = sc.scrollHeight - sc.clientHeight;
        if (end <= 1) pos = 0;
        else if (pos >= end - 1) {
          // bottom: wait, then back to the top
          pos = 0;
          pause = t + 4000;
          sc.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          pos = Math.min(end, pos + dt * 0.03); // 30 px / s
          sc.scrollTop = pos;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      sc.removeEventListener("wheel", hold);
      sc.removeEventListener("touchstart", hold);
      sc.removeEventListener("pointerdown", hold);
      window.removeEventListener("keydown", hold);
    };
  }, [show, ready]);

  const sections = useMemo(() => {
    if (by === "zone") return blocks.map((b) => ({ key: b.z.code, title: null as string | null, items: [b] }));
    const g = new Map<string, typeof blocks>();
    for (const b of blocks) g.set(groupOf(b.z.code), [...(g.get(groupOf(b.z.code)) ?? []), b]);
    return [...g].map(([k, items]) => ({ key: k, title: k, items }));
  }, [blocks, by]);

  const zoneOpts = useMemo(() => [{ value: "ALL", label: "ALL ZONES" }, ...(data?.zones ?? []).map((z) => ({ value: z.code, label: z.code + (z.name ? ` · ${z.name}` : "") }))], [data]);
  const total = data?.cards.length ?? 0;
  const dateLabel = today ? "TODAY" : new Date(`${day}T00:00:00`).toLocaleDateString("en-GB");

  return (
    <PageBody className="md-gray md-partner kb">
      <PageHeader icon="/icons/DashboardChart.png" title="KANBAN BOARD" subtitle="KANBAN · การ์ดตาม ZONE / GROUP และจุดงาน · แสดงงานของวันนี้ (เลือกวันอื่นเพื่อดูย้อนหลัง)" />
      {!data ? (
        err ? <Empty>
          โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่
          <br />
          <button type="button" className="fill-btn is-sm mt-3" onClick={() => void load()}>
            RETRY
          </button>
        </Empty> : <Loading />
      ) : (
        <div ref={pageRef} className="flex flex-col gap-4">
          {err && <p className="kbb-warn" role="status">ข้อมูลอาจไม่ล่าสุด · เชื่อมต่อไม่ได้ ลองใหม่อัตโนมัติเมื่อมีการอัพเดท</p>}
          <Rise>
            <div className="kbb-tools">
              <div className="flex gap-2" role="group" aria-label="จัดกลุ่ม">
                {(["zone", "group"] as const).map((v) => (
                  <button key={v} type="button" className={`fill-btn is-sm ${by === v ? "is-on" : ""}`} aria-pressed={by === v} onClick={() => setBy(v)}>
                    {v === "zone" ? "BY ZONE" : "BY GROUP"}
                  </button>
                ))}
              </div>
              <div className="kbb-sel">
                <Select value={zone} onChange={setZone} ariaLabel="ZONE" options={zoneOpts} />
              </div>
              <label className="kbb-date">
                <span>DATE</span>
                <input type="date" value={date || localDay()} max={localDay()} onChange={(e) => setDate(!e.target.value || e.target.value >= localDay() ? "" : e.target.value)} />
              </label>
              {!today && (
                <button type="button" className="kbb-btn" onClick={() => setDate("")}>
                  ● TODAY
                </button>
              )}
              <span className={`kbb-badge ${today ? "" : "is-past"}`}>{today ? "LIVE · TODAY" : `ย้อนหลัง · ดูอย่างเดียว · ${dateLabel}`}</span>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-2 text-[12px] font-extrabold text-ink-soft">
                {today && (
                  <button type="button" className="kbb-btn" onClick={() => toNow()} title="เลื่อนทุกตารางไปช่วงเวลาปัจจุบัน">
                    ● NOW
                  </button>
                )}
                <button type="button" onClick={() => flipShow(!show)} className="kbb-show" aria-pressed={show} title="โหมดจอมอนิเตอร์: ตารางตามเวลาปัจจุบัน + เลื่อนหน้าลงวนอัตโนมัติ (หมุนล้อ / แตะ = หยุด 5 วินาที)">
                  SHOW
                  <span className={`kbb-sw ${show ? "is-on" : ""}`}>
                    <i />
                    <b>{show ? "ON" : "OFF"}</b>
                  </span>
                </button>
                <span className="kbb-clock">
                  DATE : <Clock />
                </span>
                <span>{n0(total)} ใบ</span>
              </span>
            </div>
          </Rise>
          {data.truncated && <p className="kbb-warn">แสดงเฉพาะ 1,500 ใบแรก กรุณาเลือกวันที่ที่แคบลง</p>}
          {sections.length === 0 ? (
            <Empty>{zone === "ALL" ? (today ? "วันนี้ยังไม่มีการ์ดที่ต้องผลิต" : "ไม่มีการ์ดในวันที่เลือก") : `ไม่มีการ์ดใน ZONE ${zone}`}</Empty>
          ) : (
            sections.map((s, i) => (
              <Rise key={s.key} i={Math.min(i + 1, 5)}>
                <div className="kbb-group">
                  {s.title && (
                    <h2>
                      GROUP <span>{s.title}</span>
                      <i>{[...new Set(s.items.map((b) => deptOf(b.z.code)))].join(" · ")}</i>
                    </h2>
                  )}
                  {s.items.map((b) => (
                    <ZoneBlock key={b.z.code} z={b.z} cards={b.cards} day={day} canAct={canAct} canRecall={canRecall} act={act} slots={slots} nowSlot={nowSlot} />
                  ))}
                </div>
              </Rise>
            ))
          )}
          <div className="kbb-legend">
            {(Object.keys(ST) as Status[]).map((s) => (
              <span key={s}>
                <i className={`kbb-dot ${ST[s].cls}`} /> {ST[s].label}
              </span>
            ))}
            <span>
              <i className="kbb-dot is-late" /> เลยเวลา · ยังไม่เริ่ม
            </span>
            <span>คอลัมน์สีม่วง = ช่วงเวลาปัจจุบัน (30 นาที) · การ์ดซ้อน x N = ใบของ Kanban เดียวกันในช่วงเวลาเดียวกัน (สั่งผลิต / เรียกกลับ = ทั้งกอง · ASSIGN / ลาก = ทีละใบ เริ่มจากใบแรก)</span>
            <span>BUFFER = STORE-SUB / STORE-FG · กล่องเต็มรอสั่งผลิต</span>
            <span>QUEUE = รอหัวหน้ามอบหมายเครื่อง (ASSIGN)</span>
          </div>
        </div>
      )}
      <Modal
        open={!!assign}
        title={assign ? `ASSIGN · ${assign.c.kanbanCode} ใบที่ ${assign.c.no}/${assign.c.total}` : ""}
        onClose={() => setAssign(null)}
        footer={
          <>
            <button type="button" className="kbb-btn" onClick={() => setAssign(null)}>
              ยกเลิก
            </button>
            <button type="button" className="kbb-go" disabled={!assign?.point} onClick={() => assign && doAssign(assign.c.cardId, assign.point)}>
              ASSIGN
            </button>
          </>
        }
      >
        <p className="mb-2 text-xs font-bold text-ink-soft">เลือกเครื่องใน ZONE {assign?.c.zone} · ย้ายเครื่องได้จนกว่าจะเริ่มผลิต</p>
        {assignOpts.length ? (
          <Select value={assign?.point ?? ""} onChange={(v) => setAssign((a) => (a ? { ...a, point: v } : a))} ariaLabel="เครื่อง" options={[{ value: "", label: "— เลือกเครื่อง —" }, ...assignOpts]} />
        ) : (
          <Empty>ZONE นี้ยังไม่มีสถานีงานที่เปิดใช้งาน</Empty>
        )}
      </Modal>
    </PageBody>
  );
}
