import { Suspense } from "react";
import MfgDashboard from "./MfgDashboard";

// 🏭 MANUFACTURING › DASHBOARD (S9: ?view=group&zone=…&point=…)
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <MfgDashboard />
    </Suspense>
  );
}
