"use client";

import { usePathname } from "next/navigation";
import { Empty, PageBody } from "@/components/layout/Page";
import { useAuth } from "@/lib/auth";
import { findItem } from "@/lib/menu";

// 🔐 NPI: every page needs the "npi" right (NpiProject VIEW); a menu page may need more (npiApprove / npiAdmin) · the API enforces it again
export default function NpiLayout({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  const key = findItem(usePathname(), "")?.can ?? "npi";
  if (me && !me.can[key])
    return (
      <PageBody>
        <Empty>ไม่มีสิทธิ์ดูหน้านี้ (NPI)</Empty>
      </PageBody>
    );
  return <>{children}</>;
}
