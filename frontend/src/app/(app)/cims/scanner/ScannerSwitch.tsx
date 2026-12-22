"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { PalletScanPanel } from "./PalletScanPanel";
import ScannerPage from "./ScannerPage";

// MULTI-SCANNER page ⇄ CHECK PALLET view, switched in place (?view=pallet keeps it on refresh, BACK works).
// ScannerPage stays mounted (hidden) so its stock / mode / tables survive; `paused` turns off its global scan capture.
function Switch() {
  const { me } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const pallet = useSearchParams().get("view") === "pallet" && !!(me?.can.scanner && me?.can.palletScan);
  const allowed = !!(me?.can.scanner && me?.can.palletScan);
  return (
    <>
      <div className={pallet ? "hidden" : "contents"}>
        <ScannerPage paused={pallet} onPallet={allowed ? () => router.push(`${path}?view=pallet`) : undefined} readyOut={!!(me?.can.scanner && me?.can.readyOut)} />
      </div>
      {pallet && <PalletScanPanel onBack={() => router.push(path)} />}
    </>
  );
}

export default function ScannerSwitch() {
  return (
    <Suspense fallback={null}>
      <Switch />
    </Suspense>
  );
}
