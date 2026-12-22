// 🧭 ระบบ + เมนู Sidebar (MES หลายระบบ)
//   Login -> /systems (เลือกระบบ) -> Sidebar เปลี่ยนตามระบบที่อยู่
//   ROOT  = เลือกระบบ · MASTER DATA (Customer / Supplier / Product Control) · USER MANAGEMENT
//   CIMS  = ระบบคลังเดิมทั้งหมด (ไม่มี Inventory Registration แล้ว -> ย้ายไป MASTER DATA › Product Control)
//   เพิ่มระบบใหม่ = เพิ่มใน SYSTEMS + โฟลเดอร์ app/(app)/<system>/
//   CHW edition: this file keeps the full CHR definitions; what is shown = allow list in editionMenu.ts
import { editionCims, editionRoot, editionSetup, editionSystems } from "./editionMenu";

export type MenuItem = {
  href: string;
  label: string;
  title: string; // ชื่อหน้าบนแถบด้านบน
  icon: string;
  can?: string; // key ใน Me.can (ไม่ระบุ = ทุกคนที่เห็นระบบนี้) · "level1" = Admin Level 1 เท่านั้น (Shell ใส่ให้จาก userLevel)
  ready?: boolean;
  children?: MenuItem[]; // เมนูย่อย (กาง / พับ)
  caption?: string; // หัวข้อกลุ่มในเมนูย่อย (เช่น PRODUCT CONTROL)
  stockType?: string; // เมนูย่อยเป็นรายชื่อคลังประเภทนี้ (โหลดจาก /master/menu)
};

export type SystemKey = "root" | "cims" | "edp" | "chem" | "pc" | "wof" | "mifc" | "mfg" | "lg" | "model-line" | "npi";

// การ์ดหน้าเลือกระบบ: name = ชื่อบนการ์ด · sub = คำอธิบายสั้น · art = ภาพประกอบการ์ด · color = สีแถบ/เงาการ์ด · desc = tooltip
export type SystemDef = { key: string; label: string; name: string; sub: string; art: string; title: string; desc: string; icon: string; color: string; menu: MenuItem[]; soon?: boolean };

// หน้างาน (Kanban workstation): MANUFACTURING menu + station-only start page
export const WORKSTATION_HREF = "/mfg/kanban/workstation";

// ประเภทคลัง -> ชื่อเมนู Product Control
export const STOCK_TYPES: { type: string; label: string; icon: string }[] = [
  { type: "PRODUCT", label: "Part Information", icon: "/icons/ProductControl.png" },
  { type: "MATERIAL", label: "Material Information", icon: "/icons/StoreWarehouse.png" },
  { type: "COMPONENT", label: "Component Information", icon: "/icons/registration.png" },
  { type: "CONSUMABLE", label: "Consumable Information", icon: "/icons/InventoryRegistration.png" },
  { type: "SPAREPART", label: "Spare Part Information", icon: "/icons/spareparts.png" },
  { type: "WIP", label: "WIP Information", icon: "/icons/ProductControl.png" },
  { type: "PIPE", label: "Pipe Information", icon: "/icons/StoreWarehouse.png" },
];

const SYSTEMS_ITEM: MenuItem = { href: "/systems", label: "Systems", title: "SELECT SYSTEM", icon: "/icons/Systems.png" };
// choose a system on the plant model (test page · the card launcher /systems stays) · right after Systems in every menu
const MD_LINE_ITEM: MenuItem = { href: "/systems/model-line", label: "MD LINE - System", title: "SELECT SYSTEM • MD LINE", icon: "/icons/64engine_motorFF.png" };
const TOP: MenuItem[] = [SYSTEMS_ITEM, MD_LINE_ITEM];
const USERS_ITEM: MenuItem = { href: "/admin/users", label: "User Management", title: "USER MANAGEMENT", icon: "/icons/management.png", can: "userMgmt" };

