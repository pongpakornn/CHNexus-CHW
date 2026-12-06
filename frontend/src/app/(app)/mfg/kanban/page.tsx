import { redirect } from "next/navigation";

// 🏭 MANUFACTURING › KANBAN › DASHBOARD merged into the Manufacturing Dashboard (PLAN-1207 D): old links land on its KANBAN section
//   rights: MFG_KANBAN already opens /mfg/dashboard (CanViewMfgDashboard ORs it)
export const instant = false;

export default function Page() {
  redirect("/mfg/dashboard#kanban");
}
