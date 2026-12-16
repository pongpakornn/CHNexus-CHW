// STORE COMPONENT รอประกอบ: north end of F7, along the blue walkway, drawn from นนท์'s two photos (2026-12-17) · used by model-line-edits.mjs
//   Own axes as one sees it from the walkway: u = to the right (0 = left end of the racks), v = away from the walkway (0 = front of the racks), y = up.
import { letters } from "./model-line-equip.mjs";

/** floor of the store [x0, x1, z0, z1]: what the friend's file has in there goes */
export const STORE_COMPONENT = [167.02, 178.7, -12.45, -1.6];
const [X0, Z0, BAY, DEEP] = [178, -12.12, 1.325, 1.9];
const [WOOD, STEEL, TRACK, ROLL, CREAM, BLACK] = ["#b59a72", "#6d7478", "#83898d", "#dfe2e4", "#e9e0c4", "#1d1f22"];
const [GREEN, TEAL, BLUE, GREY, SIGN, LEAF] = ["#0f7a43", "#0b8f7c", "#1f57b0", "#8d8f8b", "#f4f5f2", "#1f9a4e"];
const [LINE, BAG, SILVER, PALLET] = ["#f2f2ee", "#e4e6e4", "#b9bec3", "#c79d62"];

export function storeComponent(k, far) {
  const box = (c, u0, u1, y0, y1, v0, v1) => k.box(c, X0 - u1, X0 - u0, y0, y1, Z0 + v0, Z0 + v1);
  const face = (c, pts) => (pts.length === 3 ? k.tri : k.quad)(c, pts.map(([u, y, v]) => [X0 - u, y, Z0 + v]));
  const flat = (c, u0, u1, v0, v1, y) => face(c, [[u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1]]);
  const line = (u0, v0, u1, v1) => flat(LINE, Math.min(u0, u1) - 0.035, Math.max(u0, u1) + 0.035, Math.min(v0, v1) - 0.035, Math.max(v0, v1) + 0.035, 0.028);
  /** letters on a face that looks to the walkway */
  const write = (c, str, size, u, y, v, width) => !far && letters(str, size, width).forEach((t) => face(c, t.map(([a, b]) => [u + a, y + b, v])));

  /** totes standing on each other, colours from the bottom up · fill = what the top one holds */
  function totes(u, v, y, colors, { w = 0.52, d = 0.4, h = 0.25, fill = "", mark = "", label = "" } = {}) {
    const [u0, u1, v0, v1] = [u - w / 2, u + w / 2, v - d / 2, v + d / 2];
    const top = y + colors.length * h;
    if (far) {
      colors.forEach((c, i) => c !== colors[i - 1] && box(c, u0, u1, y + i * h, y + (colors.findIndex((x, n) => n > i && x !== c) + 1 || colors.length + 1) * h - h, v0, v1));
      return;
    }
    colors.forEach((c, i) => {
      const b = y + i * h;
      const last = i === colors.length - 1;
      if (!last) box(c, u0 + 0.02, u1 - 0.02, b, b + h - 0.05, v0 + 0.02, v1 - 0.02);
      else {
        for (const [a, e] of [[v0 + 0.02, v0 + 0.035], [v1 - 0.035, v1 - 0.02]]) box(c, u0 + 0.02, u1 - 0.02, b, b + h - 0.05, a, e);
        for (const [a, e] of [[u0 + 0.02, u0 + 0.035], [u1 - 0.035, u1 - 0.02]]) box(c, a, e, b, b + h - 0.05, v0 + 0.035, v1 - 0.035);
        flat(fill === "parts" ? "#55595c" : c === BLACK ? "#111214" : c, u0 + 0.03, u1 - 0.03, v0 + 0.03, v1 - 0.03, b + (fill ? h - 0.07 : 0.03));
      }
      // rim: the lip one sees between two totes
      for (const [a, e] of [[v0, v0 + 0.03], [v1 - 0.03, v1]]) box(c, u0, u1, b + h - 0.05, b + h - 0.006, a, e);
      for (const [a, e] of [[u0, u0 + 0.03], [u1 - 0.03, u1]]) box(c, a, e, b + h - 0.05, b + h - 0.006, v0 + 0.03, v1 - 0.03);
      if (label) face(i % 3 ? "#e6dd77" : LINE, [[u - w * 0.28, b + 0.05, v0 + 0.014], [u + w * 0.34, b + 0.05, v0 + 0.014], [u + w * 0.34, b + h * 0.56, v0 + 0.014], [u - w * 0.28, b + h * 0.5, v0 + 0.014]]);
      if (mark) write(c === GREEN ? "#0a3f25" : LINE, mark, 0.085, u, b + 0.07, v0 + 0.014);
    });
    if (fill === "bags")
      for (const [i, [a, e]] of [[-0.24, -0.2], [0.22, -0.14], [-0.05, 0.24], [0.26, 0.26]].entries()) {
        const [cu, cv, r, t] = [u + a * w, v + e * d, w * 0.24, top + 0.05 + (i % 3) * 0.035];
        const ring = [0, 1, 2, 3, 4].map((n) => [cu + r * Math.cos(n * 1.256 + i), top - 0.06, cv + r * Math.sin(n * 1.256 + i)]);
        ring.forEach((p, n) => face(n % 2 ? BAG : "#d3d7d8", [p, ring[(n + 1) % 5], [cu + 0.02, t, cv - 0.02]]));
      }
  }
  const of = (n, c) => Array(n).fill(c);

  /** one bay: frame, roller tracks front to back · levels = underside of the totes */
  function rack(b, c, levels) {
    const [u0, u1, t] = [b * BAY, (b + 1) * BAY, c === WOOD ? 0.08 : 0.06];
    const high = levels.length > 1 ? 1.2 : 0.56;
    for (const u of [u0 + 0.01, u1 - t - 0.01]) for (const v of [0, DEEP - t]) box(c, u, u + t, 0, high, v, v + t);
    for (const y of levels) {
      for (const v of [0.01, DEEP - 0.05]) {
        box(c, u0 + t, u1 - t, y - 0.11, y - 0.02, v, v + 0.04);
        if (y < 0.5) box(c, u0 + t, u1 - t, 0.06, 0.14, v, v + 0.04);
      }
      for (const u of [u0 + 0.02, u1 - 0.07]) box(c, u, u + 0.05, y - 0.11, y - 0.03, t, DEEP - t);
      if (far) continue;
      for (const u of [0.2, 0.42, 0.8, 1.02]) {
        const [a, e] = [u0 + u, u0 + u + 0.09];
        box(TRACK, a, e, y - 0.06, y - 0.012, 0.05, DEEP - 0.05);
        for (let v = 0.1; v < DEEP - 0.1; v += 0.11) flat(ROLL, a + 0.02, e - 0.02, v, v + 0.05, y - 0.006);
      }
    }
    if (c === WOOD) for (const u of [u0 + BAY / 2 - 0.03]) box(c, u, u + 0.06, 0.14, levels[0] - 0.11, 0.015, 0.045);
  }
  const L = 0.32;
  [0, 1, 2, 3].forEach((b) => rack(b, WOOD, [L]));
  [4, 5].forEach((b) => rack(b, STEEL, [L]));
  [6, 7].forEach((b) => rack(b, STEEL, [L, 1.1]));
  const [left, right] = [0.36, 0.95];
  const row = (n, d = 0.43) => 0.25 + n * d;
  // rivets: green totes with bags, then SDC blue ones
  for (let n = 0; n < 4; n++) for (const u of [left, right]) totes(u, row(n), L, of(n === 3 ? 4 : 3, GREEN), { fill: "bags" });
  for (let n = 0; n < 4; n++) totes(BAY + right, row(n), L, of(n ? 3 : 4, GREEN), { fill: n ? "bags" : "" });
  for (let n = 2; n < 4; n++) totes(BAY + left, row(n), L, of(3, GREEN), { fill: "bags" });
  totes(2 * BAY + left, row(0), L, of(1, BLUE), { fill: "bags", mark: "SDC" });
  totes(2 * BAY + right, row(0), L, of(4, BLUE), { fill: "bags", mark: "SDC" });
  totes(2 * BAY + right, row(1), L, of(4, BLUE));
  for (let n = 2; n < 4; n++) for (const u of [left, right]) totes(2 * BAY + u, row(n), L, of(4, GREEN), { fill: "bags" });
  totes(2 * BAY + left, row(1), L, [BLUE, BLUE, GREEN, GREEN], { fill: "bags", mark: "SD" });
  totes(3 * BAY + right, row(0), L, of(2, GREEN), { fill: "bags", mark: "SD" });
  totes(3 * BAY + right, row(1), L, [GREEN, GREEN, GREEN, GREY], { fill: "bags", mark: "SD" });
  totes(3 * BAY + right, row(2), L, of(3, GREEN), { fill: "bags" });
  // plate anchor / locating: flat black boxes with yellow cards
  const flatBox = { w: 0.46, d: 0.56, h: 0.15, fill: "parts", label: "card" };
  const deep = (n) => 0.33 + n * 0.6;
  totes(4 * BAY + left, deep(0), L, [BLUE, ...of(6, BLACK), BLUE], flatBox);
  totes(4 * BAY + left, deep(1), L, of(9, BLACK), flatBox);
  for (let n = 0; n < 3; n++) totes(4 * BAY + right, deep(n), L, [BLACK, BLACK, BLACK, GREEN, ...of(n ? 4 : 3, BLACK)], flatBox);
  totes(5 * BAY + right, deep(0), L, of(1, BLUE), flatBox);
  totes(5 * BAY + right, deep(1), L, [BLACK, BLACK, GREEN, ...of(4, BLACK)], flatBox);
  totes(5 * BAY + right, deep(2), L, [GREEN, ...of(6, BLACK)], flatBox);
  // two-storey bays
  for (const b of [6, 7])
    for (let n = 0; n < 3; n++) {
      totes(b * BAY + left, deep(n), L, of(b === 7 && !n ? 2 : 4, BLACK), flatBox);
      totes(b * BAY + right, deep(n), L, b === 7 && !n ? [BLUE, BLACK, BLACK] : of(4, BLACK), flatBox);
    }
  totes(6 * BAY + left, deep(0), 1.1, of(1, BLACK), flatBox);
  totes(6 * BAY + right, deep(0), 1.1, of(1, BLACK), { ...flatBox, fill: "parts" });
  totes(6 * BAY + left, deep(1), 1.1, of(4, BLACK), flatBox);
  totes(6 * BAY + right, deep(2), 1.1, of(3, BLACK), flatBox);
  totes(7 * BAY + left, deep(0), 1.1, [...of(4, BLACK), BLUE], flatBox);
  totes(7 * BAY + left, deep(1), 1.1, of(5, BLACK), flatBox);
  totes(7 * BAY + right, deep(0), 1.1, of(1, BLACK), flatBox);
  totes(7 * BAY + right, deep(1), 1.1, of(2, BLACK), flatBox);
  if (!far) for (const u of [6 * BAY + 0.36, 6 * BAY + 0.95, 7 * BAY + 0.3]) face("#f2c81c", [[u - 0.14, 1.0, -0.005], [u + 0.14, 1.0, -0.005], [u + 0.14, 1.07, -0.005], [u - 0.14, 1.07, -0.005]]);

  // pipe frame with the signs
  const END = 8 * BAY;
  const TOP = 2.36;
  for (const g of [0, 2, 4, 6, 8]) {
    const u = Math.min(END - 0.03, Math.max(0.03, g * BAY));
    for (const v of [-0.03, DEEP + 0.03]) {
      box(CREAM, u - 0.025, u + 0.025, 0, TOP, v - 0.025, v + 0.025);
      for (const y of [0, TOP - 0.04]) box(BLACK, u - 0.04, u + 0.04, y, y + 0.06, v - 0.04, v + 0.04);
      if (g === 4) box(CREAM, u + 0.04, u + 0.09, 0, TOP, v - 0.025, v + 0.025);
      box("#c8342c", u - 0.028, u + 0.028, 1.02, 1.05, v - 0.028, v + 0.028);
    }
    box(CREAM, u - 0.02, u + 0.02, TOP - 0.03, TOP + 0.01, 0, DEEP);
  }
  for (const v of [-0.03, DEEP + 0.03]) box(CREAM, 0, END, TOP - 0.03, TOP + 0.01, v - 0.02, v + 0.02);
  const sign = (u, w, y0, y1, title, edge) => {
    box(edge, u - w / 2, u + w / 2, y0, y1, -0.075, -0.06);
    const [a, e, b, t] = [u - w / 2 + 0.025, u + w / 2 - 0.025, y0 + 0.025, y1 - 0.025];
    face(SIGN, [[a, b, -0.079], [e, b, -0.079], [e, t, -0.079], [a, t, -0.079]]);
    if (far) return;
    const h = t - b;
    const bar = (c, u0, u1, f0, f1) => face(c, [[a + (e - a) * u0, b + h * f0, -0.082], [a + (e - a) * u1, b + h * f0, -0.082], [a + (e - a) * u1, b + h * f1, -0.082], [a + (e - a) * u0, b + h * f1, -0.082]]);
    if (title) write("#1d6b3f", title, h * 0.2, u, b + h * 0.72, -0.082, w * 0.82);
    else bar("#3d4a44", 0.2, 0.8, 0.74, 0.86);
    bar("#59615d", 0.22, 0.78, 0.53, 0.61); // part number, customer
    bar("#9aa19d", 0.12, 0.88, 0.4, 0.43);
    bar(edge === LEAF ? "#2c6e8c" : "#45515c", 0.12, 0.42, 0.14, 0.27); // picture of the part
    bar("#c8342c", 0.72, 0.86, 0.13, 0.19);
  };
  const names = [["BOX", ...of(3, "RIVET")], of(4, "RIVET ZF"), [...of(3, "PLATE ANCHOR"), ...of(3, "LOCATING")]];
  names.forEach((list, g) => list.forEach((t, i) => {
    const w = (2 * BAY - 0.14) / list.length;
    sign((2 * g) * BAY + 0.07 + w * (i + 0.5), w - 0.05, TOP - 0.5, TOP - 0.05, t, g < 2 ? LEAF : "#c9ceca");
    // little arrow under the sign
    if (!far) face(i % 2 ? "#d8487a" : "#4d62b8", [[(2 * g) * BAY + 0.07 + w * (i + 0.5) - 0.04, TOP - 0.52, -0.07], [(2 * g) * BAY + 0.07 + w * (i + 0.5) + 0.04, TOP - 0.52, -0.07], [(2 * g) * BAY + 0.07 + w * (i + 0.5), TOP - 0.62, -0.07]]);
  }));
  for (let i = 0; i < 6; i++) for (const y of [TOP - 0.4, TOP - 0.76]) sign(6 * BAY + 0.07 + 0.418 * (i + 0.5), 0.39, y, y + 0.34, "", "#c9ceca");
  // yellow-black tags hanging from the back beam, arrow down
  for (const u of [1.75, 3.6, 6.3, 7.75]) {
    const v = DEEP + 0.01;
    box("#8f8a1c", u - 0.2, u + 0.2, TOP - 0.62, TOP - 0.2, v - 0.01, v + 0.005);
    box(BLACK, u - 0.2, u + 0.2, TOP - 0.2, TOP - 0.16, v - 0.012, v + 0.006);
    if (far) continue;
    const q = v - 0.014;
    for (const [w, y] of [[0.14, 0.27], [0.11, 0.33]]) face(BLACK, [[u - w, TOP - y - 0.03, q], [u + w, TOP - y - 0.03, q], [u + w, TOP - y, q], [u - w, TOP - y, q]]);
    face(BLACK, [[u - 0.035, TOP - 0.5, q], [u + 0.035, TOP - 0.5, q], [u + 0.035, TOP - 0.4, q], [u - 0.035, TOP - 0.4, q]]);
    face(BLACK, [[u - 0.09, TOP - 0.5, q], [u, TOP - 0.59, q], [u + 0.09, TOP - 0.5, q]]);
  }
  // the big sign
  const [S0, S1, S2, S3] = [4.15, 6.15, TOP + 0.04, TOP + 0.9];
  box(LEAF, S0, S1, S2, S3, -0.07, -0.02);
  for (const u of [S0 - 0.03, S1 + 0.03]) box(CREAM, u - 0.025, u + 0.025, S2 - 0.06, S3 + 0.03, -0.07, -0.02);
  face(SIGN, [[S0 + 0.07, S2 + 0.07, -0.074], [S1 - 0.07, S2 + 0.07, -0.074], [S1 - 0.07, S3 - 0.07, -0.074], [S0 + 0.07, S3 - 0.07, -0.074]]);
  const mid = (S0 + S1) / 2;
  if (far) for (const [w, y, h] of [[0.75, 0.5, 0.15], [0.45, 0.2, 0.15]]) face(LEAF, [[mid - w, S2 + y, -0.09], [mid + w, S2 + y, -0.09], [mid + w, S2 + y + h, -0.09], [mid - w, S2 + y + h, -0.09]]);
  write("#1b8048", "STORE COMPONENT", 0.2, mid, S2 + 0.5, -0.078, 1.66);
  write("#1b8048", "รอประกอบ", 0.22, mid, S2 + 0.2, -0.078);

  // STOCK boards at the wall on the left, they look to the right
  const board = (v0, v1, title) => {
    const [a, b, y0, y1] = [-0.66, -0.62, 0.95, 2.1];
    for (const v of [v0 + 0.05, v1 - 0.05]) box(STEEL, a, b, 0, y0, v - 0.02, v + 0.02);
    box("#1d62bd", a, b, y0, y1, v0, v1);
    const at = (c, p0, p1, q0, q1, o = 0.004) => face(c, [[b + o, q0, p0], [b + o, q0, p1], [b + o, q1, p1], [b + o, q1, p0]]);
    if (far) return at(LINE, v0 + 0.3, v1 - 0.3, y0 + 0.2, y1 - 0.3);
    const mid = (v0 + v1) / 2;
    letters(title, 0.12).forEach((t) => face("#f2c81c", t.map(([p, q]) => [b + 0.005, y1 - 0.17 + q, mid + p])));
    const n = Math.round((v1 - v0) / 0.42);
    for (let i = 0; i < n; i++) {
      const p = v0 + 0.07 + ((v1 - v0 - 0.1) / n) * i;
      const e = p + (v1 - v0 - 0.1) / n - 0.05;
      for (const [q0, q1] of i % 3 === 1 ? [[0.08, 0.3], [0.36, 0.58], [0.64, 0.9]] : [[0.08, 0.28], [0.34, 0.9]]) {
        at(LINE, p, e, y0 + q0, y0 + q1);
        at("#d97a3a", p, e, y0 + q1 - 0.05, y0 + q1, 0.006);
        for (let q = q0 + 0.06; q < q1 - 0.08; q += 0.07) at("#8fa3b8", p + 0.04, e - 0.04, y0 + q, y0 + q + 0.02, 0.006);
      }
    }
  };
  board(1.25, 2.35, "STOCK");
  board(2.7, 5.3, "STOCK");

  // behind the racks
  const pallet = (u, v, w, d, c = PALLET) => {
    for (const e of [-1, 0, 1]) box(c, u - w / 2, u + w / 2, 0, 0.1, v + e * (d / 2 - 0.05) - 0.05, v + e * (d / 2 - 0.05) + 0.05);
    if (far) return box(c, u - w / 2, u + w / 2, 0.1, 0.14, v - d / 2, v + d / 2);
    for (let i = 0; i < 6; i++) box(c, u - w / 2 + (i * (w - 0.1)) / 5, u - w / 2 + (i * (w - 0.1)) / 5 + 0.1, 0.1, 0.14, v - d / 2, v + d / 2);
  };
  const drum = (c, u, v, r, y0, y1) => {
    const N = far ? 8 : 14;
    const p = (n, y, q = r) => [u + q * Math.cos((n * 2 * Math.PI) / N), y, v + q * Math.sin((n * 2 * Math.PI) / N)];
    for (let n = 0; n < N; n++) {
      face(c, [p(n, y0), p(n + 1, y0), p(n + 1, y1), p(n, y1)]);
      face("#2c9a5c", [p(n, y1), p(n + 1, y1), [u, y1, v]]);
      if (!far) face("#0a5c33", [p(n, y1 - 0.05, r + 0.015), p(n + 1, y1 - 0.05, r + 0.015), p(n + 1, y1 + 0.01, r + 0.015), p(n, y1 + 0.01, r + 0.015)]);
    }
    if (far) return;
    for (const e of [-0.45, 0.45]) { // straps
      const w = r * Math.sqrt(1 - e * e) + 0.02;
      for (const s of [-1, 1]) box(BLACK, u + e * r - 0.02, u + e * r + 0.02, y0, y1 + 0.02, v + s * w - 0.008, v + s * w + 0.008);
      box(BLACK, u + e * r - 0.02, u + e * r + 0.02, y1 + 0.012, y1 + 0.022, v - w, v + w);
    }
  };
  for (const v of [6.35, 8.5])
    for (let i = 0; i < 4; i++) {
      const u = 1.95 + i * 1.02;
      pallet(u, v, 0.96, 0.96);
      drum(GREEN, u, v, 0.46, 0.14, 0.82);
      for (const e of [-0.4, 0.4]) box(PALLET, u - 0.48, u + 0.48, 0.84, 0.94, v + e - 0.05, v + e + 0.05); // frame between the two
      drum(GREEN, u, v, 0.46, 0.94, 1.62);
    }
  const teal = { w: 0.6, d: 0.8, h: 0.215 };
  for (const [u, n] of [[6.55, 9], [7.2, 9], [8.2, 8], [8.85, 8]])
    for (const v of [6.1, 6.95]) totes(u, v, 0.14, of(n - (v > 6.5 ? 1 : 0), TEAL), { ...teal, mark: v < 6.5 ? "CHR" : "" });
  for (const u of [6.875, 8.525]) pallet(u, 6.52, 1.28, 1.7);
  // big blue bins
  for (const [u, n] of [[5.75, 1], [6.95, 1]])
    for (let i = 0; i < n; i++) {
      pallet(u, 3.75, 1.1, 0.9);
      totes(u, 3.75, 0.14, [BLUE], { w: 1.08, d: 0.86, h: 0.62, fill: "parts" });
      write(LINE, "CHR", 0.15, u, 0.38, 3.75 - 0.43 + 0.012);
    }
  totes(6.1, 4.75, 0, [BLUE, BLUE], { w: 0.8, d: 0.7, h: 0.62, fill: "parts" });
  // wooden crate + carton
  box("#d8b98b", 2.75, 3.95, 0.12, 1.1, 3.3, 4.3);
  for (const u of [2.73, 3.3, 3.89]) box("#b98f5a", u, u + 0.08, 0, 1.12, 3.28, 4.32);
  for (const y of [0.12, 1.02]) box("#c39c68", 2.74, 3.96, y, y + 0.09, 3.27, 4.33);
  box("#b7793f", 2.05, 2.6, 0, 0.5, 3.35, 3.95);
  box("#d9b27a", 2.3, 2.36, 0.5, 0.51, 3.35, 3.95);
  // black totes low on a pallet
  pallet(4.75, 3.75, 1.05, 1.15);
  for (const [u, v, n] of [[4.5, 3.45, 4], [5, 3.45, 3], [4.5, 4.05, 5], [5, 4.05, 5]]) totes(u, v, 0.14, of(n, BLACK), { ...flatBox, d: 0.54 });
  // wrapped pallets: dark ones on the left, silver on the right
  const wrapped = (u, v, tiers, c, edge) => {
    for (let i = 0; i < tiers; i++) {
      const y = i * 0.66;
      if (!i) pallet(u, v, 1, 1);
      else box(PALLET, u - 0.48, u + 0.48, y + 0.03, y + 0.14, v - 0.48, v + 0.48);
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        box(c, u + a * 0.235 - 0.225, u + a * 0.235 + 0.225, y + 0.14, y + 0.62, v + b * 0.235 - 0.225, v + b * 0.235 + 0.225);
        if (!far) box(edge, u + a * 0.235 - 0.23, u + a * 0.235 + 0.23, y + 0.36, y + 0.385, v + b * 0.235 - 0.23, v + b * 0.235 + 0.23);
      }
      if (!far) face(LINE, [[u + 0.06, y + 0.42, v - 0.468], [u + 0.26, y + 0.42, v - 0.468], [u + 0.26, y + 0.54, v - 0.468], [u + 0.06, y + 0.54, v - 0.468]]);
    }
  };
  wrapped(0.95, 3.8, 1, "#3a3d41", "#70757a");
  wrapped(8.35, 3.7, 2, SILVER, "#8f959b");
  wrapped(9.6, 3.7, 2, SILVER, "#8f959b");
  wrapped(9.6, 4.8, 1, SILVER, "#8f959b");
  wrapped(6.9, 8.6, 2, "#4a4e52", "#7d8287");
  wrapped(8.15, 8.6, 2, SILVER, "#8f959b");
  // brown flat packs with paper between
  for (const [u, v] of [[10.1, 6.45], [9.5, 8.6]]) {
    pallet(u, v, 1.05, 0.95);
    for (let i = 0; i < (far ? 1 : 7); i++) box("#8d6444", u - 0.5 + (i % 2) * 0.02, u + 0.5, 0.14 + i * 0.13, far ? 1.03 : 0.25 + i * 0.13, v - 0.45, v + 0.45);
    if (!far) for (let i = 0; i < 7; i++) box("#d8d2c4", u - 0.48, u + 0.48, 0.25 + i * 0.13, 0.27 + i * 0.13, v - 0.43, v + 0.43);
  }
  // green cabinet at the wall
  box("#0d7a56", 0.15, 1.0, 0, 1.75, 7.2, 7.7);
  for (const y of [0.45, 0.9, 1.35]) box("#0a5c41", 0.14, 1.01, y, y + 0.02, 7.19, 7.71);

  // floor: white lines inside (the orange edges of the walkway: editShell)
  line(-0.3, -0.2, 10.82, -0.2);
  line(10.82, -0.2, 10.82, 9.6);
  for (const v of [2.75, 5.35, 7.55, 9.6]) line(0.1, v, 10.82, v);
  return k.out("area_F7_component", true);
}