// ⚙ SYSTEM CONFIGURATION (Admin Level 1 เท่านั้น = ตรงกับ SetupController): แต่ละรายการ = /admin/setup/<slug> (แผงเดิมจาก SetupModal)
export const SETUP_GROUPS: { key: string; name: string; items: [slug: string, label: string][] }[] = editionSetup([
  { key: "pr", name: "PR MANAGEMENT", items: [["pr-settings", "PR SETTINGS"], ["excel", "EXCEL SETUP"], ["departments", "DEPARTMENTS"]] },
  { key: "cims", name: "CIMS · INVENTORY", items: [["min-report", "MIN REPORT"], ["min-reasons", "MIN REASONS"], ["sign-flow-min", "SIGN FLOW"]] }, // LAYOUT SETUP moved to Master Data › Product Control (main material stock)
  { key: "chem", name: "CHEMICAL CONTROL", items: [["sign-flow-chem", "SIGN FLOW"]] },
  { key: "edp", name: "EDP PLANNING", items: [["edp-alert", "EDP ALERT"]] },
  { key: "user", name: "USER MANAGEMENT", items: [["organization", "ORGANIZATION MASTER"]] },
]);
const SETUP_MENU: MenuItem[] = SETUP_GROUPS.map((g, i) => ({
  href: `#setup-${g.key}`,
  label: g.name,
  title: `SYSTEM CONFIGURATION • ${g.name}`,
  icon: "/icons/management.png",
  caption: i === 0 ? "SYSTEM CONFIGURATION" : undefined,
  children: g.items.map(([slug, label]) => ({ href: `/admin/setup/${slug}`, label, title: `${g.name} • ${label}`, icon: "/icons/management.png", can: "level1" })),
}));
const USER_GROUP: MenuItem = {
  href: "/admin",
  label: "User Management",
  title: "USER MANAGEMENT",
  icon: "/icons/management.png",
  children: [
    { href: "/admin/users", label: "USER ACCOUNTS", title: "USER MANAGEMENT • USER ACCOUNTS", icon: "/icons/management.png", can: "userMgmt" },
    { href: "/admin/access", label: "ACCESS CONTROL", title: "USER MANAGEMENT • ACCESS CONTROL", icon: "/icons/management.png", can: "userMgmt" },
    { href: "/admin/setup-center", label: "SETUP CENTER", title: "USER MANAGEMENT • SETUP CENTER", icon: "/icons/management.png", can: "setupAny" },
    ...SETUP_MENU,
  ],
};

export const MASTER_ITEM: MenuItem = {
  href: "/master",
  label: "Master Data",
  title: "MASTER DATA",
  icon: "/icons/ProductControl.png",
  children: [
    // 📦 FORECAST / ORDER / DELIVERY (ย้ายมาจาก CIMS): ข้อมูลกลางที่ CIMS (Max-Min) และ Production Plan (PCS) ใช้ร่วมกัน · นนท์ 2026-12-17: first item, no heading
    { href: "/master/forecast", label: "Forecast / Order", title: "MASTER DATA • FORECAST / ORDER / DELIVERY", icon: "/icons/ForecastOrder.png", can: "forecast" },
    { href: "/master/customers", label: "Customer Information", title: "MASTER DATA • CUSTOMER INFORMATION", icon: "/icons/user.png", can: "masterData" },
    { href: "/master/suppliers", label: "Supplier Information", title: "MASTER DATA • SUPPLIER INFORMATION", icon: "/icons/StoreWarehouse.png", can: "masterData" },
    ...STOCK_TYPES.map((t, i) => ({
      href: `/master/product?type=${t.type}`,
      label: t.label,
      title: `PRODUCT CONTROL • ${t.label.toUpperCase()}`,
      icon: t.icon,
      can: "productControl",
      stockType: t.type,
      caption: i === 0 ? "Product Control" : undefined,
    })),
    // 📅 WORKDAYS (ย้ายมาจาก CIMS › Max-Min Calculator): ลูกค้า · บริษัท
    { href: "/master/workdays", label: "Customer Workdays", title: "MASTER DATA • CUSTOMER WORKDAYS", icon: "/icons/CalculatorMxMn.png", can: "maxMinCalc", caption: "Workdays" },
    { href: "/master/workdays/company", label: "Company Workdays", title: "MASTER DATA • COMPANY WORKDAYS", icon: "/icons/Dashboard.png", can: "maxMinCalc" },
    // 🏭 ZONE & WORKSTATION INFORMATION (script 74): production zones · workstations · line-side stores (used by Kanban Set Flow)
    { href: "/master/model-line", label: "Model Line", title: "PRODUCT CONTROL • MODEL LINE (MASTER)", icon: "/icons/StoreWarehouse.png", can: "zone", caption: "Production" },
    { href: "/master/bom", label: "Product Structure (BOM)", title: "MASTER DATA • PRODUCT STRUCTURE (BOM)", icon: "/icons/ProductControl.png", can: "ppSetup" },
    // 🏭 MACHINE / MOLD INFORMATION (script 71): rights = MASTER DATA (same as Customer / Supplier)
    { href: "/master/machines", label: "Machine Information", title: "PRODUCT CONTROL • MACHINE INFORMATION", icon: "/icons/64engine_motorFF.png", can: "equipment" },
    { href: "/master/molds", label: "Mold Information", title: "PRODUCT CONTROL • MOLD INFORMATION", icon: "/icons/Capacity.png", can: "equipment" },
    // 📋 KANBAN MANAGEMENT (ย้ายมาจาก Manufacturing): ข้อมูลกลางของการ์ด Kanban · สิทธิ์ MASTER DATA
    { href: "/master/kanban", label: "Kanban Management", title: "MASTER DATA • KANBAN MANAGEMENT", icon: "/icons/Kanban.png", can: "masterData" },
    { href: "/master/documents", label: "Document Control", title: "MASTER DATA • DOCUMENT CONTROL", icon: "/icons/Kanban.png", can: "masterData" },
    // PROBLEM CHECK LIST (MFG_PROBLEMS, นนท์ 2026-12-06): reasons are set up here, หน้างาน reads them
    { href: "/master/problems", label: "Problem Check List", title: "MASTER DATA • PROBLEM CHECK LIST", icon: "/icons/registration.png", can: "mfgProblems" },
    // 📈 PRODUCTION PLAN STD: เครื่องจักร + Target Eff + Plan SPH · ตาราง Product ของเครื่อง (PART A / PART B / Process)
    { href: "/master/production-plan", label: "Machine STD", title: "MASTER DATA • PRODUCTION PLAN STD", icon: "/icons/64engine_motorFF.png", can: "ppSetup", caption: "Production Plan" },
    { href: "/master/production-plan/products", label: "Machine Products", title: "MASTER DATA • MACHINE PRODUCTS", icon: "/icons/InventoryRegistration.png", can: "ppSetup" },
    // PALLET MASTER (returnable pallets from CheckPallet): rights = PALLET CONTROL
    { href: "/master/pallets", label: "Pallet Master", title: "MASTER DATA • PALLET MASTER", icon: "/icons/StoreMaxMin.png", can: "palletControl", caption: "Pallet" },
  ],
};

