"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { SearchBox } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { BAYS, MACHINES } from "../../model-line/catalog";
import { CAT_COLOR, type PickHit } from "../../model-line/engine";
import { I_PLAY, I_X, Icon } from "../../model-line/hud";
import { areaShape, shapeAngle, shapeCentre, turnShape, type Shape } from "../../model-line/shape";
import { editPoint, isSub, EQUIPMENT, FLOW_COLORS, LIMIT, PLACES, POINT_COLOR, POINT_TYPES, setGroup, type Area, type Box, type Draft, type Flow, type ModelZone, type Owners, type PointType, type UsePoint, type ZoneMachine } from "../../model-line/zoneModel";
import { areaName, fitShape, holderOf, MIN_SIDE, NO_SHAPE, ownAreas, sizeText, subAreas, subProblem } from "./subZones";

// the four steps of a zone on the model · everything the model can do by tapping can be done from these lists too
export type Tool = { k: "draw"; sub?: boolean } | { k: "pin"; i: number | null } | { k: "flow" }; // pin i = the point being moved, null = a new one
export const STEPS = ["AREA", "MACHINES", "POINTS", "FLOW"] as const;
export type Step = (typeof STEPS)[number];
export type Sel = { i: number; focus?: boolean } | null; // selected area: index in draft.areas · focus = type its name now
type StepProps = {
  zone: ModelZone; draft: Draft; rows: ZoneMachine[]; other: string[]; owners: Owners;
  up: (fn: (d: Draft) => Draft) => void; canEdit: boolean; group: number | null;
  tool: Tool | null; setTool: (t: Tool | null) => void;
  addArea: (b: Box) => void; addSub: (b: Box) => void; canSub: boolean; canShape: boolean; sel: Sel; setSel: (v: Sel) => void; locate: (b: Box) => void;
  setArea: (i: number, p: Partial<Area>, tag?: string) => void; putShape: (i: number, s: Shape) => void; removeArea: (i: number) => void; // tag = typing goes on: one UNDO step
  addPoint: (p: { x: number; z: number }) => void; tapMachine: (id: string) => void; zoomTo: (id: string) => void; focused: string | null;
  openPin: number | null; setOpenPin: (i: number | null) => void;
  flowNo: number; pickFlow: (i: number) => void; addFlowPoint: (p: PickHit) => void; undoLast: () => void; clearUndo: () => void; square: boolean; setSquare: (v: boolean) => void; replay: () => void;
};

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const nameOf = (id: string) => PLACES.get(id)?.m.name ?? id;
const groupOpts = (z: ModelZone) => [{ value: "", label: "— ทั้ง ZONE —" }, ...z.stations.map((s) => ({ value: String(s.stationId), label: s.code }))];
const groupCode = (z: ModelZone, id: number | null) => (id === null ? null : (z.stations.find((s) => s.stationId === id)?.code ?? null));
const toId = (v: string) => (v ? Number(v) : null);
export const Label = ({ children }: { children: React.ReactNode }) => <span className="mb-1 block text-[10.5px] font-extrabold uppercase text-ink-soft">{children}</span>;

/** number typed freely, used on blur / Enter · outside lo..hi or not a number = the old value comes back */
export function Num({ label, value, lo, hi, ro, onCommit }: { label: string; value: number; lo: number; hi: number; ro: boolean; onCommit: (v: number) => void }) {
  const toast = useToast();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    setText(null);
    const v = Number(text);
    if (!text.trim() || !Number.isFinite(v) || v < lo || v > hi) return toast.show("WARNING", `${label} ต้องเป็นตัวเลข ${lo} ถึง ${hi}`, "warn");
    if (v !== value) onCommit(Math.round(v * 100) / 100);
  };
  return (
    <label className="block min-w-0">
      <Label>{label}</Label>
      <input className="field !px-2 font-mono !text-xs" inputMode="text" readOnly={ro} value={text ?? String(value)} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
    </label>
  );
}
const DelBtn = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="mlm-icon is-del" aria-label={label} title={label} onClick={onClick}>
    <Icon d={I_X} className="size-3.5" />
  </button>
);

