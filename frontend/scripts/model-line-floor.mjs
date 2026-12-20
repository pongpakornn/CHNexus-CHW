// Base floor marks (PLAN-model-line-flex4.md): the painted floor of the plant that is a rectangle, a straight line or a rectangular frame leaves the bake
// and becomes an item of src/app/(app)/model-line/floor.json (id FL-<AREA>-<n>), drawn and edited by LAYOUT like a FLOOR_FILL / FLOOR_LINE / FLOOR_FRAME tool.
//   Called by model-line-lod.mjs on every shell file: takeFloor() cuts the paint out of the pieces, writeFloor() writes the list (with --out: into that folder).
//   Stays baked: the base floor (group floor) and paint of its own green, the grey road, letters / labels / compass, STOP marks, road paint outside the plant,
//   everything that is not a rectangle (slanted hazard blocks, arrows, chamfers of more than one quad), bits under the size limits, colours far from the paint list.
//   Ids are APPEND ONLY: a mark that is still at its place keeps the id it has in floor.json, a new one gets the next number of its area.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { looseParts } from "./model-line-edits.mjs";

export const FLOOR_FILE = fileURLToPath(new URL("../src/app/(app)/model-line/floor.json", import.meta.url));
// same list as FLOOR_COLORS of plantLayout.ts (HAZARD is a pattern, never the nearest colour)
const PAINT = { YELLOW: "#f2c81d", ORANGE: "#f08a24", WHITE: "#f4f4f1", RED: "#d63a32", BLUE: "#2f6fd6", GREEN: "#2e9e57", WALKWAY: "#6cb4e4", GREY: "#8a8f98", BLACK: "#1b1d20" };
const TH = { YELLOW: "เหลือง", ORANGE: "ส้ม", WHITE: "ขาว", RED: "แดง", BLUE: "น้ำเงิน", GREEN: "เขียว", WALKWAY: "ฟ้าทางเดิน", GREY: "เทา", BLACK: "ดำ" };
const LIMIT = { size: [0.2, 60], lineW: [0.03, 1] }; // FLOOR_LIMIT of plantLayout.ts = the API
const LINE_MAX = 0.3; // a strip up to this wide is a line, wider = a fill
const LINE_MIN = 0.5; // a single strip shorter than this stays baked (letters, zebra bars, ticks)
const FAR_COLOR = 0.3; // sRGB distance to the nearest paint: more = not floor paint (mats, plates, the dark floor green)
const SKIP_GROUP = /^(floor|floor_labels|compass)$/;
const SKIP_MAT = /label|dir_paint|Text|Sign/;
const SITE_PAINT = /walkway_(green|yellow)_paint/; // site.glb: only the walkway beside the office, the road paint stays

