"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { useDialogs } from "@/components/modals/Dialogs";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { RowAction, RowActions } from "@/components/button-action/RowAction";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { useCollapsed } from "@/components/tables/GroupRow";
import { FlowDiagram, type FlowColumn } from "@/components/flow/FlowDiagram";
import { api } from "@/lib/api";
import { stamp } from "@/lib/format";
import { useLive } from "@/lib/live";
import { useDebounced } from "@/lib/useDebounced";
import "./zones.css";

// 🏭 MASTER DATA › PRODUCT CONTROL › ZONE & WORKSTATION INFORMATION (script 74)
//   Production Zone -> Workstations (positions in the zone · optional machine · operators per station) · Line-side Store = end point of the zone
//   form on top: register ZONE / WORKSTATION / LINE-SIDE STORE · table: each zone with its workstations under it · PREVIEW = zone flow diagram
//   zone / store codes are fixed after register (Kanban flows keep the zone code), workstation code can be edited · rights = MASTER DATA (server checks again)
type Audit = { createdBy: string | null; createdDate: string; updatedBy: string | null; updatedDate: string };
type Zone = Audit & { id: number; code: string; name: string | null; division: string | null; sortNo: number | null; storeId: number | null; storeCode: string | null; storeName: string | null; status: string; stations: number; operators: number };
type Station = Audit & { id: number; zoneId: number; zone: string; code: string; name: string | null; machine: string | null; machineName: string | null; operators: number; status: string; storeId: number | null; storeCode: string | null; finalId: number | null; finalCode: string | null };
// LINE-SIDE STORE -> FINAL -> STORE FG (script 102): one table, StoreType + "next" link · STORE FG = end
type StoreType = "LINESIDE" | "FINAL" | "FG";
type Store = Audit & { id: number; code: string; name: string | null; status: string; zones: number; type: StoreType; nextId: number | null; nextCode: string | null; nextName: string | null; usedBy: number };
type Data = { can: { add: boolean; edit: boolean; delete: boolean }; zones: Zone[]; stations: Station[]; stores: Store[]; machines: { code: string; name: string | null; type: string; zone: string | null }[]; storeFg?: { code: string; name: string | null } | null };
type Kind = "ZONE" | "WORKSTATION" | "LINE-SIDE STORE" | "FINAL" | "STORE FG";
type Form = { code: string; name: string; division: string; storeId: string; zoneId: string; machine: string; operators: string; status: string; nextId: string; stStoreId: string; stFinalId: string };
// STORE FG is not registered here: there is only one, the STORE-FG stock (นนท์ 2026-11-30) = end of every flow after FINAL
const KINDS: Kind[] = ["ZONE", "WORKSTATION", "LINE-SIDE STORE", "FINAL"];
type Fg = { code: string; name: string | null } | null;
const EMPTY: Form = { code: "", name: "", division: "", storeId: "", zoneId: "", machine: "", operators: "1", status: "ACTIVE", nextId: "", stStoreId: "", stFinalId: "" };
const TABS = ["ALL", "ACTIVE", "INACTIVE"] as const;
const PATH: Record<Kind, string> = { ZONE: "zones", WORKSTATION: "stations", "LINE-SIDE STORE": "stores", FINAL: "stores", "STORE FG": "stores" };
const STORE_TYPE: Partial<Record<Kind, StoreType>> = { "LINE-SIDE STORE": "LINESIDE", FINAL: "FINAL", "STORE FG": "FG" };
const TYPE_KIND: Record<StoreType, Kind> = { LINESIDE: "LINE-SIDE STORE", FINAL: "FINAL", FG: "STORE FG" };
const NEXT_TYPE: Partial<Record<StoreType, StoreType>> = { LINESIDE: "FINAL" };
const TYPE_CHIP: Record<StoreType, string> = { LINESIDE: "bg-[#15803d]", FINAL: "bg-[#d97706]", FG: "bg-[#4f46e5]" };
const n0 = (v: number) => v.toLocaleString();
// zones = units of PRODUCTION PLAN > WORKLOAD (script 82), grouped by their แผนก · no แผนก = OTHER
const divOf = (z: Zone) => z.division?.trim() || "OTHER";