/** edges of an area (a shape is stretched to them) and its direction · within = the area it has to stay in */
function BoxNums({ a, within, ro, canShape, onShape }: { a: Area; within?: Box; ro: boolean; canShape: boolean; onShape: (s: Shape) => void }) {
  const r1 = (v: number) => Math.round(v * 100) / 100;
  const s = areaShape(a);
  const edge = (p: Partial<Box>) => onShape(fitShape(s, { x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1, ...p }));
  return (
    <div className="mt-2 grid grid-cols-4 gap-1.5">
      <Num label="X0" value={a.x0} lo={within?.x0 ?? -200} hi={r1(a.x1 - MIN_SIDE)} ro={ro} onCommit={(v) => edge({ x0: v })} />
      <Num label="X1" value={a.x1} lo={r1(a.x0 + MIN_SIDE)} hi={within?.x1 ?? 500} ro={ro} onCommit={(v) => edge({ x1: v })} />
      <Num label="Z0" value={a.z0} lo={within?.z0 ?? -200} hi={r1(a.z1 - MIN_SIDE)} ro={ro} onCommit={(v) => edge({ z0: v })} />
      <Num label="Z1" value={a.z1} lo={r1(a.z0 + MIN_SIDE)} hi={within?.z1 ?? 500} ro={ro} onCommit={(v) => edge({ z1: v })} />
      <Num label="ANGLE °" value={shapeAngle(s)} lo={-180} hi={180} ro={ro || !canShape} onCommit={(v) => onShape(turnShape(s, v - shapeAngle(s)))} />
      {!ro && <p className="col-span-3 self-end pb-1 text-[10.5px] font-semibold text-ink-soft">{canShape ? "ลากบนโมเดลเพื่อย้าย / ปรับ · ลูกศร = 10 ซม. (Shift = 1 ม.)" : NO_SHAPE}</p>}
    </div>
  );
}

