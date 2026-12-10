"use client";

import { usePathname } from "next/navigation";
import { Empty, PageBody } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { findItem } from "@/lib/menu";

// 🔐 PRODUCTION PLANNING pages have no API yet (frontend store only) -> guard here by the menu right of the page
//   (Dashboard / Plan Status = mfgPlanning · Work Order / Machine Downtime = mfgPlanningManage, MFG_PLANNING in UserSession)
export default function PlanningLayout({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  const key = findItem(usePathname(), "")?.can;
  if (key && !me?.can[key])
    return (
      <PageBody>
        <Empty>ไม่มีสิทธิ์ดูหน้านี้ (MFG_PLANNING)</Empty>
      </PageBody>
    );
  return <>{children}</>;
}
