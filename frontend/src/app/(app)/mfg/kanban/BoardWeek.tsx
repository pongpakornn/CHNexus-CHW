"use client";

import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { n0, PartImg } from "./shared";
import { barPct, type Status } from "./boardRules";
import { buildRows, weekCol } from "./boardGroups";

// 🗓 KANBAN BOARD › WEEK view: one zone block = rows (points) x 7 day columns (Monday - Sunday)
//   a cell = compact chips, one per stack (same order / state / step) "x N" · click = card detail (actions stay in DAY view: click a day header)

export type WCard = {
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
  step: number;
  point: string | null;
};
export type WZone = { code: string; name: string | null; points: { code: string; name: string | null; kind: string }[] };
type WStack = { key: string; cards: WCard[] };

const CLS: Record<Status, string> = { WAIT: "is-wait", RUN: "is-run", HOLD: "is-hold", WAITING: "is-waiting", DONE: "is-done" };
const LABEL: Record<Status, string> = { WAIT: "รอผลิต", RUN: "กำลังผลิต", HOLD: "รอสั่งผลิต", WAITING: "WAITING · รอปิดงาน", DONE: "เสร็จ" };
const RANK: Record<Status, number> = { WAITING: 0, RUN: 1, HOLD: 2, WAIT: 3, DONE: 4 };
export const dayHead = (d: string) => {
  const x = new Date(`${d}T12:00:00`);
  return { wd: x.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase(), dm: x.toLocaleDateString("en-GB").slice(0, 5) };
};

const Chip = memo(
  function Chip({ s, hit, onOpen }: { s: WStack; hit: boolean; onOpen: (c: WCard[]) => void }) {
    const c = s.cards[0];
    const n = s.cards.length;
    const box = s.cards.reduce((a, x) => a + x.perBox, 0);
    const pct = barPct(c.status, c.step, s.cards.reduce((a, x) => a + x.fg, 0), box);
    const ng = s.cards.reduce((a, x) => a + x.ng, 0);
    return (
      <button type="button" data-card={c.cardId} className={`kbw-chip ${CLS[c.status]} ${hit ? "is-track" : ""}`} onClick={() => onOpen(s.cards)} title={`${c.kanbanCode} · ${LABEL[c.status]} · ${n > 1 ? `${n} ใบ` : `ใบที่ ${c.no}/${c.total}`} · คลิกดูรายละเอียด`}>
        <span className="kbw-img">
          <PartImg partId={c.partId} className="size-full !text-sm" />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate font-mono text-[11.5px]">{c.kanbanCode}</b>
          <small className="block truncate">{c.partA || c.name}</small>
        </span>
        <span className="kbw-n">{n > 1 ? `x${n}` : `${c.no}/${c.total}`}</span>
        <span className="kbw-bar" style={{ ["--p" as string]: `${pct}%` }} />
        {ng > 0 && <span className="kbw-ng">NG {n0(ng)}</span>}
      </button>
    );
  },
  (a, b) => a.hit === b.hit && a.onOpen === b.onOpen && a.s.key === b.s.key && a.s.cards.length === b.s.cards.length && a.s.cards.every((c, i) => c === b.s.cards[i]),
);

type Props = { z: WZone; cards: WCard[]; days: string[]; today: string; sel: string; hits: Set<number>; onOpen: (c: WCard[]) => void; onDay: (d: string) => void; sx: { current: number } };
export const WeekBlock = memo(function WeekBlock({ z, cards, days, today, sel, hits, onOpen, onDay, sx }: Props) {
  const rows = useMemo(() => buildRows(z, cards), [z, cards]);
  const cells = useMemo(
    () =>
      rows.map((r) => {
        const m = new Map<string, WStack & { d: string }>();
        for (const c of [...r.cards].sort((a, b) => a.orderId - b.orderId || a.no - b.no)) {
          const d = weekCol(c, days, today);
          const k = `${c.orderId}|${d}|${c.status}|${c.step}`;
          const s = m.get(k);
          if (s) s.cards.push(c);
          else m.set(k, { key: k, cards: [c], d });
        }
        const by = new Map<string, WStack[]>(days.map((d) => [d, []]));
        for (const s of m.values()) by.get(s.d)!.push(s);
        for (const l of by.values()) l.sort((a, b) => RANK[a.cards[0].status] - RANK[b.cards[0].status] || a.cards[0].orderId - b.cards[0].orderId);
        return days.map((d) => by.get(d)!);
      }),
    [rows, days, today],
  );
  const perDay = useMemo(() => days.map((d) => cards.filter((c) => weekCol(c, days, today) === d).length), [cards, days, today]);

  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = sx.current;
  }, [sx]);
  const cls = (d: string) => `kbw-col ${d === today ? "is-now" : d < today ? "is-past" : ""} ${d === sel ? "is-sel" : ""}`;

  return (
    <section className="kbb-zone">
      <h3>
        <span>{z.code}</span>
        {z.name && <i>{z.name}</i>}
        <b>{n0(cards.length)} ใบ</b>
      </h3>
      <div ref={scroller} className="kbt-scroll kbw">
        <table className="kbt">
          <thead>
            <tr>
              <th className="kbt-stick kbt-corner">MACHINE</th>
              {days.map((d, i) => {
                const h = dayHead(d);
                return (
                  <th key={d} className={cls(d)}>
                    <button type="button" className="kbw-head" onClick={() => onDay(d)} title="เปิดมุมมอง DAY ของวันนี้ (ทำรายการ สั่งผลิต / ASSIGN ได้ที่นั่น)">
                      <span className="kbt-day">{h.wd}</span>
                      {h.dm}
                      {d === today && <span className="kbt-now">TODAY</span>}
                      <em>{n0(perDay[i])}</em>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r.key} className={r.tag === "BUFFER" ? "is-buffer" : ""}>
                <th scope="row" className="kbt-stick kbt-name">
                  <span className="font-mono">{r.label}</span>
                  {r.tag && <em>{r.tag}</em>}
                  <small>{n0(r.cards.length)} ใบ</small>
                </th>
                {days.map((d, i) => (
                  <td key={d} className={cls(d)}>
                    {cells[ri][i].map((s) => (
                      <Chip key={s.key} s={s} hit={hits.size > 0 && s.cards.some((x) => hits.has(x.cardId))} onOpen={onOpen} />
                    ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});
