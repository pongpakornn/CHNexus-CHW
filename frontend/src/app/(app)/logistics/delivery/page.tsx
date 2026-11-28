import { Suspense } from "react";
import DeliveryPage from "./DeliveryPage";

// 🚚 LOGISTICS › DELIVERY SCHEDULE (?month=yyyy-MM)
export default function Page() {
  return (
    <Suspense>
      <DeliveryPage />
    </Suspense>
  );
}
