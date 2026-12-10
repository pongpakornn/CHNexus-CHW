"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, PageBody, PageHeader } from "@/components/layout/Page";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { stationOnly } from "@/lib/menu";
import { Select } from "@/components/dropdowns/Select";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { useDialogs } from "@/components/modals/Dialogs";
import { PdfPages } from "@/components/files/PdfPages";
import { DocPop } from "@/components/files/DocPop";
import { useToast } from "@/components/notifications/Toasts";
import { api, ApiError } from "@/lib/api";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { n0, PartImg, Rise, SETUP_TYPE, TypePill } from "../shared";
import { ReasonPicker, type Ask, type Reason } from "./ReasonPicker";
import "./workstation.css";

// 🏭 PRODUCTION › หน้างาน (WORKSTATION) · one screen = one flow POINT (zone workstation / FINAL) · API api/mfg/workstation (PLAN-production-floor.md S5 / S7)
//   station account = locked to its point · operator scans the employee card first · 1 Kanban = 1 box = perBox pcs, FG: FINAL +1 pc · in-line point = whole box in one press (server rule) · NG / REPAIR / BREAK / CHANGEOVER ask a reason (ReasonPicker)
//   every POST returns the full view = replaces local state · timers = server `since` + clock offset (serverNow), no drift
type Mode = "IDLE" | "RUN" | "BREAK" | "REPAIR" | "CHANGEOVER";
type Point = { code: string; zone: string; name: string | null; kind: "WORKSTATION" | "FINAL" };
type WCard = {
  cardId: number;
  orderId: number;
  no: number;
  total: number;
  kanbanCode: string;
  name: string;
  partId: number | null;
  partA: string | null;
  perBox: number;
  plannedStart: string | null;
  kanbanType: string;
  stepSeq: number;
  steps: number;
  at: string | null;
  atStore: boolean;
  next: string | null;
  fg: number;
  ng: number;
  // ASSIGN = step of this zone without a machine yet (หัวหน้ามอบหมายเครื่อง) - not workable
  state: "WORK" | "WAIT" | "BUFFER" | "ASSIGN";
  dispatchTo: number | null;
  dispatchPoint: string | null;
  // pcs counted / a point runs it · recall = เรียกกลับ allowed (dispatched / assigned, not started)
  started: boolean;
  recall: boolean;
};
type Detail = {
  point: Point;
  cards: WCard[];
  // kind = what the running time is logged as (RUN on a SETUP card = CHANGEOVER)
  state: { mode: Mode; since: string | null; reason: string | null; cardId: number | null; kind?: Mode };
  serverNow: string;
  stats: { run: number; brk: number; repair: number; changeover: number; idle: number; fg: number; ng: number; boxes: number };
};
type Operator = { userId: string; name: string; position: string | null; since: string } | null;
type View = { detail: Detail; operator: Operator; can: { use: boolean; assign: boolean } };
type Held = { code: string; view: View; off: number };
type Me = { station: { point: string; zone: string } | null; points: Point[] };
type Doc = { docId: number; contentType: string; fileName: string; version: number };
type Slot = { docType: string; current: Doc | null; files?: Doc[] };

const DOCS = [
  { value: "QPOINT", label: "Q-POINT" },
  { value: "WI_OP", label: "WI - การปฏิบัติงาน" },
  { value: "WI_ABN", label: "WI - สิ่งผิดปกติ" },
  { value: "SKILL", label: "OPERATOR SKILL" },
  { value: "PACKING", label: "PACKING STANDARD" },
];
// point picker: ZONE first, then the points inside it · both type-to-search (100+ points do not fit one list)
const zoneKey = (p: Point) => (p.kind === "FINAL" ? "FINAL" : p.zone);
function PointPicker({ points, value, onPick, compact }: { points: Point[]; value: string; onPick: (code: string) => void; compact?: boolean }) {
  const cur = points.find((p) => p.code === value);
  const [zone, setZone] = useState(cur ? zoneKey(cur) : "");
  const zones = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of points) m.set(zoneKey(p), (m.get(zoneKey(p)) ?? 0) + 1);
    return [...m].sort((a, b) => (a[0] === "FINAL" ? 1 : b[0] === "FINAL" ? -1 : a[0].localeCompare(b[0]))).map(([z, n]) => ({ value: z, label: z === "FINAL" ? "FINAL" : `ZONE ${z}`, sub: `${n} จุด` }));
  }, [points]);
  const inZone = useMemo(() => points.filter((p) => zoneKey(p) === zone).map((p) => ({ value: p.code, label: p.code, sub: p.name ?? undefined })), [points, zone]);
  const pickZone = (z: string) => {
    if (!z) return;
    setZone(z);
    const list = points.filter((p) => zoneKey(p) === z);
    if (list.length === 1) onPick(list[0].code);   // one point in the zone = open it right away
  };
  return (
    <div className={`grid gap-2 ${compact ? "grid-cols-1" : "sm:grid-cols-2"}`}>
      <ComboBox value={zone} onChange={pickZone} ariaLabel="ZONE" options={zones} placeholder="1) เลือก ZONE" />
      <ComboBox value={cur && zoneKey(cur) === zone ? value : ""} onChange={(v) => v && onPick(v)} ariaLabel="จุดงาน" options={inZone} disabled={!zone} placeholder={zone ? "2) เลือกจุดงานใน ZONE นี้" : "เลือก ZONE ก่อน"} />
    </div>
  );
}
const fmt = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
const C = { run: "var(--success)", brk: "var(--warning)", repair: "var(--danger)", co: "var(--info)", idle: "var(--ink-soft)" };
const STRIP_KEY = "ws-strip-open";
const POINT_KEY = "ws-point";
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
// randomUUID needs https; the LAN runs on http -> build a v4 id from getRandomValues
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
// scanner keys typed while the Thai layout is on: rebuild the US character from the physical key (e.code)
const US: Record<string, [string, string]> = { Minus: ["-", "_"], Equal: ["=", "+"], Semicolon: [";", ":"], Quote: ["'", '"'], Comma: [",", "<"], Period: [".", ">"], Slash: ["/", "?"], Backquote: ["`", "~"], BracketLeft: ["[", "{"], BracketRight: ["]", "}"], Backslash: ["\\", "|"], Space: [" ", " "] };
function usChar(code: string, shift: boolean) {
  if (/^Key[A-Z]$/.test(code)) return shift ? code[3] : code[3].toLowerCase();
  if (/^Digit\d$/.test(code)) return shift ? ")!@#$%^&*("[Number(code[5])] : code[5];
  return US[code]?.[shift ? 1 : 0] ?? null;
}
const stateText = (c: WCard) => (c.state === "WORK" ? (c.fg > 0 ? "กำลังผลิต" : "พร้อมผลิต") : c.state === "ASSIGN" ? "รอหัวหน้ามอบหมายเครื่อง" : "รอสั่งผลิต");
const stateColor = (c: WCard) => (c.state === "WORK" ? (c.fg > 0 ? C.run : C.co) : C.brk);
const time = (s: string | null) => (s ? new Date(s).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) : "-");

