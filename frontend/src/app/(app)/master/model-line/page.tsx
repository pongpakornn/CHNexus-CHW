import { Suspense } from "react";
import { ModelLineMaster } from "./ModelLineMaster";

// 🏭 MASTER DATA › PRODUCT CONTROL › MODEL LINE (MASTER) · ?zone=CODE opens that zone · ?view=table = the form page
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <ModelLineMaster />
    </Suspense>
  );
}
