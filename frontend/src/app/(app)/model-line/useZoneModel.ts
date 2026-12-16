"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { sameData, useLive } from "@/lib/live";
import type { ModelZone, ZoneModelRes } from "./zoneModel";

// 🏭 zones of the MODEL LINE master for any page with the 3D plant · live: a SAVE on the master changes every open screen
//   on = false: never asks the API and never listens (OEE › MODEL LINE keeps its own fixed zones)
export function useZoneModel(on = true) {
  const [data, setData] = useState<ZoneModelRes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef("");

  const reload = useCallback(async () => {
    try {
      const r = await api<ZoneModelRes>("/master/zones/model");
      setError(null);
      if (!sameData(last, r)) setData(r);
      return r;
    } catch (e) {
      setError((e as Error).message); // data stays: an open screen keeps its last picture
      return null;
    }
  }, []);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload, on]);
  useLive(on ? ["master"] : [], reload);

  /** the zone a SAVE returned, before the next reload */
  const patch = useCallback((z: ModelZone) => {
    last.current = "";
    setData((d) => d && { ...d, zones: d.zones.map((x) => (x.zoneId === z.zoneId ? z : x)) });
  }, []);

  return { data, error, reload, patch };
}
