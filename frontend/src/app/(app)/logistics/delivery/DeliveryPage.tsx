"use client";

import { memo, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { MonthField } from "@/components/forms/MonthField";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { GroupRow } from "@/components/tables/GroupRow";
import { useToast } from "@/components/notifications/Toasts";
import { api, download } from "@/lib/api";
import { useLive } from "@/lib/live";
import { mergeList } from "@/lib/liveRows";
import { useDebounced } from "@/lib/useDebounced";
import { thisMonth } from "@/lib/pp";
import { KINDS, daysOfMonth, fmt, groupRows, isWeekend, totalOf, type LgData, type LgHistory, type LgMeta, type LgRow } from "@/lib/logistics";
import { ImportModal } from "./ImportModal";
import "./delivery.css";

// 🚚 LOGISTICS › DELIVERY SCHEDULE: ตารางรายเดือนต่อลูกค้า · 1 Part = 4 แถว (PLAN / ACTL / BAL / STOCK) x วัน
//   ลูกค้าเกิน 10 กลุ่ม (ALL CUSTOMERS) = พับไว้ก่อน · มือถือ = การ์ดต่อ Part (ไม่เลื่อนข้างทั้งหน้า)
const ALL = "ALL";
const useIsPhone = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(max-width: 767px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );

const PartRows = memo(function PartRows({ r, days, month, today }: { r: LgRow; days: number[]; month: string; today: number }) {
  return (
    <>
      {KINDS.map((k, i) => {
        const d = r[k.key];
        const t = totalOf(k.key, d);
        return (
          <tr key={k.key} className={`k-${k.key}`}>
            {i === 0 && (
              <>
                <td className="c1" rowSpan={4} title={r.partNo}>
                  {r.partNo}
                </td>
                <td className="c2" rowSpan={4} title={r.po}>
                  {r.po}
                </td>
                <td className="c3" rowSpan={4} title={r.order == null ? undefined : String(r.order)}>
                  {r.order == null ? "" : r.order.toLocaleString()}
                </td>
              </>
            )}
            <td className="c4">{k.label}</td>
            {days.map((n) => {
              const v = d[String(n)];
              return (
                <td key={n} className={`${v !== undefined && v < 0 && k.key === "bal" ? "neg " : ""}${n === today ? "is-today " : ""}${isWeekend(month, n) ? "is-we" : ""}`}>
                  {fmt(v)}
                </td>
              );
            })}
            <td className={`tot${k.key === "bal" && t < 0 ? " neg" : ""}`}>{fmt(t)}</td>
          </tr>
        );
      })}
    </>
  );
});

const PartCard = memo(function PartCard({ r, days, month }: { r: LgRow; days: number[]; month: string }) {
  const [open, setOpen] = useState(false);
  const used = open ? days.filter((n) => KINDS.some((k) => r[k.key][String(n)] !== undefined)) : [];
  return (
    <article className="lg-card">
      <header>
        <b>{r.partNo}</b>
        <small>
          {[r.po && `P/O ${r.po}`, r.order != null && `ORDER ${r.order.toLocaleString()}`].filter(Boolean).join(" · ")}
        </small>
      </header>
      <div className="lg-kpis">
        {KINDS.map((k) => {
          const t = totalOf(k.key, r[k.key]);
          return (
            <span key={k.key} className={`k-${k.key}${k.key === "bal" && t < 0 ? " neg" : ""}`}>
              {k.label}
              <b>{fmt(t)}</b>
            </span>
          );
        })}
      </div>
      <button type="button" className="lg-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "▾ ซ่อนรายวัน" : "▸ ดูรายวัน"}
      </button>
      {open && (
        <div className="lg-days">
          <b>DAY</b>
          {KINDS.map((k) => (
            <b key={k.key} style={{ textAlign: "right" }}>
              {k.label}
            </b>
          ))}
          {used.length === 0 && <i style={{ gridColumn: "1 / -1", textAlign: "left" }}>ไม่มียอดรายวัน</i>}
          {used.map((n) => (
            <Row key={n} n={n} r={r} we={isWeekend(month, n)} />
          ))}
        </div>
      )}
    </article>
  );
});
function Row({ n, r, we }: { n: number; r: LgRow; we: boolean }) {
  return (
    <>
      <b className={we ? "is-we" : ""}>{n}</b>
      {KINDS.map((k) => {
        const v = r[k.key][String(n)];
        return (
          <span key={k.key} className={k.key === "bal" && v !== undefined && v < 0 ? "neg" : ""}>
            {fmt(v)}
          </span>
        );
      })}
    </>
  );
}

export default function DeliveryPage() {
  const params = useSearchParams();
  const toast = useToast();
  const phone = useIsPhone();
  const [month, setMonth] = useState(() => params.get("month") || thisMonth());
  const [meta, setMeta] = useState<LgMeta | null>(null);
  const [months, setMonths] = useState<string[]>([]);
  const [data, setData] = useState<LgData | null>(null);
  const [err, setErr] = useState("");
  const [customer, setCustomer] = useState(ALL);
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const [imp, setImp] = useState(false);
  const [hist, setHist] = useState<LgHistory[] | null | "loading">(null);
  const [histOpen, setHistOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api<LgMeta>("/logistics/meta")
      .then(setMeta)
      .catch((e: Error) => setErr(e.message));
  }, []);

  const ready = !!meta?.ready && !!meta.can.view;
  const load = useCallback(
    async (quiet = false) => {
      try {
        const [m, d] = await Promise.all([api<string[]>("/logistics/delivery/months"), api<LgData>("/logistics/delivery", { query: { month } })]);
        setMonths((cur) => (JSON.stringify(cur) === JSON.stringify(m) ? cur : m));
        setData((prev) => mergeList(prev, d, "rows", (x) => x.partNo + x.sortNo));
        setErr("");
      } catch (e) {
        if (!quiet) setErr((e as Error).message);
      }
    },
    [month],
  );
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      setData(null);
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [ready, load]);
  useLive(["logistics"], () => (ready ? load(true) : undefined));

  const days = useMemo(() => daysOfMonth(month), [month]);
  const today = month === thisMonth() ? new Date().getDate() : 0;
  const groups = useMemo(() => groupRows(data?.rows ?? [], customer === ALL ? "" : customer, dq), [data, customer, dq]);
  const defCollapsed = customer === ALL && groups.length > 10;
  const isCollapsed = (n: string) => defCollapsed !== toggled.has(n);
  const flipGroup = useCallback((n: string) => setToggled((s) => (s.delete(n) || s.add(n), new Set(s))), []);
  const custOptions = useMemo(() => [{ value: ALL, label: "ALL CUSTOMERS" }, ...(data?.customers ?? []).map((c) => ({ value: c.name, label: c.name, sub: `${c.parts} PARTS` }))], [data]);

  const changeMonth = (m: string) => {
    setMonth(m);
    setToggled(new Set());
    setCustomer(ALL);
  };
  async function openHistory() {
    setHistOpen(true);
    setHist("loading");
    try {
      setHist(await api<LgHistory[]>("/logistics/delivery/history", { query: { month } }));
    } catch (e) {
      setHist([]);
      toast.show("ERROR", (e as Error).message, "error");
    }
  }
  async function exportXlsx() {
    if (exporting) return;
    setExporting(true);
    try {
      await download("/logistics/delivery/export", { month, customer: customer === ALL ? "" : customer });
    } catch (e) {
      toast.show("ERROR", "Export ไม่สำเร็จ\n" + (e as Error).message, "error");
    } finally {
      setExporting(false);
    }
  }

  const header = (actions?: React.ReactNode) => <PageHeader icon="/icons/ForecastOrder.png" title="DELIVERY SCHEDULE" subtitle={month} actions={actions} />;

  if (!meta) return <PageBody>{header()}{err ? <Empty>{err}</Empty> : <Loading />}</PageBody>;
  if (!meta.ready) return <PageBody>{header()}<Empty>ยังไม่ได้ติดตั้งฐานข้อมูล (สคริปต์ 91)</Empty></PageBody>;
  if (!meta.can.view) return <PageBody>{header()}<Empty>ไม่มีสิทธิ์ดูหน้านี้</Empty></PageBody>;

  const last = data?.lastFile;
  const colSpan = 5 + days.length;
  return (
    <PageBody>
      {header(
        <ActionMenu
          actions={[
            ...(meta.can.add ? [{ key: "import", title: "📂 IMPORT DELIVERY SCHEDULE", detail: "นำเข้าไฟล์ Delivery Schedule ของฝ่ายขาย (1 ชีท = 1 ลูกค้า) ตรวจตัวอย่างก่อนยืนยัน", color: "#0369a1", icon: "import" as const, onClick: () => setImp(true) }] : []),
            { key: "export", title: exporting ? "EXPORTING..." : "EXPORT EXCEL", detail: "ดาวน์โหลดเป็น Excel ตามเดือนและลูกค้าที่เลือก", color: "#16a34a", icon: "export" as const, busy: exporting, onClick: () => void exportXlsx() },
            { key: "history", title: "HISTORY", detail: "ประวัติการนำเข้าไฟล์ของเดือนนี้", color: "#7c3aed", icon: "calendar" as const, onClick: () => void openHistory() },
          ]}
        />,
      )}

      <div className="lg-bar">
        <MonthField value={month} onChange={changeMonth} />
        {months.length > 0 && (
          <label>
            MONTHS WITH DATA
            <Select value={months.includes(month) ? month : ""} onChange={(v) => v && changeMonth(v)} ariaLabel="เดือนที่มีข้อมูล" options={[{ value: "", label: "—" }, ...months.map((m) => ({ value: m, label: m }))]} />
          </label>
        )}
        <label>
          CUSTOMER
          <ComboBox value={customer} options={custOptions} onChange={(v) => setCustomer(v || ALL)} ariaLabel="ลูกค้า" />
        </label>
        <label>
          PART NO
          <input className="lg-field" value={q} placeholder="ค้นหา Part No" onChange={(e) => setQ(e.target.value)} />
        </label>
        <span className="lg-last" role="status">
          {last ? `ไฟล์ล่าสุด: ${last.fileName} · ${last.importedBy} · ${last.importedDate}` : "ยังไม่เคยนำเข้าไฟล์ของเดือนนี้"}
        </span>
      </div>

      {err && !data ? (
        <Empty>{err}</Empty>
      ) : !data ? (
        <Loading />
      ) : data.rows.length === 0 ? (
        <Empty>ยังไม่มีข้อมูล Delivery Schedule ของเดือน {month}{meta.can.add ? " · เลือก IMPORT DELIVERY SCHEDULE เพื่อนำเข้าไฟล์" : ""}</Empty>
      ) : groups.length === 0 ? (
        <Empty>ไม่พบ Part ที่ตรงกับตัวกรอง</Empty>
      ) : phone ? (
        <div>
          {groups.map((g) => (
            <section key={g.name}>
              <button type="button" className="lg-grp" aria-expanded={!isCollapsed(g.name)} onClick={() => flipGroup(g.name)}>
                {g.name}
                <small>{g.parts.length} PARTS</small>
                <span className={`group-chev ${isCollapsed(g.name) ? "" : "is-open"}`} aria-hidden>
                  ▸
                </span>
              </button>
              {!isCollapsed(g.name) && g.parts.map((r) => <PartCard key={r.partNo + r.sortNo} r={r} days={days} month={month} />)}
            </section>
          ))}
        </div>
      ) : (
        <div className="lg-wrap">
          <table className="lg-tbl">
            <thead>
              <tr>
                <th className="c1">PART NO</th>
                <th className="c2">P/O</th>
                <th className="c3">ORDER</th>
                <th className="c4">STEP</th>
                {days.map((n) => (
                  <th key={n} className={`${n === today ? "is-today " : ""}${isWeekend(month, n) ? "is-we" : ""}`}>
                    {n}
                  </th>
                ))}
                <th className="tot">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <GroupBody key={g.name} name={g.name} parts={g.parts} collapsed={isCollapsed(g.name)} onToggle={flipGroup} colSpan={colSpan} days={days} month={month} today={today} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {imp && (
        <ImportModal
          month={month}
          onClose={() => setImp(false)}
          onDone={() => {
            setImp(false);
            void load();
          }}
        />
      )}
      <Modal open={histOpen} title="HISTORY • IMPORT" onClose={() => setHistOpen(false)} size="xl">
        {hist === "loading" || hist === null ? (
          <Loading compact />
        ) : hist.length === 0 ? (
          <Empty>ยังไม่มีประวัติการนำเข้าของเดือน {month}</Empty>
        ) : (
          <div className="lg-wrap" style={{ maxHeight: "55vh" }}>
            <table className="lg-tbl-sm">
              <thead>
                <tr>
                  <th>FILE</th>
                  <th>SHEETS</th>
                  <th>PARTS</th>
                  <th>CELLS</th>
                  <th>BY</th>
                  <th>DATE</th>
                </tr>
              </thead>
              <tbody>
                {hist.map((h) => (
                  <tr key={h.fileId}>
                    <td>{h.fileName}</td>
                    <td>{h.sheets}</td>
                    <td>{h.parts}</td>
                    <td>{h.cells.toLocaleString()}</td>
                    <td>{h.importedBy}</td>
                    <td>{h.importedDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </PageBody>
  );
}

const GroupBody = memo(function GroupBody({ name, parts, collapsed, onToggle, colSpan, days, month, today }: { name: string; parts: LgRow[]; collapsed: boolean; onToggle: (n: string) => void; colSpan: number; days: number[]; month: string; today: number }) {
  return (
    <>
      <GroupRow colSpan={colSpan} label="CUSTOMER" value={name} count={parts.length} collapsed={collapsed} onToggle={() => onToggle(name)} />
      {!collapsed && parts.map((r) => <PartRows key={r.partNo + r.sortNo} r={r} days={days} month={month} today={today} />)}
    </>
  );
});
