// Green steel bin "CHR PRODUCTION B" full of parts, from นนท์'s photo 140 (2026-12-19).
//   The bin itself = steelBin() of model-line-zonem.mjs (the real one of the plant: 1.3 x 0.9 outside, inside 1.2 x 0.8, floor y 0.24, rim 0.78),
//   standing on its 4 black square feet (casters: false). Inside: 200 white / silver round parts lying side by side,
//   4 rows across x 25 along the long side x 2 layers. Only the upper half of each part is drawn (the lower half is never seen): 8 tris a part.
//   binB(k, { x, z, rot, y, far, parts }) draws into kit `k` (rot = quarter turns in degrees, 0 / 180 = long side along x) and returns the top height.
//   binParts() = the same bin in the parts format of model-line-equip.mjs (front to +z, origin floor centre) for a toolbox tool.
import { props } from "./model-line-props.mjs";
import { steelBin } from "./model-line-zonem.mjs";

const [PART, PART2] = ["#e6e9ea", "#c4cacd"];
/** inside of the bin and the part grid: rows across (w), parts along (u), layers */
const [IN_U, FLOOR, ROWS, ALONG, LAYERS, R, SEG] = [0.6, 0.24, 4, 25, 2, 0.095, 8];
const LIFT = 0.13; // the parts lie on a dunnage bed: the top layer reaches just under the rim like the photo (0.75 of 0.78)
const PITCH = (2 * IN_U - 0.03) / ALONG; // a little room at both ends

export function binB(k, { x, z, rot = 0, y = 0, far = false, parts = 200 }) {
  const along = Math.round(rot / 90) % 2 ? "z" : "x";
  steelBin(k, far, x, z, { along, casters: false, discs: far && parts > 0, y }); // far: its "full" flat = one filled block
  if (far) return 0.78 + y;
  const { axes, face } = props(k, far);
  const m = axes(x, z, along === "x" ? "+z" : "+x", y);
  let n = 0;
  for (let l = 0; l < LAYERS; l++)
    for (let r = 0; r < ROWS; r++)
      for (let i = 0; i < ALONG && n < parts; i++, n++) {
        const [cy, cw, u0] = [FLOOR + LIFT + R + l * 2 * R, -0.3 + r * 0.2, -IN_U + 0.015 + i * PITCH];
        const p = (s, u) => { const a = (s * Math.PI) / (SEG / 2); return [u, cy + R * Math.sin(a), cw + R * Math.cos(a)]; };
        for (let s = 0; s < SEG / 2; s++) face((i + r + l) % 2 ? PART : PART2, m, [p(s, u0), p(s + 1, u0), p(s + 1, u0 + PITCH - 0.003), p(s, u0 + PITCH - 0.003)]);
      }
  return 0.78 + y;
}

/** toolbox model ({ colour: [[x, y, z] x 3 or 4] }), origin floor centre, front (long side) to +z */
export function binParts(parts = 200) {
  const out = {};
  const add = (c, list) => (out[c] ??= []).push(list);
  binB({ quad: add, tri: add, wire: () => {}, box: () => {} }, { x: 0, z: 0, parts });
  return out;
}

// self-check: node scripts/model-line-bin.mjs -> tris near / far, exactly 200 parts
if (process.argv[1]?.endsWith("model-line-bin.mjs")) {
  const count = (far, parts) => {
    let t = 0;
    const add = (c, l) => { t += l.length === 4 ? 2 : 1; };
    binB({ quad: add, tri: add, wire: () => {}, box: () => {} }, { x: 0, z: 0, far, parts });
    return t;
  };
  const [full, empty] = [count(false, 200), count(false, 0)];
  if ((full - empty) / (SEG / 2) / 2 !== 200 || ROWS * ALONG * LAYERS !== 200) throw new Error("bin B must hold 200 parts");
  console.log(`bin B near ${full} tris (bin ${empty} + 200 parts), far ${count(true, 200)} tris, tool colours ${Object.keys(binParts()).length}`);
}
