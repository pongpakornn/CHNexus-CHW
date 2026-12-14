import { Suspense } from "react";
import MaterialsPage from "./MaterialsPage";

export default function Page() {
  return (
    <Suspense>
      <MaterialsPage />
    </Suspense>
  );
}
