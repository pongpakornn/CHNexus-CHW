// Changes นนท์ asked for on top of the friend's plant file (2026-12-16) · applied by model-line-lod.mjs to every new file before the shell GLBs are baked.
//   Boxes = [x0, x1, z0, z1] in plant metres (+X west, +Z north). A part goes when it lies completely inside the box.
//   Boxes / pallets taken out here can be put back one by one: MASTER DATA > MODEL LINE > LAYOUT > toolbox (PALLET, BOX).
const TOTES = /^M_(F5N_(Tote|CardGrey|Tag|TextWorn|News|BoxParts)|STM_Box(Parts|Green|Black))/;
const STM_BOXES = /^M_STM_(BoxBlack|BoxParts|StickerGreen|LabelYellow)$/;
export const DROP = [
  { area: "area_F9_STM_line", mat: /^(?!M_STM_LineWhite$)/, box: [227.95, 230.97, -17.7, -16.3] }, // pallet + box stack beside STAGING: only the white squares stay
  { area: "area_F9_STM_line", mat: STM_BOXES, box: [227.1, 232.1, -49.5, -18.9] }, // boxes on the racks, both sides of the conveyor
  { area: "area_F9_STM_line", mat: STM_BOXES, box: [233.2, 237, -49.5, -20.3] },
  { area: "area_F9_storage", mat: /./, box: [219.3, 232.2, -11.6, -2.3] }, // 35 pallets north of the STM line
  { area: "area_F5_north_store", mat: TOTES, box: [106.7, 121, -12.8, 0.1] }, // STORE-WIP: racks stay, boxes go
  { area: "area_F5_north_store", mat: /^M_F5N_TarpTan$/, box: [106, 121, -13, 0.2] }, // second skin on the blue sheet: the two flickered through each other
  { area: "area_F8_coil_store", mat: /^M_EDL_PipeGreen$/, box: [205, 211.6, -35.6, -23] }, // round pipes -> square steel (below)
  ...[[3.4, 3.95], [-64, -63.4]].map(([z0, z1]) => ({ area: "site_Site", mat: /^web_road_line$/, box: [-60, 270, z0, z1] })), // thin centre dashes: replaced by the wide ones in roads()
];
/** labels, papers and cards stuck on a part that went */
const RIDER = /Text|Paper|Sheet|Sticker|Label|Card|Tag|News|Parts|SignWhite/;
/** a piece of rack copied and squeezed into a gap · to = [x0, x1, z0, z1] of the copy */
export const COPY = [
  { area: "area_F9_STM_line", from: [227.85, 231.9, -26.46, -25.24], to: [227.85, 231.9, -22.85, -22.06] }, // missing bay: the row now ends level with the row opposite
  ...[[115.15, -12.75], [117.33, -12.75], [112, -12.75]].map(([x, z]) => ({ area: "floor_point_calls", from: [112.7, 113.3, -45.9, -45.4], to: [x - 0.3, x + 0.3, z - 0.25, z + 0.25] })), // STOP marks at the aisles of STORE-WIP
];