export const CIMS: SystemDef = {
  key: "cims",
  label: "CIMS",
  name: "CIMS",
  sub: "CHR Inventory Management System",
  art: "/images/systems/cims.webp",
  title: "CIMS • INVENTORY CONTROL",
  desc: "ระบบคลังสินค้า: Store Max-Min · Multi-Scanner · Pick List · Max-Min · PR",
  icon: "/icons/StoreMaxMin.png",
  color: "#6750a4",
  menu: [
    { href: "/cims/dashboard", label: "Dashboard", title: "DASHBOARD", icon: "/icons/Dashboard.png", can: "dashboard" },
    { href: "/cims/stock-intel", label: "Stock Intelligence", title: "CIMS • STOCK INTELLIGENCE", icon: "/icons/StockIntel.png", can: "stockIntel" },
    { href: "/cims/store", label: "Store ( Max - Min )", title: "STORE ( MAX - MIN )", icon: "/icons/StoreMaxMin.png", can: "store" },
    { href: "/cims/pallet", label: "Pallet Control", title: "PALLET CONTROL", icon: "/icons/PalletStackLine.png", can: "palletControl" },
    { href: "/cims/scanner", label: "Multi-Scanner", title: "MULTI-SCANNER", icon: "/icons/MultiScanner.png", can: "scanner" },
    { href: "/cims/pick-list", label: "Pick List ERP", title: "PICK LIST (ERP)", icon: "/icons/PickList.png", can: "pickList" },
    { href: "/cims/max-min", label: "Max-Min Calculator", title: "MAX-MIN CALCULATOR", icon: "/icons/CalculatorMxMn.png", can: "maxMinCalc" },
    // 📦 Forecast / Order ย้ายไป MASTER DATA › Planning (Sidebar กลาง) · /cims/forecast พาไป /master/forecast
    { href: "/cims/pr", label: "PR Management", title: "PURCHASE REQUEST", icon: "/icons/PR.png", can: "pr" },
    // 🕘 Activity Log ย้ายไปที่ USER MANAGEMENT › ปุ่ม ACTIVITY LOG (ข้าง ADD USER) · หน้า /cims/activity-log ยังเปิดตรงได้
    // 👤 USER MANAGEMENT ไม่อยู่ใน Sidebar แล้ว -> เข้าจากการ์ดที่หน้า SELECT SYSTEM
  ],
};

export const MASTER: SystemDef = {
  key: "master",
  label: "MASTER DATA",
  name: "Master Data Management",
  sub: "Customer · Supplier · Product · Forecast",
  art: "/images/systems/master-data.webp",
  title: "MASTER DATA",
  desc: "ข้อมูลกลางของทุกระบบ: Customer · Supplier · Product Control (Part / Material / Component)",
  icon: "/icons/ProductControl.png",
  color: "#2563eb",
  menu: MASTER_ITEM.children!,
};

export const ADMIN: SystemDef = {
  key: "admin",
  label: "USER MANAGEMENT",
  name: "User & Access Management",
  sub: "Accounts · Access Control · Configuration",
  art: "/images/systems/user-management.webp",
  title: "USER MANAGEMENT",
  desc: "ผู้ใช้งาน · สิทธิ์ทุกระบบ · ⚙ SYSTEM CONFIGURATION ทั้งหมด (Admin)",
  icon: "/icons/management.png",
  color: "#4f46e5",
  menu: [USERS_ITEM],
};

