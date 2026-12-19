/* eslint-disable @next/next/no-img-element -- blob URLs, not optimizable */
"use client";

import { useMemo, useRef, useState } from "react";
import { api, upload } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { LiveReveal, Reveal } from "@/components/motion/Reveal";
import type { PartType } from "@/lib/npi";
import PartModelViewer from "@/app/(app)/master/product/model3d/PartModelViewer";
import { listOpt, msg, useBlobUrl, useNpiData, useProjectInfo, type FileRow, type PartRow } from "../../../_kit/npiApi";

const TYPES: PartType[] = ["PIPE", "BKT", "OTHER"];
const MAX_IMG = 25 * 1024 * 1024;
const MAX_GLB = 50 * 1024 * 1024;
const inp = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
type Draft = { partNo: string; partName: string; partType: PartType; volume: string; image?: File; glb?: File };

function Thumb({ fileId }: { fileId?: number }) {
  const url = useBlobUrl(fileId);
  return url ? <img src={url} alt="" className="size-12 rounded-lg object-cover" /> : <div className="grid size-12 place-items-center rounded-lg bg-slate-100 text-[10px] font-bold text-slate-400" aria-hidden>NO IMG</div>;
}

export default function PartsTab({ projectId }: { projectId: number }) {
  const info = useProjectInfo(projectId);
  const toast = useToast();
  const dlg = useDialogs();
  const parts = useNpiData<PartRow[]>(`/npi/projects/${projectId}/parts`, undefined, listOpt((p: PartRow) => p.NpiPartID));
  const files = useNpiData<FileRow[]>(`/npi/projects/${projectId}/files`, undefined, listOpt((f: FileRow) => f.fileID));
  // newest IMAGE / MODEL per part (list is newest first); check files (checkID) belong to ACCURACY
  const latest = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of files.data ?? []) if (f.npiPartID != null && f.checkID == null && (f.kind === "IMAGE" || f.kind === "MODEL") && !m.has(`${f.kind}${f.npiPartID}`)) m.set(`${f.kind}${f.npiPartID}`, f.fileID);
    return m;
  }, [files.data]);
  const [edit, setEdit] = useState<{ id: number | null; partId: number | null; d: Draft } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [view, setView] = useState<PartRow | null>(null);
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const { me } = useAuth();
  const can = info?.can as { edit: boolean; add: boolean; delete?: boolean } | undefined;
  // rights: global NpiProject flag AND this project's can (delete falls back to the global flag until the API sends can.delete)
  const canEdit = !!me?.can.npiEdit && !!can?.edit, canAdd = !!me?.can.npiAdd && !!can?.add, canDelete = !!me?.can.npiDelete && can?.delete !== false;

  const openEdit = (p?: PartRow) => { setErrs({}); setEdit({ id: p?.NpiPartID ?? null, partId: p?.PartID ?? null, d: { partNo: p?.PartNo ?? "", partName: p?.PartName ?? "", partType: p?.PartType ?? "PIPE", volume: String(p?.VolumePerMonth ?? "") } }); };
  const pick = (kind: "image" | "glb", f?: File) => {
    if (!f || !edit) return;
    const bad = kind === "image" ? (!f.type.startsWith("image/") ? "ต้องเป็นไฟล์รูปภาพ" : f.size > MAX_IMG ? "รูปใหญ่เกิน 25 MB" : "") : (!f.name.toLowerCase().endsWith(".glb") ? "ต้องเป็นไฟล์ .glb" : f.size > MAX_GLB ? "ไฟล์ใหญ่เกิน 50 MB" : "");
    setErrs((e) => ({ ...e, [kind]: bad }));
    if (!bad) setEdit({ ...edit, d: { ...edit.d, [kind]: f } });
  };
  const save = async () => {
    if (!edit || busy.current) return;
    const d = edit.d, e: Record<string, string> = {};
    if (!d.partNo.trim()) e.partNo = "กรุณากรอก Part No";
    if (d.volume && !/^\d+$/.test(d.volume)) e.volume = "ต้องเป็นตัวเลข";
    setErrs((o) => ({ ...o, ...e }));
    if (Object.keys(e).length || errs.image || errs.glb) return;
    busy.current = true; setSaving(true);
    try {
      const body = { partId: edit.partId, partNo: d.partNo.trim(), partName: d.partName.trim() || null, partType: d.partType, volumePerMonth: d.volume ? Number(d.volume) : null };
      let id = edit.id;
      if (id == null) { id = (await api<{ npiPartId: number }>(`/npi/projects/${projectId}/parts`, { method: "POST", body })).npiPartId; setEdit({ ...edit, id }); } // keep id: a failed upload retries as PUT, no duplicate
      else await api(`/npi/projects/${projectId}/parts/${id}`, { method: "PUT", body });
      for (const [f, kind] of [[d.image, "IMAGE"], [d.glb, "MODEL"]] as const)
        if (f) await upload("/npi/files", f, { projectId: String(projectId), kind, npiPartId: String(id) });
      toast.show("PARTS", "บันทึกแล้ว", "ok");
      setEdit(null);
      void parts.reload(); void files.reload();
    } catch (x) { toast.show("PARTS", msg(x), "error"); }
    finally { busy.current = false; setSaving(false); }
  };
  const del = async (p: PartRow) => {
    if (!(await dlg.confirm({ title: "CONFIRM", danger: true, ok: "DELETE", message: `ลบชิ้นงาน ${p.PartNo}?` }))) return;
    try { await api(`/npi/projects/${projectId}/parts/${p.NpiPartID}`, { method: "DELETE" }); void parts.reload(); }
    catch (x) { toast.show("PARTS", msg(x), "error"); }
  };

  const act = (p: PartRow) => {
    const model = latest.get(`MODEL${p.NpiPartID}`);
    return (
      <div className="flex flex-wrap gap-1.5">
        {(model != null || canEdit) && <button onClick={() => setView(p)} className="h-9 rounded-full bg-indigo-50 px-3 text-xs font-bold text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500">{model != null ? "VIEW 3D" : "ADD 3D"}</button>}
        {canEdit && <button onClick={() => openEdit(p)} className="h-9 rounded-full bg-slate-100 px-3 text-xs font-bold text-slate-700 focus-visible:ring-2 focus-visible:ring-indigo-500">EDIT</button>}
        {canDelete && <button onClick={() => void del(p)} className="h-9 rounded-full bg-rose-50 px-3 text-xs font-bold text-rose-700 focus-visible:ring-2 focus-visible:ring-rose-500" aria-label={`ลบ ${p.PartNo}`}>DELETE</button>}
      </div>
    );
  };

  if (!parts.data) return parts.err
    ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void parts.reload()}>RETRY</button></div>
    : <div className="h-56 animate-pulse rounded-xl bg-slate-100" aria-busy />;
  const rows = parts.data;

  return (
    <LiveReveal>
      <div className="grid gap-3">
        {canAdd && <div className="flex justify-end"><button onClick={() => openEdit()} className="cta-btn" style={{ ["--b" as string]: "#4f46e5" }}>+ ADD PART</button></div>}
        {rows.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">ยังไม่มีชิ้นงาน{canAdd ? " — กด ADD PART เพื่อเริ่ม" : ""}</p> : (
          <Reveal i={0}>
            <div className="hidden overflow-auto rounded-xl border border-slate-200 bg-white md:block">
              <table className="w-full text-[13px]">
                <thead><tr className="bg-slate-700 text-left text-xs uppercase tracking-wide text-white"><th className="px-3 py-2">IMAGE</th><th className="px-3 py-2">PART NO</th><th className="px-3 py-2">NAME</th><th className="px-3 py-2">TYPE</th><th className="px-3 py-2 text-right">VOLUME / MONTH</th><th className="px-3 py-2" /></tr></thead>
                <tbody>{rows.map((p) => (
                  <tr key={p.NpiPartID} data-key={p.NpiPartID} className="border-t border-slate-100">
                    <td className="px-3 py-1.5"><Thumb fileId={latest.get(`IMAGE${p.NpiPartID}`)} /></td><td className="px-3 font-semibold">{p.PartNo}</td><td className="px-3">{p.PartName}</td><td className="px-3">{p.PartType}</td>
                    <td className="px-3 text-right tabular-nums">{p.VolumePerMonth?.toLocaleString() ?? "-"}</td><td className="px-3">{act(p)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <div className="grid gap-3 md:hidden">
              {rows.map((p) => (
                <div key={p.NpiPartID} data-key={p.NpiPartID} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center gap-3"><Thumb fileId={latest.get(`IMAGE${p.NpiPartID}`)} /><div><div className="font-semibold">{p.PartNo}</div><div className="text-xs text-slate-500">{p.PartName} · {p.PartType} · {p.VolumePerMonth?.toLocaleString() ?? "-"}/เดือน</div></div></div>
                  {act(p)}
                </div>))}
            </div>
          </Reveal>
        )}
        <Modal open={!!edit} title={edit?.id != null ? "EDIT PART" : "ADD PART"} onClose={() => setEdit(null)}
          footer={<><button onClick={() => setEdit(null)} className="h-10 rounded-full px-4 text-xs font-bold text-slate-600 hover:bg-slate-100">CANCEL</button><button onClick={() => void save()} disabled={saving} className="h-10 rounded-full bg-indigo-600 px-5 text-xs font-extrabold text-white disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2">{saving ? "กำลังบันทึก..." : "SAVE"}</button></>}>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-600">PART NO*<input className={inp} value={edit.d.partNo} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, partNo: e.target.value } })} />{errs.partNo && <span role="alert" className="text-xs font-normal text-rose-600">{errs.partNo}</span>}</label>
              <label className="text-xs font-bold text-slate-600">PART NAME<input className={inp} value={edit.d.partName} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, partName: e.target.value } })} /></label>
              <label className="text-xs font-bold text-slate-600">TYPE<select className={inp} value={edit.d.partType} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, partType: e.target.value as PartType } })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="text-xs font-bold text-slate-600">VOLUME / MONTH<input inputMode="numeric" className={inp} value={edit.d.volume} onChange={(e) => setEdit({ ...edit, d: { ...edit.d, volume: e.target.value } })} />{errs.volume && <span role="alert" className="text-xs font-normal text-rose-600">{errs.volume}</span>}</label>
              <label className="text-xs font-bold text-slate-600">IMAGE<input type="file" accept="image/*" className={inp + " py-1.5"} onChange={(e) => pick("image", e.target.files?.[0])} />{errs.image && <span role="alert" className="text-xs font-normal text-rose-600">{errs.image}</span>}</label>
              <label className="text-xs font-bold text-slate-600">3D MODEL (.glb)<input type="file" accept=".glb" className={inp + " py-1.5"} onChange={(e) => pick("glb", e.target.files?.[0])} />{errs.glb && <span role="alert" className="text-xs font-normal text-rose-600">{errs.glb}</span>}</label>
            </div>
          )}
        </Modal>
        {view && <PartModelViewer ptId={view.NpiPartID} partName={view.PartNo} imageUrl={null} canEdit={canEdit} glbOnly noSpecs base={`/npi/parts/${view.NpiPartID}/model`} onChanged={() => { void parts.reload(); void files.reload(); }} onClose={() => setView(null)} />}
      </div>
    </LiveReveal>
  );
}
