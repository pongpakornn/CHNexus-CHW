"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Select } from "@/components/dropdowns/Select";
import { MonthField } from "@/components/forms/MonthField";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { LiveReveal } from "@/components/motion/Reveal";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { thisMonth } from "@/lib/pp";
import { FAMILY_COLOR, FAMILY_PAGES, STATUS_TONE, fmt, mLabel, mcsErr, type McsDashboard, type McsErpStatus } from "@/lib/mcs";
import { BarList, Columns, Donut, Reveal, StackBars } from "../cims/stock-intel/IntelCharts";
import { KpiCard, Panel } from "../cims/stock-intel/IntelPanel";

type Filter = { status?: string; family?: string; month?: string; code?: string };
const FAMS = Object.values(FAMILY_PAGES).map((f) => f.code);
const THB = (v: number) => fmt(v, 0);

// 📦 MCS › DASHBOARD: purchasing / costing charts + "ต้องสั่ง / ควรเตรียมสั่ง" list (click a mark = filter the list)
export default function DashboardPage() {
  const { me } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const admin = !!me?.can.mcsAdmin;
  const [from, setFrom] = useState(thisMonth);
  const [months, setMonths] = useState(6);
  const [d, setD] = useState<McsDashboard | null>(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState<Filter>({});
  const [st, setSt] = useState<McsErpStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<McsDashboard>("/mcs/dashboard", { query: { from, months } });
      setD((cur) => (cur && JSON.stringify({ ...cur, asOf: 0 }) === JSON.stringify({ ...r, asOf: 0 }) ? cur : r)); // asOf changes on every response
      setErr("");
    } catch (e) {
      setErr(mcsErr(e));
    }
  }, [from, months]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  const loadSt = useCallback(async () => {
    try {
      const r = await api<McsErpStatus>("/mcs/erp/status");
      setSt((cur) => (cur && JSON.stringify(cur) === JSON.stringify(r) ? cur : r));
    } catch {
      /* status is optional: dashboard works without it */
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(loadSt, 0);
    return () => clearTimeout(t);
  }, [loadSt]);
  useLive(["mcs", "forecast"], load);
  useLive(["mcs"], loadSt);

  const pick = (nf: Filter) => {
    setF((c) => (JSON.stringify(c) === JSON.stringify(nf) ? {} : nf)); // same mark again = clear
    setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  async function sync() {
    setSyncing(true);
    try {
      await api("/mcs/erp/sync", { method: "POST" });
      toast.show("SYNC ERP", "เริ่มดึงข้อมูล ERP แล้ว", "ok");
      loadSt();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setSyncing(false);
    }
  }

  const m = useMemo(() => {
    if (!d) return null;
    const ml = [...new Set(d.byMonth.map((x) => x.month))].sort();
    const stack = ml.map((mo) => ({ key: mo, label: mLabel(mo), segs: FAMS.map((fa) => ({ key: fa, label: fa, color: FAMILY_COLOR[fa], value: d.byMonth.find((x) => x.month === mo && x.family === fa)?.orderValue ?? 0 })).filter((s) => s.value > 0) }));
    const sum = (k: "needValue" | "receiveValue") => ml.map((mo) => d.byMonth.filter((x) => x.month === mo).reduce((a, x) => a + x[k], 0));
    const share = d.families.filter((x) => x.orderValue > 0).map((x) => ({ key: x.family, label: x.family, value: x.orderValue, color: FAMILY_COLOR[x.family] ?? "#64748b" }));
    const top = d.recommend.filter((r) => r.orderValue != null).sort((a, b) => b.orderValue! - a.orderValue!).slice(0, 10).map((r) => ({ key: r.code, label: r.code, sub: r.name, value: r.orderValue!, color: FAMILY_COLOR[r.family] ?? "#64748b" }));
    return { ml, stack, need: sum("needValue"), rec: sum("receiveValue"), share, top };
  }, [d]);

  const list = useMemo(
    () => (d?.recommend ?? []).filter((r) => (!f.status || r.status === f.status) && (!f.family || r.family === f.family) && (!f.code || r.code === f.code) && (!f.month || r.orderBy?.slice(0, 7) === f.month)),
    [d, f],
  );
  const chip = [f.status, f.family, f.month && mLabel(f.month), f.code].filter(Boolean).join(" · ");

  const header = (
    <PageHeader
      icon="/icons/Dashboard.png"
      title="MCS • DASHBOARD"
      subtitle={d ? `ข้อมูล ณ ${d.asOf} · sync ล่าสุด ${d.lastSync ?? "ยังไม่เคย sync"}` : "Material & Costing System"}
      actions={
        <>
          <MonthField value={from} onChange={setFrom} label="FROM" />
          <div className="w-28">
            <Select ariaLabel="MONTHS" value={String(months)} onChange={(v) => setMonths(Number(v))} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} MONTHS` }))} />
          </div>
          {st?.running && <span className="mcr-pill" style={{ color: "#0369a1", background: "#e0f2fe" }}>กำลังดึงข้อมูล ERP…</span>}
          {admin && <ActionMenu caption={["ERP", "SYNC"]} actions={[{ key: "sync", title: syncing || st?.running ? "SYNCING..." : "SYNC ERP", detail: "ดึง PO / ราคา / ยอดคงเหลือจาก ERP (อ่านอย่างเดียว)", color: "#0284c7", icon: "import", busy: syncing || !!st?.running, disabled: syncing || !!st?.running, onClick: sync }]} />}
        </>
      }
    />
  );
  if (!d || !m)
    return (
      <PageBody>
        {header}
        {err ? <Empty>{err}</Empty> : <Loading />}
      </PageBody>
    );
  if (d.kpis.materials === 0)
    return (
      <PageBody>
        {header}
        <Empty>
          ยังไม่มีวัสดุในระบบ · นำเข้า Part List ที่{" "}
          <Link href="/mcs/materials" className="font-bold text-accent underline">MATERIALS & PART LIST</Link>
        </Empty>
      </PageBody>
    );

  const k = d.kpis;
  return (
    <LiveReveal>
      <PageBody>
        {header}
        {admin && st?.lastError && !st.running && (
          <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-xs font-semibold text-[#991b1b]">ดึงข้อมูล ERP ล่าสุดไม่สำเร็จ</div>
        )}
        {d.coverage.length > 0 && (
          <div className="rounded-2xl border border-[#fed7aa] bg-[#fff7ed] px-4 py-3 text-xs font-semibold text-[#9a3412]">
            <b className="uppercase tracking-wide">COVERAGE</b>
            <ul className="mt-1 list-disc pl-5">{d.coverage.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KpiCard i={0} label="MATERIALS" value={k.materials} tone="info" />
          <KpiCard i={1} label="SHORT" value={k.short} total={k.materials} totalLabel="MATERIALS" tone="danger" icon="/icons/Dashboard.png" active={f.status === "SHORT"} onClick={() => pick({ status: "SHORT" })} hint="ขาดภายในช่วงเดือนที่เลือก" />
          <KpiCard i={2} label="TO ORDER" value={k.toOrder} total={k.materials} totalLabel="MATERIALS" tone="warning" active={f.status === "ORDER"} onClick={() => pick({ status: "ORDER" })} />
          <KpiCard i={3} label="ORDER VALUE THB" value={k.orderValue} text={THB(k.orderValue)} tone="accent" />
          <KpiCard i={4} label="OPEN PO THB" value={k.openPoValue} text={THB(k.openPoValue)} tone="success" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Reveal i={0}>
            <Panel title="ORDER VALUE BY MONTH" subtitle="THB · แยกตามกลุ่ม (กดแท่ง = กรองรายการด้านล่าง)" table={{ head: ["MONTH", ...FAMS, "TOTAL"], rows: m.stack.map((r) => [r.label, ...FAMS.map((fa) => THB(r.segs.find((s) => s.key === fa)?.value ?? 0)), THB(r.segs.reduce((a, s) => a + s.value, 0))]) }}>
              <StackBars rows={m.stack} onPick={(row, seg) => pick({ month: row, family: seg })} active={{ row: f.month ?? null, seg: f.family ?? null }} />
            </Panel>
          </Reveal>
          <Reveal i={1}>
            <Panel title="NEED VS RECEIVE" subtitle="THB ต่อเดือน" table={{ head: ["MONTH", "NEED", "RECEIVE"], rows: m.ml.map((mo, i) => [mLabel(mo), THB(m.need[i]), THB(m.rec[i])]) }}>
              <Columns labels={m.ml.map(mLabel)} series={[{ name: "NEED", color: "#2563eb", values: m.need }, { name: "RECEIVE", color: "#16a34a", values: m.rec }]} onPick={(i) => pick({ month: m.ml[i] })} active={f.month ? m.ml.indexOf(f.month) : null} />
            </Panel>
          </Reveal>
          <Reveal i={0}>
            <Panel title="ORDER SHARE BY FAMILY" subtitle="THB" table={{ head: ["FAMILY", "ORDER THB"], rows: m.share.map((s) => [s.label, THB(s.value)]) }}>
              <Donut slices={m.share} title="ORDER" unit="THB" onPick={(key) => pick({ family: key })} active={f.family ?? null} />
            </Panel>
          </Reveal>
          <Reveal i={1}>
            <Panel title="TOP MATERIALS" subtitle="THB · 10 อันดับมูลค่าสั่งสูงสุด" table={{ head: ["CODE", "NAME", "ORDER THB"], rows: m.top.map((t) => [t.label, t.sub, THB(t.value)]) }}>
              <BarList items={m.top} onPick={(key) => pick({ code: key })} active={f.code ?? null} />
            </Panel>
          </Reveal>
        </div>
        <div ref={listRef} className="scroll-mt-4">
          <Card
            title={`ต้องสั่ง / ควรเตรียมสั่ง • ${list.length.toLocaleString()}`}
            actions={chip ? <button type="button" className="btn-ghost" onClick={() => setF({})}>✕ {chip}</button> : undefined}
            bodyClass="p-0"
          >
            {list.length === 0 ? (
              <Empty>ไม่มีรายการที่ต้องสั่งในช่วงนี้</Empty>
            ) : (
              <div className="overflow-auto">
                <table className="data-table t-center w-full">
                  <thead className="sticky top-0 z-10">
                    <tr><th>STATUS</th><th>FAMILY</th><th>CODE</th><th>NAME</th><th>ORDER BY</th><th>QTY</th><th>VALUE THB</th><th>REASON</th></tr>
                  </thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={`${r.family}-${r.id}`} className="cursor-pointer" onClick={() => router.push(`/mcs/report/${r.family.toLowerCase()}?q=${encodeURIComponent(r.code)}`)}>
                        <td data-l="STATUS"><span className="mcr-pill" style={{ color: STATUS_TONE[r.status].c, background: STATUS_TONE[r.status].bg }}>{STATUS_TONE[r.status].l}</span></td>
                        <td data-l="FAMILY">{r.family}</td>
                        <td data-l="CODE" className="font-mono font-extrabold">{r.code}</td>
                        <td data-l="NAME" className="font-semibold">{r.name}</td>
                        <td data-l="ORDER BY" className="font-mono">{r.orderBy ?? "-"}</td>
                        <td data-l="QTY" className="font-mono">{fmt(r.orderQty, 1)} {r.unit}</td>
                        <td data-l="VALUE THB" className="font-mono">{r.orderValue == null ? "-" : THB(r.orderValue)}</td>
                        <td data-l="REASON" className="text-left text-xs">{r.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </PageBody>
    </LiveReveal>
  );
}
