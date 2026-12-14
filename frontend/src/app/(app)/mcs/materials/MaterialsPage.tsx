"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { ImportReview } from "@/components/import/ImportReview";
import type { ImportPreview } from "@/components/import/types";
import { Badge, Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { Pager } from "@/components/tables/Pager";
import { useAuth } from "@/lib/auth";
import { api, download, upload } from "@/lib/api";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { fmt, type McsMaterial, type McsSummary } from "@/lib/mcs";
import { DetailModal } from "./DetailModal";
import { SettingsModal } from "./SettingsModal";

const PAGE = 50;
const FAMILIES = ["CPN", "COIL", "PIPE", "SUS", "SUBCON", "FSUP", "GSUP"];

// searchable text of a row = every visible column
const hay = (m: McsMaterial) => [m.code, m.name, m.spec, m.unit, m.stockName, m.supplier, m.category, m.origin, m.isActive ? "ACTIVE" : "INACTIVE"].join(" ").toLowerCase();

// 📦 MCS › MATERIALS & PART LIST: material master per report family (+ usage per FG in the detail window)
export default function MaterialsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const fam = FAMILIES.includes(params.get("family") ?? "") ? (params.get("family") as string) : "CPN";
  const [sum, setSum] = useState<McsSummary | null>(null);
  const [data, setData] = useState<{ family: string; rows: McsMaterial[] } | null>(null);
  const [err, setErr] = useState("");
  const [key, setKey] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number | "new" | null>(null);
  const [settings, setSettings] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const canEdit = !!(sum?.can.edit ?? me?.can.mcsEdit);
  const admin = !!(sum?.can.admin ?? me?.can.mcsAdmin);
  const q = useDeferredValue(key);

  const load = useCallback(async () => {
    try {
      const [rows, s] = await Promise.all([api<McsMaterial[]>("/mcs/materials", { query: { family: fam } }), api<McsSummary>("/mcs/summary")]);
      setData((cur) => {
        if (!cur || cur.family !== fam) return { family: fam, rows };
        const next = mergeByKey(cur.rows, rows, (r) => r.id);
        if (next === cur.rows) return cur;
        flashKeys(changedKeys(cur.rows, rows, (r) => r.id));
        return { family: fam, rows: next };
      });
      setSum((cur) => (JSON.stringify(cur) === JSON.stringify(s) ? cur : s));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [fam]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["mcs"], load);

  const rows = useMemo(() => (data?.family === fam ? data.rows : null), [data, fam]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = useMemo(() => (rows ? (words.length ? rows.filter((m) => { const h = hay(m); return words.every((w) => h.includes(w)); }) : rows) : []), [rows, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = Math.max(1, Math.ceil(hit.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const view = hit.slice(cur * PAGE, (cur + 1) * PAGE);

  const goFam = (f: string) => {
    setPage(0);
    setKey("");
    router.replace(`/mcs/materials?family=${f}`, { scroll: false });
  };

  async function pick(file: File) {
    setBusy(true);
    try {
      // shared ImportPreviewDto (id = upload token, rows, errors) - same as every other import
      const r = await upload<ImportPreview>("/mcs/import/preview", file, { family: fam });
      setPreview({ ...r, file: r.file || file.name, title: r.title || `MCS PART LIST · ${fam}`, errors: r.errors ?? [] });
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function exportXlsx() {
    if (exporting) return;
    setExporting(true);
    try {
      await download("/mcs/materials/export", { family: fam });
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <PageBody className="md-gray">
      <PageHeader
        icon="/icons/StoreWarehouse.png"
        title="MATERIALS & PART LIST"
        subtitle="MCS · รายการวัสดุ / ชิ้นส่วนตามกลุ่มรายงาน"
        actions={
          <>
            {canEdit && (
              <button type="button" className="btn bg-accent" onClick={() => setOpen("new")}>
                ＋ ADD MATERIAL
              </button>
            )}
            <ActionMenu
              caption={admin ? ["MCS", "EXPORT · SETTINGS · IMPORT"] : ["MCS", "EXPORT"]}
              actions={[
                { key: "export", title: exporting ? "EXPORTING..." : `EXPORT EXCEL (${fam})`, detail: "ดาวน์โหลดรายการวัตถุดิบของกลุ่มนี้เป็น Excel", color: "#16a34a", icon: "export", busy: exporting, onClick: exportXlsx },
                ...(admin
                  ? [
                      { key: "settings", title: "SETTINGS", detail: "ค่าตั้งต้นของ MCS: Stock Days · Work Days · Buffer · SUS Round · VAT · Fee · USD Rate", color: "#7c3aed", icon: "setup" as const, onClick: () => setSettings(true) },
                      { key: "import", title: busy ? "READING..." : `IMPORT EXCEL (${fam})`, detail: "นำเข้า Part List จาก Excel ของกลุ่มนี้ ตรวจสรุปก่อนยืนยัน", color: "#0284c7", icon: "import" as const, busy, onClick: () => fileRef.current?.click() },
                    ]
                  : []),
              ]}
            />
          </>
        }
      />
      <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      <Card title={`${fam} • ${(rows?.length ?? 0).toLocaleString()}`}>
        <div className="md-toolbar">
          <div className="md-seg" role="tablist" style={{ "--n": FAMILIES.indexOf(fam) } as React.CSSProperties}>
            <span className="md-seg-glider" aria-hidden />
            {FAMILIES.map((f) => (
              <button key={f} type="button" role="tab" aria-selected={fam === f} className={fam === f ? "is-on" : ""} onClick={() => f !== fam && goFam(f)}>
                {f}
                <b>{(sum?.families.find((x) => x.code === f)?.materials ?? 0).toLocaleString()}</b>
              </button>
            ))}
          </div>
          <SearchBox value={key} onChange={(v) => (setKey(v), setPage(0))} placeholder="ค้นหา CODE / NAME / SPEC / SUPPLIER ..." className="md-search ml-auto" />
        </div>
        {err && !rows ? (
          <Empty>โหลดข้อมูลไม่สำเร็จ: {err}</Empty>
        ) : !rows ? (
          <Loading />
        ) : view.length === 0 ? (
          <Empty>{rows.length ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มีวัสดุในกลุ่มนี้"}</Empty>
        ) : (
          <>
            <div className="overflow-auto">
              <table className="data-table t-center w-full">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>CODE</th><th>NAME</th><th>SPEC</th><th>UNIT</th><th>STOCK</th><th>PRICE THB</th><th>LOT</th><th>BOX</th><th>STOCK DAYS</th><th>SUPPLIER</th><th>CATEGORY</th><th>ORIGIN</th><th>USES</th><th>ACTIVE</th>
                  </tr>
                </thead>
                <tbody>
                  {view.map((m) => (
                    <tr key={m.id} data-key={m.id} className={`cursor-pointer ${m.isActive ? "" : "opacity-60"}`} onClick={() => setOpen(m.id)}>
                      <td data-l="CODE" className="font-mono font-extrabold">{m.code}</td>
                      <td data-l="NAME" className="font-semibold">{m.name || "-"}</td>
                      <td data-l="SPEC">{m.spec || "-"}</td>
                      <td data-l="UNIT">{m.unit || "-"}</td>
                      <td data-l="STOCK" className="font-mono">{m.stockQty == null ? "-" : `${fmt(m.stockQty)}${m.stockName ? ` · ${m.stockName}` : ""}`}</td>
                      <td data-l="PRICE THB" className="font-mono">{fmt(m.priceThb)}</td>
                      <td data-l="LOT" className="font-mono">{fmt(m.lotSize)}</td>
                      <td data-l="BOX" className="font-mono">{fmt(m.boxQty)}</td>
                      <td data-l="STOCK DAYS" className="font-mono">{fmt(m.stockDays, 1)}</td>
                      <td data-l="SUPPLIER">{m.supplier || "-"}</td>
                      <td data-l="CATEGORY">{m.category || "-"}</td>
                      <td data-l="ORIGIN">{m.origin || "-"}</td>
                      <td data-l="USES" className="font-mono">{m.uses.toLocaleString()}</td>
                      <td data-l="ACTIVE">{m.isActive ? <Badge color="var(--success)">ACTIVE</Badge> : <Badge color="#9a95a6">INACTIVE</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={cur} pages={pages} total={hit.length} size={PAGE} onPage={setPage} />
          </>
        )}
      </Card>

      {open != null && <DetailModal key={String(open)} id={open} family={fam} canEdit={canEdit} onClose={() => setOpen(null)} onSaved={load} onCreated={(id) => (load(), setOpen(id))} />}
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
      {preview && (
        <ImportReview
          preview={preview}
          applyUrl="/mcs/import/apply"
          onClose={() => setPreview(null)}
          onDone={() => {
            setPreview(null);
            load();
          }}
        />
      )}
    </PageBody>
  );
}
