"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { SlidingTabs } from "@/components/tabs/SlidingTabs";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import type { PickHit } from "../../model-line/engine";
import { I_PLAY, Icon } from "../../model-line/hud";
import { layoutMachines } from "../../model-line/plantLayout";
import { routeCandidates } from "../../model-line/routeStops";
import { useZoneModel } from "../../model-line/useZoneModel";
import { FLOW_COLORS, toEngineZones } from "../../model-line/zoneModel";
import TpMap, { type MapLine } from "./TpMap";
import { TpEditor, VehicleGlyph, type Draft, type DStop } from "./TpEditor";
import { checkRoute, fmtSec, LIMITS, loopSec, routeLength, snapTo, VEHICLES, vehicleOf, type TpInput, type TpRes, type TpRoute, type TpStop, type Vehicle } from "./tpRoute";
import "./tp-route.css";

// 🚚 PC › TP-MAN ROUTE • MILK RUN: material delivery loops of the TP-MAN (water spider) on the Model Line master
//   list + filter by vehicle · map = every route (selected full colour) · ADD / EDIT = vehicle, name, colour, cycle, stops by a tap on the plant
//   PLAY = the vehicle model drives the loop · rights come from the API (canAdd / canEdit / canDelete) and are checked again there · live "pc-tp-route"
type Filter = "ALL" | Vehicle;
const EMPTY: TpStop[] = [];
const SPEEDS = [1, 5, 20];
const chip = "mln-chip shrink-0 h-8 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5";
const r2 = (v: number) => Math.round(v * 100) / 100;
const errText = (e: unknown) => (e as Error).message;
const plain = (d: Draft) => JSON.stringify({ ...d, stops: d.stops.map((s) => [s.stopName, s.x, s.z, s.mapPoint, s.dwellSec]) }); // without the row keys