/** zone flow: Kanban Post -> zone -> workstations (parallel, fan-out) -> line-side store (fan-in) -> FINAL -> STORE FG */
function zoneColumns(z: Zone, stations: Station[], stores: Store[], fg: Fg): FlowColumn[] {
  const st = stations.filter((s) => s.zoneId === z.id && s.status === "ACTIVE");
  const byId = (id: number | null | undefined) => (id ? stores.find((s) => s.id === id) : undefined);
  const uniq = (a: (Store | undefined)[]) => [...new Map(a.filter((s): s is Store => !!s).map((s) => [s.id, s])).values()];
  // line-side stores of the stations (fallback: the zone's own) -> finals of the stations (fallback: the line-side store's next) -> next of those finals
  const lss = uniq(st.map((s) => byId(s.storeId)));
  const lsFromSt = lss.length > 0;
  if (!lsFromSt) lss.push(...uniq([byId(z.storeId)]));
  const fins = uniq(st.map((s) => byId(s.finalId)));
  const finFromSt = fins.length > 0;
  if (!finFromSt) fins.push(...uniq(lss.map((l) => byId(l.nextId))));
  // lines only where a flow is set (นนท์ 2026-11-30): station -> its own LINE-SIDE STORE, store -> the FINAL(s) of its stations
  //   (no station picks a store yet = the zone's store takes every station, as before)
  const stTo = (s: Station) => (lsFromSt ? (s.storeId ? [`s${s.storeId}`] : []) : undefined);
  const lsTo = (l: Store) =>
    finFromSt ? (lsFromSt ? [...new Set(st.filter((x) => x.storeId === l.id && x.finalId).map((x) => `f${x.finalId}`))] : undefined) : l.nextId ? [`f${l.nextId}`] : [];
  const nodeOf = (list: Store[], id: string, color: string, icon: string, empty: { sub: string }, to?: (s: Store) => string[] | undefined) =>
    list.length ? list.map((s) => ({ id: `${id}${s.id}`, title: s.code, sub: s.name ?? undefined, color, icon, to: to?.(s) })) : [{ id, title: "ยังไม่กำหนด", sub: empty.sub, color: "#94a3b8", icon, muted: true }];
  return [
    { key: "k", label: "KANBAN POST", sub: "จุดรับ Kanban", nodes: [{ id: "k", title: "KANBAN", sub: `ZONE ${z.code}`, color: "#7c3aed", icon: "📦" }] },
    { key: "z", label: "ZONE", sub: "โซนผลิต", nodes: [{ id: "z", title: `ZONE ${z.code}`, sub: z.name ?? undefined, meta: `${st.length} สถานีงาน · 👤 ${z.operators}`, color: "#0891b2", icon: "🏭" }] },
    {
      key: "w",
      label: "WORKSTATIONS",
      sub: "สถานีงาน",
      nodes: st.length
        ? st.map((s) => ({ id: `w${s.id}`, title: s.code, sub: s.name ?? s.machine ?? undefined, meta: [s.machine, `👤 ${s.operators} คน`].filter(Boolean).join(" · "), color: "#2563eb", icon: "🧑‍🔧", to: stTo(s) }))
        : [{ id: "w0", title: "ยังไม่มีสถานีงาน", sub: "เพิ่ม WORKSTATION ของโซนนี้", color: "#94a3b8", icon: "⚠", muted: true }],
    },
    {
      key: "s",
      label: "LINE-SIDE STORE",
      sub: "สโตร์ข้างไลน์",
      nodes: nodeOf(lss, "s", "#15803d", "🏬", { sub: "เลือกได้ที่ EDIT WORKSTATION / ZONE" }, lsTo),
    },
    {
      key: "f",
      label: "FINAL",
      sub: "ขั้นตอนสุดท้าย",
      nodes: nodeOf(fins, "f", "#d97706", "🏁", { sub: lss.length ? "เลือกได้ที่ EDIT WORKSTATION" : "กำหนด LINE-SIDE STORE ก่อน" }),
    },
    {
      key: "g",
      label: "STORE FG",
      sub: "คลังสินค้าสำเร็จรูป",
      nodes: [fg ? { id: "g", title: fg.code, sub: fg.name ?? undefined, color: "#4f46e5", icon: "📦" } : { id: "g", title: "STORE-FG", sub: "ไม่พบคลัง STORE-FG", color: "#94a3b8", icon: "📦", muted: true }],
    },
  ];
}

