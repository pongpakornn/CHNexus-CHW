import { Suspense } from "react";
import Workstation from "./Workstation";

// 🏭 MANUFACTURING › KANBAN › หน้างาน (WORKSTATION) · ?order=&seq= opens a station directly
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <Workstation />
    </Suspense>
  );
}
