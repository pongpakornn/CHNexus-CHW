"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { mergeList } from "@/lib/liveRows";
import { n0, PartImg, Rise, SETUP_TYPE, TypePill } from "./shared";
import { deptOf, groupOf } from "./zoneKey";
import { barPct, trackIds, type Status } from "./boardRules";
import { addDays, buildRows, PP_OTHER, PP_ZONES, ppIndex, QUEUE, weekDays, weekStart } from "./boardGroups";
import { dayHead, WeekBlock, type WCard } from "./BoardWeek";
import { BoardHistory, CardDetail } from "./BoardDetail";
import "./board.css";

// 🗂 KANBAN › KANBAN BOARD (PLAN-production-floor.md S8) · API GET api/kanban/board?date= (DAY) or ?from=&days=7 (WEEK, one request) · live topic "kanban"
//   BY PRODUCTION PLAN (default, remembered per user: PRESS 1 · PRESS 2 · ASSEMBLY · PIPE PART · PIPE ASSY · PAINT PART · QC · OTHER) / BY ZONE / BY GROUP (GROUP = part after the dash of ZoneCode DEPT-GROUP) ·
//   DAY | WEEK: WEEK = Monday-Sunday of the chosen date, 7 day columns of compact chips (BoardWeek.tsx), click a day header = DAY view of that date · lanes (rows) = points of the zone (QUEUE, STORE buffers, workstations, FINAL)
//   default = today · a past day is read-only · สั่งผลิต / ปิดงาน / เรียกกลับ on a card or a whole stack (MFG_KANBAN_ASSIGN, enforced by the API: the board only sends dispatchTo / recall to those users)
//   open cards of earlier days stay on today's board (first column) until DONE
//   live answers keep the object of every unchanged card (memo cards do not render) and flash only the changed ones
//   every zone grid shares ONE horizontal position (scroll one = all move · Shift + wheel anywhere on the board) · opens at NOW
//   TRACK = pick a Kanban: its cards glow and the board follows them when they move · card click = detail · HISTORY = finished cards
type BCard = {
  cardId: number;
  orderId: number;
  no: number;
  total: number;
  kanbanCode: string;
  kanbanType?: string;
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
  doneAt: string | null;
  dispatchTo: number | null;
  close: boolean;
  dispatchPoint: string | null;
  assignable: boolean;
  // เรียกกลับ: dispatched / assigned and not started yet
  recall: boolean;
};
type BZone = { code: string; name: string | null; points: { code: string; name: string | null; kind: string }[] };
type Board = { date: string; days?: number; today: boolean; can: { assign: boolean }; truncated: boolean; zones: BZone[]; cards: BCard[] };

const ST: Record<Status, { label: string; cls: string }> = {
  WAIT: { label: "รอผลิต", cls: "is-wait" },
  RUN: { label: "กำลังผลิต", cls: "is-run" },
  HOLD: { label: "รอสั่งผลิต", cls: "is-hold" },
  WAITING: { label: "WAITING · รอปิดงาน", cls: "is-waiting" },
  DONE: { label: "เสร็จ", cls: "is-done" },
};
const ppRank = (zone: string) => (ppIndex(zone) < 0 ? 99 : ppIndex(zone)); // PRODUCTION PLAN order, OTHER last
const localDay = () => new Date().toLocaleDateString("sv-SE"); // yyyy-MM-dd of this device
const when = (s: string | null, day: string) => {
  if (!s) return "-";
  const d = new Date(s);
  const hm = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return s.slice(0, 10) === day ? hm : `${d.toLocaleDateString("en-GB").slice(0, 5)} ${hm}`;
};

type Act = { onDispatch: (s: Stack) => void; onRecall: (s: Stack) => void; onAssign: (c: BCard) => void; onDrop: (cardId: number, point: string) => void; onOpen: (s: Stack) => void };

// ⏱ time grid (look of the WORKLOAD table, นนท์ 2026-12-03): columns = 30-minute slots of the day, the card sits in its planned-start slot
const SLOT = 30 * 60_000;
const slotOf = (t: number) => Math.floor(t / SLOT) * SLOT;
const hm = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dm = (t: number) => new Date(t).toLocaleDateString("en-GB").slice(0, 5);
const dayStart = (day: string) => new Date(`${day}T00:00:00`).getTime();
const RANK: Record<Status, number> = { WAITING: 0, RUN: 1, HOLD: 2, WAIT: 3, DONE: 4 };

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

