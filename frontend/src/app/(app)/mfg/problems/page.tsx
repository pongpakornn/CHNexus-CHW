import { redirect } from "next/navigation";

// 📋 PROBLEM CHECK LIST moved to MASTER DATA (นนท์ 2026-12-06): old links land there
export const instant = false;

export default function Page() {
  redirect("/master/problems");
}
