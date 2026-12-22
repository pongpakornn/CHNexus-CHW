"use client";

import { Panel } from "@/app/(app)/cims/stock-intel/IntelPanel";
import { hm, nf, pc, pct1, shiftText, type DashRes, type ShiftCode, type ShiftSel, type ShiftStat } from "@/lib/oee";
import { Columns, FlashNum } from "../_kit/charts";
import { OeeValue } from "../_kit/ui";

const IC = "/images/dashboard/chart.png";
const COLOR: Record<ShiftCode, string> = { day: "#0ea5e9", night: "#6366f1" }; // fixed per shift, not status colours
const dd = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const hasData = (r: ShiftStat) => r.oee != null || r.pcs > 0;

// DAY vs NIGHT: both shifts of the selected range side by side + per-day grouped OEE; click a shift = filter to it
export function ShiftCompare({ d, days, sel, onPick }: { d: DashRes; days: string[]; sel: ShiftSel; onPick: (s: ShiftCode) => void }) {
  const rows = d.byShift ?? [];
  const running = days.includes(d.current.date) ? d.current.shift : null;
  const perDay = new Map<string, Partial<Record<ShiftCode, number>>>();
  (d.trendShift ?? []).forEach((x) => { if (x.oee != null || x.pcs > 0) perDay.set(x.day.slice(0, 10), { ...perDay.get(x.day.slice(0, 10)), [x.shift]: pc(x.oee) }); });
  const dataDays = days.filter((x) => perDay.has(x));
  const val = (s: ShiftCode) => dataDays.map((x) => perDay.get(x)?.[s] ?? 0);
  const f = (v: number | null) => (v == null ? "-" : pc(v).toFixed(1));
  return (
    <Panel icon={IC} title="DAY vs NIGHT" subtitle="เปรียบเทียบกะ · กดกะเพื่อกรอง · นับเฉพาะเครื่องที่เดินในกะนั้น" table={{ head: ["SHIFT", "OEE", "A", "P", "Q", "PCS", "OK", "NG", "LOSS"], rows: rows.map((r) => [shiftText(r.shift, d.shifts), f(r.oee), f(r.a), f(r.p), f(r.q), r.pcs, r.ok, r.ng, hm(r.lossSec)]) }}>
      <div className="grid gap-4">
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => (
            <button key={r.shift} type="button" onClick={() => onPick(r.shift)} aria-pressed={sel === r.shift} className={`grid gap-3 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 active:scale-[.99] focus-visible:outline-2 focus-visible:outline-accent ${sel === r.shift ? "border-accent bg-[#f3f6fd]" : "border-line/60"}`}>
              <span className="flex flex-wrap items-center gap-2">
                <span className="size-3 rounded-full" style={{ background: COLOR[r.shift] }} aria-hidden />
                <b className="text-sm font-extrabold uppercase text-ink">{shiftText(r.shift, d.shifts)}</b>
                {running === r.shift && <span className="rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[10px] font-extrabold text-[#0369a1]">กำลังผลิต</span>}
              </span>
              {!hasData(r) ? (
                <span className="py-6 text-sm font-semibold text-ink-soft">ยังไม่มีข้อมูลกะนี้</span>
              ) : (
                <>
                  <span className="flex flex-wrap items-end gap-x-6 gap-y-1">
                    <span className="text-3xl font-extrabold leading-none"><OeeValue v={r.oee} /></span>
                    <span className="text-xs font-bold text-ink-soft">A {pct1(r.a)} · P {pct1(r.p)} · Q {pct1(r.q)}</span>
                  </span>
                  <span className="grid grid-cols-2 gap-2 text-xs font-semibold text-ink-soft sm:grid-cols-4">
                    <span>PCS <b className="block text-sm text-ink"><FlashNum value={r.pcs} /></b></span>
                    <span>OK <b className="block text-sm text-ink"><FlashNum value={r.ok} /></b></span>
                    <span>NG <b className="block text-sm text-ink">{nf(r.ng)} · {pct1(r.ngPct)}</b></span>
                    <span>LOSS TIME <b className="block text-sm text-ink"><FlashNum value={r.lossSec} fmt="hm" /></b></span>
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
        {dataDays.length > 1 && (
          <Columns labels={dataDays.map(dd)} height={200} showValues fmt={(v) => `${v.toFixed(0)}%`} empty="ยังไม่มีข้อมูลในช่วงนี้" series={(["day", "night"] as const).map((s) => ({ name: s.toUpperCase(), color: COLOR[s], values: val(s) }))} />
        )}
      </div>
    </Panel>
  );
}