// 🏭 EDP PLANNING: วางแผนผลิต EDP (ชิ้นงานจาก MASTER DATA › STORE-PC) · สิทธิ์แยกรายหน้า
export const EDP: SystemDef = {
  key: "edp",
  label: "EDP PLANNING",
  name: "EDP Planning",
  sub: "EDP Line Planning · HG · Round",
  art: "/images/systems/edp-planning.webp",
  title: "EDP • PRODUCTION PLANNING",
  desc: "วางแผนผลิต EDP รายรอบ · หน้างาน MARK SUCCESS · ติดตามแผน · กราฟประสิทธิภาพ",
  icon: "/icons/ForecastOrder.png",
  color: "#7c3aed",
  menu: [
    { href: "/edp/graph", label: "Dashboard", title: "EDP • DASHBOARD", icon: "/icons/Dashboard.png", can: "edpGraph" },
    { href: "/edp/submission", label: "Plan Submission", title: "EDP • PLAN SUBMISSION", icon: "/icons/registration.png", can: "edpSubmit" },
    { href: "/edp/planning", label: "EDP Planning", title: "EDP • EDP PLANNING", icon: "/icons/ForecastOrder.png", can: "edpPlanning" },
    { href: "/edp/plan-setting", label: "Plan Setting", title: "EDP • PLAN SETTING", icon: "/icons/ProductControl.png", can: "edpSetting" },
  ],
};

// 📈 PRODUCTION PLAN: Capacity Planning ต่อหน่วยงาน (PRESS 1 · PRESS 2 · ASSEMBLY · PIPE PART · PIPE ASSY · PAINT PART · QC) + WORKLOAD · ค่า STD อยู่ที่ MASTER DATA › Production Plan
// หน่วยงาน (ชุดเดียวกับ lib/pp.ts › DEPTS)
const PP_DEPTS = [
  { slug: "press1", name: "PRESS 1" },
  { slug: "press2", name: "PRESS 2" },
  { slug: "assembly", name: "ASSEMBLY" },
  { slug: "pipepart", name: "PIPE PART" },
  { slug: "pipeassy", name: "PIPE ASSY" },
  { slug: "paintpart", name: "PAINT PART" },
  { slug: "qc", name: "QC" },
];

// นนท์ 2026-12-17: shown inside the MANUFACTURING sidebar, no launcher card (SystemsPage HIDDEN) · still a system of its own for the MD LINE pins
export const PP: SystemDef = {
  key: "pp",
  label: "PRODUCTION PLANNING",
  name: "Production Planning",
  sub: "Capacity Planning · 7 Departments",
  art: "/images/systems/production-plan.webp",
  title: "PRODUCTION PLAN • CAPACITY",
  desc: "Capacity Planning: แผนเครื่องจักรจาก Forecast / Order · บันทึก M/C Actual · %EFF รายวัน",
  icon: "/icons/DashboardChart.png",
  color: "#0d9488",
  menu: [
    {
      href: "/pp/capacity",
      label: "Capacity & Workload",
      title: "PRODUCTION PLAN • CAPACITY",
      icon: "/icons/Capacity.png",
      // WORKLOAD (สรุปอัตรากำลังคน แผน, ผล) ต่อจากหน่วยงานสุดท้าย · ดึง P1 / P9 / A1 จาก Capacity ทุกหน่วยงาน
      children: [
        { href: "/pp/dashboard", label: "Dashboard", title: "PRODUCTION PLAN • DASHBOARD", icon: "/icons/Dashboard.png", can: "ppDashboard" },
        ...PP_DEPTS.map((d) => ({ href: `/pp/capacity/${d.slug}`, label: d.name, title: `CAPACITY • ${d.name}`, icon: "/icons/Capacity.png", can: "ppCapacity" })),
        { href: "/pp/capacity/workload", label: "WORKLOAD", title: "PRODUCTION PLAN • WORKLOAD", icon: "/icons/management.png", can: "ppCapacity" },
      ],
    },
  ],
};

// 🧪 CHEMICAL CONTROL: ควบคุมคุณภาพน้ำยาเคมี (สาย ED Paint) · ตั้งค่าพารามิเตอร์ควบคุมเองได้ · อนุมัติตาม SIGN FLOW (User Management › System Configuration)
export const CHEM: SystemDef = {
  key: "chem",
  label: "CHEMICAL CONTROL",
  name: "Chemical Control",
  sub: "Chemical Bath Monitoring · SPC",
  art: "/images/systems/chemical-control.webp",
  title: "CHEMICAL CONTROL • ED PAINT LINE",
  desc: "ควบคุมคุณภาพน้ำยาเคมี: บันทึกผลการตรวจวัด · แผนภูมิควบคุม (UCL / LCL) · บันทึกการแก้ไข · อนุมัติตาม FLOW ลายเซ็น · Export PDF / Excel",
  icon: "/icons/DashboardChart.png",
  color: "#2563eb",
  menu: [
    { href: "/chem/dashboard", label: "Dashboard", title: "CHEMICAL CONTROL • DASHBOARD", icon: "/icons/Dashboard.png", can: "chemRecord" },
    { href: "/chem/record", label: "Inspection Record", title: "CHEMICAL CONTROL • INSPECTION RECORD", icon: "/icons/registration.png", can: "chemRecord" },
    { href: "/chem/chart", label: "Control Chart", title: "CHEMICAL CONTROL • CONTROL CHART", icon: "/icons/ControlChart.png", can: "chemRecord" },
    { href: "/chem/setup", label: "Parameter Setup", title: "CHEMICAL CONTROL • PARAMETER SETUP", icon: "/icons/ProductControl.png", can: "chemSetup" },
  ],
};

