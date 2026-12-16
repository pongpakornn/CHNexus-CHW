"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Empty, Loading, SearchBox } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { BAYS } from "../catalog";
import { CAT_COLOR, createEngine, type Engine, type Part } from "../engine";
import { I_PLAY, I_RESET, Icon, PARTS, PHONE, TABLET, useMedia } from "../hud";
import { layoutMachines } from "../plantLayout";
import { useZoneModel } from "../useZoneModel";
import { PLACES, POINT_COLOR, toEngineFlows, toEnginePoints, toEngineZones, zoneColor, zoneKey, type ModelZone } from "../zoneModel";
import { activeMachines, groupEngineZone, groupsOf, isPlaced, machineName, pointsByType, stopsOf } from "./zoneRules";
import "../ModelLine.module.css"; // mln-* chips
import "../../master/model-line/model.css"; // mlm-* panel, rows, sheet (same look as MASTER DATA › MODEL LINE)

// 🏭 ZONE VIEW (read-only): zones + groups on the panel, the plant model beside it
//   pick a zone / group = the camera flies there, only that area stays, its machines + points are marked and its flows are drawn once (REPLAY = again)
//   the data is the MODEL LINE master (useZoneModel + live): an update changes the lists and the model, never the camera or the pick
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const hud = "rounded-xl border border-line/60 bg-white/[0.92] shadow-sm";
const chip = "mln-chip h-8 shrink-0 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";
type Pick = { zoneId: number; stationId: number | null };

