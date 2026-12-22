// One steel coil for the whole plant, the look of นนท์'s photo 139 (coil on the crane truck, 2026-12-19):
//   light grey wraps, faces of concentric grey rings, dark eye, black steel bands round it and through the eye, optional wooden skid.
//   Drawing moved here from model-line-veh-crane-bed.mjs so trucks, stands and floor coils all look the same.
import { pathToFileURL } from "node:url";
import { kit } from "./model-line-edits.mjs";
import { frame } from "./model-line-veh-frame.mjs";

const [COIL, COIL2, EYE, BAND, WOOD] = ["#c6ccd1", "#9aa1a8", "#2e3135", "#26292c", "#8a6440"];

/** coil in a local frame g = { face, solid } (from frame()): axis along u, centre (u, y, w) · R outer, r0 eye radius, W width, skid = wooden runners + chocks under it
 *  lite = fewer sides and face rings: for the hundreds of narrow coils on the STORE-MAT racks */
export function coilOn(g, { u: uc = 0, y: yc, w: wc = 0, W, R, r0 = R * 0.38, far = false, skid = false, lite = false }) {
  const { face, solid } = g;
  const n = far ? 8 : lite ? 16 : 24;
  const at = (r, u, a) => [uc + u, yc + r * Math.sin(a), wc + r * Math.cos(a)];
  const axis = [uc, yc, wc];
  const ring = (c, ra, ua, rb, ub, inward = false, a0 = 0, a1 = 2 * Math.PI, m = n) => {
    for (let i = 0; i < m; i++) {
      const [t0, t1] = [a0 + ((a1 - a0) * i) / m, a0 + ((a1 - a0) * (i + 1)) / m];
      const pts = [at(ra, ua, t0), at(ra, ua, t1), at(rb, ub, t1), at(rb, ub, t0)];
      const mid = pts.reduce((s, p) => s.map((v, k) => v + p[k] / 4), [0, 0, 0]);
      face(c, pts, inward ? [mid[0], 2 * mid[1] - yc, 2 * mid[2] - wc] : axis);
    }
  };
  if (far) {
    ring(COIL, R, -W / 2, R, W / 2);
    for (const e of [-1, 1]) {
      ring(COIL, r0, (e * W) / 2, R, (e * W) / 2);
      face(EYE, Array.from({ length: n }, (_, i) => at(r0, e * (W / 2 - 0.02), (i * 2 * Math.PI) / n)), axis);
    }
  } else {
    const B = Math.min(0.03, W / 8); // rounded outer edge
    ring(COIL, R, -W / 2 + B, R, W / 2 - B);
    ring(EYE, r0, -W / 2, r0, W / 2, true);
    const d = R - r0; // rings of the face: thin dark lip at the eye, then wide light / grey bands
    const rs = lite ? [r0, r0 + 0.3 * d, r0 + 0.7 * d, R - B] : [r0, r0 + 0.1 * d, r0 + 0.3 * d, r0 + 0.55 * d, r0 + 0.8 * d, R - B];
    for (const e of [-1, 1]) {
      ring(COIL, R, e * (W / 2 - B), R - B, (e * W) / 2);
      rs.slice(1).forEach((r, j) => ring(j % 2 ? COIL : COIL2, rs[j], (e * W) / 2, r, (e * W) / 2));
    }
    // bands round the coil: 2 to 4 by width
    const nb = Math.max(2, Math.min(4, Math.round(W / 0.38)));
    const bw = Math.min(0.022, W / 16);
    for (let b = 0; b < nb; b++) { const u = -W / 2 + ((b + 0.5) * W) / nb; ring(BAND, R + 0.006, u - bw, R + 0.006, u + bw); }
    // 4 bands through the eye: over the wraps, through the eye, across both faces
    for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
      const da = (r) => bw / r;
      ring(BAND, R + 0.008, -W / 2, R + 0.008, W / 2, false, a - da(R), a + da(R), 1);
      ring(BAND, r0 - 0.006, -W / 2, r0 - 0.006, W / 2, true, a - da(r0), a + da(r0), 1);
      for (const e of [-1, 1]) {
        const u = e * (W / 2 + 0.006);
        face(BAND, [at(r0, u, a - da(r0)), at(r0, u, a + da(r0)), at(R, u, a + da(R)), at(R, u, a - da(R))], axis);
      }
    }
  }
  if (!skid) return;
  // wooden skid: two runner boards along w, chocks in front and behind (the coil sits 0.12 above the floor)
  const y0 = yc - R - 0.12;
  const b = y0 + 0.05;
  const surf = (o) => yc - Math.sqrt(R * R - o * o);
  const L = R * 0.88;
  for (const u of [-(W / 2 - Math.min(0.15, W / 4)), W / 2 - Math.min(0.15, W / 4)]) solid(WOOD, uc + u - 0.06, uc + u + 0.06, y0, b, wc - L, wc + L, "FKLRT");
  for (const e of [-1, 1]) {
    const poly = [[wc + e * 0.27 * R, b], [wc + e * 0.78 * R, b], [wc + e * 0.78 * R, Math.min(b + 0.17, surf(0.78 * R) - 0.01)], [wc + e * 0.4 * R, surf(0.4 * R) - 0.005]];
    const [u0, u1] = [uc - W / 2 - 0.08, uc + W / 2 + 0.08];
    const o = [uc, poly.reduce((s, p) => s + p[1], 0) / 4, poly.reduce((s, p) => s + p[0], 0) / 4];
    poly.forEach(([w, y], i) => { const [v, z] = poly[(i + 1) % 4]; if (!far || i !== 0) face(WOOD, [[u0, y, w], [u1, y, w], [u1, z, v], [u0, z, v]], o); });
    for (const u of [u0, u1]) face(WOOD, poly.map(([w, y]) => [u, y, w]), o);
  }
}

/** plant coil lying on its side: centre (x, y, z), eye axis along "x" or "z" */
export function steelCoil(k, { x, y, z, along = "x", R, W, r0, far = false, skid = false, lite = false }) {
  coilOn(frame(k, x, z, along === "x" ? "+z" : "+x"), { y, W, R, r0, far, skid, lite });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const far of [false, true]) {
    const k = kit();
    steelCoil(k, { x: 0, y: 0.92, z: 0, R: 0.8, W: 1.5, far, skid: true });
    const tris = k.out("t").reduce((s, p) => s + p.I.length / 3, 0);
    console.log(far ? "far" : "near", tris);
    if (tris > (far ? 200 : 3000)) throw new Error("coil too heavy");
  }
  const k = kit();
  steelCoil(k, { x: 0, y: 0.5, z: 0, R: 0.45, W: 0.15, lite: true });
  const lite = k.out("t").reduce((s, p) => s + p.I.length / 3, 0);
  console.log("lite", lite);
  if (lite > 450) throw new Error("lite coil too heavy");
}
