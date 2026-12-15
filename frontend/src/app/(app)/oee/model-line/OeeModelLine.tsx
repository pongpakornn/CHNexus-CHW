"use client";

import ModelLinePage from "@/app/(app)/model-line/ModelLinePage";
import { useAuth } from "@/lib/auth";
import { Denied, LiveProvider } from "../_kit/ui";

// 🏭 OEE › MODEL LINE: the 3D plant of /model-line driven by the live OEE data (simulated counts only in its SIMULATOR mode, always marked)
export default function OeeModelLine() {
  const { me, loading } = useAuth();
  if (!loading && me && !me.can.oee) return <Denied />;
  return (
    <LiveProvider>
      <ModelLinePage live />
    </LiveProvider>
  );
}
