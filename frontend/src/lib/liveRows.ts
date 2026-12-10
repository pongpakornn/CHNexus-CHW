// Realtime row merge: keep the old object for every unchanged row so memo rows skip render and setState can bail out.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const ka = Object.keys(x);
  if (ka.length !== Object.keys(y).length) return false;
  // shortcut: fields compare by JSON when nested (row fields are small), upgrade if rows hold big blobs
  return ka.every((k) => x[k] === y[k] || (typeof x[k] === "object" && x[k] !== null && JSON.stringify(x[k]) === JSON.stringify(y[k])));
}

/** Returns prev itself when nothing changed; else a new array (order of next) reusing unchanged prev objects. */
export function mergeByKey<T>(prev: T[], next: T[], key: (r: T) => string | number): T[] {
  const old = new Map(prev.map((r) => [key(r), r]));
  let changed = prev.length !== next.length;
  const out = next.map((n, i) => {
    const o = old.get(key(n));
    const r = o !== undefined && same(o, n) ? o : n;
    if (r !== prev[i]) changed = true;
    return r;
  });
  return changed ? out : prev;
}

/** Keys of rows in next that are new or differ from prev (for flashKeys). */
export function changedKeys<T>(prev: T[], next: T[], key: (r: T) => string | number): (string | number)[] {
  const old = new Map(prev.map((r) => [key(r), r]));
  return next.filter((n) => { const o = old.get(key(n)); return o !== undefined && !same(o, n); }).map(key);
}

/** One-shot green flash on DOM nodes carrying [attr="key"] (no re-render). */
export function flashKeys(keys: (string | number)[], attr = "data-key"): void {
  requestAnimationFrame(() => {
    for (const k of keys)
      document.querySelectorAll<HTMLElement>(`[${attr}="${k}"]`).forEach((el) => {
        el.classList.remove("live-flash");
        void el.offsetWidth; // restart the animation on back-to-back changes
        el.classList.add("live-flash");
        el.addEventListener("animationend", () => el.classList.remove("live-flash"), { once: true });
      });
  });
}

/** Merge a `{ ...fields, [field]: rows[] }` response into state: prev itself when nothing changed (ignored fields skipped). */
export function mergeList<T, K extends keyof T>(prev: T | null, next: T, field: K, key: (r: T[K] extends (infer R)[] ? R : never) => string | number, ignore: (keyof T)[] = []): T {
  if (!prev) return next;
  type R = T[K] extends (infer X)[] ? X : never;
  const rows = mergeByKey(prev[field] as unknown as R[], next[field] as unknown as R[], key);
  const rest = (Object.keys(next as object) as (keyof T)[]).filter((f) => f !== field && !ignore.includes(f));
  if (rows === (prev[field] as unknown) && rest.every((f) => JSON.stringify(prev[f]) === JSON.stringify(next[f]))) return prev;
  return { ...next, [field]: rows };
}