/* ---------- AREA ---------- */
/** the row just selected comes into view · only the list scrolls, never the page around it */
function useShown(open: boolean) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = open && row.current?.closest("[role=tabpanel]");
    if (!box || !row.current) return;
    const [r, b] = [row.current.getBoundingClientRect(), box.getBoundingClientRect()];
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    box.scrollBy({ top: r.top - b.top - Math.max(8, (b.height - r.height) / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [open]);
  return row;
}
type RowProps = { a: Area; i: number; areas: Area[]; canEdit: boolean; canShape: boolean; open: boolean; setArea: StepProps["setArea"]; putShape: StepProps["putShape"]; onOpen: () => void; onDelete: () => void };

function OwnRow({ a, i, areas, canEdit, canShape, open, setArea, putShape, onOpen, onDelete, zone }: RowProps & { zone: ModelZone }) {
  const row = useShown(open);
  const name = areaName(areas, i);
  return (
    <div ref={row} className={cx("mlm-card", open && "is-open")}>
      <div className="flex items-center gap-2">
        <button type="button" className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs" aria-pressed={open} title="เลือกพื้นที่นี้เพื่อปรับบนโมเดล" onClick={onOpen}>
          <b className="truncate font-extrabold">
            {name} <span className="font-semibold text-ink-soft">· {sizeText(areaShape(a))}</span>
          </b>
          {canEdit && <span className="shrink-0 text-[11px] font-extrabold text-accent">{open ? "DONE" : "EDIT"}</span>}
        </button>
        {canEdit && <DelBtn label={`ลบ ${name}`} onClick={onDelete} />}
      </div>
      <BoxNums a={a} ro={!canEdit} canShape={canShape} onShape={(s) => putShape(i, s)} />
      <div className="mt-2">
        <Label>GROUP</Label>
        {canEdit ? <Select value={String(a.stationId ?? "")} onChange={(v) => setArea(i, { stationId: toId(v) })} ariaLabel={`GROUP ของ ${name}`} options={groupOpts(zone)} /> : <b className="text-xs">{groupCode(zone, a.stationId) ?? "ทั้ง ZONE"}</b>}
      </div>
    </div>
  );
}

function SubRow({ a, i, areas, canEdit, canShape, open, focus, setArea, putShape, onOpen, onLocate, onDelete }: RowProps & { focus: boolean; onLocate: () => void }) {
  const row = useShown(open);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focus) return;
    input.current?.focus({ preventScroll: true });
    input.current?.select();
  }, [focus]);
  const bad = canEdit ? subProblem(a, areas) : null;
  return (
    <div ref={row} className={cx("mlm-card", open && "is-open")}>
      <div className="flex items-center gap-1">
        <input ref={input} className="field min-w-0 flex-1 !text-xs !font-extrabold" aria-label={`ชื่อ SUB ZONE ${a.name}`} aria-invalid={!!bad} maxLength={100} readOnly={!canEdit} value={a.name ?? ""} onChange={(e) => setArea(i, { name: e.target.value }, `name${i}`)} onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && e.currentTarget.blur()} />
        <button type="button" className="mlm-icon" aria-label={`ซูมไปที่ ${a.name}`} title="ซูมไปที่ SUB ZONE" onClick={onLocate}>
          <Icon d="M12 3v4M12 17v4M3 12h4M17 12h4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10" />
        </button>
        {canEdit && <DelBtn label={`ลบ SUB ZONE ${a.name}`} onClick={onDelete} />}
      </div>
      <button type="button" className="mt-1 flex min-h-9 w-full items-center justify-between text-left text-[11px] font-semibold text-ink-soft" aria-expanded={open} onClick={onOpen}>
        {sizeText(areaShape(a))} <span className="font-extrabold text-accent">{open ? "DONE" : canEdit ? "EDIT" : "POSITION"}</span>
      </button>
      {bad && <p role="alert" className="text-[11px] font-bold text-danger">{bad}</p>}
      {open && (
        <div className="mlm-step">
          <BoxNums a={a} within={holderOf(a, areas)} ro={!canEdit} canShape={canShape} onShape={(s) => putShape(i, s)} />
        </div>
      )}
    </div>
  );
}