export function ZonePage() {
  const toast = useToast();
  const dlg = useDialogs();
  const [data, setData] = useState<Data | null>(null);
  const [kind, setKind] = useState<Kind>("ZONE");
  const [mode, setMode] = useState<"add" | "edit" | "view">("add");
  const [editId, setEditId] = useState<number | null>(null);
  const [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const q = useDebounced(key, 200);
  const [tab, setTab] = useState<(typeof TABS)[number]>("ALL");
  const [dept, setDept] = useState("ALL");
  const [collapsed, toggle] = useCollapsed();
  const [preview, setPreview] = useState<number | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Form>) => setF((o) => ({ ...o, ...p }));

  const load = useCallback(
    async (quiet = false) => {
      try {
        setData(await api<Data>("/master/zones"));
      } catch (e) {
        if (quiet) return;
        toast.show("ERROR", "โหลด ZONE & WORKSTATION ไม่สำเร็จ\n" + (e as Error).message, "error");
        setData((d) => d ?? { can: { add: false, edit: false, delete: false }, zones: [], stations: [], stores: [], machines: [] });
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["master"], () => load(true));

  const can = data?.can ?? { add: false, edit: false, delete: false };
  const zones = useMemo(() => data?.zones ?? [], [data]);
  const stations = useMemo(() => data?.stations ?? [], [data]);
  const stores = useMemo(() => data?.stores ?? [], [data]);
  const ro = mode === "view";

  // table: zones (search hits the zone or one of its stations) · status tab filters both
  const groups = useMemo(() => {
    const t = q.trim().toUpperCase();
    const hit = (...v: (string | null)[]) => !t || v.some((x) => (x ?? "").toUpperCase().includes(t));
    const okTab = (s: string) => tab === "ALL" || s === tab;
    return zones
      .filter((z) => dept === "ALL" || divOf(z) === dept)
      .map((z) => {
        const all = stations.filter((s) => s.zoneId === z.id && okTab(s.status));
        const zoneHit = hit(z.code, z.name, z.storeCode, z.storeName);
        const items = zoneHit ? all : all.filter((s) => hit(s.code, s.name, s.machine, s.machineName));
        return { z, items, show: (okTab(z.status) || items.length > 0) && (zoneHit || items.length > 0) };
      })
      .filter((g) => g.show);
  }, [zones, stations, q, tab, dept]);
  // table sections: one per แผนก in the server order (Workload order), OTHER last
  const sections = useMemo(() => {
    const m = new Map<string, typeof groups>();
    for (const g of groups) {
      const d = divOf(g.z);
      if (!m.has(d)) m.set(d, []);
      m.get(d)!.push(g);
    }
    return [...m].sort(([a], [b]) => Number(a === "OTHER") - Number(b === "OTHER"));
  }, [groups]);
  const deptOpts = useMemo(() => {
    const c = new Map<string, number>();
    zones.forEach((z) => c.set(divOf(z), (c.get(divOf(z)) ?? 0) + 1));
    return [{ value: "ALL", label: `ALL แผนก (${n0(zones.length)})` }, ...[...c].map(([d, n]) => ({ value: d, label: `${d} (${n0(n)})` }))];
  }, [zones]);
  const divisions = useMemo(() => [...new Set(zones.map((z) => z.division?.trim()).filter(Boolean))] as string[], [zones]);
  const counts = { ALL: zones.length, ACTIVE: zones.filter((z) => z.status === "ACTIVE").length, INACTIVE: zones.filter((z) => z.status === "INACTIVE").length };

  const zoneOpts = useMemo(() => zones.filter((z) => z.status === "ACTIVE" || String(z.id) === f.zoneId).map((z) => ({ value: String(z.id), label: z.code, sub: z.name ?? undefined })), [zones, f.zoneId]);
  const storeOptsOf = (type: StoreType, cur: string) => [{ value: "", label: "— ไม่ระบุ —" }, ...stores.filter((s) => (s.type ?? "LINESIDE") === type && (s.status === "ACTIVE" || String(s.id) === cur)).map((s) => ({ value: String(s.id), label: s.name ? `${s.code} · ${s.name}` : s.code }))];
  const storeOpts = useMemo(() => storeOptsOf("LINESIDE", f.storeId), [stores, f.storeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const stStoreOpts = useMemo(() => storeOptsOf("LINESIDE", f.stStoreId), [stores, f.stStoreId]); // eslint-disable-line react-hooks/exhaustive-deps
  const stFinalOpts = useMemo(() => storeOptsOf("FINAL", f.stFinalId), [stores, f.stFinalId]); // eslint-disable-line react-hooks/exhaustive-deps
  // LINE-SIDE STORE picks a FINAL · FINAL always goes to the one STORE-FG stock
  const nextType = NEXT_TYPE[STORE_TYPE[kind] ?? "FG"];
  const nextOpts = useMemo(
    () => [{ value: "", label: "— ไม่ระบุ —" }, ...stores.filter((s) => s.type === nextType && (s.status === "ACTIVE" || String(s.id) === f.nextId)).map((s) => ({ value: String(s.id), label: s.name ? `${s.code} · ${s.name}` : s.code }))],
    [stores, nextType, f.nextId],
  );
  // machines of the picked zone first, then the rest
  const machineOpts = useMemo(() => {
    const zc = zones.find((z) => String(z.id) === f.zoneId)?.code;
    return [...(data?.machines ?? [])]
      .sort((a, b) => Number(b.zone === zc) - Number(a.zone === zc) || a.code.localeCompare(b.code))
      .map((m) => ({ value: m.code, label: m.code, sub: [m.name, m.type, m.zone ? `ZONE ${m.zone}` : null].filter(Boolean).join(" · ") }));
  }, [data, zones, f.zoneId]);

  function reset(k: Kind = kind) {
    setKind(k);
    setMode("add");
    setEditId(null);
    setF(EMPTY);
  }
  const focusForm = () => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  function openZone(z: Zone, m: "edit" | "view") {
    setKind("ZONE");
    setMode(m);
    setEditId(z.id);
    setF({ ...EMPTY, code: z.code, name: z.name ?? "", division: z.division ?? "", storeId: z.storeId ? String(z.storeId) : "", status: z.status });
    focusForm();
  }
  function openStation(s: Station, m: "edit" | "view") {
    setKind("WORKSTATION");
    setMode(m);
    setEditId(s.id);
    setF({ ...EMPTY, code: s.code, name: s.name ?? "", zoneId: String(s.zoneId), machine: s.machine ?? "", operators: String(s.operators), status: s.status, stStoreId: s.storeId ? String(s.storeId) : "", stFinalId: s.finalId ? String(s.finalId) : "" });
    focusForm();
  }
  function openStore(s: Store, m: "edit" | "view") {
    setKind(TYPE_KIND[s.type ?? "LINESIDE"]);
    setMode(m);
    setEditId(s.id);
    setF({ ...EMPTY, code: s.code, name: s.name ?? "", status: s.status, nextId: s.nextId ? String(s.nextId) : "" });
    focusForm();
  }
  function addStationTo(z: Zone) {
    reset("WORKSTATION");
    set({ zoneId: String(z.id) });
    focusForm();
  }

  async function save() {
    if (!f.code.trim()) return toast.show("WARNING", `กรุณากรอก ${kind} CODE`, "warn");
    if (kind === "WORKSTATION" && !f.zoneId) return toast.show("WARNING", "กรุณาเลือก ZONE ของสถานีงาน", "warn");
    if (kind === "WORKSTATION" && !(Number(f.operators) >= 1 && Number(f.operators) <= 99)) return toast.show("WARNING", "จำนวนพนักงานต่อสถานี ต้องเป็นตัวเลข 1 - 99", "warn");
    const body =
      kind === "ZONE"
        ? { code: f.code, name: f.name, division: f.division, storeId: f.storeId ? Number(f.storeId) : null, status: f.status }
        : kind === "WORKSTATION"
          ? { zoneId: Number(f.zoneId), code: f.code, name: f.name, machine: f.machine || null, operators: Number(f.operators), status: f.status, storeId: f.stStoreId ? Number(f.stStoreId) : null, finalId: f.stFinalId ? Number(f.stFinalId) : null }
          : { code: f.code, name: f.name, status: f.status, type: STORE_TYPE[kind], nextId: f.nextId ? Number(f.nextId) : null };
    setBusy(true);
    try {
      const res = await api<{ message: string }>(editId ? `/master/${PATH[kind]}/${editId}` : `/master/${PATH[kind]}`, { method: editId ? "PUT" : "POST", body });
      toast.show("SAVED", res.message, "ok");
      const zoneId = kind === "WORKSTATION" && !editId ? f.zoneId : "";
      reset();
      if (zoneId) set({ zoneId }); // keep adding stations to the same zone
      load(true);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove(k: Kind, id: number, label: string) {
    if (!(await dlg.confirm({ title: `DELETE ${k}`, message: `ลบ ${k} "${label}" ?`, ok: "DELETE", danger: true }))) return;
    try {
      const res = await api<{ message: string }>(`/master/${PATH[k]}/${id}`, { method: "DELETE" });
      toast.show("DELETED", res.message, "ok");
      if (editId === id && kind === k) reset();
      load(true);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    }
  }

  const fld = (label: string, node: React.ReactNode) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-extrabold uppercase text-ink-soft">{label}</span>
      {node}
    </label>
  );
  const statusField = fld(
    "STATUS",
    ro ? <input className="field" readOnly value={f.status} /> : <Select value={f.status} onChange={(v) => set({ status: v })} ariaLabel="STATUS" options={[{ value: "ACTIVE", label: "ACTIVE" }, { value: "INACTIVE", label: "INACTIVE" }]} />,
  );
  const codeField = (label: string, hint: string) =>
    fld(
      `${label} *`,
      <input
        className="field font-mono font-bold uppercase"
        readOnly={ro || (!!editId && kind !== "WORKSTATION")}
        title={editId && kind !== "WORKSTATION" ? "รหัสแก้ไขไม่ได้หลังลงทะเบียน (FLOW / ข้อมูลอื่นอ้างอิงรหัสนี้)" : undefined}
        maxLength={kind === "LINE-SIDE STORE" || kind === "FINAL" ? 30 : 50}
        value={f.code}
        placeholder={hint}
        onChange={(e) => set({ code: e.target.value.toUpperCase() })}
        onKeyDown={(e) => e.key === "Enter" && !ro && save()}
      />,
    );
  const nameField = (label: string, hint: string) =>
    fld(label, <input className="field" readOnly={ro} maxLength={200} value={f.name} placeholder={hint} onChange={(e) => set({ name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && !ro && save()} />);
  const editRow = kind === "ZONE" ? zones.find((z) => z.id === editId) : kind === "WORKSTATION" ? stations.find((s) => s.id === editId) : stores.find((s) => s.id === editId);
  const pz = zones.find((z) => z.id === preview) ?? null;
  const storeFg = data?.storeFg ?? null;
  const pzCols = useMemo(() => (pz ? zoneColumns(pz, stations, stores, storeFg) : []), [pz, stations, stores, storeFg]);
  const isStore = !!STORE_TYPE[kind];
  const storeHint: Partial<Record<Kind, [string, string]>> = {
    "LINE-SIDE STORE": ["รหัสสโตร์ข้างไลน์ (ห้ามซ้ำ)", "ชื่อ / ตำแหน่งสโตร์ข้างไลน์ (ไม่บังคับ)"],
    FINAL: ["รหัสจุด FINAL (ห้ามซ้ำ)", "ชื่อ / ตำแหน่ง FINAL (ไม่บังคับ)"],
    "STORE FG": ["รหัส STORE FG (ห้ามซ้ำ)", "ชื่อ / ตำแหน่ง STORE FG (ไม่บังคับ)"],
  };
  const showForm = can.add || mode !== "add";

  return (
    <PageBody className="md-gray md-partner">
      <PageHeader icon="/icons/Capacity.png" title="ZONE & WORKSTATION INFORMATION" subtitle="MASTER DATA · Production Zone → Workstation (สถานีงาน) → Line-side Store (สโตร์ข้างไลน์) → Final → Store FG" />
      {!data ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-4">
          {showForm && (
            <div ref={formRef} className="scroll-mt-4">
              <Card
                title={mode === "edit" ? `✏️ EDIT ${kind}` : mode === "view" ? `👁 VIEW ${kind}` : `＋ REGISTER ${kind}`}
                actions={
                  mode === "add" ? (
                    <div className="md-seg zn-kinds" role="tablist" aria-label="ประเภทที่ลงทะเบียน" style={{ "--n": KINDS.indexOf(kind) } as React.CSSProperties}>
                      <span className="md-seg-glider" aria-hidden />
                      {KINDS.map((k) => (
                        <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "is-on" : ""} onClick={() => reset(k)}>
                          {k}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="md-status is-on">{f.code}</span>
                  )
                }
                bodyClass="p-4 md:p-5"
              >
                <div className="reg-fields grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {kind === "ZONE" && (
                    <>
                      {codeField("ZONE CODE", "รหัสโซน (ห้ามซ้ำ)")}
                      {nameField("ZONE NAME", "ชื่อโซนการผลิต (ไม่บังคับ)")}
                      {fld(
                        "แผนก (DIVISION)",
                        <>
                          <input className="field" list="zn-div" readOnly={ro} maxLength={100} value={f.division} placeholder="เช่น แผนกผลิต 1" onChange={(e) => set({ division: e.target.value })} onKeyDown={(e) => e.key === "Enter" && !ro && save()} />
                          <datalist id="zn-div">{divisions.map((d) => <option key={d} value={d} />)}</datalist>
                        </>,
                      )}
                      {fld("LINE-SIDE STORE", ro ? <input className="field" readOnly value={storeOpts.find((o) => o.value === f.storeId)?.label ?? "-"} /> : <Select value={f.storeId} onChange={(v) => set({ storeId: v })} ariaLabel="LINE-SIDE STORE" options={storeOpts} />)}
                      {statusField}
                    </>
                  )}
                  {kind === "WORKSTATION" && (
                    <>
                      {fld("ZONE *", <ComboBox value={f.zoneId} onChange={(v) => set({ zoneId: v })} options={zoneOpts} disabled={ro} ariaLabel="ZONE" placeholder={zoneOpts.length ? "เลือก ZONE ของสถานีงาน" : "ยังไม่มี ZONE · ลงทะเบียน ZONE ก่อน"} />)}
                      {codeField("WORKSTATION CODE", "รหัสสถานีงาน (ห้ามซ้ำ)")}
                      {nameField("WORKSTATION NAME", "ชื่อสถานีงาน / ตำแหน่ง (ไม่บังคับ)")}
                      {fld("MACHINE", <ComboBox value={f.machine} onChange={(v) => set({ machine: v })} options={machineOpts} disabled={ro} ariaLabel="MACHINE" placeholder={machineOpts.length ? "เลือกเครื่องจักร (ไม่บังคับ)" : "ยังไม่มีเครื่องจักรใน Machine Information"} mono />)}
                      {fld(
                        "OPERATORS (คนต่อสถานี) *",
                        <input className="field font-mono" inputMode="numeric" readOnly={ro} value={f.operators} placeholder="จำนวนพนักงาน 1 - 99" onChange={(e) => set({ operators: e.target.value.replace(/\D/g, "").slice(0, 2) })} onKeyDown={(e) => e.key === "Enter" && !ro && save()} />,
                      )}
                      {fld("LINE-SIDE STORE", ro ? <input className="field" readOnly value={stStoreOpts.find((o) => o.value === f.stStoreId)?.label ?? "-"} /> : <Select value={f.stStoreId} onChange={(v) => set({ stStoreId: v })} ariaLabel="LINE-SIDE STORE" options={stStoreOpts} />)}
                      {fld("FINAL", ro ? <input className="field" readOnly value={stFinalOpts.find((o) => o.value === f.stFinalId)?.label ?? "-"} /> : <Select value={f.stFinalId} onChange={(v) => set({ stFinalId: v })} ariaLabel="FINAL" options={stFinalOpts} />)}
                      {statusField}
                    </>
                  )}
                  {isStore && (
                    <>
                      {codeField(`${kind} CODE`, storeHint[kind]![0])}
                      {nameField(`${kind} NAME`, storeHint[kind]![1])}
                      {nextType &&
                        fld(
                          `ส่งต่อไปที่ ${TYPE_KIND[nextType]}`,
                          ro ? <input className="field" readOnly value={nextOpts.find((o) => o.value === f.nextId)?.label ?? "-"} /> : <Select value={f.nextId} onChange={(v) => set({ nextId: v })} ariaLabel={`NEXT ${TYPE_KIND[nextType]}`} options={nextOpts} />,
                        )}
                      {statusField}
                    </>
                  )}
                </div>
                <div className="mt-4 flex flex-col gap-3 border-t border-line/60 pt-4 lg:flex-row lg:items-end">
                  <div className="min-w-0 flex-1">
                    {editRow ? (
                      <div className="md-meta">
                        <span>
                          UPDATE DATE <b>{stamp(editRow.updatedDate)}</b> {editRow.updatedBy ? `· ${editRow.updatedBy}` : ""}
                        </span>
                        <span>
                          CREATED <b>{stamp(editRow.createdDate)}</b> {editRow.createdBy ? `· ${editRow.createdBy}` : ""}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-ink-soft">
                        {kind === "ZONE"
                          ? "รหัสโซนห้ามซ้ำ และแก้ไขไม่ได้หลังลงทะเบียน · เพิ่มสถานีงานของโซนได้ที่ปุ่ม ＋ ในตาราง"
                          : kind === "WORKSTATION"
                            ? "เครื่องจักร 1 เครื่องมีหลายตำแหน่งได้ = ลงทะเบียนหลายสถานีงานบนเครื่องเดียวกัน · แต่ละสถานีเลือก LINE-SIDE STORE และ FINAL ของตัวเองได้"
                            : kind === "LINE-SIDE STORE"
                              ? "ปลายทางของโซน → ส่งต่อไปที่ FINAL (ใช้เลือกอย่างเดียว · เชื่อมกับ CIMS ภายหลัง) · ลงทะเบียนแล้วระบบสร้างการ์ดคลังที่ Store (Max-Min) ให้อัตโนมัติ"
                              : kind === "FINAL"
                                ? "ต่อจาก LINE-SIDE STORE → ส่งต่อไปที่ STORE-FG อัตโนมัติ (มีคลังเดียว) · เลือก FINAL ได้ที่ EDIT LINE-SIDE STORE · ลงทะเบียนแล้วระบบสร้างการ์ดคลังที่ Store (Max-Min) ให้อัตโนมัติ"
                                : "จุดสุดท้ายของ FLOW (ต่อจาก FINAL)"}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-2">
                    {/* edit: cancel = press the same ✏ button again (no CANCEL button) */}
                    {mode === "add" && (
                      <button type="button" className="btn-ghost min-w-[120px]" disabled={busy} onClick={() => reset()}>
                        ↺ RESET
                      </button>
                    )}
                    {mode === "view" ? (
                      <>
                        <button type="button" className="btn-ghost min-w-[120px]" onClick={() => reset()}>
                          ✕ CLOSE
                        </button>
                        {can.edit && (
                          <button type="button" className="btn bg-accent min-w-[160px]" onClick={() => setMode("edit")}>
                            ✏ EDIT
                          </button>
                        )}
                      </>
                    ) : (
                      <button type="button" className={`btn min-w-[180px] ${mode === "edit" ? "bg-success" : "bg-accent"}`} disabled={busy} onClick={save}>
                        {busy ? "…" : mode === "edit" ? "💾 SAVE CHANGES" : `＋ ${kind} REGISTRATION`}
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          )}

          <Card title={`ZONES & WORKSTATIONS • ${n0(zones.length)} ZONE · ${n0(stations.length)} สถานีงาน`}>
            <div className="md-toolbar">
              <div className="md-seg" role="tablist" style={{ "--n": TABS.indexOf(tab) } as React.CSSProperties}>
                <span className="md-seg-glider" aria-hidden />
                {TABS.map((s) => (
                  <button key={s} type="button" role="tab" aria-selected={tab === s} className={tab === s ? "is-on" : ""} onClick={() => setTab(s)}>
                    {s}
                    <b>{n0(counts[s])}</b>
                  </button>
                ))}
              </div>
              <div className="w-[220px] max-w-full">
                <Select value={dept} onChange={setDept} ariaLabel="แผนก" options={deptOpts} />
              </div>
              <SearchBox value={key} onChange={setKey} placeholder="ค้นหา ZONE / WORKSTATION / MACHINE / LINE-SIDE STORE" className="md-search ml-auto w-[360px] max-w-full" />
            </div>
            {groups.length === 0 ? (
              <Empty>{zones.length ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มี ZONE · เริ่มจากลงทะเบียน ZONE ด้านบน"}</Empty>
            ) : (
              <div className="zn-list">
                {sections.map(([d, rows]) => {
                  const dOpen = !collapsed.has(`d:${d}`);
                  return (
                    <section key={`d:${d}`} className="zn-sec">
                      <button type="button" className="grp-row zn-grp" onClick={() => toggle(`d:${d}`)} aria-expanded={dOpen}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/images/store/warehouse.webp" alt="" className="size-7" draggable={false} />
                        <span className="text-sm font-bold">แผนก :</span>
                        <span className="text-[15px] font-extrabold">{d || "-"}</span>
                        <span className="grp-count ml-3 rounded-full bg-[#4f46e5] px-3 py-1 text-[10px] font-bold text-white shadow-[0_4px_10px_-6px_#4f46e5]">{rows.length.toLocaleString()} ITEMS</span>
                        <span className={`group-chev ml-auto mr-4 ${dOpen ? "is-open" : ""}`} aria-hidden>
                          <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 3.5L10.5 8 6 12.5" />
                          </svg>
                        </span>
                      </button>
                      {dOpen && (
                        <div className="zn-grid">
                          {rows.map(({ z, items }) => {
                            const open = !collapsed.has(String(z.id));
                            return (
                              <article key={z.id} className={`zn-card ${z.status === "INACTIVE" ? "is-off opacity-60" : ""} ${kind === "ZONE" && editId === z.id ? "is-picked" : ""}`}>
                                <header className="zn-head"><span className="zn-tile" aria-hidden>🏭</span>
                                  <div className="min-w-0">
                                    <b className="zn-code">ZONE {z.code}</b>
                                    <div className="zn-name">{z.name || <span className="text-ink-soft">-</span>}</div>
                                  </div>
                                  <span className={`md-status shrink-0 ${z.status === "ACTIVE" ? "is-on" : ""}`}>{z.status}</span>
                                </header>
                                <div className="zn-chips">
                                  <span className="zn-chip">🏭 {n0(z.stations)} สถานีงาน</span>
                                  <span className="zn-chip">👤 {n0(z.operators)} OPERATORS</span>
                                  {z.storeCode ? <span className="zn-store">🏬 {z.storeCode}</span> : <span className="zn-chip text-ink-soft">🏬 ยังไม่กำหนด</span>}
                                </div>
                                <div className="zn-date" title={z.updatedBy ? `โดย ${z.updatedBy}` : undefined}>
                                  UPDATE DATE · {stamp(z.updatedDate)}
                                </div>
                                <RowActions className="zn-acts">
                                  <button type="button" className="zn-pill" onClick={() => setPreview(z.id)} title="PREVIEW FLOW ของโซน">
                                    <span className="zn-eye">👁</span> PREVIEW
                                  </button>
                                  {can.add && (
                                    <button type="button" className="zn-pill is-blue" onClick={() => addStationTo(z)} title="เพิ่มสถานีงานในโซนนี้">
                                      ＋ STATION
                                    </button>
                                  )}
                                  <RowAction kind="view" active={kind === "ZONE" && editId === z.id && mode === "view"} onClick={() => (kind === "ZONE" && editId === z.id && mode === "view" ? reset() : openZone(z, "view"))} />
                                  {can.edit && <RowAction kind="edit" active={kind === "ZONE" && editId === z.id && mode === "edit"} onClick={() => (kind === "ZONE" && editId === z.id && mode === "edit" ? reset() : openZone(z, "edit"))} />}
                                  {can.delete && <RowAction kind="delete" title={z.stations ? "ยังมีสถานีงานในโซน ลบไม่ได้" : "DELETE"} onClick={() => remove("ZONE", z.id, z.code)} />}
                                </RowActions>
                                <button type="button" className="zn-toggle" aria-expanded={open} onClick={() => toggle(String(z.id))}>
                                  {n0(items.length)} สถานีงาน <span className={`zn-caret ${open ? "is-open" : ""}`} aria-hidden>▾</span>
                                </button>
                                <div className={`zn-fold ${open ? "is-open" : ""}`} inert={!open}>
                                  <div className="zn-fold-in">
                                    {items.length === 0 ? (
                                      <div className="zn-empty">ยังไม่มีสถานีงาน · กด ＋ STATION</div>
                                    ) : (
                                      <ul className="zn-sts">
                                        {items.map((s) => (
                                          <li key={s.id} className={`zn-st ${s.status === "INACTIVE" ? "opacity-60" : ""} ${kind === "WORKSTATION" && editId === s.id ? "is-picked" : ""}`}>
                                            <div className="zn-st-main">
                                              <b className="font-mono">{s.code}</b>
                                              <span className="zn-st-name" title={s.name ?? undefined}>
                                                {s.name || "-"}
                                              </span>
                                              <div className="zn-st-meta">
                                                {s.machine && (
                                                  <span className="font-mono" title={s.machineName ?? undefined}>
                                                    ⚙ {s.machine}
                                                  </span>
                                                )}
                                                {s.storeCode && <span className="font-mono">🏬 {s.storeCode}</span>}
                                                {s.finalCode && <span className="font-mono">🏁 {s.finalCode}</span>}
                                                <span className="font-mono">👤 {n0(s.operators)}</span>
                                                <span className={`md-status ${s.status === "ACTIVE" ? "is-on" : ""}`}>{s.status}</span>
                                              </div>
                                            </div>
                                            <RowActions className="zn-acts">
                                              <RowAction kind="view" active={kind === "WORKSTATION" && editId === s.id && mode === "view"} onClick={() => (kind === "WORKSTATION" && editId === s.id && mode === "view" ? reset() : openStation(s, "view"))} />
                                              {can.edit && <RowAction kind="edit" active={kind === "WORKSTATION" && editId === s.id && mode === "edit"} onClick={() => (kind === "WORKSTATION" && editId === s.id && mode === "edit" ? reset() : openStation(s, "edit"))} />}
                                              {can.delete && <RowAction kind="delete" onClick={() => remove("WORKSTATION", s.id, s.code)} />}
                                            </RowActions>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title={`LINE-SIDE STORE → FINAL → ${storeFg?.code ?? "STORE-FG"} • ${n0(stores.length)}`}>
            {stores.length === 0 ? (
              <Empty>ยังไม่มี LINE-SIDE STORE / FINAL · ลงทะเบียนได้ที่แท็บด้านบน</Empty>
            ) : (
              <div className="overflow-auto">
                <table className="data-table t-center w-full">
                  <thead>
                    <tr>
                      <th className="w-14 text-center">NO.</th>
                      <th>TYPE</th>
                      <th>CODE</th>
                      <th>NAME</th>
                      <th>ส่งต่อไปที่</th>
                      <th>ใช้ใน ZONE</th>
                      <th>STATUS</th>
                      <th>UPDATE DATE</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stores.map((s, i) => {
                      const k = TYPE_KIND[s.type ?? "LINESIDE"];
                      const nt = NEXT_TYPE[s.type ?? "LINESIDE"];
                      return (
                      <tr key={s.id} className={`${s.status === "INACTIVE" ? "opacity-60" : ""} ${kind === k && editId === s.id ? "is-picked" : ""}`}>
                        <td data-l="NO." className="text-center">
                          {i + 1}
                        </td>
                        <td data-l="TYPE">
                          <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white ${TYPE_CHIP[s.type ?? "LINESIDE"]}`}>{k}</span>
                        </td>
                        <td data-l="CODE" className="font-mono font-extrabold">
                          {s.code}
                        </td>
                        <td data-l="NAME" className="font-semibold">
                          {s.name || <span className="text-ink-soft">-</span>}
                        </td>
                        <td data-l="ส่งต่อไปที่" className="font-mono font-bold" title={s.nextName ?? undefined}>
                          {s.type === "FINAL" ? `→ ${storeFg?.code ?? "STORE-FG"}` : !nt ? <span className="text-ink-soft">จุดสุดท้าย</span> : s.nextCode ? `→ ${s.nextCode}` : <span className="text-ink-soft">ยังไม่กำหนด {TYPE_KIND[nt]}</span>}
                        </td>
                        <td data-l="ใช้ใน ZONE" className="font-mono">
                          {s.type === "LINESIDE" || !s.type ? n0(s.zones) : "-"}
                        </td>
                        <td data-l="STATUS">
                          <span className={`md-status ${s.status === "ACTIVE" ? "is-on" : ""}`}>{s.status}</span>
                        </td>
                        <td data-l="UPDATE DATE" className="whitespace-nowrap font-mono text-xs" title={s.updatedBy ? `โดย ${s.updatedBy}` : undefined}>
                          {stamp(s.updatedDate)}
                        </td>
                        <td data-l="ACTION">
                          <RowActions>
                            <RowAction kind="view" active={kind === k && editId === s.id && mode === "view"} onClick={() => (kind === k && editId === s.id && mode === "view" ? reset() : openStore(s, "view"))} />
                            {can.edit && <RowAction kind="edit" active={kind === k && editId === s.id && mode === "edit"} onClick={() => (kind === k && editId === s.id && mode === "edit" ? reset() : openStore(s, "edit"))} />}
                            {can.delete && <RowAction kind="delete" title={s.zones ? "ถูกใช้อยู่ใน ZONE ลบไม่ได้" : s.usedBy ? "ถูกเลือกเป็นปลายทางอยู่ ลบไม่ได้" : "DELETE"} onClick={() => remove(k, s.id, s.code)} />}
                          </RowActions>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
      {pz && (
        <Modal open size="xl" title={`👁 PREVIEW FLOW • ZONE ${pz.code}`} onClose={() => setPreview(null)} footer={<button type="button" className="btn-ghost" onClick={() => setPreview(null)}>CLOSE</button>}>
          <FlowDiagram columns={pzCols} ariaLabel={`FLOW ของ ZONE ${pz.code}`} />
        </Modal>
      )}
    </PageBody>
  );
}