const srgb = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const r2 = (v) => Math.round(v * 100) / 100;
/** linear colour of the bake -> name of the nearest paint, null = too far from all */
export function paintOf(lin, mat = "") {
  if (/PedLane/.test(mat)) return "WALKWAY";
  if (Math.hypot(lin[0] - 0.006, lin[1] - 0.13, lin[2] - 0.037) < 0.02) return null; // the green of the base floor (web_M_Epoxy_Green_F4): patches of floor, as a GREEN item they would stand out
  const c = lin.slice(0, 3).map(srgb);
  if (Math.max(...c) < 0.5) return null; // dark: rubber mats, steel plates, the road
  let best = [null, FAR_COLOR];
  for (const [name, h] of Object.entries(PAINT)) {
    const d = Math.hypot(...hex(h).map((v, i) => v - c[i]));
    if (d < best[1]) best = [name, d];
  }
  return best[0] === "GREY" || best[0] === "BLACK" ? null : best[0]; // shortcut: grey / black paint (road, mats, plates) stays baked, add them when นนท์ wants those to move
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** the part as ONE rectangle at any angle { cx, cz, len, wid, ang (degrees of rotY, 0..180) }, null = it is none */
function oneRect(pts, area, fit = 0.985) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const hull = [];
  for (const side of [p, [...p].reverse()]) {
    const h = [];
    for (const q of side) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop();
      h.push(q);
    }
    hull.push(...h.slice(0, -1));
  }
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const [a, b] = [hull[i], hull[(i + 1) % hull.length]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const q of hull) {
      const [u, v] = [q[0] * ux + q[1] * uz, -q[0] * uz + q[1] * ux];
      [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
    }
    if (!best || (u1 - u0) * (v1 - v0) < best.a) best = { a: (u1 - u0) * (v1 - v0), ux, uz, u0, u1, v0, v1 };
  }
  if (!best || best.a < 1e-6 || area < best.a * fit || area > best.a * 1.01) return null;
  const { ux, uz, u0, u1, v0, v1 } = best;
  const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const long = u1 - u0 >= v1 - v0;
  const [dx, dz] = long ? [ux, uz] : [-uz, ux];
  let ang = (Math.atan2(-dz, dx) * 180) / Math.PI;
  ang = ((ang % 180) + 180) % 180;
  for (const s of [0, 90, 180]) if (Math.abs(ang - s) < 0.3) ang = s % 180; // the plant grid
  return { cx: mu * ux - mv * uz, cz: mu * uz + mv * ux, len: Math.max(u1 - u0, v1 - v0), wid: Math.min(u1 - u0, v1 - v0), ang };
}
const axisRect = (x0, x1, z0, z1) => ({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, len: Math.max(x1 - x0, z1 - z0), wid: Math.min(x1 - x0, z1 - z0), ang: x1 - x0 >= z1 - z0 ? 0 : 90 });
/** a part whose every edge runs along x or z (frames, corners, crossings, cut by the widening) -> its longest strips both ways (they overlap at crossings), null = it has slanted edges */
function gridRects(tris, area) {
  const [xs, zs] = [0, 1].map((c) => [...new Set(tris.flat().map((p) => Math.round(p[c] * 1e3) / 1e3))].sort((a, b) => a - b));
  const [nx, nz] = [xs.length - 1, zs.length - 1];
  if (nx < 1 || nz < 1 || nx * nz > 60000) return null;
  const on = new Uint8Array(nx * nz);
  let got = 0;
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++) {
      const q = [(xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2];
      if (!tris.some(([a, b, c]) => { const [d1, d2, d3] = [cross(a, b, q), cross(b, c, q), cross(c, a, q)]; return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0); })) continue;
      on[i * nz + k] = 1;
      got += (xs[i + 1] - xs[i]) * (zs[k + 1] - zs[k]);
    }
  if (Math.abs(got - area) > area * 0.015) return null;
  /** runs of covered cells along one axis, equal runs of neighbouring rows joined · rows = runs along x */
  const strips = (rows) => {
    const [na, nb] = rows ? [nz, nx] : [nx, nz];
    const at = (a, b) => (rows ? on[b * nz + a] : on[a * nz + b]);
    const out = [];
    let open = new Map(); // "b0,b1" -> rect still growing
    for (let a = 0; a < na; a++) {
      const next = new Map();
      for (let b = 0; b < nb; b++) {
        if (!at(a, b)) continue;
        const b0 = b;
        while (b + 1 < nb && at(a, b + 1)) b++;
        const key = `${b0},${b}`;
        const r = open.get(key) ?? { b0, b1: b, a0: a };
        if (!open.has(key)) out.push(r);
        r.a1 = a;
        next.set(key, r);
      }
      open = next;
    }
    return out.map((r) => (rows ? [xs[r.b0], xs[r.b1 + 1], zs[r.a0], zs[r.a1 + 1]] : [xs[r.a0], xs[r.a1 + 1], zs[r.b0], zs[r.b1 + 1]]));
  };
  const [byRow, byCol] = [strips(true), strips(false)];
  const pick = [...byRow.filter((r) => r[1] - r[0] >= r[3] - r[2]), ...byCol.filter((r) => r[3] - r[2] > r[1] - r[0])];
  const rest = byRow.filter((r) => !pick.some((q) => q[0] <= r[0] + 1e-6 && q[1] >= r[1] - 1e-6 && q[2] <= r[2] + 1e-6 && q[3] >= r[3] - 1e-6)); // cells in no long strip
  const all = [...pick, ...rest.filter((r) => !pick.includes(r))];
  return all.length > 400 ? null : all.map((r) => axisRect(...r));
}
/** a net of painted lines with slanted corners (the yellow frames of the bays: strips of two triangles, mitred) -> one strip per pair of triangles that share their long edge,
 *  each with idx = its triangles · null = less than 90 % of the part are such strips (a letter, a patch: it stays as it is) */
