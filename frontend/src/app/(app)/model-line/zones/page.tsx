import { Suspense } from "react";
import { ZoneView } from "./ZoneView";

// 🏭 MODEL LINE › ZONE VIEW · ?zone=CODE opens that zone (read-only; EDIT goes to MASTER DATA › MODEL LINE)
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <ZoneView />
    </Suspense>
  );
}
