"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Empty, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { MonthField } from "@/components/forms/MonthField";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { mergeByKey } from "@/lib/liveRows";
import { WofBack } from "./WofBack";
import { thisMonth } from "@/lib/pp";
import { initials, pctOf, statusTone, type PcMeta, PROD_SOURCES, type PcPlan } from "@/lib/pcwof";
import "./wof.css";

// 🗂 PC › WORK ORDER FOLLOW : การ์ดผู้บันทึก (เจ้าของแผน) → การ์ดแผนลูกค้าของผู้บันทึกนั้น · ?month=&owner=<userId> · + REGISTER PLAN
export default function WofList() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [month, setMonth] = useState(() => params.get("month") || thisMonth());
  const ownerQ = params.get("owner") ?? "";
  const owner = ["me", "all"].includes(ownerQ) ? "" : ownerQ; // "" = recorder cards; read from the URL so BACK (same page, new query) returns to the recorder cards
  const [meta, setMeta] = useState<PcMeta | null>(null);
  const [rows, setRows] = useState<PcPlan[] | null>(null);
  const [q, setQ] = useState("");
  const [reg, setReg] = useState(false);

  useEffect(() => {
    api<PcMeta>("/pcwof/meta")
      .then(setMeta)
      .catch((e) => toast.show("ERROR", (e as Error).message, "error"));
  }, [toast]);
  const ready = meta?.ready === true;

  const load = useCallback(
    async (quiet = false) => {
      try {
        const r = await api<PcPlan[]>("/pcwof/plans", { query: { month, owner: "all" } });
        setRows((p) => (p && quiet ? mergeByKey(p, r, (x) => x.planId) : r));
      } catch (e) {
        if (!quiet) toast.show("ERROR", (e as Error).message, "error");
        setRows((p) => p ?? []);
      }
    },
    [month, toast],
  );
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [ready, load]);
  useLive(["pcwof"], () => (ready ? load(true) : undefined), 60_000);

  function url(m: string, o: string) {
    router.replace(`?month=${m}${o ? `&owner=${encodeURIComponent(o)}` : ""}`, { scroll: false });
  }
  const key = (n: string) => n.trim().toLowerCase();
  const filtered = useMemo(() => {
    const k = key(q);
    return (rows ?? []).filter((s) => !k || `${s.customerCode} ${s.customerName} ${s.month.workOrderNo} ${(s.wos ?? []).map((w) => w.workOrderNo).join(" ")} ${s.owner.name}`.toLowerCase().includes(k));
  }, [rows, q]);
  const list = useMemo(() => filtered.filter((s) => key(s.owner.userId) === key(owner)), [filtered, owner]);
  const recorders = useMemo(() => {
    const m = new Map<string, { user: PcPlan["owner"]; plans: PcPlan[] }>();
    for (const s of filtered) {
      const k = key(s.owner.userId);
      (m.get(k) ?? m.set(k, { user: s.owner, plans: [] }).get(k)!).plans.push(s);
    }
    return [...m.values()].sort((a, b) => a.user.name.localeCompare(b.user.name));
  }, [filtered]);
  const who = (rows ?? []).find((s) => key(s.owner.userId) === key(owner))?.owner;

  return (
    <PageBody>
      <PageHeader
        icon="/icons/ForecastOrder.png"
        title="WORK ORDER FOLLOW"
        subtitle="แผนการผลิตรายชิ้นงานต่อลูกค้า"
        actions={
          <>
            {owner && <WofBack href={`/pc/wof?month=${month}`} />}
            <MonthField value={month} onChange={(m) => (setMonth(m), url(m, owner))} />
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหา ผู้บันทึก / ลูกค้า / W/O" />
            {meta?.can.add && (
              <button type="button" className="cta-btn is-purple" disabled={!ready} onClick={() => setReg(true)}>
                + REGISTER PLAN
              </button>
            )}
          </>
        }
      />
      {meta && !ready ? (
        <div className="mr-off">รอติดตั้งฐานข้อมูล</div>
      ) : !meta || !rows ? (
        <div className="wof-cards" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="nx-skel h-44 rounded-2xl" />
          ))}
        </div>
      ) : (owner ? list : recorders).length === 0 ? (
        <Empty>{rows.length ? "ไม่พบแผนที่ค้นหา" : "ยังไม่มีแผน"}</Empty>
      ) : !owner ? (
        <div className="wof-cards">
          {recorders.map((r, i) => {
            const sum = (f: (p: PcPlan) => number) => r.plans.reduce((t, p) => t + f(p), 0);
            const ord = sum((p) => base(p.progress)), prod = sum((p) => p.progress.produced), del = sum((p) => p.progress.delivered);
            return (
              <button key={r.user.userId} type="button" className="wof-card text-left" style={{ "--i": Math.min(i, 12) } as React.CSSProperties} onClick={() => router.push(`?month=${month}&owner=${encodeURIComponent(r.user.userId)}`, { scroll: false })}>
                <div className="wof-owner">
                  <span className="wof-av" aria-hidden>
                    {initials(r.user.name, r.user.userId)}
                  </span>
                  <span className="wof-owner-tx">
                    <b>{r.user.name}</b>
                    <small>{r.user.department || "-"}</small>
                  </span>
                </div>
                <div className="wof-card-wo">
                  <b>{r.plans.length}</b> CUSTOMERS · <b>{sum((p) => p.items)}</b> PARTS
                </div>
                <Bar label="PRODUCED" v={pctOf(prod, ord)} a={prod} b={ord} top={Math.max(prod, del)} />
                <Bar label="DELIVERED" v={pctOf(del, ord)} a={del} b={ord} top={Math.max(prod, del)} tone="del" />
              </button>
            );
          })}
        </div>
      ) : (
        <>
          {who && (
            <p className="wof-card-wo mb-3">
              RECORDER <b>{who.name}</b>
              {who.department ? ` · ${who.department}` : ""}
            </p>
          )}
          <div className="wof-cards">
            {list.map((s, i) => {
              const tone = statusTone(s.month.status);
              return (
                <Link key={s.planId} href={`/pc/wof/${s.planId}?month=${month}`} className="wof-card" style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
                  <div className="wof-card-h">
                    <b>{s.customerName || s.customerCode}</b>
                    <span>{s.customerCode}</span>
                  </div>
                  <i className={`wof-chip is-${tone}`}>{s.month.status || "DRAFT"}</i>
                  <div className="wof-card-wo">
                    W/O <b>{(s.wos?.length ? s.wos.map((w) => w.workOrderNo || "-").join(" · ") : s.month.workOrderNo) || "-"}</b> · {s.items} PARTS{s.prodSource === "NONE" ? " · MANUAL" : ""}
                  </div>
                  <Bar label="PRODUCED" v={pctOf(s.progress.produced, base(s.progress))} a={s.progress.produced} b={base(s.progress)} top={Math.max(s.progress.produced, s.progress.delivered)} />
                  <Bar label="DELIVERED" v={pctOf(s.progress.delivered, base(s.progress))} a={s.progress.delivered} b={base(s.progress)} top={Math.max(s.progress.produced, s.progress.delivered)} tone="del" />
                </Link>
              );
            })}
          </div>
        </>
      )}
      {reg && (
        <Register
          onClose={() => setReg(false)}
          onDone={(id) => {
            setReg(false);
            router.push(`/pc/wof/${id}?month=${month}`);
          }}
        />
      )}
    </PageBody>
  );
}

