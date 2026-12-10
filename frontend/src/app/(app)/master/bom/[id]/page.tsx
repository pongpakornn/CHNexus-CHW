import { Suspense } from "react";
import { RoutingPage } from "../RoutingPage";

// 🧭 MASTER DATA › PRODUCT STRUCTURE (BOM) › PROCESS ROUTING of one BOM (/master/bom/<bomId>)
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  return (
    <Suspense>
      <RoutingPage key={n} id={n} />
    </Suspense>
  );
}