function AreaStep({ zone, draft, canEdit, group, tool, setTool, addArea, addSub, canSub, canShape, sel, setSel, setArea, putShape, removeArea, locate }: StepProps) {
  const own = ownAreas(draft.areas);
  const last = own.at(-1);
  const subs = subAreas(draft.areas).length;
  const drawing = tool?.k === "draw" && !tool.sub;
  const drawingSub = tool?.k === "draw" && !!tool.sub;
  const rowOf = (a: Area, i: number): RowProps => ({ a, i, areas: draft.areas, canEdit, canShape, open: sel?.i === i, setArea, putShape, onOpen: () => setSel(sel?.i === i ? null : { i }), onDelete: () => removeArea(i) });
  // typed by hand: starts in the corner of the area, or small in the middle when that area is slanted / curved
  const typedSub = () => {
    const c = shapeCentre(areaShape(own[0]));
    addSub(own[0].shape ? { x0: c.x - 1, x1: c.x + 1, z0: c.z - 1, z1: c.z + 1 } : { x0: own[0].x0, x1: own[0].x0 + 5, z0: own[0].z0, z1: own[0].z0 + 5 });
  };
  return (
    <div className="grid gap-2">
      {canEdit && (
        <>
          <button type="button" className={cx("btn", drawing ? "bg-[#2563eb]" : "bg-accent")} aria-pressed={drawing} onClick={() => setTool(drawing ? null : { k: "draw" })}>
            {drawing ? "กำลังวาด · กดเพื่อหยุด" : "DRAW AREA"}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <Select value="" onChange={(id) => { const b = BAYS.find((x) => x.id === id); if (b) addArea(b); }} ariaLabel="ใช้ทั้งอาคาร" options={[{ value: "", label: "ใช้ทั้งอาคาร…" }, ...BAYS.map((b) => ({ value: b.id, label: b.name }))]} />
            <button type="button" className="btn-ghost !px-2 !text-xs" title="เพิ่มกรอบ 10 × 10 เมตร แล้วพิมพ์ตำแหน่งเอง" onClick={() => addArea(last ? { x0: last.x1, x1: last.x1 + 10, z0: last.z0, z1: last.z0 + 10 } : { x0: 60, x1: 70, z0: -30, z1: -20 })}>
              ＋ พิมพ์ตัวเลข
            </button>
          </div>
        </>
      )}
      {own.length === 0 && <p className="mlm-empty">ยังไม่มีพื้นที่{canEdit && " · กด DRAW AREA แล้วลากกรอบบนพื้นโรงงาน"}</p>}
      {draft.areas.map((a, i) =>
        isSub(a) || (group !== null && a.stationId !== group) ? null : (
          <OwnRow key={i} {...rowOf(a, i)} zone={zone} />
        ),
      )}
      <section aria-label="SUB ZONES" className="grid gap-2 border-t border-line/60">
        <h3 className="mlm-dep !pb-0">
          SUB ZONES <b>{subs}</b>
        </h3>
        {canEdit && (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button type="button" className={cx("btn", drawingSub ? "bg-[#2563eb]" : "bg-accent")} aria-pressed={drawingSub} disabled={!canSub || !own.length} onClick={() => setTool(drawingSub ? null : { k: "draw", sub: true })}>
              {drawingSub ? "กำลังวาด · กดเพื่อหยุด" : "＋ DRAW SUB ZONE"}
            </button>
            <button type="button" className="btn-ghost !px-2 !text-xs" disabled={!canSub || !own.length} title="เพิ่มกรอบเล็กในพื้นที่ แล้วพิมพ์ตำแหน่งเอง" onClick={typedSub}>
              ＋ พิมพ์ตัวเลข
            </button>
          </div>
        )}
        {canEdit && !canSub ? (
          <p className="mlm-note is-warn">ฐานข้อมูลยังไม่รองรับ SUB ZONE · ต้องรัน script ของ SUB ZONE ก่อนจึงจะวาดได้</p>
        ) : canEdit && !own.length ? (
          <p className="mlm-empty">วาดพื้นที่ของ ZONE ด้วย DRAW AREA ก่อน แล้วจึงแบ่ง SUB ZONE ข้างในได้</p>
        ) : (
          subs === 0 && <p className="mlm-empty">ยังไม่มี SUB ZONE{canEdit && " · เช่น RACK A, LOT POST"}</p>
        )}
        {draft.areas.map((a, i) =>
          !isSub(a) ? null : (
            <SubRow key={i} {...rowOf(a, i)} focus={sel?.i === i && !!sel.focus} onLocate={() => locate(a)} />
          ),
        )}
      </section>
    </div>
  );
}

