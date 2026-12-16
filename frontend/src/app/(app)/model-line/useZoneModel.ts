"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { sameData, useLive } from "@/lib/live";
import { applyLayout, setModels, type LayoutRes } from "./plantLayout";
import type { ModelZone, ZoneModelRes } from "./zoneModel";

// 🏭 zones of the MODEL LINE master for any page with the 3D plant · live: a SAVE on the master changes every open screen
//   on = false: no zones (OEE › MODEL LINE keeps its own fixed ones) · the layout (moved / added machines) is the same plant on every page
export function useZoneModel(on = true) {
  const [data, setData] = useState<ZoneModelRes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<LayoutRes | null>(null);
  const last = useRef("");
  const lastLayout = useRef("");
  const asked = useRef(0);
  const used = useRef(0); // an answer older than the one on screen is dropped (a slow GET must not undo a SAVE)

  const putLayout = useCallback((l: LayoutRes) => {
    if (sameData(lastLayout, l)) return false;
    setModels(l.models ?? []);
    applyLayout(l.items);
    setLayout(l);
    return true;
  }, []);
  const reload = useCallback(async () => {
    const n = ++asked.current;
    try {
      const [r, l] = await Promise.all([
        on ? api<ZoneModelRes>("/master/zones/model") : null,
        api<LayoutRes>("/master/model-items").catch(() => null), // an API without it, or no answer: the plant stays as it is
      ]);
      if (n < used.current) return r;
      used.current = n;
      // the layout before the zones: their machines are looked up in it · new zones object = the pages work them out again
      if (l && putLayout(l)) last.current = "";
      if (!r) return null;
      setError(null);
      if (!sameData(last, r)) setData(r);
      return r;
    } catch (e) {
      setError((e as Error).message); // data stays: an open screen keeps its last picture
      return null;
    }
  }, [on, putLayout]);
  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);
  useLive(["master"], reload);

  /** the zone a SAVE returned, before the next reload */
  const patch = useCallback((z: ModelZone) => {
    last.current = "";
    setData((d) => d && { ...d, zones: d.zones.map((x) => (x.zoneId === z.zoneId ? z : x)) });
  }, []);

  /** the layout a SAVE returned */
  const patchLayout = useCallback(
    (l: LayoutRes) => {
      used.current = ++asked.current;
      if (putLayout(l)) setData((d) => d && { ...d, zones: [...d.zones] });
    },
    [putLayout],
  );

  return { data, error, reload, patch, layout, patchLayout };
}
