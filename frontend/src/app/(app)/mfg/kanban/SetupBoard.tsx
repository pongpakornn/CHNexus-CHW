"use client";

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { mergeList } from "@/lib/liveRows";
import { Rise } from "./shared";
import { CardDetail } from "./BoardDetail";
import type { Status } from "./boardRules";
import { setupOrder } from "./boardGroups";
import "./board.css";
import "./setup-board.css";

// 🛠 KANBAN › SETUP BOARD: only SETUP cards · columns = zones · rows = 1-hour slots (hour of the estimated finish, else planned start, else UNSCHEDULED on top)
//   API GET api/kanban/board?type=SETUP[&date=] (same answer as the Kanban Board) · live topic "kanban" · unchanged cards keep their object (memo, no replayed animation)
//   click a card = the Kanban Board detail · tablet: the grid scrolls inside its box · phone: cards grouped by slot, then zone
type SCard = {
  cardId: number;
  kanbanCode: string;
  kanbanType?: string | null;
  name: string;
  partId: number | null;
  partA: string | null;
  status: Status;
  zone: string;
  step: number;
  machineCode?: string | null;
  setupMin?: number | null;
  startedAt?: string | null;
  estFinish?: string | null;
  plannedStart?: string | null;
  nextPart?: string | null;
  partNo?: string | null;
  nextPartNo?: string | null;
  dieNo?: string | null;
};
type Board = { date: string; today: boolean; zones: { code: string; name: string | null }[]; cards: SCard[] };

const ST: Record<Status, { label: string; cls: string }> = {
  WAIT: { label: "WAIT", cls: "is-wait" },
  RUN: { label: "RUN", cls: "is-run" },
  HOLD: { label: "HOLD", cls: "is-hold" },
  WAITING: { label: "WAITING", cls: "is-waiting" },
  DONE: { label: "DONE", cls: "is-done" },
};
const UNS = "UNSCHEDULED";
const localDay = () => new Date().toLocaleDateString("sv-SE");
const hhmm = (s: string) => new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const ddmm = (s: string) => new Date(s).toLocaleDateString("en-GB").slice(0, 5);
const when = (c: SCard) => c.estFinish ?? c.plannedStart ?? null;
/** slot key = "yyyy-MM-ddTHH" of the card (UNS = none) */
const slotKey = (c: SCard) => (when(c) ? `${new Date(when(c)!).toLocaleDateString("sv-SE")}T${new Date(when(c)!).toLocaleTimeString("en-GB", { hour: "2-digit" }).slice(0, 2)}` : UNS);
const slotLabel = (k: string, day: string) => {
  if (k === UNS) return UNS;
  const h = k.slice(11, 13);
  return `${k.slice(0, 10) === day ? "" : `${k.slice(8, 10)}/${k.slice(5, 7)} `}${h}:00 - ${h}:59`;
};

/** live clock as HH : MM : SS boxes (own component: ticks without re-rendering the board) */
function Clock() {
  const [t, setT] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setT(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => (clearTimeout(first), clearInterval(id));
  }, []);
  const p = (n: number) => String(n).padStart(2, "0");
  const v = t ? [p(t.getHours()), p(t.getMinutes()), p(t.getSeconds())] : ["--", "--", "--"];
  return (
    <span className="sb-clock" role="timer" aria-label="เวลาปัจจุบัน">
      <b>{v[0]}</b>:<b>{v[1]}</b>:<b>{v[2]}</b>
    </span>
  );
}

