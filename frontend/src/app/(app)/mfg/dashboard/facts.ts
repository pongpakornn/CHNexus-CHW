// 📊 PRODUCTION DASHBOARD facts (PLAN-1205 T1): the API sends small pre-grouped rows; every section is built here from the SAME filter predicate
//   time fact = seconds of one mode at a point in one clock hour · move fact = FG / NG pieces at a point in one clock hour
//   kind (RUN / BREAK / REPAIR / CHANGEOVER / IDLE) exists only on time facts, so a kind filter leaves the piece counts alone
import { mergeByKey } from "@/lib/liveRows";

export type Mode = "IDLE" | "RUN" | "BREAK" | "REPAIR" | "CHANGEOVER";
export type TimeFact = { p: string; z: string; h: number; k: Mode; g: string | null; r: string | null; o: number; op: string | null; s: number };
export type MoveFact = { p: string | null; z: string; h: number; res: "FG" | "NG"; g: string | null; r: string | null; o: number; op: string | null; n: number };
export type OeeRow = { key: string; zone: string | null; a: number | null; p: number | null; q: number | null; oee: number | null; run: number; planned: number };
export type OrderSum = {
  id: number;
  kanbanCode: string;
  name: string;
  partA: string | null;
  partId: number | null;
  cards: number;
  perBox: number;
  ordered: number;
  fg: number;
  ng: number;
  remaining: number;
  cardsDone: number;
  cardsRunning: number;
  status: "DONE" | "RUNNING" | "WAIT";
  plannedStart: string | null;
  firstAt: string | null;
  lastAt: string | null;
  why: string;
};
export type Filter = { zone?: string; point?: string; hour?: number; kind?: Mode; group?: string; reason?: string; order?: number; op?: string };

export const MODE: Record<Mode, { label: string; color: string }> = {
  RUN: { label: "กำลังผลิต", color: "#16a34a" },
  BREAK: { label: "พัก", color: "#d97706" },
  REPAIR: { label: "ซ่อม", color: "#dc2626" },
  CHANGEOVER: { label: "เปลี่ยนรุ่น", color: "#2563eb" },
  IDLE: { label: "ว่าง", color: "#71717a" },
};
export const LOSS_KINDS: Mode[] = ["REPAIR", "CHANGEOVER", "BREAK", "IDLE"];
export const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

const base = (f: { z: string; p: string | null; h: number; g: string | null; r: string | null; o: number; op: string | null }, x: Filter) =>
  (!x.zone || f.z === x.zone) &&
  (!x.point || f.p === x.point) &&
  (x.hour == null || f.h === x.hour) &&
  (!x.group || f.g === x.group) &&
  (!x.reason || f.r === x.reason) &&
  (x.order == null || f.o === x.order) &&
  (!x.op || f.op === x.op);
export const hitT = (f: TimeFact, x: Filter) => base(f, x) && (!x.kind || f.k === x.kind);
export const hitM = (f: MoveFact, x: Filter) => base(f, x);

export type PointAgg = { p: string; z: string; run: number; loss: number; total: number; fg: number; ng: number; fgH: number[]; lossH: number[] };
export type Agg = ReturnType<typeof aggregate>;
const z24 = () => Array<number>(24).fill(0);
const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);

