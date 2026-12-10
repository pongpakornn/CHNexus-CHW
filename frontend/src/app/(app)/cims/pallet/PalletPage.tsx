"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";
import { Loading } from "@/components/layout/Page";
import { PalletCards } from "./PalletCards";
import { PalletTable } from "./PalletTable";

// PALLET CONTROL: /cims/pallet = customer cards · /cims/pallet?c=<customer> = pallet table (read from the query, like Store ?stk=)
function PalletPage() {
  const params = useSearchParams();
  const router = useRouter();
  const c = params.get("c");
  const back = useCallback(() => router.push("/cims/pallet"), [router]);
  return c ? <PalletTable key={c} customer={c} onBack={back} /> : <PalletCards onOpen={(x) => router.push(`/cims/pallet?c=${encodeURIComponent(x)}`)} />;
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <PalletPage />
    </Suspense>
  );
}
