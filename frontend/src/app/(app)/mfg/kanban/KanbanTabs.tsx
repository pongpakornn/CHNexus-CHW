"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidingTabs } from "@/components/tabs/SlidingTabs";
import MainKanban from "./MainKanban";
import SetKanban from "./SetKanban";

// 📋 MASTER DATA › KANBAN MANAGEMENT (moved from Manufacturing › Kanban, rights = MASTER DATA)
//   two folder tabs: KANBAN หลัก (part + flow) | KANBAN ย่อย (withdraw / setup / production cards linked to the main flow steps) · tab kept in ?tab=sub

const TABS = [
  { value: "main", label: "KANBAN หลัก" },
  { value: "sub", label: "KANBAN ย่อย" },
];

function Tabs() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = sp.get("tab") === "sub" ? "sub" : "main";
  return (
    <>
      <div className="px-4 pt-4 md:px-6">
        <SlidingTabs variant="folder" className="st--dark" ariaLabel="KANBAN MANAGEMENT" items={TABS} value={tab} onChange={(v) => router.replace(v === "sub" ? `${path}?tab=sub` : path, { scroll: false })} />
      </div>
      {tab === "sub" ? <SetKanban /> : <MainKanban />}
    </>
  );
}

export default function KanbanTabs() {
  return (
    <Suspense>
      <Tabs />
    </Suspense>
  );
}
