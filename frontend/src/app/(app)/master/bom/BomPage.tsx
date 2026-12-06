"use client";

import {
  Fragment,
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Loading,
  PageBody,
  PageHeader,
  SearchBox,
} from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Reveal } from "@/components/motion/Reveal";
import { RowAction } from "@/components/button-action/RowAction";
import { GroupRow, useCollapsed } from "@/components/tables/GroupRow";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { mergeList } from "@/lib/liveRows";
import { BomForm, type BomRow } from "./BomForm";
import { Panel, Thumb } from "./ui";
import { useRouter } from "next/navigation";

type Can = { add: boolean; edit: boolean; delete: boolean };
type Data = { can: Can; rows: BomRow[] };
type Fn = {
  onRouting: (r: BomRow) => void;
  onEdit: (r: BomRow) => void;
  onDelete: (r: BomRow) => void;
};

const when = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("th-TH", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "-";

function Steps({ r }: { r: BomRow }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-xs font-bold">{r.steps}</span>
      {r.hasFg && (
        <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-extrabold text-accent">
          FG
        </span>
      )}
    </span>
  );
}

function Actions({
  r,
  can,
  onRouting,
  onEdit,
  onDelete,
}: { r: BomRow; can: Can } & Fn) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        className="btn-ghost !px-2.5 !py-1 text-xs"
        onClick={() => onRouting(r)}
      >
        ROUTING
      </button>
      {can.edit && (
        <RowAction kind="edit" title="EDIT BOM" onClick={() => onEdit(r)} />
      )}
      {can.delete && (
        <RowAction
          kind="delete"
          title="DELETE BOM"
          onClick={() => onDelete(r)}
        />
      )}
    </div>
  );
}

const BomTr = memo(function BomTr({
  r,
  can,
  ...fn
}: { r: BomRow; can: Can } & Fn) {
  return (
    <tr
      data-key={r.id}
      className={`bom-row cursor-pointer ${r.isActive ? "" : "opacity-60"}`}
      onClick={(e) =>
        !(e.target as HTMLElement).closest("button") && fn.onRouting(r)
      }
    >
      <td>
        <div className="flex items-center gap-3">
          <Thumb src={r.imageUrl} size={44} />
          <span className="font-mono text-xs font-extrabold">{r.partA ?? "-"}</span>
        </div>
      </td>
      <td className="font-mono text-xs">{r.partNo ?? "-"}</td>
      <td className="font-semibold">{r.partName ?? "-"}</td>
      <td>
        <Steps r={r} />
      </td>
      <td className="whitespace-nowrap text-xs text-ink-soft">
        {when(r.updatedAt)}
      </td>
      <td>
        <Actions r={r} can={can} {...fn} />
      </td>
    </tr>
  );
});

const BomCard = memo(function BomCard({
  r,
  can,
  ...fn
}: { r: BomRow; can: Can } & Fn) {
  return (
    <div
      data-key={r.id}
      className={`bom-row cursor-pointer rounded-xl border border-line bg-surface p-3 transition-[border-color,box-shadow] duration-300 hover:border-accent hover:shadow-md ${r.isActive ? "" : "opacity-60"}`}
      onClick={(e) =>
        !(e.target as HTMLElement).closest("button") && fn.onRouting(r)
      }
    >
      <div className="flex items-start gap-3">
        <Thumb src={r.imageUrl} size={56} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{r.partName ?? "-"}</div>
          <div className="font-mono text-xs text-ink-soft">PART A {r.partA ?? "-"}</div>
          <div className="font-mono text-xs text-ink-soft">PART NO {r.partNo ?? "-"}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-extrabold text-ink-soft">STEPS</div>
          <Steps r={r} />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-ink-soft">{when(r.updatedAt)}</span>
        <Actions r={r} can={can} {...fn} />
      </div>
    </div>
  );
});

