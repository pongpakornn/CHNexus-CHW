"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Empty, PageBody, PageHeader, Stat } from "@/components/layout/Page";
import { DateRange } from "@/components/forms/DateRange";
import { Select } from "@/components/dropdowns/Select";
import { Checkbox } from "@/components/forms/Checkbox";
import { CountUp, Reveal } from "@/components/motion/Reveal";
import { today } from "@/lib/format";
import { api } from "@/lib/api";
import { BREAKS, PLANNERS, fromIso, hm, planning, toIso, usePlanning, type Downtime, type WorkOrder } from "./store";
import "./planning.css";

// MANUFACTURING > PRODUCTION PLANNING > DASHBOARD: Gantt of work orders per machine (30-min columns, frozen left columns, break hatching, NOW line)
const CW = 44; // px per 30 min
const LW = 190 + 58 + 58 + 54 + 64; // frozen left width (matches planning.css)
const MAX_DAYS = 14;
const DAY_MS = 86_400_000;
const plusDays = (iso: string, n: number) => {
  const d = fromIso(`${iso}T00:00`);
  d.setDate(d.getDate() + n);
  return toIso(d).slice(0, 10);
};
const hrs = (a: string, b: string) => Math.max(0, (fromIso(b).getTime() - fromIso(a).getTime()) / 3_600_000);
const ink = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6 ? "#1f1b2d" : "#fff";
};
const fmtD = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

type Group = { machine: string; orders: WorkOrder[]; dts: Downtime[] };

