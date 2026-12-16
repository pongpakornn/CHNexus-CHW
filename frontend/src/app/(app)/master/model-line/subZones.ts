// SUB ZONE = a named area inside one of the zone's own areas (Area.name) · pure helpers, tested in subZones.test.ts
import { isSub, type Area, type Box } from "../../model-line/zoneModel";

export const MIN_SIDE = 0.1; // m, same as the typed numbers
export const ownAreas = (areas: Area[]) => areas.filter((a) => !isSub(a));
export const subAreas = (areas: Area[]) => areas.filter(isSub);

/** the part of a drawn box inside the own area it covers most · null = outside all of them */
export function clipToAreas(b: Box, areas: Area[]): Box | null {
  let best: Box | null = null;
  let size = 0;
  for (const a of ownAreas(areas)) {
    const c = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) };
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    if (w < MIN_SIDE || d < MIN_SIDE || w * d <= size) continue;
    best = c;
    size = w * d;
  }
  return best;
}
/** the own area a sub zone lies in · undefined = that area was moved or deleted */
export const holderOf = (b: Box, areas: Area[]) => ownAreas(areas).find((a) => b.x0 >= a.x0 && b.x1 <= a.x1 && b.z0 >= a.z0 && b.z1 <= a.z1);

const key = (n: string | null | undefined) => (n ?? "").trim().toUpperCase();
/** SUB 1, SUB 2 ... the first one still free */
export function nextSubName(areas: Area[]): string {
  const used = new Set(subAreas(areas).map((a) => key(a.name)));
  let n = 1;
  while (used.has(`SUB ${n}`)) n++;
  return `SUB ${n}`;
}
/** why sub zone `a` cannot be saved · null = fine */
export function subProblem(a: Area, areas: Area[]): string | null {
  if (!key(a.name)) return "กรุณาตั้งชื่อ SUB ZONE";
  if (areas.some((o) => o !== a && isSub(o) && key(o.name) === key(a.name))) return "ชื่อ SUB ZONE ซ้ำใน ZONE นี้";
  if (!holderOf(a, areas)) return "กรอบอยู่นอกพื้นที่ของ ZONE";
  return null;
}
