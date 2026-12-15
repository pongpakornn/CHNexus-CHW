import { Suspense } from "react";
import ReportPage from "./ReportPage";

// 📦 MCS › one report per family (/mcs/report/cpn | coil | pipe | sus | subcon | fsup | gsup)
export default function Page() {
  return (
    <Suspense>
      <ReportPage />
    </Suspense>
  );
}