function stripRects(pos, idx, tris, area) {
  const key = (v) => `${Math.round(pos[v * 3] * 1e3)},${Math.round(pos[v * 3 + 2] * 1e3)}`;
  const edges = new Map(); // "a|b" -> { len, t: triangles }
  tris.forEach((t, k) => {
    for (let i = 0; i < 3; i++) {
      const [a, b] = [key(idx[k * 3 + i]), key(idx[k * 3 + ((i + 1) % 3)])].sort();
      const e = edges.get(`${a}|${b}`) ?? { len: Math.hypot(t[i][0] - t[(i + 1) % 3][0], t[i][1] - t[(i + 1) % 3][1]), t: [] };
      edges.set(`${a}|${b}`, e);
      e.t.push(k);
    }
  });
  const used = new Set();
  const out = [];
  let got = 0;
  for (const e of [...edges.values()].filter((e) => e.t.length === 2).sort((a, b) => b.len - a.len)) {
    const [i, k] = e.t;
    if (used.has(i) || used.has(k)) continue;
    const a = (Math.abs(cross(...tris[i])) + Math.abs(cross(...tris[k]))) / 2;
    const q = oneRect([...new Map([...tris[i], ...tris[k]].map((p) => [p.join(), p])).values()], a, 0.88);
    if (!q || q.wid > LINE_MAX || q.len < 0.3 || q.len < q.wid * 3) continue;
    used.add(i).add(k);
    got += a;
    out.push({ ...q, idx: [i, k].flatMap((t) => [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]]) });
  }
  return got >= area * 0.9 ? { rects: out, rest: tris.flatMap((_, t) => (used.has(t) ? [] : [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]])) } : null;
}
/** corners of a rectangle, grown by g */
const inRect = (q, [x, z], g = 0) => {
  const a = (q.ang * Math.PI) / 180;
  const [u, v] = [(x - q.cx) * Math.cos(a) - (z - q.cz) * Math.sin(a), (x - q.cx) * Math.sin(a) + (z - q.cz) * Math.cos(a)];
  return Math.abs(u) <= q.len / 2 + g && Math.abs(v) <= q.wid / 2 + g;
};
const within = (v, [a, b]) => v >= a - 1e-6 && v <= b + 1e-6;
/** pieces not longer than the limit */
const cut = (len) => Math.ceil(len / LIMIT.size[1] - 1e-6);