const COLOR = { white: [0.7, 0.7, 0.67], steel: [0.012, 0.235, 0.12], sign: [0.95, 0.95, 0.95], orange: [0.92, 0.24, 0.012], asphalt: [0.035, 0.036, 0.04], line: [0.95, 0.95, 0.95], yellow: [0.95, 0.6, 0.02], verge: [0.2, 0.36, 0.12], alu: [0.5, 0.5, 0.52], green: [0.02, 0.35, 0.13], kerb: [0.6, 0.6, 0.58] };
const FACES = [[1, 2, 6, 5], [0, 4, 7, 3], [3, 7, 6, 2], [0, 1, 5, 4], [4, 5, 6, 7], [0, 3, 2, 1]];
function kit() {
  const parts = new Map();
  const quad = (c, list) => {
    const p = parts.get(c) ?? { pos: [], I: [] };
    parts.set(c, p);
    const s = p.pos.length / 3;
    p.pos.push(...list.flat());
    p.I.push(s, s + 1, s + 2, s, s + 2, s + 3);
  };
  const box = (c, x0, x1, y0, y1, z0, z1) => {
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const f of FACES) quad(c, f.map((i) => v[i]));
  };
  /** flat strip on the floor from a to b */
  const strip = (c, [ax, az], [bx, bz], w, y) => {
    const l = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [((bz - az) / l) * (w / 2), (-(bx - ax) / l) * (w / 2)];
    quad(c, [[ax - nx, y, az - nz], [ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz]]);
  };
  const dash = (c, [ax, az], [bx, bz], w, y, on, off) => {
    const l = Math.hypot(bx - ax, bz - az);
    const at = (t) => [ax + ((bx - ax) * t) / l, az + ((bz - az) * t) / l];
    for (let t = 0; t < l; t += on + off) strip(c, at(t), at(Math.min(l, t + on)), w, y);
  };
  const frame = (c, x0, x1, z0, z1, w, y) => {
    strip(c, [x0 - w / 2, z0], [x1 + w / 2, z0], w, y);
    strip(c, [x0 - w / 2, z1], [x1 + w / 2, z1], w, y);
    strip(c, [x0, z0 + w / 2], [x0, z1 - w / 2], w, y);
    strip(c, [x1, z0 + w / 2], [x1, z1 - w / 2], w, y);
  };
  const out = (g) => [...parts].map(([c, p]) => {
    const pos = Float32Array.from(p.pos);
    return { g, pos, nor: null, I: Uint32Array.from(p.I), mat: { name: `NEW_${c}`, pbrMetallicRoughness: { baseColorFactor: [...COLOR[c], 1] } } };
  });
  return { box, strip, dash, frame, out };
}

