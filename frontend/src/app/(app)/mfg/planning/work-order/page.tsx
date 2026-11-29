import { Suspense } from "react";
import WorkOrderPage from "./WorkOrderPage";

// 🏭 MANUFACTURING › PRODUCTION PLANNING › WORK ORDER
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <WorkOrderPage />
    </Suspense>
  );
}