type CardProps = { s: Stack; day: string; canAct: boolean; canRecall: boolean; act: Act; hit: boolean };
const KCard = memo(
  function KCard({ s, day, canAct, canRecall, act, hit }: CardProps) {
    const c = s.cards[0];
    const n = s.cards.length;
    const box = s.cards.reduce((a, x) => a + x.perBox, 0);
    const ng = s.cards.reduce((a, x) => a + x.ng, 0);
    const pct = barPct(c.status, c.step, s.cards.reduce((a, x) => a + x.fg, 0), box);
    // a finished step shows a full box (its pcs live on the step before)
    const fg = pct === 100 ? box : s.cards.reduce((a, x) => a + x.fg, 0);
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
        className={`kbb-card ${s.late ? "is-late" : ST[c.status].cls} ${n > 1 ? "is-stack" : ""} ${hit ? "is-track" : ""} ${drag ? "cursor-grab" : "cursor-pointer"}`}
        title={`${c.kanbanCode} · ${s.late ? "เลยเวลาเริ่มตามแผน ยังไม่เริ่มผลิต" : ST[c.status].label} · เริ่มตามแผน ${when(c.plannedStart, day)} · คลิกดูรายละเอียด`}
        draggable={drag}
        onDragStart={drag ? (e) => { e.dataTransfer.setData("text/kbb-card", String(c.cardId)); e.dataTransfer.effectAllowed = "move"; } : undefined}
        onClick={(e) => !(e.target as HTMLElement).closest("button") && act.onOpen(s)}
        onAnimationEnd={(e) => e.target === e.currentTarget && e.animationName === "live-flash" && e.currentTarget.classList.remove("live-flash")}
      >
        <span className="kbb-x">{n > 1 ? `x${n} ใบ` : `${c.no}/${c.total}`}</span>
        <button type="button" className="kbb-open" onClick={() => act.onOpen(s)} aria-label={`รายละเอียด ${c.kanbanCode} ${stackText(s)}`}>
          <span className="kbb-img">
            <PartImg partId={c.partId} className="size-full !text-lg" />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block truncate font-mono text-[12px]">
              {c.kanbanCode}
              {c.kanbanType === SETUP_TYPE && <TypePill type={SETUP_TYPE} className="ml-1 align-middle !text-[9.5px]" />}
            </b>
            <small className="block truncate">{c.partA || c.name}</small>
          </span>
        </button>
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="kb-track flex-1">
            <span className="kb-fill block" style={{ width: `${pct}%` }} />
          </span>
          <b className="font-mono text-[10.5px]">
            {n0(fg)}/{n0(box)}
          </b>
        </div>
        <div className="kbb-meta">
          <span className="kbb-st">{s.late ? "เลยเวลา" : c.kanbanType === SETUP_TYPE && c.status !== "DONE" && c.status !== "WAITING" ? `SETUP · ${ST[c.status].label}` : ST[c.status].label}</span>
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
  (a, b) => sameStack(a.s, b.s) && a.day === b.day && a.canAct === b.canAct && a.canRecall === b.canRecall && a.act === b.act && a.hit === b.hit,
);

type ZoneProps = { z: BZone; cards: BCard[]; day: string; canAct: boolean; canRecall: boolean; act: Act; slots: number[]; nowSlot: number | null; hits: Set<number>; sx: { current: number } };
const ZoneBlock = memo(function ZoneBlock({ z, cards, day, canAct, canRecall, act, slots, nowSlot, hits, sx }: ZoneProps) {
  const rows = useMemo(() => buildRows(z, cards), [z, cards]);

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

  // a zone that appears takes the board's shared horizontal position (the board places / syncs it after that)
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = sx.current;
  }, [sx]);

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
                        <KCard key={s.key} s={s} day={day} canAct={canAct} canRecall={canRecall} act={act} hit={hits.size > 0 && s.cards.some((x) => hits.has(x.cardId))} />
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

/** scrollLeft that puts slot t right after the sticky MACHINE column of a zone grid (measured on screen, no offsetParent guessing) */
function slotX(el: HTMLElement, t: number) {
  const th = el.querySelector<HTMLElement>(`th[data-slot="${t}"]`);
  const stick = el.querySelector<HTMLElement>(".kbt-corner");
  return th ? el.scrollLeft + th.getBoundingClientRect().left - el.getBoundingClientRect().left - el.clientLeft - (stick?.offsetWidth ?? 0) : null;
}

export default function KanbanBoard() {
  const dlg = useDialogs();
  const toast = useToast();
  const { me } = useAuth();
  const [date, setDate] = useState(""); // "" = today
  const BYS = ["pp", "zone", "group"] as const;
  type By = (typeof BYS)[number];
  // BY choice is remembered per user (localStorage may be blocked: try / catch) · read at first render (no PP flash) · until `me` is known only READ (anonymous key), never save
  const readBy = (k: string): By | null => {
    try {
      const v = typeof window === "undefined" ? null : localStorage.getItem(k);
      return BYS.find((x) => x === v) ?? null;
    } catch { return null; }
  };
  const [by, setBy] = useState<By>(() => readBy("kanban-board-by:") ?? "pp");
  const [view, setView] = useState<"day" | "week">("day");
  const [wsel, setWsel] = useState(""); // phone: the day shown in WEEK view
  const [swapped, setSwapped] = useState(false); // the DAY / WEEK / week wipe plays only after the user changes view (Rise already animates the first load)
  const uid = me?.userId;
  useEffect(() => {
    if (!uid) return;
    const t = setTimeout(() => { const v = readBy(`kanban-board-by:${uid}`); if (v) setBy(v); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);
  const pickBy = (v: By) => {
    setBy(v);
    if (uid) try { localStorage.setItem(`kanban-board-by:${uid}`, v); } catch { /* private mode */ }
  };
  const week = view === "week";
  const ws = weekStart(date || localDay());
  const [zone, setZone] = useState("ALL");
  const [data, setData] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = useRef(false);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const b = await api<Board>("/kanban/board", { query: week ? { from: ws, days: 7 } : date ? { date } : undefined });
      if (id !== reqId.current) return;
      // unchanged cards keep their object -> only changed stacks re-render (and flash themselves)
      setData((prev) => (prev && prev.date === b.date && (prev.days ?? 1) === (b.days ?? 1) ? mergeList(prev, b, "cards", (x) => x.cardId) : b));
      setErr(null);
    } catch (e) {
      if (id === reqId.current) setErr((e as Error).message);
    }
  }, [date, week, ws]);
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
  const [detail, setDetail] = useState<{ ids: number[]; step: number; label: string } | null>(null);
  const [history, setHistory] = useState(false);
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
      onOpen: (s) => setDetail({ ids: s.cards.map((x) => x.cardId), step: s.cards[0].step, label: s.late ? "เลยเวลา · ยังไม่เริ่ม" : ST[s.cards[0].status].label }),
    }),
    [onDispatch, onRecall, doAssign],
  );
  const assignOpts = useMemo(() => {
    const z = assign ? data?.zones.find((x) => x.code === assign.c.zone) : null;
    return (z?.points ?? []).map((p) => ({ value: p.code, label: p.name ? `${p.code} · ${p.name}` : p.code }));
  }, [assign, data]);

  const day = data?.date ?? localDay();
  const wk = (data?.days ?? 1) > 1; // the data in hand is a week
  const today = !wk && (data?.today ?? !date);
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
    if (date || wk || !data?.today || data.date === new Date(now).toLocaleDateString("sv-SE") || rolled.current === now) return;
    rolled.current = now;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [now, date, wk, data, load]);

  // zones that have cards (or the picked zone) · BY GROUP = sections per GROUP, BY ZONE = one section per zone
  const blocks = useMemo(() => {
    if (!data) return [];
    const m = new Map<string, BCard[]>();
    for (const c of data.cards) m.set(c.zone, [...(m.get(c.zone) ?? []), c]);
    const zones = new Map(data.zones.map((z) => [z.code, z]));
    for (const k of m.keys()) if (!zones.has(k)) zones.set(k, { code: k, name: null, points: [] });
    return [...zones.values()]
      .filter((z) => (zone === "ALL" ? m.has(z.code) : z.code === zone))
      .sort((a, b) => (by === "group" ? groupOf(a.code).localeCompare(groupOf(b.code)) : by === "pp" ? ppRank(a.code) - ppRank(b.code) : 0) || a.code.localeCompare(b.code))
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
  // ↔ ONE horizontal scroll for the whole board (นนท์ 2026-12-06: "ต้องเลื่อนทั้ง 2 ตาราง"): every zone grid keeps the same scrollLeft
  //    sx = the shared position · a grid that scrolls (drag, trackpad, scrollbar, smooth jump) pushes it to the others · Shift + wheel anywhere on the board
  const boardRef = useRef<HTMLDivElement>(null);
  const sx = useRef(0);
  const ready = !!data;
  const grids = useCallback(() => [...(boardRef.current?.querySelectorAll<HTMLElement>(".kbt-scroll") ?? [])], []);
  /** move every grid to x (smooth = the first grid glides, the sync below carries the rest frame by frame) */
  const setX = useCallback(
    (x: number, smooth = false) => {
      const [first, ...rest] = grids();
      if (!first) return;
      if (smooth) return first.scrollTo({ left: x, behavior: "smooth" });
      first.scrollLeft = x;
      sx.current = first.scrollLeft;
      rest.forEach((el) => (el.scrollLeft = sx.current));
    },
    [grids],
  );
  useEffect(() => {
    const box = boardRef.current;
    if (!box) return;
    const onScroll = (e: Event) => {
      const t = e.target as HTMLElement;
      if (!t.classList?.contains("kbt-scroll") || Math.abs(t.scrollLeft - sx.current) < 1) return;
      sx.current = t.scrollLeft;
      grids().forEach((el) => el !== t && Math.abs(el.scrollLeft - sx.current) >= 1 && (el.scrollLeft = sx.current));
    };
    const onWheel = (e: WheelEvent) => {
      const d = e.shiftKey ? e.deltaX || e.deltaY : 0;
      const first = grids()[0];
      if (!d || !first || (e.target as HTMLElement).closest("[role=dialog]")) return;
      e.preventDefault();
      first.scrollLeft += e.deltaMode === 1 ? d * 40 : d;
    };
    box.addEventListener("scroll", onScroll, true);
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      box.removeEventListener("scroll", onScroll, true);
      box.removeEventListener("wheel", onWheel);
    };
  }, [ready, grids]);

  // NOW (today) / first card (another day) as the first column after MACHINE
  const firstCard = useMemo(() => {
    const ts = blocks.flatMap((b) => b.cards).map((c) => (c.plannedStart ? slotOf(new Date(c.plannedStart).getTime()) : NaN)).filter(Number.isFinite);
    return ts.length ? Math.max(slots[0], Math.min(...ts)) : slots[0];
  }, [blocks, slots]);
  const toNow = useCallback(
    (smooth = true) => {
      const el = grids()[0];
      const x = el ? slotX(el, nowSlot ?? firstCard) : null;
      if (x != null) setX(x, smooth);
    },
    [grids, setX, nowSlot, firstCard],
  );
  // open at NOW: first data, another day, zone or grouping (zones remount) · placed before paint and once more on the next frame (late layout)
  const hasBlocks = blocks.length > 0;
  const place = useRef(toNow);
  useEffect(() => {
    place.current = toNow;
  }, [toNow]);
  useLayoutEffect(() => {
    if (!ready || !hasBlocks || week) return;
    place.current(false);
    const raf = requestAnimationFrame(() => place.current(false));
    return () => cancelAnimationFrame(raf);
  }, [ready, hasBlocks, day, zone, by, week]);
  // the axis grew / shrank at its start (an earlier card came or went): keep the same times on screen (no jump)
  const firstSlot = useRef({ t: slots[0], day });
  useLayoutEffect(() => {
    const old = firstSlot.current;
    firstSlot.current = { t: slots[0], day };
    const th = boardRef.current?.querySelector<HTMLElement>("th[data-slot]");
    if (old.day === day && th && old.t !== slots[0]) setX(sx.current + ((old.t - slots[0]) / SLOT) * th.offsetWidth);
  }, [slots, day, setX]);

  // 🎯 TRACK a Kanban: its cards glow, the board scrolls to the first one and follows it when it moves (zone / machine / step / status / time)
  const [track, setTrack] = useState("");
  // string key first: a live refresh with the same hits keeps the same Set, so memo ZoneBlocks are not re-rendered
  const hitKey = useMemo(() => [...trackIds(data?.cards ?? [], track)].join(","), [data, track]);
  const hits = useMemo(() => new Set(hitKey ? hitKey.split(",").map(Number) : []), [hitKey]);
  const tracked = useMemo(() => (data?.cards ?? []).filter((c) => hits.has(c.cardId)), [data, hits]);
  const trackSig = tracked.map((c) => `${c.cardId}:${c.zone}:${c.point}:${c.step}:${c.status}:${c.plannedStart}`).join("|");
  useEffect(() => {
    if (!trackSig) return;
    // 350 ms settle: typing in TRACK changes the hits per key, scroll once when the user pauses
    const raf = setTimeout(() => {
      const el = boardRef.current?.querySelector<HTMLElement>(".kbb-card.is-track, .kbw-chip.is-track");
      const grid = el?.closest<HTMLElement>(".kbt-scroll");
      if (!el || !grid) return;
      // page: card in the middle of the screen · grid: card column right after MACHINE (shared x moves every zone)
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      const stick = grid.querySelector<HTMLElement>(".kbt-corner")?.offsetWidth ?? 0;
      const cell = el.closest("td") ?? el;
      setX(grid.scrollLeft + cell.getBoundingClientRect().left - grid.getBoundingClientRect().left - grid.clientLeft - stick, true);
    }, 350);
    return () => clearTimeout(raf);
  }, [trackSig, setX]);
  const trackOpts = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const c of data?.cards ?? []) {
      const v = m.get(c.kanbanCode);
      if (v) v.n++;
      else m.set(c.kanbanCode, { name: c.partA || c.name, n: 1 });
    }
    return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([code, v]) => ({ value: code, label: code, sub: `${v.name} · ${n0(v.n)} ใบ` }));
  }, [data]);

  const sections = useMemo(() => {
    if (by === "zone") return blocks.map((b) => ({ key: b.z.code, title: null as string | null, pp: false, items: [b] }));
    // pp: blocks are already in PRODUCTION PLAN order (Map keeps it) · other zones = OTHER, last
    const name = (code: string) => (by === "pp" ? PP_ZONES[ppIndex(code)]?.name ?? PP_OTHER : groupOf(code));
    const g = new Map<string, typeof blocks>();
    for (const b of blocks) g.set(name(b.z.code), [...(g.get(name(b.z.code)) ?? []), b]);
    return [...g].map(([k, items]) => ({ key: k, title: k, pp: by === "pp", items }));
  }, [blocks, by]);

  // WEEK view: 7 days of the data in hand, today highlighted · phone shows ONE day (chips Mon-Sun)
  const wdays = useMemo(() => weekDays(data?.date ?? ws), [data?.date, ws]);
  const wtoday = localDay();
  const sel = wdays.includes(wsel) ? wsel : wdays.includes(wtoday) ? wtoday : wdays[0];
  const onOpenW = useCallback((cs: WCard[]) => setDetail({ ids: cs.map((x) => x.cardId), step: cs[0].step, label: "WEEK" }), []);
  const goDay = useCallback((d: string) => {
    sx.current = 0;
    setDate(d >= localDay() ? "" : d); // DAY never opens a future day
    setSwapped(true);
    setView("day");
  }, []);
  // switching DAY / WEEK / week: the sections unfold once (key changes only with the view or the week, never on a live refresh)
  const mismatch = week !== wk; // the answer for the other view is still on its way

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
        <div ref={boardRef} className="flex flex-col gap-4">
          {err && <p className="kbb-warn" role="status">ข้อมูลอาจไม่ล่าสุด · เชื่อมต่อไม่ได้ ลองใหม่อัตโนมัติเมื่อมีการอัพเดท</p>}
          <Rise>
            <div className="kbb-tools">
              <div className="flex gap-2" role="group" aria-label="จัดกลุ่ม">
                {BYS.map((v) => (
                  <button key={v} type="button" className={`fill-btn is-sm ${by === v ? "is-on" : ""}`} aria-pressed={by === v} onClick={() => pickBy(v)}>
                    {v === "pp" ? "BY PRODUCTION PLAN" : v === "zone" ? "BY ZONE" : "BY GROUP"}
                  </button>
                ))}
              </div>
              <div className="flex gap-2" role="group" aria-label="มุมมอง">
                {(["day", "week"] as const).map((v) => (
                  <button key={v} type="button" className={`fill-btn is-sm ${view === v ? "is-on" : ""}`} aria-pressed={view === v} onClick={() => { sx.current = 0; setSwapped(true); if (v === "day" && date >= localDay()) setDate(""); setView(v); }}>
                    {v.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="kbb-sel">
                <Select value={zone} onChange={setZone} ariaLabel="ZONE" options={zoneOpts} />
              </div>
              {week && (
                <div className="flex items-center gap-1.5" role="group" aria-label="สัปดาห์">
                  <button type="button" className="kbb-btn" onClick={() => { setSwapped(true); setDate(addDays(ws, -7)); }} aria-label="สัปดาห์ก่อนหน้า">
                    ◀
                  </button>
                  <button type="button" className="kbb-btn" onClick={() => { setSwapped(true); setDate(addDays(ws, 7)); }} aria-label="สัปดาห์ถัดไป">
                    ▶
                  </button>
                </div>
              )}
              <label className="kbb-date">
                <span>DATE</span>
                <input type="date" value={date || localDay()} max={week ? undefined : localDay()} onChange={(e) => setDate(!e.target.value || (!week && e.target.value >= localDay()) ? "" : e.target.value)} />
              </label>
              {(week ? ws !== weekStart(localDay()) : !today) && (
                <button type="button" className="kbb-btn" onClick={() => setDate("")}>
                  {week ? "● THIS WEEK" : "● TODAY"}
                </button>
              )}
              <span className={`kbb-badge ${week ? (ws === weekStart(localDay()) ? "" : "is-past") : today ? "" : "is-past"}`}>
                {week ? `WEEK · ${dayHead(ws).dm} - ${dayHead(addDays(ws, 6)).dm}${ws === weekStart(localDay()) ? " · LIVE" : ""}` : today ? "LIVE · TODAY" : `ย้อนหลัง · ดูอย่างเดียว · ${dateLabel}`}
              </span>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-2 text-[12px] font-extrabold text-ink-soft">
                {today && !week && (
                  <button type="button" className="kbb-btn" onClick={() => toNow()} title="เลื่อนทุกตารางไปช่วงเวลาปัจจุบัน">
                    ● NOW
                  </button>
                )}
                {!week && (
                  <button type="button" className="kbb-btn" onClick={() => setHistory(true)} title="การ์ดที่เสร็จในวันนี้ + WAITING (รอปิดงาน)">
                    HISTORY
                  </button>
                )}
                <span className="kbb-clock">
                  DATE : <Clock />
                </span>
                <span>{n0(total)} ใบ</span>
              </span>
            </div>
          </Rise>
          <div className={`kbb-track ${track ? "is-on" : ""}`}>
            <b>TRACK</b>
            <div className="kbb-sel">
              <ComboBox value={track} onChange={setTrack} options={trackOpts} free={(t) => t.trim() || null} ariaLabel="TRACK KANBAN" placeholder="พิมพ์ / เลือก KANBAN CODE หรือ PART" mono />
            </div>
            {track && (
              <>
                <span role="status">
                  {tracked.length
                    ? `พบ ${n0(tracked.length)} ใบ · ${[...new Set(tracked.map((c) => `${c.zone}${c.point ? ` › ${c.point}` : ""}`))].slice(0, 4).join(", ")} · ติดตามอัตโนมัติ`
                    : "ไม่พบการ์ดของ Kanban นี้บนบอร์ดวันนี้"}
                  {zone !== "ALL" && tracked.some((c) => c.zone !== zone) && " (บางใบอยู่นอก ZONE ที่เลือก)"}
                </span>
                <button type="button" className="kbb-btn" onClick={() => setTrack("")}>
                  ✕ CLEAR
                </button>
              </>
            )}
          </div>
          {data.truncated && <p className="kbb-warn">แสดงเฉพาะ {n0(1500 * (data.days ?? 1))} ใบแรก กรุณาเลือกวันที่ที่แคบลง</p>}
          {week && (
            <div className="kbw-days" role="tablist" aria-label="วัน">
              {wdays.map((d) => (
                <button key={d} type="button" role="tab" aria-selected={d === sel} className={`kbw-chipday ${d === sel ? "is-on" : ""} ${d === wtoday ? "is-today" : ""}`} onClick={() => setWsel(d)}>
                  <span>{dayHead(d).wd}</span>
                  {dayHead(d).dm}
                </button>
              ))}
            </div>
          )}
          {mismatch ? (
            <Loading />
          ) : sections.length === 0 ? (
            <Empty>{zone === "ALL" ? (week ? "ไม่มีการ์ดในสัปดาห์ที่เลือก" : today ? "วันนี้ยังไม่มีการ์ดที่ต้องผลิต" : "ไม่มีการ์ดในวันที่เลือก") : `ไม่มีการ์ดใน ZONE ${zone}`}</Empty>
          ) : (
            <div key={wk ? `w${data.date}` : "d"} className={`${swapped ? "kbw-swap " : ""}flex flex-col gap-4`}>
              {sections.map((s, i) => (
                <Rise key={s.key} i={Math.min(i + 1, 5)}>
                  <div className="kbb-group">
                    {s.title && (
                      <h2>
                        {s.pp ? null : "GROUP "}
                        <span>{s.title}</span>
                        <i>{[...new Set(s.items.map((b) => (s.pp ? b.z.code : deptOf(b.z.code))))].join(" · ")}</i>
                      </h2>
                    )}
                    {s.items.map((b) =>
                      wk ? (
                        <WeekBlock key={b.z.code} z={b.z} cards={b.cards} days={wdays} today={wtoday} sel={sel} hits={hits} onOpen={onOpenW} onDay={goDay} sx={sx} />
                      ) : (
                        <ZoneBlock key={b.z.code} z={b.z} cards={b.cards} day={day} canAct={canAct} canRecall={canRecall} act={act} slots={slots} nowSlot={nowSlot} hits={hits} sx={sx} />
                      ),
                    )}
                  </div>
                </Rise>
              ))}
            </div>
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
            <span>BUFFER = STORE-WIP / STORE-FG · กล่องเต็มรอสั่งผลิต</span>
            <span>WAITING = ผลิตครบทุกจุดแล้ว เหลือแค่ STORE · รอผู้รับผิดชอบกด ปิดงาน</span>
            <span>Shift + ล้อเมาส์ = เลื่อนซ้าย-ขวาทุกตารางพร้อมกัน · คลิกการ์ด = รายละเอียด / NG</span>
            <span>QUEUE = รอหัวหน้ามอบหมายเครื่อง (ASSIGN)</span>
            {week && <span>WEEK = จันทร์-อาทิตย์ · การ์ดที่ยังไม่เสร็จของวันก่อนหน้าอยู่ในคอลัมน์วันนี้ · คลิกหัวคอลัมน์วัน = เปิดมุมมอง DAY ของวันนั้น (สั่งผลิต / ASSIGN ทำที่ DAY)</span>}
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
      <CardDetail ids={detail?.ids ?? null} step={detail?.step ?? 0} label={detail?.label ?? ""} onClose={() => setDetail(null)} />
      <BoardHistory
        open={history}
        cards={wk ? [] : data?.cards ?? []}
        day={day}
        onClose={() => setHistory(false)}
        onOpen={(c) => setDetail({ ids: [c.cardId], step: c.step, label: ST[c.status].label })}
      />
    </PageBody>
  );
}
