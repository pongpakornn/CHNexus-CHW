"use client";

import { useEffect, useState } from "react";
import { TH } from "./IntelPanel";
import { Loading } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { stamp } from "@/lib/format";
import { MOVE_LABEL, STATUS_COLOR, STATUS_LABEL, fetchPart, fmtN, partLabel, type PartDetail, type PartRow } from "@/lib/stockIntel";

const Kv = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="rounded-xl bg-surface-2 px-3 py-2">
    <div className="text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">{k}</div>
    <div className="text-base font-extrabold text-ink">{v}</div>
  </div>
);

// 🔎 part detail (GET /stock-intel/part/{stkId}/{partId}): image, qty / min / max, last moves, Min history
export function PartDrawer({ row, from, to, onClose }: { row: PartRow | null; from: string; to: string; onClose: () => void }) {
  const toast = useToast();
  const [det, setDet] = useState<{ key: string; d: PartDetail } | null>(null);
  const key = row?.key;
  useEffect(() => {
    if (!row) return;
    let live = true;
    fetchPart(row.stkId, row.partId, from, to)
      .then((d) => live && setDet({ key: row.key, d }))
      .catch((e: Error) => live && toast.show("ERROR", e.message || "โหลดรายละเอียดไม่สำเร็จ", "error"));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when another part is opened
  }, [key]);
  const d = det && det.key === key ? det.d : null;
  const r = d?.row ?? row;
  return (
    <Modal open={!!row} onClose={onClose} wide title={r ? `${partLabel(r)} · ${r.stockCode}` : ""}>
      {r && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-line/60 bg-surface-2">
              {r.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.imageUrl} alt="" className="size-full object-contain" />
              ) : (
                <span className="text-xs font-bold text-ink-soft">NO IMAGE</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-base font-extrabold text-ink">{r.partName}</div>
              <div className="text-xs font-bold text-ink-soft">{[r.partNo, r.customer].filter(Boolean).join(" · ") || "-"}</div>
              <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white" style={{ background: STATUS_COLOR[r.status] }}>{STATUS_LABEL[r.status]}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Kv k="QTY" v={fmtN(r.qty)} /> <Kv k="MIN" v={fmtN(r.min)} /> <Kv k="MAX" v={fmtN(r.max)} /> <Kv k="MOVE" v={MOVE_LABEL[r.move]} />
            <Kv k="IN QTY" v={fmtN(r.inQty)} /> <Kv k="OUT QTY" v={fmtN(r.outQty)} /> <Kv k="วันที่ไม่เคลื่อนไหว" v={fmtN(r.daysIdle)} /> <Kv k="COVERAGE DAYS" v={fmtN(r.coverageDays, 1)} />
          </div>
          {r.suggestion && <div className="rounded-xl border border-accent/30 bg-surface-2 px-3 py-2 text-sm font-bold text-ink">คำแนะนำ: {r.suggestion}</div>}
          {!d ? (
            <Loading compact />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <section>
                <h4 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-primary">LAST MOVES ({d.moves.length})</h4>
                {d.moves.length === 0 ? (
                  <p className="text-sm font-semibold text-ink-soft">ไม่มีการเคลื่อนไหว</p>
                ) : (
                  <div className="max-h-72 overflow-auto rounded-xl border border-line/60">
                    <table className="w-full text-xs font-bold">
                      <thead className="text-left"><tr><th className={TH}>DATE</th><th className={TH}>TYPE</th><th className={`${TH} text-right`}>QTY</th><th className={`${TH} text-right`}>BAL</th><th className={TH}>BY</th></tr></thead>
                      <tbody>
                        {d.moves.map((m, i) => (
                          <tr key={i} className="border-t border-line/40"><td className="px-3 py-2 whitespace-nowrap">{stamp(m.at).slice(0, 16)}</td><td className="px-3 py-2">{m.type}</td><td className="px-3 py-2 text-right tabular-nums">{fmtN(m.qty)}{m.suspect && <span title="สแกนผิดปกติ (น่าจะสแกนบาร์โค้ดลงช่องจำนวน) ไม่นับในกราฟ IN / OUT" className="ml-1 rounded bg-danger/10 px-1 text-[10px] font-extrabold text-danger">SUSPECT</span>}</td><td className="px-3 py-2 text-right tabular-nums">{fmtN(m.balance)}</td><td className="px-3 py-2">{m.by ?? "-"}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <section>
                <h4 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-primary">MIN HISTORY ({d.minHistory.length})</h4>
                {d.minHistory.length === 0 ? (
                  <p className="text-sm font-semibold text-ink-soft">ไม่เคยต่ำกว่า MIN ในระบบ</p>
                ) : (
                  <div className="max-h-72 overflow-auto rounded-xl border border-line/60">
                    <table className="w-full text-xs font-bold">
                      <thead className="text-left"><tr><th className={TH}>BELOW SINCE</th><th className={TH}>RESOLVED</th><th className={`${TH} text-right`}>DAYS</th><th className={TH}>REASON</th></tr></thead>
                      <tbody>
                        {d.minHistory.map((h, i) => (
                          <tr key={i} className="border-t border-line/40"><td className="px-3 py-2 whitespace-nowrap">{stamp(h.belowSince).slice(0, 16)}</td><td className="px-3 py-2 whitespace-nowrap">{h.resolvedAt ? stamp(h.resolvedAt).slice(0, 16) : "OPEN"}</td><td className="px-3 py-2 text-right tabular-nums">{fmtN(h.days, 1)}</td><td className="px-3 py-2">{h.reason ?? "-"}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
