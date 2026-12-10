"use client";

import { useSearchParams } from "next/navigation";
import { DeliveryList } from "./DeliveryList";
import { DeliveryCustomer } from "./DeliveryCustomer";

// 🚚 LOGISTICS › DELIVERY SCHEDULE: ?customer= -> that customer's editable grid · else one card per customer (like WORK ORDER FOLLOW)
export default function DeliveryPage() {
  const customer = useSearchParams().get("customer");
  return customer ? <DeliveryCustomer key={customer} customer={customer} /> : <DeliveryList />;
}
