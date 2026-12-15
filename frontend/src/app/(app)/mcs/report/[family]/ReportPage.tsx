"use client";

import { Fragment, memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/dropdowns/Select";
import { MonthField } from "@/components/forms/MonthField";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Pager } from "@/components/tables/Pager";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { thisMonth } from "@/lib/pp";
import { FAMILY_PAGES, STATUS_TONE, fmt, mLabel, mcsErr, type McsReport, type McsReportRow, type McsStatus } from "@/lib/mcs";
import "../../../pp/pp.css";
import "../../mcs.css";

const PAGE = 50;
const STATUSES = ["ALL", "SHORT", "ORDER", "OK", "NODATA"];
const n1 = (v: number | null | undefined) => (v == null || v === 0 ? "-" : fmt(v, 1));
const n0 = (v: number | null | undefined) => (v == null || v === 0 ? "-" : fmt(v, 0));
const hay = (r: McsReportRow) => [r.code, r.name, r.spec, r.unit, r.status, r.note].join(" ").toLowerCase();

const Pill = ({ s }: { s: McsStatus }) => (
  <span className="mcr-pill" style={{ color: STATUS_TONE[s].c, background: STATUS_TONE[s].bg }}>
    {STATUS_TONE[s].l}
  </span>
);

function Mat({ r, stockLabel }: { r: McsReportRow; stockLabel: string }) {
  const full = [r.name, r.spec && r.spec !== r.name ? r.spec : null, r.unit].filter(Boolean).join(" · ");
  const line3 = `${r.stock == null ? "-" : fmt(r.stock, 1)} (${stockLabel}) · THB ${fmt(r.priceThb)}${r.openPo ? ` · PO ${fmt(r.openPo, 1)}` : ""}`;
  return (
    <>
      <span className="mcr-code">{r.code}</span> <Pill s={r.status} />
      <span className="mcr-sub" title={full}>{full}</span>
      <span className="mcr-sub" title={line3}>{line3}</span>
    </>
  );
}

const Row = memo(function Row({ r, open, stockLabel, onToggle }: { r: McsReportRow; open: boolean; stockLabel: string; onToggle: (id: number) => void }) {
  return (
    <>
      <tr className="wl-row" data-key={r.id}>
        <td className="wl-stick mcr-mat">
          <button type="button" className={`mcr-tog ${open ? "is-open" : ""}`} aria-expanded={open} aria-label="FG" disabled={!r.fgs.length} onClick={() => onToggle(r.id)}>
            ▸
          </button>
          <Mat r={r} stockLabel={stockLabel} />
        </td>
        {r.cells.map((c) => (
          <Fragment key={c.month}>
            <td className="wl-blk">{n1(c.need)}</td>
            <td>{n1(c.receive)}</td>
            <td className={(c.remain ?? 0) < 0 ? "wl-neg" : ""}>{n1(c.remain)}</td>
            <td className={(c.order ?? 0) > 0 ? "mcr-ord" : ""}>{n1(c.order)}</td>
          </Fragment>
        ))}
      </tr>
      {open &&
        r.fgs.map((g, gi) => (
          <tr key={`${g.fgCode ?? ""}|${gi}`} className="mcr-fg">
            <td className="wl-stick mcr-mat">
              <span className="mcr-code">{g.fgCode ?? "-"}</span>
              <span className="mcr-sub">{g.fgName ?? "-"} · x{fmt(g.factor, 3)}</span>
            </td>
            {g.qty.map((q, i) => (
              <td key={i} colSpan={4} className="wl-blk" style={{ textAlign: "center" }}>
                {n1(q)}
              </td>
            ))}
          </tr>
        ))}
    </>
  );
});