// ⚙️ OEE: Overall Equipment Effectiveness (Availability × Performance × Quality) · data = CHR-OEE (mirror of G'TEK FiSMaC)
// นนท์ 2026-12-18: shown inside the MANUFACTURING sidebar after CAPACITY & WORKLOAD, no launcher card (SystemsPage HIDDEN) · kept in SYSTEMS for the MD LINE pins
export const OEE: SystemDef = {
  key: "oee",
  label: "OEE - Real Time",
  name: "OEE - Real Time",
  sub: "Overall Equipment Effectiveness",
  art: "/images/systems/oee.webp",
  title: "OEE • REAL TIME",
  desc: "ประสิทธิภาพโดยรวมของเครื่องจักร: Availability · Performance · Quality",
  icon: "/icons/DashboardChart.png",
  color: "#1d4ed8",
  menu: [
    {
      href: "#oee",
      label: "OEE - Real Time",
      title: "OEE • REAL TIME",
      icon: "/icons/DashboardChart.png",
      children: [
        { href: "/oee/dashboard", label: "Dashboard", title: "OEE • DASHBOARD", icon: "/icons/DashboardChart.png", can: "oee" },
        { href: "/oee/model-line", label: "Model Line", title: "OEE • MODEL LINE", icon: "/icons/StoreWarehouse.png", can: "oee" },
        { href: "/oee/machine", label: "Machine Result", title: "OEE • MACHINE RESULT", icon: "/icons/64engine_motorFF.png", can: "oee" },
        { href: "/oee/group", label: "Group Monitor", title: "OEE • GROUP MONITOR", icon: "/icons/Capacity.png", can: "oee" },
      ],
    },
  ],
};

// การ์ดหน้าเลือกระบบ (ลำดับที่แสดง)
// 🗂 PC DIGITAL WORKSPACE: ตาราง WORK ORDER FOLLOW รายเดือนต่อลูกค้า (แผน / สั่งผลิต / ผลิตได้ / ส่งของ) · ลงลายเซ็น PREPARE · CHECK · APPROVE
export const PC_PERM = "PC_WOF"; // key ใน Me.can (ต้องตรงกับ backend Auth/MeDto.cs)
export const PC: SystemDef = {
  key: "pc-workspace",
  label: "PC DIGITAL WORKSPACE",
  name: "PC Digital Workspace",
  sub: "Production Planning & TPS",
  art: "/images/systems/pc-workspace.webp",
  title: "PC • WORK ORDER FOLLOW",
  desc: "ตามงาน Work Order รายเดือนต่อลูกค้า: แผน · สั่งผลิต · ผลิตได้ · ส่งของ · ลงลายเซ็น PREPARE / CHECK / APPROVE",
  icon: "/icons/ForecastOrder.png",
  color: "#4f46e5",
  // landing first (launcher card opens /pc) · SETUP FLOW page checks can.setup itself
  menu: [
    { href: "/pc", label: "PC Digital Workspace", title: "PC DIGITAL WORKSPACE", icon: "/icons/ForecastOrder.png", can: PC_PERM },
    { href: "/pc/setup-flow", label: "SETUP FLOW", title: "PC • SETUP FLOW", icon: "/icons/management.png", can: PC_PERM },
  ],
};
// 🚚 DELIVERY & LOGISTICS PLANNING: Delivery Schedule รายเดือนต่อลูกค้า (นำเข้าจาก Excel ของฝ่ายขาย)
export const LG_PERM = "LG_DELIVERY"; // key ใน Me.can (ต้องตรงกับ backend)
export const LG: SystemDef = {
  key: "logistics",
  label: "DELIVERY & LOGISTICS PLANNING",
  name: "Delivery & Logistics Planning",
  sub: "Shipment Plan · Customer Delivery",
  art: "/images/systems/logistics.webp",
  title: "DELIVERY & LOGISTICS PLANNING",
  desc: "แผนส่งของรายเดือนต่อลูกค้า: PLAN · ACTL · BAL · STOCK · นำเข้าจาก Excel ของฝ่ายขาย",
  icon: "/icons/ForecastOrder.png",
  color: "#0369a1",
  menu: [
    { href: "/logistics", label: "Delivery & Logistics Planning", title: "DELIVERY & LOGISTICS PLANNING", icon: "/icons/ForecastOrder.png", can: LG_PERM },
    { href: "/logistics/delivery", label: "DELIVERY SCHEDULE", title: "LOGISTICS • DELIVERY SCHEDULE", icon: "/icons/ForecastOrder.png", can: LG_PERM },
  ],
};
// inside WORK ORDER FOLLOW: DASHBOARD + WORK ORDER FOLLOW
const WOF_ITEMS: MenuItem[] = [
  { href: "/pc/wof/dashboard", label: "DASHBOARD", title: "WORK ORDER FOLLOW • DASHBOARD", icon: "/icons/Dashboard.png", can: PC_PERM },
  { href: "/pc/wof", label: "WORK ORDER FOLLOW", title: "PC • WORK ORDER FOLLOW", icon: "/icons/ForecastOrder.png", can: PC_PERM },
];

