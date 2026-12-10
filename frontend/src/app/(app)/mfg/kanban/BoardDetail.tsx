"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Empty, Loading, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import type { Status } from "./boardRules";
import { n0, PartImg } from "./shared";

// 🗂 KANBAN BOARD › card detail (click a card) + HISTORY (finished cards of the shown day) · API GET api/kanban/board/cards/{id} · live "kanban"
type Detail = {
  cardId: number;
  no: number;
  total: number;
  kanbanCode: string;
  name: string;
  partId: number | null;
  partA: string | null;
  partNo: string | null;
  perBox: number;
  plannedStart: string | null;
  doneAt: string | null;
  steps: { seq: number; zone: string; point: string; fg: number; ng: number; store: boolean; completedAt: string | null }[];
  ng: { step: number; point: string | null; group: string | null; reason: string | null; operator: string | null; n: number; at: string }[];
};
const dt = (s: string | null) => (s ? new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-");

/** card detail: part + image, card no, every step FG / NG, NG reasons by step / point / operator · a stack = pick the card no */
export function CardDetail({ ids, step, label, onClose }: { ids: number[] | null; step: number; label: string; onClose: () => void }) {
  const [id, setId] = useState<number | null>(null);
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cur = id != null && ids?.includes(id) ? id : (ids?.[0] ?? null);
  const load = useCallback(async () => {
    if (cur == null) return;
    try {
      setD(await api<Detail>(`/kanban/board/cards/${cur}`));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [cur]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["kanban"], load);
  const shown = d && d.cardId === cur ? d : null;

  return (
    <Modal open={!!ids} title={shown ? `${shown.kanbanCode} · ใบที่ ${shown.no}/${shown.total}` : "รายละเอียดการ์ด"} onClose={onClose} wide>
      {ids && ids.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="ใบที่">
          {ids.map((x, i) => (
            <button key={x} type="button" className={`fill-btn is-sm ${x === cur ? "is-on" : ""}`} aria-pressed={x === cur} onClick={() => setId(x)}>
              ใบ {i + 1}
            </button>
          ))}
        </div>
      )}
      {!shown ? (
        err ? <Empty>{err}</Empty> : <Loading />
      ) : (
        <div className="grid gap-4">
          <div className="kbd-head">
            <span className="kbd-img">
              <PartImg partId={shown.partId} className="size-full" />
            </span>
            <dl className="kbd-facts">
              <dt>KANBAN</dt>
              <dd className="font-mono">{shown.kanbanCode}</dd>
              <dt>PART NAME</dt>
              <dd>{shown.name}</dd>
              <dt>PART A</dt>
              <dd className="font-mono">{shown.partA || "-"}</dd>
              <dt>PART NO</dt>
              <dd className="font-mono">{shown.partNo || "-"}</dd>
              <dt>CARD</dt>
              <dd>
                ใบที่ {shown.no}/{shown.total} · {n0(shown.perBox)} ชิ้น/กล่อง
              </dd>
              <dt>STATUS</dt>
              <dd>
                {label} · STEP {step}
              </dd>
              <dt>เริ่มตามแผน</dt>
              <dd>{dt(shown.plannedStart)}</dd>
              {shown.doneAt && (
                <>
                  <dt>เสร็จเมื่อ</dt>
                  <dd>{dt(shown.doneAt)}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="overflow-auto">
            <table className="data-table t-center w-full">
              <thead>
                <tr>
                  <th>STEP</th>
                  <th>ZONE</th>
                  <th>POINT</th>
                  <th>FG</th>
                  <th>NG</th>
                  <th>เสร็จเมื่อ</th>
                </tr>
              </thead>
              <tbody>
                {shown.steps.map((s) => (
                  <tr key={s.seq} className={s.seq === step ? "kbd-cur" : undefined}>
                    <td>{s.seq}</td>
                    <td>{s.zone}</td>
                    <td className="font-mono">{s.point}</td>
                    <td>{s.store ? "-" : n0(s.fg)}</td>
                    <td className={s.ng ? "font-bold text-danger" : undefined}>{s.store ? "-" : n0(s.ng)}</td>
                    <td>{dt(s.completedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h4 className="kbd-h">NG · สาเหตุงานเสีย</h4>
            {shown.ng.length === 0 ? (
              <p className="text-xs font-bold text-ink-soft">ไม่มีงานเสีย (NG) ในการ์ดใบนี้</p>
            ) : (
              <div className="overflow-auto">
                <table className="data-table t-center w-full">
                  <thead>
                    <tr>
                      <th>STEP</th>
                      <th>POINT</th>
                      <th>สาเหตุ</th>
                      <th>ผู้ผลิต</th>
                      <th>ชิ้น</th>
                      <th>ล่าสุด</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.ng.map((x, i) => (
                      <tr key={i}>
                        <td>{x.step}</td>
                        <td className="font-mono">{x.point ?? "-"}</td>
                        <td>{x.reason ? `${x.group ? `${x.group} · ` : ""}${x.reason}` : "ไม่ระบุ"}</td>
                        <td>{x.operator ?? "-"}</td>
                        <td className="font-bold text-danger">{n0(x.n)}</td>
                        <td>{dt(x.at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

type HCard = { cardId: number; step: number; no: number; total: number; kanbanCode: string; name: string; partA: string | null; status: Status; zone: string; point: string | null; doneAt: string | null };

/** HISTORY: cards finished on the shown day (DONE, newest first) + WAITING (finished, waits for ปิดงาน) · searchable · row = card detail */
export function BoardHistory({ open, cards, day, onClose, onOpen }: { open: boolean; cards: HCard[]; day: string; onClose: () => void; onOpen: (c: HCard) => void }) {
  const [key, setKey] = useState("");
  const rows = useMemo(() => {
    const k = key.trim().toLowerCase();
    return cards
      .filter((c) => c.status === "WAITING" || (c.status === "DONE" && c.doneAt?.slice(0, 10) === day))
      .filter((c) => !k || [c.kanbanCode, c.name, c.partA, c.zone, c.point, `${c.no}/${c.total}`].some((v) => v?.toLowerCase().includes(k)))
      .sort((a, b) => Number(b.status === "WAITING") - Number(a.status === "WAITING") || (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
  }, [cards, day, key]);
  return (
    <Modal open={open} title={`HISTORY · งานที่เสร็จ · ${new Date(`${day}T00:00:00`).toLocaleDateString("en-GB")}`} onClose={onClose} wide>
      <SearchBox value={key} onChange={setKey} placeholder="ค้นหา KANBAN / PART / ZONE / ใบที่" className="md-search mb-3 w-full" />
      {rows.length === 0 ? (
        <Empty>{key ? "ไม่พบการ์ดตามคำค้นหา" : "ยังไม่มีการ์ดที่เสร็จในวันนี้"}</Empty>
      ) : (
        <div className="max-h-[60dvh] overflow-auto">
          <table className="data-table t-center w-full">
            <thead className="sticky top-0 z-10">
              <tr>
                <th>เสร็จเมื่อ</th>
                <th>KANBAN</th>
                <th>PART</th>
                <th>ใบที่</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.cardId} className="cursor-pointer" onClick={() => onOpen(c)}>
                  <td>{c.doneAt ? dt(c.doneAt) : "-"}</td>
                  <td className="font-mono">
                    <button type="button" className="font-bold underline-offset-2 hover:underline" onClick={(e) => (e.stopPropagation(), onOpen(c))}>
                      {c.kanbanCode}
                    </button>
                  </td>
                  <td>{c.partA || c.name}</td>
                  <td>
                    {c.no}/{c.total}
                  </td>
                  <td>
                    <span className={`kbb-chip ${c.status === "WAITING" ? "is-waiting" : "is-done"}`}>{c.status === "WAITING" ? "WAITING · รอปิดงาน" : "เสร็จ"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
