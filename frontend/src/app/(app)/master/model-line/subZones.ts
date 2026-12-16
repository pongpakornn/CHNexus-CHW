// areas of a zone being edited · SUB ZONE = a named area inside one of the zone's own areas (Area.name) · pure helpers, tested in subZones.test.ts
import { areaShape, inShape, moveShape, packShape, shapeAngle, shapeBox, shapeCrosses, shapeInside, shapeSize, type Shape } from "../../model-line/shape";
import { isSub, type Area, type Box, type XZ } from "../../model-line/zoneModel";

export const MIN_SIDE = 0.1; // m, same as the typed numbers
export const NO_SHAPE = "ฐานข้อมูลยังไม่รองรับพื้นที่เฉียง / โค้ง / หมุน · ต้องรัน script 178 ก่อน";
export const ownAreas = (areas: Area[]) => areas.filter((a) => !isSub(a));
export const subAreas = (areas: Area[]) => areas.filter(isSub);
export type Placed = Box & { shape?: Shape | null };

/** the part of a drawn box inside the rectangle of the own area it covers most · null = outside all of them · a slanted / curved area still needs holderOf */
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
/** the own area a sub zone lies in · undefined = that area was changed, moved or deleted */
export const holderOf = (b: Placed, areas: Area[]) => ownAreas(areas).find((a) => shapeInside(areaShape(b), areaShape(a)));

/** index of the smallest area over a floor spot · -1 = none */
export function areaAt(p: XZ, areas: Area[]): number {
  let best = -1;
  let size = Infinity;
  areas.forEach((a, i) => {
    const n = shapeSize(areaShape(a));
    if (n > size || !inShape(p, areaShape(a))) return;
    best = i;
    size = n;
  });
  return best;
}

/** typed edges: the shape stretched to that rectangle */
export function fitShape(s: Shape, to: Box): Shape {
  let out = s;
  // a bent edge does not stretch exactly with its corners: a few rounds bring it there (straight ones need one)
  for (let n = 0; n < 6; n++) {
    const b = shapeBox(out);
    if (b.x0 === to.x0 && b.x1 === to.x1 && b.z0 === to.z0 && b.z1 === to.z1) break;
    const kx = (to.x1 - to.x0) / (b.x1 - b.x0);
    const kz = (to.z1 - to.z0) / (b.z1 - b.z0);
    const p = out.map(([x, z]) => [to.x0 + (x - b.x0) * kx, to.z0 + (z - b.z0) * kz]);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    out = out.map(([x, z, bend], i) => {
      const [x2, z2] = out[(i + 1) % out.length];
      const [a, c] = [p[i], p[(i + 1) % p.length]];
      const l = Math.hypot(x2 - x, z2 - z) * Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      // the push of the middle, stretched, seen along the new sideways direction
      return [r2(a[0]), r2(a[1]), r2((bend * ((z2 - z) * kx * (c[1] - a[1]) + (x2 - x) * kz * (c[0] - a[0]))) / l)];
    });
  }
  return out;
}

/** same size and direction, only another place · null = it changed */
function shiftOf(from: Shape, to: Shape): { x: number; z: number } | null {
  if (from.length !== to.length) return null;
  const [x, z] = [to[0][0] - from[0][0], to[0][1] - from[0][1]];
  return from.every((c, i) => Math.abs(to[i][0] - c[0] - x) < 0.03 && Math.abs(to[i][1] - c[1] - z) < 0.03 && Math.abs(to[i][2] - c[2]) < 0.03) ? { x, z } : null;
}
/** area i gets another shape · an own area that is only moved takes the sub zones inside it along */
export function placeArea(areas: Area[], i: number, s: Shape): Area[] {
  const me = areas[i];
  const by = isSub(me) ? null : shiftOf(areaShape(me), s);
  return areas.map((a, k) => (k === i ? { ...a, ...packShape(s) } : by && isSub(a) && holderOf(a, areas) === me ? { ...a, ...packShape(moveShape(areaShape(a), by.x, by.z)) } : a));
}

/** BOX 1, BOX 2 ... or the name of a sub zone */
export const areaName = (areas: Area[], i: number) => (isSub(areas[i]) ? areas[i].name?.trim() || "SUB ZONE" : `BOX ${ownAreas(areas.slice(0, i + 1)).length}`);
/** its first two sides, and its direction when it is turned */
export function sizeText(s: Shape): string {
  const side = (i: number) => Math.hypot(s[i + 1][0] - s[i][0], s[i + 1][1] - s[i][1]).toFixed(1);
  const a = shapeAngle(s);
  return `${side(0)} × ${side(1)} ม.${a ? ` · ${a}°` : ""}`;
}
/** why area i cannot get this shape (same limits as the API) · null = fine · a sub zone that already fell out may be moved freely, its row says so */
export function shapeProblem(areas: Area[], i: number, s: Shape, canShape: boolean): string | null {
  const to = packShape(s);
  if (to.x0 < -200 || to.z0 < -200 || to.x1 > 500 || to.z1 > 500) return "ตำแหน่งอยู่นอกผังโรงงาน";
  if (to.shape) {
    if (!canShape) return NO_SHAPE;
    if (shapeCrosses(s)) return "เส้นขอบของพื้นที่ตัดกันเอง";
    if (shapeSize(s) < 0.25) return "พื้นที่เล็กเกินไป (อย่างน้อย 0.25 ตร.ม.)";
    if (s.some(([x, z, bend], k) => Math.abs(bend) > Math.hypot(s[(k + 1) % s.length][0] - x, s[(k + 1) % s.length][1] - z) / 2 + 0.05)) return "ความโค้งของเส้นขอบมากเกินไป";
  }
  return isSub(areas[i]) && holderOf(areas[i], areas) && !holderOf(to, areas) ? "SUB ZONE ต้องอยู่ภายในพื้นที่ของ ZONE" : null;
}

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