export default function TpRoutePage() {
  const toast = useToast();
  const dlg = useDialogs();
  const [res, setRes] = useState<TpRes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [selId, setSelId] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [undo, setUndo] = useState<DStop[][]>([]);
  const [playing, setPlaying] = useState(false);
  const [speedX, setSpeedX] = useState(1);
  const [busy, setBusy] = useState(false);
  const draftRef = useRef<Draft | null>(null);
  const startRef = useRef(""); // draft as opened: CANCEL asks only when something changed
  const kRef = useRef(0);

  const load = useCallback(async (quiet = false) => {
    try {
      setRes(await api<TpRes>("/pc/tp-routes"));
      setErr(null);
    } catch (e) {
      if (!quiet) setErr(errText(e)); // live refresh failing keeps the list on screen
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["pc-tp-route"], () => load(true));

  const zm = useZoneModel();
  const machines = useMemo(() => zm.layout && layoutMachines(zm.layout.items), [zm.layout]);
  const zones = useMemo(() => (zm.data ? toEngineZones(zm.data.zones) : null), [zm.data]);
  const cands = useMemo(() => (zm.data ? routeCandidates(zm.data.zones) : []), [zm.data]);

  const routes = useMemo(() => (res?.routes ?? []).filter((r) => r.isActive), [res]);
  const shown = useMemo(() => routes.filter((r) => filter === "ALL" || r.vehicle === filter), [routes, filter]);
  const cur = shown.find((r) => r.routeId === selId) ?? shown[0] ?? null;
  const tabs = useMemo(() => [{ value: "ALL", label: "ALL", badge: routes.length }, ...VEHICLES.map((v) => ({ value: v.key, label: v.label, badge: routes.filter((r) => r.vehicle === v.key).length }))], [routes]);

  // map input
  const draftStops = useMemo(() => draft?.stops.map((s, i) => ({ ...s, seq: i + 1 })), [draft?.stops]);
  const mapStops = draftStops ?? cur?.stops ?? EMPTY;
  const lines = useMemo<MapLine[]>(() => {
    const l: MapLine[] = (showAll ? shown : cur ? [cur] : []).filter((r) => !draft || r.routeId !== draft.routeId).map((r) => ({ key: String(r.routeId), color: r.color, stops: r.stops }));
    if (draft) l.push({ key: "draft", color: draft.color, stops: draft.stops });
    return l;
  }, [shown, showAll, cur, draft]);
  const selKey = draft ? "draft" : cur ? String(cur.routeId) : null;
  const color = draft?.color ?? cur?.color ?? "#2563eb";
  const vehicle = draft?.vehicle ?? cur?.vehicle ?? "FORKLIFT";

  // ---------- edit ----------
  const putDraft = (d: Draft | null) => {
    draftRef.current = d;
    setDraft(d);
  };
  const change = useCallback((p: Partial<Draft>) => {
    const d = draftRef.current;
    if (d) putDraft({ ...d, ...p });
  }, []);
  const changeStops = useCallback((next: DStop[], undoable = true) => {
    const d = draftRef.current;
    if (!d) return;
    if (undoable) setUndo((u) => [...u.slice(-49), d.stops]);
    putDraft({ ...d, stops: next });
  }, []);
  const markUndo = useCallback(() => {
    const d = draftRef.current;
    if (d) setUndo((u) => [...u.slice(-49), d.stops]);
  }, []);
  const doUndo = () => {
    const prev = undo[undo.length - 1];
    if (!prev) return;
    setUndo(undo.slice(0, -1));
    changeStops(prev, false);
  };
  const onPick = useCallback(
    (h: PickHit) => {
      const d = draftRef.current;
      if (!d) return;
      if (d.stops.length >= LIMITS.stopsMax) return toast.show("TP-MAN ROUTE", `ROUTE มีจุดจอดได้สูงสุด ${LIMITS.stopsMax} จุด`, "warn");
      const s = snapTo(h, cands);
      const name = (s?.name ?? h.machineId ?? `STOP ${d.stops.length + 1}`).slice(0, LIMITS.stopName);
      changeStops([...d.stops, { k: ++kRef.current, stopName: name, x: r2(s?.x ?? h.x), z: r2(s?.z ?? h.z), mapPoint: s?.key ?? null, dwellSec: null }]);
    },
    [cands, changeStops, toast],
  );

  function startEdit(r: TpRoute | null) {
    const d: Draft = r
      ? { routeId: r.routeId, routeCode: r.routeCode, routeName: r.routeName, vehicle: r.vehicle, color: r.color, cycleMin: r.cycleMin, note: r.note ?? "", stops: r.stops.map((s) => ({ k: ++kRef.current, stopName: s.stopName, x: s.x, z: s.z, mapPoint: s.mapPoint, dwellSec: s.dwellSec })) }
      : { routeId: null, routeCode: null, routeName: "", vehicle: filter === "ALL" ? "TUGGER1" : filter, color: FLOW_COLORS[routes.length % FLOW_COLORS.length], cycleMin: null, note: "", stops: [] };
    if (r) setSelId(r.routeId);
    setPlaying(false);
    setUndo([]);
    startRef.current = plain(d);
    putDraft(d);
  }
  async function cancel() {
    const d = draftRef.current;
    const dirty = d && plain(d) !== startRef.current;
    if (dirty && !(await dlg.confirm({ title: "ยกเลิกการแก้ไข", message: "ข้อมูลที่ยังไม่บันทึกจะหายไป ต้องการยกเลิกหรือไม่", ok: "ยกเลิกการแก้ไข", danger: true }))) return;
    setUndo([]);
    putDraft(null);
  }
  async function save() {
    const d = draftRef.current;
    if (!d) return;
    const body: TpInput = {
      routeName: d.routeName.trim(),
      vehicle: d.vehicle,
      color: d.color.toLowerCase(),
      cycleMin: d.cycleMin,
      note: d.note.trim() || null,
      isActive: true,
      stops: d.stops.map((s, i) => ({ seq: i + 1, stopName: s.stopName.trim(), x: r2(s.x), z: r2(s.z), mapPoint: s.mapPoint, dwellSec: s.dwellSec })),
    };
    const bad = checkRoute(body);
    if (bad) return dlg.alert({ title: "ตรวจสอบข้อมูล", message: bad, tone: "warn" });
    setBusy(true);
    try {
      const r = await api<Partial<TpRoute> | null>(d.routeId ? `/pc/tp-routes/${d.routeId}` : "/pc/tp-routes", { method: d.routeId ? "PUT" : "POST", body });
      toast.show("บันทึกแล้ว", `ROUTE ${body.routeName} บันทึกเรียบร้อย`, "ok");
      if (r?.routeId) setSelId(r.routeId);
      setUndo([]);
      putDraft(null);
      await load(true);
    } catch (e) {
      toast.show("บันทึกไม่สำเร็จ", errText(e), "error");
    } finally {
      setBusy(false);
    }
  }
  const remove = useCallback(
    async (r: TpRoute) => {
      if (!(await dlg.confirm({ title: "ลบ ROUTE", message: `ลบ ${r.routeCode} ${r.routeName} หรือไม่`, ok: "ลบ", danger: true }))) return;
      try {
        await api(`/pc/tp-routes/${r.routeId}`, { method: "DELETE" });
        toast.show("ลบแล้ว", `ลบ ROUTE ${r.routeCode} เรียบร้อย`, "ok");
        await load(true);
      } catch (e) {
        toast.show("ลบไม่สำเร็จ", errText(e), "error");
      }
    },
    [dlg, toast, load],
  );
  const pick = useCallback((id: number) => {
    setSelId(id);
    setPlaying(false);
  }, []);

  const ready = res?.ready !== false;
  const editing = !!draft;
  return (
    <PageBody>
      <PageHeader
        icon="/icons/ForecastOrder.png"
        title="TP-MAN ROUTE • MILK RUN"
        subtitle="Milk Run Material Delivery Route · เส้นทางส่งวัตถุดิบของ TP-MAN บน MODEL LINE"
        actions={
          res?.canAdd && ready && !editing ? (
            <button type="button" className="btn bg-accent" onClick={() => startEdit(null)}>
              + ADD ROUTE
            </button>
          ) : null
        }
      />
      {!ready && (
        <Card>
          <p className="p-4 text-sm font-bold text-ink">ยังไม่ได้ติดตั้งตาราง TP-MAN ROUTE · กรุณารันสคริปต์ database/nexus/200_PC_Tp_Routes.sql ก่อนใช้งาน</p>
        </Card>
      )}
      {err && !res && (
        <Card>
          <p className="p-4 text-sm font-bold text-danger">โหลดรายการ ROUTE ไม่สำเร็จ · {err}</p>
        </Card>
      )}
      <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[380px_minmax(0,1fr)]">
        <section className="tpr-side order-2 flex min-h-0 flex-col gap-3 rounded-2xl border border-line/60 bg-surface p-3 shadow-sm lg:order-1 lg:h-[calc(100dvh-170px)] lg:overflow-y-auto" style={{ "--c": color } as React.CSSProperties}>
          {editing ? (
            <TpEditor draft={draft} busy={busy} canUndo={undo.length > 0} onChange={change} onStops={changeStops} onUndoMark={markUndo} onUndo={doUndo} onSave={save} onCancel={cancel} />
          ) : (
            <>
              <SlidingTabs items={tabs} value={filter} onChange={(v) => setFilter(v as Filter)} variant="folder-sm" mode="filter" ariaLabel="กรองตามประเภทรถ" />
              {!res && !err ? (
                <Loading compact />
              ) : shown.length ? (
                <ul className="space-y-2">
                  {shown.map((r, i) => (
                    <RouteCard key={r.routeId} r={r} i={i} on={r.routeId === cur?.routeId} canEdit={!!res?.canEdit} canDelete={!!res?.canDelete} onPick={pick} onEdit={startEdit} onDelete={remove} />
                  ))}
                </ul>
              ) : (
                <Empty>{routes.length ? "ไม่มี ROUTE ของรถประเภทนี้" : "ยังไม่มี ROUTE · กด + ADD ROUTE เพื่อสร้าง"}</Empty>
              )}
            </>
          )}
        </section>
        <section className="order-1 h-[52dvh] min-h-[320px] overflow-hidden rounded-2xl border border-line/60 shadow-sm lg:order-2 lg:h-[calc(100dvh-170px)]">
          <TpMap
            lines={lines}
            selKey={selKey}
            stops={mapStops}
            color={color}
            focusKey={draft ? `d${draft.routeId ?? "new"}` : `r${cur?.routeId ?? ""}`}
            machines={machines}
            zones={zones}
            picking={editing}
            onPick={onPick}
            vehicle={vehicle}
            playing={playing && mapStops.length >= 2}
            speedX={speedX}
            title={draft ? draft.routeName || "NEW ROUTE" : cur ? `${cur.routeCode} • ${cur.routeName}` : "MODEL LINE"}
          >
            <button type="button" aria-pressed={showAll} onClick={() => setShowAll((v) => !v)} className={`${chip} ${showAll ? "border-ink bg-ink text-white" : "border-line bg-white/[0.92] text-ink"}`} title="แสดง ROUTE อื่นแบบจาง">
              SHOW ALL
            </button>
            <button type="button" aria-pressed={playing && mapStops.length >= 2} disabled={mapStops.length < 2} onClick={() => setPlaying((v) => !v)} className={`${chip} border-line bg-white/[0.92] text-ink disabled:opacity-50`} title={`${vehicleOf(vehicle).th} วิ่งตาม ROUTE`}>
              {playing && mapStops.length >= 2 ? <span aria-hidden>❚❚</span> : <Icon d={I_PLAY} />}
              {playing && mapStops.length >= 2 ? "PAUSE" : "PLAY"}
            </button>
            <button type="button" onClick={() => setSpeedX((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])} className={`${chip} border-line bg-white/[0.92] text-ink`} title="ความเร็วการเล่น (1 = ความเร็วเดินจริง)">
              ×{speedX}
            </button>
          </TpMap>
        </section>
      </div>
    </PageBody>
  );
}

type CardProps = { r: TpRoute; i: number; on: boolean; canEdit: boolean; canDelete: boolean; onPick: (id: number) => void; onEdit: (r: TpRoute) => void; onDelete: (r: TpRoute) => void };
const RouteCard = memo(function RouteCard({ r, i, on, canEdit, canDelete, onPick, onEdit, onDelete }: CardProps) {
  const v = vehicleOf(r.vehicle);
  const len = routeLength(r.stops);
  return (
    <li className="tpr-in" style={{ "--i": Math.min(i, 10) } as React.CSSProperties}>
      <div className={`tpr-card rounded-xl border-2 bg-surface ${on ? "border-[var(--rc)] shadow-md" : "border-line"}`} style={{ "--rc": r.color } as React.CSSProperties}>
        <button type="button" aria-pressed={on} onClick={() => onPick(r.routeId)} className="block w-full px-3 pt-2.5 text-left">
          <span className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
            <b className="text-[11px] font-extrabold text-ink-soft">{r.routeCode}</b>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-extrabold uppercase text-ink">
              <VehicleGlyph v={r.vehicle} className="size-4" />
              {v.label}
            </span>
          </span>
          <b className="mt-1 block truncate text-sm font-extrabold uppercase text-ink">{r.routeName}</b>
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-bold uppercase text-ink-soft">
            <span>{r.stops.length} STOPS</span>
            <span>{Math.round(len)} M</span>
            <span title="เวลาวิ่งครบรอบ (รวมเวลาจอด)">LOOP {fmtSec(loopSec(r.stops, v.speed))}</span>
            {r.cycleMin != null && <span>CYCLE {r.cycleMin} MIN</span>}
          </span>
          {r.note && <span className="mt-1 block truncate text-[11px] text-ink-soft">{r.note}</span>}
        </button>
        <span className="flex justify-end gap-1 px-2 pb-2 pt-1">
          {canEdit && (
            <button type="button" className="btn-ghost !px-3 !py-1 text-[11px]" onClick={() => onEdit(r)}>
              EDIT
            </button>
          )}
          {canDelete && (
            <button type="button" className="btn-ghost !px-3 !py-1 text-[11px] text-danger" onClick={() => onDelete(r)}>
              DELETE
            </button>
          )}
        </span>
      </div>
    </li>
  );
});
