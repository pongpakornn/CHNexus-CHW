"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { sameData, useLive } from "@/lib/live";
import { BAYS, MACHINES } from "../../model-line/catalog";
import { bayOf, createEngine, type Engine, type Progress, type Quality } from "../../model-line/engine";
import { I_RESET, I_X, Icon, PHONE, TABLET, useMedia } from "../../model-line/hud";
import { layoutMachines } from "../../model-line/plantLayout";
import { useZoneModel } from "../../model-line/useZoneModel";
import { toEngineZones } from "../../model-line/zoneModel";
import { searchableZones, zoneRefById } from "../../model-line/zones/zoneRules";
import "../../model-line/ModelLine.module.css"; // mln-* (chips, loading line), global names
import { soonAlert } from "../launch";
import { useStationRedirect } from "../SystemsPage";
import "./md-line.css";
import { allSystems, choicesIn, matches, pinViews, placeOf, STORE_KEY, systemInfo, type PinsRes, type PinStock, type PinView, type Spot, type SystemPin } from "./pins";
import { SystemPins } from "./SystemPins";

// 📍 MD LINE - SYSTEM: เลือกระบบจากหมุดบนผังโรงงาน 3 มิติ (มุมมองคงที่ ไม่หมุน) · หน้าทดสอบ คู่กับหน้าการ์ด /systems
//   หมุดชุดเดียวใช้ทุกคน (Master.SystemPins) · ไม่มีสิทธิ์ระบบไหน = ไม่เห็นหมุดนั้น · SET SYSTEMS (canEdit) = วาง / เปลี่ยน / ย้าย / ลบ
const PINS = "/master/system-pins";
const NAME = "MD LINE - SYSTEM";
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const hud = "rounded-xl border border-line/60 bg-white/[0.92] shadow-sm";
const chipCls = "mln-chip shrink-0 h-8 rounded-full border px-3 text-[12px] font-extrabold uppercase tracking-wide";
const I_PIN = "M12 21.5s7-6.4 7-12a7 7 0 0 0-14 0c0 5.6 7 12 7 12zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z";
const I_CHECK = "M5 12.5l4.5 4.5L19 7";

/** edit step: null = waiting for a tap · new = system for a tapped spot · menu / change / move = of one pin */
type Step = { kind: "new"; spot: Spot } | { kind: "menu" | "change" | "move"; pin: SystemPin } | null;

export default function MdLinePage() {
  return useStationRedirect() ? null : <Plant />;
}

