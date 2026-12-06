"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, Loading } from "@/components/layout/Page";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { useAuth } from "@/lib/auth";
import { StationTable, type StationData } from "@/app/(app)/mfg/station/StationTable";

// USER MANAGEMENT › STATION ACCOUNTS switch (PLAN-1207 S): station PC accounts grouped by ZONE, points as rows (read-only here)
//   create / edit / lock = PRODUCTION › สร้างเครื่องหน้างาน (MFG_STATION)
export function StationView({ query }: { query: string }) {
  const { me } = useAuth();
  const [data, setData] = useState<StationData | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api<StationData>("/mfg/stations").then(setData, (e) => setErr((e as Error).message)), []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["station", "master"], load);

  if (err && !data) return <Card><p className="p-6 text-center text-sm font-bold text-danger">{err}</p></Card>;
  if (!data) return <Loading />;
  return (
    <Card
      title="STATION ACCOUNTS BY ZONE"
      actions={
        me?.can.mfgStation && (
          <Link href="/mfg/station" className="btn bg-accent px-3 py-1 text-xs">
            จัดการเครื่องหน้างาน
          </Link>
        )
      }
    >
      <StationTable data={data} query={query} zone="" />
    </Card>
  );
}
