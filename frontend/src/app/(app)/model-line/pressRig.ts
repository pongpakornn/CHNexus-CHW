// PRESS at work in a robot line (pure geometry, test: robotLine.test.ts): which loose pieces ride on the slide besides the slide itself
//   (upper die, hazard strips, labels), the pin in the lower die that has to go, and the sizes the robots need -> playData.json (made by robotLine.test.ts with WRITE_PLAY=1)
import { Box3, Triangle, Vector3 } from "three";
import { pieces, type Part } from "./robotRig";

/** press space (origin = press, +Z = front): middle of the die x, z · top of the lower die y · lowest point of the slide / upper die up ·
 *  hx, hz half size of the die · sky = how far forward something stands per 0.2 m of x from -2.2 (at part height), -9 = free */
export type PressDie = { x: number; z: number; y: number; up: number; hx: number; hz: number; sky: number[] };
export const SKY0 = -2.2, SKY_D = 0.2, SKY_N = 22;

const tok = (name: string) => name.split("_").slice(1).map((t) => t.replace(/\.\d+$/, ""));
const SLIDE = /^([Ss]lide(?!Gib).*|Ram.*|DieUp|BalRod|Plunger.*)$/; // same as MOVER.press in engine.ts
const SEYI = /^(Teal|Stripes|Rod)$/; // PM 400: the slide has colour names
const STRIPES = /^(Haz.*|Stripes|X?Orange|X?Yel(low)?)$/i;
const RIDER = /^(Ochre|Die|DieUp|Haz\w*|Hazard|Text|Label\w*|Black|White|Green|Chrome|OrangeBar|BarBolt|SlotDark|Dark)$/;
export const isSeyi = (parts: Part[]) => parts.some((p) => tok(p.name)[0] === "Teal") && parts.some((p) => tok(p.name)[0] === "Stripes");

/** box of the slide (the moving parts of today, or the named ones of a SEYI press) · null = no slide in this model */
export function slideBox(parts: Part[]): Box3 | null {
  const box = new Box3();
  const seyi = isSeyi(parts);
  for (const p of parts) {
    const t = tok(p.name);
    if (!(seyi ? /^(Teal|Stripes)$/.test(t[0]) : t.some((x) => SLIDE.test(x) && x !== "BalRod"))) continue;
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox!);
  }
  return box.isEmpty() ? null : box;
}
const inside = (c: { min: Vector3; max: Vector3 }, s: Box3) =>
  c.min.x > s.min.x - 0.12 && c.max.x < s.max.x + 0.12 && c.min.z > s.min.z - 0.05 && c.max.z < s.max.z + 0.2 && c.min.y > s.min.y - 0.28 && c.max.y < s.max.y + 0.3;
/** the yellow / black striped plate at the lower edge of the slide, with the apron it is fixed to: all of it goes down with the slide · null = none in this model */
export function stripePlate(parts: Part[], slide: Box3): Box3 | null {
  const wide = (c: { s: Vector3 }) => c.s.x > 0.75 * (slide.max.x - slide.min.x);
  const box = new Box3();
  for (const p of parts) {
    if (!tok(p.name).some((x) => STRIPES.test(x))) continue;
    for (const c of pieces(p.geo).list) if (wide(c) && c.s.y > 0.05 && c.s.y < 0.3 && Math.abs(c.min.y - slide.min.y) < 0.2 && c.max.z > slide.max.z - 0.35 && c.max.z < slide.max.z + 0.3) box.union(new Box3(c.min, c.max));
  }
  if (box.isEmpty()) return null;
  const aprons = parts.flatMap((p) => pieces(p.geo).list).filter((c) => wide(c) && c.s.x < box.max.x - box.min.x + 0.1 && c.s.z < 0.15 && c.s.y < 0.8 && c.min.y > box.min.y - 0.02 && c.min.y < box.max.y + 0.02 && Math.abs(c.max.z - box.max.z) < 0.05);
  for (const c of aprons) box.union(new Box3(c.min, c.max));
  box.expandByScalar(0.03);
  box.max.z += 0.03;
  return box;
}
/** per loose piece of a part: does it ride on the slide? null = nothing of it does */
export function riders(part: Part, slide: Box3, seyi: boolean, plate: Box3 | null): boolean[] | null {
  const t = tok(part.name).filter((x) => !/^\d+$/.test(x)); // "PM_200_19_XOrange": the name behind the number
  if (t.some((x) => SLIDE.test(x))) return null; // moves already
  if (seyi && SEYI.test(t[0])) return pieces(part.geo).list.map(() => true);
  const { list } = pieces(part.geo);
  const face = (c: (typeof list)[number]) => c.s.z < 0.06 && c.min.z > slide.max.z - 0.06 && c.max.z < slide.max.z + 0.05 && c.min.x > slide.min.x - 0.01 && c.max.x < slide.max.x + 0.01 && c.min.y > slide.min.y && c.max.y < slide.max.y; // a plate or letter on its front
  const r = list.map((c) => !!plate?.containsBox(new Box3(c.min, c.max)) || face(c) || (RIDER.test(t[0]) && inside(c, slide) && !(t[0] === "Text" && c.max.z > slide.max.z + 0.05) && (/^(Ochre|Die|Dark)$/.test(t[0]) ? c.max.y > slide.min.y - 0.02 && c.c.y < slide.min.y + 0.1 && c.min.y < slide.min.y : c.max.y > slide.min.y - 0.02)));
  return r.includes(true) ? r : null;
}
/** thin pin standing up out of the lower die: no part can lie there, so it goes down while the line runs */
export function pins(part: Part, slide: Box3): boolean[] | null {
  if (tok(part.name)[0] !== "Bright") return null;
  const r = pieces(part.geo).list.map((c) => c.s.x < 0.12 && c.s.z < 0.12 && c.s.y > 0.12 && c.max.y < slide.min.y && Math.abs(c.c.x - (slide.min.x + slide.max.x) / 2) < 0.1 && c.c.z > slide.min.z && c.c.z < slide.max.z);
  return r.includes(true) ? r : null;
}