let nets = 0; // number of the last net of mitred strips (stripRects): its lines share a group
const near = new Map(); // file -> items of its near bake (the far copy loses the same paint)
const kept = new Map(); // what stayed baked: "group | material" -> parts
/** raw = pieces of one bake, changed in place: the paint that becomes an item goes · far = the 10 cm copy: only what the near bake took */
export function takeFloor(file, raw, far) {
  const prims = [];
  const parts = [];
  for (const r of raw) {
    if (r.prop || !r.I.length || SKIP_GROUP.test(r.g) || SKIP_MAT.test(r.mat.name ?? "")) continue;
    if (file === "site" && !SITE_PAINT.test(r.mat.name ?? "")) continue;
    const base = r.mat.pbrMetallicRoughness?.baseColorFactor ?? [0.67, 0.67, 0.67, 1];
    if (r.mat.alphaMode === "BLEND" || (base[3] ?? 1) < 1) continue;
    let low = Infinity;
    for (let k = 1; k < r.pos.length; k += 3) low = Math.min(low, r.pos[k]);
    if (low > 0.09) continue;
    const color = paintOf(base, r.mat.name);
    const rec = { r, keep: [], list: [] };
    for (const p of looseParts(r)) {
      const flat = p.hi[1] - p.lo[1] <= 0.004 && p.hi[1] <= 0.09 && p.lo[1] >= 0.004;
      let rects = null;
      if (flat && color) {
        const tris = [];
        let area = 0;
        for (let k = 0; k < p.idx.length; k += 3) {
          const t = [0, 1, 2].map((i) => [r.pos[p.idx[k + i] * 3], r.pos[p.idx[k + i] * 3 + 2]]);
          tris.push(t);
          area += Math.abs(cross(...t)) / 2;
        }
        if (area > 1e-4) {
          const pts = [...new Map(tris.flat().map((q) => [`${Math.round(q[0] * 1e4)},${Math.round(q[1] * 1e4)}`, q])).values()];
          const one = pts.length <= 400 ? oneRect(pts, area) : null;
          rects = one ? [one] : tris.length > 2 && tris.length <= 1200 ? gridRects(tris, area) : null;
          if (!rects && tris.length > 2 && Math.max(p.hi[0] - p.lo[0], p.hi[2] - p.lo[2]) >= 2) {
            const net = stripRects(r.pos, p.idx, tris, area);
            if (net) {
              rects = net.rects;
              rec.keep.push(...net.rest);
            }
          }
        }
      }
      if (!rects) {
        if (flat && !far) kept.set(`${r.g} | ${r.mat.name}`, (kept.get(`${r.g} | ${r.mat.name}`) ?? 0) + 1);
        rec.keep.push(...p.idx);
        continue;
      }
      const net = rects[0]?.idx ? ++nets : 0;
      const part = { idx: net ? rects.flatMap((q) => q.idx) : p.idx, y: p.lo[1], rects: rects.map((q) => ({ ...q, color, y: p.lo[1], used: false, net })) };
      rec.list.push(part);
      prims.push(...part.rects);
    }
    if (rec.list.length) parts.push(rec);
  }

  const items = far ? null : build(prims);
  if (far) {
    const mine = near.get(file) ?? (fs.existsSync(FLOOR_FILE) ? JSON.parse(fs.readFileSync(FLOOR_FILE, "utf8")) : []); // near copy up to date: the released list
    const boxes = mine.map((it) => ({ color: it.color, cx: it.x, cz: it.z, ang: it.rotY, ...(it.fileName === "FLOOR_LINE.glb" ? { len: it.w, wid: it.lineW } : { len: it.w, wid: it.d }) }));
    for (const q of prims) q.used = boxes.some((b) => b.color === q.color && inRect(b, [q.cx, q.cz], 0.08));
  } else near.set(file, items);

  // out of the pieces: the paint that became an item; a part of which only some strips went is redrawn as those that stay
  let gone = 0;
  for (const { r, keep, list } of parts) {
    const pos = [...r.pos];
    for (const { idx, y, rects } of list) {
      if (!rects.some((q) => q.used)) {
        keep.push(...idx);
        if (!far) kept.set(`${r.g} | ${r.mat.name}`, (kept.get(`${r.g} | ${r.mat.name}`) ?? 0) + 1);
        continue;
      }
      gone += idx.length / 3;
      for (const q of rects.filter((q) => !q.used)) {
        if (q.idx) {
          keep.push(...q.idx); // a strip of a net: its own triangles
          continue;
        }
        const [hx, hz] = q.ang === 0 ? [q.len / 2, q.wid / 2] : [q.wid / 2, q.len / 2]; // strips of gridRects only: along x or z
        const s = pos.length / 3;
        pos.push(q.cx - hx, y, q.cz - hz, q.cx - hx, y, q.cz + hz, q.cx + hx, y, q.cz + hz, q.cx + hx, y, q.cz - hz);
        keep.push(s, s + 1, s + 2, s, s + 2, s + 3);
      }
    }
    if (pos.length > r.pos.length) {
      if (r.nor) r.nor = Float32Array.from([...r.nor, ...Array.from({ length: (pos.length - r.pos.length) / 3 }, () => [0, 1, 0]).flat()]);
      r.pos = Float32Array.from(pos);
    }
    r.I = Uint32Array.from(keep);
  }
  if (!far) {
    const n = (f) => items.filter((it) => it.fileName === `FLOOR_${f}.glb`).length;
    console.log(`floor ${file}: ${items.length} items (${n("FILL")} fills, ${n("LINE")} lines, ${n("FRAME")} frames), ${gone} triangles left the bake`);
  }
  return items;
}