// inside MIFC: MIFC SYSTEMS · TOOLS · GUIDE
const MIFC_PERM = "pcMifc";
const MIFC_ITEMS: MenuItem[] = [
  { href: "/pc/mifc", label: "MIFC SYSTEMS", title: "PC • MIFC SYSTEMS", icon: "/icons/ForecastOrder.png", can: MIFC_PERM },
  { href: "/pc/mifc/tools", label: "TOOLKIT", title: "PC • MIFC • TOOLKIT", icon: "/icons/management.png", can: MIFC_PERM },
  { href: "/pc/mifc/guide", label: "คู่มือ", title: "PC • MIFC • คู่มือ", icon: "/icons/Systems.png", can: MIFC_PERM },
];

// 🏭 MANUFACTURING (MES): Production Scheduling & Work Order · Kanban · Product Structure (BOM) in one system
//   every page sits behind a right (MFG_PLANNING / MFG_KANBAN_BOARD / MFG_KANBAN_ACC ... computed in UserSession) · /mfg/[slug] = placeholders
export const MFG: SystemDef = {
  key: "mfg",
  label: "MANUFACTURING",
  name: "Manufacturing",
  sub: "MES · Production Planning · Kanban",
  art: "/images/systems/scheduling.webp",
  title: "MANUFACTURING • MES",
  desc: "Manufacturing Execution System: Production Planning System · Kanban",
  icon: "/icons/ForecastOrder.png",
  color: "#2563eb",
  menu: [
    { href: "/mfg/dashboard", label: "Dashboard", title: "MANUFACTURING • DASHBOARD", icon: "/icons/Dashboard.png", can: "mfgDashboard" },
    ...PP.menu, // CAPACITY & WORKLOAD
    ...OEE.menu, // OEE - REAL TIME
    // นนท์ 2026-12-21: PRODUCTION PLANNING / PRODUCTION / KANBAN = three own sidebar dropdowns (were headings inside one)
    {
      href: "#mfg-planning",
      label: "Production Planning",
      title: "MANUFACTURING • PRODUCTION PLANNING",
      icon: "/icons/ForecastOrder.png",
      children: [
        { href: "/mfg/planning", label: "Dashboard", title: "PRODUCTION PLANNING • DASHBOARD", icon: "/icons/Dashboard.png", can: "mfgPlanning" },
        { href: "/mfg/planning/work-order", label: "Work Order", title: "PRODUCTION PLANNING • WORK ORDER", icon: "/icons/ForecastOrder.png", can: "mfgPlanningManage" },
        { href: "/mfg/planning/downtime", label: "Machine Downtime", title: "PRODUCTION PLANNING • MACHINE DOWNTIME", icon: "/icons/64engine_motorFF.png", can: "mfgPlanningManage" },
      ],
    },
    {
      href: "#mfg-production",
      label: "Production",
      title: "MANUFACTURING • PRODUCTION",
      icon: "/icons/ProductControl.png",
      children: [
        { href: "/mfg/planning/status", label: "Plan Status", title: "PRODUCTION • PLAN STATUS", icon: "/icons/ProductControl.png", can: "mfgPlanning" },
        { href: WORKSTATION_HREF, label: "หน้างาน", title: "PRODUCTION • หน้างาน (WORKSTATION)", icon: "/icons/MultiScanner.png", can: "mfgWorkstation" },
        // PLAN-1207 S: station PC accounts (MFG_STATION) · problem reasons live in MASTER DATA › Problem Check List
        { href: "/mfg/station", label: "สร้างเครื่องหน้างาน", title: "PRODUCTION • STATION ACCOUNTS (สร้างเครื่องหน้างาน)", icon: "/icons/user.png", can: "mfgStation" },
      ],
    },
    {
      href: "#mfg-kanban",
      label: "Kanban",
      title: "MANUFACTURING • KANBAN",
      icon: "/icons/Kanban.png",
      children: [
        // Kanban dashboard merged into /mfg/dashboard (#kanban) - /mfg/kanban redirects there
        { href: "/mfg/kanban/board", label: "Kanban Board", title: "KANBAN • KANBAN BOARD", icon: "/icons/DashboardChart.png", can: "mfgKanbanBoard" },
        { href: "/mfg/kanban/setup-board", label: "Setup Board", title: "KANBAN • SETUP BOARD", icon: "/icons/DashboardChart.png", can: "mfgKanbanBoard" },
        { href: "/mfg/kanban/stock", label: "สะสมยอด / รับยอด", title: "KANBAN • สะสมยอด / รับยอด", icon: "/icons/MultiScanner.png", can: "mfgKanbanAcc" },
        { href: "/mfg/kanban/orders", label: "สั่งผลิต", title: "KANBAN • สั่งผลิต", icon: "/icons/ForecastOrder.png", can: "mfgKanban" },
      ],
    },
  ],
};