export function measure(parts: Part[]): PressDie | null {
  const slide = slideBox(parts);
  if (!slide) return null;
  const seyi = isSeyi(parts);
  const plate = stripePlate(parts, slide);
  const c = slide.getCenter(new Vector3());
  let up = slide.min.y;
  const low: { min: Vector3; max: Vector3 }[] = [];
  const still: { p: Part; of: Int32Array; skip: boolean[] }[] = [];
  // upper die first: the pieces under the slide that go with it
  for (const p of parts) {
    const { list, of } = pieces(p.geo);
    const moves = tok(p.name).some((x) => SLIDE.test(x)) ? list.map(() => true) : (riders(p, slide, seyi, plate) ?? list.map(() => false));
    const pin = pins(p, slide);
    list.forEach((q, i) => {
      if (moves[i]) {
        if (q.s.x > 0.1 && q.s.z > 0.1) up = Math.min(up, q.min.y);
      } else if (!pin?.[i]) low.push(q);
    });
    still.push({ p, of, skip: moves.map((m, i) => m || !!pin?.[i]) });
  }
  let y = 0;
  let die = low[0];
  for (const q of low) {
    if (q.max.y > up + 0.08 || q.max.y < y || q.max.x - q.min.x < 0.1 || q.max.z - q.min.z < 0.1) continue;
    if (q.min.x > c.x - 0.05 || q.max.x < c.x + 0.05 || q.min.z > c.z - 0.05 || q.max.z < c.z + 0.05) continue;
    y = q.max.y;
    die = q;
  }
  // a large flat bed (no lower die in the model): the part lies in the middle of the slide
  const own = die.max.x - die.min.x < 1.1;
  const x = own ? (die.min.x + die.max.x) / 2 : c.x;
  const z = own ? Math.min((die.min.z + die.max.z) / 2, c.z + 0.1) : seyi ? 0.22 : c.z;
  const hx = Math.min((slide.max.x - slide.min.x) / 2, own ? (die.max.x - die.min.x) / 2 : 9);
  const hz = Math.min((slide.max.z - slide.min.z) / 2, own ? (die.max.z - die.min.z) / 2 : 9);
  const sky = Array.from({ length: SKY_N }, () => -9);
  const t = new Triangle(), b = new Box3();
  const y0 = y + 0.16, y1 = y + 0.5;
  for (const { p, of, skip } of still) {
    const pos = p.geo.attributes.position, ix = p.geo.index!;
    for (let i = 0; i < ix.count; i += 3) {
      if (skip[of[ix.getX(i)]]) continue;
      t.setFromAttributeAndIndices(pos, ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
      if (Math.max(t.a.y, t.b.y, t.c.y) < y0 || Math.min(t.a.y, t.b.y, t.c.y) > y1) continue;
      const far = Math.max(t.a.z, t.b.z, t.c.z);
      if (far < z) continue;
      const x0 = Math.min(t.a.x, t.b.x, t.c.x), x1 = Math.max(t.a.x, t.b.x, t.c.x);
      for (let k = Math.max(0, Math.floor((x0 - SKY0) / SKY_D)); k < SKY_N && SKY0 + k * SKY_D < x1; k++) {
        if (far <= sky[k]) continue;
        b.min.set(SKY0 + k * SKY_D, y0, z);
        b.max.set(SKY0 + (k + 1) * SKY_D, y1, 9);
        if (b.intersectsTriangle(t)) sky[k] = far;
      }
    }
  }
  const r2 = (v: number) => Math.round(v * 1000) / 1000 + 0; // + 0: no -0
  return { x: r2(x), z: r2(z), y: r2(y), up: r2(up), hx: r2(hx), hz: r2(hz), sky: sky.map(r2) };
}
