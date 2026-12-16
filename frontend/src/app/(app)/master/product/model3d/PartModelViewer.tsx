"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, upload } from "@/lib/api";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { isTopOverlay, pushOverlay } from "@/lib/overlayStack";
import { createStage, type Stage } from "./stage";
import { extOf, MODEL_ACCEPT, MODEL_EXTS, MODEL_LABEL } from "./loaders";

type ApiSpec = { id?: number; label: string; x: number; y: number; z: number };
type ModelInfo = { url: string | null; fileName: string | null; size: number; updatedAt: string | null; specs: (ApiSpec & { id: number })[] };
type Spec = ApiSpec & { key: string };

const MAX_BYTES = 50 * 1024 * 1024;
const toLocal = (s: ApiSpec): Spec => ({ ...s, key: s.id != null ? `s${s.id}` : `n${Math.random().toString(36).slice(2)}` });

const btn = "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-extrabold tracking-wide text-white transition active:scale-95 disabled:opacity-40";
const ghost = `${btn} bg-white/10 hover:bg-white/20`;

// call-outs: project each point every rendered frame; labels stack on the left/right edge
function placeLabels(st: Stage | null, ov: HTMLElement | null, specs: Spec[], pending: { x: number; y: number; z: number } | null) {
  if (!st || !ov) return;
  const w = ov.clientWidth, h = ov.clientHeight;
  const fade = String(1 - Math.min(1, st.t * 4));
  const items = specs.map((s) => ({ s, p: st.project(s.x, s.y, s.z), el: ov.querySelector<HTMLElement>(`[data-l="${s.key}"]`), ln: ov.querySelector<SVGLineElement>(`[data-ln="${s.key}"]`), dot: ov.querySelector<SVGCircleElement>(`[data-dot="${s.key}"]`) }));
  for (const side of [0, 1]) {
    const list = items.filter((i) => (i.p.x < w / 2 ? 0 : 1) === side).sort((a, b) => a.p.y - b.p.y);
    let prev = -1e9;
    for (const i of list) {
      if (!i.el || !i.ln || !i.dot) continue;
      const y = Math.max(Math.min(i.p.y, h - 60), 60, prev + 36);
      prev = y;
      const lw = i.el.offsetWidth;
      const x = side === 0 ? 12 : w - 12 - lw;
      i.el.style.transform = `translate(${x}px,${y - 15}px)`;
      i.el.style.opacity = fade;
      i.ln.setAttribute("x1", String(i.p.x)); i.ln.setAttribute("y1", String(i.p.y));
      i.ln.setAttribute("x2", String(side === 0 ? x + lw : x)); i.ln.setAttribute("y2", String(y));
      i.dot.setAttribute("cx", String(i.p.x)); i.dot.setAttribute("cy", String(i.p.y));
      i.ln.style.opacity = fade; i.dot.style.opacity = fade;
    }
  }
  const pd = pending, pel = ov.querySelector<HTMLElement>("[data-pending]");
  if (pd && pel) {
    const p = st.project(pd.x, pd.y, pd.z);
    pel.style.transform = `translate(${Math.min(Math.max(p.x + 10, 8), w - 230)}px,${Math.min(Math.max(p.y - 18, 8), h - 50)}px)`;
  }
}

type Props = {
  ptId: number; partName: string; imageUrl: string | null; canEdit: boolean; onClose: () => void;
  base?: string; // API path of the model (default: a part); machines pass /master/machines/{id}/model
  builtIn?: string | null; // shown while nothing is uploaded
  glbOnly?: boolean; noSpecs?: boolean; // machine mode: .glb only, no SPEC call-outs
  onChanged?: () => void; // after upload / delete, so the caller's table refreshes
};