// 🏭 MODEL LINE INTERACTIVE (PREVIEW): 3D digital twin of the plant line · no `can` = preview open to everyone (no SystemID yet)
export const MODEL_LINE: SystemDef = {
  key: "model-line",
  label: "MODEL LINE INTERACTIVE",
  name: "Model Line Interactive",
  sub: "3D Digital Twin of the Production Line",
  art: "/images/systems/model-line.webp",
  title: "MODEL LINE • INTERACTIVE",
  desc: "โมเดล 3 มิติของไลน์ผลิต: กดอาคารเพื่อซูม · กดเครื่องจักรเพื่อดูข้อมูลและการทำงาน (ตัวอย่าง)",
  icon: "/icons/64engine_motorFF.png",
  color: "#0f766e",
  soon: true,
  menu: [
    { href: "/model-line", label: "Line View", title: "MODEL LINE • INTERACTIVE", icon: "/icons/64engine_motorFF.png" },
    { href: "/model-line/zones", label: "ZONE VIEW", title: "MODEL LINE • ZONE VIEW", icon: "/icons/StoreWarehouse.png" },
  ],
};

// 📐 NPI: New Product Introduction (SPTT) - launcher key stays "newmodel" (MD LINE pins use it) · PROJECT REGISTER is the start page
export const NPI: SystemDef = {
  key: "newmodel",
  label: "NPI",
  name: "NPI",
  sub: "New Product Introduction (SPTT)",
  art: "/images/systems/npi.webp",
  title: "NPI • PROJECT REGISTER",
  desc: "ติดตามการเตรียมผลิตชิ้นงานใหม่: SPTT#1-4 · Production Preparation · Part Accuracy · หัวหน้าตรวจอนุมัติ · แดชบอร์ดภาพรวม",
  icon: "/icons/registration.png",
  color: "#7c3aed",
  menu: [
    { href: "/npi/projects", label: "PROJECT REGISTER", title: "NPI • PROJECT REGISTER", icon: "/icons/registration.png", can: "npi" },
    { href: "/npi/dashboard", label: "DASHBOARD", title: "NPI • DASHBOARD", icon: "/icons/DashboardChart.png", can: "npi" },
    { href: "/npi/review", label: "REVIEW QUEUE", title: "NPI • REVIEW QUEUE", icon: "/icons/PickList.png", can: "npiApprove" },
    { href: "/npi/setup", label: "SETUP", title: "NPI • SETUP", icon: "/icons/management.png", can: "npiAdmin" },
    { href: "/npi/tooling-setup", label: "TOOLING SETUP", title: "NPI • TOOLING SETUP", icon: "/icons/ProductControl.png", can: "npiAdmin" },
  ],
};

export const SYSTEMS: SystemDef[] = [CIMS, EDP, PP, CHEM, OEE, PC, LG, MFG, MODEL_LINE, NPI, MASTER, ADMIN];

// Sidebar นอกระบบ CIMS: เลือกระบบ · MASTER DATA (เมนูย่อย) · USER MANAGEMENT
// USER MANAGEMENT ใต้ MASTER DATA (เห็นเฉพาะผู้มีสิทธิ์ userMgmt) + เข้าได้จาก SELECT SYSTEM เหมือนเดิม
export const ROOT_MENU: MenuItem[] = [...TOP, MASTER_ITEM, USER_GROUP];
export const CIMS_MENU: MenuItem[] = [...TOP, ...CIMS.menu];
export const EDP_MENU: MenuItem[] = [...TOP, ...EDP.menu];
export const CHEM_MENU: MenuItem[] = [...TOP, ...CHEM.menu];
// TP-MAN ROUTE (Milk Run) sits in the PC sidebar · key in Me.can (backend MeDto pcTpRoute)
const TP_ROUTE_ITEM: MenuItem = { href: "/pc/tp-route", label: "TP-MAN ROUTE", title: "PC • TP-MAN ROUTE • MILK RUN", icon: "/icons/ForecastOrder.png", can: "pcTpRoute" };
export const PC_MENU: MenuItem[] = [...TOP, PC.menu[1], TP_ROUTE_ITEM];
export const LG_MENU: MenuItem[] = [...TOP, LG.menu[1]];
export const WOF_MENU: MenuItem[] = [...TOP, ...WOF_ITEMS];
export const MIFC_MENU: MenuItem[] = [...TOP, ...MIFC_ITEMS];
export const MFG_MENU: MenuItem[] = [...TOP, ...MFG.menu];
export const MODEL_LINE_MENU: MenuItem[] = [...TOP, ...MODEL_LINE.menu];
export const NPI_MENU: MenuItem[] = [...TOP, ...NPI.menu];
// CHW edition: what is really shown (launcher cards · the two sidebars)
const EDITION_SYSTEMS = editionSystems(SYSTEMS);
const EDITION_CIMS = editionCims(CIMS_MENU);
const EDITION_ROOT = editionRoot(ROOT_MENU);
// Sidebar ของแต่ละระบบ
export const menuOf = (sys: SystemKey): MenuItem[] => (sys === "cims" ? EDITION_CIMS : EDITION_ROOT);