export default function BomPage() {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [edit, setEdit] = useState<{ row: BomRow | null } | null>(null);
  const router = useRouter();
  const [collapsed, toggle] = useCollapsed();

  const load = useCallback(
    async (live = false) => {
      try {
        const next = await api<Data>("/master/bom");
        setFailed(false);
        setData((prev) => mergeList(prev, next, "rows", (r) => r.id));
      } catch (e) {
        if (!live) {
          setFailed(true);
          toast.show("ERROR", (e as Error).message, "error");
        }
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["bom"], () => load(true));

  // ROUTING / row click -> the routing page of that BOM
  const onRouting = useCallback(
    (r: BomRow) => router.push(`/master/bom/${r.id}`),
    [router],
  );
  const onEdit = useCallback((r: BomRow) => setEdit({ row: r }), []);
  const onDelete = useCallback(
    async (r: BomRow) => {
      if (
        !(await confirm({
          title: "DELETE BOM",
          message: `ลบ BOM "${r.partName ?? r.partA}" พร้อมขั้นตอนทั้งหมด (${r.steps} ขั้น) ใช่หรือไม่`,
          ok: "DELETE",
          danger: true,
        }))
      )
        return;
      try {
        toast.show(
          "SUCCESS",
          (
            await api<{ message: string }>(`/master/bom/${r.id}`, {
              method: "DELETE",
            })
          ).message,
          "ok",
        );
        load(true);
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      }
    },
    [confirm, toast, load],
  );
  const fn = { onRouting, onEdit, onDelete };

  const view = useMemo(() => {
    if (!data) return [];
    const words = dq.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const m = new Map<string, BomRow[]>();
    for (const r of data.rows) {
      if (
        !words.every((w) =>
          `${r.customer ?? ""} ${r.partA ?? ""} ${r.partNo ?? ""} ${r.partName ?? ""}`
            .toLowerCase()
            .includes(w),
        )
      )
        continue;
      const g = r.customer || "-";
      m.set(g, [...(m.get(g) ?? []), r]);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data, dq]);
  const shown = view.reduce((n, [, rs]) => n + rs.length, 0);
  const can = data?.can ?? { add: false, edit: false, delete: false };

  return (
    <PageBody>
      <PageHeader
        icon="/icons/ProductControl.png"
        title="PRODUCT STRUCTURE (BOM)"
        subtitle="MASTER DATA • PRODUCTION PLAN"
        actions={
          can.add && (
            <button
              className="btn bg-accent"
              onClick={() => setEdit({ row: null })}
            >
              + ADD BOM
            </button>
          )
        }
      />
      {!data ? (
        failed ? (
          <div className="py-10 text-center text-ink-soft">
            โหลดข้อมูลไม่สำเร็จ{" "}
            <button className="btn-ghost ml-2" onClick={() => load()}>
              RETRY
            </button>
          </div>
        ) : (
          <Loading />
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="ค้นหา PART A, PART NO, ชื่อชิ้นงาน, ลูกค้า..."
              className="min-w-[220px] flex-1"
            />
          </div>
          <Reveal>
            <Panel title="PRODUCT STRUCTURE" actions={<span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold">{shown.toLocaleString()} BOM</span>}>
              {view.length === 0 && (
                <div className="py-8 text-center text-ink-soft">ไม่พบ BOM</div>
              )}
              <table className="data-table hidden w-full md:table">
                <thead>
                  <tr>
                    {[
                      "PART A",
                      "PART NO",
                      "PART NAME",
                      "STEPS",
                      "UPDATED",
                      "ACTIONS",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.map(([g, rows]) => (
                    <Fragment key={g}>
                      <GroupRow
                        colSpan={6}
                        label="CUSTOMER"
                        value={g}
                        count={rows.length}
                        collapsed={collapsed.has(g)}
                        onToggle={() => toggle(g)}
                      />
                      {!collapsed.has(g) &&
                        rows.map((r) => (
                          <BomTr key={r.id} r={r} can={can} {...fn} />
                        ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              <div className="grid gap-2 p-3 md:hidden">
                {view.map(([g, rows]) => (
                  <Fragment key={g}>
                    <div className="bom-head mt-1 flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide">
                      <span>CUSTOMER {g}</span>
                      <span>{rows.length}</span>
                    </div>
                    {rows.map((r) => (
                      <BomCard key={r.id} r={r} can={can} {...fn} />
                    ))}
                  </Fragment>
                ))}
              </div>
            </Panel>
          </Reveal>
        </>
      )}
      {edit && (
        <BomForm
          row={edit.row}
          onClose={() => setEdit(null)}
          onSaved={(m, newId) => {
            setEdit(null);
            toast.show("SUCCESS", m, "ok");
            load(true);
            if (newId) router.push(`/master/bom/${newId}`);
          }}
        />
      )}
    </PageBody>
  );
}