function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const r = 15.9155;
  let acc = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 42 42" className="size-28 shrink-0 -rotate-90" role="img" aria-label="สัดส่วนเวลา">
        <circle cx="21" cy="21" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="6" />
        {total > 0 &&
          parts.map((p) => {
            const pct = (p.value / total) * 100;
            const el = <circle key={p.label} cx="21" cy="21" r={r} fill="none" stroke={p.color} strokeWidth="6" strokeDasharray={`${pct} ${100 - pct}`} strokeDashoffset={-acc} />;
            acc += pct;
            return el;
          })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-xs font-semibold">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="flex-1 truncate text-ink-soft">{p.label}</span>
            <span className="font-mono">{fmt(p.value)}</span>
            <span className="w-9 text-right font-mono">{total ? Math.round((p.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Key = ({ k }: { k: string }) => <kbd>{k}</kbd>;

/** box of one Kanban card: pieces fill from the bottom (transform / opacity only) · big boxes = one fill bar */
const BoxView = memo(function BoxView({ fg, ng, perBox }: { fg: number; ng: number; perBox: number }) {
  const full = fg >= perBox;
  const cols = perBox <= 20 ? 5 : 10;
  const rows = Math.ceil(perBox / cols);
  return (
    <div className="flex items-center gap-4">
      <div className={`ws-box ${full ? "is-full" : ""}`} aria-hidden>
        {perBox <= 60 ? (
          <div className="ws-pcs" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
            {Array.from({ length: rows * cols }, (_, i) => {
              const rank = (rows - 1 - Math.floor(i / cols)) * cols + (i % cols);
              return rank < perBox ? <span key={i} className={`ws-pc ${rank < fg ? "is-on" : ""}`} /> : <span key={i} />;
            })}
          </div>
        ) : (
          <div className="ws-fill" style={{ transform: `scaleY(${Math.min(1, fg / perBox)})` }} />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">BOX</p>
        <p className="font-mono text-3xl font-extrabold leading-none" style={{ color: full ? C.run : "var(--ink)" }}>
          {n0(fg)} <span className="text-lg text-ink-soft">/ {n0(perBox)} PCS</span>
        </p>
        <p className="mt-1 font-mono text-xs font-bold" style={{ color: ng ? C.repair : "var(--ink-soft)" }}>NG {n0(ng)} PCS · ไม่นับลงกล่อง</p>
      </div>
    </div>
  );
});

// cards of one order at the same step and state, not started = ONE stacked card "x N ใบ" (100 cards = 1 press) · started cards stay alone
type WStack = { key: string; cards: WCard[] };
const stackKey = (c: WCard) => (c.started ? `c${c.cardId}` : `${c.orderId}|${c.stepSeq}|${c.state}|${c.dispatchTo}|${c.recall}`);
function stacksOf(cards: WCard[]): WStack[] {
  const m = new Map<string, WStack>();
  for (const c of cards) {
    const k = stackKey(c);
    const s = m.get(k);
    if (s) s.cards.push(c);
    else m.set(k, { key: k, cards: [c] });
  }
  return [...m.values()];
}
const ofCards = (s: WStack) => (s.cards.length > 1 ? `${s.cards.length} ใบ (ใบที่ ${s.cards[0].no}–${s.cards[s.cards.length - 1].no}/${s.cards[0].total})` : `ใบที่ ${s.cards[0].no}/${s.cards[0].total}`);

type StripProps = { s: WStack; on: boolean; canAssign: boolean; canRecall: boolean; onPick: (id: number) => void; onDispatch: (s: WStack) => void; onRecall: (s: WStack) => void; onAssign: (c: WCard) => void };
const StripCard = memo(
  function StripCard({ s, on, canAssign, canRecall, onPick, onDispatch, onRecall, onAssign }: StripProps) {
  const c = s.cards[0];
  const n = s.cards.length;
  const color = stateColor(c);
  return (
    <li className={`ws-sc ${on ? "is-on" : ""}`} data-card={c.cardId}>
      {n > 1 && <span className="ws-sc-x">x{n} ใบ</span>}
      <button type="button" className="ws-sc-hit" aria-pressed={on} onClick={() => onPick(c.cardId)}>
        <span className="ws-sc-img">
          <PartImg partId={c.partId} className="size-full !text-2xl" />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <b className="flex items-center gap-1.5 truncate font-mono text-sm" style={{ color: "var(--info)" }}>{c.kanbanCode}{c.kanbanType === SETUP_TYPE && <TypePill type={SETUP_TYPE} className="!px-1.5 !py-0 !text-[10px]" />}</b>
          <span className="block truncate text-xs font-semibold">{c.partA ?? c.name}</span>
          <span className="block font-mono text-[11px] text-ink-soft">{n > 1 ? `ใบที่ ${c.no}–${s.cards[n - 1].no}/${c.total}` : `ใบที่ ${c.no}/${c.total}`} · {time(c.plannedStart)}</span>
        </span>
      </button>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-6 items-center gap-1.5 truncate rounded-full px-2 text-[11px] font-bold" style={{ color: `color-mix(in srgb, ${color} 70%, #000)`, background: `color-mix(in srgb, ${color} 12%, var(--surface))` }}>
          <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
          {stateText(c)}{c.state === "BUFFER" ? ` · ${c.at}` : ""}
        </span>
        <span className="font-mono text-[11px] font-bold text-ink-soft">{c.fg}/{c.perBox}</span>
      </div>
      {canAssign && c.state === "ASSIGN" && (
        <button type="button" className="ws-btn ws-sc-go" style={{ "--c": "var(--info)" } as React.CSSProperties} onClick={() => onAssign(c)}>
          มอบหมายให้เครื่องนี้{n > 1 && ` · ใบที่ ${c.no}`}
        </button>
      )}
      {canAssign && c.dispatchTo && (
        <button type="button" className="ws-btn ws-sc-go" style={{ "--c": C.brk } as React.CSSProperties} onClick={() => onDispatch(s)}>
          สั่งผลิต{n > 1 && ` ทั้งหมด ${n} ใบ`} → {c.dispatchPoint}
        </button>
      )}
      {canRecall && c.recall && (
        <button type="button" className="ws-btn ws-sc-go" style={{ "--c": "var(--ink-soft)" } as React.CSSProperties} onClick={() => onRecall(s)}>
          เรียกกลับ{n > 1 && ` ทั้งหมด ${n} ใบ`}
        </button>
      )}
    </li>
  );
  },
  // live: a stack is a new array each answer, its cards keep their objects (mergeByKey) -> re-render only stacks that changed
  (a, b) =>
    a.on === b.on && a.canAssign === b.canAssign && a.canRecall === b.canRecall && a.onPick === b.onPick && a.onDispatch === b.onDispatch && a.onRecall === b.onRecall && a.onAssign === b.onAssign &&
    a.s.cards.length === b.s.cards.length && a.s.cards.every((c, i) => c === b.s.cards[i]),
);

/** documents of the selected card's part · Q-POINT first · several files of one type = 1 / 2 / 3 chips · PREVIEW = only the sheet over the screen */
const DocViewer = memo(function DocViewer({ partId, partLabel }: { partId: number | null; partLabel: string }) {
  const [type, setType] = useState("QPOINT");
  const [slots, setSlots] = useState<{ partId: number; rows: Slot[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (!partId) return;
    let live = true;
    api<Slot[]>(`/mfg/workstation/docs/${partId}`)
      .then((rows) => live && (setSlots({ partId, rows }), setErr(null), setIdx(0)))
      .catch((e) => live && setErr((e as Error).message));
    return () => { live = false; };
  }, [partId]);
  const slot = slots?.partId === partId ? slots.rows.find((s) => s.docType === type) : undefined;
  const files = useMemo(() => (slot ? (slot.files?.length ? slot.files : slot.current ? [slot.current] : []) : null), [slot]);
  const doc = files === null ? undefined : (files[Math.min(idx, files.length - 1)] ?? null);
  const label = DOCS.find((d) => d.value === type)?.label ?? type;
  const srcOf = (d: Doc) => `/api/mfg/workstation/docs/file/${d.docId}`;
  const popFiles = useMemo(() => (pop && files ? files.map((d) => ({ key: d.docId, src: `/api/mfg/workstation/docs/file/${d.docId}`, isPdf: d.contentType === "application/pdf", name: d.fileName })) : null), [pop, files]);
  const closePop = useCallback(() => setPop(false), []);
  return (
    <Card
      title={`DOCUMENT · ${label}`}
      clip={false}
      bodyClass="p-3"
      actions={
        <div className="flex items-center gap-2">
          <div className="w-52">
            <Select value={type} onChange={(v) => { setType(v); setIdx(0); }} ariaLabel="ชนิดเอกสาร" options={DOCS} />
          </div>
          <button type="button" className="ws-btn !min-h-10 !py-2 text-xs" style={{ "--c": "var(--info)" } as React.CSSProperties} disabled={!doc} onClick={() => setPop(true)}>
            PREVIEW
          </button>
        </div>
      }
    >
      {!partId ? (
        <Empty>เลือกการ์ดจาก KANBAN BOARD เพื่อดูเอกสารของชิ้นงาน</Empty>
      ) : err ? (
        <Empty>{err}</Empty>
      ) : doc === undefined ? (
        <Loading />
      ) : !doc ? (
        <Empty>ยังไม่มีเอกสาร {label} ของชิ้นงาน {partLabel} · เพิ่มได้ที่ Master Data › Document Control</Empty>
      ) : (
        <>
          {files && files.length > 1 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="ไฟล์เอกสาร">
              {files.map((d, k) => (
                <button key={d.docId} type="button" role="tab" aria-selected={d.docId === doc.docId} title={d.fileName} onClick={() => setIdx(k)}
                  className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${d.docId === doc.docId ? "bg-[#2563eb] text-white shadow" : "bg-[#eef2ff] text-[#2563eb] hover:bg-[#dbe4ff]"}`}>
                  ไฟล์ {k + 1}
                </button>
              ))}
            </div>
          )}
          {doc.contentType === "application/pdf" ? (
            <PdfPages key={doc.docId} src={srcOf(doc)} fit="page" className="h-[62vh] min-h-80" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={srcOf(doc)} alt={doc.fileName} className="mx-auto h-[62vh] min-h-80 w-full object-contain" />
          )}
        </>
      )}
      <DocPop files={popFiles} start={Math.max(0, files?.findIndex((d) => d.docId === doc?.docId) ?? 0)} title={`${label} · ${partLabel}`} onClose={closePop} />
    </Card>
  );
});

/** exit หน้างาน: red round icon like the header Logout (.logout-btn) · station-only user = logout, others = back to /systems */
function ExitButton({ className = "" }: { className?: string }) {
  const { me, logout } = useAuth();
  const router = useRouter();
  const out = !!me && stationOnly(me.can);
  return (
    <button type="button" className={`logout-btn ${className}`} title="ออกจากหน้างาน" aria-label="ออกจากหน้างาน" onClick={() => (out ? logout() : router.push("/systems"))}>
      <span className="logout-ico"><Icon name="logout" className="size-5" /></span>
      <span className="logout-txt">ออกจากหน้างาน</span>
    </button>
  );
}

/** ย้อนกลับ: back to the page before หน้างาน (or the launcher) · hidden for station-only users (no other page) */
function BackButton() {
  const { me } = useAuth();
  const router = useRouter();
  if (!me || stationOnly(me.can)) return null;
  return (
    <button type="button" className="ws-btn h-10 min-w-28 text-sm" style={{ "--c": "var(--ink-soft)" } as React.CSSProperties} onClick={() => (window.history.length > 1 ? router.back() : router.push("/systems"))}>
      ← ย้อนกลับ
    </button>
  );
}

/** full-screen employee ID / card scan: scanner types + Enter · Thai layout keys rebuilt from e.code */
function ScanGate({ point, points, canPick, onPick, onScan, onCancel }: { point: Point; points: Point[]; canPick: boolean; onPick: (code: string) => void; onScan: (qr: string) => Promise<string | null>; onCancel?: () => void }) {
  const [v, setV] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const submit = async () => {
    const qr = v.trim();
    if (!qr || busy) return;
    setBusy(true);
    const err = await onScan(qr);
    setBusy(false);
    setV("");
    setMsg(err);
    ref.current?.focus();
  };
  return (
    <div className="ws-gate" role="dialog" aria-modal="true" aria-label="สแกนบัตรพนักงาน" onMouseDown={(e) => e.target === e.currentTarget && ref.current?.focus()}>
      <div className="ws-gate-box">
        <ExitButton className="ws-gate-exit" />
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-soft">{point.kind === "FINAL" ? "FINAL" : `ZONE ${point.zone}`}</p>
        <p className="font-mono text-2xl font-extrabold">{point.code}</p>
        {canPick && (
          <div className="mx-auto mt-3 w-full max-w-sm text-left">
            <PointPicker points={points} value={point.code} onPick={onPick} compact />
          </div>
        )}
        <div className="ws-gate-icon" aria-hidden>🪪</div>
        <p className="text-xl font-extrabold">รหัสพนักงาน</p>
        <p className="text-sm text-ink-soft">กรอกรหัสพนักงาน แล้วกด ยืนยัน เพื่อเริ่มงานที่จุดนี้ (หรือสแกน QR บนบัตร)</p>
        <input
          ref={ref}
          autoFocus
          value={v}
          disabled={busy}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.code === "Enter" || e.code === "NumpadEnter" || e.key === "Enter") {
              e.preventDefault();
              submit();
              return;
            }
            if (e.key.length === 1 && /[^\x20-\x7e]/.test(e.key)) {
              const ch = usChar(e.code, e.shiftKey);
              if (ch) {
                e.preventDefault();
                setV((x) => x + ch);
              }
            }
          }}
          autoComplete="off"
          spellCheck={false}
          aria-label="รหัสพนักงาน"
          placeholder="รหัสพนักงาน"
          className="field mt-4 h-12 w-full text-center font-mono text-lg"
        />
        <p className="mt-2 min-h-5 text-sm font-bold" style={{ color: C.repair }} role="alert">{msg}</p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <BackButton />
          {onCancel && (
            <button type="button" className="ws-btn h-10 min-w-28 text-sm" style={{ "--c": "var(--ink-soft)" } as React.CSSProperties} onClick={onCancel}>ยกเลิก</button>
          )}
          <button type="button" className="ws-btn is-solid h-10 min-w-36 text-sm" style={{ "--c": "var(--accent)" } as React.CSSProperties} disabled={busy || !v.trim()} onClick={submit}>ยืนยัน</button>
        </div>
      </div>
    </div>
  );
}

export default function Workstation() {
  const toast = useToast();
  const dlg = useDialogs();
  const { me: auth } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [meErr, setMeErr] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [err, setErr] = useState<{ code: string; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selId, setSelId] = useState<number | null>(null);
  const [stripOpen, setStripOpen] = useState(true);
  const [scanAgain, setScanAgain] = useState(false);
  // reason picker: n = key (fresh picker per open), kept mounted while closing for the exit animation
  const [ask, setAsk] = useState<{ kind: Ask; n: number; open: boolean }>({ kind: "NG", n: 0, open: false });
  const [reasons, setReasons] = useState<Reason[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const reqId = useRef(0);
  const pending = useRef<{ cardId: number; result: string; key: string; reason?: number } | null>(null);
  // read inside stable callbacks (strip cards stay memoized while a POST runs)
  const busyRef = useRef(false);
  const fullRef = useRef(false);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  // station account = its own point · others: last point of this device, else the first one
  const code = me?.station?.point ?? (pick && me?.points.some((p) => p.code === pick) ? pick : (me?.points[0]?.code ?? null));

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      setStripOpen(store.get(STRIP_KEY) !== "0");
      setPick(store.get(POINT_KEY));
      api<Me>("/mfg/workstation/me").then(setMe, (e) => setMeErr((e as Error).message));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // live / GET answers merge card objects (unchanged cards keep their object -> memo rows skip render) + flash the changed ones
  const accept = useCallback((c: string, v: View) => {
    setHeld((prev) => {
      const old = prev?.code === c ? prev.view.detail.cards : [];
      if (old.length) flashKeys(changedKeys(old, v.detail.cards, (x) => x.cardId), "data-card");
      const cards = mergeByKey(old, v.detail.cards, (x) => x.cardId);
      return { code: c, view: { ...v, detail: { ...v.detail, cards } }, off: Date.parse(v.detail.serverNow) - Date.now() };
    });
  }, []);

  const load = useCallback(
    async (c: string) => {
      const id = ++reqId.current;
      try {
        const v = await api<View>("/mfg/workstation/point", { query: { code: c } });
        if (id !== reqId.current) return; // an older answer arrived after a newer one / after a POST
        accept(c, v);
        setErr(null);
      } catch (e) {
        if (id === reqId.current) setErr({ code: c, msg: (e as Error).message });
      }
    },
    [accept],
  );

  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => load(code), 0);
    return () => clearTimeout(t);
  }, [code, load]);
  // other screens / tablets changed something: refresh quietly (not while our own POST is in flight)
  useLive(["kanban"], () => {
    if (busy || !code) return;
    return load(code);
  });

  const cur = held?.code === code ? held : null;
  const view = cur?.view ?? null;
  const d = view?.detail ?? null;
  const cards = useMemo(() => d?.cards ?? [], [d]);
  const work = useMemo(() => cards.filter((c) => c.state === "WORK"), [cards]);
  const stacks = useMemo(() => stacksOf(cards), [cards]);
  const sel = cards.find((c) => c.cardId === selId) ?? cards.find((c) => c.cardId === d?.state.cardId) ?? work[0] ?? cards[0] ?? null;
  const canUse = view?.can.use === true && !!view.operator;
  const lock = busy || !canUse;
  const mode = d?.state.mode ?? "IDLE";
  const since = d?.state.since ? Date.parse(d.state.since) : null;
  const el = since !== null && cur ? Math.max(0, Math.floor((now + cur.off - since) / 1000)) : 0;
  const tmode = d?.state.kind ?? mode;
  const live = (m: Mode) => (tmode === m ? el : 0);
  // server stats already include the running mode up to serverNow: add only the seconds since that response
  const elAtServer = since !== null && d ? Math.max(0, Math.floor((Date.parse(d.serverNow) - since) / 1000)) : 0;
  const grow = (m: Mode) => (tmode === m ? Math.max(0, el - elAtServer) : 0);
  const workable = sel?.state === "WORK";

  const post = useCallback(
    async (path: string, body?: unknown): Promise<View | null> => {
      if (!code || busy) return null;
      setBusy(true);
      reqId.current++; // drop pending GETs
      try {
        const v = await api<View>(`/mfg/workstation/${path}`, { method: "POST", body, query: { code } });
        accept(code, v);
        return v;
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
        if (e instanceof ApiError && e.status === 403) load(code);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [code, busy, accept, toast, load],
  );

  const pickPoint = useCallback((c: string) => {
    setPick(c);
    setSelId(null);
    store.set(POINT_KEY, c);
  }, []);
  const toggleStrip = () => {
    setStripOpen((o) => {
      store.set(STRIP_KEY, o ? "0" : "1");
      return !o;
    });
  };
  const scan = async (qr: string): Promise<string | null> => {
    if (!code) return null;
    try {
      const v = await api<View>("/mfg/workstation/session", { method: "POST", body: { qr }, query: { code } });
      accept(code, v);
      setScanAgain(false);
      toast.show("OPERATOR", `${v.operator?.name ?? ""} เข้าทำงานที่ ${code}`, "ok");
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  const logout = async () => {
    if (!(await dlg.confirm({ title: "LOGOUT", message: `ออกจากการทำงานที่จุด ${code} ?`, ok: "LOGOUT" }))) return;
    if (await post("logout")) toast.show("LOGOUT", "ออกจากการทำงานแล้ว · สแกนบัตรเพื่อเริ่มงานใหม่", "ok");
  };
  const onPick = useCallback((id: number) => setSelId(id), []);
  // หัวหน้า: one confirm + one POST per press · busy is taken BEFORE the dialog (double click = one send; the API re-checks every card under lock too)
  const supervise = useCallback(
    async (title: string, message: string, send: () => Promise<{ message: string }>, danger = false) => {
      if (!code || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        if (!(await dlg.confirm({ title, message, ok: title, danger }))) return;
        toast.show(title, (await send()).message, "ok");
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      } finally {
        busyRef.current = false;
        setBusy(false);
        load(code);
      }
    },
    [dlg, toast, code, load],
  );
  // สั่งผลิต: one card, or the whole stack in one transaction
  const onDispatch = useCallback(
    (s: WStack) => {
      const c = s.cards[0];
      if (!c.dispatchTo) return;
      supervise("สั่งผลิต", `ส่งการ์ด ${c.kanbanCode} ${ofCards(s)} ไปผลิตที่ ${c.dispatchPoint} ?`, () =>
        s.cards.length > 1
          ? api(`/mfg/kanban/orders/${c.orderId}/dispatch`, { method: "POST", body: { fromStep: c.stepSeq, toStep: c.dispatchTo, cardIds: s.cards.map((x) => x.cardId) } })
          : api(`/mfg/kanban/cards/${c.cardId}/dispatch`, { method: "POST", body: { toStep: c.dispatchTo } }),
      );
    },
    [supervise],
  );
  // เรียกกลับ: back to the buffer / queue while not started
  const onRecall = useCallback(
    (s: WStack) => {
      const c = s.cards[0];
      supervise(
        "เรียกกลับ",
        `เรียกการ์ด ${c.kanbanCode} ${ofCards(s)} กลับไปที่เดิม (BUFFER / QUEUE) ? ทำได้เฉพาะใบที่ยังไม่เริ่มผลิต`,
        () =>
          s.cards.length > 1
            ? api(`/mfg/kanban/orders/${c.orderId}/recall`, { method: "POST", body: { step: c.stepSeq, cardIds: s.cards.map((x) => x.cardId) } })
            : api(`/mfg/kanban/cards/${c.cardId}/recall`, { method: "POST" }),
        true,
      );
    },
    [supervise],
  );

  // หัวหน้ามอบหมายการ์ดที่ยังไม่มีเครื่อง ให้จุดที่เปิดอยู่
  const onAssign = useCallback(
    (c: WCard) =>
      supervise("ASSIGN", `มอบหมายการ์ด ${c.kanbanCode} ใบที่ ${c.no}/${c.total} ให้เครื่อง ${code} ?`, () =>
        api(`/mfg/kanban/cards/${c.cardId}/assign`, { method: "POST", body: { pointCode: code } }),
      ),
    [supervise, code],
  );

  const start = async () => {
    if (!sel || !workable) return;
    if (await post("start", { cardId: sel.cardId })) toast.show("START", `เริ่มงาน ${sel.kanbanCode} ใบที่ ${sel.no}/${sel.total}`, "ok");
  };
  const openAsk = (kind: Ask) => {
    setAsk((a) => ({ kind, n: a.n + 1, open: true }));
    if (!reasons) api<Reason[]>("/mfg/workstation/reasons").then(setReasons, (e) => toast.show("ERROR", (e as Error).message, "error"));
  };
  const closeAsk = () => setAsk((a) => ({ ...a, open: false }));
  const update = async (result: "FG" | "NG", why?: Reason) => {
    if (!sel || !workable || mode !== "RUN" || fullRef.current) return;
    const c = sel;
    // no confirm (นนท์ 2026-12-06): FG updates at once · fullRef = one press one POST (a 2nd F / click before `busy` re-renders is dropped)
    fullRef.current = true;
    let v: View | null;
    try {
      // one key per intended press: a failed / timed-out press is retried with the same key -> the server counts it once
      const pk = pending.current;
      const reqKey = pk && pk.cardId === c.cardId && pk.result === result && pk.reason === why?.id ? pk.key : uuid();
      pending.current = { cardId: c.cardId, result, key: reqKey, reason: why?.id };
      v = await post("update", { cardId: c.cardId, result, reqKey, reasonId: why?.id });
    } finally {
      fullRef.current = false;
    }
    if (!v) return;
    pending.current = null;
    const after = v.detail.cards.find((x) => x.cardId === c.cardId);
    if (result === "NG") return toast.show("NG +1", `${c.kanbanCode} ใบที่ ${c.no} · NG ${after?.ng ?? c.ng + 1} ชิ้น (ไม่นับลงกล่อง)\n${why?.reason ?? ""}`, "error");
    if (after && after.state === "WORK") return;
    // box full: the card left this point (buffer / waits for สั่งผลิต) -> next card is picked by itself
    setSelId(null);
    const where = c.stepSeq >= c.steps ? "ครบทุกจุดแล้ว" : `ไปรอที่ ${c.next} · รอสั่งผลิต`;
    toast.show(c.kanbanType === SETUP_TYPE ? "SETUP เสร็จ" : `กล่องครบ ${c.perBox}/${c.perBox} PCS`, `${c.kanbanCode} ใบที่ ${c.no}/${c.total} · ${where}`, "ok");
  };
  const setMode = async (m: Exclude<Mode, "IDLE">, text: string, kind: "ok" | "warn" | "error", why?: Reason | null) => {
    if (await post("mode", { mode: m, reasonId: why?.id })) toast.show(m, why ? `${text}\n${why.reason}` : text, kind);
  };
  const toggleBreak = () => (mode === "BREAK" ? setMode("RUN", "เริ่มงานต่อ", "ok") : mode === "RUN" ? openAsk("BREAK") : undefined);
  const toggleCo = () => (mode === "CHANGEOVER" ? setMode("RUN", "เปลี่ยนรุ่นเสร็จ", "ok") : mode === "RUN" ? openAsk("CHANGEOVER") : undefined);
  const finishRepair = () => setMode("RUN", "ซ่อมเสร็จ · กลับมาผลิตต่อ", "ok");
  const askNg = () => {
    if (sel && workable && mode === "RUN") openAsk("NG");
  };
  // picker answer: NG +1 / switch mode with the reason (null = skipped, BREAK / CHANGEOVER only)
  const onReason = (why: Reason | null) => {
    closeAsk();
    if (ask.kind === "NG") return why && update("NG", why);
    if (ask.kind === "REPAIR") return why && setMode("REPAIR", "แจ้งซ่อมแล้ว · เริ่มจับเวลาเครื่องเสีย", "error", why);
    if (ask.kind === "BREAK") return setMode("BREAK", "พักงาน · หยุดเวลาผลิต", "warn", why);
    return setMode("CHANGEOVER", "เริ่มเปลี่ยนรุ่น / ตั้งเครื่อง", "warn", why);
  };

  // keyboard F / N / B / M (ignored while typing or a dialog - incl. the scan gate - is open)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    const dialogOpen = [...document.querySelectorAll<HTMLElement>("[role=dialog]")].some((x) => x.getClientRects().length > 0);
    if (lock || ask.open || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || dialogOpen) return;
    // physical key (e.code): F / N / B / M work on the Thai layout too (e.key would be ด / ื / ิ / ท)
    const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    if (k === "f") {
      e.preventDefault();
      if (mode === "IDLE") start();
      else update("FG");
    } else if (k === "n") askNg();
    else if (k === "b") toggleBreak();
    else if (k === "m") {
      if (mode === "REPAIR") finishRepair();
      else if (mode === "RUN") openAsk("REPAIR");
    }
  };
  useEffect(() => {
    keyRef.current = onKey;
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // stats (today, this point only) = logged seconds + the running segment
  const st = d?.stats;
  const tRun = (st?.run ?? 0) + grow("RUN");
  const tBrk = (st?.brk ?? 0) + grow("BREAK");
  const tRep = (st?.repair ?? 0) + grow("REPAIR");
  const tCo = (st?.changeover ?? 0) + grow("CHANGEOVER");
  const tIdle = (st?.idle ?? 0) + (work.length ? grow("IDLE") : 0);
  const allT = tRun + tBrk + tRep + tCo + tIdle;
  const fg = st?.fg ?? 0;
  const ng = st?.ng ?? 0;
  const eff = allT ? Math.round((tRun / allT) * 100) : 0;
  const yld = fg + ng ? Math.round((fg / (fg + ng)) * 100) : 0;
  const cycle = fg + ng ? Math.round(tRun / (fg + ng)) : 0;

  const setupRun = mode === "RUN" && tmode === "CHANGEOVER";
  const statusText = setupRun ? "กำลัง SETUP เครื่องจักร · นับเวลาเป็น CHANGEOVER" : mode === "RUN" ? "กำลังผลิต" : mode === "BREAK" ? `พักงาน (BREAK)${d?.state.reason ? ` · ${d.state.reason}` : ""}` : mode === "REPAIR" ? `เครื่องเสีย · ${d?.state.reason ?? "-"}` : mode === "CHANGEOVER" ? `เปลี่ยนรุ่น / ตั้งเครื่อง${d?.state.reason ? ` · ${d.state.reason}` : ""}` : work.length ? "รอเริ่มงาน · กำลังนับเวลาสูญเสีย" : "ไม่มีการ์ดพร้อมผลิตที่จุดนี้";
  const statusColor = setupRun ? C.co : mode === "RUN" ? C.run : mode === "BREAK" ? C.brk : mode === "REPAIR" ? C.repair : mode === "CHANGEOVER" ? C.co : C.idle;
  const point = d?.point ?? me?.points.find((p) => p.code === code) ?? null;
  // strip header: WORK = released at this point = สั่งผลิตแล้ว (Cards.Released, set by สั่งผลิต) · WAIT / BUFFER = รอสั่งผลิต · ASSIGN = รอมอบหมายเครื่อง
  const ready = work.length;
  const waitN = cards.filter((c) => c.state === "WAIT" || c.state === "BUFFER").length;
  const assignN = cards.length - ready - waitN;

  const header = <PageHeader icon="/icons/MultiScanner.png" title="หน้างาน (WORKSTATION)" subtitle="PRODUCTION · 1 KANBAN = 1 กล่อง · อัพเดททีละชิ้น · จับเวลาผลิต พักงาน แจ้งซ่อม เปลี่ยนรุ่น" />;
  const wrap = (x: React.ReactNode) => <PageBody className="md-gray md-partner kb">{header}{x}</PageBody>;

  if (meErr && !me) return wrap(<Empty>{meErr}</Empty>);
  if (!me) return wrap(<Loading />);
  if (!code || !point) return wrap(<Empty>{me.station ? `จุด ${me.station.point} ของบัญชีนี้ถูกปิดใช้งาน · ติดต่อ Admin` : "ยังไม่มีจุดงาน (WORKSTATION / FINAL) ที่เปิดใช้งาน"}</Empty>);

  const gate = view?.can.use === true && (!view.operator || scanAgain);

  return wrap(
    <div className="flex flex-col gap-4">
      {gate && <ScanGate point={point} points={me.points} canPick={!me.station && !view?.operator} onPick={pickPoint} onScan={scan} onCancel={view?.operator ? () => setScanAgain(false) : undefined} />}

      <Rise>
        <div className="flex flex-wrap items-center gap-3">
          {me.station ? (
            <span className="ws-chip is-on">🔒 {point.code}<span className="font-mono text-[11px] text-ink-soft">{point.kind === "FINAL" ? "FINAL" : `ZONE ${point.zone}`}</span></span>
          ) : (
            <div className="w-full sm:w-[34rem]">
              <PointPicker points={me.points} value={code} onPick={pickPoint} />
            </div>
          )}
          {view?.operator ? (
            <div className="ws-op">
              <span className="ws-op-av" aria-hidden>👷</span>
              <span className="min-w-0">
                <b className="block truncate text-sm">{view.operator.name}</b>
                <span className="block truncate text-[11px] font-semibold text-ink-soft">{view.operator.position ?? "-"} · {view.operator.userId} · เข้างาน {time(view.operator.since)}</span>
              </span>
              <button type="button" className="ws-btn !min-h-10 !py-2 text-xs" style={{ "--c": "var(--info)" } as React.CSSProperties} disabled={busy} onClick={() => setScanAgain(true)}>CHANGE OPERATOR</button>
              <button type="button" className="ws-btn !min-h-10 !py-2 text-xs" style={{ "--c": C.repair } as React.CSSProperties} disabled={busy} onClick={logout}>LOGOUT</button>
            </div>
          ) : view && !view.can.use ? (
            <span className="text-xs font-bold text-ink-soft">ดูอย่างเดียว (ไม่มีสิทธิ์ ADD หน้างาน)</span>
          ) : null}
        </div>
      </Rise>

      {err && err.code === code && !d ? (
        <Card>
          <Empty>{err.msg}</Empty>
        </Card>
      ) : !d ? (
        <Loading />
      ) : (
        <>
          <Rise i={1}>
            <Card
              title={`KANBAN BOARD · ${point.code}`}
              clip={false}
              bodyClass="p-0"
              actions={
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {ready > 0 && (
                    <span className="kb-pill is-ok" title="การ์ดที่หัวหน้าสั่งผลิตมาที่จุดนี้แล้ว (พร้อมผลิต / กำลังผลิต)">
                      {waitN + assignN === 0 ? "สั่งผลิตครบแล้ว" : "สั่งผลิตแล้ว"} {n0(ready)} ใบ
                    </span>
                  )}
                  {waitN > 0 && <span className="kb-pill is-warn">รอสั่งผลิต {n0(waitN)} ใบ</span>}
                  {assignN > 0 && <span className="kb-pill is-blue">รอมอบหมายเครื่อง {n0(assignN)} ใบ</span>}
                  <button type="button" className="ws-fold-btn" aria-expanded={stripOpen} aria-label={stripOpen ? "ย่อ KANBAN BOARD" : "ขยาย KANBAN BOARD"} onClick={toggleStrip}>
                    <span className={stripOpen ? "is-open" : ""}>▾</span>
                  </button>
                </div>
              }
            >
              <div className={`ws-fold ${stripOpen ? "is-open" : ""}`}>
                <div className="ws-fold-in" inert={!stripOpen || undefined}>
                  {cards.length === 0 ? (
                    <p className="p-6 text-center text-sm font-bold text-ink-soft">ยังไม่มีการ์ดที่จุดนี้</p>
                  ) : (
                    <ul className="ws-strip">
                      {stacks.map((s) => (
                        <StripCard key={s.key} s={s} on={s.cards.some((c) => c.cardId === sel?.cardId)} canAssign={view?.can.assign === true} canRecall={view?.can.assign === true || auth?.can.mfgKanbanRecall === true} onPick={onPick} onDispatch={onDispatch} onRecall={onRecall} onAssign={onAssign} />
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Card>
          </Rise>

          <Rise i={2}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="order-2 lg:order-1">
                <DocViewer partId={sel?.partId ?? null} partLabel={sel ? (sel.partA ?? sel.kanbanCode) : ""} />
              </div>

              <div className="order-1 flex flex-col gap-4 lg:order-2">
                <Card title={sel ? `${sel.kanbanCode} · ใบที่ ${sel.no}/${sel.total}` : "OPERATOR"} clip={false} bodyClass="space-y-4 p-4">
                  {sel ? (
                    <div className="flex items-center gap-3">
                      <span className="ws-sc-img !size-16">
                        <PartImg partId={sel.partId} className="size-full !text-2xl" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 truncate text-sm font-extrabold">{sel.kanbanType === SETUP_TYPE && <TypePill type={SETUP_TYPE} name="สั่ง Setup เครื่องจักร" />}<span className="truncate">{sel.name}</span></p>
                        <p className="truncate font-mono text-[11px] font-bold text-ink-soft">
                          {sel.partA ?? "-"} · จุด {sel.stepSeq}/{sel.steps} · {sel.state === "WORK" ? point.code : `${stateText(sel)} ${sel.at ?? ""}`}{sel.next ? ` → ${sel.next}` : ""}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm font-bold text-ink-soft">ยังไม่มีการ์ดที่จุดนี้</p>
                  )}
                  {sel && <BoxView fg={sel.fg} ng={sel.ng} perBox={sel.perBox} />}

                  <div className="rounded-2xl border border-line/60 bg-surface-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-xs font-bold ${mode === "IDLE" && work.length ? "ws-pulse" : ""}`} style={{ color: statusColor }}>{statusText}</p>
                      <div className="text-right">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">RUN TIME</p>
                        <p className="font-mono text-3xl font-extrabold leading-none" style={{ color: C.run }}>{fmt(live("RUN"))}</p>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {([["BREAK", live("BREAK"), C.brk], ["REPAIR", live("REPAIR"), C.repair], ["CHANGEOVER", live("CHANGEOVER"), C.co], ["LOST", work.length ? live("IDLE") : 0, C.idle]] as const).map(([l, v, c]) => (
                        <div key={l} className="rounded-xl border border-line/60 bg-surface px-3 py-2">
                          <p className="text-[10px] font-extrabold tracking-wide text-ink-soft">{l}</p>
                          <p className="font-mono text-lg font-extrabold" style={{ color: c }}>{fmt(v)}</p>
                        </div>
                      ))}
                    </div>
                    {mode === "IDLE" ? (
                      <button type="button" className="ws-btn is-solid mt-4 w-full" style={{ "--c": "var(--info)" } as React.CSSProperties} disabled={lock || !workable} onClick={start}>
                        START<Key k="F" />
                      </button>
                    ) : (
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <button type="button" className="ws-btn" style={{ "--c": C.run } as React.CSSProperties} disabled={lock || !workable || mode !== "RUN"} onClick={() => update("FG")}>{sel?.kanbanType === SETUP_TYPE ? "SETUP DONE" : point.kind === "FINAL" ? "UPDATE FG" : "FG FULL BOX"}<Key k="F" /></button>
                        <button type="button" className="ws-btn" style={{ "--c": C.repair } as React.CSSProperties} disabled={lock || !workable || mode !== "RUN"} onClick={askNg}>UPDATE NG<Key k="N" /></button>
                        <button type="button" className="ws-btn" style={{ "--c": C.brk } as React.CSSProperties} disabled={lock || (mode !== "RUN" && mode !== "BREAK")} onClick={toggleBreak}>{mode === "BREAK" ? "ทำงานต่อ" : "BREAK"}<Key k="B" /></button>
                        <button type="button" className="ws-btn" style={{ "--c": C.repair } as React.CSSProperties} disabled={lock || (mode !== "RUN" && mode !== "REPAIR")} onClick={() => (mode === "REPAIR" ? finishRepair() : openAsk("REPAIR"))}>{mode === "REPAIR" ? "ซ่อมเสร็จ" : "แจ้งซ่อม"}<Key k="M" /></button>
                        <button type="button" className="ws-btn col-span-2 sm:col-span-1" style={{ "--c": C.co } as React.CSSProperties} disabled={lock || (mode !== "RUN" && mode !== "CHANGEOVER")} onClick={toggleCo}>{mode === "CHANGEOVER" ? "เปลี่ยนเสร็จ" : "เปลี่ยนรุ่น"}</button>
                      </div>
                    )}
                    {sel && !workable && <p className="mt-3 text-[11px] font-bold" style={{ color: C.brk }}>การ์ดใบนี้{sel.state === "ASSIGN" ? "รอหัวหน้ามอบหมายเครื่อง" : "ยังรอสั่งผลิต"} · เลือกการ์ดที่ &quot;พร้อมผลิต&quot; เพื่อเริ่มงาน</p>}
                  </div>
                </Card>

                <Card title={`ประสิทธิภาพวันนี้ · ${point.code}`} bodyClass="space-y-4 p-4">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {([["ประสิทธิภาพเวลา", `${eff}%`, C.run], ["FG / NG (PCS)", `${n0(fg)} / ${n0(ng)}`, "var(--ink)"], ["YIELD", `${yld}%`, C.co], ["กล่องครบ", n0(st?.boxes ?? 0), C.run]] as const).map(([l, v, c]) => (
                      <div key={l} className="rounded-xl border border-line/60 bg-surface-2 p-2.5">
                        <p className="text-[10px] font-bold text-ink-soft">{l}</p>
                        <p className="font-mono text-lg font-extrabold" style={{ color: c }}>{v}</p>
                      </div>
                    ))}
                  </div>
                  <Donut parts={[{ label: "ผลิต", value: tRun, color: C.run }, { label: "พัก", value: tBrk, color: C.brk }, { label: "ซ่อม", value: tRep, color: C.repair }, { label: "เปลี่ยนรุ่น", value: tCo, color: C.co }, { label: "สูญเสีย", value: tIdle, color: C.idle }]} />
                  <p className="text-[11px] font-bold text-ink-soft">รอบเวลาเฉลี่ยต่อชิ้น <span className="font-mono text-ink">{fmt(cycle)}</span></p>
                </Card>
              </div>
            </div>
          </Rise>
        </>
      )}

      <ReasonPicker
        key={ask.n}
        open={ask.open}
        ask={ask.kind}
        reasons={reasons}
        sub={`${point.code} · ${point.kind === "FINAL" ? "FINAL" : `ZONE ${point.zone}`}${ask.kind === "NG" && sel ? ` · ${sel.kanbanCode} ใบที่ ${sel.no}/${sel.total}` : ""}`}
        color={ask.kind === "NG" || ask.kind === "REPAIR" ? C.repair : ask.kind === "BREAK" ? C.brk : C.co}
        busy={lock}
        onDone={onReason}
        onClose={closeAsk}
      />
    </div>,
  );
}
