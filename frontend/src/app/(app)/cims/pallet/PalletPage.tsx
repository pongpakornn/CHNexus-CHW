"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/layout/Page";
import { PalletBoard } from "./PalletBoard";

// PALLET CONTROL: one board (charts + table); ?c=<customer> pre-selects the CUSTOMER filter
function PalletPage() {
  const c = useSearchParams().get("c") ?? "";
  return <PalletBoard key={c} initialCustomer={c} />;
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <PalletPage />
    </Suspense>
  );
}
