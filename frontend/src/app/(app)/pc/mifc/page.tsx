"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox, Stat } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Select } from "@/components/dropdowns/Select";
import { RowAction, RowActions } from "@/components/button-action/RowAction";
import { Pager } from "@/components/tables/Pager";
import { useAuth } from "@/lib/auth";
import { stamp } from "@/lib/format";
import { useLive } from "@/lib/live";
import { useDebounced } from "@/lib/useDebounced";
import { ApiError, CONFLICT_MSG, mifcApi } from "./lib/api";
import { CHART_TYPES, type ChartInput, type ChartSummary } from "./lib/types";
import { ChartFormModal } from "./components/ChartFormModal";
import { StatusBadge, TypeBadge } from "./components/Badges";
import { FlowShow } from "./components/FlowShow";

// 🗂 PC › MIFC SYSTEMS (repo ChartsPage): MIFC list · search / TYPE / STATUS · 50 per page · phone = cards (data-table)
//   row click / 👁 = open canvas · ✏ = edit header · 🗑 = delete (soft) · rights from me.can (server checks again)
type Status = "ALL" | "ACTIVE" | "DRAFT";
const STATUSES: Status[] = ["ALL", "ACTIVE", "DRAFT"];
const PAGE = 50;
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export default function MifcSystemsPage() {
  const router = useRouter();
  const toast = useToast();
  const dlg = useDialogs();
  const can = useAuth().me?.can ?? {};
  const [charts, setCharts] = useState<ChartSummary[] | null>(null);
  const [key, setKey] = useState("");
  const k = useDebounced(key, 200);
  const [type, setType] = useState("");
  const [status, setStatus] = useState<Status>("ALL");
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<{ chart: ChartSummary | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<number | null>(null); // 👁 FLOW SHOW
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(
    async (quiet = false) => {
      try {
        setCharts(await mifcApi.listCharts());
      } catch (e) {
        if (!quiet) toast.show("ERROR", "โหลดรายการ MIFC ไม่สำเร็จ\n" + (e as Error).message, "error");
        if (!quiet) setCharts((c) => c ?? []);
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["mifc"], () => load(true)); // other users add / edit / save flow = list refreshes itself

  const rows = useMemo(() => {
    const words = k.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (charts ?? [])
      .filter((c) => (!type || c.chartType === type) && (status === "ALL" || (status === "ACTIVE") === (c.status === "Active")))
      .filter((c) => {
        const text = [c.code, c.name, c.lineName, c.partNo, c.partName, c.customer, c.description].filter(Boolean).join(" ").toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [charts, k, type, status]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const shown = rows.slice(cur * PAGE, cur * PAGE + PAGE);
  const all = charts ?? [];
  const counts = { ALL: all.length, ACTIVE: all.filter((c) => c.status === "Active").length, DRAFT: all.filter((c) => c.status !== "Active").length };

  const open = (c: ChartSummary) => router.push(`/pc/mifc/${c.id}`);

  async function submit(input: ChartInput) {
    const editing = form?.chart;
    setBusy(true);
    setFormError(null);
    try {
      if (editing) {
        const saved = await mifcApi.updateChart(editing.id, { ...input, version: editing.version });
        toast.show("SAVED", `บันทึกการแก้ไขเรียบร้อย\n${saved.code} — ${saved.name}`, "ok");
      } else {
        const created = await mifcApi.createChart(input);
        toast.show("SAVED", `สร้าง MIFC เรียบร้อย\n${created.code} — คลิกที่แถวเพื่อเริ่มสร้าง Flow`, "ok");
      }
      setForm(null);
      load(true);
    } catch (e) {
      setFormError(e instanceof ApiError && e.status === 409 ? `${CONFLICT_MSG}
${e.message}` : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: ChartSummary) {
    if (!(await dlg.confirm({ title: "DELETE MIFC", message: `ลบ ${c.code} — ${c.name} ?\nข้อมูลจะถูกซ่อน (soft delete) และยังเก็บประวัติไว้`, ok: "DELETE", danger: true }))) return;
    try {
      await mifcApi.deleteChart(c.id);
      toast.show("DELETED", `ลบ MIFC ${c.code} เรียบร้อย`, "ok");
      load(true);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }

  return (
    <PageBody className="md-gray">
      <PageHeader
        icon="/icons/Kanban.png"
        title="MIFC SYSTEMS"
        subtitle="PC · Material & Information Flow Chart"
        actions={
          can.pcMifcAdd && (
            <button type="button" className="btn bg-accent" onClick={() => (setFormError(null), setForm({ chart: null }))}>
              ＋ ADD MIFC
            </button>
          )
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="ALL MIFC" value={charts ? counts.ALL : "–"} />
        <Stat label="ACTIVE (HAS FLOW)" value={charts ? counts.ACTIVE : "–"} tone="success" />
        <Stat label="DRAFT" value={charts ? counts.DRAFT : "–"} tone="warning" />
        <Stat label="UPDATED TODAY" value={charts ? all.filter((c) => isToday(c.updatedAt)).length : "–"} tone="accent" />
      </div>

      <Card title={`MIFC • ${rows.length.toLocaleString()}`}>
        <div className="md-toolbar">
          <div className="md-seg" role="tablist" style={{ "--n": STATUSES.indexOf(status) } as React.CSSProperties}>
            <span className="md-seg-glider" aria-hidden />
            {STATUSES.map((s) => (
              <button key={s} type="button" role="tab" aria-selected={status === s} className={status === s ? "is-on" : ""} onClick={() => (setStatus(s), setPage(0))}>
                {s}
                <b>{counts[s].toLocaleString()}</b>
              </button>
            ))}
          </div>
          <div className="w-[170px]">
            <Select ariaLabel="TYPE" value={type} onChange={(v) => (setType(v), setPage(0))} options={[{ value: "", label: "ALL TYPES" }, ...CHART_TYPES.map((t) => ({ value: t, label: t.toUpperCase() }))]} />
          </div>
          <SearchBox value={key} onChange={(v) => (setKey(v), setPage(0))} placeholder="ค้นหา CODE / NAME / LINE / PART" className="md-search ml-auto w-[340px] max-w-full" />
        </div>
        {!charts ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty>{charts.length ? "ไม่พบรายการที่ค้นหา" : `ยังไม่มี MIFC${can.pcMifcAdd ? " — กด ＋ ADD MIFC เพื่อเริ่มต้น" : ""}`}</Empty>
        ) : (
          <>
            <div className="overflow-auto">
              <table className="data-table t-center w-full">
                <thead className="sticky top-0">
                  <tr>
                    <th className="w-14 text-center">NO.</th>
                    <th>CODE</th>
                    <th>MIFC NAME</th>
                    <th>LINE</th>
                    <th>PART NO. / PRODUCT</th>
                    <th>TYPE</th>
                    <th>STATUS</th>
                    <th>SYMBOLS / LINES</th>
                    <th>UPDATE DATE</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c, i) => (
                    <tr key={c.id} className="cursor-pointer" onClick={() => open(c)}>
                      <td className="text-center">{cur * PAGE + i + 1}</td>
                      <td className="whitespace-nowrap font-mono font-extrabold text-accent">{c.code}</td>
                      <td className="max-w-[260px] text-left">
                        <div className="truncate font-bold">{c.name}</div>
                        {c.description && <div className="truncate text-xs text-ink-soft">{c.description}</div>}
                      </td>
                      <td className="font-semibold">{c.lineName || "-"}</td>
                      <td className="max-w-[220px]">
                        <div className="truncate font-semibold">{c.partNo || "-"}</div>
                        {(c.partName || c.customer) && <div className="truncate text-xs text-ink-soft">{[c.customer, c.partName].filter(Boolean).join(" · ")}</div>}
                      </td>
                      <td>
                        <TypeBadge type={c.chartType} />
                      </td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="font-bold">
                        {c.nodeCount} / {c.edgeCount}
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs" title={`โดย ${c.updatedBy} · v${c.version}`}>
                        {stamp(c.updatedAt)}
                        <div className="font-sans font-semibold text-ink-soft">
                          {c.updatedBy} · v{c.version}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <RowActions>
                          <RowAction kind="view" title="FLOW SHOW" onClick={() => setShow(c.id)} />
                          {can.pcMifcEdit && <RowAction kind="edit" onClick={() => (setFormError(null), setForm({ chart: c }))} />}
                          {can.pcMifcDelete && <RowAction kind="delete" onClick={() => remove(c)} />}
                        </RowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && <Pager page={cur} pages={pages} total={rows.length} size={PAGE} onPage={setPage} />}
          </>
        )}
      </Card>

      {show !== null && <FlowShow id={show} canEdit={!!can.pcMifcEdit} onClose={() => setShow(null)} />}
      {form && <ChartFormModal chart={form.chart} busy={busy} error={formError} onSubmit={submit} onClose={() => setForm(null)} />}
    </PageBody>
  );
}
