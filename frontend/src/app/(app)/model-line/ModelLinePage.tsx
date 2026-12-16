"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveBridge, LiveChips, LiveInfo, LiveList, LiveStatus, pushSim } from "@/app/(app)/oee/model-line/LiveParts";
import { SearchBox } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { BAYS, MACHINES, type Machine } from "./catalog";
import { CAT_COLOR, bayOf, createEngine, statusOf, type Engine, type LiveItem, type Part, type Progress, type Quality, type SelectInfo, type Status, type ZonePart } from "./engine";
import { isPlaying, STOPPED, toggleAll, toggleLine } from "./playState";
// next.config turbopack rule "*.css" (tailwind loader, as "*.css") also catches *.module.css -> no hashed class map, the
// rules come out global. So the HUD uses the plain "mln-*" names (all prefixed, no clash). Was s["mln-*"] = undefined.
import "./ModelLine.module.css";
import { I_PLAY, I_RESET, I_X, Icon, PARTS, PHONE, TABLET, useMedia, ZONE_PARTS } from "./hud";
import { layoutMachines } from "./plantLayout";
import { useZoneModel } from "./useZoneModel";
import { PLACES, toEngineZones } from "./zoneModel";
import { searchableZones, zoneNameOf, zoneRefById, type ZoneRef } from "./zones/zoneRules";

// 🏭 MODEL LINE INTERACTIVE (PREVIEW): ผังโรงงาน 3D · กดอาคาร = กล้องบินเข้า · กดเครื่องจักร = ข้อมูล + จำลองการทำงาน
//   ตัววาด 3D (engine.ts) สร้างครั้งเดียว · HUD React อยู่นอก canvas · state ของ React ไม่สร้าง engine ใหม่
//   live (หน้า OEE › MODEL LINE) = สถานะ / OEE จริง ไม่มีการจำลอง ชิ้นส่วน HUD อยู่ที่ oee/model-line/LiveParts.tsx
//   ไม่มี live: ตำแหน่งเครื่องจักร / สถานะ ยังเป็นค่าจำลอง (DESIGN-model-line.md · PLAN-model-line.md)

const machineOf = (id: string) => PLACES.get(id)?.m; // of the plant as it is now (layout applied)
const STATUS_LOOK: Record<Status, { fg: string; bg: string }> = {
  RUN: { fg: "#1e8e4e", bg: "#e6f4ec" },
  IDLE: { fg: "#b26a00", bg: "#fdf1dc" },
  STOP: { fg: "#c62828", bg: "#fde8e8" },
};
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

const I_PAUSE = "M8 5v14M16 5v14";
const I_LAYERS = "M12 3 2 8l10 5 10-5zM2 16l10 5 10-5M2 12l10 5 10-5";

const LIVE_ROWS = ["CODE", "MODEL", "FACTORY", "ZONE", "SIZE W × D × H"]; // static info kept under the OEE figures
const hud = "rounded-xl border border-line/60 bg-white/[0.92] shadow-sm";
const chipCls = "mln-chip shrink-0 h-8 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";