export default function PlanningDashboard() {
  const router = useRouter();
  const st = usePlanning();
  const [from, setFrom] = useState(() => today());
  const [to, setTo] = useState(() => plusDays(today(), 3));
  const [machines, setMachines] = useState<string[]>([]); // [] = ALL
  const [planner, setPlanner] = useState("");
  // MACHINE GROUP = machine name in Machine Information (นนท์ 2026-12-04: press machines first) · "" = ALL
  const [mlist, setMlist] = useState<{ code: string; group: string }[]>([]);
  const [group, setGroup] = useState("");
  const [applied, setApplied] = useState(() => ({ from: today(), to: plusDays(today(), 3), machines: [] as string[], planner: "", group: "" }));
  useEffect(() => {
    api<{ code: string; group: string }[]>("/master/machines/plan")
      .then((r) => {
        setMlist(r);
        const press = [...new Set(r.map((m) => m.group))].find((g) => /press|ปั๊ม/i.test(g)) ?? "";
        setGroup(press);
        setApplied((a) => ({ ...a, group: press }));
      })
      .catch(() => setMlist([]));
  }, []);
  const groupOpts = useMemo(() => [{ value: "", label: "ALL" }, ...[...new Set(mlist.map((m) => m.group))].sort().map((g) => ({ value: g, label: `${g} (${mlist.filter((m) => m.group === g).length})` }))], [mlist]);
  const inGroup = useMemo(() => {
    const m = new Map(mlist.map((x) => [x.code, x.group]));
    return (code: string, g: string) => !g || m.get(code) === g;
  }, [mlist]);
  const [now, setNow] = useState<Date | null>(null);
  const [msOpen, setMsOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const msRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setNow(new Date()), 0);
    const i = setInterval(() => setNow(new Date()), 60_000);
    return () => (clearTimeout(t), clearInterval(i));
  }, []);
  useEffect(() => {
    if (!msOpen) return;
    const f = (e: PointerEvent) => !msRef.current?.contains(e.target as Node) && setMsOpen(false);
    document.addEventListener("pointerdown", f);
    return () => document.removeEventListener("pointerdown", f);
  }, [msOpen]);

  const { days, t0, t1 } = useMemo(() => {
    const a = applied.from <= applied.to ? applied.from : applied.to;
    const b = applied.from <= applied.to ? applied.to : applied.from;
    const start = fromIso(`${a}T00:00`).getTime();
    const n = Math.max(1, Math.min(MAX_DAYS, Math.round((fromIso(`${b}T00:00`).getTime() - start) / DAY_MS) + 1));
    return { days: Array.from({ length: n }, (_, i) => plusDays(a, i)), t0: start, t1: start + n * DAY_MS };
  }, [applied]);
  const RW = days.length * 48 * CW;
  const px = (iso: string) => ((fromIso(iso).getTime() - t0) / 60_000 / 30) * CW;

  const allCodes = useMemo(
    () => [...new Set([...mlist.map((m) => m.code), ...st.machines.map((m) => m.code), ...st.orders.map((o) => o.machine), ...st.downtimes.map((d) => d.machine)])].filter((c) => inGroup(c, group)).sort(),
    [st, mlist, group, inGroup],
  );
  const groups: Group[] = useMemo(() => {
    const inRange = (a: string, b: string) => fromIso(a).getTime() < t1 && fromIso(b).getTime() > t0;
    const by = new Map<string, Group>();
    const g = (m: string) => {
      let x = by.get(m);
      if (!x) by.set(m, (x = { machine: m, orders: [], dts: [] }));
      return x;
    };
    const okM = (m: string) => inGroup(m, applied.group) && (!applied.machines.length || applied.machines.includes(m));
    // นนท์ 2026-11-30: one row per machine of the system (display only) - a machine with no plan in the range still shows as an empty row
    for (const m of mlist) if (okM(m.code)) g(m.code);
    for (const m of st.machines) if (okM(m.code)) g(m.code);
    for (const o of st.orders) if (okM(o.machine) && (!applied.planner || o.planner === applied.planner) && inRange(o.setupStart ?? o.start, o.end)) g(o.machine).orders.push(o);
    for (const d of st.downtimes) if (okM(d.machine) && inRange(d.begin, d.end)) g(d.machine).dts.push(d);
    return [...by.values()].sort((a, b) => a.machine.localeCompare(b.machine)).map((x) => ({ ...x, orders: x.orders.sort((p, q) => p.start.localeCompare(q.start)) }));
  }, [st, mlist, inGroup, applied, t0, t1]);

  const woCount = groups.reduce((s, g) => s + g.orders.length, 0);
  const qty = groups.reduce((s, g) => s + g.orders.reduce((a, o) => a + o.qty, 0), 0);
  const dtHrs = groups.reduce((s, g) => s + g.dts.reduce((a, d) => a + hrs(d.begin, d.end), 0), 0);
  const planned = groups.filter((g) => g.orders.length).length;

  const nowX = now && now.getTime() >= t0 && now.getTime() < t1 ? ((now.getTime() - t0) / 60_000 / 30) * CW : null;
  const hasNow = nowX !== null;
  useEffect(() => {
    if (hasNow && scroller.current) scroller.current.scrollLeft = Math.max(0, (nowX ?? 0) - 240);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasNow, applied]);

  const open = (id: number) => router.push(`/mfg/planning/work-order?id=${id}`);
  const partName = (o: WorkOrder) => planning.part(o.partA)?.name ?? o.partA;
  const label = (o: WorkOrder) => {
    const p = planning.part(o.partA);
    return `${p?.name ?? o.partA}${p?.kanbanCode ? ` (${p.kanbanCode})` : ""} (${o.qty.toLocaleString()}) ${hm(o.start)}-${hm(o.end)}`;
  };
  const tip = (o: WorkOrder) => `${label(o)}\n${planning.status(o.statusId)?.name ?? ""}${o.setupStart ? `\nSETUP ${hm(o.setupStart)}-${hm(o.setupEnd ?? o.start)}` : ""}\nBATCH ${o.batchNo} · ${o.planner}`;

  const bar = (key: string, a: string, b: string, cls: string, style: React.CSSProperties, children: React.ReactNode, title: string, onClick?: () => void) => {
    const l = Math.max(0, px(a));
    const w = Math.max(6, Math.min(RW, px(b)) - l);
    return (
      <div key={key} role={onClick ? "link" : undefined} tabIndex={onClick ? 0 : undefined} title={title} className={`pg-bar ${cls}`} style={{ left: l, width: w, ...style }} onClick={onClick} onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}>
        {children}
      </div>
    );
  };
  const woBar = (o: WorkOrder) => {
    const c = planning.status(o.statusId)?.color ?? "#aaaaaa";
    const s0 = o.setupStart ?? o.start;
    const sw = o.setupStart ? Math.max(18, px(o.start) - px(s0)) : 0;
    return bar(
      `o${o.id}`,
      s0,
      o.end,
      "",
      { background: c, color: ink(c) },
      <>
        {sw > 0 && <i style={{ width: sw }}>S</i>}
        <em>{label(o)}</em>
      </>,
      tip(o),
      () => open(o.id),
    );
  };

  const msLabel = machines.length === 0 ? "ALL" : machines.length <= 2 ? machines.join(", ") : `${machines.length} MACHINES`;
  const noMachines = mlist.length === 0 && st.machines.length === 0 && st.orders.length === 0 && st.downtimes.length === 0;

  return (
    <PageBody>
      <PageHeader icon="/icons/ForecastOrder.png" title="PRODUCTION PLANNING" subtitle="แผนการผลิตรายเครื่อง (Gantt) · หน้าแสดงผลอย่างเดียว" />
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div className="pg-fl">
            <b>DATE RANGE</b>
            <DateRange from={from} to={to} quick={false} onChange={(a, b) => (setFrom(a), setTo(b))} />
          </div>
          <div className="pg-fl w-[240px]">
            <b>MACHINE GROUP</b>
            <Select value={group} onChange={(v) => (setGroup(v), setMachines([]))} ariaLabel="MACHINE GROUP" options={groupOpts} />
          </div>
          <div className="pg-fl pg-ms" ref={msRef}>
            <b>MACHINE(S)</b>
            <button type="button" className="pg-ms-btn" aria-haspopup="listbox" aria-expanded={msOpen} onClick={() => setMsOpen((v) => !v)}>
              <span>{msLabel}</span>
              <span aria-hidden>▾</span>
            </button>
            {msOpen && (
              <div className="pg-ms-pop">
                <Checkbox checked={machines.length === 0} onChange={() => setMachines([])} label="ALL" />
                {allCodes.map((m) => (
                  <Checkbox key={m} checked={machines.includes(m)} onChange={(v) => setMachines((p) => (v ? [...p, m] : p.filter((x) => x !== m)))} label={m} />
                ))}
                {!allCodes.length && <span className="text-xs font-semibold text-ink-soft">ยังไม่มีเครื่องจักร</span>}
              </div>
            )}
          </div>
          <div className="pg-fl w-[200px]">
            <b>PLANNER</b>
            <Select value={planner} onChange={setPlanner} ariaLabel="PLANNER" options={[{ value: "", label: "ALL" }, ...PLANNERS.map((p) => ({ value: p, label: p }))]} />
          </div>
          <button type="button" className="cta-btn is-purple" onClick={() => setApplied({ from, to, machines, planner, group })}>
            SEARCH
          </button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Reveal i={0}><Stat label="WORK ORDERS" value={<CountUp value={woCount} />} /></Reveal>
        <Reveal i={1}><Stat label="MACHINES PLANNED" value={<CountUp value={planned} />} /></Reveal>
        <Reveal i={2}><Stat label="TOTAL QTY" value={<CountUp value={qty} />} /></Reveal>
        <Reveal i={3}><Stat label="DOWNTIME HRS" value={<CountUp value={dtHrs} d={1} />} /></Reveal>
      </div>

      <div className="pg-leg" aria-label="PLAN STATUS legend">
        {st.statuses.map((s) => (
          <span key={s.id}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
        <span>
          <i style={{ background: "#8a8892" }} />
          Down Time
        </span>
      </div>

      {groups.length === 0 ? (
        <Empty>
          {noMachines ? "ยังไม่มีเครื่องจักรในระบบ · เมื่อเพิ่มเครื่องจักรแล้ว แผนการผลิตของแต่ละเครื่องจะแสดงที่นี่" : "ไม่พบเครื่องจักร / แผนการผลิตตามเงื่อนไขที่เลือก"}
        </Empty>
      ) : (
        <>
          <div className="pg-scroll hidden md:block" ref={scroller} style={{ "--pg-lw": `${LW}px`, "--pg-rw": `${RW}px`, "--pg-cw": `${CW}px` } as React.CSSProperties}>
            <div className="pg-head">
              <div className="pg-l">
                <span>PART NAME</span>
                <span>START</span>
                <span>END</span>
                <span>HR(S)</span>
                <span>QTY</span>
              </div>
              <div className="pg-r">
                {days.map((d, i) => (
                  <div key={d}>
                    <div className="pg-d" style={{ left: i * 48 * CW, width: 48 * CW }}>{fmtD(d)}</div>
                    {Array.from({ length: 48 }, (_, k) => (
                      <div key={k} className="pg-t" style={{ left: (i * 48 + k) * CW, width: CW }}>{`${Math.floor(k / 2)}:${k % 2 ? "30" : "00"}`}</div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="pg-body">
              <div className="pg-ov" aria-hidden>
                {days.flatMap((_, i) => BREAKS.map(([a, b]) => <div key={`${i}-${a}`} className="pg-brk" style={{ left: ((i * 1440 + a) / 30) * CW, width: ((b - a) / 30) * CW }} />))}
                {nowX !== null && <div className="pg-now" style={{ left: nowX }} />}
              </div>
              {groups.map((g) => {
                const dtStart = g.dts.map((d) => d.begin).sort()[0];
                const dtEnd = g.dts.map((d) => d.end).sort().at(-1) ?? "";
                return (
                  <div key={g.machine}>
                    <div className="pg-row pg-grp">
                      <div className="pg-l"><span>{g.machine} ({g.orders.length})</span></div>
                    </div>
                    {g.dts.length > 0 && (
                      <div className="pg-row">
                        <div className="pg-l">
                          <span>Down Time</span>
                          <span>{hm(dtStart)}</span>
                          <span>{hm(dtEnd)}</span>
                          <span>{g.dts.reduce((a, d) => a + hrs(d.begin, d.end), 0).toFixed(1)}</span>
                          <span />
                        </div>
                        <div className="pg-r">{g.dts.map((d) => bar(`d${d.id}`, d.begin, d.end, "is-dt", {}, <em>Down Time</em>, `Down Time ${hm(d.begin)}-${hm(d.end)}\n${d.types.join(", ")}`))}</div>
                      </div>
                    )}
                    {g.orders.map((o) => (
                      <div key={o.id} className="pg-row">
                        <div className="pg-l">
                          <span title={partName(o)}>{partName(o)}</span>
                          <span>{hm(o.start)}</span>
                          <span>{hm(o.end)}</span>
                          <span>{hrs(o.start, o.end).toFixed(1)}</span>
                          <span>{o.qty.toLocaleString()}</span>
                        </div>
                        <div className="pg-r">{woBar(o)}</div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {groups.map((g) => (
              <Card key={g.machine} title={`${g.machine} (${g.orders.length})`}>
                <div className="flex flex-col gap-2">
                  {g.dts.map((d) => (
                    <div key={d.id} className="rounded-xl bg-[#8a8892] px-3 py-2 text-sm font-bold text-white">Down Time · {hm(d.begin)}-{hm(d.end)}</div>
                  ))}
                  {g.orders.map((o) => {
                    const c = planning.status(o.statusId)?.color ?? "#aaaaaa";
                    return (
                      <button key={o.id} type="button" onClick={() => open(o.id)} className="rounded-xl border border-line/60 bg-surface p-3 text-left" style={{ borderLeft: `6px solid ${c}` }}>
                        <div className="text-sm font-extrabold">{partName(o)}</div>
                        <div className="mt-0.5 text-xs font-bold text-ink-soft">{hm(o.start)}-{hm(o.end)} · {hrs(o.start, o.end).toFixed(1)} HR(S) · QTY {o.qty.toLocaleString()}</div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </PageBody>
  );
}
