"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "@/components/dropdowns/Select";
import { SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { api, ApiError } from "@/lib/api";
import { CAT_COLOR, type Engine } from "../../model-line/engine";
import { Icon } from "../../model-line/hud";
import { addItem, centreOf, editItem, EQUIP_TOOLS, itemOf, layoutDiff, layoutMachines, MACHINE_TOOLS, MAX_ADDED, placeItem, rebase, removeItem, resetItem, SITE, type Item, type LayoutRes, type Tool } from "../../model-line/plantLayout";
import { PLACES } from "../../model-line/zoneModel";
import { Num } from "./steps";

// 🏭 LAYOUT view: move / turn / add / remove machines and equipment on the plant. Everything is a draft until SAVE, then every page follows.
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const URL = "/master/model-items";
const ROWS = 60; // machine models listed at once, the search finds the rest
const I_TURN_L = "M4 9h11a5 5 0 0 1 0 10h-4M8 5 4 9l4 4";
const I_TURN_R = "M20 9H9a5 5 0 0 0 0 10h4M16 5l4 4-4 4";
const I_COPY = "M9 9h11v11H9zM5 15H4V4h11v1";
const I_DEL = "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5";
const I_TOOL: Record<string, string> = {
  "EQ_RollerRack1.glb": "M4 20V5h16v15M4 15h16M7 12v3M12 12v3M17 12v3",
  "EQ_RollerRack2.glb": "M4 20V4h16v16M4 10h16M4 16h16M8 8v2M16 8v2M8 14v2M16 14v2",
  "EQ_Shelf2.glb": "M5 20V4M19 20V4M5 9h14M5 16h14",
  "EQ_Fence2m.glb": "M4 20V5M20 20V5M4 8h16M4 17h16M8 8v9M12 8v9M16 8v9",
  "EQ_Column.glb": "M7 4h10M7 20h10M12 4v16",
  "EQ_Office.glb": "M4 20V5h16v15zM4 11h9v9M16 14v.01",
};

export type LayoutEdit = ReturnType<typeof useLayoutEdit>;
/** call it after the effect that creates the engine */
export function useLayoutEdit(engRef: React.RefObject<Engine | null>, tryN: number, on: boolean, layout: LayoutRes | null, patchLayout: (l: LayoutRes) => void) {
  const toast = useToast();
  const dlg = useDialogs();
  const saved = useMemo(() => layout?.items ?? [], [layout]);
  const [draft, setDraft] = useState<Item[] | null>(null); // null = nothing changed: follows the server
  const [base, setBase] = useState<Item[]>([]); // saved rows the draft started from
  const [hist, setHist] = useState<(Item[] | null)[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const items = draft ?? saved;
  const diff = useMemo(() => (draft ? layoutDiff(base, draft) : { items: [], removed: [] }), [base, draft]);
  const count = diff.items.length + diff.removed.length;
  const dirty = count > 0;
  const canEdit = !!layout?.ready && layout.canEdit;
  const stale = useMemo(() => dirty && JSON.stringify(base) !== JSON.stringify(saved), [dirty, base, saved]);
  const next = useRef<string | null>(null); // item to select once the engine has it

  const change = (list: Item[]) => {
    if (busy || !canEdit || list === items) return;
    if (!draft) setBase(saved);
    setHist([...hist.slice(-49), draft]);
    setDraft(list);
  };
  const undo = () => {
    setDraft(hist.at(-1) ?? null);
    setHist(hist.slice(0, -1));
  };
  const discard = () => {
    setDraft(null);
    setHist([]);
  };
  const add = (file: string, at?: { x: number; z: number; rotY: number }) => {
    if (items.filter((i) => i.fileName).length >= MAX_ADDED) return toast.show("WARNING", `เพิ่มอุปกรณ์ได้ไม่เกิน ${MAX_ADDED} ชิ้น`, "warn");
    const c = at ?? { ...(engRef.current?.viewCentre() ?? { x: 60, z: -30 }), rotY: 0 };
    const r = addItem(items, file, Math.round(c.x * 10) / 10, Math.round(c.z * 10) / 10, c.rotY);
    next.current = r.id;
    change(r.items);
  };
  const it = sel ? itemOf(items, sel) : undefined;
  const turn = (d: number) => it && change(placeItem(items, it.modelId, { rotY: it.rotY + d }));
  const file = it && (it.fileName ?? PLACES.get(it.modelId)?.m.file); // a copy of a catalog machine is an added item of the same model
  const copy = () => {
    const c = it && centreOf(it);
    if (it && c && file) add(file, { x: c.x + 2 * c.hw + 0.3, z: c.z, rotY: it.rotY });
  };
  const remove = () => it && change(removeItem(items, it.modelId));

  const latest = useRef({ items, change });
  useEffect(() => {
    latest.current = { items, change };
  });
  useEffect(() => {
    const eng = engRef.current;
    if (!eng) return;
    const off = [eng.on("select", (s) => setSel(s?.id ?? null)), eng.on("move", (id, x, z) => latest.current.change(placeItem(latest.current.items, id, { x, z })))];
    return () => {
      off.forEach((f) => f());
      setSel(null);
    };
  }, [engRef, tryN]);
  const shown = on ? items : saved; // the zones are always worked out on the saved plant
  useEffect(() => {
    if (layout) engRef.current?.setMachines(layoutMachines(shown));
    if (next.current) engRef.current?.select(next.current);
    next.current = null;
  }, [engRef, layout, shown, tryN]);
  useEffect(() => {
    engRef.current?.setEdit(on && canEdit && !busy);
  }, [engRef, on, canEdit, busy, tryN]);

  async function save() {
    if (!dirty || busy) return;
    const gone = diff.removed.filter((r) => base.find((b) => b.modelId === r.modelId)?.fileName).length + diff.items.filter((i) => i.hidden).length;
    if (gone && !(await dlg.confirm({ title: "SAVE LAYOUT", message: `มีการนำออกจากผัง ${gone} รายการ ทุกหน้าที่ใช้ MODEL LINE จะเปลี่ยนตาม ต้องการบันทึกใช่หรือไม่`, ok: "SAVE", danger: true }))) return;
    setBusy(true);
    try {
      patchLayout(await api<LayoutRes>(URL, { method: "PUT", body: diff }));
      discard();
      toast.show("SAVED", `บันทึกผังโรงงานแล้ว ${count} รายการ`, "ok");
    } catch (e) {
      const msg = (e as Error).message;
      if (e instanceof ApiError && e.status === 409) {
        const l = await api<LayoutRes>(URL).catch(() => null);
        if (l && draft) {
          patchLayout(l);
          setBase(l.items);
          setDraft(rebase(base, draft, l.items));
          setHist([]);
        }
        toast.show("DATA CHANGED", `${msg} · ${l ? "โหลดผังล่าสุดให้แล้ว งานที่แก้ยังอยู่ ตรวจดูแล้วกด SAVE อีกครั้ง" : "งานที่แก้ยังอยู่ กรุณาลองบันทึกอีกครั้ง"}`, "warn");
      }
      else toast.show("ERROR", msg, "error");
    } finally {
      setBusy(false);
    }
  }
  return { items, saved, base, draft, diff, count, dirty, canEdit, ready: !!layout?.ready, loaded: !!layout, stale, busy, sel, it, hist, change, undo, discard, add, turn, copy, remove, save };
}

const titleOf = (i: Item) => i.name ?? i.modelId;
/** quick tools of the selected machine, over the plant */
export function LayoutBar({ e, phone, onDone }: { e: LayoutEdit; phone: boolean; onDone: () => void }) {
  if (!e.it || !e.canEdit) return null;
  const b = (label: string, d: string, fn: () => void) => (
    <button type="button" className="!px-2.5" aria-label={label} title={label} disabled={e.busy} onClick={fn}>
      <Icon d={d} />
    </button>
  );
  return (
    <div className="mlm-tool pointer-events-auto" role="toolbar" aria-label={`จัดวาง ${titleOf(e.it)}`}>
      <span className="min-w-0 flex-1 truncate" title="ลากเครื่องที่เลือกเพื่อย้าย">
        {titleOf(e.it)}
        {!phone && <span className="font-semibold opacity-70"> · ลากเพื่อย้าย</span>}
      </span>
      {b("หมุนซ้าย 90°", I_TURN_L, () => e.turn(90))}
      {b("หมุนขวา 90°", I_TURN_R, () => e.turn(-90))}
      {b("ทำซ้ำ", I_COPY, e.copy)}
      {b("เอาออกจากผัง", I_DEL, e.remove)}
      <button type="button" className="is-main" onClick={onDone}>
        DONE
      </button>
    </div>
  );
}

export function LayoutPanel({ e, engRef, tablet, onPlaced }: { e: LayoutEdit; engRef: React.RefObject<Engine | null>; tablet: boolean; onPlaced: () => void }) {
  const dlg = useDialogs();
  const [kind, setKind] = useState<"EQUIPMENT" | "MACHINES" | "CHANGES">("EQUIPMENT");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [name, setName] = useState<{ id: string; v: string } | null>(null);
  const tools = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/);
    return MACHINE_TOOLS.filter((t) => (!cat || t.cat === cat) && words.every((w) => `${t.model} ${t.name} ${t.cat}`.toLowerCase().includes(w))).sort((a, b) => a.cat.localeCompare(b.cat) || a.model.localeCompare(b.model));
  }, [q, cat]);
  const cats = useMemo(() => [...new Set(MACHINE_TOOLS.map((t) => t.cat))].sort(), []);
  const unsaved = new Set(e.diff.items.map((i) => i.modelId));
  const { it } = e;
  const c = it && centreOf(it);
  const ro = !e.canEdit || e.busy;

  const place = (file: string) => {
    e.add(file);
    onPlaced();
  };
  const tile = (t: Tool, i: number) => (
    <button key={t.file} type="button" className="mlm-zone" disabled={ro} style={{ ["--c" as string]: CAT_COLOR[t.cat] ?? "#8d8468", ["--i" as string]: Math.min(i, 8) }} onClick={() => place(t.file)} title="แตะเพื่อวางกลางจอ แล้วลากไปยังตำแหน่งที่ต้องการ">
      {I_TOOL[t.file] ? (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-accent">
          <Icon d={I_TOOL[t.file]} className="size-5" />
        </span>
      ) : (
        <i aria-hidden />
      )}
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[12.5px] font-extrabold">{t.th ? t.name : t.model}</b>
        <span className="block truncate text-[11px] font-semibold text-ink-soft">{t.th ?? `${t.cat} · แบบเดียวกับ ${t.name}`}</span>
      </span>
      <span className="shrink-0 text-right font-mono text-[10.5px] font-bold text-ink-soft">
        {t.w.toFixed(1)} × {t.d.toFixed(1)} ม.
      </span>
      <b className="text-accent" aria-hidden>
        ＋
      </b>
    </button>
  );
  const KINDS = ["EQUIPMENT", "MACHINES", "CHANGES"] as const;

  return (
    <>
      <header className="p-3 pb-2">
        <h2 className="text-[15px] font-extrabold">LAYOUT</h2>
        <p className="text-[11px] font-semibold text-ink-soft">แตะเครื่องเพื่อเลือก แล้วลากเพื่อย้าย · บันทึกแล้วทุกหน้าเปลี่ยนตาม</p>
      </header>
      <div className="grid gap-2 px-3 pb-2">
        {e.loaded && !e.ready && (
          <p role="alert" className="mlm-note is-warn">
            ยังไม่ได้รัน script 174 (174_Model_Items.sql) จึงยังแก้ผังไม่ได้
          </p>
        )}
        {!e.loaded && <p className="mlm-note">กำลังโหลดผังโรงงาน หรือ API ยังไม่รองรับ</p>}
        {e.ready && !e.canEdit && <p className="mlm-note">ดูได้อย่างเดียว (ไม่มีสิทธิ์แก้ไข MODEL LINE)</p>}
        {e.stale && <p role="alert" className="mlm-note is-warn">มีคนบันทึกผังระหว่างที่คุณแก้อยู่ · บันทึกต่อได้ ถ้าแก้เครื่องเดียวกันระบบจะแจ้งก่อน</p>}
        {it && c ? (
          <div className="mlm-card is-open" key={it.modelId}>
            {it.fileName ? (
              <input
                className="field !px-2 !text-xs font-extrabold"
                aria-label="NAME"
                maxLength={100}
                readOnly={ro}
                value={name?.id === it.modelId ? name.v : (it.name ?? "")}
                onChange={(ev) => setName({ id: it.modelId, v: ev.target.value })}
                onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
                onBlur={() => {
                  if (name?.id === it.modelId && name.v.trim() && name.v.trim() !== it.name) e.change(editItem(e.items, it.modelId, { name: name.v.trim() }));
                  setName(null);
                }}
              />
            ) : (
              <b className="block truncate font-mono text-[13px] font-extrabold">{it.modelId}</b>
            )}
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              <Num label="X (ม.)" value={c.x} lo={SITE.x0} hi={SITE.x1} ro={ro} onCommit={(x) => e.change(placeItem(e.items, it.modelId, { x }))} />
              <Num label="Z (ม.)" value={c.z} lo={SITE.z0} hi={SITE.z1} ro={ro} onCommit={(z) => e.change(placeItem(e.items, it.modelId, { z }))} />
              <Num label="หมุน (°)" value={it.rotY} lo={-360} hi={360} ro={ro} onCommit={(rotY) => e.change(placeItem(e.items, it.modelId, { rotY }))} />
            </div>
          </div>
        ) : (
          e.canEdit && <p className="mlm-empty !py-2">ยังไม่ได้เลือกเครื่อง</p>
        )}
        <div className="mlm-seg is-steps" role="tablist" aria-label="รายการ" style={{ ["--n" as string]: KINDS.indexOf(kind), ["--c" as string]: 3 }}>
          <span aria-hidden />
          {KINDS.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
              {k} <b>{k === "EQUIPMENT" ? EQUIP_TOOLS.length : k === "MACHINES" ? MACHINE_TOOLS.length : e.items.length}</b>
            </button>
          ))}
        </div>
        {kind === "MACHINES" && (
          <div className="grid grid-cols-[minmax(0,1fr)_130px] gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหารุ่นเครื่อง" />
            <Select value={cat} onChange={setCat} ariaLabel="CATEGORY" options={[{ value: "", label: "ALL" }, ...cats.map((x) => ({ value: x, label: x }))]} />
          </div>
        )}
      </div>
      <div key={kind} role="tabpanel" aria-label={kind} className="mlm-step min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {kind === "EQUIPMENT" && EQUIP_TOOLS.map(tile)}
        {kind === "MACHINES" && (
          <>
            {tools.slice(0, ROWS).map(tile)}
            {tools.length === 0 && <p className="mlm-empty">ไม่พบรุ่นเครื่องที่ค้นหา</p>}
            {tools.length > ROWS && <p className="mlm-empty">แสดง {ROWS} จาก {tools.length} รุ่น · พิมพ์ค้นหาเพื่อดูเพิ่ม</p>}
          </>
        )}
        {kind === "CHANGES" &&
          (e.items.length === 0 ? (
            <p className="mlm-empty">ยังไม่มีเครื่องที่ย้าย เพิ่ม หรือเอาออก</p>
          ) : (
            e.items.map((i) => (
              <div key={i.modelId} className="mlm-m flex items-center gap-2">
                <button type="button" className="min-w-0 flex-1 text-left" disabled={i.hidden} onClick={() => engRef.current?.focusMachine(i.modelId)}>
                  <b className="block truncate text-xs font-extrabold">{titleOf(i)}</b>
                  <span className={cx("text-[10.5px] font-bold", i.hidden ? "text-danger" : "text-ink-soft")}>
                    {i.hidden ? "เอาออกจากผัง" : i.fileName ? "เพิ่มใหม่" : "ย้ายตำแหน่ง"}
                    {unsaved.has(i.modelId) && " · ยังไม่บันทึก"}
                  </span>
                </button>
                {!ro && (
                  <button type="button" className="mlm-add" onClick={() => e.change(i.fileName ? removeItem(e.items, i.modelId) : resetItem(e.items, i.modelId))}>
                    {i.fileName ? "ลบ" : "กลับที่เดิม"}
                  </button>
                )}
              </div>
            ))
          ))}
      </div>
      {e.canEdit && (
        <footer className="flex items-center gap-2 border-t border-line/60 p-3 pr-[68px]">
          <span className={tablet ? "flex-1 text-[0px]" : "min-w-0 flex-1 truncate text-[11px] font-bold text-ink-soft"} aria-live="polite">
            {e.dirty ? `แก้ ${e.count}` : ""}
          </span>
          <button type="button" className="btn-ghost !px-3" disabled={!e.hist.length || e.busy} onClick={e.undo}>
            UNDO
          </button>
          <button
            type="button"
            className="btn-ghost !px-3"
            disabled={!e.draft || e.busy}
            onClick={async () => (!e.dirty || (await dlg.confirm({ title: "UNSAVED CHANGES", message: `ต้องการทิ้งการแก้ไขผัง ${e.count} รายการใช่หรือไม่`, ok: "DISCARD", danger: true }))) && e.discard()}
          >
            CANCEL
          </button>
          <button type="button" className="btn bg-success !px-4" disabled={!e.dirty || e.busy} onClick={() => void e.save()}>
            {e.busy ? "…" : "SAVE"}
          </button>
        </footer>
      )}
    </>
  );
}