/** one pass over the filtered facts -> every number / chart of the page */
export function aggregate(time: TimeFact[], moves: MoveFact[], x: Filter) {
  const T = time.filter((t) => hitT(t, x));
  const M = moves.filter((m) => hitM(m, x));
  const kinds: Record<Mode, number> = { RUN: 0, BREAK: 0, REPAIR: 0, CHANGEOVER: 0, IDLE: 0 };
  const fgH = z24(), ngH = z24(), runH = z24(), lossH = z24();
  const pts = new Map<string, PointAgg>();
  const pt = (p: string, z: string) => {
    let a = pts.get(p);
    if (!a) pts.set(p, (a = { p, z, run: 0, loss: 0, total: 0, fg: 0, ng: 0, fgH: z24(), lossH: z24() }));
    return a;
  };
  const zones = new Map<string, { run: number; total: number }>();
  const lossGroup = new Map<string, number>(), lossReason = new Map<string, number>(), reasonGroup: Record<string, string | null> = {};
  const ngGroup = new Map<string, number>(), ngReason = new Map<string, number>(), ngOrder = new Map<number, number>();
  const ops = new Map<string, { fg: number; fgH: number[] }>();
  const cells = new Map<string, { p: string; z: string; h: number; fg: number; ng: number; run: number; loss: number; why: Map<string, number> }>();
  const cell = (p: string, z: string, h: number) => {
    const k = `${p}|${h}`;
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { p, z, h, fg: 0, ng: 0, run: 0, loss: 0, why: new Map() }));
    return c;
  };
  let lossNoReason = 0, lossAll = 0, ngNoReason = 0;
  const orders = new Set<number>();

  for (const t of T) {
    kinds[t.k] += t.s;
    const a = pt(t.p, t.z);
    a.total += t.s;
    const zz = zones.get(t.z) ?? { run: 0, total: 0 };
    zz.total += t.s;
    const c = cell(t.p, t.z, t.h);
    if (t.k === "RUN") {
      a.run += t.s; zz.run += t.s; runH[t.h] += t.s; c.run += t.s;
    } else {
      a.loss += t.s; a.lossH[t.h] += t.s; lossH[t.h] += t.s; c.loss += t.s; lossAll += t.s;
      add(lossGroup, t.g ? `g:${t.g}` : `k:${t.k}`, t.s);
      if (t.r) {
        add(lossReason, t.r, t.s);
        reasonGroup[t.r] = t.g;
        add(c.why, t.r, t.s);
      } else lossNoReason += t.s;
    }
    zones.set(t.z, zz);
    if (t.o) orders.add(t.o);
  }
  for (const m of M) {
    const c = m.p ? cell(m.p, m.z, m.h) : null;
    const a = m.p ? pt(m.p, m.z) : null;
    if (m.res === "FG") {
      fgH[m.h] += m.n;
      if (a) { a.fg += m.n; a.fgH[m.h] += m.n; }
      if (c) c.fg += m.n;
      if (m.op) {
        const o = ops.get(m.op) ?? { fg: 0, fgH: z24() };
        o.fg += m.n; o.fgH[m.h] += m.n;
        ops.set(m.op, o);
      }
    } else {
      ngH[m.h] += m.n;
      if (a) a.ng += m.n;
      if (c) c.ng += m.n;
      add(ngGroup, m.g ?? "ไม่ระบุสาเหตุ", m.n);
      if (m.r) { add(ngReason, m.r, m.n); reasonGroup[m.r] = m.g; }
      else ngNoReason += m.n;
      if (m.o) add(ngOrder, m.o, m.n);
    }
    if (m.o) orders.add(m.o);
  }
  const fg = fgH.reduce((a, b) => a + b, 0), ng = ngH.reduce((a, b) => a + b, 0);
  const total = Object.values(kinds).reduce((a, b) => a + b, 0);
  const sorted = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]);
  return {
    fg, ng, total, kinds, fgH, ngH, runH, lossH,
    yield: fg + ng ? (fg / (fg + ng)) * 100 : null,
    eff: total ? (kinds.RUN / total) * 100 : null,
    points: [...pts.values()],
    zones: [...zones].filter(([z, v]) => z !== "-" && v.total > 0).map(([zone, v]) => ({ zone, eff: Math.round((v.run / v.total) * 1000) / 10 })).sort((a, b) => a.zone.localeCompare(b.zone)),
    lossGroup: sorted(lossGroup), lossReason: sorted(lossReason), reasonGroup,
    ngGroup: sorted(ngGroup), ngReason: sorted(ngReason), ngOrder: [...ngOrder].sort((a, b) => b[1] - a[1]),
    ops: [...ops].map(([op, v]) => ({ op, ...v })),
    rows: [...cells.values()]
      .map(({ why, ...c }) => ({ ...c, top: [...why].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }))
      .sort((a, b) => b.h - a.h || a.p.localeCompare(b.p)),
    orders,
    coverage: { lossAll, lossNoReason, ngNoReason },
  };
}

/** best → worst lists for the TOP 5 strip (min 10 min RUN before a rate counts) */
export function tops(a: Agg) {
  const live = a.points.filter((p) => p.run >= 600);
  const rate = (p: PointAgg) => p.fg / (p.run / 3600);
  return {
    rate: [...live].sort((x, y) => rate(y) - rate(x)).slice(0, 5).map((p) => ({ key: p.p, label: p.p, sub: p.z, value: rate(p), spark: p.fgH })),
    eff: [...live].sort((x, y) => y.run / y.total - x.run / x.total).slice(0, 5).map((p) => ({ key: p.p, label: p.p, sub: p.z, value: (p.run / p.total) * 100, spark: p.fgH })),
    ng: a.points.filter((p) => p.ng > 0).sort((x, y) => y.ng - x.ng).slice(0, 5).map((p) => ({ key: p.p, label: p.p, sub: p.z, value: p.ng, spark: p.fgH })),
    down: a.points.filter((p) => p.loss > 0).sort((x, y) => y.loss - x.loss).slice(0, 5).map((p) => ({ key: p.p, label: p.p, sub: p.z, value: p.loss / 60, spark: p.lossH })),
    hours: a.fgH.map((v, h) => ({ h, v })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v).slice(0, 5).map((x) => ({ key: String(x.h), label: `${hh(x.h)}–${String(x.h).padStart(2, "0")}:59`, sub: `RUN ${Math.round(a.runH[x.h] / 60)} นาที`, value: x.v, spark: a.fgH })),
    ops: [...a.ops].sort((x, y) => y.fg - x.fg).slice(0, 5).map((o) => ({ key: o.op, label: o.op, sub: "FG", value: o.fg, spark: o.fgH })),
  };
}