/** F8 coil store: two-storey rack of square steel as in นนท์'s photo (deep beam along the aisle, flat channel posts standing on it) */
function coilRacks() {
  const k = kit();
  const bays = [-35.5, -32.4, -29.3, -26.2, -23.1];
  for (const x0 of [205.11, 207.96, 210.36]) {
    const x1 = x0 + 1.13;
    for (const [x, s] of [[x0, -1], [x1, 1]]) {
      k.box("steel", x - 0.05, x + 0.05, 0.02, 0.12, -35.57, -23.03); // floor beam
      k.box("steel", x - 0.05, x + 0.05, 1.17, 1.33, -35.57, -23.03); // deep beam between the storeys
      for (const z of bays) {
        k.box("steel", x - 0.06, x + 0.06, 0.12, 1.17, z - 0.07, z + 0.07);
        // upper post = channel: web to the aisle + two flanges
        k.box("steel", x + s * 0.05 - 0.01, x + s * 0.05 + 0.01, 1.33, 2.38, z - 0.1, z + 0.1);
        for (const f of [-0.09, 0.09]) k.box("steel", x - 0.05, x + 0.05, 1.33, 2.38, z + f - 0.01, z + f + 0.01);
      }
      for (const z of bays.slice(0, 4)) k.box("sign", x + s * 0.05 - 0.006, x + s * 0.05 + 0.006, 1.19, 1.31, z + 1.4, z + 1.7); // location plate of the bay
    }
    for (const z of bays) for (const y of [0.02, 1.2]) k.box("steel", x0 + 0.05, x1 - 0.05, y, y + 0.1, z - 0.05, z + 0.05);
    for (const x of [x0 + 0.295, x0 + 0.835]) for (const y of [0.16, 1.33]) k.box("steel", x - 0.04, x + 0.04, y, y + 0.09, -35.57, -23.03); // rails the coils lie on
  }
  return k.out("area_F8_coil_store");
}
/** STORE-WIP floor + KANBAN board as in นนท์'s videos */
function storeWip() {
  const k = kit();
  for (const [x0, x1] of [[117.69, 118.89], [115.76, 116.92], [113.39, 114.59], [108.93, 110.75]]) {
    const [a, b, n, s] = [x0 - 0.12, x1 + 0.12, -1.1, -12.5];
    for (const x of [a, b]) k.dash("orange", [x, n], [x, s], 0.06, 0.028, 0.3, 0.12);
    k.strip("orange", [a, s], [a + 0.35, s - 0.4], 0.06, 0.028); // cut corners at the walkway
    k.strip("orange", [b, s], [b - 0.35, s - 0.4], 0.06, 0.028);
    k.strip("orange", [a + 0.35, s - 0.4], [b - 0.35, s - 0.4], 0.06, 0.028);
  }
  for (const z of [-10.75, -9.65]) k.box("alu", 106.86, 106.9, 0.02, 1.95, z - 0.02, z + 0.02);
  k.box("alu", 106.86, 106.91, 1.05, 1.95, -10.77, -9.63);
  k.box("sign", 106.9, 106.92, 1.08, 1.92, -10.73, -9.67);
  k.box("green", 106.92, 106.93, 1.68, 1.86, -10.25, -10.15);
  return k.out("area_F5_north_store");
}
/** roads: edge lines on the ring road inside the fence + the public road in front of the two gates (width is an estimate) */
function roads() {
  const k = kit();
  const Y = 0.07; // high enough to never flicker with the road from far away
  for (const z of [0.55, 6.8]) k.strip("line", [-59.6, z], [267.6, z], 0.3, Y);
  for (const z of [-60.6, -66.85]) k.strip("line", [-59.6, z], [267.6, z], 0.3, Y);
  for (const z of [3.67, -63.72]) k.dash("line", [-57, z], [267, z], 0.35, Y, 4, 4); // centre line
  k.box("asphalt", -74, -60.9, -0.16, -0.07, -130, 50);
  for (const [z0, z1] of [[-67.22, -60.22], [0.17, 7.17]]) k.box("asphalt", -60.9, -59.9, -0.16, -0.07, z0, z1); // gates
  for (const x of [-73.6, -61.4]) k.strip("line", [x, -130], [x, 50], 0.3, 0.02);
  k.dash("yellow", [-67.5, -130], [-67.5, 50], 0.35, 0.02, 4, 4);
  k.box("kerb", -74.3, -74, -0.12, 0.06, -130, 50);
  k.box("verge", -80, -74.3, -0.14, -0.02, -130, 50);
  return k.out("site_Site");
}
export const ADD = { extras: () => {
  const k = kit();
  k.frame("white", 219.3, 232.1, -11.5, -2.3, 0.1, 0.028);
  return [...k.out("area_F9_storage"), ...coilRacks(), ...storeWip()];
}, site: roads };
/** darker road so it stands out from the pale ground */
export const RECOLOR = { web_asphalt: COLOR.asphalt };

