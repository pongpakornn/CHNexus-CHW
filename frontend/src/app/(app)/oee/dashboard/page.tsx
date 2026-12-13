import { PageBody, PageHeader, Card, Empty } from "@/components/layout/Page";

// ⚙️ OEE › DASHBOARD - landing page so the launcher card opens · shortcut: placeholder only, the team builds the real dashboard (data: CHR-OEE)
export default function Page() {
  return (
    <PageBody>
      <PageHeader title="OEE • DASHBOARD" subtitle="Overall Equipment Effectiveness · Availability × Performance × Quality" />
      <Card>
        <Empty>หน้า Dashboard OEE อยู่ระหว่างพัฒนา - ทีมจะอัพเดทเร็ว ๆ นี้</Empty>
      </Card>
    </PageBody>
  );
}