// ---------- live merge: keep unchanged objects so memo sections skip render
const tk = (t: TimeFact) => `${t.p}|${t.h}|${t.k}|${t.g}|${t.r}|${t.o}|${t.op}`;
const mk = (m: MoveFact) => `${m.p}|${m.h}|${m.res}|${m.g}|${m.r}|${m.o}|${m.op}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const keep = <T,>(a: T, b: T): T => (same(a, b) ? a : b);

export function mergeFacts(prev: { time: TimeFact[]; moves: MoveFact[] }, next: { time: TimeFact[]; moves: MoveFact[] }) {
  const time = mergeByKey(prev.time, next.time, tk), moves = mergeByKey(prev.moves, next.moves, mk);
  return time === prev.time && moves === prev.moves ? prev : { time, moves };
}
export const mergeOrders = (prev: OrderSum[], next: OrderSum[]) => mergeByKey(prev, next, (o) => o.id);

// ---------- PROBLEMS (event list) · TODAY SUMMARY · ZONE EFFICIENCY (PLAN-1206 D)

/** one loss segment (k = REPAIR / BREAK / CHANGEOVER / IDLE, s seconds, end null = still open) or NG pieces of one card / reason (k = NG, n pcs) */
export type Problem = {
  p: string | null; z: string; h: number; k: Mode | "NG"; g: string | null; r: string | null; o: number; op: string | null;
  start: string; end: string | null; s: number; n: number; cardId: number | null; kanbanCode: string | null; no: number | null; total: number | null; partA: string | null;
};
export type DaySum = {
  has: boolean; fg: number; ng: number; yield: number | null; oee: number | null; a: number | null; p: number | null; q: number | null;
  run: number; loss: number; lossBy: { key: string; sec: number }[]; mttr: number | null; mtbf: number | null; repairs: number;
  wip: number | null; cardsDone: number; ordersDone: number; ordersOpen: number | null; topReason: string | null; topReasonSec: number;
};

/** same predicate as the charts; a kind filter keeps only that loss kind (NG events have no kind) */
export const hitP = (e: Problem, x: Filter) => base(e, x) && (!x.kind || e.k === x.kind);
export const mergeProblems = (prev: Problem[], next: Problem[]) => mergeByKey(prev, next, (e) => `${e.k}|${e.p}|${e.start}|${e.cardId}|${e.r}|${e.op}`);

export type ZoneStat = { zone: string; fg: number; ng: number; run: number; loss: number; online: number; oee: OeeRow | null; best: OeeRow | null; worst: OeeRow | null };
/** one card per zone: pieces / time from the point aggregates, OEE from the API rows, best / worst point by OEE (worst only when 2+ points have one) */
export function zoneStats(points: PointAgg[], oeeZones: OeeRow[], oeePoints: OeeRow[], online: Record<string, number>): ZoneStat[] {
  const m = new Map<string, ZoneStat>();
  const get = (zone: string) => {
    let s = m.get(zone);
    if (!s) m.set(zone, (s = { zone, fg: 0, ng: 0, run: 0, loss: 0, online: 0, oee: null, best: null, worst: null }));
    return s;
  };
  for (const p of points) {
    if (p.z === "-") continue;
    const s = get(p.z);
    s.fg += p.fg; s.ng += p.ng; s.run += p.run; s.loss += p.loss;
  }
  for (const [z, n] of Object.entries(online)) get(z).online = n;
  for (const s of m.values()) {
    s.oee = oeeZones.find((z) => z.key === s.zone) ?? null;
    const ranked = oeePoints.filter((p) => p.zone === s.zone && p.oee != null).sort((a, b) => (b.oee ?? 0) - (a.oee ?? 0));
    s.best = ranked[0] ?? null;
    s.worst = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  }
  return [...m.values()].sort((a, b) => a.zone.localeCompare(b.zone));
}