function Plant() {
  const { me } = useAuth();
  const can = useMemo(() => me?.can ?? {}, [me]);
  const toast = useToast();
  const dlg = useDialogs();
  const phone = useMedia(PHONE);
  const tablet = useMedia(TABLET);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const engRef = useRef<Engine | null>(null);
  const failToast = useRef(false);
  const [tryN, setTryN] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const [bay, setBay] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quality, setQuality] = useState<Quality>("AUTO");
  const [qLabel, setQLabel] = useState("AUTO");
  const [prog, setProg] = useState<Progress>({ loaded: 0, total: new Set(MACHINES.map((m) => m.file)).size, busy: true, failed: 0 });
  const [say, setSay] = useState("");

  // zones of the MODEL LINE master, same labels as /model-line
  const { data: zoneData, layout } = useZoneModel();
  const mz = useMemo(() => zoneData?.zones ?? [], [zoneData]);
  const mzRef = useRef(mz);
  const qualityRef = useRef(quality);
  useEffect(() => {
    mzRef.current = mz;
    qualityRef.current = quality;
  });

  /* ---------- pins ---------- */
  const [data, setData] = useState<(PinsRes & { first: number[] }) | null>(null); // first = pins of the first load, they drop in one by one
  const [error, setError] = useState<string | null>(null);
  const last = useRef("");
  const reload = useCallback(async () => {
    try {
      const r = await api<PinsRes>(PINS);
      setError(null);
      if (!sameData(last, r)) setData((d) => ({ ...r, first: d?.first ?? r.pins.map((p) => p.id) }));
    } catch (e) {
      setError((e as Error).message); // pins already on screen stay
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);
  useLive(["master"], reload);

  const [editOn, setEditOn] = useState(false);
  const [step, setStep] = useState<Step>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const canEdit = !!data?.ready && data.canEdit;
  const edit = editOn && canEdit;
  const moving = edit && step?.kind === "move";
  // names of the stocks, only when a pin stands for one or somebody is choosing
  const [stocks, setStocks] = useState<PinStock[] | null>(null);
  const needStocks = !!can.store && (edit || !!data?.pins.some((p) => p.systemKey.startsWith(`${STORE_KEY}/`)));
  useEffect(() => {
    if (!needStocks) return;
    // once per visit: the answer also counts every stock, too heavy to ask again on each live change
    api<{ stocks: PinStock[] }>("/store/stocks")
      .then((r) => setStocks(r.stocks.map(({ stkId, code, name }) => ({ stkId, code, name }))))
      .catch((e) => toast.show(NAME, `โหลดรายชื่อคลังไม่สำเร็จ · ${(e as Error).message}`, "warn"));
    // toast.show is stable (useCallback in ToastProvider)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needStocks]);
  const pins = useMemo(() => pinViews(data?.pins ?? [], can, edit, mz, stocks), [data, can, edit, mz, stocks]);
  const [inside, setInside] = useState<string | null>(null); // choosing inside this system / page
  const go = useCallback((s: Step) => {
    setSaveErr(null);
    setInside(null);
    setStep(s);
  }, []);

  // Next keeps a page we left alive (cacheComponents): coming back starts in the normal mode
  useEffect(
    () => () => {
      setEditOn(false);
      setStep(null);
    },
    [],
  );

  /* ---------- 3D engine: created once (ลองใหม่ = tryN) ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const eng = createEngine(canvas);
    if (!eng) {
      const t = setTimeout(() => setNoGl(true), 0);
      return () => clearTimeout(t);
    }
    engRef.current = eng;
    eng.lockAngle();
    const off = [
      eng.on("bay", (id) => {
        setBay(id);
        setSay(!id ? "แสดงทุกอาคาร" : `แสดงเฉพาะ ${zoneRefById(mzRef.current, id)?.name ?? bayOf(id)?.name ?? id}`);
      }),
      eng.on("progress", (p) => {
        setProg((o) => (o.loaded === p.loaded && o.busy === p.busy && o.failed === p.failed ? o : p));
        if (p.failed > 0 && !failToast.current) {
          failToast.current = true;
          toast.show(NAME, `โหลดโมเดลบางเครื่องไม่สำเร็จ (${p.failed}) แสดงเป็นบล็อกแทน`, "warn");
        }
      }),
      eng.on("quality", setQLabel),
      eng.on("context", (lost) => lost && toast.show(NAME, "การแสดงผล 3D หยุดชั่วคราว กำลังกู้คืน…", "warn")),
    ];
    if (qualityRef.current !== "AUTO") eng.setQuality(qualityRef.current); // page came back: the button kept the choice, the engine is new
    return () => {
      off.forEach((f) => f());
      eng.dispose();
      engRef.current = null;
      setBay(null); // the next engine starts with the whole plant
    };
    // toast.show is stable (useCallback in ToastProvider)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tryN]);

  useEffect(() => {
    if (layout) engRef.current?.setMachines(layoutMachines(layout.items)); // before the zones: they frame their machines
  }, [layout, tryN]);
  const mzEngine = useMemo(() => toEngineZones(mz), [mz]);
  useEffect(() => engRef.current?.setZones(mzEngine.length ? mzEngine : null), [mzEngine, tryN]);

  // same order as the rendered pins: give their elements to the engine (it only moves them)
  useEffect(() => {
    const host = hostRef.current;
    if (host) engRef.current?.setPins(host, pins.map((p, i) => {
      const el = host.children[i] as HTMLElement;
      return { x: p.x, y: p.y, z: p.z, el, pill: el.querySelector<HTMLElement>(".slp-pill")! };
    }));
  }, [pins, tryN]);

  /* ---------- SET SYSTEMS ---------- */
  const save = useCallback(
    async (call: () => Promise<unknown>, done: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setSaveErr(null);
      try {
        await call();
        await reload();
        setStep(null);
        setSay(done);
        toast.show(NAME, done, "ok");
      } catch (e) {
        setSaveErr((e as Error).message);
        void reload(); // someone else may have removed or moved it
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [reload, toast],
  );
  // the pin as it is now (another user may have moved it meanwhile)
  const now = step && step.kind !== "new" ? (data?.pins.find((p) => p.id === step.pin.id) ?? step.pin) : null;
  const put = (p: SystemPin, done: string) => save(() => api(`${PINS}/${p.id}`, { method: "PUT", body: { systemKey: p.systemKey, x: p.x, y: p.y, z: p.z } }), done);

  const onSpot = (spot: Spot) => {
    if (moving && now) void put({ ...now, ...spot }, "ย้ายหมุดแล้ว");
    else if (!step) go({ kind: "new", spot });
  };
  const onSpotRef = useRef(onSpot);
  useEffect(() => {
    onSpotRef.current = onSpot;
  });
  useEffect(() => {
    if (edit) engRef.current?.setPick("surface", (s) => onSpotRef.current(s));
    else engRef.current?.setPick(null);
  }, [edit, tryN]);

  const onPin = useCallback(
    (p: PinView) => {
      if (edit) go({ kind: "menu", pin: p });
      else void dlg.alert(soonAlert(p.sys.name));
    },
    [edit, go, dlg],
  );
  const pickSystem = (key: string) => {
    if (step?.kind === "new") void save(() => api(PINS, { method: "POST", body: { systemKey: key, ...step.spot } }), "วางหมุดแล้ว");
    else if (now && key === now.systemKey) go(null);
    else if (now) void put({ ...now, systemKey: key }, "เปลี่ยนระบบของหมุดแล้ว");
  };
  const remove = async () => {
    if (!now) return;
    const { id } = now;
    if (!(await dlg.confirm({ title: "REMOVE PIN", message: `ลบหมุด ${systemInfo(now.systemKey, can, stocks).name} (${placeOf(now.x, now.z, mz)}) ออกจากผัง ?\nทุกคนจะไม่เห็นหมุดนี้`, ok: "REMOVE", danger: true }))) return;
    void save(() => api(`${PINS}/${id}`, { method: "DELETE" }), "ลบหมุดแล้ว");
  };
  const toggleEdit = () => {
    if (busyRef.current) return;
    go(null);
    setEditOn(!edit);
    setSay(edit ? "ออกจากโหมดตั้งค่าหมุด" : "โหมดตั้งค่าหมุด แตะจุดบนโมเดลเพื่อวางหมุด");
  };
  const closeModal = useCallback(() => {
    if (!busyRef.current) go(null);
  }, [go]);

  // ESC: ปิดรายการค้นหา -> เลิกย้ายหมุด -> ออกจาก SET SYSTEMS -> กลับมาเห็นทุกอาคาร (หน้าต่างที่เปิดอยู่ปิดตัวเอง)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || busyRef.current) return;
      if ([...document.querySelectorAll("[aria-modal=true]")].some((d) => d.getClientRects().length)) return;
      if (searchOpen) setSearchOpen(false);
      else if (moving) go(null);
      else if (edit) setEditOn(false);
      else if (bay) engRef.current?.focusBay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen, moving, edit, bay, go]);

  /* ---------- search, tabs ---------- */
  const pinHits = useMemo(() => (q.trim() ? pins.filter((p) => matches(q, `${p.sys.name} ${p.sys.sub} ${p.systemKey} ${p.place}`)).slice(0, 8) : []), [q, pins]);
  const zoneHits = useMemo(() => (q.trim() ? searchableZones(mz).filter((z) => matches(q, `${z.name} ${z.factory} zone`)).slice(0, 6) : []), [q, mz]);
  const closeSearch = () => {
    setSearchOpen(false);
    setQ("");
  };
  const goPin = (p: PinView) => {
    closeSearch();
    engRef.current?.focusSpot(p.x, p.z);
    hostRef.current?.querySelector<HTMLElement>(`[data-pin="${p.id}"] .slp-bub`)?.focus({ preventScroll: true });
    setSay(`ไปที่หมุด ${p.sys.name} · ${p.place}`);
  };
  const goBay = (id: string | null) => {
    closeSearch();
    engRef.current?.focusBay(id);
  };
  const zone = bay ? zoneRefById(mz, bay) : undefined;

  /* ---------- pieces ---------- */
  const iconBtn = (on: boolean) => cx("pointer-events-auto flex items-center gap-1.5 rounded-xl border text-[12px] font-extrabold uppercase shadow-sm transition-colors", on ? "border-accent bg-accent text-white" : "border-line/60 bg-white/[0.92] text-ink hover:text-accent", phone ? "size-10 justify-center" : "h-10 px-3");
  const buttons = (
    <div className={cx("pointer-events-none flex shrink-0 gap-2", phone ? "absolute right-2 top-[104px] z-20 flex-col items-end" : "items-center")}>
      {canEdit && (
        <button type="button" onClick={toggleEdit} aria-pressed={edit} title={edit ? "เสร็จแล้ว กลับไปโหมดเลือกระบบ" : "ตั้งค่าหมุดของระบบบนผัง"} aria-label={edit ? "DONE" : "SET SYSTEMS"} className={iconBtn(edit)}>
          <Icon d={edit ? I_CHECK : I_PIN} />
          {!phone && (edit ? "DONE" : "SET SYSTEMS")}
        </button>
      )}
      <button type="button" onClick={() => goBay(null)} title="กลับมุมมองเริ่มต้น" aria-label="RESET VIEW" className={cx(iconBtn(false), tablet && "!w-10 justify-center !px-0")}>
        <Icon d={I_RESET} />
        {!phone && !tablet && "RESET VIEW"}
      </button>
      <div role="radiogroup" aria-label="QUALITY" title={`คุณภาพภาพ (AUTO ปรับเอง) · ตอนนี้ ${qLabel}`} className={cx(hud, "pointer-events-auto flex items-center gap-0.5 p-1", phone && "flex-col")}>
        {(["AUTO", "HIGH", "LOW"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={quality === v}
            aria-label={v}
            onClick={() => {
              setQuality(v);
              engRef.current?.setQuality(v);
            }}
            className={cx("mln-chip", "h-7 rounded-lg px-2 text-[11px] font-extrabold uppercase", quality === v ? "bg-accent text-white" : "text-ink-soft hover:bg-surface-2")}
          >
            {phone ? v[0] : v === "AUTO" && quality === "AUTO" ? qLabel : v}
          </button>
        ))}
      </div>
    </div>
  );

  const current = now && systemInfo(now.systemKey, can, stocks);
  const whole = inside ? systemInfo(inside, can) : null;
  const cards = inside ? choicesIn(inside, can, stocks) : allSystems(can);
  const opens = (key: string) => (key === STORE_KEY ? !!can.store : key !== inside && choicesIn(key, can, stocks).length > 0); // has a next level
  const errBox = saveErr && (
    <p role="alert" className="mb-3 rounded-xl bg-[#fde8e8] px-3 py-2 text-sm font-bold text-danger">
      {saveErr}
    </p>
  );
  const dialog =
    step?.kind === "menu" && now && current ? (
      <>
        {errBox}
        <p className="text-sm font-semibold text-ink-soft">
          {current.sub} · {placeOf(now.x, now.z, mz)}
        </p>
        {current.state === "denied" && <p className="mt-1 text-sm font-semibold text-ink-soft">คุณไม่มีสิทธิ์เปิดระบบนี้ หมุดนี้จึงซ่อนอยู่ในโหมดปกติ</p>}
        <div className="mt-4 grid gap-2 whitespace-nowrap sm:grid-cols-[1.5fr_1fr_1fr]">
          <button type="button" className="btn h-11 bg-accent" disabled={busy} onClick={() => go({ kind: "change", pin: now })}>
            CHANGE SYSTEM
          </button>
          <button type="button" className="btn-ghost h-11" disabled={busy} onClick={() => go({ kind: "move", pin: now })}>
            MOVE
          </button>
          <button type="button" className="btn h-11 bg-danger" disabled={busy} onClick={remove}>
            {busy ? "กำลังลบ…" : "REMOVE"}
          </button>
        </div>
      </>
    ) : step?.kind === "new" || step?.kind === "change" ? (
      <>
        {errBox}
        <p className="mb-3 text-sm font-semibold text-ink-soft" aria-live="polite">
          {busy ? "กำลังบันทึก…" : `ตำแหน่ง ${step.kind === "new" ? placeOf(step.spot.x, step.spot.z, mz) : now ? placeOf(now.x, now.z, mz) : ""} · ${whole ? `เลือกว่าจะให้หมุดเปิด ${whole.name} ทั้งหมด หรือเฉพาะส่วนข้างใน` : "แตะการ์ดระบบที่ต้องการ"}`}
        </p>
        {inside && (
          <button type="button" className="btn-ghost mb-3 !px-4 !py-1.5" disabled={busy} onClick={() => setInside(inside === STORE_KEY ? "cims" : null)}>
            ‹ BACK
          </button>
        )}
        {inside === STORE_KEY && !stocks && <p className="mb-3 text-sm font-semibold text-ink-soft">กำลังโหลดรายชื่อคลัง…</p>}
        <div key={inside ?? "all"} className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {(whole ? [{ ...whole, sub: inside === STORE_KEY ? "เปิดหน้ารวมทุกคลัง" : "เปิดทั้งระบบ" }, ...cards] : cards).map((s, i) => {
            const on = s.key === now?.systemKey || (!inside && !!now?.systemKey.startsWith(`${s.key}/`)) || (inside === "cims" && s.key === STORE_KEY && !!now?.systemKey.startsWith(`${STORE_KEY}/`));
            return (
              <button key={s.key} type="button" className={cx("slp-card", on && "is-now")} aria-pressed={on} disabled={busy} style={{ "--i": Math.min(i, 12), "--c": s.color } as React.CSSProperties} onClick={() => (s.key !== inside && opens(s.key) ? setInside(s.key) : pickSystem(s.key))}>
                <span className="slp-art" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.art} alt="" />
                </span>
                <span className="sys-tx">
                  <b>
                    {s.name} {s.plan && <em className="slp-plan">ON PLAN</em>}
                  </b>
                  <span>{s.sub}</span>
                </span>
                {s.key !== inside && opens(s.key) && (
                  <span className="ml-auto shrink-0 text-lg font-extrabold text-ink-soft" aria-hidden>
                    ›
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </>
    ) : null;

  const note = error
    ? { text: data ? `ข้อมูลหมุดอาจไม่ล่าสุด · ${error}` : error, retry: true }
    : data && !data.ready
      ? { text: "ฐานข้อมูลยังไม่พร้อมใช้งานหมุดระบบ กรุณาแจ้งผู้ดูแลระบบ" }
      : data && !edit && pins.length === 0
        ? { text: data.pins.length ? "ยังไม่มีหมุดของระบบที่คุณมีสิทธิ์ใช้งาน" : "ยังไม่มีหมุดระบบบนผังโรงงาน", add: canEdit }
        : null;
  const nHits = pinHits.length + zoneHits.length;

  return (
    <div className="relative h-full min-h-[420px] overflow-hidden bg-[#e9ecf1]">
      <canvas
        key={tryN}
        ref={canvasRef}
        role="application"
        aria-label="แผนผังโรงงาน 3 มิติ มุมมองคงที่ ลูกศร = เลื่อน, + / - = ซูม"
        tabIndex={0}
        className="absolute inset-0 block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      />
      <SystemPins hostRef={hostRef} canvasRef={canvasRef} pins={pins} first={data?.first ?? []} edit={edit} moving={moving} picked={now?.id ?? null} onPin={onPin} />

      {noGl && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#e9ecf1] p-6">
          <div className={cx(hud, "max-w-sm p-5 text-center")}>
            <h2 className="text-base font-extrabold text-ink">แสดงผล 3D ไม่ได้</h2>
            <p className="mt-2 text-sm font-semibold text-ink-soft">เบราว์เซอร์หรือการ์ดจอนี้ไม่รองรับ WebGL เลือกระบบจากหน้าการ์ดแทนได้ หรือลองเปิดด้วย Chrome / Edge รุ่นล่าสุด</p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setNoGl(false);
                  setTryN((n) => n + 1);
                }}
              >
                ลองใหม่
              </button>
              <Link href="/systems" className="btn bg-accent">
                SYSTEMS
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TOP: title + search · buttons · FACTORY tabs */}
      <div className={cx("pointer-events-none absolute z-20 flex flex-col gap-2", phone ? "inset-x-2 top-2" : "inset-x-3 top-3")}>
        <div className="flex items-center gap-2">
          {!phone && !tablet && <h1 className={cx(hud, "flex h-10 shrink-0 items-center px-3 text-sm font-extrabold uppercase tracking-wide text-ink")}>{NAME}</h1>}
          <div className={cx("ms pointer-events-auto relative min-w-0 flex-1", searchOpen && q.trim() && "is-open", !phone && "max-w-[300px]")}>
            <div
              onFocus={() => setSearchOpen(true)}
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSearchOpen(false)}
              onKeyDown={(e) => e.key === "Enter" && (pinHits[0] ? goPin(pinHits[0]) : zoneHits[0] && goBay(zoneHits[0].id))}
            >
              <SearchBox
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setSearchOpen(true);
                }}
                placeholder="ค้นหาระบบ / โซน…"
                className="shadow-sm"
              />
            </div>
            <ul className="ms-menu is-long" style={{ left: 0, right: "auto", width: "100%" }} aria-label="ผลการค้นหา">
              {q.trim() && nHits === 0 && <li className="px-3 py-2 text-sm font-semibold text-ink-soft">ไม่พบระบบหรือโซนชื่อนี้บนผัง</li>}
              {pinHits.map((p, i) => (
                <li key={p.id}>
                  <button type="button" className="ms-item" style={{ ["--i" as string]: i }} onMouseDown={(e) => e.preventDefault()} onClick={() => goPin(p)}>
                    <span className="shrink-0 rounded bg-accent px-1.5 text-[10px] font-extrabold text-white">SYSTEM</span>
                    <span className="min-w-0 flex-1 truncate">{p.sys.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold opacity-70">{p.place}</span>
                  </button>
                </li>
              ))}
              {zoneHits.map((z, i) => (
                <li key={z.id}>
                  <button type="button" className="ms-item" style={{ ["--i" as string]: i + pinHits.length }} onMouseDown={(e) => e.preventDefault()} onClick={() => goBay(z.id)}>
                    <span className="shrink-0 rounded bg-ink px-1.5 text-[10px] font-extrabold text-white">{z.sub ? "SUB ZONE" : "ZONE"}</span>
                    <span className="min-w-0 flex-1 truncate">{z.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold opacity-70">{bayOf(z.factory)?.name ?? z.factory}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {!phone && <div className="ml-auto">{buttons}</div>}
        </div>
        <div className={cx("mln-scroll", "pointer-events-auto -mx-1 flex max-w-full gap-1.5 self-start overflow-x-auto px-1 pb-1")} role="toolbar" aria-label="เลือกอาคาร">
          {zone && (
            <button type="button" onClick={() => goBay(null)} title="กลับมาแสดงทุกอาคาร" aria-label={`ZONE ${zone.name} · แสดงทุกอาคาร`} className={cx(chipCls, "flex items-center gap-1.5 border-accent bg-accent text-white")}>
              {zone.name}
              <Icon d={I_X} className="size-3.5" />
            </button>
          )}
          {[{ id: null as string | null, name: "ALL" }, ...BAYS].map((b) => (
            <button key={b.name} type="button" onClick={() => goBay(b.id)} aria-pressed={bay === b.id} className={cx(chipCls, bay === b.id ? "border-accent bg-accent text-white" : "border-line bg-white/[0.92] text-ink hover:bg-surface-2")}>
              {b.name}
            </button>
          ))}
        </div>
        {edit && (
          <div className={cx("slp-bar pointer-events-auto flex items-center gap-3 rounded-xl bg-[#26282b] px-4 py-2.5 text-sm font-bold text-white shadow-sm", phone ? "mr-12" : "max-w-[640px] self-center")} role="status">
            <Icon d={I_PIN} className="size-5 shrink-0" />
            <span className="min-w-0">
              {moving && saveErr ? (
                <span className="text-[#ffb4b4]">{saveErr}</span>
              ) : moving && current ? (
                busy ? "กำลังย้ายหมุด…" : `แตะจุดใหม่ของ ${current.name}`
              ) : (
                "แตะจุดบนโมเดลเพื่อวางหมุด หรือแตะหมุดเดิมเพื่อเปลี่ยน / ย้าย / ลบ"
              )}
            </span>
            {moving && (
              <button type="button" disabled={busy} onClick={() => go(null)} className="shrink-0 rounded-lg border border-white/40 px-3 py-1 text-[12px] font-extrabold uppercase hover:bg-white/15 disabled:opacity-50">
                CANCEL
              </button>
            )}
          </div>
        )}
      </div>
      {phone && buttons}

      {/* BOTTOM: pins missing / not loaded · how to use */}
      {note && !noGl && (
        <div className={cx("slp-bar absolute left-1/2 z-20 w-max max-w-[calc(100%-24px)] -translate-x-1/2", phone ? "bottom-28" : "bottom-16")} role="status">
          <div className={cx(hud, "flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-white px-4 py-3 text-center text-sm font-bold text-ink")}>
            {note.text}
            {note.retry && (
              <button type="button" className="btn-ghost !py-1.5" onClick={() => void reload()}>
                ลองใหม่
              </button>
            )}
            {note.add && (
              <button type="button" className="btn bg-accent !py-1.5" onClick={toggleEdit}>
                SET SYSTEMS
              </button>
            )}
          </div>
        </div>
      )}
      {!phone && !edit && <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-white/[0.85] px-2.5 py-1 text-[11px] font-semibold text-ink-soft">ลากเพื่อเลื่อน · ล้อเมาส์ซูม · คลิกหมุดเพื่อเปิดระบบ</p>}

      {/* LOADING line (never blocks) */}
      <div className={cx("mln-load", prog.busy && "is-on", "pointer-events-none absolute left-1/2 z-10 -translate-x-1/2", phone ? "bottom-14" : "bottom-3")} aria-hidden>
        <div className={cx(hud, "w-[220px] overflow-hidden px-3 pb-1.5 pt-1")}>
          <p className="text-center text-[11px] font-extrabold uppercase tracking-wide tabular-nums text-ink-soft">
            LOADING MODELS {prog.loaded}/{prog.total}
          </p>
          <div className="mt-1 h-0.5 rounded-full bg-line">
            <div className="mln-bar h-full rounded-full bg-accent" style={{ transform: `scaleX(${(prog.loaded + prog.failed) / prog.total})` }} />
          </div>
        </div>
      </div>

      <Modal open={edit && !!dialog} title={step?.kind === "menu" ? (current?.name ?? "") : (whole?.name ?? "เลือกระบบสำหรับจุดนี้")} onClose={closeModal} wide={step?.kind !== "menu"}>
        {dialog}
      </Modal>

      <p className="sr-only" aria-live="polite">
        {say}
      </p>
    </div>
  );
}
