// 📦 props: things that stand in the shell (extras.glb) but can be moved in LAYOUT like a machine (props.json, made by scripts/model-line-move.mjs)
//   A vertex knows its prop by a number (_prop, 0 = none). Nothing is drawn extra: a moved prop takes its own vertices along inside the mesh of its area.
import type { BufferAttribute, BufferGeometry } from "three";

export type Range = [from: number, count: number]; // vertices

/** puts the vertices of every prop side by side, so a move uploads only its own part · own = number of every vertex, ids[n - 1] = prop n · costs some ms: only for an area in which something moves */
export function groupByProp(geo: BufferGeometry, own: ArrayLike<number>, ids: string[]): Map<string, Range> {
  const at = new Map<string, Range>();
  const count = new Uint32Array(ids.length + 1);
  for (let v = 0; v < own.length; v++) count[own[v]]++;
  const next = new Uint32Array(ids.length + 1);
  for (let n = 0, from = 0; n <= ids.length; n++) {
    next[n] = from;
    if (n && count[n]) at.set(ids[n - 1], [from, count[n]]);
    from += count[n];
  }
  const to = Uint32Array.from(own, (n) => next[n]++);
  for (const a of Object.values(geo.attributes) as BufferAttribute[]) {
    const old = a.array.slice();
    const k = a.itemSize;
    for (let v = 0; v < to.length; v++) for (let c = 0; c < k; c++) a.array[to[v] * k + c] = old[v * k + c];
    a.addUpdateRange(0, old.length); // all of it, also when a move adds its own range before the upload
    a.needsUpdate = true;
  }
  const I = geo.index!.array;
  for (let k = 0; k < I.length; k++) I[k] = to[I[k]];
  geo.index!.needsUpdate = true;
  return at;
}
