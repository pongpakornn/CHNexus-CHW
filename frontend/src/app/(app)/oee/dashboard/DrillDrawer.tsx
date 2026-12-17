"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { TH } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { api } from "@/lib/api";
import { hhmm, hms, nf, stopOf, type DrillRes, type DrillRow } from "@/lib/oee";
import { ErrorCard, Skel } from "../_kit/ui";

export type DrillTarget = { kind: "ng" | "ok" | "loss"; key: string; title: string; from: string; to: string; shift?: string };

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';
const when = (t: string) => `${t.slice(5, 10).replace("-", "/")} ${hhmm(t)}`;

/** right drawer (bottom sheet on phone) with the rows behind a bar / slice / day. Own state: opening it never re-renders the dashboard. */
export type DrillApi = { open: (t: DrillTarget) => void };
export function DrillHost({ ref }: { ref: Ref<DrillApi> }) {
  const [t, setT] = useState<DrillTarget | null>(null);
    const [rows, setRows] = useState<DrillRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const seq = useRef(0);

  const load = useCallback(async (x: DrillTarget) => {
    const id = ++seq.current;
    try {
      const r = await api<DrillRes>("/oee/drill", { query: { kind: x.kind, key: x.key, from: x.from, to: x.to, shift: x.shift } });
      if (id === seq.current) setRows(r.rows ?? []);
    } catch (e) {
      if (id === seq.current) setErr((e as Error).message || "โหลดรายการไม่สำเร็จ");
    }
  }, []);

  useImperativeHandle(ref, () => ({
    open: (x) => {
      back.current = document.activeElement as HTMLElement | null;
      setRows(null);
      setErr(null);
      setT(x);
      void load(x);
    },
  }), [load]);


  const [kept, setKept] = useState<DrillTarget | null>(null); // keeps content while the close animation plays
  const [ready, setReady] = useState(false);
  if (t && t !== kept) setKept(t);
  const shown = !!t && ready;
  useEffect(() => {
    if (t) {
      const r = requestAnimationFrame(() => (setReady(true), box.current?.focus()));
      return () => cancelAnimationFrame(r);
    }
    const tm = setTimeout(() => (setKept(null), setReady(false)), 450);
    back.current?.focus?.();
    return () => clearTimeout(tm);
  }, [t]);

  useEffect(() => {
    if (!t) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setT(null);
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!f.length) return e.preventDefault();
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [t]);

  if (!kept) return null;
  const qtySum = (rows ?? []).reduce((a, r) => a + (r.qty || 0), 0);
  const secSum = (rows ?? []).reduce((a, r) => a + (r.sec || 0), 0);
  const isLoss = kept.kind === "loss";
  const cell = (r: DrillRow) => (isLoss ? hms(r.sec) : nf(r.qty));
  return (
    <>
      <div className="oee-scrim" data-in={shown ? "" : undefined} onClick={() => setT(null)} aria-hidden />
      <div ref={box} role="dialog" aria-modal="true" aria-label={kept.title} tabIndex={-1} data-in={shown ? "" : undefined} className="oee-drawer outline-none">
        <div className="flex items-start gap-3 border-b border-line/60 p-4">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-extrabold uppercase text-primary">{kept.title}</h3>
            <p className="text-xs font-semibold text-ink-soft">{kept.from === kept.to ? kept.from : `${kept.from} → ${kept.to}`}{kept.shift && kept.shift !== "all" ? ` · ${kept.shift.toUpperCase()}` : ""}</p>
          </div>
          <button type="button" onClick={() => setT(null)} aria-label="ปิด" className="grid size-11 shrink-0 place-items-center rounded-xl border border-line/60 text-lg font-bold text-ink-soft transition hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-accent">×</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {err ? (
            <ErrorCard message={err} onRetry={() => (setRows(null), setErr(null), void load(kept))} />
          ) : !rows ? (
            <div role="status" className="grid gap-2"><span className="text-xs font-semibold text-ink-soft">กำลังโหลดข้อมูล…</span>{Array.from({ length: 6 }, (_, i) => <Skel key={i} className="h-10" />)}</div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm font-semibold text-ink-soft">ไม่พบรายการ</div>
          ) : (
            <div className="grid gap-3">
              <div className="flex flex-wrap gap-2 text-[11px] font-extrabold">
                <span className="rounded-full bg-surface-2 px-3 py-1">ROWS {nf(rows.length)}</span>
                <span className="rounded-full bg-surface-2 px-3 py-1">{isLoss ? `เวลารวม ${hms(secSum)}` : `จำนวนรวม ${nf(qtySum)} ชิ้น`}</span>
              </div>
              <div className="hidden overflow-x-auto rounded-xl border border-line/60 md:block">
                <table className="w-full min-w-[520px] border-collapse text-xs font-semibold">
                  <thead><tr>{["TIME", "MACHINE", "W/O", "PART", "REASON", isLoss ? "SEC" : "QTY"].map((h, i) => <th key={h} className={`${TH} ${i === 5 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-b border-line/50 hover:bg-[#e8f0ff]">
                        <td className="whitespace-nowrap px-3 py-2">{when(r.time)}</td><td className="px-3 py-2 font-bold">{r.machine}</td><td className="px-3 py-2">{r.job || "-"}</td><td className="px-3 py-2">{r.partNo || "-"}</td>
                        <td className="px-3 py-2">{r.name || stopOf(r.code).name}</td><td className="px-3 py-2 text-right tabular-nums">{cell(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="grid gap-2 md:hidden">
                {rows.map((r, i) => (
                  <li key={i} className="rounded-xl border border-line/60 p-3 text-xs font-semibold">
                    <div className="flex justify-between gap-2"><b className="text-sm">{r.machine}</b><b className="tabular-nums">{cell(r)}</b></div>
                    <div className="text-ink-soft">{when(r.time)} · {r.name || stopOf(r.code).name}</div>
                    <div className="text-ink-soft">W/O {r.job || "-"} · {r.partNo || "-"}</div>
                  </li>
                ))}
              </ul>
              {rows.length >= 500 && <p className="text-center text-xs font-semibold text-ink-soft">แสดงสูงสุด 500 รายการ</p>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
