"use client";

import { Fragment, memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { FilterBar, FilterChip, TABLE_BOX } from "@/components/tables/ListKit";
import { SearchField } from "../../cims/store/Toolbar";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Checkbox } from "@/components/forms/Checkbox";
import { RowAction } from "@/components/button-action/RowAction";
import { GroupRow, useCollapsed } from "@/components/tables/GroupRow";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";

// 📋 MASTER DATA › PROBLEM CHECK LIST (Kanban.ProblemReasons, scripts 128 + 136, PLAN-1207 P) · API api/mfg/problems (MFG_PROBLEMS)
//   GROUP = OEE DOWN TIME group · TYPE = which หน้างาน button shows the reason (ALL = every picker) · used reasons are deactivated, never deleted

type Row = { id: number; group: string; groupSort: number; reason: string; sortOrder: number; kind: string; isActive: boolean; used: number };
type Can = { add: boolean; edit: boolean; delete: boolean };
type Data = { can: Can; kinds: string[]; rows: Row[] };

export const KIND_TH: Record<string, string> = { ALL: "ทุกปุ่ม", NG: "งานเสีย (NG)", REPAIR: "แจ้งซ่อม", BREAK: "พัก", CHANGEOVER: "เปลี่ยนรุ่น" };
const kindLabel = (k: string) => `${k} · ${KIND_TH[k] ?? k}`;