export function ZoneView() {
  const toast = useToast();
  const phone = useMedia(PHONE);
  const tablet = useMedia(TABLET);
  const startZone = useSearchParams().get("zone");
  const { data, error, reload, layout } = useZoneModel();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const [tryN, setTryN] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const [bay, setBay] = useState<string | null>(null);
  const [parts, setParts] = useState<Record<Part, boolean>>({ walls: true, columns: true, buildings: true, cranes: true });
  const [pick, setPick] = useState<Pick | null>(null);
  const [asked, setAsked] = useState(startZone);
  const [missing, setMissing] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [sheet, setSheet] = useState(true);
  const [q, setQ] = useState("");

  const zones = useMemo(() => data?.zones ?? [], [data]);
  const ready = !!data?.ready;
  const canEdit = ready && !!data?.canEdit;
  const zone = pick ? (zones.find((z) => z.zoneId === pick.zoneId) ?? null) : null;
  const stationId = zone ? (pick?.stationId ?? null) : null;
  const groups = useMemo(() => (zone ? groupsOf(zone) : []), [zone]);
  const station = stationId === null ? undefined : zone?.stations.find((s) => s.stationId === stationId);
  const view = station ? groups.find((g) => g.station?.stationId === stationId) : undefined; // the group picked (has machines / points) or undefined = whole zone
  const placed = !!zone && isPlaced(zone);
  const groupBox = station && zone ? groupEngineZone(zone, station.stationId) : null;
  const groupPlaced = !!groupBox && groupBox.boxes.length + groupBox.machineIds.length > 0;

  // Next keeps the page mounted: a new ?zone= link arrives as a changed prop
  const [link, setLink] = useState(startZone);
  if (link !== startZone) {
    setLink(startZone);
    setAsked(startZone);
    setMissing(null);
    if (!startZone) setPick(null);
  }
  if (asked && data) {
    setAsked(null);
    const z = zones.find((x) => x.code.toUpperCase() === asked.toUpperCase());
    setMissing(z ? null : asked);
    setPick(z ? { zoneId: z.zoneId, stationId: null } : null);
    if (z) setSheet(true);
  }
  // the zone was deleted while looking at it
  if (pick && data && !zone) setPick(null);

  const choose = (z: ModelZone, st: number | null = null) => {
    setPick({ zoneId: z.zoneId, stationId: st });
    setFocused(null);
    setSheet(true);
    setMissing(null);
  };
  const back = () => {
    setPick(null);
    setFocused(null);
    engRef.current?.focusBay(null);
  };

  /* ---------- engine ---------- */
  const latest = useRef({ zones, zone, choose });
  useEffect(() => {
    latest.current = { zones, zone, choose };
  });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const eng = createEngine(canvas);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    const off = [
      eng.on("bay", (id) => {
        setBay(id);
        if (id && !id.startsWith("db:")) setPick(null); // a factory was taken instead
      }),
      eng.on("zone", (id, sub) => {
        const z = latest.current.zones.find((x) => zoneKey(x) === id);
        if (sub && z?.zoneId === latest.current.zone?.zoneId) eng.focusBay(sub); // a sub zone of the zone on screen: only that one
        else if (z) latest.current.choose(z);
      }),
      eng.on("context", (lost) => lost && toast.show("MODEL LINE", "การแสดงผล 3D หยุดชั่วคราว กำลังกู้คืน…", "warn")),
    ];
    return () => {
      off.forEach((f) => f());
      eng.dispose();
      engRef.current = null;
      setBay(null); // a new engine (page shown again) starts on the whole plant · the pick flies there again
    };
    // toast.show is stable (useCallback in ToastProvider)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tryN]);
  useEffect(() => {
    for (const p of PARTS) engRef.current?.setShow(p.part, parts[p.part]);
  }, [parts, tryN]);
  const sheetOn = sheet && phone;
  useEffect(() => {
    engRef.current?.setInset(phone ? 0 : tablet ? 332 : 392, phone && sheet ? Math.round(window.innerHeight * 0.45) : 0);
  }, [phone, tablet, sheet, tryN]);

  useEffect(() => {
    if (layout) engRef.current?.setMachines(layoutMachines(layout.items)); // before the zones: they frame their machines
  }, [layout, tryN]);
  const engineZones = useMemo(() => {
    const all = toEngineZones(zones);
    return zone && groupBox && groupPlaced ? all.map((z) => (z.id === groupBox.id ? groupBox : z)) : all;
  }, [zones, zone, groupBox, groupPlaced]);
  useEffect(() => engRef.current?.setZones(engineZones.length ? engineZones : null), [engineZones, tryN]);
  const shown = zone && placed ? zone : null;
  useEffect(() => {
    if (!shown) return engRef.current?.setMarks(null);
    const ms = activeMachines(shown).filter((m) => stationId === null || m.stationId === stationId);
    engRef.current?.setMarks({ in: ms.map((m) => m.modelId), other: [], points: toEnginePoints(shown.points.filter((p) => stationId === null || p.stationId === stationId)) });
  }, [shown, stationId, tryN]);
  const flows = shown?.flows;
  const played = useRef<number | null>(null);
  const zid = shown?.zoneId ?? null;
  useEffect(() => {
    engRef.current?.setFlows(toEngineFlows(flows ?? []), played.current !== zid); // draws itself when a zone opens · a live update only redraws
    played.current = zid;
  }, [flows, zid, tryN]);
  // fly to the pick (zone / group) · not on a live update (keys are the pick only)
  const key = zid === null ? null : `db:${zid}`;
  const flyKey = `${key}|${groupPlaced ? stationId : null}`;
  useEffect(() => {
    if (key) engRef.current?.focusBay(key);
  }, [flyKey, key, tryN]);

  const replay = () => {
    if (phone) setSheet(false);
    engRef.current?.setFlows(toEngineFlows(shown?.flows ?? []), true);
  };
  const fly = (id: string) => {
    setFocused(focused === id ? null : id);
    if (focused !== id) engRef.current?.focusMachine(id, false);
  };

  /* ---------- pieces ---------- */
  const sections = useMemo(() => {
    const t = q.trim().toUpperCase();
    const m = new Map<string, ModelZone[]>();
    for (const z of zones) {
      if (!z.active || (t && ![z.code, z.name, z.department, ...z.stations.flatMap((s) => [s.code, s.name])].some((x) => x?.toUpperCase().includes(t)))) continue;
      const d = z.department?.trim() || "OTHER";
      m.set(d, [...(m.get(d) ?? []), z]);
    }
    return [...m].sort(([a], [b]) => Number(a === "OTHER") - Number(b === "OTHER"));
  }, [zones, q]);

  const retry = (
    <div role="alert" className="py-8 text-center">
      <p className="text-sm font-bold text-danger">{error}</p>
      <button type="button" className="btn-ghost mt-3" onClick={() => void reload()}>
        ลองใหม่
      </button>
    </div>
  );
  const list = (
    <>
      <div className="p-3 pb-2">
        <SearchBox value={q} onChange={setQ} placeholder="ค้นหา ZONE / GROUP" />
      </div>
      {missing && (
        <p role="alert" className="mlm-note is-warn mx-3 mb-2">
          ไม่พบ ZONE {missing}
        </p>
      )}
      {data && !ready && (
        <p role="alert" className="mlm-note is-warn mx-3 mb-2">
          ยังไม่ได้รัน script 171 (171_Model_Line_Master.sql) จึงยังไม่มีข้อมูล ZONE บนโมเดล
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {!data ? (
          error ? retry : <Loading />
        ) : sections.length === 0 ? (
          <Empty>{zones.length ? "ไม่พบ ZONE ที่ค้นหา" : ready ? "ยังไม่มี ZONE ที่กำหนดบนโมเดล" : "ไม่มีข้อมูล ZONE"}</Empty>
        ) : (
          sections.map(([d, rows]) => (
            <section key={d} aria-label={`แผนก ${d}`}>
              <h3 className="mlm-dep">
                {d} <b>{rows.length}</b>
              </h3>
              {rows.map((z, i) => {
                const n = activeMachines(z).length;
                const sts = z.stations.filter((s) => s.active);
                return (
                  <div key={z.zoneId} className="mb-1.5">
                    <button type="button" className="mlm-zone !mb-0" style={{ ["--c" as string]: zoneColor(z), ["--i" as string]: Math.min(i, 8) }} onClick={() => choose(z)}>
                      <i aria-hidden />
                      <span className="min-w-0 flex-1">
                        <b className="block truncate font-mono text-[13px] font-extrabold">{z.code}</b>
                        <span className="block truncate text-[11px] font-semibold text-ink-soft">{z.name || "-"}</span>
                      </span>
                      <span className="shrink-0 text-right text-[10.5px] font-bold text-ink-soft">
                        {isPlaced(z) ? (
                          <>
                            {n} เครื่อง
                            <br />
                            {z.flows.length} FLOW
                          </>
                        ) : (
                          <span className="text-[#b45309]">ยังไม่กำหนด</span>
                        )}
                      </span>
                    </button>
                    {sts.length > 0 && (
                      <div className="flex flex-wrap gap-1 px-2 pt-1" role="group" aria-label={`GROUP ของ ${z.code}`}>
                        {sts.map((s) => (
                          <button key={s.stationId} type="button" className={cx(chip, "!h-7 !px-2 !text-[10.5px] border-line bg-white hover:bg-surface-2")} onClick={() => choose(z, s.stationId)}>
                            {s.code}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          ))
        )}
      </div>
    </>
  );

  const machineRow = (id: string) => {
    const m = PLACES.get(id)?.m;
    return (
      <li key={id} className={cx("mlm-m", focused === id && "is-open")}>
        <button type="button" className="flex w-full min-w-0 items-center gap-2 text-left" onClick={() => fly(id)} title="ซูมไปที่เครื่อง" aria-pressed={focused === id}>
          <i className="size-2.5 shrink-0 rounded-sm" style={{ background: CAT_COLOR[m?.cat ?? ""] ?? "#a3a9b2" }} aria-hidden />
          <span className="min-w-0">
            <b className="block truncate text-xs font-extrabold">{machineName(id)}</b>
            <span className="block truncate text-[10.5px] font-semibold text-ink-soft">{m?.cat}</span>
          </span>
        </button>
      </li>
    );
  };
  const head = (t: string, n: number) => (
    <h3 className="mlm-dep">
      {t} <b>{n}</b>
    </h3>
  );
  const detail = zone && (
    <>
      <header className="flex items-start gap-2 p-3 pb-2">
        <button type="button" className="mlm-icon" onClick={back} aria-label="กลับไปรายการ ZONE" title="กลับไปรายการ ZONE">
          <Icon d="m14 6-6 6 6 6" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-mono text-[15px] font-extrabold">
            <i className="size-3 shrink-0 rounded" style={{ background: zoneColor(zone) }} aria-hidden />
            <span className="truncate">{zone.code}</span>
          </h2>
          <p className="truncate text-[11px] font-semibold text-ink-soft">{[zone.name, zone.department].filter(Boolean).join(" · ") || "-"}</p>
        </div>
        {canEdit && (
          <Link href={`/master/model-line?zone=${encodeURIComponent(zone.code)}`} className="mlm-link" title="แก้ไขใน MASTER DATA › MODEL LINE">
            EDIT
          </Link>
        )}
      </header>
      {zone.stations.some((s) => s.active) && (
        <div className="mln-scroll flex gap-1.5 overflow-x-auto px-3 pb-2" role="toolbar" aria-label="GROUP">
          {[{ id: null as number | null, code: "ALL" }, ...zone.stations.filter((s) => s.active).map((s) => ({ id: s.stationId as number | null, code: s.code }))].map((g) => (
            <button key={g.code} type="button" aria-pressed={stationId === g.id} className={cx(chip, "!h-7", stationId === g.id ? "border-accent bg-accent text-white" : "border-line bg-white hover:bg-surface-2")} onClick={() => choose(zone, g.id)}>
              {g.code}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {!placed ? (
          <p className="mlm-empty">ZONE นี้ยังไม่ได้กำหนดบนโมเดล{canEdit && " · กด EDIT เพื่อวาดพื้นที่"}</p>
        ) : (
          <div className="grid gap-1">
            {station && !groupPlaced && <p className="mlm-note is-warn">GROUP {station.code} ยังไม่มีเครื่องหรือพื้นที่บนโมเดล · แสดงทั้ง ZONE</p>}
            {zone.updatedBy && <p className="text-[10.5px] font-semibold text-ink-soft">แก้ล่าสุดโดย {zone.updatedBy}</p>}
            <div className="flex items-center gap-2 pt-1">
              <button type="button" className="btn-ghost !px-3" disabled={!zone.flows.some((f) => f.points.length > 1)} onClick={replay} title="เล่นเส้นวิ่งตามทางอีกครั้ง">
                <Icon d={I_PLAY} /> REPLAY
              </button>
              <p className="text-[10.5px] font-semibold leading-tight text-ink-soft">
                SOLID = งานหลัก
                <br />
                DASH = งานเสริม / ส่งกลับ / KANBAN
              </p>
            </div>

            {(() => {
              const rows = groupPlaced && view ? [view] : groups;
              const total = rows.reduce((n, g) => n + g.machines.length, 0);
              return (
                <>
                  {head("MACHINES", total)}
                  {total === 0 ? (
                    <p className="mlm-empty">ยังไม่มีเครื่องใน {groupPlaced ? "GROUP" : "ZONE"} นี้</p>
                  ) : (
                    rows.map((g) =>
                      g.machines.length === 0 ? null : (
                        <section key={g.station?.stationId ?? "none"} aria-label={g.station?.code ?? "ไม่มี GROUP"}>
                          {rows.length > 1 && <h4 className="px-0.5 pt-1 text-[10.5px] font-extrabold text-ink-soft">{g.station ? `${g.station.code}${g.station.name ? ` · ${g.station.name}` : ""}` : "ไม่มี GROUP"}</h4>}
                          <ul>{[...g.machines].sort((a, b) => a.modelId.localeCompare(b.modelId)).map((m) => machineRow(m.modelId))}</ul>
                        </section>
                      ),
                    )
                  )}
                  {(() => {
                    const pts = groupPlaced && view ? view.points : zone.points;
                    const byType = pointsByType(pts);
                    return (
                      <>
                        {head("POINTS OF USE", pts.length)}
                        {pts.length === 0 ? (
                          <p className="mlm-empty">ยังไม่มีจุดใช้งาน</p>
                        ) : (
                          byType.map(([t, l]) => (
                            <div key={t} className="mlm-m">
                              <b className="flex items-center gap-2 text-[11px] font-extrabold">
                                <i className="size-2.5 rounded-full" style={{ background: POINT_COLOR[t] }} aria-hidden />
                                {t} · {l.length}
                              </b>
                              <p className="pl-[18px] text-[11px] font-semibold text-ink-soft">{l.map((p) => p.name || t).join(" · ")}</p>
                            </div>
                          ))
                        )}
                      </>
                    );
                  })()}
                </>
              );
            })()}

            {head("FLOWS", zone.flows.length)}
            {zone.flows.length === 0 && <p className="mlm-empty">ยังไม่มีเส้น FLOW</p>}
            {zone.flows.map((f, i) => {
              const stops = stopsOf(f.points);
              return (
                <div key={i} className="mlm-card">
                  <div className="flex items-center gap-2">
                    <i className={cx("mlm-line", f.style === "DASH" && "is-dash")} style={{ ["--c" as string]: f.color }} aria-hidden />
                    <span className="min-w-0">
                      <b className="block truncate text-xs font-extrabold">{f.name || "-"}</b>
                      <span className="block text-[10.5px] font-semibold text-ink-soft">{f.style === "DASH" ? "DASH · งานเสริม" : "SOLID · งานหลัก"} · {stops.length} จุดงาน</span>
                    </span>
                  </div>
                  {stops.length > 0 ? (
                    <ol className="mlm-stops mt-1" aria-label={`ลำดับของ ${f.name}`}>
                      {stops.map((s, k) => (
                        <li key={k}>
                          <span className="min-w-0 flex-1 truncate">{s}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mlm-empty">เส้นนี้ผ่านทางเดินอย่างเดียว</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="relative h-full min-h-[460px] overflow-hidden bg-[#e9ecf1]">
      <canvas key={tryN} ref={canvasRef} role="application" aria-label="แผนผังโรงงาน 3 มิติ · เลือก ZONE จากรายการด้านข้างได้" tabIndex={0} className="absolute inset-0 block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent" />
      {noGl && (
        <div className={cx(hud, "absolute left-3 top-32 z-10 max-w-sm p-4")} role="alert">
          <b className="text-sm">แสดงผล 3D ไม่ได้</b>
          <p className="mt-1 text-xs font-semibold text-ink-soft">เบราว์เซอร์หรือการ์ดจอนี้ไม่รองรับ WebGL · ยังดูรายการ ZONE ได้จากด้านข้าง</p>
          <button
            type="button"
            className="btn-ghost mt-2"
            onClick={() => {
              setNoGl(false);
              setTryN((n) => n + 1);
            }}
          >
            ลองใหม่
          </button>
        </div>
      )}

      <div className={cx("pointer-events-none absolute z-20 flex flex-col gap-2", phone ? "inset-x-2 top-2" : tablet ? "left-3 right-[344px] top-3" : "left-3 right-[404px] top-3")}>
        <div className="pointer-events-auto flex gap-1.5">
          <button type="button" className={cx(hud, "grid size-10 place-items-center hover:text-accent")} onClick={() => engRef.current?.resetView()} aria-label="RESET VIEW" title="กลับมุมมองเริ่มต้น">
            <Icon d={I_RESET} />
          </button>
          {PARTS.filter((p) => !phone || p.part === "walls" || p.part === "buildings").map(({ part, th, d }) => (
            <button key={part} type="button" aria-pressed={parts[part]} aria-label={part.toUpperCase()} title={`${part.toUpperCase()} · ${parts[part] ? "ซ่อน" : "แสดง"}${th}`} onClick={() => setParts({ ...parts, [part]: !parts[part] })} className={cx(hud, "grid size-10 place-items-center", parts[part] ? "text-accent" : "text-ink-soft opacity-70")}>
              <Icon d={d} />
            </button>
          ))}
        </div>
        <div className="mln-scroll pointer-events-auto flex gap-1.5 overflow-x-auto pb-1" role="toolbar" aria-label="เลือกอาคาร">
          {[{ id: null as string | null, name: "ALL" }, ...BAYS].map((b) => (
            <button
              key={b.name}
              type="button"
              aria-pressed={bay === b.id && !pick}
              onClick={() => {
                setPick(null);
                engRef.current?.focusBay(b.id);
              }}
              className={cx(chip, bay === b.id && !pick ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] hover:bg-surface-2")}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>

      <aside className={cx("mlm-panel", phone ? "is-sheet" : tablet ? "w-[320px]" : "w-[380px]", (!phone || sheetOn) && "is-open")} aria-label="ZONE VIEW" inert={phone && !sheetOn}>
        {phone && (
          <button type="button" className="mlm-grab" onClick={() => setSheet(false)} aria-label="ย่อรายการ">
            <i />
          </button>
        )}
        <div key={pick?.zoneId ?? "list"} className="mlm-body">
          {detail || list}
        </div>
      </aside>
      {phone && !sheetOn && (
        <button type="button" className="mlm-open" onClick={() => setSheet(true)}>
          {zone ? zone.code : "ZONES"}
        </button>
      )}
    </div>
  );
}
