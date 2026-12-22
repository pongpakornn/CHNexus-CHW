"use client";

import { Fragment, memo, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Card, Empty, Loading } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { RowAction } from "@/components/button-action/RowAction";
import { DateField } from "@/components/forms/DateField";
import { useToast } from "@/components/notifications/Toasts";
import { useAuth } from "@/lib/auth";
import { upload } from "@/lib/api";
import { useLive } from "@/lib/live";
import { mergeByKey } from "@/lib/liveRows";
import { EASE } from "@/lib/motion";
import { accuracyResult } from "@/lib/npi";
import { loadAccuracy, newest, saveAccuracy, type AccPart, type AccuracyPatch, type Check } from "./data";
import { Thumb } from "./Thumb";
import { useProjectInfo } from "../../../_kit/npiApi";
import PartModelViewer from "@/app/(app)/master/product/model3d/PartModelViewer";

// NPI > PART ACCURACY tab: part x stage (CV SKK 1A MPT QCS), PASS / NG derived (actual >= target), DIE / JIG value, image + GLB per check
const PILL = { PASS: "bg-emerald-100 text-emerald-700", NG: "bg-rose-100 text-rose-700", WAITING: "bg-slate-100 text-slate-500" } as const;
const Pill = ({ r }: { r: keyof typeof PILL }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold tracking-wide ${PILL[r]}`}>{r}</span>;
const pct = (n: number | null) => (n == null ? "-" : `${n}%`);
const resultOf = (c: Check) => accuracyResult({ actualPct: c.actualPct, targetPct: c.targetPct });
const err = (e: unknown) => (e instanceof Error ? e.message : "ดำเนินการไม่สำเร็จ");

const Editor = memo(function Editor({ c, projectId, onSaved }: { c: Check; projectId: number; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ targetPct: String(c.targetPct), actualPct: c.actualPct == null ? "" : String(c.actualPct), dieValue: c.dieValue ?? "", jigValue: c.jigValue ?? "", remark: c.remark ?? "", planStart: c.planStart?.slice(0, 10) ?? "", planFinish: c.planFinish?.slice(0, 10) ?? "" });
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);
  const glbRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const bad = (n: number | null) => n != null && (!Number.isFinite(n) || n < 0 || n > 100);
  const t = num(f.targetPct), a = num(f.actualPct);
  const msg = t == null || bad(t) || bad(a) ? "เปอร์เซ็นต์ต้องอยู่ระหว่าง 0-100" : null;
  const img = newest(c, "IMAGE");
  const glb = newest(c, "MODEL");

  const save = async () => {
    if (msg || t == null) return;
    setBusy(true);
    try {
      const p: AccuracyPatch = { targetPct: t, actualPct: a, dieValue: f.dieValue.trim() || null, jigValue: f.jigValue.trim() || null, remark: f.remark.trim() || null, planStart: f.planStart || null, planFinish: f.planFinish || null };
      await saveAccuracy(projectId, c.checkId, p);
      toast.show("SUCCESS", "บันทึกผลความแม่นยำแล้ว", "ok");
      onSaved();
    } catch (e) {
      toast.show("ERROR", err(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const send = async (kind: "IMAGE" | "MODEL", file?: File) => {
    if (!file) return;
    try {
      await upload("/npi/files", file, { projectId: String(projectId), checkId: String(c.checkId), kind });
      toast.show("SUCCESS", kind === "IMAGE" ? "อัปโหลดรูปแล้ว" : "อัปโหลดโมเดลแล้ว", "ok");
      onSaved();
    } catch (e) {
      toast.show("ERROR", err(e), "error");
    }
  };
  const lbl = "text-xs font-extrabold uppercase tracking-wide text-ink-soft";

  return (
    <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex flex-col gap-1"><span className={lbl}>TARGET %</span><input className="field" inputMode="decimal" value={f.targetPct} onChange={set("targetPct")} /></label>
      <label className="flex flex-col gap-1"><span className={lbl}>ACTUAL %</span><input className="field" inputMode="decimal" value={f.actualPct} onChange={set("actualPct")} placeholder="ยังไม่วัด" /></label>
      <label className="flex flex-col gap-1"><span className={lbl}>DIE</span><input className="field" maxLength={10} value={f.dieValue} onChange={set("dieValue")} placeholder="1 / 2 / 3 / N/A" /></label>
      <label className="flex flex-col gap-1"><span className={lbl}>JIG</span><input className="field" maxLength={10} value={f.jigValue} onChange={set("jigValue")} placeholder="1 / 2 / 3 / N/A" /></label>
      <DateField label="PLAN START" value={f.planStart} onChange={(v) => setF((p) => ({ ...p, planStart: v }))} />
      <DateField label="PLAN FINISH" value={f.planFinish} onChange={(v) => setF((p) => ({ ...p, planFinish: v }))} />
      <label className="flex flex-col gap-1 sm:col-span-2"><span className={lbl}>REMARK</span><input className="field" maxLength={500} value={f.remark} onChange={set("remark")} /></label>
      {msg && <p className="text-xs font-bold text-danger sm:col-span-2 lg:col-span-4">{msg}</p>}
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
        <input ref={imgRef} type="file" accept="image/*" hidden onChange={(e) => { void send("IMAGE", e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={glbRef} type="file" accept=".glb" hidden onChange={(e) => { void send("MODEL", e.target.files?.[0]); e.target.value = ""; }} />
        <button className="btn-ghost" onClick={() => imgRef.current?.click()}>{img ? "REPLACE IMAGE" : "UPLOAD IMAGE"}</button>
        <button className="btn-ghost" onClick={() => glbRef.current?.click()}>{glb ? `REPLACE GLB (${glb.fileName})` : "UPLOAD GLB"}</button>
        <button className="btn bg-accent ml-auto" disabled={busy || !!msg} onClick={save}>SAVE</button>
      </div>
    </div>
  );
});

export default function AccuracyTab({ projectId }: { projectId: number }) {
  const info = useProjectInfo(projectId);
  // rights: global NpiProject EDIT and this project's own can.edit (leader / creator rule)
  const canEdit = !!useAuth().me?.can.npiEdit && !!info?.can.edit;
  const reduce = useReducedMotion();
  const [parts, setParts] = useState<AccPart[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{ checkId: number; title: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try {
      const d = await loadAccuracy(projectId);
      if (n !== seq.current) return; // stale reply
      setFailed(false);
      setParts((p) => (p ? mergeByKey(p, d, (x) => x.npiPartId) : d));
    } catch {
      if (n === seq.current) setFailed(true);
    }
  }, [projectId]);
  useLive(["npi"], refresh);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);

  if (!parts) return failed ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void refresh()}>RETRY</button></div> : <Loading />;
  const checks = parts.flatMap((p) => p.checks);
  const ng = parts.filter((p) => p.isNg).length;
  const ok = ng === 0;
  const kpi = "rounded-2xl border border-line/60 bg-surface p-4";
  const kl = "text-xs font-extrabold uppercase tracking-wide text-ink-soft";

  return (
    <div className="flex flex-col gap-4">
      <Reveal>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={`rounded-2xl border p-4 ${ok ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"}`}>
            <div className={kl}>NG P/N (TARGET 0)</div>
            <div className={`text-3xl font-black ${ok ? "text-emerald-600" : "text-rose-600"}`}>{ng}</div>
          </div>
          <div className={kpi}><div className={kl}>PARTS</div><div className="text-3xl font-black">{parts.length}</div></div>
          <div className={kpi}><div className={kl}>WAITING</div><div className="text-3xl font-black">{checks.filter((c) => c.actualPct == null).length}</div></div>
        </div>
      </Reveal>
      <Reveal i={1}>
        <Card title="PART ACCURACY">
          {!parts.length ? (
            <Empty>ยังไม่มีชิ้นงานที่ต้องตรวจความแม่นยำ</Empty>
          ) : (
            <table className="data-table w-full">
              <thead>
                <tr>{["STAGE", "TARGET %", "ACTUAL %", "RESULT", "DIE", "JIG", "IMAGE", "MODEL", "REMARK", ""].map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {parts.map((p) => (
                  <Fragment key={p.npiPartId}>
                    <tr>
                      <td colSpan={10} className="bg-accent-soft/40 font-extrabold">
                        {p.partNo} {p.partName ? `- ${p.partName}` : ""} {p.isNg && <Pill r="NG" />}
                      </td>
                    </tr>
                    {p.checks.map((c) => {
                      const img = newest(c, "IMAGE");
                      const glb = newest(c, "MODEL");
                      return (
                        <Fragment key={c.checkId}>
                          <tr data-key={c.checkId}>
                            <td data-label="STAGE" className="font-extrabold">{c.stage}</td>
                            <td data-label="TARGET %">{pct(c.targetPct)}</td>
                            <td data-label="ACTUAL %">{pct(c.actualPct)}</td>
                            <td data-label="RESULT"><Pill r={resultOf(c)} /></td>
                            <td data-label="DIE">{c.dieValue ?? "-"}</td>
                            <td data-label="JIG">{c.jigValue ?? "-"}</td>
                            <td data-label="IMAGE">{img ? <Thumb fileId={img.fileId} name={img.fileName} /> : "-"}</td>
                            <td data-label="MODEL">{glb || canEdit ? <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setViewer({ checkId: c.checkId, title: `${p.partNo} ${c.stage}` })}>3D</button> : "-"}</td>
                            <td data-label="REMARK">{c.remark ?? "-"}</td>
                            <td data-label="">{canEdit && <RowAction kind="edit" active={openId === c.checkId} onClick={() => setOpenId(openId === c.checkId ? null : c.checkId)} />}</td>
                          </tr>
                          <AnimatePresence initial={false}>
                            {openId === c.checkId && (
                              <tr>
                                <td colSpan={10} className="p-0">
                                  <motion.div
                                    initial={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)", opacity: 0 }}
                                    animate={reduce ? { opacity: 1 } : { clipPath: "inset(0 0 0% 0)", opacity: 1 }}
                                    exit={reduce ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)", opacity: 0 }}
                                    transition={{ duration: 0.45, ease: EASE }}
                                    className="bg-accent-soft/20"
                                  >
                                    <Editor c={c} projectId={projectId} onSaved={() => { setOpenId(null); void refresh(); }} />
                                  </motion.div>
                                </td>
                              </tr>
                            )}
                          </AnimatePresence>
                        </Fragment>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </Reveal>
      {viewer && <PartModelViewer ptId={viewer.checkId} partName={viewer.title} imageUrl={null} canEdit={canEdit} glbOnly noSpecs base={`/npi/accuracy/${viewer.checkId}/model`} onClose={() => setViewer(null)} onChanged={() => void refresh()} />}
    </div>
  );
}
