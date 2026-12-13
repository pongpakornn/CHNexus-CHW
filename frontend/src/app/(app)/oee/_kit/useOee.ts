"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "@/lib/api";
import { useLive } from "@/lib/live";
import { stable } from "@/lib/oee";

type Q = Record<string, string | number | null | undefined>;

/**
 * GET /api/oee/... with silent realtime refetch (topic "oee"): first load / changed filters = busy; later refetches change nothing visible
 * unless the data really changed (structural sharing keeps every unchanged object, so memo cards skip render).
 * stamp = also re-render on every answer (live pages need the new server clock).
 */
export function useOee<T>(path: string | null, query: Q = {}, opts: { live?: boolean; stamp?: boolean } = {}) {
  const { live = true, stamp = false } = opts;
  const qk = `${path}?${JSON.stringify(query)}`;
  const [st, setSt] = useState<{ key: string; data: T | null; at: number }>({ key: "", data: null, at: 0 });
  const [doneKey, setDoneKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const seq = useRef(0);
  const cur = useRef({ path, query, qk });
  useEffect(() => {
    cur.current = { path, query, qk };
  });

  const load = useCallback(
    async () => {
      const { path: p, query: q, qk: key } = cur.current;
      if (!p) return;
      const id = ++seq.current;
      try {
        const r = (await api<T>(p, { query: q })) as T;
        if (id !== seq.current) return;
        const at = Date.now();
        setSt((prev) => {
          const data = prev.data && prev.key === key ? stable(prev.data, r) : r;
          return data === prev.data && prev.key === key && !stamp ? prev : { key, data, at: stamp || data !== prev.data ? at : prev.at };
        });
        setError(null);
        setDenied(false);
      } catch (e) {
        if (id !== seq.current) return;
        if (e instanceof ApiError && e.status === 403) setDenied(true);
        else setError((e as Error).message || "โหลดข้อมูล OEE ไม่สำเร็จ");
      } finally {
        if (id === seq.current) setDoneKey(key);
      }
    },
    [stamp],
  );
  useEffect(() => {
    if (path) void load();
  }, [qk, path, load]);
  useLive(live && path ? ["oee"] : [], () => load(), live ? 30000 : 0);

  const shown = st.key === qk || st.data ? st.data : null; // keep the previous answer (dimmed) while new filters load
  return { data: shown, at: st.at, error, denied, busy: !!path && doneKey !== qk, retry: () => void load() };
}

const subOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => (window.removeEventListener("online", cb), window.removeEventListener("offline", cb));
};
export const useOnline = () => useSyncExternalStore(subOnline, () => navigator.onLine, () => true);
