"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";
import { useAuth } from "@/lib/auth";
import "../../pc/wof/wof.css";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";
import { GlideSeg, KindTabs, Panel, Thumb } from "./ui";
import { KanbanPicker } from "./KanbanPicker";
import BomModelLine from "./BomModelLine";
import { useZoneModel } from "../../model-line/useZoneModel";
import { BomFlow, FALLBACK_KINDS, KIND_GROUP, type FlowNode } from "./BomFlow";

type Line = { k: number; detail: string };
type Flow = { zone: string; point: string }[];
type Step = {
  k: number;
  open: boolean;
  more: boolean;
  kanbanType: string;
  machine: string;
  material: string;
  partB: string;
  process: string;
  output: "WIP" | "FG";
  condition: string;
  remark: string;
  lines: Line[];
  // PW (WITHDRAWAL): what is withdrawn · PI / SETUP: machine type (all optional: an old API may not send them)
  withdrawKind: string;
  itemPartId: string;
  itemLabel: string;
  packSize: number;
  qty: string;
  qtyMode: "STD" | "CUSTOM";
  machineType: string;
  kanbanId: string;
  kanbanFlow: Flow | null;
  // BOM structure (all optional strings: numbers are typed as text)
  stepKind: string;
  distanceM: string;
  cycleSec: string;
  dieNo: string;
  wiNo: string;
  boxQty: string;
  stockId: string;
  supplier: string;
  leadDays: string;
  ownerUser: string;
  ownerName: string;
  // NEW (kanban-type steps): ZONE for every kind with a place · CUSTOMER (FG withdraw / PRODUCTION / DELIVERY) · QC point (placeholder) · OUTSOURCE locations (1..10)
  zone: string;
  customer: string;
  point: string;
  locs: { k: number; zone: string; stockId: string }[];
  itemModel: string;
};
type Item = { partId: number; code: string; name: string | null; packSize: number | null; unit: string | null; model?: string | null; partA?: string | null; partNo?: string | null };
const KINDS = ["MAT", "COMPONENT", "WIP", "FG"] as const;
// KANBAN TYPE first; it decides which STEP TYPE can be picked ("" = NO KANBAN)
const KT_OPTS = [{ v: "WITHDRAWAL", l: "สั่งเบิก" }, { v: "SETUP", l: "สั่ง Setup" }, { v: "PRODUCTION", l: "สั่งผลิต" }, { v: "", l: "NO KANBAN" }] as const;
const KIND_OF: Record<string, string[]> = { WITHDRAWAL: ["WITHDRAW"], SETUP: ["PARTA", "ASSY"], PRODUCTION: ["PARTA", "ASSY"], "": ["STORE", "SUBCON", "QI", "SHIPPING", "DELIVERY"] };
const isPW = (t: string) => t === "WITHDRAWAL";
const isMach = (k: string) => k === "PARTA" || k === "ASSY" || k === "PARTB";
const TYPE_TONE: Record<string, string> = {
  PRODUCTION: "bg-accent-soft text-accent",
  WITHDRAWAL: "bg-blue-100 text-blue-700",
  SETUP: "bg-amber-100 text-amber-700",
};
type KanbanOpt = { id: number; code: string; name: string | null; type: string; customer?: string | null; partId?: number | null; partA?: string | null; partNo?: string | null; model?: string | null; perBox?: number | null; stroke?: number | null; strokePcs?: number | null; unit?: string | null; cycleSec?: number | null; flow?: Flow | null; withdrawKind?: string | null; zone?: string | null; machineCode?: string | null; machineName?: string | null; partKind?: string | null; imageUrl?: string | null };
type Routing = {
  head: {
    id: number;
    partId: number;
    customer: string | null;
    partA: string | null;
    partNo: string | null;
    partName: string | null;
    perBox?: number | null;
    packing?: number | null;
    packSize?: number | null;
    imageUrl?: string | null;
  };
  steps: {
    id: number;
    seqNo: number;
    kanbanType: string | null;
    machine: string | null;
    material: string | null;
    partB: string | null;
    process: string | null;
    output: string | null;
    condition: string | null;
    remark: string | null;
    withdrawKind?: string | null;
    itemPartId?: number | null;
    itemCode?: string | null;
    itemName?: string | null;
    packSize?: number | null;
    qty?: number | null;
    qtyMode?: string | null;
    machineType?: string | null;
    kanbanId?: number | null;
    kanbanCode?: string | null;
    kanbanName?: string | null;
    kanbanPerBox?: number | null;
    kanbanFlow?: Flow | null;
    stepKind?: string | null;
    distanceM?: number | null;
    cycleSec?: number | null;
    dieNo?: string | null;
    wiNo?: string | null;
    boxQty?: number | null;
    stockId?: number | null;
    stockCode?: string | null;
    stockName?: string | null;
    supplier?: string | null;
    leadDays?: number | null;
    ownerUser?: string | number | null;
    ownerName?: string | null;
    zone?: string | null;
    customer?: string | null;
    point?: string | null;
    locations?: { zone: string; stockId: number | null }[];
    lines: { id: number; seqNo: number; detail: string }[];
  }[];
  options: {
    stepKinds?: { code: string; name: string }[];
    stocks?: { id: number; code: string; name: string | null }[];
    users?: { id: string | number; name: string }[];
    kanbanTypes: { code: string; name: string }[];
    machines: { code: string; name: string; type?: string | null; setupMin?: number | null; changeDieMin?: number | null; speedSph?: number | null; zone?: string | null }[];
    zones?: { code: string; name: string | null }[];
    machineTypes?: string[];
    kanbans?: KanbanOpt[];
  };
};

const GroupBar = ({ children }: { children: React.ReactNode }) => (
  <div className="bom-head col-span-full flex h-8 items-center justify-between rounded-lg px-3 text-[11px] font-extrabold uppercase tracking-[0.08em] sm:col-span-2">{children}</div>
);

