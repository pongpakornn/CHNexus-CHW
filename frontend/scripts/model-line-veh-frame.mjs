// shared local -> world frame for the vehicle models (truck10, crane truck)
//   u = across (+u = +x when dir is "+z"), y = up, w = forward (to the cab); w = 0 is the front of the bumper.
const N = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] };

/** local -> world helpers for one placement */
export function frame(k, x, z, dir) {
  const [a, b] = N[dir];
  const m = (u, y, w) => [x + u * b + w * a, y, z - u * a + w * b];
  const sub = (v, p) => v.map((q, i) => q - p[i]);
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  /** polygon in local (u, y, w), turned so its front looks away from the local point `inside` */
  const face = (c, pts, inside) => {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const mid = pts.reduce((s, p) => s.map((v, i) => v + p[i] / pts.length), [0, 0, 0]);
    const q = n.reduce((s, v, i) => s + v * (mid[i] - inside[i]), 0) < 0 ? [...pts].reverse() : pts;
    if (q.length === 3) k.tri(c, q.map((p) => m(...p)));
    else if (q.length === 4) k.quad(c, q.map((p) => m(...p)));
    else for (let i = 1; i < q.length - 1; i++) k.tri(c, [q[0], q[i], q[i + 1]].map((p) => m(...p)));
  };
  /** box, only the sides named: Front bacK Left Right Top Down */
  const solid = (c, u0, u1, y0, y1, w0, w1, sides = "FKLRTD") => {
    const o = [(u0 + u1) / 2, (y0 + y1) / 2, (w0 + w1) / 2];
    const v = { F: [[u0, y0, w1], [u1, y0, w1], [u1, y1, w1], [u0, y1, w1]], K: [[u0, y0, w0], [u1, y0, w0], [u1, y1, w0], [u0, y1, w0]], L: [[u0, y0, w0], [u0, y0, w1], [u0, y1, w1], [u0, y1, w0]], R: [[u1, y0, w0], [u1, y0, w1], [u1, y1, w1], [u1, y1, w0]], T: [[u0, y1, w0], [u1, y1, w0], [u1, y1, w1], [u0, y1, w1]], D: [[u0, y0, w0], [u1, y0, w0], [u1, y0, w1], [u0, y0, w1]] };
    for (const s of sides) face(c, v[s], o);
  };
  return { k, m, face, solid };
}