/** connected parts of one piece: index list + bounds */
export function looseParts({ pos, I }) {
  const key = new Map();
  const par = Array.from({ length: pos.length / 3 }, (_, v) => {
    const h = [0, 1, 2].map((c) => Math.round(pos[v * 3 + c] * 1e3)).join();
    return key.get(h) ?? (key.set(h, v), v);
  });
  const find = (v) => {
    while (par[v] !== v) v = par[v] = par[par[v]];
    return v;
  };
  for (let k = 0; k < I.length; k += 3) {
    par[find(I[k])] = find(I[k + 1]);
    par[find(I[k + 1])] = find(I[k + 2]);
  }
  const by = new Map();
  for (let k = 0; k < I.length; k++) {
    const r = find(I[k]);
    const p = by.get(r) ?? { idx: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    by.set(r, p);
    p.idx.push(I[k]);
    for (let c = 0; c < 3; c++) {
      p.lo[c] = Math.min(p.lo[c], pos[I[k] * 3 + c]);
      p.hi[c] = Math.max(p.hi[c], pos[I[k] * 3 + c]);
    }
  }
  return [...by.values()];
}
const inside = (p, [x0, x1, z0, z1]) => p.lo[0] >= x0 && p.hi[0] <= x1 && p.lo[2] >= z0 && p.hi[2] <= z1;

/** raw = pieces { g: node, pos, nor, I, mat } of one file, changed in place */
export function applyEdits(file, raw) {
  const log = [];
  for (const r of raw) if (RECOLOR[r.mat.name]) r.mat = { ...r.mat, pbrMetallicRoughness: { baseColorFactor: [...RECOLOR[r.mat.name], 1] } };
  for (const area of new Set([...DROP, ...COPY].map((e) => e.area))) {
    const pieces = raw.filter((r) => r.g === area);
    if (!pieces.length) continue;
    const loose = pieces.map((r) => looseParts(r));
    const gone = []; // bounds of what went
    const cut = new Set();
    for (const e of DROP.filter((d) => d.area === area)) {
      let n = 0;
      pieces.forEach((r, i) => e.mat.test(r.mat.name ?? "") && loose[i].forEach((p) => inside(p, e.box) && !cut.has(p) && (cut.add(p), gone.push(p), n++)));
      log.push(`${area} ${e.mat}: ${n} parts`);
      if (!n) throw new Error(`edit finds nothing: ${area} ${e.mat} ${e.box} (the plant file changed: update model-line-edits.mjs)`);
    }
    // riders: look up the removed parts by 1 m floor cell
    const G = 0.04;
    const cells = new Map();
    for (const p of gone) for (let x = Math.floor(p.lo[0] - G); x <= Math.floor(p.hi[0] + G); x++) for (let z = Math.floor(p.lo[2] - G); z <= Math.floor(p.hi[2] + G); z++) (cells.get(`${x},${z}`) ?? cells.set(`${x},${z}`, []).get(`${x},${z}`)).push(p);
    pieces.forEach((r, i) => {
      if (!RIDER.test(r.mat.name ?? "")) return;
      for (const p of loose[i]) {
        if (cut.has(p) || Math.max(...[0, 1, 2].map((c) => p.hi[c] - p.lo[c])) > 0.8) continue;
        const near = cells.get(`${Math.floor((p.lo[0] + p.hi[0]) / 2)},${Math.floor((p.lo[2] + p.hi[2]) / 2)}`) ?? [];
        if (near.some((q) => [0, 1, 2].every((c) => { const m = (p.lo[c] + p.hi[c]) / 2; return m >= q.lo[c] - G && m <= q.hi[c] + G; }))) cut.add(p);
      }
    });
    const keep = loose.map((l) => l.filter((p) => !cut.has(p)));
    for (const e of COPY.filter((d) => d.area === area)) {
      let n = 0;
      pieces.forEach((r, i) => {
        const idx = keep[i].filter((p) => inside(p, e.from)).flatMap((p) => p.idx);
        if (!idx.length) return;
        n++;
        const pos = new Float32Array(idx.length * 3);
        idx.forEach((v, k) => {
          const [x, y, z] = [r.pos[v * 3], r.pos[v * 3 + 1], r.pos[v * 3 + 2]];
          pos.set([e.to[0] + ((x - e.from[0]) / (e.from[1] - e.from[0])) * (e.to[1] - e.to[0]), y, e.to[2] + ((z - e.from[2]) / (e.from[3] - e.from[2])) * (e.to[3] - e.to[2])], k * 3);
        });
        raw.push({ ...r, pos, nor: null, I: Uint32Array.from(idx, (_, k) => k) });
      });
      if (!n) throw new Error(`copy finds nothing: ${area} ${e.from}`);
    }
    pieces.forEach((r, i) => (r.I = Uint32Array.from(keep[i].flatMap((p) => p.idx))));
  }
  raw.push(...(ADD[file]?.() ?? []));
  if (log.length) console.log(`edits in ${file}:\n  ` + log.join("\n  "));
}
