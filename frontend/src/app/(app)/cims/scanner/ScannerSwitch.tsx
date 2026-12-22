"use client";

import { useAuth } from "@/lib/auth";
import ScannerPage from "./ScannerPage";

// MULTI-SCANNER page + the permissions it takes as props (READY OUT)
export default function ScannerSwitch() {
  const { me } = useAuth();
  return <ScannerPage readyOut={!!(me?.can.scanner && me?.can.readyOut)} />;
}
