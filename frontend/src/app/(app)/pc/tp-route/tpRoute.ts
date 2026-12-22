// 🚚 TP-MAN ROUTE (Milk Run): types of /api/pc/tp-routes + pure helpers (loop length, loop time, where the vehicle is, reorder, snap)
//   tested in tpRoute.test.ts · x / z = Model Line metres · a route is a closed loop: the last stop drives back to stop 1
import type { RouteCandidate } from "../../model-line/routeStops";

export type Vehicle = "FORKLIFT" | "TUGGER1" | "TUGGER2";
export type TpStop = { seq: number; stopName: string; x: number; z: number; mapPoint: string | null; dwellSec: number | null };
export type TpRoute = { routeId: number; routeCode: string; routeName: string; vehicle: Vehicle; color: string; cycleMin: number | null; note: string | null; isActive: boolean; stops: TpStop[] };
export type TpRes = { ready: boolean; canAdd: boolean; canEdit: boolean; canDelete: boolean; routes: TpRoute[] };
export type TpInput = Omit<TpRoute, "routeId" | "routeCode">;

/** speed = m/s at walking pace (spec) · file = GLB in public/model-line */
export const VEHICLES: { key: Vehicle; label: string; th: string; file: string; speed: number }[] = [
  { key: "FORKLIFT", label: "FORKLIFT", th: "รถโฟล์คลิฟท์", file: "EQ_Forklift.glb", speed: 1.4 },
  { key: "TUGGER1", label: "TUGGER 1 CART", th: "รถลาก + รถเข็น 1 คัน", file: "EQ_Tugger1.glb", speed: 1.1 },
  { key: "TUGGER2", label: "TUGGER 2 CARTS", th: "รถลาก + รถเข็น 2 คัน", file: "EQ_Tugger2.glb", speed: 1.1 },
];
export const vehicleOf = (k: Vehicle) => VEHICLES.find((v) => v.key === k) ?? VEHICLES[0];
export const LIMITS = { stopsMin: 2, stopsMax: 60, name: 100, stopName: 60, note: 400, dwellMax: 3600, cycleMin: 1, cycleMax: 480 };
export const SITE = { x0: -50, x1: 400, z0: -200, z1: 200 };

type P = { x: number; z: number };
const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.z - a.z);

/** metres of the closed loop (last stop back to the first) · < 2 stops = 0 */
export function routeLength(stops: P[]): number {
  if (stops.length < 2) return 0;
  return stops.reduce((s, p, i) => s + dist(p, stops[(i + 1) % stops.length]), 0);
}

/** seconds of one loop: driving at speed + the dwell at every stop */
export function loopSec(stops: (P & { dwellSec?: number | null })[], speed: number): number {
  if (stops.length < 2 || speed <= 0) return 0;
  return routeLength(stops) / speed + stops.reduce((s, p) => s + Math.max(0, p.dwellSec ?? 0), 0);
}

/** where the vehicle is t seconds after leaving stop 1 (loops) · at = index of the stop it waits at, -1 = driving · yaw: 0 = facing +Z */
export function posAt(stops: (P & { dwellSec?: number | null })[], speed: number, t: number): { x: number; z: number; yaw: number; at: number } {
  const n = stops.length;
  if (!n) return { x: 0, z: 0, yaw: 0, at: -1 };
  const total = loopSec(stops, speed);
  if (n < 2 || total <= 0) return { x: stops[0].x, z: stops[0].z, yaw: 0, at: 0 };
  let left = ((t % total) + total) % total;
  for (let i = 0; i < n; i++) {
    const a = stops[i];
    const b = stops[(i + 1) % n];
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const dwell = Math.max(0, a.dwellSec ?? 0);
    if (left < dwell) return { x: a.x, z: a.z, yaw, at: i };
    left -= dwell;
    const drive = dist(a, b) / speed;
    if (left < drive) {
      const f = left / drive;
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw, at: -1 };
    }
    left -= drive;
  }
  return { x: stops[0].x, z: stops[0].z, yaw: 0, at: 0 }; // float rest of the loop
}

/** item `from` moved to `to` · new array, out-of-range = same array */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = list.slice();
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}

/** seq 1..n in list order */
export const renumber = <T extends { seq: number }>(stops: T[]): T[] => stops.map((s, i) => (s.seq === i + 1 ? s : { ...s, seq: i + 1 }));

/** nearest ZonePoint within r metres of a tap, else null */
export function snapTo(p: P, cands: RouteCandidate[], r = 2.5): RouteCandidate | null {
  let best: RouteCandidate | null = null;
  let bd = r;
  for (const c of cands) {
    const d = dist(p, c);
    if (d <= bd) [best, bd] = [c, d];
  }
  return best;
}

/** Thai message of the first rule the route breaks (same rules as the API), null = ok to save */
export function checkRoute(r: TpInput): string | null {
  const name = r.routeName.trim();
  if (!name || name.length > LIMITS.name) return `กรุณาใส่ชื่อ ROUTE (1-${LIMITS.name} ตัวอักษร)`;
  if (!VEHICLES.some((v) => v.key === r.vehicle)) return "กรุณาเลือกรถ";
  if (!/^#[0-9a-fA-F]{6}$/.test(r.color)) return "สีไม่ถูกต้อง";
  if (r.cycleMin != null && (!Number.isInteger(r.cycleMin) || r.cycleMin < LIMITS.cycleMin || r.cycleMin > LIMITS.cycleMax)) return `CYCLE ต้องเป็น ${LIMITS.cycleMin}-${LIMITS.cycleMax} นาที`;
  if ((r.note ?? "").length > LIMITS.note) return `หมายเหตุยาวเกิน ${LIMITS.note} ตัวอักษร`;
  if (r.stops.length < LIMITS.stopsMin || r.stops.length > LIMITS.stopsMax) return `ROUTE ต้องมีจุดจอด ${LIMITS.stopsMin}-${LIMITS.stopsMax} จุด (คลิกบนผังเพื่อเพิ่มจุด)`;
  for (const s of r.stops) {
    const sn = s.stopName.trim();
    if (!sn || sn.length > LIMITS.stopName) return `จุดที่ ${s.seq}: กรุณาใส่ชื่อจุด (1-${LIMITS.stopName} ตัวอักษร)`;
    if (s.dwellSec != null && (!Number.isInteger(s.dwellSec) || s.dwellSec < 0 || s.dwellSec > LIMITS.dwellMax)) return `จุดที่ ${s.seq}: เวลาจอดต้องเป็น 0-${LIMITS.dwellMax} วินาที`;
    if (s.x < SITE.x0 || s.x > SITE.x1 || s.z < SITE.z0 || s.z > SITE.z1) return `จุดที่ ${s.seq}: อยู่นอกพื้นที่โรงงาน`;
  }
  return null;
}

/** loop time label: "1:05 MIN" / "45 SEC" */
export function fmtSec(sec: number): string {
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  return m ? `${m}:${String(s % 60).padStart(2, "0")} MIN` : `${s} SEC`;
}
