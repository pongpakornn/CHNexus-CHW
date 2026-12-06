"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading } from "@/components/layout/Page";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { Columns, Donut, NoData, Reveal } from "../../cims/stock-intel/IntelCharts";
import { KpiCard, Panel } from "../../cims/stock-intel/IntelPanel";
import { isReady, n0, type KanbanData } from "../kanban/shared";

// 📊 KANBAN part of the Manufacturing Dashboard (PLAN-1207 D: replaced the old /mfg/kanban dashboard)
//   kept only what the production sections do not show: Kanban master readiness, waiting qty (รับยอด), cards stuck 30+ min, card status split, cards by customer, FLOW readiness per zone
//   dropped as duplicates: latest orders (= ORDER SUMMARY), TOP 5 kanban (= TOP 5 / ORDERS), ANDON placeholder (= PROBLEMS), cards per zone, full Kanban list (= KANBAN MANAGEMENT)
//   data = GET api/kanban (current state, not per date) · zone = the dashboard ZONE filter · live = coalesced reload, same answer keeps the old object
const PALETTE = ["#2563eb", "#8b5cf6", "#ec4899", "#0ea5e9", "#4f46e5", "#d946ef"];
const OTHER = "#94a3b8";

export const KanbanSection = memo(function KanbanSection({ zone, onZone }: { zone?: string; onZone: (z: string) => void }) {
  const [data, setData] = useState<KanbanData | null>(null);
  const [err, setErr] = useState(false);
  const last = useRef("");
  const load = useCallback(async () => {
    try {
      const d = await api<KanbanData>("/kanban");
      const j = JSON.stringify(d);
      if (j !== last.current) {
        last.current = j;
        setData(d);
      }
      setErr(false);
    } catch {
      setErr(true);
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  const burst = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (burst.current && clearTimeout(burst.current)), []);
  useLive(["kanban"], () => {
    if (burst.current) return;
    burst.current = setTimeout(() => {
      burst.current = null;
      void load();
    }, 1500);
  });

  const s = useMemo(() => {
    if (!data) return null;
    const inZone = (z: string | null) => !zone || z === zone;
    const kanbans = data.kanbans.filter((k) => inZone(k.zone));
    const ids = new Set(kanbans.map((k) => k.id));
    const orders = data.orders.filter((o) => inZone(o.zone));
    const waiting = data.receipts.filter((r) => r.status === "WAITING" && (!zone || ids.has(r.kanbanId)));
    const cust = new Map<string, number>();
    for (const o of orders) cust.set(o.customer || "-", (cust.get(o.customer || "-") ?? 0) + o.cards);
    const byCust = [...cust].sort((a, b) => b[1] - a[1]);
    // customers past 6 fold into "อื่น ๆ" (fixed colour order, never cycled)
    const folded = byCust.length <= 6 ? byCust : [...byCust.slice(0, 5), ["อื่น ๆ", byCust.slice(5).reduce((a, r) => a + r[1], 0)] as [string, number]];
    const zones = new Map<string, { total: number; ready: number }>();
    for (const k of data.kanbans) {
      const z = zones.get(k.zone || "-") ?? { total: 0, ready: 0 };
      z.total++;
      if (isReady(k)) z.ready++;
      zones.set(k.zone || "-", z);
    }
    return {
      total: kanbans.length,
      ready: kanbans.filter(isReady).length,
      waitingQty: waiting.reduce((a, r) => a + r.qty, 0),
      waitingN: waiting.length,
      stuck: data.stuck.filter((c) => inZone(c.zone)),
      queue: orders.reduce((a, o) => a + o.queue, 0),
      running: orders.reduce((a, o) => a + o.running, 0),
      done: orders.reduce((a, o) => a + o.done, 0),
      byCustomer: folded.map(([label, value], i) => ({ key: label, label, value, color: label === "อื่น ๆ" ? OTHER : PALETTE[i % PALETTE.length] })),
      readiness: [...zones].map(([label, v]) => ({ label, total: v.total, ready: v.ready, pct: Math.round((v.ready / v.total) * 100) })).sort((a, b) => a.label.localeCompare(b.label)),
    };
  }, [data, zone]);

  if (!s) return err ? <Empty>โหลดข้อมูล KANBAN ไม่สำเร็จ · ลองใหม่อัตโนมัติเมื่อมีการอัพเดท</Empty> : <Loading />;
  return (
    <>
      {err && <p className="kbb-warn" role="status">ข้อมูล KANBAN อาจไม่ล่าสุด · เชื่อมต่อไม่ได้</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard i={0} label="KANBAN READY" value={s.ready} total={s.total} totalLabel="KANBAN" tone="success" hint="Kanban ที่ตั้งค่า FLOW แล้ว จาก Kanban ทั้งหมด" />
        <KpiCard i={1} label="NOT READY" value={s.total - s.ready} tone="warning" hint="Kanban ที่ยังรอ SET FLOW" />
        <KpiCard i={2} label="WAITING ORDER QTY" value={s.waitingQty} tone="accent" hint={`ยอดที่รับไว้รอสั่งผลิต ${n0(s.waitingN)} รายการ`} />
        <KpiCard i={3} label="CARDS STUCK 30+ MIN" value={s.stuck.length} tone="danger" hint="การ์ดที่ค้างจุดเดิมเกิน 30 นาที" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
        <Reveal>
          <Panel title="CARDS STUCK 30+ MIN" subtitle="การ์ดค้างจุดเดิม · นานสุดอยู่บน" table={{ head: ["KANBAN", "ใบ", "POINT", "ZONE", "นาที"], rows: s.stuck.map((c) => [c.partA || c.code, `${c.seq}/${c.total}`, c.point, c.zone, c.minutes]) }}>
            {s.stuck.length === 0 ? (
              <NoData text="ไม่มีการ์ดค้างจุด" />
            ) : (
              <ul className="grid max-h-[300px] gap-2 overflow-auto">
                {[...s.stuck].sort((a, b) => b.minutes - a.minutes).map((c) => (
                  <li key={c.id} className="md-li">
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-mono">
                        {c.partA || c.code} · ใบ {c.seq}/{c.total}
                      </b>
                      <small className="block truncate text-ink-soft">
                        {c.point}
                        {c.zone && ` · ${c.zone}`}
                      </small>
                    </span>
                    <b className="ml-auto font-mono text-[13px] text-danger">{n0(c.minutes)} นาที</b>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </Reveal>
        <Reveal i={1}>
          <Panel title="CARD STATUS" subtitle="ใบ KANBAN ของใบสั่งผลิต: รอคิว / กำลังผลิต / เสร็จแล้ว">
            <Donut
              title="CARDS"
              slices={[
                { key: "q", label: "QUEUE · รอคิว", value: s.queue, color: "#94a3b8" },
                { key: "r", label: "RUNNING · กำลังผลิต", value: s.running, color: "#2563eb" },
                { key: "d", label: "DONE · เสร็จแล้ว", value: s.done, color: "#16a34a" },
              ]}
            />
          </Panel>
        </Reveal>
        <Reveal i={2}>
          <Panel title="CARDS BY CUSTOMER" subtitle="สัดส่วนใบ KANBAN ตามลูกค้า" table={{ head: ["CUSTOMER", "ใบ"], rows: s.byCustomer.map((c) => [c.label, c.value]) }}>
            <Donut title="CARDS" slices={s.byCustomer} />
          </Panel>
        </Reveal>
        <Reveal i={3}>
          <Panel
            title="FLOW READINESS BY ZONE"
            subtitle="% Kanban ที่ตั้งค่า FLOW แล้ว · กดแท่งเพื่อเลือก ZONE"
            actions={<Link href="/master/kanban" className="btn-ghost">KANBAN MANAGEMENT ↗</Link>}
            table={{ head: ["ZONE", "READY", "TOTAL", "%"], rows: s.readiness.map((z) => [z.label, z.ready, z.total, z.pct]) }}
          >
            <Columns labels={s.readiness.map((z) => z.label)} series={[{ name: "READY %", color: "#16a34a", values: s.readiness.map((z) => z.pct) }]} height={220} onPick={(i) => s.readiness[i].label !== "-" && onZone(s.readiness[i].label)} active={s.readiness.findIndex((z) => z.label === zone)} empty="ยังไม่มีรายการ Kanban" />
          </Panel>
        </Reveal>
      </div>
    </>
  );
});