/** rectangles of one bake -> floor items (without id / name), marks the ones it used */
function build(prims) {
  const items = [];
  const layer = (y) => Math.max(-50, Math.min(50, Math.round(y * 1000) - 30)); // 1 = 1 mm above FLOOR_H (0.03): the order of the old paint
  const add = (fileName, q, more, used) => {
    const n = cut(q.len);
    const a = (q.ang * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n - 0.5) * q.len;
      items.push({ fileName, x: r2(q.cx + t * Math.cos(a)), z: r2(q.cz - t * Math.sin(a)), rotY: r2(q.ang), w: r2(q.len / n), color: q.color, layer: layer(q.y), ...more });
    }
    for (const u of used) u.used = true;
  };
  // fills
  for (const q of prims.filter((q) => q.wid > LINE_MAX)) {
    if (q.wid > LIMIT.size[1] || q.len * q.wid < 0.2) continue;
    if (q.ang === 90) {
      // along z: no turn, cut along its depth
      const n = cut(q.len);
      for (let i = 0; i < n; i++) items.push({ fileName: "FLOOR_FILL.glb", x: r2(q.cx), z: r2(q.cz + ((i + 0.5) / n - 0.5) * q.len), rotY: 0, w: r2(q.wid), d: r2(q.len / n), lineW: null, color: q.color, lineStyle: "SOLID", layer: layer(q.y) });
      q.used = true;
    } else add("FLOOR_FILL.glb", q, { d: r2(q.wid), lineW: null, lineStyle: "SOLID" }, [q]);
  }
  // strips on one line (same paint, angle, width, height) -> solid runs, then rows of short ones = a dashed line
  const lanes = new Map();
  for (const q of prims.filter((q) => q.wid <= LINE_MAX && q.wid >= 0.025)) {
    const a = (q.ang * Math.PI) / 180;
    const [u, v] = [q.cx * Math.cos(a) - q.cz * Math.sin(a), q.cx * Math.sin(a) + q.cz * Math.cos(a)]; // u along the line, v across
    const key = `${q.color}|${q.ang.toFixed(1)}|${Math.round(q.wid * 100)}|${Math.round(v * 50)}`; // shortcut: 2 cm bins across, two strips either side of a bin edge do not join
    (lanes.get(key) ?? lanes.set(key, []).get(key)).push({ q, a: u - q.len / 2, b: u + q.len / 2, v });
  }
  const lines = [];
  for (const list of lanes.values()) {
    list.sort((p, q) => p.a - q.a);
    const { q: first, v } = list[0];
    const ang = (first.ang * Math.PI) / 180;
    const at = (u) => [u * Math.cos(ang) + v * Math.sin(ang), -u * Math.sin(ang) + v * Math.cos(ang)];
    const solid = [];
    for (const s of list) {
      const last = solid[solid.length - 1];
      const gap = last ? s.a - last.b : Infinity;
      const mid = last && at((last.b + s.a) / 2);
      if (last && (gap <= 0.02 || (gap <= 0.35 && prims.some((p) => p.color === first.color && p !== s.q && inRect(p, mid))))) {
        last.b = Math.max(last.b, s.b);
        last.of.push(s.q);
      } else solid.push({ a: s.a, b: s.b, of: [s.q] });
    }
    const middle = (list) => [...list].sort((p, q) => p - q)[list.length >> 1];
    const make = (a, b, of, lineStyle, dash) => {
      const [cx, cz] = at((a + b) / 2);
      lines.push({ cx, cz, len: b - a, wid: first.wid, ang: first.ang, color: first.color, y: first.y, of, lineStyle, dash, net: of.find((q) => q.net)?.net });
    };
    for (let i = 0; i < solid.length; ) {
      let k = i;
      while (k + 1 < solid.length && solid[k].b - solid[k].a <= 1.2 && solid[k + 1].b - solid[k + 1].a <= 1.2 && solid[k + 1].a - solid[k].b <= 1) k++;
      const run = solid.slice(i, k + 1);
      // dash = [painted, gap] of the old paint in metres (the middle one of each)
      if (k - i >= 2) make(solid[i].a, solid[k].b, run.flatMap((s) => s.of), "DASH", [middle(run.map((s) => s.b - s.a)), middle(run.slice(1).map((s, n) => s.a - run[n].b))].map(r2));
      else if (solid[i].b - solid[i].a >= LINE_MIN) make(solid[i].a, solid[i].b, solid[i].of, "SOLID");
      i = k - i >= 2 ? k + 1 : i + 1;
    }
  }
  // a comb of short bars side by side (zebra crossing, hatch of a hazard strip) is one picture: it stays baked
  const bars = new Map();
  for (const l of lines.filter((l) => l.lineStyle === "SOLID" && l.len <= 2.5)) {
    const a = (l.ang * Math.PI) / 180;
    const [u, v] = [l.cx * Math.cos(a) - l.cz * Math.sin(a), l.cx * Math.sin(a) + l.cz * Math.cos(a)];
    const key = `${l.color}|${l.ang.toFixed(1)}|${Math.round(l.wid * 50)}|${Math.round(l.len * 10)}|${Math.round(u * 5)}`;
    (bars.get(key) ?? bars.set(key, []).get(key)).push({ l, v });
  }
  const comb = new Set();
  for (const list of bars.values()) {
    list.sort((p, q) => p.v - q.v);
    for (let i = 0, k; i < list.length; i = k + 1) {
      for (k = i; k + 1 < list.length && list[k + 1].v - list[k].v <= Math.max(1, list[i].l.wid * 4); ) k++;
      if (k - i >= 2) for (const b of list.slice(i, k + 1)) comb.add(b.l);
    }
  }
  if (comb.size) lines.splice(0, lines.length, ...lines.filter((l) => !comb.has(l)));
  // four solid lines around a rectangle -> a frame (along x / z only)
  const taken = new Set();
  const flat = lines.filter((l) => l.lineStyle === "SOLID" && (l.ang === 0 || l.ang === 90));
  const same = (a, b) => a.color === b.color && Math.abs(a.wid - b.wid) < 0.015 && Math.abs(a.y - b.y) < 0.004;
  for (const h1 of flat.filter((l) => l.ang === 0))
    for (const h2 of flat.filter((l) => l.ang === 0 && l !== h1 && l.cz > h1.cz + 0.2)) {
      if (taken.has(h1) || taken.has(h2) || !same(h1, h2)) continue;
      const t = h1.wid + 0.03;
      if (Math.abs(h1.cx - h2.cx) > t || Math.abs(h1.len - h2.len) > t) continue;
      const [x0, x1, z0, z1] = [h1.cx - h1.len / 2, h1.cx + h1.len / 2, h1.cz - h1.wid / 2, h2.cz + h2.wid / 2];
      const side = (x) => flat.find((v) => v.ang === 90 && !taken.has(v) && same(v, h1) && Math.abs(v.cx - x) <= t && v.cz - v.len / 2 <= z0 + 2 * t && v.cz + v.len / 2 >= z1 - 2 * t && v.len <= z1 - z0 + t);
      const [v1, v2] = [side(x0 + h1.wid / 2), side(x1 - h1.wid / 2)];
      if (!v1 || !v2 || v1 === v2 || !within(x1 - x0, LIMIT.size) || !within(z1 - z0, LIMIT.size)) continue;
      for (const l of [h1, h2, v1, v2]) taken.add(l);
      items.push({ fileName: "FLOOR_FRAME.glb", x: r2((x0 + x1) / 2), z: r2((z0 + z1) / 2), rotY: 0, w: r2(x1 - x0), d: r2(z1 - z0), lineW: r2(h1.wid), color: h1.color, lineStyle: "SOLID", layer: layer(h1.y) });
      for (const u of [h1, h2, v1, v2].flatMap((l) => l.of)) u.used = true;
    }
  for (const l of lines.filter((l) => !taken.has(l))) add("FLOOR_LINE.glb", l, { d: null, lineW: r2(Math.max(LIMIT.lineW[0], l.wid)), lineStyle: l.lineStyle, ...(l.dash && { dash: l.dash }), ...(l.net && { net: l.net }) }, l.of);
  return items.filter((it) => within(it.w, LIMIT.size) && (it.d == null || within(it.d, LIMIT.size)) ? true : (() => { throw new Error(`floor item out of the size limits: ${JSON.stringify(it)}`); })());
}

