"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Card, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { useAuth } from "@/lib/auth";
import "../../pc/wof/wof.css";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { api } from "@/lib/api";

type Line = { k: number; detail: string };
type Step = {
  k: number;
  open: boolean;
  kanbanType: string;
  machine: string;
  material: string;
  partB: string;
  process: string;
  output: "WIP" | "FG";
  condition: string;
  remark: string;
  lines: Line[];
};
type Routing = {
  head: {
    id: number;
    partId: number;
    customer: string | null;
    partA: string | null;
    partNo: string | null;
    partName: string | null;
  };
  steps: {
    id: number;
    seqNo: number;
    kanbanType: string | null;
    machine: string | null;
    material: string | null;
    partB: string | null;
    process: string | null;
    output: string | null;
    condition: string | null;
    remark: string | null;
    lines: { id: number; seqNo: number; detail: string }[];
  }[];
  options: {
    kanbanTypes: { code: string; name: string }[];
    machines: { code: string; name: string }[];
  };
};

// 🧭 PROCESS ROUTING page (/master/bom/<id>): numbered step cards joined by a vertical line (ProjectDevHub phase style) · one SAVE replaces the whole routing
export function RoutingPage({ id }: { id: number }) {
  const router = useRouter();
  const canEdit = useAuth().me?.can?.ppSetupEdit === true;
  const toast = useToast();
  const { confirm } = useDialogs();
  const [data, setData] = useState<Routing | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const uid = useRef(1);
  const nk = () => uid.current++;
  const blank = (): Step => ({
    k: nk(),
    open: true,
    kanbanType: "",
    machine: "",
    material: "",
    partB: "",
    process: "",
    output: "WIP",
    condition: "",
    remark: "",
    lines: [],
  });

  useEffect(() => {
    api<Routing>(`/master/bom/${id}/routing`)
      .then((r) => {
        setData(r);
        setSteps(
          r.steps.map((s) => ({
            k: nk(),
            open: false,
            kanbanType: s.kanbanType ?? "",
            machine: s.machine ?? "",
            material: s.material ?? "",
            partB: s.partB ?? "",
            process: s.process ?? "",
            output: s.output === "FG" ? "FG" : "WIP",
            condition: s.condition ?? "",
            remark: s.remark ?? "",
            lines: s.lines.map((l) => ({ k: nk(), detail: l.detail })),
          })),
        );
      })
      .catch((e: Error) => {
        setFailed(true);
        toast.show("ERROR", e.message, "error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const typeOpts = useMemo(
    () => [
      { value: "", label: "- ไม่ระบุ -" },
      ...(data?.options.kanbanTypes ?? []).map((t) => ({
        value: t.code,
        label: t.name,
      })),
    ],
    [data],
  );
  const machOpts = useMemo(
    () =>
      (data?.options.machines ?? []).map((m) => ({
        value: m.code,
        label: m.code,
        sub: m.name,
      })),
    [data],
  );

  const edit = (k: number, p: Partial<Step>, touch = true) => {
    setSteps((o) => o.map((s) => (s.k === k ? { ...s, ...p } : s)));
    if (touch) setDirty(true);
  };
  const mutate = (fn: (o: Step[]) => Step[]) => {
    setSteps(fn);
    setDirty(true);
  };
  const move = (i: number, d: number) =>
    mutate((o) => {
      const n = [...o];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });

  // leaving with unsaved changes: BACK asks, closing / reloading the tab gets the browser prompt
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const close = async () => {
    if (
      dirty &&
      !(await confirm({
        title: "UNSAVED CHANGES",
        message: "มีการแก้ไขที่ยังไม่บันทึก ต้องการออกโดยไม่บันทึกใช่หรือไม่",
        ok: "DISCARD",
        danger: true,
      }))
    )
      return;
    router.push("/master/bom");
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const body = {
        steps: steps.map((s) => ({
          kanbanType: s.kanbanType,
          machine: s.machine.trim(),
          material: s.material.trim(),
          partB: s.partB.trim(),
          process: s.process.trim(),
          output: s.output,
          condition: s.condition.trim(),
          remark: s.remark.trim(),
          lines: s.lines
            .map((l) => ({ detail: l.detail.trim() }))
            .filter((l) => l.detail),
        })),
      };
      const r = await api<{ message: string }>(`/master/bom/${id}/routing`, {
        method: "PUT",
        body,
      });
      toast.show("SUCCESS", r.message, "ok");
      setDirty(false);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const h = data?.head;
  const ro = !canEdit;
  return (
    <PageBody>
      <PageHeader
        icon="/icons/ProductControl.png"
        title="PROCESS ROUTING"
        subtitle={
          h
            ? `MASTER DATA • PRODUCT STRUCTURE (BOM) • ${h.partA ?? "-"} · ${h.partName ?? ""}`
            : "MASTER DATA • PRODUCT STRUCTURE (BOM)"
        }
        actions={
          <>
            <button
              type="button"
              className="wof-back"
              onClick={close}
              aria-label="BACK"
              title="BACK"
            >
              <svg
                viewBox="0 0 24 24"
                className="wof-back-ic"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="m14 6-6 6 6 6" />
              </svg>
              <span>BACK</span>
            </button>
            {!ro && (
              <button
                className="btn bg-accent"
                disabled={busy || !data || !dirty}
                onClick={save}
              >
                {busy ? "SAVING..." : dirty ? "SAVE" : "SAVED"}
              </button>
            )}
          </>
        }
      />
      <Reveal i={0}>
        <Card>
          {!data ? (
            failed ? (
              <p className="py-8 text-center text-ink-soft">โหลดข้อมูลไม่สำเร็จ</p>
            ) : (
              <Loading compact />
            )
          ) : (
            <div className="grid gap-3">
              <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span className="font-mono font-bold">{h?.partA ?? "-"}</span>
                <span className="mx-2 text-ink-soft">·</span>
                <span className="font-mono">{h?.partNo ?? "-"}</span>
                <span className="mx-2 text-ink-soft">·</span>
                <span className="font-semibold">{h?.partName ?? "-"}</span>
                {h?.customer && (
                  <span className="ml-2 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-extrabold text-accent">
                    {h.customer}
                  </span>
                )}
              </div>

              {steps.length === 0 && (
                <p className="py-6 text-center text-ink-soft">
                  ยังไม่มีขั้นตอน{ro ? "" : " กด + ADD STEP เพื่อเริ่ม"}
                </p>
              )}

              <ol className="relative grid gap-3">
                {steps.length > 1 && (
                  <span
                    aria-hidden
                    className="absolute bottom-6 left-[17px] top-6 w-0.5 bg-line"
                  />
                )}
                {steps.map((s, i) => (
                  <li key={s.k} className="relative flex gap-3">
                    <span className="z-[1] grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-extrabold text-white shadow-sm">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface">
                      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          aria-expanded={s.open}
                          onClick={() => edit(s.k, { open: !s.open }, false)}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className={`size-4 shrink-0 text-ink-soft transition-transform duration-200 motion-reduce:transition-none ${s.open ? "rotate-90" : ""}`}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            strokeLinecap="round"
                            aria-hidden
                          >
                            <path d="M9 6l6 6-6 6" />
                          </svg>
                          <span className="truncate font-bold">
                            {s.process ||
                              typeOpts.find(
                                (t) => t.value === s.kanbanType && t.value,
                              )?.label ||
                              `STEP ${i + 1}`}
                          </span>
                          {s.machine && (
                            <span className="hidden truncate font-mono text-xs text-ink-soft sm:inline">
                              {s.machine}
                            </span>
                          )}
                          {s.output === "FG" && (
                            <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-extrabold text-accent">
                              FG
                            </span>
                          )}
                        </button>
                        {!ro && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              className="btn-ghost !px-2 !py-1 text-xs"
                              title="MOVE UP"
                              aria-label="MOVE UP"
                              disabled={i === 0}
                              onClick={() => move(i, -1)}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="btn-ghost !px-2 !py-1 text-xs"
                              title="MOVE DOWN"
                              aria-label="MOVE DOWN"
                              disabled={i === steps.length - 1}
                              onClick={() => move(i, 1)}
                            >
                              ▼
                            </button>
                            <button
                              type="button"
                              className="btn-ghost !px-2 !py-1 text-xs text-danger"
                              title="REMOVE STEP"
                              aria-label="REMOVE STEP"
                              onClick={() =>
                                mutate((o) => o.filter((x) => x.k !== s.k))
                              }
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                      <div
                        className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${s.open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                      >
                        <div
                          className={
                            s.open ? "min-h-0" : "min-h-0 overflow-hidden"
                          }
                          inert={!s.open}
                        >
                          <div className="grid grid-cols-1 gap-3 border-t border-line px-3 py-3 sm:grid-cols-2">
                            <Field label="KANBAN TYPE">
                              {ro ? (
                                <input
                                  className="field"
                                  readOnly
                                  value={
                                    typeOpts.find(
                                      (t) => t.value === s.kanbanType,
                                    )?.label ?? s.kanbanType
                                  }
                                />
                              ) : (
                                <Select
                                  ariaLabel="KANBAN TYPE"
                                  value={s.kanbanType}
                                  onChange={(v) => edit(s.k, { kanbanType: v })}
                                  options={typeOpts}
                                />
                              )}
                            </Field>
                            <Field label="MACHINE">
                              <ComboBox
                                ariaLabel="MACHINE"
                                value={s.machine}
                                onChange={(v) => edit(s.k, { machine: v })}
                                options={machOpts}
                                disabled={ro}
                                free={(t) => t.trim() || null}
                                placeholder="เลือกหรือพิมพ์เครื่องจักร"
                                mono
                              />
                            </Field>
                            <Field label="MATERIAL">
                              <input
                                className="field"
                                readOnly={ro}
                                value={s.material}
                                maxLength={100}
                                onChange={(e) =>
                                  edit(s.k, { material: e.target.value })
                                }
                                placeholder="เหล็ก (รหัสหรือชื่อ)"
                              />
                            </Field>
                            <Field label="PART B">
                              <input
                                className="field"
                                readOnly={ro}
                                value={s.partB}
                                maxLength={100}
                                onChange={(e) =>
                                  edit(s.k, { partB: e.target.value })
                                }
                              />
                            </Field>
                            <Field label="PROCESS">
                              <input
                                className="field"
                                readOnly={ro}
                                value={s.process}
                                maxLength={100}
                                onChange={(e) =>
                                  edit(s.k, { process: e.target.value })
                                }
                              />
                            </Field>
                            <Field label="OUTPUT">
                              <div
                                className="inline-flex w-fit overflow-hidden rounded-lg border border-line"
                                role="group"
                                aria-label="OUTPUT"
                              >
                                {(["WIP", "FG"] as const).map((o) => (
                                  <button
                                    key={o}
                                    type="button"
                                    disabled={ro}
                                    aria-pressed={s.output === o}
                                    onClick={() => edit(s.k, { output: o })}
                                    className={`px-4 py-1.5 text-xs font-extrabold transition-colors ${s.output === o ? "bg-accent text-white" : "bg-surface text-ink-soft hover:bg-surface-2"}`}
                                  >
                                    {o}
                                  </button>
                                ))}
                              </div>
                            </Field>
                            <Field label="CONDITION" className="sm:col-span-2">
                              <textarea
                                className="field min-h-[64px]"
                                readOnly={ro}
                                value={s.condition}
                                maxLength={1000}
                                onChange={(e) =>
                                  edit(s.k, { condition: e.target.value })
                                }
                              />
                            </Field>
                            <Field label="REMARK" className="sm:col-span-2">
                              <input
                                className="field"
                                readOnly={ro}
                                value={s.remark}
                                maxLength={500}
                                onChange={(e) =>
                                  edit(s.k, { remark: e.target.value })
                                }
                              />
                            </Field>
                            <div className="grid gap-2 sm:col-span-2">
                              <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">
                                DETAIL
                              </span>
                              {s.lines.map((l) => (
                                <div
                                  key={l.k}
                                  className="flex items-center gap-2"
                                >
                                  <input
                                    className="field flex-1"
                                    readOnly={ro}
                                    aria-label="DETAIL"
                                    value={l.detail}
                                    maxLength={500}
                                    onChange={(e) =>
                                      edit(s.k, {
                                        lines: s.lines.map((x) =>
                                          x.k === l.k
                                            ? { ...x, detail: e.target.value }
                                            : x,
                                        ),
                                      })
                                    }
                                  />
                                  {!ro && (
                                    <button
                                      type="button"
                                      className="btn-ghost !px-2 !py-1 text-xs text-danger"
                                      aria-label="REMOVE DETAIL"
                                      title="REMOVE DETAIL"
                                      onClick={() =>
                                        edit(s.k, {
                                          lines: s.lines.filter(
                                            (x) => x.k !== l.k,
                                          ),
                                        })
                                      }
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              ))}
                              {!ro && s.lines.length < 50 && (
                                <button
                                  type="button"
                                  className="btn-ghost w-fit !px-3 !py-1 text-xs"
                                  onClick={() =>
                                    edit(s.k, {
                                      lines: [
                                        ...s.lines,
                                        { k: nk(), detail: "" },
                                      ],
                                    })
                                  }
                                >
                                  + DETAIL
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>

              {!ro && (
                <div className="flex flex-wrap items-center gap-2">
                  {steps.length < 100 && (
                    <button
                      type="button"
                      className="btn-ghost w-fit"
                      onClick={() => mutate((o) => [...o, blank()])}
                    >
                      + ADD STEP
                    </button>
                  )}
                  {/* second SAVE at the bottom: long routings need no scroll back up */}
                  <button
                    className="btn bg-accent ml-auto"
                    disabled={busy || !dirty}
                    onClick={save}
                  >
                    {busy ? "SAVING..." : dirty ? "SAVE" : "SAVED"}
                  </button>
                </div>
              )}
            </div>
          )}
        </Card>
      </Reveal>
    </PageBody>
  );
}