function ReasonModal({ row, data, onClose, onSaved }: { row: Row | null; data: Data; onClose: () => void; onSaved: (m: string) => void }) {
  const toast = useToast();
  const [group, setGroup] = useState(row?.group ?? "");
  const [reason, setReason] = useState(row?.reason ?? "");
  const [kind, setKind] = useState(row?.kind ?? "ALL");
  const [sort, setSort] = useState(row ? String(row.sortOrder) : "");
  const [active, setActive] = useState(row?.isActive ?? true);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const groups = useMemo(() => [...new Map(data.rows.map((r) => [r.group, r.groupSort])).entries()].sort((a, b) => a[1] - b[1]).map(([g]) => ({ value: g, label: g })), [data]);
  const errGroup = !group.trim() ? "กรุณาเลือกหรือพิมพ์ GROUP" : group.trim().length > 30 ? "GROUP ยาวไม่เกิน 30 ตัว" : null;
  const errReason = !reason.trim() ? "กรุณากรอก REASON" : null;
  const errSort = sort !== "" && !/^\d{1,6}$/.test(sort) ? "SORT ต้องเป็นตัวเลข 0 - 100000" : null;
  // turning a reason off = DEL right (the API checks it too)
  const lockActive = !!row?.isActive && !data.can.delete;

  const save = async () => {
    setTried(true);
    if (errGroup || errReason || errSort || busy) return;
    setBusy(true);
    try {
      const body = { group: group.trim().toUpperCase(), reason: reason.trim(), kind, sortOrder: Number(sort || 0), isActive: active };
      const r = row ? await api<{ message: string }>(`/mfg/problems/${row.id}`, { method: "PUT", body }) : await api<{ message: string }>("/mfg/problems", { method: "POST", body });
      onSaved(r.message);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={row ? "EDIT PROBLEM" : "NEW PROBLEM"}
      footer={
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button className="btn bg-accent" disabled={busy} onClick={save}>
            {busy ? "SAVING..." : "SAVE"}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="GROUP" error={tried ? errGroup : null} note="กลุ่ม OEE ที่มีอยู่ หรือพิมพ์กลุ่มใหม่" className="sm:col-span-2">
          <ComboBox ariaLabel="GROUP" value={group} onChange={setGroup} options={groups} free={(t) => t.trim().toUpperCase() || null} placeholder="เลือกหรือพิมพ์กลุ่ม" />
        </Field>
        <Field label="REASON" error={tried ? errReason : null} className="sm:col-span-2">
          <input className="field" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="เช่น เซ็นเซอร์เสีย" />
        </Field>
        <Field label="TYPE" note="ปุ่มบนหน้างานที่แสดงสาเหตุนี้">
          <Select ariaLabel="TYPE" value={kind} onChange={setKind} options={data.kinds.map((k) => ({ value: k, label: kindLabel(k) }))} />
        </Field>
        <Field label="SORT" error={tried ? errSort : null} note="เว้นว่าง / 0 = ต่อท้ายกลุ่ม">
          <input className="field font-mono" inputMode="numeric" value={sort} maxLength={6} onChange={(e) => setSort(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <div className="sm:col-span-2">
          <Checkbox checked={active} onChange={(v) => !lockActive && setActive(v)} label={lockActive ? "ACTIVE (ปิดใช้งานต้องมีสิทธิ์ DEL)" : "ACTIVE"} />
        </div>
        {row && row.used > 0 && <p className="text-xs font-semibold text-ink-soft sm:col-span-2">สาเหตุนี้ถูกใช้แล้ว {row.used.toLocaleString()} ครั้ง · แก้ข้อความแล้วประวัติเดิมจะแสดงข้อความใหม่</p>}
      </div>
    </Modal>
  );
}

const ReasonRow = memo(function ReasonRow({ r, no, can, onEdit, onToggle, onDelete }: { r: Row; no: number; can: Can; onEdit: (r: Row) => void; onToggle: (r: Row) => void; onDelete: (r: Row) => void }) {
  const canToggle = r.isActive ? can.delete : can.edit;
  return (
    <tr className={r.isActive ? "" : "opacity-60"}>
      <td className="tabular-nums">{no}</td>
      <td className="!text-left font-semibold">{r.reason}</td>
      <td>
        <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${r.kind === "ALL" ? "bg-surface-2 text-ink-soft" : "bg-accent-soft text-accent"}`}>{kindLabel(r.kind)}</span>
      </td>
      <td className="font-mono text-xs">{r.sortOrder}</td>
      <td className="font-mono text-xs">{r.used > 0 ? r.used.toLocaleString() : "-"}</td>
      <td>
        <Checkbox checked={r.isActive} onChange={() => canToggle && onToggle(r)} label={r.isActive ? "ACTIVE" : "INACTIVE"} />
      </td>
      {(can.edit || can.delete) && (
        <td>
          <div className="inline-flex items-center gap-1.5">
            {can.edit && <RowAction kind="edit" title="EDIT PROBLEM" onClick={() => onEdit(r)} />}
            {can.delete && <RowAction kind="delete" title={r.used > 0 ? "DEACTIVATE (USED)" : "DELETE"} onClick={() => onDelete(r)} />}
          </div>
        </td>
      )}
    </tr>
  );
});

export default function ProblemList() {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [data, setData] = useState<Data | null>(null);
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [group, setGroup] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [edit, setEdit] = useState<{ row: Row | null } | null>(null);
  const [collapsed, toggle] = useCollapsed();

  const load = useCallback(
    async (live = false) => {
      try {
        setData(await api<Data>("/mfg/problems"));
      } catch (e) {
        if (!live) toast.show("ERROR", (e as Error).message, "error");
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["problems"], () => load(true));

  const run = useCallback(
    async (p: Promise<{ message: string }>) => {
      try {
        toast.show("SUCCESS", (await p).message, "ok");
        load(true);
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      }
    },
    [toast, load],
  );
  const onEdit = useCallback((r: Row) => setEdit({ row: r }), []);
  const onToggle = useCallback((r: Row) => run(api(`/mfg/problems/${r.id}/active`, { method: "POST", body: { active: !r.isActive } })), [run]);
  const onDelete = useCallback(
    async (r: Row) => {
      const used = r.used > 0;
      if (!(await confirm({ title: used ? "DEACTIVATE PROBLEM" : "DELETE PROBLEM", message: used ? `"${r.reason}" ถูกใช้แล้ว ${r.used} ครั้ง ลบไม่ได้\nต้องการปิดใช้งานแทนหรือไม่` : `ลบ "${r.reason}" ใช่หรือไม่`, ok: used ? "DEACTIVATE" : "DELETE", danger: true }))) return;
      run(api(`/mfg/problems/${r.id}`, { method: "DELETE" }));
    },
    [confirm, run],
  );

  const groups = useMemo(() => (data ? [...new Map(data.rows.map((r) => [r.group, r.groupSort])).entries()].sort((a, b) => a[1] - b[1]).map(([g]) => g) : []), [data]);
  // rows after TYPE + STATUS + search (GROUP chips count from these, so a chip number = what its click shows)
  const base = useMemo(() => {
    if (!data) return [];
    const words = dq.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return data.rows.filter(
      (r) =>
        (!kind || r.kind === kind) &&
        (status === "" || r.isActive === (status === "ACTIVE")) &&
        words.every((w) => `${r.group} ${r.reason} ${r.kind} ${KIND_TH[r.kind] ?? ""}`.toLowerCase().includes(w)),
    );
  }, [data, dq, kind, status]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of base) m.set(r.group, (m.get(r.group) ?? 0) + 1);
    return m;
  }, [base]);
  const view = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of base) if (!group || r.group === group) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m];
  }, [base, group]);
  const cols = data && (data.can.edit || data.can.delete) ? 7 : 6;
  const shown = view.reduce((n, [, rs]) => n + rs.length, 0);

  return (
    <PageBody className="md-gray md-color-actions">
      <PageHeader
        icon="/icons/registration.png"
        title="PROBLEM CHECK LIST"
        subtitle="MASTER DATA • สาเหตุปัญหาบนหน้างาน (NG / แจ้งซ่อม / พัก / เปลี่ยนรุ่น)"
        actions={
          data?.can.add && (
            <button type="button" className="cta-btn is-purple" onClick={() => setEdit({ row: null })}>
              ＋ ADD PROBLEM
            </button>
          )
        }
      />
      <FilterBar>
        <SearchField value={q} onChange={setQ} placeholder="ค้นหาสาเหตุ, กลุ่ม..." />
        <div className="w-full sm:w-48">
          <Select ariaLabel="TYPE" value={kind} onChange={setKind} options={[{ value: "", label: "ALL TYPES" }, ...(data?.kinds ?? []).map((k) => ({ value: k, label: kindLabel(k) }))]} />
        </div>
        <div className="w-full sm:w-40">
          <Select ariaLabel="STATUS" value={status} onChange={setStatus} options={[{ value: "ACTIVE", label: "ACTIVE" }, { value: "INACTIVE", label: "INACTIVE" }, { value: "", label: "ALL STATUS" }]} />
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="FILTER BY GROUP">
          <FilterChip on={!group} onClick={() => setGroup("")}>ALL {base.length.toLocaleString()}</FilterChip>
          {groups.map((g) => (
            <FilterChip key={g} on={group === g} onClick={() => setGroup(group === g ? "" : g)}>
              {g} {(counts.get(g) ?? 0).toLocaleString()}
            </FilterChip>
          ))}
        </div>
      </FilterBar>

      <div className={TABLE_BOX}>
        {!data ? (
          <Loading />
        ) : shown === 0 ? (
          <Empty>ไม่พบรายการปัญหา</Empty>
        ) : (
          <table className="data-table t-center w-full">
            <thead className="sticky top-0 z-10">
              <tr>
                {["NO", "REASON", "TYPE", "SORT", "USED", "ACTIVE", ...(cols === 7 ? ["ACTIONS"] : [])].map((h) => (
                  <th key={h} className={h === "REASON" ? "!text-left" : undefined}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.map(([g, rows], gi) => {
                const start = view.slice(0, gi).reduce((n, [, rs]) => n + rs.length, 0);
                return (
                  <Fragment key={g}>
                    <GroupRow colSpan={cols} label="GROUP" value={g} count={rows.length} collapsed={collapsed.has(g)} onToggle={() => toggle(g)} />
                    {!collapsed.has(g) && rows.map((r, i) => <ReasonRow key={r.id} r={r} no={start + i + 1} can={data.can} onEdit={onEdit} onToggle={onToggle} onDelete={onDelete} />)}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {edit && data && (
        <ReasonModal
          row={edit.row}
          data={data}
          onClose={() => setEdit(null)}
          onSaved={(m) => {
            setEdit(null);
            toast.show("SUCCESS", m, "ok");
            load(true);
          }}
        />
      )}
    </PageBody>
  );
}
