"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { MonthField } from "@/components/forms/MonthField";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { useToast } from "@/components/notifications/Toasts";
import { api, download } from "@/lib/api";
import { sameData, useLive } from "@/lib/live";
import { thisMonth } from "@/lib/pp";
import { pctOf } from "@/lib/pcwof";
import { filterCards, fmt, type LgCards, type LgHistory, type LgMeta } from "@/lib/logistics";
import "../../pc/wof/wof.css";
import { ImportModal } from "./ImportModal";
import "./delivery.css";

// 🚚 LOGISTICS › DELIVERY SCHEDULE: one card per customer (parts, month PLAN / ACTL, last update) · + ADD CUSTOMER · IMPORT / EXPORT / HISTORY
export function DeliveryList() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [month, setMonth] = useState(() => params.get("month") || thisMonth());
  const [meta, setMeta] = useState<LgMeta | null>(null);
  const [data, setData] = useState<LgCards | null>(null);
  const [q, setQ] = useState("");
  const [reg, setReg] = useState(false);
  const [imp, setImp] = useState(0); // >0 = import open (key)
  const [hist, setHist] = useState<LgHistory[] | null | "loading">(null);
  const [histOpen, setHistOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const last = useRef("");

  useEffect(() => {
    api<LgMeta>("/logistics/meta")
      .then(setMeta)
      .catch((e) => toast.show("ERROR", (e as Error).message, "error"));
  }, [toast]);
  const ready = meta?.ready === true && meta.can.view;

  const load = useCallback(
    async (quiet = false) => {
      try {
        const r = await api<LgCards>("/logistics/delivery/customers", { query: { month } });
        if (quiet && sameData(last, r)) return;
        last.current = JSON.stringify(r);
        setData(r);
      } catch (e) {
        if (!quiet) toast.show("ERROR", (e as Error).message, "error");
        setData((p) => p ?? { month, customers: [], lastFile: null });
      }
    },
    [month, toast],
  );
  useEffect(() => {
    if (!ready) return;
    last.current = "";
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [ready, load]);
  useLive(["logistics"], () => (ready ? load(true) : undefined), 60_000);

  const list = useMemo(() => filterCards(data?.customers ?? [], q), [data, q]);
  const changeMonth = (m: string) => {
    setMonth(m);
    setData(null);
    router.replace(`?month=${m}`, { scroll: false });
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
      await download("/logistics/delivery/export", { month });
    } catch (e) {
      toast.show("ERROR", "Export ไม่สำเร็จ\n" + (e as Error).message, "error");
    } finally {
      setExporting(false);
    }
  }

  const canAdd = !!meta?.can.add;
  const last0 = data?.lastFile;
  return (
    <PageBody>
      <PageHeader
        icon="/icons/ForecastOrder.png"
        title="DELIVERY SCHEDULE"
        subtitle="ตารางส่งสินค้ารายเดือนต่อลูกค้า"
        actions={
          <>
            <MonthField value={month} onChange={changeMonth} />
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหา ลูกค้า" />
            <ActionMenu
              actions={[
                ...(canAdd ? [{ key: "import", title: "📂 IMPORT DELIVERY SCHEDULE", detail: "นำเข้าไฟล์ Delivery Schedule ของฝ่ายขาย (1 ชีท = 1 ลูกค้า) ตรวจตัวอย่าง NEW / CHANGED / SAME ก่อนยืนยัน", color: "#0369a1", icon: "import" as const, onClick: () => setImp((n) => n + 1) }] : []),
                { key: "export", title: exporting ? "EXPORTING..." : "EXPORT EXCEL", detail: "ดาวน์โหลดทุกลูกค้าของเดือนนี้เป็น Excel", color: "#16a34a", icon: "export" as const, busy: exporting, onClick: () => void exportXlsx() },
                { key: "history", title: "HISTORY", detail: "ประวัติการนำเข้าไฟล์ของเดือนนี้", color: "#7c3aed", icon: "calendar" as const, onClick: () => void openHistory() },
              ]}
            />
            {canAdd && (
              <button type="button" className="cta-btn is-purple" disabled={!ready} onClick={() => setReg(true)}>
                + ADD CUSTOMER
              </button>
            )}
          </>
        }
      />
      {meta && !meta.ready ? (
        <Empty>ยังไม่ได้ติดตั้งฐานข้อมูล (สคริปต์ 91 + 96)</Empty>
      ) : meta && !meta.can.view ? (
        <Empty>ไม่มีสิทธิ์ดูหน้านี้</Empty>
      ) : !meta || !data ? (
        <div className="wof-cards" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="nx-skel h-44 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Empty>{data.customers.length ? "ไม่พบลูกค้าที่ค้นหา" : `ยังไม่มีลูกค้า${canAdd ? " · กด + ADD CUSTOMER หรือ IMPORT DELIVERY SCHEDULE" : ""}`}</Empty>
      ) : (
        <>
          <div className="lg-upd" role="status" style={{ marginBottom: 8 }}>
            {last0 ? `ไฟล์ล่าสุดของเดือนนี้: ${last0.fileName} · ${last0.importedBy} · ${last0.importedDate}` : "ยังไม่เคยนำเข้าไฟล์ของเดือนนี้"}
          </div>
          <div className="wof-cards">
            {list.map((c, i) => (
              <Link key={c.customer} href={`/logistics/delivery?customer=${encodeURIComponent(c.customer)}&month=${month}`} className="wof-card" style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
                <div className="wof-card-h">
                  <b>{c.name}</b>
                  <span>{c.customer}</span>
                </div>
                <div className="wof-card-wo">{c.parts} PARTS</div>
                <div className="lg-cust-sum">
                  <span className="k-plan">
                    PLAN<b>{fmt(c.plan)}</b>
                  </span>
                  <span className="k-actl">
                    ACTL<b>{fmt(c.actl)}</b>
                  </span>
                </div>
                <div className="wof-bar" title={`${fmt(c.actl)} / ${fmt(c.plan)}`}>
                  <span>ACTL</span>
                  <i>
                    <u className="is-del" style={{ width: `${Math.min(100, pctOf(c.actl, c.plan))}%` }} />
                  </i>
                  <b>{pctOf(c.actl, c.plan)}%</b>
                </div>
                <div className="lg-upd">อัปเดตล่าสุด: {c.updatedAt ? new Date(c.updatedAt).toLocaleString("th-TH") : "-"}</div>
              </Link>
            ))}
          </div>
        </>
      )}
      {reg && (
        <AddCustomer
          onClose={() => setReg(false)}
          onPick={(code) => {
            setReg(false);
            router.push(`/logistics/delivery?customer=${encodeURIComponent(code)}&month=${month}`);
          }}
        />
      )}
      {imp > 0 && (
        <ImportModal
          key={imp}
          month={month}
          onClose={() => setImp(0)}
          onDone={() => {
            setImp(0);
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
          <div className="lg-wrap">
            <table className="lg-tbl-sm">
              <thead>
                <tr>
                  <th>FILE</th>
                  <th>CUSTOMERS</th>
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

// + ADD CUSTOMER: same customer source as WOF REGISTER PLAN (Master.Customers); nothing is saved until a part is added
function AddCustomer({ onClose, onPick }: { onClose: () => void; onPick: (code: string) => void }) {
  const toast = useToast();
  const [cust, setCust] = useState<{ code: string; name: string }[] | null>(null);
  const [code, setCode] = useState("");
  useEffect(() => {
    api<{ code: string; name: string }[]>("/logistics/delivery/master-customers")
      .then(setCust)
      .catch((e) => (toast.show("ERROR", (e as Error).message, "error"), setCust([])));
  }, [toast]);
  const name = cust?.find((c) => c.code === code)?.name ?? "";
  return (
    <Modal
      open
      title="+ ADD CUSTOMER"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="cta-btn is-purple" disabled={!code} onClick={() => onPick(code)}>
            NEXT
          </button>
        </>
      }
    >
      <div className="wof-form">
        <div className="wof-fld">
          <span>CUSTOMER CODE</span>
          <ComboBox value={code} onChange={setCode} disabled={!cust} ariaLabel="CUSTOMER CODE" placeholder={cust ? "พิมพ์ค้นหา / เลือกลูกค้า" : "กำลังโหลด…"} options={(cust ?? []).map((c) => ({ value: c.code, label: c.code, sub: c.name }))} />
        </div>
        <label className="wof-fld">
          <span>CUSTOMER NAME</span>
          <input value={name} readOnly placeholder="ชื่อลูกค้า (อัตโนมัติ)" />
        </label>
      </div>
    </Modal>
  );
}
