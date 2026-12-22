"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/notifications/Toasts";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeList } from "@/lib/liveRows";
import { stockIcon, tileStyle } from "@/lib/stockIcons";
import { SyncButton } from "./SyncButton";
import { SIGNAL, STATUS_ORDER, fk, type PCustomer, type PStatus, type PSummary } from "./types";

const COUNT: Record<PStatus, (c: PCustomer) => number> = { IN: (c) => c.inStock, OUT: (c) => c.out, REPAIR: (c) => c.repair, OTHER: (c) => c.other };
// server time "YYYY-MM-DDTHH:mm:ss.fffffff" (no zone) -> "DD/MM/YYYY HH:mm" without Date parsing (7-digit fractions break some browsers)
export const syncedText = (s: string | null | undefined) =>
  s ? ` • SYNCED ${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : "";

// Landing: one card per customer (same card look as Store). Image = STORE-FG stock icon until real customer images arrive.
export function PalletCards({ onOpen }: { onOpen: (customer: string) => void }) {
  const toast = useToast();
  const [data, setData] = useState<PSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const failRef = useRef(false); // toast only on the first failure in a row (30s poll must not spam)
  const [ic, col] = stockIcon("STORE-FG", 0, "PRODUCT");

  const load = useCallback(async () => {
    try {
      const r = await api<PSummary>("/pallets/summary");
      setData((prev) => {
        const next = mergeList(prev, r, "customers", (c) => c.customer);
        if (next !== prev && prev) flashKeys(changedKeys(prev.customers, r.customers, (c) => fk(c.customer)), "data-cust");
        return next;
      });
      setFailed(false);
      failRef.current = false;
    } catch (e) {
      setFailed(true);
      if (!failRef.current) toast.show("ERROR", "ไม่สามารถโหลดข้อมูลพาเลทได้\n" + (e as Error).message, "error");
      failRef.current = true;
    }
  }, [toast]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["pallets"], load, 30000);

  const list = data?.customers ?? [];
  return (
    <PageBody>
      <PageHeader
        icon="/icons/PalletControlPage.png" iconFull
        title="PALLET CONTROL"
        subtitle={data ? `ติดตามสถานะพาเลทหมุนเวียนของลูกค้า • ${list.length} CUSTOMER(S)${syncedText(data.syncedAt)}` : "ติดตามสถานะพาเลทหมุนเวียนของลูกค้า"}
        actions={<SyncButton onDone={load} canSync={!!data?.canSync} />}
      />
      {!data ? (
        failed ? <Empty>โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</Empty> : <Loading />
      ) : list.length === 0 ? (
        <Empty>ยังไม่มีข้อมูลพาเลท กรุณาลงทะเบียนพาเลทที่ PALLET MASTER (ADD หรือ IMPORT EXCEL)</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((c, i) => (
            <div
              key={c.customer}
              data-cust={fk(c.customer)}
              role="button"
              tabIndex={0}
              onClick={() => onOpen(c.customer)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpen(c.customer);
                }
              }}
              className="card-in group relative flex min-h-[230px] w-full cursor-pointer flex-col overflow-hidden rounded-[22px] border border-[#e2e4f0] bg-surface p-5 text-left shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-20px_rgb(40_45_110/0.28)] outline-none transition duration-300 hover:-translate-y-1 focus-visible:ring-2"
              style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}
            >
              <div className="absolute inset-x-0 top-0 h-1 transition-[height] duration-300 group-hover:h-1.5" style={{ background: `linear-gradient(90deg, ${col}, color-mix(in srgb, ${col} 45%, white))` }} />
              <div className="relative flex items-start gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-[15px] transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" style={tileStyle(col)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ic} alt="" draggable={false} className="size-7 object-contain" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg font-extrabold text-[#1f2350]">{c.customer}</div>
                  <div className="truncate text-sm font-semibold text-ink-soft">{c.name}</div>
                </div>
                <span className="grid size-8 shrink-0 -translate-x-1 place-items-center rounded-full opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100" style={{ background: `color-mix(in srgb, ${col} 14%, transparent)`, color: col }}>
                  <Icon name="chevron" className="size-4" />
                </span>
              </div>

              <div className="relative mt-4 flex items-center gap-3">
                <div className="min-w-0">
                  <span className="text-[34px] font-extrabold leading-none tabular-nums text-[#1f2350]">{c.total.toLocaleString()}</span>
                  <div className="mt-1.5 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">PALLETS</div>
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none ml-auto size-[72px] shrink-0 opacity-85 transition duration-500 group-hover:-rotate-6 group-hover:scale-110 group-hover:opacity-100"
                  style={{ background: `linear-gradient(145deg, color-mix(in srgb, ${col} 55%, white), ${col})`, WebkitMask: `url(${ic}) center / contain no-repeat`, mask: `url(${ic}) center / contain no-repeat` }}
                />
              </div>

              <div className="relative mt-auto flex flex-wrap gap-1.5 pt-4">
                {STATUS_ORDER.filter((s) => s !== "OTHER" || c.other > 0).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold tabular-nums" style={{ background: `color-mix(in srgb, ${SIGNAL[s].color} 13%, transparent)`, color: SIGNAL[s].color }} title={SIGNAL[s].th}>
                    <span aria-hidden>{SIGNAL[s].glyph}</span>
                    {SIGNAL[s].label.split(" /")[0]} {COUNT[s](c).toLocaleString()}
                  </span>
                ))}
              </div>
              {c.types.length > 0 && (
                <div className="relative mt-2 flex flex-wrap gap-1">
                  {c.types.map((t) => (
                    <span key={t} className="stk-chip bg-surface-2 text-ink-soft">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </PageBody>
  );
}