/* ---------- MACHINES ---------- */
function MachineStep({ zone, draft, rows, other, owners, up, canEdit, group, tapMachine, zoomTo, focused }: StepProps) {
  const [key, setKey] = useState("");
  const q = useDeferredValue(key.trim().toUpperCase());
  const hit = (id: string) => !q || `${id} ${nameOf(id)} ${PLACES.get(id)?.m.cat ?? ""}`.toUpperCase().includes(q);
  const mine = rows.filter((r) => r.source !== "REMOVE" && (group === null || r.stationId === group) && hit(r.modelId)).sort((a, b) => a.modelId.localeCompare(b.modelId));
  const out = rows.filter((r) => r.source === "REMOVE" && hit(r.modelId));
  const inZone = new Set(rows.map((r) => r.modelId));
  const add = q ? MACHINES.filter((m) => m.cat !== EQUIPMENT && !inZone.has(m.id) && !other.includes(m.id) && hit(m.id)) : [];
  const row = (id: string, right: React.ReactNode, sub: React.ReactNode, cls = "", more?: React.ReactNode) => {
    const m = PLACES.get(id)?.m;
    return (
      <li key={id} className={cx("mlm-m", cls, focused === id && "is-open")}>
        <div className="flex items-center gap-2">
          <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => zoomTo(id)} disabled={!m} title="ซูมไปที่เครื่อง" aria-expanded={more ? focused === id : undefined}>
            <i className="size-2.5 shrink-0 rounded-sm" style={{ background: CAT_COLOR[m?.cat ?? ""] ?? "#a3a9b2" }} aria-hidden />
            <span className="min-w-0">
              <b className="block truncate text-xs font-extrabold">{nameOf(id)}</b>
              <span className="block truncate text-[10.5px] font-semibold text-ink-soft">{sub}</span>
            </span>
          </button>
          {canEdit && right}
        </div>
        {focused === id && more}
      </li>
    );
  };
  const addBtn = (id: string, text: string, label: string) => (
    <button type="button" className="mlm-add" aria-label={label} onClick={() => tapMachine(id)}>
      {text}
    </button>
  );
  return (
    <div className="grid gap-2">
      <SearchBox value={key} onChange={setKey} placeholder={canEdit ? "ค้นหาเครื่องเพื่อเพิ่ม / เอาออก" : "ค้นหาเครื่อง"} />
      {canEdit && <p className="text-[11px] font-semibold text-ink-soft">แตะเครื่องบนโมเดลเพื่อเพิ่ม / เอาออก{group !== null && ` · เพิ่มเข้า GROUP ${groupCode(zone, group)}`}</p>}
      {other.filter(hit).length > 0 && (
        <section aria-label="เครื่องของ ZONE อื่นในพื้นที่นี้">
          <h3 className="mlm-dep is-other">
            อยู่ใน ZONE อื่น <b>{other.filter(hit).length}</b>
          </h3>
          <ul>{other.filter(hit).map((id) => row(id, addBtn(id, "MOVE", `ย้าย ${nameOf(id)} มา ZONE นี้`), `ZONE ${owners.get(id)?.code ?? "-"}`, "is-other"))}</ul>
        </section>
      )}
      <section aria-label="เครื่องใน ZONE">
        <h3 className="mlm-dep">
          เครื่องใน ZONE <b>{mine.length}</b>
        </h3>
        {mine.length === 0 && <p className="mlm-empty">{q ? "ไม่พบเครื่องที่ค้นหาใน ZONE นี้" : "ยังไม่มีเครื่อง · วาดพื้นที่ที่ AREA หรือค้นหาเพื่อเพิ่ม"}</p>}
        <ul>
          {mine.map((r) =>
            row(
              r.modelId,
              <DelBtn label={`เอา ${nameOf(r.modelId)} ออกจาก ZONE`} onClick={() => tapMachine(r.modelId)} />,
              <>
                {groupCode(zone, r.stationId) ?? "ไม่ระบุ GROUP"}
                {r.source === "ADD" && " · กำหนดเอง"}
                {draft.moves.includes(r.modelId) && ` · ย้ายจาก ${owners.get(r.modelId)?.code ?? "-"}`}
                {!PLACES.has(r.modelId) && " · ไม่มีในโมเดลแล้ว"}
              </>,
              "",
              canEdit && zone.stations.length > 0 && (
                <div className="mt-2">
                  <Select value={String(r.stationId ?? "")} onChange={(v) => up((d) => setGroup(d, r.modelId, toId(v)))} ariaLabel={`GROUP ของ ${nameOf(r.modelId)}`} options={groupOpts(zone)} />
                </div>
              ),
            ),
          )}
        </ul>
      </section>
      {out.length > 0 && (
        <section aria-label="เครื่องที่เอาออก">
          <h3 className="mlm-dep">
            เอาออกแล้ว <b>{out.length}</b>
          </h3>
          <ul>{out.map((r) => row(r.modelId, addBtn(r.modelId, "ADD", `เพิ่ม ${nameOf(r.modelId)} กลับ`), "อยู่ในพื้นที่ แต่ไม่นับเป็นของ ZONE", "opacity-60"))}</ul>
        </section>
      )}
      {canEdit && add.length > 0 && (
        <section aria-label="เพิ่มเครื่อง">
          <h3 className="mlm-dep">
            เพิ่มเครื่อง <b>{add.length}</b>
          </h3>
          <ul>
            {add.slice(0, 30).map((m) => {
              const own = owners.get(m.id);
              return row(m.id, addBtn(m.id, own ? "MOVE" : "ADD", `${own ? "ย้าย" : "เพิ่ม"} ${m.name}`), own ? `ZONE ${own.code}` : `${m.cat} · ${m.bay}`, own ? "is-other" : "");
            })}
          </ul>
          {add.length > 30 && <p className="mlm-empty">แสดง 30 จาก {add.length} เครื่อง · พิมพ์เพิ่มเพื่อค้นหาให้แคบลง</p>}
        </section>
      )}
    </div>
  );
}