const Card1 = memo(function Card1({ r, months, stockLabel }: { r: McsReportRow; months: string[]; stockLabel: string }) {
  return (
    <div className="mcr-card" data-key={r.id}>
      <Mat r={r} stockLabel={stockLabel} />
      <table>
        <thead>
          <tr><th>MONTH</th><th>NEED</th><th>REC</th><th title="คงเหลือสิ้นเดือน">REMAIN</th><th>ORDER</th></tr>
        </thead>
        <tbody>
          {r.cells.map((c, i) => (
            <tr key={months[i] ?? c.month}>
              <td>{mLabel(c.month)}</td>
              <td>{n1(c.need)}</td>
              <td>{n1(c.receive)}</td>
              <td className={(c.remain ?? 0) < 0 ? "wl-neg" : ""}>{n1(c.remain)}</td>
              <td className={(c.order ?? 0) > 0 ? "mcr-ord" : ""}>{n1(c.order)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

// 📦 MCS › report of one family: Workload-style grid (material | month x NEED / REC / REMAIN / ORDER)
export default function ReportPage() {
  const { family: slug } = useParams<{ family: string }>();
  const def = FAMILY_PAGES[String(slug).toLowerCase()];
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const q0 = params.get("q") ?? "";
  const status = STATUSES.includes(params.get("status") ?? "") ? (params.get("status") as string) : "ALL";
  const from = params.get("from") || thisMonth();
  const months = Math.min(12, Math.max(1, Number(params.get("months")) || 6));
  const [key, setKey] = useState(q0);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [data, setData] = useState<McsReport | null>(null);
  const [err, setErr] = useState("");
  const q = useDeferredValue(key);

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    setPage(0);
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  };

  const code = def?.code;
  const load = useCallback(async () => {
    if (!code) return;
    try {
      const r = await api<McsReport>(`/mcs/report/${code.toLowerCase()}`, { query: { from, months } });
      setData((cur) => {
        if (!cur || cur.family !== r.family || cur.from !== r.from || cur.months.length !== r.months.length) return r;
        const rows = mergeByKey(cur.rows, r.rows, (x) => x.id);
        if (rows !== cur.rows) flashKeys(changedKeys(cur.rows, r.rows, (x) => x.id));
        return { ...r, rows };
      });
      setErr("");
    } catch (e) {
      setErr(mcsErr(e));
    }
  }, [code, from, months]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["mcs", "forecast"], load);

  const rows = data && data.family === code ? data.rows : null;
  const hit = useMemo(() => {
    if (!rows) return [];
    const w = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => (status === "ALL" || r.status === status) && w.every((x) => hay(r).includes(x)));
  }, [rows, q, status]);
  const pages = Math.max(1, Math.ceil(hit.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const view = hit.slice(cur * PAGE, (cur + 1) * PAGE);
  const toggle = useCallback((id: number) => setOpen((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), []);

  if (!def) return <PageBody><Empty>ไม่พบรายงานนี้</Empty></PageBody>;
  const stockLabel = data?.stockSource === "NEXUS" ? "NEXUS" : "ERP";
  const ms = data?.months ?? [];

  return (
    <PageBody className="pp-page">
      <PageHeader
        icon={def.icon}
        title={def.title}
        subtitle={`MCS · ${def.sub}${data ? ` · ข้อมูล ณ ${data.asOf} · STOCK จาก ${stockLabel}` : ""}`}
        actions={
          <>
            <MonthField value={from} onChange={(v) => setParam("from", v)} label="FROM" />
            <div className="w-28">
              <Select ariaLabel="MONTHS" value={String(months)} onChange={(v) => setParam("months", v)} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} MONTHS` }))} />
            </div>
          </>
        }
      />
      {data?.coverage?.map((c) => (
        <div key={c} className="pp-note">⚠ {c}</div>
      ))}
      <Card
        title={`${def.code} • ${hit.length.toLocaleString()}`}
        actions={
          <>
            <div className="w-36">
              <Select ariaLabel="STATUS" value={status} onChange={(v) => setParam("status", v === "ALL" ? "" : v)} options={STATUSES.map((s) => ({ value: s, label: s === "ALL" ? "ALL STATUS" : STATUS_TONE[s as McsStatus].l }))} />
            </div>
            <SearchBox value={key} onChange={(v) => (setKey(v), setPage(0))} placeholder="ค้นหา CODE / NAME / SPEC ..." />
          </>
        }
        bodyClass="p-0"
      >
        {err && !rows ? (
          <Empty>{err}</Empty>
        ) : !rows ? (
          <Loading />
        ) : view.length === 0 ? (
          <Empty>{rows.length ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มีวัสดุในกลุ่มนี้ · นำเข้าที่ MATERIALS & PART LIST"}</Empty>
        ) : (
          <>
            <div className="pp-scroll wl-scroll mcr-scroll hidden sm:block">
              <table className="wl-table">
                <thead>
                  <tr className="wl-h1">
                    <th className="mcr-corner" rowSpan={2}>MATERIAL</th>
                    {ms.map((m, i) => (
                      <th key={m} colSpan={4} className={`wl-mon ${i === 0 ? "is-n" : ""}`}>{mLabel(m)}</th>
                    ))}
                  </tr>
                  <tr className="wl-h2">
                    {ms.map((m) => (
                      <Fragment key={m}>
                        <th className="wl-blk">NEED</th>
                        <th>REC</th>
                        <th title="คงเหลือสิ้นเดือน">REMAIN</th>
                        <th className="is-day">ORDER</th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.map((r) => (
                    <Row key={r.id} r={r} open={open.has(r.id)} stockLabel={stockLabel} onToggle={toggle} />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="mcr-foot">
                    <td className="wl-stick mcr-mat">
                      TOTAL VALUE
                      <small>THB · ตามคอลัมน์ NEED / REC / ORDER</small>
                    </td>
                    {data!.totals.map((t) => (
                      <Fragment key={t.month}>
                        <td className="wl-blk" title="มูลค่าที่ต้องใช้">{n0(t.needValue)}</td>
                        <td title="มูลค่าที่รับเข้า">{n0(t.receiveValue)}</td>
                        <td />
                        <td className={(t.orderValue ?? 0) > 0 ? "mcr-ord" : ""} title="มูลค่าที่ต้องสั่ง">{n0(t.orderValue)}</td>
                      </Fragment>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="grid gap-3 p-3 sm:hidden">
              {view.map((r) => (
                <Card1 key={r.id} r={r} months={ms} stockLabel={stockLabel} />
              ))}
              <div className="mcr-card text-xs font-bold">
                TOTAL VALUE (THB)
                {data!.totals.map((t) => (
                  <div key={t.month} className="flex justify-between"><span>{mLabel(t.month)}</span><span>ORDER {fmt(t.orderValue, 0)}</span></div>
                ))}
              </div>
            </div>
            <Pager page={cur} pages={pages} total={hit.length} size={PAGE} onPage={setPage} />
          </>
        )}
      </Card>
    </PageBody>
  );
}