// 🧭 PROCESS ROUTING page (/master/bom/<id>): product card + numbered step cards joined by a vertical line · one SAVE replaces the whole routing
export function RoutingPage({ id }: { id: number }) {
  const router = useRouter();
  const canEdit = useAuth().me?.can?.ppSetupEdit === true;
  const toast = useToast();
  const { confirm } = useDialogs();
  const [data, setData] = useState<Routing | null>(null);
  const [perBox, setPerBox] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [mlOpen, setMlOpen] = useState(false);
  const zm = useZoneModel();
  const [customers, setCustomers] = useState<string[]>([]);
  useEffect(() => {
    api<{ rows: { code: string; isActive: boolean }[] }>("/master/customers").then((r) => setCustomers(r.rows.filter((c) => c.isActive).map((c) => c.code))).catch(() => {}); // fallback: customers of the kanbans + this BOM
  }, []);
  const uid = useRef(1);
  const nk = () => uid.current++;
  const blank = (): Step => ({
    k: nk(),
    open: true,
    more: false,
    kanbanType: "",
    machine: "",
    material: "",
    partB: "",
    process: "",
    output: "WIP",
    condition: "",
    remark: "",
    lines: [],
    withdrawKind: "",
    itemPartId: "",
    itemLabel: "",
    packSize: 0,
    qty: "",
    qtyMode: "STD",
    machineType: "",
    kanbanId: "",
    kanbanFlow: null,
    stepKind: "",
    distanceM: "",
    cycleSec: "",
    dieNo: "",
    wiNo: "",
    boxQty: "",
    stockId: "",
    supplier: "",
    leadDays: "",
    ownerUser: "",
    ownerName: "",
    zone: "",
    customer: "",
    point: "",
    locs: [],
    itemModel: "",
  });
  const ns = (v: number | null | undefined) => (v != null ? String(v) : "");

  useEffect(() => {
    api<Routing>(`/master/bom/${id}/routing`)
      .then((r) => {
        setFailed(false);
        setData(r);
        // PACKING = the BOM's own value, else the part's real packing (saved as an override only when the user changes it)
        setPerBox(String(r.head.perBox ?? r.head.packing ?? r.head.packSize ?? ""));
        setSteps(
          r.steps.map((s) => ({
            k: nk(),
            open: false,
            more: !!(s.condition || s.remark || s.lines.length),
            kanbanType: s.kanbanType ?? "",
            machine: s.machine ?? "",
            material: s.material ?? "",
            partB: s.partB ?? "",
            process: s.process ?? "",
            output: s.output === "FG" ? "FG" : "WIP",
            condition: s.condition ?? "",
            remark: s.remark ?? "",
            lines: s.lines.map((l) => ({ k: nk(), detail: l.detail })),
            withdrawKind: s.withdrawKind ?? "",
            itemPartId: s.itemPartId ? String(s.itemPartId) : "",
            itemLabel: [s.itemCode ?? s.material ?? s.partB, s.itemName].filter(Boolean).join(" · "),
            packSize: s.packSize ?? 0,
            qty: s.qty != null ? String(s.qty) : "",
            qtyMode: s.qtyMode === "CUSTOM" ? "CUSTOM" : "STD",
            machineType: s.machineType ?? "",
            kanbanId: s.kanbanId ? String(s.kanbanId) : "",
            kanbanFlow: s.kanbanFlow ?? (s.kanbanId ? [] : null),
            stepKind: s.stepKind ?? "",
            distanceM: ns(s.distanceM),
            cycleSec: ns(s.cycleSec),
            dieNo: s.dieNo ?? "",
            wiNo: s.wiNo ?? "",
            boxQty: ns(s.boxQty),
            stockId: ns(s.stockId),
            supplier: s.supplier ?? "",
            leadDays: ns(s.leadDays),
            ownerUser: s.ownerUser != null ? String(s.ownerUser) : "",
            ownerName: s.ownerName ?? "",
            zone: s.zone ?? "",
            customer: s.customer ?? "",
            point: s.point ?? "",
            locs: (s.locations ?? []).map((l) => ({ k: nk(), zone: l.zone, stockId: ns(l.stockId) })),
            itemModel: "",
          })),
        );
      })
      .catch((e: Error) => {
        setFailed(true);
        toast.show("ERROR", e.message, "error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, tick]);

  const [pickFor, setPickFor] = useState<number | null>(null); // step k whose KANBAN PICKER is open
  const [mn, setMn] = useState<Record<number, string>>({}); // MACHINE NAME picked per step (before a machine is chosen)
  const kanbanOpts = {
    // this BOM's part first (partId or partA match), then the rest
    of: (type: string, keep?: (k: KanbanOpt) => boolean) => {
      const h = data?.head;
      const mine = (k: { partId?: number | null; partA?: string | null }) => (k.partId != null && k.partId === h?.partId) || (!!k.partA && k.partA === h?.partA);
      const l = (data?.options.kanbans ?? []).filter((k) => k.type === type && (!keep || keep(k)));
      return [...l.filter(mine), ...l.filter((k) => !mine(k))].map((k) => ({ value: String(k.id), label: k.name ? `${k.code} · ${k.name}` : k.code, sub: mine(k) ? "BOM นี้" : [k.partA, k.model].filter(Boolean).join(" · ") || undefined }));
    },
    byId: (kid: string) => data?.options.kanbans?.find((k) => String(k.id) === kid),
    flow: (kid: string) => data?.options.kanbans?.find((k) => String(k.id) === kid)?.flow ?? null,
    code: (kid: string) => data?.options.kanbans?.find((k) => String(k.id) === kid)?.code ?? "",
  };
  const machOf = (code: string) => data?.options.machines.find((m) => m.code === code);
  const setupOf = (code: string) => machOf(code)?.setupMin;
  const pickMachine = (k: number, code: string) => {
    const m = machOf(code);
    const su = data?.options.kanbans?.find((x) => x.type === "SETUP" && x.code.toUpperCase() === `KBS-${code}`.toUpperCase()); // SETUP kanban = one per machine
    const cur = steps.find((x) => x.k === k);
    edit(k, { machine: code, ...(m?.type ? { machineType: m.type } : {}), ...(m?.zone ? { zone: m.zone } : {}), ...(cur?.kanbanType === "SETUP" ? { kanbanId: su ? String(su.id) : "", kanbanFlow: su ? su.flow ?? null : null } : {}) });
  };

  const edit = (k: number, p: Partial<Step>, touch = true) => {
    setSteps((o) => o.map((s) => (s.k === k ? { ...s, ...p } : s)));
    if (touch) setDirty(true);
  };
  const mutate = (fn: (o: Step[]) => Step[]) => {
    setSteps(fn);
    setDirty(true);
  };
  const move = (i: number, d: number) =>
    mutate((o) => {
      const n = [...o];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });

  // leaving with unsaved changes: BACK asks, closing / reloading the tab gets the browser prompt
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const close = async () => {
    if (
      dirty &&
      !(await confirm({
        title: "UNSAVED CHANGES",
        message: "มีการแก้ไขที่ยังไม่บันทึก ต้องการออกโดยไม่บันทึกใช่หรือไม่",
        ok: "DISCARD",
        danger: true,
      }))
    )
      return;
    router.push("/master/bom");
  };

  const okNum = (v: string) => v === "" || /^(\d+\.?\d*|\.\d+)$/.test(v);
  const num = (v: string) => (v !== "" && okNum(v) ? Number(v) : null);
  const numErr = (v: string) => (okNum(v) ? null : "ตัวเลขไม่ถูกต้อง");
  const save = async () => {
    if (busy) return;
    if (steps.some((s) => !okNum(s.distanceM) || !okNum(s.cycleSec))) {
      toast.show("ERROR", "ตัวเลขไม่ถูกต้อง กรุณาตรวจสอบ ระยะ / CYCLE TIME ในแต่ละขั้นตอน", "error");
      return;
    }
    setBusy(true);
    try {
      const keepNull = !data?.head.perBox && perBox === String(data?.head.packing ?? data?.head.packSize ?? "");
      const body = {
        perBox: perBox && !keepNull ? Number(perBox) : null,
        finalId: null,
        steps: steps.map((s) => {
          const pw = isPW(s.kanbanType);
          return {
            withdrawKind: pw ? s.withdrawKind || null : null,
            itemPartId: pw && s.itemPartId ? Number(s.itemPartId) : null,
            motherCoil: null,
            coilNo: null,
            qty: null,
            qtyMode: null,
            machineType: isMach(s.stepKind) ? s.machineType || null : null,
            zone: s.stepKind === "WITHDRAW" || s.stepKind === "DELIVERY" ? null : s.zone || null,
            customer: (s.kanbanType === "WITHDRAWAL" ? s.withdrawKind === "FG" : s.kanbanType === "PRODUCTION" || s.stepKind === "DELIVERY") ? s.customer || null : null,
            point: s.stepKind === "QI" ? s.point.trim() || null : null,
            locations: s.stepKind === "SUBCON" ? s.locs.filter((l) => l.zone).map((l) => ({ zone: l.zone, stockId: num(l.stockId) })) : [],
            kanbanId: s.kanbanId ? Number(s.kanbanId) : null,
            zoneId: null,
            stationId: null,
            stepKind: s.stepKind || null,
            distanceM: num(s.distanceM),
            cycleSec: num(s.cycleSec),
            dieNo: s.dieNo.trim() || null,
            wiNo: s.wiNo.trim() || null,
            boxQty: num(s.boxQty),
            stockId: s.stepKind === "STORE" ? num(s.stockId) : null,
            supplier: s.supplier.trim() || null,
            leadDays: num(s.leadDays),
            ownerUser: s.ownerUser || null,
            kanbanType: s.kanbanType,
            machine: s.machine.trim(),
            material: s.material.trim(),
            partB: s.partB.trim(),
            process: s.process.trim(),
            output: s.output,
            condition: s.condition.trim(),
            remark: s.remark.trim(),
            lines: s.lines.map((l) => ({ detail: l.detail.trim() })).filter((l) => l.detail),
          };
        }),
      };
      const r = await api<{ message: string }>(`/master/bom/${id}/routing`, { method: "PUT", body });
      toast.show("SUCCESS", r.message, "ok");
      setDirty(false);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const typeName = (code: string) => KT_OPTS.find((t) => t.v === code)?.l ?? code;
  const stockCode = (sid: string) => data?.options.stocks?.find((x) => String(x.id) === sid)?.code ?? "";
  // collapsed header: what the step is, at a glance (+ warning dot when something is missing)
  const summary = (s: Step) => {
    const sk = s.stepKind;
    if (sk === "WITHDRAW") return [s.withdrawKind, s.itemLabel.split(" · ")[0], s.customer].filter(Boolean).join(" · ");
    if (isMach(sk)) return [s.machine, s.kanbanType === "SETUP" && s.machine && setupOf(s.machine) != null ? `SETUP ${setupOf(s.machine)} MIN` : s.customer || s.zone].filter(Boolean).join(" · ");
    if (sk === "STORE") return [s.zone, stockCode(s.stockId)].filter(Boolean).join(" · ");
    if (sk === "SUBCON") return s.locs.map((l) => l.zone).filter(Boolean).join(" → ") || s.supplier;
    if (sk === "DELIVERY") return s.customer;
    return s.zone || s.machine;
  };
  const missing = (s: Step) => {
    const sk = s.stepKind;
    if (!sk) return "ยังไม่เลือก STEP TYPE";
    if (s.kanbanType && !s.kanbanId) return "ยังไม่เลือก KANBAN";
    if (sk === "WITHDRAW") return !(s.withdrawKind && s.itemPartId) ? "ยังไม่เลือกรายการที่เบิก" : s.withdrawKind === "FG" && !s.customer ? "ยังไม่เลือก CUSTOMER" : "";
    if (isMach(sk)) return !s.machine ? "ยังไม่เลือกเครื่องจักร" : "";
    if (sk === "STORE") return !s.zone || !s.stockId ? "ยังไม่เลือก ZONE / STOCK" : "";
    if (sk === "SUBCON") return !s.locs.length ? "ยังไม่เพิ่มสถานที่ส่งงาน" : "";
    if (sk === "DELIVERY") return !s.customer ? "ยังไม่เลือก CUSTOMER" : "";
    return !s.zone ? "ยังไม่เลือก ZONE" : "";
  };

  const kinds = data?.options.stepKinds?.length ? data.options.stepKinds : FALLBACK_KINDS;
  const kindName = (c: string) => kinds.find((k) => k.code === c)?.name ?? FALLBACK_KINDS.find((k) => k.code === c)?.name ?? c;
  const userName = (u: string, name?: string | null) => data?.options.users?.find((x) => String(x.id) === u)?.name ?? (name || u);
  // no computer-withdraw step any more: the flow itself starts at MATERIAL ISSUE (BomFlow)
  const defaultSteps = () => mutate(() => [["PARTA", "PRODUCTION"], ["STORE", ""]].map(([k, t]) => ({ ...blank(), open: false, stepKind: k, kanbanType: t })));
  // KANBAN TYPE decides which STEP TYPE fits; a kind that no longer fits is cleared (a single fit is picked by itself)
  const pickType = (k: number, t: string, idx: number, extra: Partial<Step> = {}) => {
    const cur = steps.find((x) => x.k === k);
    if (!cur) return;
    const fit = (KIND_OF[t] ?? []).includes(cur.stepKind) ? cur.stepKind : KIND_OF[t]?.length === 1 ? KIND_OF[t][0] : "";
    const prevSetup = t === "PRODUCTION" && !cur.machine ? [...steps.slice(0, idx)].reverse().find((x) => x.kanbanType === "SETUP" && x.machine) : undefined; // machine of the nearest earlier SETUP step
    edit(k, {
      kanbanType: t,
      kanbanId: "",
      kanbanFlow: null,
      stepKind: fit,
      ...(t === "WITHDRAWAL" ? {} : { withdrawKind: "", itemPartId: "", itemLabel: "", itemModel: "", packSize: 0, material: "", partB: "" }),
      ...(t === "PRODUCTION" ? { customer: cur.customer || data?.head.customer || "" } : t === "WITHDRAWAL" ? {} : { customer: fit === "DELIVERY" ? cur.customer : "" }),
      ...(prevSetup ? { machine: prevSetup.machine, machineType: prevSetup.machineType, zone: prevSetup.zone } : {}),
      ...extra,
    });
  };
  // a picked KANBAN sets the KANBAN TYPE (+ fitting STEP TYPE and the fields the kanban knows)
  const pickKanban = (k: number, kb: KanbanOpt, idx: number) => {
    const cur = steps.find((x) => x.k === k);
    const fits = (KIND_OF[kb.type] ?? []).includes(cur?.stepKind ?? "");
    const m = kb.machineCode ? machOf(kb.machineCode) : undefined;
    const extra: Partial<Step> =
      kb.type === "WITHDRAWAL"
        ? { withdrawKind: kb.withdrawKind ?? "", customer: kb.customer ?? "", itemPartId: kb.partId ? String(kb.partId) : "", itemLabel: [kb.partA, kb.name].filter(Boolean).join(" · "), ...(kb.withdrawKind === "MAT" || kb.withdrawKind === "COMPONENT" ? { material: kb.partA ?? "", partB: "" } : { partB: kb.partA ?? "", material: "" }) }
        : kb.type === "SETUP"
          ? { machine: kb.machineCode ?? "", zone: kb.zone ?? m?.zone ?? "", ...(m?.type ? { machineType: m.type } : {}) }
          : { customer: kb.customer ?? "", output: kb.partKind === "A" ? "FG" : "WIP" };
    pickType(k, kb.type, idx, { ...extra, ...(fits ? {} : { stepKind: KIND_OF[kb.type]?.[0] ?? "" }), kanbanId: String(kb.id), kanbanFlow: kb.flow ?? null });
    setMn((p) => { const n = { ...p }; delete n[k]; return n; }); // the kanban's machine decides the MACHINE NAME now
    setPickFor(null);
  };
  const pickKind = (k: number, kind: string) => {
    const cur = steps.find((x) => x.k === k);
    if (!cur || cur.stepKind === kind) return;
    const mach = isMach(kind);
    edit(k, {
      stepKind: kind,
      zone: mach ? cur.zone : "",
      ...(mach ? {} : { machine: "", machineType: "" }),
      point: "",
      stockId: "",
      supplier: "",
      leadDays: "",
      locs: [],
      customer: cur.kanbanType === "PRODUCTION" || kind === "DELIVERY" ? cur.customer : "",
    });
  };
  const nodes: FlowNode[] = steps.map((s, i) => {
    const kb = data?.options.kanbans?.find((x) => String(x.id) === s.kanbanId);
    const sc = stockCode(s.stockId);
    const facts: [string, string][] = [
      ["ZONE", s.zone],
      ["CUSTOMER", s.customer],
      ["MACHINE", s.machine],
      ["STOCK", sc],
      ["LOCATIONS", s.locs.map((l) => [l.zone, stockCode(l.stockId)].filter(Boolean).join(" / ")).filter(Boolean).join(" → ")],
      ["SUPPLIER", s.supplier ? (s.leadDays ? `${s.supplier} (${s.leadDays} วัน)` : s.supplier) : ""],
      ["OWNER", s.ownerUser ? userName(s.ownerUser, s.ownerName) : ""],
      ["DISTANCE TO NEXT", s.distanceM && i < steps.length - 1 ? `${Number(s.distanceM).toLocaleString("en-US")} M` : ""],
      ["REMARK", s.remark],
    ];
    const k = s.stepKind;
    const sub = (k === "STORE" ? sc : k === "SUBCON" ? s.supplier : k === "WITHDRAW" ? s.itemLabel.split(" · ")[0] : k === "DELIVERY" ? s.customer : isMach(k) ? s.machine : s.zone) || s.process || summary(s);
    return {
      key: s.k,
      seq: i + 1,
      kind: k,
      kindName: k ? kindName(k) : s.kanbanType ? typeName(s.kanbanType) : "",
      sub,
      distanceM: Number(s.distanceM) || 0,
      facts: facts.filter(([, v]) => v),
      lines: s.lines.map((l) => l.detail.trim()).filter(Boolean),
      kanban: kb ? { code: kb.code, name: kb.name ?? "" } : s.kanbanId ? { code: kanbanOpts.code(s.kanbanId), name: "" } : null,
      flow: s.kanbanId ? s.kanbanFlow : null,
    };
  });

  const h = data?.head;
  const ro = !canEdit;
  const ro0 = (v: string) => <input className="field" readOnly value={v || "-"} />;
  // STEP fields by STEP TYPE (+ KANBAN TYPE); read-only values come from the picked kanban / machine / item
  const fields = (s: Step, d: Routing) => {
    const o = d.options;
    const kt = s.kanbanType;
    const sk = s.stepKind;
    const nz = (v: number | null | undefined) => (v != null ? String(v) : "-");
    const custAll = [...new Set([...customers, ...(o.kanbans ?? []).map((k) => k.customer ?? ""), d.head.customer ?? "", s.customer].filter(Boolean))].sort();
    const zoneSel = (v: string, on: (z: string) => void) => (
      <Field label="ZONE">
        {ro ? ro0(v) : <Select ariaLabel="ZONE" value={v} onChange={on} options={[{ value: "", label: "- เลือก -" }, ...[...new Set([...(o.zones ?? []).map((z) => z.code), v].filter(Boolean))].map((z) => ({ value: z, label: z }))]} />}
      </Field>
    );
    const custSel = (on: (c: string) => void) => (
      <Field label="CUSTOMER">{ro ? ro0(s.customer) : <Select ariaLabel="CUSTOMER" value={s.customer} onChange={on} options={[{ value: "", label: "- เลือก -" }, ...custAll.map((c) => ({ value: c, label: c }))]} />}</Field>
    );
    const machineBlock = () => {
      const inZone = o.machines.filter((m) => !s.zone || m.zone === s.zone);
      const names = [...new Set(inZone.map((m) => m.name).filter(Boolean))].sort();
      const nm = mn[s.k] ?? machOf(s.machine)?.name ?? "";
      return (
        <>
          {zoneSel(s.zone, (z) => { setMn((p) => { const n = { ...p }; delete n[s.k]; return n; }); edit(s.k, { zone: z, ...(s.machine && machOf(s.machine)?.zone !== z ? { machine: "" } : {}) }); })}
          <Field label="MACHINE NAME">
            {ro ? ro0(nm) : <Select ariaLabel="MACHINE NAME" value={nm} onChange={(v) => { setMn((p) => ({ ...p, [s.k]: v })); if (s.machine && machOf(s.machine)?.name !== v) edit(s.k, { machine: "" }); }} options={[{ value: "", label: "- เลือก -" }, ...names.map((x) => ({ value: x, label: x }))]} />}
          </Field>
          <Field label="MACHINE">
            <ComboBox ariaLabel="MACHINE" value={s.machine} onChange={(v) => pickMachine(s.k, v)} options={inZone.filter((m) => !nm || m.name === nm).map((m) => ({ value: m.code, label: m.code, sub: m.name }))} disabled={ro} placeholder="" mono />
          </Field>
        </>
      );
    };
    const stockSel = (v: string, on: (x: string) => void) => <ComboBox ariaLabel="STOCK" value={v} onChange={on} options={(o.stocks ?? []).map((x) => ({ value: String(x.id), label: x.code, sub: x.name ?? undefined }))} disabled={ro} placeholder="" mono />;
    const flow = s.kanbanId && (
      <div className="flex flex-wrap items-center gap-1 sm:col-span-2">
        {s.kanbanFlow === null ? (
          <span className="text-xs text-ink-soft">กดบันทึกเพื่อดู FLOW ของ Kanban นี้</span>
        ) : s.kanbanFlow.length === 0 ? (
          <span className="text-xs font-semibold text-danger">Kanban นี้ยังไม่ได้ตั้ง FLOW ที่ Kanban Management</span>
        ) : (
          s.kanbanFlow.map((f, fi) => (
            <span key={fi} className="inline-flex items-center gap-1 text-[11px] font-bold">
              {fi > 0 && <span className="text-ink-soft">→</span>}
              <span className="rounded-md bg-surface-2 px-1.5 py-0.5">
                {f.zone} › {f.point}
              </span>
            </span>
          ))
        )}
      </div>
    );
    if (!sk) return <p className="text-xs text-ink-soft sm:col-span-2">เลือก KANBAN TYPE แล้วเลือก STEP TYPE</p>;

    if (sk === "WITHDRAW") {
      const fg = s.withdrawKind === "FG";
      const [code, ...nm] = s.itemLabel.split(" · ");
      return (
        <>
          <Field label="WITHDRAW">
            <GlideSeg label="WITHDRAW" value={s.withdrawKind} ro={ro} opts={KINDS.map((k) => ({ v: k, l: k }))} onPick={(v) => edit(s.k, { withdrawKind: v, itemPartId: "", itemLabel: "", itemModel: "", packSize: 0, customer: "", kanbanId: "", kanbanFlow: null })} />
          </Field>
          {fg && custSel((c) => edit(s.k, { customer: c, itemPartId: "", itemLabel: "", itemModel: "", packSize: 0, kanbanId: "", kanbanFlow: null }))}
          <Field label={s.withdrawKind ? `PRODUCT - ${s.withdrawKind === "MAT" ? "MATERIAL" : s.withdrawKind}` : "ITEM"} note={fg && !s.customer ? "เลือก CUSTOMER ก่อน" : undefined}>
            {s.withdrawKind && (!fg || s.customer) ? (
              <ItemPicker
                kind={s.withdrawKind}
                customer={fg ? s.customer : ""}
                label={s.itemLabel}
                disabled={ro}
                onPick={(it) => edit(s.k, { itemPartId: String(it.partId), itemLabel: [it.code, it.name].filter(Boolean).join(" · "), itemModel: it.model ?? "", packSize: it.packSize ?? 0, ...(s.withdrawKind === "MAT" ? { material: it.code, partB: "" } : { partB: it.code, material: "" }) })}
              />
            ) : (
              <input className="field" readOnly />
            )}
          </Field>
          {fg && (
            <>
              <Field label="MODEL">{ro0(s.itemModel)}</Field>
              <Field label="PRODUCT CODE">{ro0(code)}</Field>
              <Field label="PRODUCT NAME">{ro0(nm.join(" · "))}</Field>
              <Field label="PACKING">{ro0(s.packSize ? String(s.packSize) : "")}</Field>
            </>
          )}
          {flow}
        </>
      );
    }
    if (isMach(sk) && kt === "SETUP") {
      const m = machOf(s.machine);
      return (
        <>
          {machineBlock()}
          <Field label="SETUP STD (MIN.)">{ro0(nz(m?.setupMin))}</Field>
          <Field label="CHANGE DIE (MIN.)">{ro0(nz(m?.changeDieMin))}</Field>
          <Field label="MACHINE SPEED">{ro0(nz(m?.speedSph))}</Field>
          {flow}
        </>
      );
    }
    if (isMach(sk) && kt === "PRODUCTION") {
      const kb = kanbanOpts.byId(s.kanbanId);
      return (
        <>
          <Field label="OUTPUT">
            <GlideSeg label="OUTPUT" value={s.output} ro={ro} opts={[{ v: "WIP", l: "WIP" }, { v: "FG", l: "FG" }] as const} onPick={(v) => edit(s.k, { output: v })} />
          </Field>
          {custSel((c) => edit(s.k, { customer: c, kanbanId: "", kanbanFlow: null }))}
          {machineBlock()}
          <Field label="MODEL">{ro0(kb?.model ?? "")}</Field>
          <Field label="PRODUCT CODE">{ro0(kb?.partA ?? "")}</Field>
          <Field label="PRODUCT NAME">{ro0(kb?.name ?? "")}</Field>
          <Field label="PACKING">{ro0(nz(kb?.perBox))}</Field>
          <Field label="CT (SEC)">{ro0(nz(kb?.cycleSec))}</Field>
          <Field label="STROKE">{ro0(nz(kb?.stroke))}</Field>
          <Field label="STROKE PCS">{ro0(nz(kb?.strokePcs))}</Field>
          <Field label="UNIT">{ro0(kb?.unit ?? "")}</Field>
          <Field label="CYCLE TIME (SEC)" error={numErr(s.cycleSec)}>
            <input className="field w-32 font-mono" inputMode="decimal" readOnly={ro} placeholder={kb?.cycleSec != null ? String(kb.cycleSec) : ""} value={s.cycleSec} onChange={(e) => edit(s.k, { cycleSec: e.target.value.replace(/[^\d.]/g, "").slice(0, 8) })} />
          </Field>
          {sk === "PARTA" && (
            <Field label="DIE NO">
              <input className="field font-mono" readOnly={ro} value={s.dieNo} maxLength={50} onChange={(e) => edit(s.k, { dieNo: e.target.value })} />
            </Field>
          )}
          <Field label="WI NO">
            <input className="field font-mono" readOnly={ro} value={s.wiNo} maxLength={50} onChange={(e) => edit(s.k, { wiNo: e.target.value })} />
          </Field>
          <Field label="PCS / BOX">
            <input className="field w-32 font-mono" inputMode="numeric" readOnly={ro} value={s.boxQty} onChange={(e) => edit(s.k, { boxQty: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
          </Field>
          {flow}
        </>
      );
    }
    if (isMach(sk)) return machineBlock(); // legacy: machine step saved without a kanban
    if (sk === "STORE")
      return (
        <>
          {zoneSel(s.zone, (z) => edit(s.k, { zone: z }))}
          <Field label="STOCK">{stockSel(s.stockId, (v) => edit(s.k, { stockId: v }))}</Field>
        </>
      );
    if (sk === "SUBCON")
      return (
        <>
          <div className="grid gap-2 sm:col-span-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">LOCATIONS • {s.locs.length}/10</span>
            {s.locs.map((l, li) => (
              <div key={l.k} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
                {zoneSel(l.zone, (z) => edit(s.k, { locs: s.locs.map((x) => (x.k === l.k ? { ...x, zone: z } : x)) }))}
                <Field label={`STOCK ${li + 1}`}>{stockSel(l.stockId, (v) => edit(s.k, { locs: s.locs.map((x) => (x.k === l.k ? { ...x, stockId: v } : x)) }))}</Field>
                {!ro && (
                  <button type="button" className="btn-ghost !px-2 !py-1 text-xs text-danger" aria-label="REMOVE LOCATION" title="REMOVE LOCATION" onClick={() => edit(s.k, { locs: s.locs.filter((x) => x.k !== l.k) })}>
                    ✕
                  </button>
                )}
              </div>
            ))}
            {!ro && s.locs.length < 10 && (
              <button type="button" className="btn-ghost w-fit !px-3 !py-1 text-xs" onClick={() => edit(s.k, { locs: [...s.locs, { k: nk(), zone: "", stockId: "" }] })}>
                + LOCATION
              </button>
            )}
          </div>
          <Field label="SUPPLIER">
            <input className="field" readOnly={ro} value={s.supplier} maxLength={100} onChange={(e) => edit(s.k, { supplier: e.target.value })} />
          </Field>
          <Field label="LEAD TIME (DAYS)">
            <input className="field w-32 font-mono" inputMode="numeric" readOnly={ro} value={s.leadDays} onChange={(e) => edit(s.k, { leadDays: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
          </Field>
        </>
      );
    if (sk === "QI")
      return (
        <>
          {zoneSel(s.zone, (z) => edit(s.k, { zone: z }))}
          <Field label="POINT" note="จุดตรวจ เพิ่มภายหลัง">
            <input className="field" disabled value={s.point} />
          </Field>
        </>
      );
    if (sk === "DELIVERY") return custSel((c) => edit(s.k, { customer: c }));
    return zoneSel(s.zone, (z) => edit(s.k, { zone: z })); // SHIPPING
  };
  const saveBtn = (cls = "") =>
    !ro && (
      <button className={`btn bg-accent ${cls}`} disabled={busy || !data || !dirty} onClick={save}>
        {busy ? "SAVING..." : dirty ? "SAVE" : "SAVED"}
      </button>
    );
  return (
    <PageBody>
      <PageHeader
        icon="/icons/ProductControl.png"
        title="PROCESS ROUTING"
        subtitle={h ? `MASTER DATA • PRODUCT STRUCTURE (BOM) • ${h.partA ?? "-"} · ${h.partName ?? ""}` : "MASTER DATA • PRODUCT STRUCTURE (BOM)"}
        actions={
          <>
            <button type="button" className="wof-back" onClick={close} aria-label="BACK" title="BACK">
              <svg viewBox="0 0 24 24" className="wof-back-ic" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m14 6-6 6 6 6" />
              </svg>
              <span>BACK</span>
            </button>
            <button type="button" className="btn-ghost" onClick={() => setMlOpen(true)} disabled={!data}>
              PREVIEW MODEL LINE
            </button>
            {saveBtn()}
          </>
        }
      />
      {!data ? (
        failed ? (
          <div className="py-10 text-center text-ink-soft">
            โหลดข้อมูลไม่สำเร็จ
            <button className="btn-ghost ml-2" onClick={() => setTick((t) => t + 1)}>
              RETRY
            </button>
          </div>
        ) : (
          <Loading compact />
        )
      ) : (
        <>
          <Reveal i={0}>
            <Panel title="PRODUCT">
              <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <Thumb src={h?.imageUrl} size={112} />
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">PART A</span>
                    <div className="font-mono text-lg font-extrabold">{h?.partA ?? "-"}</div>
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">PART NO</span>
                    <div className="font-mono text-lg font-bold">{h?.partNo ?? "-"}</div>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">PART NAME</span>
                    <div className="break-words font-semibold">{h?.partName ?? "-"}</div>
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">CUSTOMER</span>
                    <div>
                      {h?.customer ? <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent">{h.customer}</span> : "-"}
                    </div>
                  </div>
                  <Field label="PACKING">
                    <input
                      className="field w-32 font-mono"
                      inputMode="numeric"
                      readOnly={ro}
                      value={perBox}
                      onChange={(e) => {
                        setPerBox(e.target.value.replace(/\D/g, "").slice(0, 6));
                        setDirty(true);
                      }}
                    />
                  </Field>
                </div>
              </div>
            </Panel>
          </Reveal>

          <Reveal i={1}>
            <BomFlow nodes={nodes} />
          </Reveal>

          <Reveal i={2}>
            <Panel title={`ROUTING STEPS • ${steps.length}`} actions={!ro && steps.length < 100 && <button type="button" className="rounded-lg bg-white/15 px-3 py-1 text-[11px] font-extrabold transition-colors hover:bg-white/25" onClick={() => mutate((o) => [...o, blank()])}>+ ADD STEP</button>}>
              <div className="grid gap-3 p-3 md:p-4">
                {steps.length === 0 && (
                  <div className="grid justify-items-center gap-2 py-6 text-center text-ink-soft">
                    <p>ยังไม่มีขั้นตอน{ro ? "" : " กด + ADD STEP เพื่อเริ่ม"}</p>
                    {!ro && (
                      <button type="button" className="btn-ghost w-fit" onClick={defaultSteps}>
                        + DEFAULT STEPS
                      </button>
                    )}
                  </div>
                )}
                <ol className="relative grid gap-3">
                  {steps.length > 1 && <span aria-hidden className="absolute bottom-6 left-[17px] top-6 w-0.5 bg-line" />}
                  {steps.map((s, i) => {
                    const warn = missing(s);
                    const kcode = kanbanOpts.code(s.kanbanId);
                    const sum = summary(s);
                                        const moreCount = (s.condition ? 1 : 0) + (s.remark ? 1 : 0) + s.lines.length;
                    return (
                      <li key={s.k} className="relative flex gap-3">
                        <span className="z-[1] grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-extrabold text-white shadow-sm">{i + 1}</span>
                        <div className={`bom-step min-w-0 flex-1 rounded-xl border border-line bg-surface ${s.open ? "is-open" : ""}`}>
                          <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                            <button type="button" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left" aria-expanded={s.open} onClick={() => edit(s.k, { open: !s.open }, false)}>
                              <svg viewBox="0 0 24 24" className={`size-4 shrink-0 text-ink-soft transition-transform duration-200 motion-reduce:transition-none ${s.open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden>
                                <path d="M9 6l6 6-6 6" />
                              </svg>
                              {s.stepKind && (
                                <span className={`bf-${KIND_GROUP[s.stepKind] ?? "none"} rounded-md px-2 py-0.5 text-[11px] font-extrabold`} style={{ color: "var(--kc)", background: "color-mix(in srgb, var(--kc) 14%, transparent)" }}>
                                  {i + 1} · {kindName(s.stepKind)}
                                </span>
                              )}
                              <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ${TYPE_TONE[s.kanbanType] ?? "bg-surface-2 text-ink-soft"}`}>{typeName(s.kanbanType)}</span>
                              {kcode && <span className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[11px] font-bold">{kcode}</span>}
                              {s.process && <span className="truncate font-bold">{s.process}</span>}
                              {sum && <span className="truncate font-mono text-xs text-ink-soft">{sum}</span>}
                              {s.output === "FG" && <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-extrabold text-accent">FG</span>}
                              {warn && <span className="size-2.5 shrink-0 rounded-full bg-amber-500" role="img" aria-label={warn} title={warn} />}
                            </button>
                            {!ro && (
                              <div className="inline-flex items-center gap-1">
                                <button type="button" className="btn-ghost !px-2 !py-1 text-xs" title="MOVE UP" aria-label="MOVE UP" disabled={i === 0} onClick={() => move(i, -1)}>
                                  ▲
                                </button>
                                <button type="button" className="btn-ghost !px-2 !py-1 text-xs" title="MOVE DOWN" aria-label="MOVE DOWN" disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
                                  ▼
                                </button>
                                <button type="button" className="btn-ghost !px-2 !py-1 text-xs text-danger" title="REMOVE STEP" aria-label="REMOVE STEP" onClick={() => mutate((o) => o.filter((x) => x.k !== s.k))}>
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>
                          <div className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${s.open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                            <div className={s.open ? "min-h-0" : "min-h-0 overflow-hidden"} inert={!s.open}>
                              <div className="grid grid-cols-1 gap-3 border-t border-line px-3 py-3 sm:grid-cols-2">
                                {/* A · WHAT: KANBAN TYPE first, STEP TYPE follows (kinds that do not fit are greyed) */}
                                <GroupBar>WHAT</GroupBar>
                                <Field label="KANBAN" className="sm:col-span-2">
                                  <div className="flex items-center gap-2">
                                    <input className="field flex-1 font-mono" readOnly value={kcode} placeholder="ยังไม่เลือก KANBAN" aria-label="KANBAN" />
                                    {!ro && (
                                      <button type="button" className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-surface transition-colors duration-200 hover:border-accent" aria-label="ค้นหา KANBAN" onClick={() => setPickFor(s.k)}>
                                        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                                      </button>
                                    )}
                                  </div>
                                </Field>
                                <Field label="KANBAN TYPE" className="sm:col-span-2">
                                  <GlideSeg label="KANBAN TYPE" value={s.kanbanType} ro={ro} opts={KT_OPTS} onPick={(v) => pickType(s.k, v, i)} />
                                </Field>
                                <Field label={`STEP TYPE · STEP ${i + 1}`} className="sm:col-span-2">
                                  <KindTabs items={kinds.filter((t) => t.code !== "PARTB" || s.stepKind === "PARTB").map((t) => ({ value: t.code, label: t.name }))} value={s.stepKind} off={new Set(kinds.map((t) => t.code).filter((c) => !(KIND_OF[s.kanbanType] ?? []).includes(c)))} ro={ro} onPick={(v) => pickKind(s.k, v)} />
                                </Field>

                                {/* B · BY STEP TYPE */}
                                <GroupBar>{s.stepKind ? kindName(s.stepKind) : "DETAIL"}</GroupBar>
                                {fields(s, data)}
                                <Field label="PROCESS">
                                  <input className="field" readOnly={ro} value={s.process} maxLength={100} onChange={(e) => edit(s.k, { process: e.target.value })} />
                                </Field>
                                {s.stepKind && data.options.users && (
                                  <Field label="OWNER">
                                    <ComboBox ariaLabel="OWNER" value={s.ownerUser} onChange={(v) => edit(s.k, { ownerUser: v, ownerName: "" })} options={data.options.users.map((u) => ({ value: String(u.id), label: u.name }))} disabled={ro} placeholder="" />
                                  </Field>
                                )}
                                {i < steps.length - 1 && (
                                <Field label="ระยะไปขั้นถัดไป (M)" error={numErr(s.distanceM)}>
                                  <input className="field w-32 font-mono" inputMode="decimal" readOnly={ro} value={s.distanceM} onChange={(e) => edit(s.k, { distanceM: e.target.value.replace(/[^\d.]/g, "").slice(0, 8) })} />
                                </Field>
                                )}

                                {/* C · MORE (folded; opens by itself when it has content) */}
                                <button type="button" className="col-span-full flex items-center gap-2 text-left text-[11px] font-extrabold uppercase tracking-wide text-ink-soft transition-colors hover:text-accent sm:col-span-2" aria-expanded={s.more} onClick={() => edit(s.k, { more: !s.more }, false)}>
                                  <svg viewBox="0 0 24 24" className={`size-3.5 transition-transform duration-200 motion-reduce:transition-none ${s.more ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden>
                                    <path d="M9 6l6 6-6 6" />
                                  </svg>
                                  MORE
                                  {moreCount > 0 && <span className="rounded-full bg-accent-soft px-1.5 text-accent">{moreCount}</span>}
                                </button>
                                <div className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none sm:col-span-2 ${s.more ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                                  <div className={`${s.more ? "min-h-0" : "min-h-0 overflow-hidden"}`} inert={!s.more}>
                                    <div className="grid gap-3">
                                      <Field label="CONDITION">
                                        <textarea className="field min-h-[64px]" readOnly={ro} value={s.condition} maxLength={1000} onChange={(e) => edit(s.k, { condition: e.target.value })} />
                                      </Field>
                                      <Field label="REMARK">
                                        <input className="field" readOnly={ro} value={s.remark} maxLength={500} onChange={(e) => edit(s.k, { remark: e.target.value })} />
                                      </Field>
                                      <div className="grid gap-2">
                                        <span className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">DETAIL</span>
                                        {s.lines.map((l) => (
                                          <div key={l.k} className="flex items-center gap-2">
                                            <input className="field flex-1" readOnly={ro} aria-label="DETAIL" value={l.detail} maxLength={500} onChange={(e) => edit(s.k, { lines: s.lines.map((x) => (x.k === l.k ? { ...x, detail: e.target.value } : x)) })} />
                                            {!ro && (
                                              <button type="button" className="btn-ghost !px-2 !py-1 text-xs text-danger" aria-label="REMOVE DETAIL" title="REMOVE DETAIL" onClick={() => edit(s.k, { lines: s.lines.filter((x) => x.k !== l.k) })}>
                                                ✕
                                              </button>
                                            )}
                                          </div>
                                        ))}
                                        {!ro && s.lines.length < 50 && (
                                          <button type="button" className="btn-ghost w-fit !px-3 !py-1 text-xs" onClick={() => edit(s.k, { lines: [...s.lines, { k: nk(), detail: "" }] })}>
                                            + DETAIL
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {!ro && (
                  <div className="flex flex-wrap items-center gap-2">
                    {steps.length < 100 && (
                      <button type="button" className="btn-ghost w-fit" onClick={() => mutate((o) => [...o, blank()])}>
                        + ADD STEP
                      </button>
                    )}
                    {/* second SAVE at the bottom: long routings need no scroll back up */}
                    {saveBtn("ml-auto")}
                  </div>
                )}
              </div>
            </Panel>
          </Reveal>
        </>
      )}
      {pickFor != null && (
        <KanbanPicker open kanbans={data?.options.kanbans ?? []} initialType={steps.find((x) => x.k === pickFor)?.kanbanType ?? ""} onPick={(kb) => pickKanban(pickFor, kb as KanbanOpt, steps.findIndex((x) => x.k === pickFor))} onClose={() => setPickFor(null)} />
      )}
      {mlOpen && <BomModelLine steps={steps.map((x) => ({ machine: x.machine, zone: x.zone }))} zones={zm.data?.zones ?? []} layoutItems={zm.layout?.items ?? null} onClose={() => setMlOpen(false)} />}
    </PageBody>
  );
}

// ITEM search (type a code or name): own list because the server does the word-split search (top 30) · results drop in below the box
function ItemPicker({ kind, customer, label, disabled, onPick }: { kind: string; customer: string; label: string; disabled: boolean; onPick: (it: Item) => void }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [list, setList] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const q = useDebounced(text.trim(), 250);
  useEffect(() => {
    if (!typing) return;
    let live = true;
    api<Item[]>("/master/bom/items", { query: { kind, q, ...(customer ? { customer } : {}) } }) // customer: FG = that customer's PART A (assumes the BOM items endpoint takes it like /kanban/items)
      .then((r) => live && setList(r))
      .catch(() => live && setList([]))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [kind, customer, q, typing]);
  return (
    <div className="relative">
      <input
        className="field"
        aria-label="ITEM"
        readOnly={disabled}
        value={typing ? text : label}
        onFocus={() => {
          setText("");
          setTyping(true);
          setLoading(true);
        }}
        onBlur={() => setTimeout(() => setTyping(false), 150)}
        onChange={(e) => {
          setText(e.target.value);
          setLoading(true);
        }}
      />
      {typing && !disabled && (
        <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-line bg-surface p-1 shadow-lg" role="listbox">
          {list.length === 0 && <li className="px-3 py-2 text-xs text-ink-soft">{loading ? "กำลังค้นหา..." : "ไม่พบรายการ"}</li>}
          {list.map((it) => (
            <li key={it.partId}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="flex w-full items-baseline gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-surface-2"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(it);
                  setTyping(false);
                }}
              >
                <span className="font-mono font-bold">{it.code}</span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{it.name}</span>
                {it.packSize ? <span className="text-[11px] font-bold text-ink-soft">x{it.packSize}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