/* ---------- POINTS ---------- */
function PointStep({ zone, draft, up, canEdit, group, tool, setTool, addPoint, openPin, setOpenPin }: StepProps) {
  const set = (i: number, p: Partial<UsePoint>) => up((d) => editPoint(d, i, p));
  const moving = tool?.k === "pin" ? tool.i : undefined;
  const a = ownAreas(draft.areas)[0];
  return (
    <div className="grid gap-2">
      {canEdit && (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button type="button" className={cx("btn", moving === null ? "bg-[#2563eb]" : "bg-accent")} onClick={() => setTool(moving === null ? null : { k: "pin", i: null })}>
            {moving === null ? "แตะบนโมเดลเพื่อปักจุด…" : "ADD POINT"}
          </button>
          <button type="button" className="btn-ghost !px-3 !text-xs" title="เพิ่มจุดกลางพื้นที่ แล้วพิมพ์ตำแหน่งเอง" onClick={() => addPoint(a ? { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 } : { x: 65, z: -25 })}>
            ＋ พิมพ์ตัวเลข
          </button>
        </div>
      )}
      {draft.points.length === 0 && <p className="mlm-empty">ยังไม่มีจุดใช้งาน{canEdit && " · กด ADD POINT แล้วแตะตำแหน่งบนโมเดล"}</p>}
      {draft.points.map((p, i) => {
        if (group !== null && p.stationId !== group) return null;
        const open = openPin === i;
        return (
          <div key={i} className={cx("mlm-card", open && "is-open")}>
            <div className="flex items-center gap-2">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpenPin(open ? null : i)}>
                <i className="size-3 shrink-0 rounded-full" style={{ background: POINT_COLOR[p.type] }} aria-hidden />
                <span className="min-w-0">
                  <b className="block truncate text-xs font-extrabold">{p.name || "(ยังไม่มีชื่อ)"}</b>
                  <span className="block truncate text-[10.5px] font-semibold text-ink-soft">
                    {p.type} · {groupCode(zone, p.stationId) ?? "ทั้ง ZONE"} · {p.x.toFixed(1)}, {p.z.toFixed(1)}
                  </span>
                </span>
              </button>
              {canEdit && (
                <DelBtn
                  label={`ลบ ${p.name || "จุดนี้"}`}
                  onClick={() => {
                    setOpenPin(null);
                    setTool(null);
                    up((d) => ({ ...d, points: d.points.filter((_, k) => k !== i) }));
                  }}
                />
              )}
            </div>
            {open && canEdit && (
              <div className="mlm-step mt-2 grid gap-2">
                <label className="block">
                  <Label>NAME *</Label>
                  <input className="field" maxLength={100} value={p.name} onChange={(e) => set(i, { name: e.target.value })} />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>TYPE</Label>
                    <Select value={p.type} onChange={(v) => set(i, { type: v as PointType })} ariaLabel="TYPE" options={POINT_TYPES.map((t) => ({ value: t, label: t }))} />
                  </div>
                  <div>
                    <Label>GROUP</Label>
                    <Select value={String(p.stationId ?? "")} onChange={(v) => set(i, { stationId: toId(v) })} ariaLabel="GROUP ของจุด" options={groupOpts(zone)} />
                  </div>
                </div>
                <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  <Num label="X" value={p.x} lo={-200} hi={500} ro={false} onCommit={(v) => set(i, { x: v })} />
                  <Num label="Z" value={p.z} lo={-200} hi={500} ro={false} onCommit={(v) => set(i, { z: v })} />
                  <button type="button" className="btn-ghost !px-3 !text-xs" aria-pressed={moving === i} onClick={() => setTool(moving === i ? null : { k: "pin", i })}>
                    MOVE
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- FLOW ---------- */
const stopName = (p: Flow["points"][number]) => (p.modelId ? nameOf(p.modelId) : p.label) ?? null;

function FlowStep({ draft, rows, up, canEdit, tool, setTool, flowNo, pickFlow, addFlowPoint, undoLast, clearUndo, square, setSquare, replay }: StepProps) {
  const toast = useToast();
  const set = (i: number, p: Partial<Flow>) => up((d) => ({ ...d, flows: d.flows.map((f, k) => (k === i ? { ...f, ...p } : f)) }));
  const drawing = tool?.k === "flow";
  const addFlow = () => {
    const n = draft.flows.length;
    if (n >= LIMIT.flows) return toast.show("WARNING", `เพิ่มเส้นได้ไม่เกิน ${LIMIT.flows} เส้น`, "warn");
    up((d) => ({ ...d, flows: [...d.flows, { name: `FLOW ${n + 1}`, style: "SOLID", color: FLOW_COLORS[n % FLOW_COLORS.length], points: [] }] }));
    pickFlow(n);
    setTool({ k: "flow" });
  };
  // keyboard way: pick the next stop from a list · machines of the zone first
  const stops = useMemo(() => {
    const mine = new Set(rows.filter((r) => r.source !== "REMOVE").map((r) => r.modelId));
    return [
      ...draft.points.map((p, i) => ({ value: `p:${i}`, label: p.name, sub: p.type as string })),
      ...MACHINES.map((m) => ({ value: `m:${m.id}`, label: m.name, sub: `${m.cat}${mine.has(m.id) ? "" : ` · ${m.bay}`}`, o: mine.has(m.id) ? 0 : 1 })).sort((a, b) => a.o - b.o),
    ];
  }, [rows, draft.points]);
  const addStop = (v: string) => {
    if (v.startsWith("p:")) {
      const point = Number(v.slice(2));
      return addFlowPoint({ x: draft.points[point].x, z: draft.points[point].z, point });
    }
    const at = PLACES.get(v.slice(2));
    if (at) addFlowPoint({ x: at.x, z: at.z, machineId: v.slice(2) });
  };
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[1fr_auto] gap-2">
        {canEdit && (
          <button type="button" className="btn bg-accent" onClick={addFlow}>
            ＋ ADD FLOW
          </button>
        )}
        <button type="button" className="btn-ghost !px-3" disabled={!draft.flows.some((f) => f.points.length > 1)} onClick={replay} title="เล่นเส้นวิ่งตามทางอีกครั้ง">
          <Icon d={I_PLAY} /> REPLAY
        </button>
      </div>
      <p className="text-[11px] font-semibold text-ink-soft">SOLID = งานหลัก · DASH = ทางเสริม / ส่งกลับ / KANBAN</p>
      {draft.flows.length === 0 && <p className="mlm-empty">ยังไม่มีเส้น FLOW{canEdit && " · กด ADD FLOW แล้วแตะเครื่องตามลำดับงาน"}</p>}
      {draft.flows.map((f, i) => {
        const open = flowNo === i;
        return (
          <div key={i} className={cx("mlm-card", open && "is-open")}>
            <div className="flex items-center gap-2">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open} onClick={() => pickFlow(open ? -1 : i)}>
                <i className={cx("mlm-line", f.style === "DASH" && "is-dash")} style={{ ["--c" as string]: f.color }} aria-hidden />
                <span className="min-w-0">
                  <b className="block truncate text-xs font-extrabold">{f.name || "(ยังไม่มีชื่อ)"}</b>
                  <span className="block truncate text-[10.5px] font-semibold text-ink-soft">
                    {f.style} · {f.points.filter((p) => stopName(p)).length} จุดงาน · {f.points.length} จุด
                  </span>
                </span>
              </button>
              {canEdit && (
                <DelBtn
                  label={`ลบเส้น ${f.name}`}
                  onClick={() => {
                    pickFlow(-1);
                    up((d) => ({ ...d, flows: d.flows.filter((_, k) => k !== i) }));
                  }}
                />
              )}
            </div>
            {open && (
              <div className="mlm-step mt-2 grid gap-2">
                {canEdit && (
                  <>
                    <label className="block">
                      <Label>NAME *</Label>
                      <input className="field" maxLength={100} value={f.name} onChange={(e) => set(i, { name: e.target.value })} />
                    </label>
                    <div className="mlm-seg" role="radiogroup" aria-label="LINE STYLE" style={{ ["--n" as string]: f.style === "DASH" ? 1 : 0, ["--c" as string]: 2 }}>
                      <span aria-hidden />
                      {(["SOLID", "DASH"] as const).map((s) => (
                        <button key={s} type="button" role="radio" aria-checked={f.style === s} className={f.style === s ? "is-on" : ""} onClick={() => set(i, { style: s })}>
                          {s}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="COLOR">
                      {FLOW_COLORS.map((c) => (
                        <button key={c} type="button" role="radio" aria-checked={f.color === c} aria-label={c} className={cx("mlm-color", f.color === c && "is-on")} style={{ ["--c" as string]: c }} onClick={() => set(i, { color: c })} />
                      ))}
                    </div>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <button type="button" className={cx("btn", drawing ? "bg-[#2563eb]" : "bg-accent")} aria-pressed={drawing} onClick={() => setTool(drawing ? null : { k: "flow" })}>
                        {drawing ? "กำลังวาด · กดเพื่อหยุด" : "DRAW ON MODEL"}
                      </button>
                      <button type="button" className="btn-ghost !px-3" disabled={!f.points.length} onClick={undoLast}>
                        UNDO
                      </button>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={square} onChange={(e) => setSquare(e.target.checked)} />
                      ดูดมุมให้ตั้งฉากตามทางเดิน
                    </label>
                    <ComboBox value="" onChange={(v) => v && addStop(v)} options={stops} ariaLabel="เพิ่มจุดถัดไปจากรายชื่อ" placeholder="หรือเลือกเครื่อง / จุดถัดไปจากรายชื่อ" />
                  </>
                )}
                {f.points.length === 0 ? (
                  <p className="mlm-empty">ยังไม่มีจุดในเส้นนี้</p>
                ) : (
                  <ol className="mlm-stops" aria-label={`ลำดับของ ${f.name}`}>
                    {f.points.map((p, k) => {
                      const n = stopName(p);
                      return (
                        <li key={k} className={n ? "" : "is-turn"}>
                          <span className="min-w-0 flex-1 truncate">{n ?? `ทางเดิน ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`}</span>
                          {p.modelId && !PLACES.has(p.modelId) && <em>ไม่มีในโมเดลแล้ว</em>}
                          {canEdit && <DelBtn label={`เอาจุดที่ ${k + 1} ออก`} onClick={() => {
                            clearUndo(); // the saved lengths no longer match
                            set(i, { points: f.points.filter((_, j) => j !== k) });
                          }} />}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function StepBody({ step, ...p }: StepProps & { step: Step }) {
  return step === "AREA" ? <AreaStep {...p} /> : step === "MACHINES" ? <MachineStep {...p} /> : step === "POINTS" ? <PointStep {...p} /> : <FlowStep {...p} />;
}