// progress base: สั่งผลิต, else the customer Order row; neither filled -> show the quantity instead of a misleading 0%
// base for %: สั่งผลิต -> Order -> PLAN; with none the bars compare produced vs delivered (longer one = full bar)
const base = (p: { order: number; custOrder?: number; plan?: number }) => (p.order > 0 ? p.order : (p.custOrder ?? 0) > 0 ? p.custOrder! : p.plan ?? 0);

function Bar({ label, v, a, b, top, tone }: { label: string; v: number; a: number; b: number; top: number; tone?: string }) {
  const noBase = b <= 0;
  return (
    <div className="wof-bar" title={noBase ? "ยังไม่มียอดสั่งผลิต / Order / PLAN ให้เทียบ · หลอดเทียบยอดผลิตได้กับยอดส่ง" : `${a.toLocaleString("en-US")} / ${b.toLocaleString("en-US")}`}>
      <span>{label}</span>
      <i>
        <u className={tone ? `is-${tone}` : ""} style={{ width: `${noBase ? (top > 0 ? Math.round((a / top) * 100) : 0) : Math.min(100, v)}%` }} />
      </i>
      <b>{noBase ? (a > 0 ? `${a.toLocaleString("en-US")} PCS` : "-") : `${v}%`}</b>
    </div>
  );
}

function Register({ onClose, onDone }: { onClose: () => void; onDone: (id: number) => void }) {
  const toast = useToast();
  const [cust, setCust] = useState<{ code: string; name: string }[] | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [src, setSrc] = useState("EDP");
  useEffect(() => {
    api<{ code: string; name: string }[]>("/pcwof/customers")
      .then(setCust)
      .catch((e) => (toast.show("ERROR", (e as Error).message, "error"), setCust([])));
  }, [toast]);
  const name = cust?.find((c) => c.code === code)?.name ?? "";
  async function save() {
    setBusy(true);
    try {
      const r = await api<{ planId: number }>("/pcwof/plans", { method: "POST", body: { customerCode: code, prodSource: src } });
      toast.show("Saved", "ลงทะเบียนแผนแล้ว", "ok");
      onDone(r.planId);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      title="+ REGISTER PLAN"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cta-btn is-gray" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="cta-btn is-purple" disabled={!code || busy} onClick={save}>
            REGISTER
          </button>
        </>
      }
    >
      <div className="wof-form">
        <div className="wof-fld">
          <span>CUSTOMER CODE</span>
          <ComboBox
            value={code}
            onChange={setCode}
            disabled={!cust}
            ariaLabel="CUSTOMER CODE"
            placeholder={cust ? "พิมพ์ค้นหา / เลือกลูกค้า" : "กำลังโหลด…"}
            options={(cust ?? []).map((c) => ({ value: c.code, label: c.name && c.name !== c.code ? `${c.code} · ${c.name}` : c.code }))}
          />
        </div>
        <div className="wof-fld">
          <span>PROD SOURCE</span>
          <ComboBox value={src} onChange={setSrc} ariaLabel="PROD SOURCE" options={PROD_SOURCES} />
        </div>
        <label className="wof-fld">
          <span>CUSTOMER NAME</span>
          <input value={name} readOnly placeholder="ชื่อลูกค้า (อัตโนมัติ)" />
        </label>
      </div>
    </Modal>
  );
}
