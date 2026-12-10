import { Suspense } from "react";
import Workstation from "./Workstation";

// 🏭 PRODUCTION › หน้างาน (WORKSTATION) · one flow point per screen (station account = locked to its point)
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <Workstation />
    </Suspense>
  );
}
