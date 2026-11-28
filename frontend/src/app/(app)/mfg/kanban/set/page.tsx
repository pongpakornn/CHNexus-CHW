import { redirect } from "next/navigation";

// 🏭 old link: KANBAN MANAGEMENT moved to MASTER DATA › Kanban Management
export default function Page() {
  redirect("/master/kanban");
}