export default function PartModelViewer({ ptId, partName, imageUrl, canEdit, onClose, base, builtIn = null, glbOnly = false, noSpecs = false, onChanged }: Props) {
  const path = base ?? `/products/${ptId}/model`;
  const noun = noSpecs ? "เครื่องจักรนี้" : "ชิ้นงานนี้";
  const exts: readonly string[] = glbOnly ? [".glb"] : MODEL_EXTS;
  const label = glbOnly ? "GLB" : MODEL_LABEL;
  const dlg = useDialogs();
  const toast = useToast();
  const [rawInfo, setInfo] = useState<ModelInfo | null>(null);
  const uploaded = !!rawInfo?.url;
  // nothing uploaded -> show the built-in model (no DELETE then: `uploaded` is false)
  const info = useMemo<ModelInfo | null>(() => (rawInfo && !rawInfo.url && builtIn ? { ...rawInfo, url: builtIn, fileName: builtIn.split("/").pop() ?? null } : rawInfo), [rawInfo, builtIn]);
  const [specs, setSpecs] = useState<Spec[]>([]);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [exploded, setExploded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null); // thai label while uploading / saving / deleting
  const [pending, setPending] = useState<{ x: number; y: number; z: number; label: string } | null>(null);
  const [ready, setReady] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ key: string; msg: string } | null>(null);

  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const specsRef = useRef<Spec[]>([]);
  const pendingRef = useRef<typeof pending>(null);
  const down = useRef<{ x: number; y: number } | null>(null);

  const modelKey = info?.url ? `${info.url}|${info.updatedAt ?? ""}` : null;
  const loading = !!modelKey && ready !== modelKey && failed?.key !== modelKey;

  // load info
  useEffect(() => {
    let dead = false;
    api<ModelInfo>(path)
      .then((r) => { if (!dead) { setInfo(r); setSpecs(r.specs.map(toLocal)); } })
      .catch((e) => { if (!dead) { toast.show("ERROR", (e as Error).message, "error"); setInfo({ url: null, fileName: null, size: 0, updatedAt: null, specs: [] }); } });
    return () => { dead = true; };
  }, [path, toast]);

  // 3D stage (three.js loaded only inside the dynamic chunk)
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !modelKey || !info?.url) return;
    let dead = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    createStage(host, info.url, extOf(info.fileName), reduced)
      .then((st) => {
        if (dead) return st.dispose();
        stageRef.current = st;
        st.onRender = () => placeLabels(st, overlayRef.current, specsRef.current, pendingRef.current);
        setReady(modelKey);
      })
      .catch(() => { if (!dead) setFailed({ key: modelKey, msg: "เปิดไฟล์ 3D ไม่สำเร็จ (ไฟล์เสียหรือไม่รองรับ)" }); });
    return () => { dead = true; stageRef.current?.dispose(); stageRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelKey]);

  useEffect(() => { stageRef.current?.setExploded(exploded); }, [exploded, ready]);

  useEffect(() => {
    specsRef.current = specs;
    pendingRef.current = pending;
    placeLabels(stageRef.current, overlayRef.current, specs, pending);
  }, [specs, pending, ready]);

  useEffect(() => {
    const r = () => placeLabels(stageRef.current, overlayRef.current, specsRef.current, pendingRef.current);
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, []);

  const requestClose = useCallback(async () => {
    if (dirty && !(await dlg.confirm({ title: "CONFIRM", danger: true, ok: "CLOSE", message: "มี SPEC ที่ยังไม่บันทึก ปิดหน้านี้เลยหรือไม่?" }))) return;
    onClose();
  }, [dirty, dlg, onClose]);
  const closeRef = useRef(requestClose);
  useEffect(() => { closeRef.current = requestClose; });
  // sits on top of the PART INFORMATION modal: ESC closes only this viewer (the modal stays open underneath)
  const ovId = useRef<symbol | null>(null);
  useEffect(() => {
    const ov = pushOverlay();
    ovId.current = ov.id;
    return () => ov.pop();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !pendingRef.current && ovId.current && isTopOverlay(ovId.current)) closeRef.current(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  async function pickFile(f: File) {
    if (!exts.includes(extOf(f.name))) return toast.show("WARNING", glbOnly ? "รองรับเฉพาะไฟล์ .GLB ครับ" : `รองรับไฟล์ ${label} ครับ (ไฟล์ CAD เช่น STEP / IGES ให้ Export เป็นสกุลเหล่านี้ก่อน)`, "warn");
    if (f.size > MAX_BYTES) return toast.show("WARNING", "ไฟล์ใหญ่เกิน 50 MB ครับ", "warn");
    setBusy("กำลังอัปโหลดไฟล์ 3D...");
    try {
      const r = await upload<ModelInfo>(path, f);
      setExploded(false); setMode("view"); setPending(null); setDirty(false);
      setInfo(r); setSpecs(r.specs.map(toLocal));
      toast.show("UPLOAD 3D", "อัปโหลดไฟล์ 3D เรียบร้อย", "ok");
      onChanged?.();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally { setBusy(null); }
  }

  async function removeModel() {
    if (!(await dlg.confirm({ title: "CONFIRM", danger: true, ok: "DELETE", message: noSpecs ? `ลบไฟล์ 3D ของ ${partName}${builtIn ? " (แล้วจะกลับไปใช้โมเดลมาตรฐาน)" : ""}?` : `ลบไฟล์ 3D ของ ${partName} และ SPEC ทั้งหมด?` }))) return;
    setBusy("กำลังลบ...");
    try {
      await api(path, { method: "DELETE" });
      setInfo({ url: null, fileName: null, size: 0, updatedAt: null, specs: [] });
      setSpecs([]); setMode("view"); setPending(null); setDirty(false); setExploded(false);
      onChanged?.();
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally { setBusy(null); }
  }

  async function saveSpecs() {
    setBusy("กำลังบันทึก...");
    try {
      const r = await api<ApiSpec[]>(`${path}/specs`, { method: "PUT", body: specs.map(({ id, label, x, y, z }) => ({ id, label, x, y, z })) });
      setSpecs(r.map(toLocal)); setDirty(false);
      toast.show("SAVE", "บันทึก SPEC เรียบร้อย", "ok");
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally { setBusy(null); }
  }

  function commitPending() {
    if (!pending) return;
    const label = pending.label.trim();
    if (label) { setSpecs((s) => [...s, toLocal({ label, x: pending.x, y: pending.y, z: pending.z })]); setDirty(true); }
    setPending(null);
  }

  function onUp(e: React.PointerEvent) {
    const d = down.current;
    down.current = null;
    const st = stageRef.current;
    if (mode !== "edit" || !d || !st || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
    if (st.t > 0.01) return toast.show("WARNING", "ปิดการกระจายชิ้นส่วนก่อนเพิ่มจุด SPEC ครับ", "warn");
    const p = st.pick(e.clientX, e.clientY);
    if (p) setPending({ ...p, label: "" });
  }

  const hasModel = !!info?.url;
  const empty = info && !info.url;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`3D VIEWER ${partName}`} className="fixed inset-0 z-[92] overflow-hidden text-white" style={{ background: "#333333" }}>
      <div ref={hostRef} className="absolute inset-0" onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={onUp} style={{ cursor: mode === "edit" ? "crosshair" : "grab" }} />

      {hasModel && (
        <div ref={overlayRef} className="pointer-events-none absolute inset-0">
          <svg className="absolute inset-0 size-full" aria-hidden>
            {specs.map((s) => (
              <g key={s.key}>
                <line data-ln={s.key} stroke="white" strokeWidth={1} strokeOpacity={0.85} />
                <circle data-dot={s.key} r={3.5} fill="white" />
              </g>
            ))}
          </svg>
          {specs.map((s) => (
            <div key={s.key} data-l={s.key} className="absolute left-0 top-0 max-w-[42%] rounded-md bg-black/45 px-2.5 py-1 text-sm font-semibold leading-tight backdrop-blur-sm">{s.label}</div>
          ))}
          {pending && (
            <div data-pending className="pointer-events-auto absolute left-0 top-0 flex w-[220px] gap-1 rounded-lg bg-black/70 p-1.5 shadow-lg">
              <input
                autoFocus
                value={pending.label}
                maxLength={80}
                placeholder="ชื่อ SPEC เช่น รูขนาดเท่านี้"
                onChange={(e) => setPending({ ...pending, label: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter") commitPending(); if (e.key === "Escape") setPending(null); }}
                className="min-w-0 flex-1 rounded-md bg-white/15 px-2 py-1 text-sm text-white outline-none placeholder:text-white/50 focus:bg-white/25"
              />
              <button type="button" onClick={commitPending} className="rounded-md bg-accent px-2 text-xs font-extrabold">OK</button>
            </div>
          )}
        </div>
      )}

      {/* top-left: explode */}
      <button
        type="button"
        onClick={() => setExploded((v) => !v)}
        disabled={!hasModel || loading}
        aria-pressed={exploded}
        title={exploded ? "รวมชิ้นส่วน" : "กระจายชิ้นส่วน"}
        className={`absolute left-4 top-4 grid size-12 place-items-center rounded-full transition active:scale-95 disabled:opacity-30 ${exploded ? "bg-accent" : "bg-white/10 hover:bg-white/20"}`}
      >
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
      </button>
      <div className="pointer-events-none absolute left-20 top-4 hidden h-12 items-center text-sm font-bold text-white/70 sm:flex">{partName}</div>

      {/* top-right: close */}
      <button type="button" onClick={requestClose} title="ปิด (ESC)" aria-label="CLOSE" className="absolute right-4 top-4 grid size-12 place-items-center rounded-full bg-white/10 text-3xl leading-none transition hover:bg-white/20 active:scale-95">×</button>

      {/* states */}
      {(!info || loading || busy) && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="flex items-center gap-3 rounded-xl bg-black/50 px-5 py-3 text-sm font-bold">
            <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" />
            {busy ?? "กำลังโหลดโมเดล 3D..."}
          </div>
        </div>
      )}
      {failed && failed.key === modelKey && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-bold text-amber-300">{failed.msg}</div>
      )}
      {empty && !busy && (
        <div className="absolute inset-0 grid place-items-center p-4">
          <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl bg-white/10 p-6 text-center">
            {imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" className="h-44 w-full rounded-xl bg-white/90 object-contain p-2" />
            )}
            <div className="text-sm font-bold">ยังไม่มีไฟล์ 3D ของ{noun}</div>
            {canEdit && <button type="button" onClick={() => fileRef.current?.click()} className={`${btn} bg-accent`}>+ UPLOAD 3D</button>}
            {canEdit && <div className="text-[11px] font-semibold text-white/60">{label} · สูงสุด 50 MB{glbOnly ? "" : " · แนะนำ GLB (มีสี / พื้นผิวครบในไฟล์เดียว)"}</div>}
          </div>
        </div>
      )}

      {/* bottom toolbar */}
      {canEdit && hasModel && !loading && (
        <div className="absolute inset-x-0 bottom-4 flex flex-wrap items-center justify-center gap-2 px-3">
          {!noSpecs && <div className="inline-flex rounded-full bg-white/10 p-1">
            {(["view", "edit"] as const).map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); setPending(null); }} aria-pressed={mode === m} className={`h-8 rounded-full px-4 text-xs font-extrabold tracking-wide transition ${mode === m ? "bg-white text-[#333]" : "text-white/80 hover:text-white"}`}>
                {m === "view" ? "VIEW" : "EDIT SPECS"}
              </button>
            ))}
          </div>}
          {mode === "edit" && <button type="button" onClick={saveSpecs} disabled={!dirty || !!busy} className={`${btn} bg-accent`}>SAVE</button>}
          <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} className={ghost}>REPLACE</button>
          {uploaded && <button type="button" onClick={removeModel} disabled={!!busy} className={`${btn} bg-red-500/80 hover:bg-red-500`}>DELETE</button>}
        </div>
      )}

      {/* spec list (edit mode) */}
      {canEdit && mode === "edit" && hasModel && (
        <div className="absolute bottom-20 left-3 max-h-44 w-[min(18rem,calc(100%-1.5rem))] overflow-auto rounded-xl bg-black/55 p-2 text-sm backdrop-blur-sm">
          <div className="px-1 pb-1 text-[11px] font-extrabold tracking-wide text-white/60">SPECS ({specs.length}) · คลิกบนโมเดลเพื่อเพิ่มจุด</div>
          {specs.length === 0 && <div className="px-1 py-1 text-white/50">ยังไม่มี SPEC</div>}
          {specs.map((s) => (
            <div key={s.key} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-white/10">
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              <button type="button" aria-label={`DELETE ${s.label}`} onClick={() => { setSpecs((a) => a.filter((x) => x.key !== s.key)); setDirty(true); }} className="grid size-6 place-items-center rounded-full text-white/70 hover:bg-red-500/80 hover:text-white">×</button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={glbOnly ? ".glb" : MODEL_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) pickFile(f);
        }}
      />
    </div>,
    document.body,
  );
}