/** elapsed vs STD setup minutes of a running card (own tick, 15 s) */
function Progress({ startedAt, setupMin }: { startedAt: string; setupMin: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 15_000);
    return () => (clearTimeout(first), clearInterval(id));
  }, []);
  if (now == null) return null;
  const el = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60_000));
  const over = el > setupMin;
  return (
    <>
      <div className={`sb-prog ${over ? "is-over" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={setupMin} aria-valuenow={Math.min(el, setupMin)} aria-label="เวลา Setup">
        <i style={{ transform: `scaleX(${Math.min(1, el / setupMin)})` }} />
      </div>
      <div className="px-2.5 pb-2 text-[10.5px] font-extrabold" style={{ color: over ? "#dc2626" : "#71717a" }}>
        {el} / {setupMin} MIN{over ? ` · เกิน ${el - setupMin} นาที` : ""}
      </div>
    </>
  );
}

const SetupCard = memo(function SetupCard({ c, onOpen }: { c: SCard; onOpen: (c: SCard) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    if (!seen.current) return void (seen.current = true);
    const e = el.current;
    if (!e) return;
    e.classList.remove("live-flash");
    void e.offsetWidth;
    e.classList.add("live-flash"); // a changed card flashes once (not on first paint)
  }, [c]);
  const fin = when(c);
  const st = ST[c.status];
  return (
    <div
      ref={el}
      data-card={c.cardId}
      role="button"
      tabIndex={0}
      className={`sb-card ${st.cls}`}
      title={`${c.kanbanCode} · คลิกดูรายละเอียด`}
      onClick={() => onOpen(c)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(c))}
      onAnimationEnd={(e) => e.target === e.currentTarget && e.animationName === "live-flash" && e.currentTarget.classList.remove("live-flash")}
    >
      <div className="sb-bar">
        <span>M/C</span>
        <span>ESTIMATED FINISH TIME</span>
        <span>STATUS</span>
      </div>
      <div className="sb-main">
        <b className="sb-mc">{c.machineCode || "-"}</b>
        <span className="sb-fin">
          {fin ? ddmm(fin) : "-"}
          <b>{fin ? hhmm(fin) : "--:--"}</b>
        </span>
        <span className="sb-chip">{st.label}</span>
      </div>
      <div className="sb-info">
        <span title={c.name}>
          <i>CURRENT</i>
          {c.partA ?? "-"}
          {c.name ? ` · ${c.name}` : ""}
          {c.partNo && c.partNo !== c.partA && <small> · ID {c.partNo}</small>}
        </span>
        {c.nextPart && (
          <span>
            <i>NEXT PLAN</i>
            {c.nextPart}
            {c.nextPartNo && c.nextPartNo !== c.nextPart && <small> · ID {c.nextPartNo}</small>}
          </span>
        )}
        {c.dieNo && (
          <span>
            <i>MOLD / DIE</i>
            {c.dieNo}
          </span>
        )}
        {c.setupMin != null && (
          <span>
            <i>STD</i>
            {c.setupMin} MIN
          </span>
        )}
      </div>
      {c.status === "RUN" && c.startedAt && c.setupMin ? <Progress startedAt={c.startedAt} setupMin={c.setupMin} /> : null}
    </div>
  );
});

export default function SetupBoard() {
  const [date, setDate] = useState(""); // "" = today
  const [data, setData] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [detail, setDetail] = useState<SCard | null>(null);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const b = await api<Board>("/kanban/board", { query: { type: "SETUP", date: date || undefined } });
      if (id !== reqId.current) return;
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

  const onOpen = useCallback((c: SCard) => setDetail(c), []);
  const day = data?.date ?? localDay();
  const today = data?.today ?? !date;

  // only SETUP cards (the server filters; kanbanType check keeps an older answer clean) -> slots x zones
  const grid = useMemo(() => {
    const cards = (data?.cards ?? []).filter((c) => !c.kanbanType || c.kanbanType === "SETUP");
    const order = new Map((data?.zones ?? []).map((z, i) => [z.code, i]));
    const zones = [...new Set(cards.map((c) => c.zone))].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b));
    const slots = [...new Set(cards.map(slotKey))].sort((a, b) => (a === UNS ? -1 : b === UNS ? 1 : a.localeCompare(b)));
    // earliest estimated finish first (then planned start, card id): the machine that must set up soonest is on top of its cell
    const at = (s: string, z: string) => cards.filter((c) => slotKey(c) === s && c.zone === z).sort(setupOrder);
    const zname = new Map((data?.zones ?? []).map((z) => [z.code, z.name]));
    return { cards, zones, slots, at, zname };
  }, [data]);

  return (
    <PageBody className="md-gray kb">
      <PageHeader
        icon="/icons/DashboardChart.png"
        title="SETUP BOARD"
        subtitle="KANBAN · งาน Setup ตามโซนและช่วงเวลา (ชั่วโมงที่คาดว่าจะเสร็จ)"
        actions={<Clock />}
      />
      {!data ? (
        err ? (
          <Empty>
            โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่
            <br />
            <button type="button" className="fill-btn is-sm mt-3" onClick={() => void load()}>
              RETRY
            </button>
          </Empty>
        ) : (
          <Loading />
        )
      ) : (
        <div className="flex flex-col gap-4">
          {err && (
            <p className="kbb-warn" role="status">
              ข้อมูลอาจไม่ล่าสุด · เชื่อมต่อไม่ได้ ลองใหม่อัตโนมัติเมื่อมีการอัพเดท
            </p>
          )}
          <Rise>
            <div className="kbb-tools">
              <label className="kbb-date">
                <span>DATE</span>
                <input type="date" value={date || localDay()} max={localDay()} onChange={(e) => setDate(!e.target.value || e.target.value >= localDay() ? "" : e.target.value)} />
              </label>
              {!today && (
                <button type="button" className="kbb-btn" onClick={() => setDate("")}>
                  ● TODAY
                </button>
              )}
              <span className={`kbb-badge ${today ? "" : "is-past"}`}>{today ? "LIVE · TODAY" : `ย้อนหลัง · ดูอย่างเดียว · ${new Date(`${day}T00:00:00`).toLocaleDateString("en-GB")}`}</span>
              <span className="ml-auto text-[12px] font-extrabold text-ink-soft">{grid.cards.length.toLocaleString()} JOB</span>
            </div>
          </Rise>

          {grid.cards.length === 0 ? (
            <Empty>ยังไม่มีงาน Setup {today ? "วันนี้" : "ในวันนี้"}</Empty>
          ) : (
            <>
              <div className="sb-wrap hidden md:block">
                <table className="data-table sb-table" style={{ ["--sb-n" as string]: grid.zones.length }}>
                  <thead>
                    <tr>
                      <th>TIME</th>
                      {grid.zones.map((z) => (
                        <th key={z}>
                          ZONE {z}
                          {grid.zname.get(z) && <small className="sb-zname">({grid.zname.get(z)})</small>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {grid.slots.map((s) => (
                      <tr key={s}>
                        <td className={s === UNS ? "is-uns" : ""}>{slotLabel(s, day)}</td>
                        {grid.zones.map((z) => (
                          <td key={z}>
                            <div className="sb-cell">
                              {grid.at(s, z).map((c) => (
                                <SetupCard key={c.cardId} c={c} onOpen={onOpen} />
                              ))}
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-2 md:hidden">
                {grid.slots.map((s) => (
                  <Fragment key={s}>
                    <div className="sb-phone-slot">
                      <span>{slotLabel(s, day)}</span>
                      <span>{grid.zones.reduce((n, z) => n + grid.at(s, z).length, 0)}</span>
                    </div>
                    {grid.zones.map((z) => {
                      const l = grid.at(s, z);
                      return l.length === 0 ? null : (
                        <Fragment key={z}>
                          <div className="sb-phone-zone">
                            ZONE {z}
                            {grid.zname.get(z) ? ` (${grid.zname.get(z)})` : ""}
                          </div>
                          {l.map((c) => (
                            <SetupCard key={c.cardId} c={c} onOpen={onOpen} />
                          ))}
                        </Fragment>
                      );
                    })}
                  </Fragment>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <CardDetail ids={detail ? [detail.cardId] : null} step={detail?.step ?? 0} label={detail ? ST[detail.status].label : ""} onClose={() => setDetail(null)} />
    </PageBody>
  );
}