/** all near bakes of this run -> floor.json · bays = BAYS of catalog.ts (area of a mark = the smallest factory around its middle, else OTHER) */
export function writeFloor(out, bays) {
  const made = ["factory_f1_f10_no_roof", "site", "extras"].map((f) => near.get(f));
  if (made.some((m) => !m)) return console.log("floor.json: not written, a shell file was not baked in this run (use --force)");
  const was = fs.existsSync(FLOOR_FILE) ? JSON.parse(fs.readFileSync(FLOOR_FILE, "utf8")) : [];
  const free = new Set(was);
  const areaOf = (it) => bays.filter((b) => it.x >= b.x0 && it.x <= b.x1 && it.z >= b.z0 && it.z <= b.z1).sort((p, q) => (p.x1 - p.x0) * (p.z1 - p.z0) - (q.x1 - q.x0) * (q.z1 - q.z0))[0]?.id ?? "OTHER";
  const order = [...bays.map((b) => b.id), "OTHER"];
  const rows = made.flat().map((it) => ({ ...it, area: areaOf(it) })).sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area) || a.z - b.z || a.x - b.x || a.fileName.localeCompare(b.fileName));
  const last = {};
  for (const w of was) {
    const [, area, n] = /^FL-(.+)-(\d+)$/.exec(w.id) ?? [];
    if (area) last[area] = Math.max(last[area] ?? 0, +n);
  }
  const tag = (area) => area.replace(".", "_"); // F4.1 -> FL-F4_1-<n>
  for (const it of rows) {
    const old = [...free].find((w) => w.fileName === it.fileName && Math.abs(w.x - it.x) <= 0.05 && Math.abs(w.z - it.z) <= 0.05 && Math.abs(w.w - it.w) <= 0.05 && Math.abs((w.d ?? 0) - (it.d ?? 0)) <= 0.05);
    if (old) free.delete(old);
    it.was = old;
    it.id = old?.id ?? `FL-${tag(it.area)}-${(last[tag(it.area)] = (last[tag(it.area)] ?? 0) + 1)}`;
  }
  // lines of one net of mitred strips (the yellow frame of a bay with cut corners) move together: group FLG-<AREA>-<n>, kept like the ids
  const lastG = {};
  for (const w of was) {
    const [, area, n] = /^FLG-(.+)-(\d+)$/.exec(w.group ?? "") ?? [];
    if (area) lastG[area] = Math.max(lastG[area] ?? 0, +n);
  }
  const groupOf = new Map();
  const given = new Set();
  for (const net of new Set(rows.map((it) => it.net).filter(Boolean))) {
    const of = rows.filter((it) => it.net === net);
    if (of.length < 2) continue;
    const old = of.map((it) => it.was?.group).find((g) => g && !given.has(g));
    const a = tag(of[0].area);
    groupOf.set(net, old ?? `FLG-${a}-${(lastG[a] = (lastG[a] ?? 0) + 1)}`);
    given.add(groupOf.get(net));
  }
  if (free.size) console.log(`!! floor marks that are gone, saved layouts may use them: ${[...free].map((w) => w.id).join(", ")}`);
  const kind = (it) => (it.fileName === "FLOOR_FILL.glb" ? ["FILL", "พื้นสี"] : it.fileName === "FLOOR_FRAME.glb" ? ["FRAME", "กรอบสี"] : it.lineStyle === "DASH" ? ["DASH LINE", "เส้นประสี"] : ["LINE", "เส้นสี"]);
  const num = (id) => +id.slice(id.lastIndexOf("-") + 1);
  const list = rows
    .sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area) || a.area.localeCompare(b.area) || num(a.id) - num(b.id))
    .map(({ area, id, fileName, x, z, rotY, w, d, lineW, color, lineStyle, layer, dash, net }) => {
      const [en, th] = kind({ fileName, lineStyle });
      const where = area === "OTHER" ? ["OTHER", "พื้นที่อื่น"] : area === "OFFICE" ? ["OFFICE", "สำนักงาน"] : [area, `โรง ${area.slice(1)}`];
      return { id, fileName, name: `${color === "WALKWAY" && en === "FILL" ? "WALKWAY" : `${color} ${en}`} ${id.slice(3)}`, th: `${th}${TH[color]} ${where[1]}`, x, z, rotY, w, d: d ?? null, lineW: lineW ?? null, color, lineStyle, layer, ...(dash && { dash }), ...(groupOf.has(net) && { group: groupOf.get(net) }) };
    });
  if (new Set(list.map((it) => it.id)).size !== list.length || list.some((it) => !PAINT[it.color] || (it.lineW != null && !within(it.lineW, LIMIT.lineW)))) throw new Error("floor.json: double id, unknown colour or line width out of its limits");
  fs.writeFileSync(out, `[\n${list.map((it) => JSON.stringify(it)).join(",\n")}\n]\n`);
  const by = {};
  for (const it of list) {
    const a = it.id.split("-")[1];
    by[a] ??= { FILL: 0, LINE: 0, FRAME: 0 };
    by[a][it.fileName.slice(6, -4)]++;
  }
  console.log(`floor.json: ${list.length} marks, ${(fs.statSync(out).size / 1024).toFixed(0)} KB · ` + Object.entries(by).map(([a, n]) => `${a} ${n.FILL}/${n.LINE}/${n.FRAME}`).join(", ") + " (fill/line/frame)");
  console.log("floor paint that stays baked (group | material: parts):\n  " + [...kept].sort().map(([k, n]) => `${k}: ${n}`).join("\n  "));
}
