import { PageBody, PageHeader } from "@/components/layout/Page";

// 🧩 MASTER DATA › PRODUCTION PLAN › PRODUCT STRUCTURE (BOM): moved from MANUFACTURING (นนท์ 2026-11-30) · header only until the page is built
export default function Page() {
  return (
    <PageBody>
      <PageHeader icon="/icons/ProductControl.png" title="PRODUCT STRUCTURE (BOM)" subtitle="MASTER DATA • PRODUCTION PLAN" />
    </PageBody>
  );
}