// เห็นเมนูไหนบ้างตามสิทธิ์ (กลุ่มที่ไม่มีเมนูย่อยเหลือ = ซ่อนทั้งกลุ่ม)
//   หัวข้อกลุ่ม (caption) อยู่ที่รายการแรกของกลุ่ม: รายการแรกถูกซ่อน -> ส่งหัวข้อให้รายการถัดไปที่เห็น
export function allowed(items: MenuItem[], can: Record<string, boolean>): MenuItem[] {
  let caption: string | undefined;
  return items.flatMap((m) => {
    caption = m.caption ?? caption;
    if (m.can && !can[m.can]) return [];
    const kids = m.children && allowed(m.children, can);
    if (kids && !kids.length) return [];
    const item = { ...m, ...(kids && { children: kids }), ...(caption && { caption }) };
    caption = undefined;
    return [item];
  });
}

export const systemsFor = (can: Record<string, boolean>) => EDITION_SYSTEMS.filter((s) => allowed(s.menu, can).length > 0);

// ระบบของหน้าปัจจุบัน: /cims = CIMS · /master = คงระบบที่มา (ไม่ระบุ) · /admin และอื่น ๆ = ROOT
export const systemOf = (path: string): SystemKey | null =>
  path.startsWith("/cims") ? "cims" : path.startsWith("/edp") ? "edp" : path.startsWith("/pp") ? "mfg" : path.startsWith("/chem") ? "chem" : path.startsWith("/oee") ? "mfg" : path.startsWith("/pc/wof") ? "wof" : path.startsWith("/pc/mifc") ? "mifc" : path.startsWith("/pc/") || path === "/pc" ? "pc" : path.startsWith("/mfg") ? "mfg" : path.startsWith("/logistics") ? "lg" : path === "/model-line" || path.startsWith("/model-line/") ? "model-line" : path.startsWith("/npi") ? "npi" : path.startsWith("/master") ? null : "root";

// หน้า (รวมเมนูย่อย) ที่ตรงกับ URL ปัจจุบัน - เมนูที่มี ?type= / ?code= ต้องตรง query ด้วย
export function findItem(path: string, search: string): MenuItem | undefined {
  const flat = (m: MenuItem): MenuItem[] => [...(m.children ?? []).flatMap(flat), m]; // เมนูย่อยก่อน = ตรงที่สุด
  const all = [...EDITION_CIMS, ...EDITION_ROOT, ...CIMS_MENU, ...EDP_MENU, ...CHEM_MENU, ...PC.menu, ...PC_MENU, ...LG.menu, ...LG_MENU, ...WOF_MENU, ...MIFC_MENU, ...MFG_MENU, ...MODEL_LINE.menu, ...NPI_MENU, ...ROOT_MENU, ...ADMIN.menu].flatMap(flat);
  const query = new URLSearchParams(search);
  // ตรงที่สุดก่อน: path ตรงเป๊ะ > path ยาวกว่า (เช่น /master/workdays/company ไม่ไปไฮไลต์ /master/workdays)
  let best: MenuItem | undefined;
  let score = -1;
  for (const m of all) {
    const [p, q] = m.href.split("?");
    if (path !== p && !path.startsWith(p + "/")) continue;
    if (q && [...new URLSearchParams(q)].some(([k, v]) => query.get(k)?.toUpperCase() !== v)) continue;
    const sc = (path === p ? 10000 : 0) + p.length * 2 + (q ? 1 : 0);
    if (sc > score) {
      best = m;
      score = sc;
    }
  }
  return best;
}

// station-only user (only usable page = หน้างาน) -> lands there, no launcher
//   only pages behind a right count: open screens without a `can` are seen by everyone
const leaves = (m: MenuItem): MenuItem[] => (m.children ? m.children.flatMap(leaves) : [m]);
const rightPages = (s: SystemDef, can: Record<string, boolean>) => allowed(s.menu, can).flatMap(leaves).filter((m) => m.can);
const realSystems = (can: Record<string, boolean>) => systemsFor(can).filter((s) => !s.soon && rightPages(s, can).length > 0);
export function stationOnly(can: Record<string, boolean>): boolean {
  const sys = realSystems(can);
  return sys.length === 1 && sys[0].key === "mfg" && rightPages(sys[0], can).every((m) => m.href.split("?")[0] === WORKSTATION_HREF);
}

// หน้าแรกหลัง Login = หน้าเลือกระบบ (มีสิทธิ์อย่างน้อย 1 ระบบ)
export function startPage(can: Record<string, boolean>): string | null {
  if (stationOnly(can)) return WORKSTATION_HREF;
  return realSystems(can).length > 0 ? "/systems" : null; // open (no-right) screens alone do not count
}
