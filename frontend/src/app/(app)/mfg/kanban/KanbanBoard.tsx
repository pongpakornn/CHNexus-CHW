"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Select } from "@/components/dropdowns/Select";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeList } from "@/lib/liveRows";
import { n0, PartImg, Rise } from "./shared";
import { deptOf, groupOf } from "./zoneKey";
import "./board.css";

// 🗂 KANBAN › KANBAN BOARD (PLAN-production-floor.md S8) · API GET api/kanban/board?date= · live topic "kanban"
//   BY ZONE / BY GROUP (GROUP = part after the dash of ZoneCode DEPT-GROUP) · lanes (rows) = points of the zone (QUEUE, STORE buffers, workstations, FINAL)
//   default = today · a past day is read-only · สั่งผลิต / ปิดงาน on a card that waits (MFG_KANBAN_ASSIGN, enforced by the API: the board only sends dispatchTo to those users)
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
  dispatchTo: number | null;
  close: boolean;
  dispatchPoint: string | null;
  assignable: boolean;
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

type Act = { onDispatch: (c: BCard) => void; onAssign: (c: BCard) => void; onDrop: (cardId: number, point: string) => void };

const KCard = memo(function KCard({ c, day, canAct, act }: { c: BCard; day: string; canAct: boolean; act: Act }) {
  const pct = c.perBox ? Math.min(100, Math.round((c.fg / c.perBox) * 100)) : 0;
  const drag = canAct && c.assignable;
  return (
    <div
      data-card={c.cardId}
      className={`kbb-card ${ST[c.status].cls} ${drag ? "cursor-grab" : ""}`}
      draggable={drag}
      onDragStart={drag ? (e) => { e.dataTransfer.setData("text/kbb-card", String(c.cardId)); e.dataTransfer.effectAllowed = "move"; } : undefined}
    >
      <div className="flex items-center gap-2">
        <span className="kbb-img">
          <PartImg partId={c.partId} className="size-full !text-lg" />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block truncate font-mono text-[12.5px]">{c.kanbanCode}</b>
          <small className="block truncate">{c.partA || c.name}</small>
        </div>
        <span className="kbb-no">
          {c.no}/{c.total}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <span className="kb-track flex-1">
          <span className={`kb-fill block ${pct >= 100 ? "is-ok" : ""}`} style={{ width: `${pct}%` }} />
        </span>
        <b className="font-mono text-[10.5px]">
          {n0(c.fg)}/{n0(c.perBox)} PCS
        </b>
      </div>
      <div className="kbb-meta">
        <span className={`kbb-st ${ST[c.status].cls}`}>{ST[c.status].label}</span>
        <span title="เริ่มตามแผน">⏱ {when(c.plannedStart, day)}</span>
        {c.ng > 0 && <span className="text-danger">NG {n0(c.ng)}</span>}
      </div>
      {c.operator && <p className="kbb-op">👤 {c.operator}</p>}
      {drag && (
        <button type="button" className="kbb-go" onClick={() => act.onAssign(c)}>
          ASSIGN{c.point && <small> · {c.point}</small>}
        </button>
      )}
      {canAct && c.dispatchTo != null && (
        <button type="button" className="kbb-go" onClick={() => act.onDispatch(c)}>
          {c.close ? "ปิดงาน" : "สั่งผลิต"}
          {c.dispatchPoint && <small> → {c.dispatchPoint}</small>}
        </button>
      )}
    </div>
  );
});

type Col = { key: string; label: string; tag?: string; cards: BCard[] };