export default function ModelLinePage({ live = false }: { live?: boolean }) {
  const toast = useToast();
  const phone = useMedia(PHONE);
  const tablet = useMedia(TABLET);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const hoverRef = useRef<string | null>(null);
  const failToast = useRef(false);
  const liveRef = useRef<[LiveItem[], boolean]>([[], false]); // last live data: a new engine starts from it
  // zones of the MODEL LINE master only, no built-in names (นนท์ 2026-12-16), on the OEE page (live) too
  const { data: zoneData, layout } = useZoneModel();
  const cats = useMemo(() => {
    void layout; // counts follow the layout
    return Object.keys(CAT_COLOR)
      .map((c) => ({ cat: c, n: MACHINES.filter((m) => m.cat === c).length }))
      .filter((c) => c.n > 0);
  }, [layout]);
  const mz = useMemo(() => zoneData?.zones ?? [], [zoneData]);
  const mzRef = useRef(mz);
  useEffect(() => {
    mzRef.current = mz;
  });
  const [tryN, setTryN] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const [sel, setSel] = useState<SelectInfo>(null);
  const [lastId, setLastId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [bay, setBay] = useState<string | null>(null);
  const [filter, setFilter] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quality, setQuality] = useState<Quality>("AUTO");
  const qualityRef = useRef(quality);
  useEffect(() => {
    qualityRef.current = quality;
  });
  const [qLabel, setQLabel] = useState("AUTO");
  const [prog, setProg] = useState<Progress>({ loaded: 0, total: new Set(MACHINES.map((m) => m.file)).size, busy: true, failed: 0 });
  const [parts, setParts] = useState<Record<Part | ZonePart, boolean>>({ walls: true, columns: true, buildings: true, cranes: true, zones: true, subs: true });
  const [play, setPlay] = useState(STOPPED);
  const [legendOpen, setLegendOpen] = useState(false);
  const [say, setSay] = useState("");
  const [sim, setSim] = useState(false); // live page: SIMULATOR mode (counts simulated in the browser only)

  // สร้างตัววาด 3D ครั้งเดียว (ลองใหม่ = tryN) · ออกจากหน้า = คืนหน่วยความจำการ์ดจอ
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const eng = createEngine(canvas);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    if (qualityRef.current !== "AUTO") eng.setQuality(qualityRef.current); // a new engine starts on AUTO
    if (live) {
      eng.setSim(sim);
      eng.on("count", pushSim); // before setLive: the first simulated counts come with it
      eng.setLive(...liveRef.current);
      // the PRODUCTION AUTO card always covers the right side: frame the plant in the free part from the first frame
      if (!window.matchMedia(PHONE).matches) {
        eng.setInset(window.matchMedia(TABLET).matches ? 312 : 352, 0);
        eng.resetView(true);
      }
    }
    for (const t of [...PARTS, ...ZONE_PARTS]) eng.setShow(t.part, parts[t.part]); // a new engine (ลองใหม่ / remount) starts with everything on: match the buttons
    const off = [
      eng.on("select", (info) => {
        setSel(info);
        if (info) {
          setLastId(info.id);
          const m = machineOf(info.id);
          if (m) setSay(`เลือก ${m.name} · ${m.cat} · ${bayOf(m.bay)?.name ?? m.bay}${live ? "" : ` · สถานะ ${statusOf(m.id)}`}`);
        }
      }),
      eng.on("hover", (id, x, y) => {
        const tip = tipRef.current;
        if (tip && id) {
          const r = canvas.getBoundingClientRect();
          tip.style.transform = `translate3d(${x - r.left + 14}px, ${y - r.top + 14}px, 0)`;
        }
        if (id !== hoverRef.current) {
          hoverRef.current = id;
          setHoverId(id);
        }
      }),
      eng.on("bay", (id) => {
        setBay(id);
        const z = id ? zoneRefById(mzRef.current, id) : undefined;
        setSay(!id ? "แสดงทุกอาคาร" : z ? `แสดงเฉพาะโซน ${z.name} · ${bayOf(z.factory)?.name ?? z.factory}` : `แสดงเฉพาะ ${bayOf(id)?.name ?? id}`);
      }),
      eng.on("progress", (p) => {
        setProg((o) => (o.loaded === p.loaded && o.busy === p.busy && o.failed === p.failed ? o : p));
        if (p.failed > 0 && !failToast.current) {
          failToast.current = true;
          toast.show("MODEL LINE", `โหลดโมเดลบางเครื่องไม่สำเร็จ (${p.failed}) แสดงเป็นบล็อกแทน`, "warn");
        }
      }),
      eng.on("quality", setQLabel),
      eng.on("context", (lost) => lost && toast.show("MODEL LINE", "การแสดงผล 3D หยุดชั่วคราว กำลังกู้คืน…", "warn")),
    ];
    return () => {
      off.forEach((f) => f());
      eng.dispose();
      engRef.current = null;
      setBay(null); // a new engine starts on the whole plant
    };
    // toast.show is stable (useCallback in ToastProvider)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tryN]);

  // after the engine effect: a new engine (retry, or the page shown again after another one, state kept) gets what the buttons say
  useEffect(() => engRef.current?.setPlaying(play.all, play.ids), [play, tryN]);
  useEffect(() => {
    if (layout) engRef.current?.setMachines(layoutMachines(layout.items)); // before the zones: they frame their machines
  }, [layout, tryN]);
  const mzEngine = useMemo(() => toEngineZones(mz), [mz]);
  useEffect(() => engRef.current?.setZones(mzEngine.length ? mzEngine : null), [mzEngine, tryN]);

  // แผงข้อมูลบังขอบจอ -> เลื่อนจุดโฟกัสของกล้องให้เครื่องที่เลือกยังมองเห็น (ไม่ย่อ canvas)
  useEffect(() => {
    const open = sel !== null;
    engRef.current?.setInset((open || live) && !phone ? (tablet ? 312 : 352) : 0, open && phone ? Math.round(window.innerHeight * 0.4) : 0);
  }, [sel, phone, tablet, live]);

  const onLive = useCallback((items: LiveItem[], stale: boolean) => {
    liveRef.current = [items, stale];
    engRef.current?.setLive(items, stale);
  }, []);
  const focusTitle = () => requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }));
  const pickLive = useCallback((id: string) => {
    engRef.current?.focusMachine(id, true);
    focusTitle();
  }, []);

  const pickMode = (on: boolean) => {
    setSim(on);
    engRef.current?.setSim(on);
    setSay(on ? "โหมดจำลอง ยอดผลิตเป็นค่าจำลอง" : "โหมดข้อมูลจริง");
  };

  // ESC: ปิดรายการค้นหา -> ปิดแผงข้อมูล -> ล้างตัวกรองหมวด -> กลับมาเห็นทุกอาคาร
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (searchOpen) setSearchOpen(false);
      else if (sel) {
        engRef.current?.select(null);
        canvasRef.current?.focus({ preventScroll: true });
      } else if (filter.length) {
        setFilter([]);
        engRef.current?.setFilter([]);
      } else if (bay) engRef.current?.focusBay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen, sel, filter, bay]);

  const results = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return MACHINES.filter((m) => {
      const t = `${m.name} ${m.id} ${m.cat}`.toLowerCase();
      return words.every((w) => t.includes(w));
    }).slice(0, 8);
  }, [q]);

  const zoneHits = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return searchableZones(mz).filter((z) => words.every((w) => `${z.name} ${z.factory} zone`.toLowerCase().includes(w))).slice(0, 6);
  }, [q, mz]);
  const pickZone = (z: ZoneRef) => {
    setSearchOpen(false);
    setQ("");
    engRef.current?.focusBay(z.id);
  };
  const togglePart = (part: Part | ZonePart, th: string) => {
    const on = !parts[part];
    engRef.current?.setShow(part, on);
    setParts((p) => ({ ...p, [part]: on }));
    setSay(`${on ? "แสดง" : "ซ่อน"}${th}`);
  };
  const pickMachine = (m: Machine) => {
    setSearchOpen(false);
    setQ("");
    engRef.current?.focusMachine(m.id);
    focusTitle();
  };
  // the engine owns the isolated area: the chips follow its "bay" event
  const goBay = (id: string | null) => {
    if (!id) setSay("กลับมุมมองเริ่มต้น");
    engRef.current?.focusBay(id);
  };
  const toggleCat = (cat: string) => {
    const next = filter.includes(cat) ? filter.filter((c) => c !== cat) : [...filter, cat];
    setFilter(next);
    engRef.current?.setFilter(next);
    const n = MACHINES.filter((m) => next.includes(m.cat)).length;
    setSay(next.length ? `แสดงเฉพาะ ${next.join(", ")} ${n} เครื่อง` : "แสดงทุกหมวด");
  };
  const clearCats = () => {
    setFilter([]);
    engRef.current?.setFilter([]);
  };
  const togglePlayAll = () => setPlay(toggleAll);
  const togglePlayOne = (id: string) => setPlay((p) => toggleLine(p, id, engRef.current?.lineOf(id) ?? [id]));
  const close = () => {
    engRef.current?.select(null);
    canvasRef.current?.focus({ preventScroll: true });
  };
  const setQ2 = (v: Quality) => {
    setQuality(v);
    engRef.current?.setQuality(v);
  };

  const open = sel !== null;
  const pm = lastId ? machineOf(lastId) : undefined;
  const hm = hoverId ? machineOf(hoverId) : undefined;
  const zone = bay ? zoneRefById(mz, bay) : undefined;
  const sideCls = cx(hud, "absolute bottom-3 right-3 top-16 overflow-y-auto overflow-x-hidden bg-white", tablet ? "w-[300px]" : "w-[340px]");
  const done = prog.loaded + prog.failed;

  /* ---------- pieces ---------- */
  const legendList = (
    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
      {cats.map(({ cat, n }) => {
        const on = filter.includes(cat);
        const dim = filter.length > 0 && !on;
        return (
          <button key={cat} type="button" onClick={() => toggleCat(cat)} aria-pressed={on} className={cx("mln-chip", "flex h-6 min-w-0 items-center gap-1.5 rounded-md px-1 text-left text-[11px] uppercase text-ink hover:bg-surface-2", on ? "font-extrabold" : "font-semibold", dim && "opacity-45")}>
            <i className="size-3 shrink-0 rounded-sm" style={{ background: CAT_COLOR[cat], boxShadow: on ? `0 0 0 2px #fff, 0 0 0 3.5px ${CAT_COLOR[cat]}` : undefined }} />
            <span className="min-w-0 flex-1 truncate">{cat}</span>
            <span className="tabular-nums text-ink-soft">{n}</span>
          </button>
        );
      })}
    </div>
  );
  const legendHead = (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">หมวดเครื่องจักร</span>
      {filter.length > 0 && (
        <button type="button" onClick={clearCats} className="text-[11px] font-extrabold uppercase text-accent hover:underline">
          SHOW ALL
        </button>
      )}
    </div>
  );

  const modeSwitch = live && (
    <div role="radiogroup" aria-label="DATA MODE" title="LIVE = ข้อมูลจริง · SIMULATOR = จำลองการเดินเครื่อง PRESS จาก CT ของงาน" className={cx(hud, "pointer-events-auto flex shrink-0 items-center gap-0.5 p-1", phone ? "flex-col" : "h-10")}>
      {([false, true] as const).map((v) => (
        <button key={String(v)} type="button" role="radio" aria-checked={sim === v} aria-label={v ? "SIMULATOR" : "LIVE"} onClick={() => pickMode(v)} className={cx("mln-chip", "h-7 rounded-lg px-2 text-[11px] font-extrabold uppercase", sim !== v ? "text-ink-soft hover:bg-surface-2" : v ? "bg-[#7c3aed] text-white" : "bg-accent text-white")}>
          {v ? (phone ? "SIM" : "SIMULATOR") : "LIVE"}
        </button>
      ))}
    </div>
  );

  const playAll = play.all;
  const playing = !!pm && isPlaying(play, pm.id);
  const none = !!pm && sel?.id === pm.id && sel.motion === false;
  const panelBody = pm && (
    <>
      <div className={cx("flex items-start gap-2.5", phone ? "px-4 pt-1" : "px-4 pt-4")}>
        <i className="mt-1.5 size-3 shrink-0 rounded-sm" style={{ background: CAT_COLOR[pm.cat] }} />
        <div className="min-w-0 flex-1">
          <h2 ref={headRef} tabIndex={-1} className="line-clamp-2 text-base font-extrabold text-ink outline-none">
            {pm.name}
          </h2>
          <p className="truncate text-xs font-semibold tabular-nums text-ink-soft">{pm.id}</p>
        </div>
        <button type="button" onClick={close} aria-label="ล้างการเลือก" title="ล้างการเลือก" className="grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink">
          <Icon d={I_X} />
        </button>
      </div>
      <div key={pm.id} className={cx("mln-fade", "grid gap-3 px-4 pb-4 pt-3")}>
        {live && <LiveInfo id={pm.id} sim={sim} />}
        <dl className={cx("grid grid-cols-[auto_minmax(0,1fr)] gap-x-4", live ? "gap-y-1 border-t border-line/60 pt-3 text-xs" : "gap-y-1.5 text-sm")}>
          {(
            [
              ["CODE", pm.name.endsWith("(ไม่มีรหัส)") ? "—" : pm.id], // no code: name is built from the Blender object name, the raw name stays under the title
              // placeholder = plain box from the Blender file, the real model is not made yet
              ["MODEL", pm.placeholder ? "— · ยังไม่มีโมเดลจริง" : pm.model],
              ["CATEGORY", pm.cat + (pm.ton ? ` · ${pm.ton} T` : "")],
              ["FACTORY", bayOf(pm.bay)?.name ?? pm.bay],
              ["ZONE", zoneNameOf(mz, pm.id) ?? "—"],
              ["SIZE W × D × H", `${pm.w.toFixed(2)} × ${pm.d.toFixed(2)} × ${pm.h.toFixed(2)} m`],
              ["TRIANGLES", pm.tris.toLocaleString("en-US")],
            ] as const
          ).filter(([k]) => !live || LIVE_ROWS.includes(k)).map(([k, v], i) => (
            <div key={k} className="contents">
              <dt className={cx("mln-row", "text-[11px] font-extrabold uppercase tracking-wide text-ink-soft")} style={{ ["--i" as string]: i }}>
                {k}
              </dt>
              <dd className={cx("mln-row", "break-words font-bold tabular-nums text-ink")} style={{ ["--i" as string]: i }}>
                {v}
              </dd>
            </div>
          ))}
          {!live && (
            <>
              <dt className={cx("mln-row", "text-[11px] font-extrabold uppercase tracking-wide text-ink-soft")} style={{ ["--i" as string]: 7 }}>
                STATUS
              </dt>
              <dd className={"mln-row"} style={{ ["--i" as string]: 7 }}>
                {(() => {
                  const st = statusOf(pm.id);
                  const lk = STATUS_LOOK[st];
                  return (
                    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold" style={{ color: lk.fg, background: lk.bg }}>
                      <i className="size-2 rounded-full" style={{ background: lk.fg }} />
                      {st}
                    </span>
                  );
                })()}
              </dd>
            </>
          )}
        </dl>
        {!live && (
          <p className={cx("mln-row", "text-[11px] font-semibold text-ink-soft")} style={{ ["--i" as string]: 8 }}>
            จำลองสถานะ (ยังไม่เชื่อมข้อมูลจริง)
          </p>
        )}
        {!live && (
          <button
            type="button"
            disabled={none}
            aria-pressed={playing}
            onClick={() => togglePlayOne(pm.id)}
            className={cx("mln-row", "btn h-11 w-full", none ? "bg-[#9aa0a6]" : "bg-accent")}
            style={{ ["--i" as string]: 9 }}
          >
            {none ? (
              "ไม่มีชิ้นส่วนเคลื่อนไหว"
            ) : (
              <>
                <Icon d={playing ? I_PAUSE : I_PLAY} />
                {playing ? "PAUSE" : "PLAY"}
              </>
            )}
          </button>
        )}
        {(() => {
          const same = MACHINES.filter((m) => m.bay === pm.bay && m.id !== pm.id).slice(0, 6);
          if (!same.length) return null;
          return (
            <div className={"mln-row"} style={{ ["--i" as string]: 10 }}>
              <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">MACHINES IN BAY</p>
              <div className="flex flex-wrap gap-1.5">
                {same.map((m) => (
                  <button key={m.id} type="button" onClick={() => engRef.current?.focusMachine(m.id)} className={cx("mln-chip", "flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-bold text-ink hover:bg-surface-2")}>
                    <i className="size-2 shrink-0 rounded-sm" style={{ background: CAT_COLOR[m.cat] }} />
                    <span className="truncate">{m.name}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}
      </div>
    </>
  );

  return (
    <div className="relative h-full min-h-[420px] overflow-hidden bg-[#e9ecf1]">
      <canvas
        key={tryN}
        ref={canvasRef}
        role="application"
        aria-label="แผนผังโรงงาน 3 มิติ"
        tabIndex={0}
        className="absolute inset-0 block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      />

      {noGl && (
        <div className="absolute inset-0 z-20 grid place-items-center p-6">
          <div className={cx(hud, "max-w-sm p-5 text-center")}>
            <h2 className="text-base font-extrabold text-ink">แสดงผล 3D ไม่ได้</h2>
            <p className="mt-2 text-sm font-semibold text-ink-soft">เบราว์เซอร์หรือการ์ดจอนี้ไม่รองรับ WebGL ลองเปิดด้วย Chrome / Edge รุ่นล่าสุด หรือเปิดการเร่งฮาร์ดแวร์</p>
            <button
              type="button"
              className="btn mt-4 bg-accent"
              onClick={() => {
                setNoGl(false);
                setTryN((n) => n + 1);
              }}
            >
              ลองใหม่
            </button>
          </div>
        </div>
      )}

      {/* hover tooltip: moved by transform from the engine event, no re-render per move */}
      <div ref={tipRef} className={cx("mln-tip", hm && "is-on", "pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap rounded-md border border-line/60 bg-white px-2 py-1 text-xs font-bold text-ink shadow-sm will-change-transform")} aria-hidden>
        {hm && (
          <>
            {hm.name} <span className="font-semibold text-ink-soft">· {hm.cat}</span>
          </>
        )}
      </div>

      {/* TOP-LEFT: title + search + bay chips */}
      <div className={cx("pointer-events-none absolute z-20 flex flex-col gap-2", phone ? "inset-x-2 top-2" : live ? (tablet ? "left-3 top-3 right-[324px]" : "left-3 top-3 right-[364px]") : "left-3 top-3 right-[300px]")}>
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {!phone && (
            <h1 className={cx(hud, "flex h-10 items-center gap-2 px-3 text-sm font-extrabold uppercase tracking-wide text-ink")}>
              {live ? "OEE • MODEL LINE" : "MODEL LINE INTERACTIVE"}
              {live ? (
                <LiveStatus sim={sim} short={tablet} />
              ) : (
                <span className="rounded-full bg-[#0f766e] px-2 py-0.5 text-[10px] font-extrabold text-white" title="PREVIEW · ข้อมูลตำแหน่งยังเป็นค่าจำลอง">
                  PREVIEW
                </span>
              )}
            </h1>
          )}
          {!phone && modeSwitch}
          <div className={cx("ms relative", searchOpen && q.trim() && "is-open", phone ? (live ? "min-w-0 flex-1" : "w-full") : live ? "min-w-[150px] max-w-[280px] flex-1" : "w-[280px]")}>
            <div
              onFocus={() => setSearchOpen(true)}
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSearchOpen(false)}
              onKeyDown={(e) => e.key === "Enter" && (results[0] ? pickMachine(results[0]) : zoneHits[0] && pickZone(zoneHits[0]))}
            >
              <SearchBox
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setSearchOpen(true);
                }}
                placeholder="ค้นหาเครื่องจักร / โซน…"
                className="shadow-sm"
              />
            </div>
            <ul className="ms-menu is-long" style={{ left: 0, right: "auto", width: "100%" }} role="listbox" aria-label="ผลการค้นหา">
              {q.trim() && results.length + zoneHits.length === 0 && <li className="px-3 py-2 text-sm font-semibold text-ink-soft">ไม่พบเครื่องจักรหรือโซนชื่อนี้</li>}
              {zoneHits.map((z, i) => (
                <li key={z.id}>
                  <button type="button" className="ms-item" style={{ ["--i" as string]: i }} onMouseDown={(e) => e.preventDefault()} onClick={() => pickZone(z)}>
                    <span className="shrink-0 rounded bg-ink px-1.5 text-[10px] font-extrabold text-white">{z.sub ? "SUB ZONE" : "ZONE"}</span>
                    <span className="min-w-0 flex-1 truncate">{z.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold opacity-70">{bayOf(z.factory)?.name ?? z.factory}</span>
                  </button>
                </li>
              ))}
              {results.map((m, i) => (
                <li key={m.id}>
                  <button type="button" className="ms-item" style={{ ["--i" as string]: i + zoneHits.length }} onMouseDown={(e) => e.preventDefault()} onClick={() => pickMachine(m)}>
                    <span className="ms-dot" style={{ ["--c" as string]: CAT_COLOR[m.cat] }} />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold opacity-70">{bayOf(m.bay)?.name ?? m.bay}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {live && phone && <LiveStatus sim={sim} short className="h-9" />}
        </div>
        <div className={cx("mln-scroll", "pointer-events-auto -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1", phone && "pr-12")} role="toolbar" aria-label="เลือกอาคาร">
          {zone && (
            <button type="button" onClick={() => goBay(null)} title="กลับมาแสดงทุกอาคาร" aria-label={`ZONE ${zone.name} · แสดงทุกอาคาร`} className={cx(chipCls, "flex items-center gap-1.5 border-accent bg-accent text-white")}>
              {zone.name}
              <Icon d={I_X} className="size-3.5" />
            </button>
          )}
          {[{ id: null as string | null, name: "ALL" }, ...BAYS.map((b) => ({ id: b.id as string | null, name: b.name }))].map((b) => {
            const on = bay === b.id;
            return (
              <button key={b.name} type="button" onClick={() => goBay(b.id)} aria-pressed={on} className={cx("mln-chip", chipCls, on ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] text-ink hover:bg-surface-2")}>
                {b.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* TOP-RIGHT: RESET VIEW · PLAY/PAUSE (line) · QUALITY */}
      <div className={cx("pointer-events-none absolute z-20 flex gap-2", phone ? "right-2 top-[104px] max-h-[calc(100%-160px)] flex-col flex-wrap-reverse content-start items-start" : "right-3 top-3 items-center")}>
        <button type="button" onClick={() => goBay(null)} title="กลับมุมมองเริ่มต้น" aria-label="RESET VIEW" className={cx(hud, "pointer-events-auto flex items-center gap-1.5 text-[12px] font-extrabold uppercase text-ink transition-colors hover:text-accent", phone || tablet ? "size-10 justify-center" : "h-10 px-3")}>
          <Icon d={I_RESET} />
          {!phone && !tablet && <span className="hidden min-[1800px]:inline">RESET VIEW</span>}
        </button>
        {[...PARTS.map((p) => ({ ...p, label: p.part.toUpperCase() })), ...ZONE_PARTS].map(({ part, label, th, d }) => (
          <button key={part} type="button" onClick={() => togglePart(part, th)} aria-pressed={parts[part]} title={`${label} · ${parts[part] ? "ซ่อน" : "แสดง"}${th}`} aria-label={label} className={cx("pointer-events-auto flex items-center gap-1.5 rounded-xl border text-[12px] font-extrabold uppercase shadow-sm transition-colors", parts[part] ? "border-accent bg-accent text-white" : "border-line/60 bg-white/[0.92] text-ink hover:text-accent", phone || tablet ? "size-10 justify-center" : "h-10 px-3")}>
            <Icon d={d} />
            {!phone && !tablet && <span className={cx("hidden whitespace-nowrap", live ? "min-[2100px]:inline" : "min-[1800px]:inline")}>{label}</span>}
          </button>
        ))}
        {!live && (
          <button type="button" onClick={togglePlayAll} aria-pressed={playAll} title="จำลองการทำงานของเครื่องจักรที่อยู่ใกล้" aria-label={playAll ? "PAUSE OPERATION" : "PLAY OPERATION"} className={cx("pointer-events-auto flex items-center gap-1.5 rounded-xl border text-[12px] font-extrabold uppercase shadow-sm transition-colors", playAll ? "border-accent bg-accent text-white" : "border-line/60 bg-white/[0.92] text-ink hover:text-accent", phone ? "size-10 justify-center" : "h-10 px-3")}>
            <Icon d={playAll ? I_PAUSE : I_PLAY} />
            {!phone && (playAll ? "PAUSE" : "PLAY")}
          </button>
        )}
        {phone && modeSwitch}
        <div role="radiogroup" aria-label="QUALITY" title={`คุณภาพภาพ (AUTO ปรับเอง) · ตอนนี้ ${qLabel}`} className={cx(hud, "pointer-events-auto flex items-center gap-0.5 p-1", phone && "flex-col")}>
          {(["AUTO", "HIGH", "LOW"] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={quality === v} onClick={() => setQ2(v)} className={cx("mln-chip", "h-7 rounded-lg px-2 text-[11px] font-extrabold uppercase", quality === v ? "bg-accent text-white" : "text-ink-soft hover:bg-surface-2")}>
              {phone ? v[0] : v === "AUTO" && quality === "AUTO" ? qLabel : v}
            </button>
          ))}
        </div>
      </div>

      {/* LEGEND: desktop card · tablet button + pop card · phone chip row */}
      {phone ? (
        <div className={cx("mln-scroll", "absolute inset-x-2 bottom-2 z-10 flex gap-1.5 overflow-x-auto pb-1")} role="toolbar" aria-label={live ? "เครื่องจักรในระบบ OEE" : "หมวดเครื่องจักร"}>
          {live ? <LiveChips onPick={pickLive} cls={chipCls} /> : cats.map(({ cat }) => {
            const on = filter.includes(cat);
            return (
              <button key={cat} type="button" onClick={() => toggleCat(cat)} aria-pressed={on} className={cx("mln-chip", chipCls, "flex items-center gap-1.5", on ? "border-accent bg-white text-ink" : "border-line bg-white/[0.92] text-ink", filter.length > 0 && !on && "opacity-45")}>
                <i className="size-3 rounded-sm" style={{ background: CAT_COLOR[cat] }} />
                {cat}
              </button>
            );
          })}
        </div>
      ) : tablet ? (
        <div className="absolute bottom-3 left-3 z-10">
          <div className={cx("mln-pop", legendOpen && "is-open", hud, "absolute bottom-12 left-0 w-[232px] p-2.5")} aria-hidden={!legendOpen} inert={!legendOpen}>
            {legendHead}
            {legendList}
          </div>
          <button type="button" onClick={() => setLegendOpen(!legendOpen)} aria-expanded={legendOpen} className={cx(hud, "flex h-10 items-center gap-1.5 px-3 text-[12px] font-extrabold uppercase text-ink hover:text-accent")}>
            <Icon d={I_LAYERS} />
            LEGEND{filter.length > 0 && ` · ${filter.length}`}
          </button>
        </div>
      ) : (
        <div className={cx(hud, "absolute bottom-3 left-3 z-10 w-[232px] p-2.5")}>
          {legendHead}
          {legendList}
        </div>
      )}

      {/* hint (desktop, no panel) */}
      {!phone && !tablet && !open && !live && <p className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-lg bg-white/[0.85] px-2.5 py-1 text-[11px] font-semibold text-ink-soft">ลากเพื่อหมุน · ล้อเมาส์ซูม · คลิกเพื่อเลือก</p>}

      {/* LOADING line (never blocks) */}
      <div className={cx("mln-load", prog.busy && "is-on", "pointer-events-none absolute left-1/2 z-10 -translate-x-1/2", phone ? "bottom-14" : "bottom-3")} aria-hidden>
        <div className={cx(hud, "w-[220px] overflow-hidden px-3 pb-1.5 pt-1")}>
          <p className="text-center text-[11px] font-extrabold uppercase tracking-wide tabular-nums text-ink-soft">
            LOADING MODELS {prog.loaded}/{prog.total}
          </p>
          <div className="mt-1 h-0.5 rounded-full bg-line">
            <div className={cx("mln-bar", "h-full rounded-full bg-accent")} style={{ transform: `scaleX(${done / prog.total})` }} />
          </div>
        </div>
      </div>

      {/* live data of OEE › MODEL LINE: feed for the engine + PRODUCTION AUTO card (same spot as the info panel) */}
      {live && <LiveBridge onLive={onLive} />}
      {live && !phone && <LiveList open={!open} sim={sim} onPick={pickLive} className={cx(sideCls, "z-20")} />}

      {/* INFO PANEL: side panel (desktop / tablet) · bottom sheet (phone) */}
      {pm &&
        (phone ? (
          <section
            className={cx("mln-sheet", open && "is-open", "absolute inset-x-0 bottom-0 z-30 max-h-[46vh] overflow-y-auto rounded-t-2xl border-t border-line/60 bg-white shadow-[0_-12px_30px_-18px_rgb(20_20_40/0.45)]")}
            aria-label="รายละเอียดเครื่องจักร"
            aria-hidden={!open}
            inert={!open}
          >
            <SheetGrab onClose={close} />
            <div className={cx(open && "is-open")}>{panelBody}</div>
          </section>
        ) : (
          <section
            className={cx("mln-panel", open && "is-open", sideCls, "z-30")}
            aria-label="รายละเอียดเครื่องจักร"
            aria-hidden={!open}
            inert={!open}
          >
            {panelBody}
          </section>
        ))}

      <p className="sr-only" aria-live="polite">
        {say}
      </p>
      <p className="sr-only" aria-live="polite">
        {!prog.busy && prog.loaded > 0 ? `โหลดโมเดลแล้ว ${prog.loaded} เครื่อง` : ""}
      </p>
    </div>
  );
}

// แถบจับด้านบนของ bottom sheet: ลากลง > 60px = ปิด
function SheetGrab({ onClose }: { onClose: () => void }) {
  const y0 = useRef<number | null>(null);
  return (
    <div
      className="flex touch-none justify-center pb-2 pt-2.5"
      onPointerDown={(e) => {
        y0.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        if (y0.current !== null && e.clientY - y0.current > 60) onClose();
        y0.current = null;
      }}
      onPointerCancel={() => (y0.current = null)}
    >
      <span className="h-1 w-9 rounded-full bg-line" />
    </div>
  );
}
