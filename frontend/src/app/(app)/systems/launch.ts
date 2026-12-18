import { allowed, type MenuItem } from "@/lib/menu";

// 🧭 rules shared by the two "choose a system" pages: cards (/systems) and the plant model (/systems/model-line)
export const flat = (items: MenuItem[]): MenuItem[] => items.flatMap((m) => (m.children ? flat(m.children) : [m]));

/** opening a system = its first page this user may see · undefined = none */
export const firstHref = (menu: MenuItem[], can: Record<string, boolean>): string | undefined => flat(allowed(menu, can))[0]?.href;

// 🚧 ระบบที่กำลังพัฒนา: แสดงการ์ดไว้ก่อน (ทุกคนเห็น) กดแล้วแจ้งว่าอยู่ระหว่างการอัพเดทระบบ · เปิดใช้จริง = ย้ายไปเพิ่มใน lib/menu.ts (SYSTEMS)
export const SOON: { key: string; name: string; sub: string; art: string; color: string }[] = [
  // นนท์ 2026-12-01: New Model -> NPI + new icon · DMS added (all ON PLAN) · MCS removed 2026-12-18 · ON PLAN badge removed + formal NPI name (New Model = SPTT at the sister company) 2026-12-18
  { key: "newmodel", name: "NPI", sub: "New Product Introduction System · New Model (SPTT)", art: "/images/systems/npi.webp", color: "#7c3aed" },
  { key: "dms", name: "DMS", sub: "Die Management System", art: "/images/systems/dms.webp", color: "#2563eb" },
];

export const soonAlert = (name: string) => ({
  title: `🚧 ${name.toUpperCase()}`,
  message: `ระบบ ${name} อยู่ระหว่างดำเนินงานตามแผน\nยังไม่เปิดให้ใช้งานในตอนนี้ จะแจ้งให้ทราบเมื่อพร้อมใช้งาน`,
});