const ZoneBlock = memo(function ZoneBlock({ z, cards, day, canAct, act }: { z: BZone; cards: BCard[]; day: string; canAct: boolean; act: Act }) {
  const cols = useMemo(() => {
    const by = new Map<string, BCard[]>();
    for (const c of cards) by.set(c.point ?? QUEUE, [...(by.get(c.point ?? QUEUE) ?? []), c]);
    const known = new Set(z.points.map((p) => p.code));
    const out: Col[] = [];
    if (by.has(QUEUE)) out.push({ key: QUEUE, label: "QUEUE", tag: "รอเครื่อง", cards: by.get(QUEUE)! });
    // STORE buffers first (a full box waits there before the point), then workstations, FINAL last
    for (const k of [...by.keys()].filter((k) => k !== QUEUE && !known.has(k)).sort()) out.push({ key: k, label: k, tag: "BUFFER", cards: by.get(k)! });
    for (const p of [...z.points].sort((a, b) => Number(a.kind === "FINAL") - Number(b.kind === "FINAL") || a.code.localeCompare(b.code)))
      out.push({ key: p.code, label: p.code, tag: p.kind === "FINAL" ? "FINAL" : undefined, cards: by.get(p.code) ?? [] });
    return out;
  }, [z, cards]);
  return (
    <section className="kbb-zone">
      <h3>
        <span>{z.code}</span>
        {z.name && <i>{z.name}</i>}
        <b>{n0(cards.length)} ใบ</b>
      </h3>
      <div className="kbb-cols">
        {cols.map((col) => (
          <div
            key={col.key}
            className={`kbb-col ${col.tag === "BUFFER" ? "is-buffer" : ""}`}
            // desktop: drop a queued card on a machine lane = ASSIGN (the API checks zone / not started)
            onDragOver={canAct && col.key !== QUEUE && col.tag !== "BUFFER" ? (e) => e.dataTransfer.types.includes("text/kbb-card") && e.preventDefault() : undefined}
            onDrop={canAct && col.key !== QUEUE && col.tag !== "BUFFER" ? (e) => { const id = Number(e.dataTransfer.getData("text/kbb-card")); if (id) act.onDrop(id, col.key); } : undefined}
          >
            <header>
              <b className="truncate font-mono">{col.label}</b>
              {col.tag && <em>{col.tag}</em>}
              <span>{n0(col.cards.length)}</span>
            </header>
            <div className="kbb-stack">
              {col.cards.length === 0 ? <p className="kbb-none">ไม่มีการ์ด</p> : col.cards.map((c) => <KCard key={c.cardId} c={c} day={day} canAct={canAct} act={act} />)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});

export default function KanbanBoard() {
  const dlg = useDialogs();
  const toast = useToast();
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
      setData((prev) => {
        if (prev && prev.date === b.date) flashKeys(changedKeys(prev.cards, b.cards, (x) => x.cardId), "data-card");
        return prev && prev.date === b.date ? mergeList(prev, b, "cards", (x) => x.cardId) : b;
      });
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

  const onDispatch = useCallback(
    async (c: BCard) => {
      if (c.dispatchTo == null || busy.current) return;
      const text = c.close ? `ปิดการ์ด ${c.kanbanCode} ใบที่ ${c.no}/${c.total} (ครบทุกจุดแล้ว) ?` : `ส่งการ์ด ${c.kanbanCode} ใบที่ ${c.no}/${c.total} ไปผลิตที่ ${c.dispatchPoint} ?`;
      if (!(await dlg.confirm({ title: c.close ? "ปิดงาน" : "สั่งผลิต", message: text, ok: c.close ? "ปิดงาน" : "สั่งผลิต" }))) return;
      busy.current = true;
      try {
        const r = await api<{ message: string }>(`/mfg/kanban/cards/${c.cardId}/dispatch`, { method: "POST", body: { toStep: c.dispatchTo } });
        toast.show(c.close ? "ปิดงาน" : "สั่งผลิต", r.message, "ok");
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      } finally {
        busy.current = false;
        load();
      }
    },
    [dlg, toast, load],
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
      onAssign: (c) => setAssign({ c, point: c.point ?? "" }),
      onDrop: (id, point) => {
        const c = dataRef.current?.cards.find((x) => x.cardId === id);
        if (c?.assignable && c.point !== point) doAssign(id, point);
      },
    }),
    [onDispatch, doAssign],
  );
  const assignOpts = useMemo(() => {
    const z = assign ? data?.zones.find((x) => x.code === assign.c.zone) : null;
    return (z?.points ?? []).map((p) => ({ value: p.code, label: p.name ? `${p.code} · ${p.name}` : p.code }));
  }, [assign, data]);

  const day = data?.date ?? localDay();
  const today = data?.today ?? !date;
  const canAct = !!data?.can.assign && today;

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
        err ? <Empty>{err}</Empty> : <Loading />
      ) : (
        <div className="flex flex-col gap-4">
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
              <span className="ml-auto text-[12px] font-extrabold text-ink-soft">{n0(total)} ใบ</span>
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
                    <ZoneBlock key={b.z.code} z={b.z} cards={b.cards} day={day} canAct={canAct} act={act} />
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
