using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Nexus.Models
{
    public class UserSession
    {
        public string UserId { get; set; }
        public string UserName { get; set; }
        // station account: never level 1 / master admin, so direct "UserLevel == 1" / IsMasterAdmin checks elsewhere stay closed
        private int _level;
        private bool _master;
        public int UserLevel { get => IsStation ? 3 : _level; set => _level = value; }    // UserLevel (1, 2, 3)
        public bool IsMasterAdmin { get => !IsStation && _master; set => _master = value; } // สำหรับสิทธิ์พิเศษของคุณเอง
        public string Department { get; set; }

        #region === [ เพิ่มส่วนนี้เพื่อเช็คสิทธิ์แบบละเอียด (Permission) ] ===
        public List<UserPermission> Permissions { get; set; } = new List<UserPermission>();
        #endregion

        // =========================================================================
        // 🔐 สิทธิ์ใหม่ (ต.ค. 2026): Level 1 = Admin ทำได้ทุกอย่าง
        //    Level 2 / 3 ไม่มีสิทธิ์อัตโนมัติ ได้เฉพาะที่ติ๊กใน Nexus.Permissions (VIEW / ADD / EDIT / DEL / APPROVE)
        //    ไม่มีสิทธิ์ = ไม่แสดงเมนู / ปุ่ม / แก้ไขไม่ได้
        // =========================================================================
        // station account (เครื่องหน้างาน, PLAN-1207 S) = Nexus.Users.Department 'STATION': หน้างาน only, every other right off
        //   (the Users insert trigger still adds Store VIEW rows - ignored here, never scripted away)
        public const string StationDept = "STATION";
        public bool IsStation => string.Equals((Department ?? "").Trim(), StationDept, StringComparison.OrdinalIgnoreCase);

        private bool P(string sysId, Func<UserPermission, bool> check)
        {
            if (IsStation || Nexus.Core.Edition.IsOff(sysId)) return false;
            if (UserLevel == 1) return true;
            return !string.IsNullOrEmpty(sysId) &&
                   Permissions.Any(p => string.Equals(p.SystemId, sysId, StringComparison.OrdinalIgnoreCase) && check(p));
        }

        // 📊 Dashboard: VIEW
        public bool CanViewDashboard => P("DASHBOARD", p => p.CanView);

        // CIMS > Stock Intelligence (SystemID STOCK_INTEL: VIEW) - the page also opens with the DASHBOARD right
        public bool CanViewStockIntel => P("STOCK_INTEL", p => p.CanView);

        // 📷 Multi-Scanner (SystemID MultiScanner)
        //    VIEW = ใช้หน้าสแกนได้ทุกปุ่ม: สแกนเข้า / ออก / คืน / เศษ / TEST MODE / HISTORY / DEDUCTED / NOT DEDUCTED (ยกเว้นลบ)
        //    EDIT = เลือกคลังที่สแกน (STOCK) + DISPLAY (ค่าที่แสดงต่อคลัง ของผู้ใช้คนนั้น)
        //    DEL  = ADJUST SCAN (แก้จำนวน / ลบรายการสแกน) + ลบรายการ NOT DEDUCTED
        public bool CanViewScannerMenu => P("MultiScanner", p => p.CanView);
        public bool CanViewScanIn => CanViewScannerMenu;
        public bool CanViewScanOut => CanViewScannerMenu;
        public bool CanScanReturn => CanViewScannerMenu;
        public bool CanEditScanner => CanViewScannerMenu && P("MultiScanner", p => p.CanEdit);
        public bool CanDeleteScan => CanViewScannerMenu && P("MultiScanner", p => p.CanDelete);
        // NOT DEDUCTED ช่อง ACTION: APPROVE (รับเข้า) / ลงทะเบียนสินค้า (PRODUCT CONTROL) / ลบ = APPROVE ของ Multi-Scanner
        public bool CanApproveScan => CanViewScannerMenu && P("MultiScanner", p => p.CanApprove);

        // 🏷️ Inventory Registration (ProductControl): VIEW = เมนู + ดู + Export QR / ADD = ลงทะเบียน + IMPORT
        //    EDIT = แก้ไข + SHOW/HIDE + รูปภาพ / DEL = ลบสินค้า
        public bool CanViewProductControl => P("ProductControl", p => p.CanView);
        public bool CanAddProduct => CanViewProductControl && P("ProductControl", p => p.CanAdd);
        public bool CanEditProduct => CanViewProductControl && P("ProductControl", p => p.CanEdit);
        public bool CanDeleteProduct => CanViewProductControl && P("ProductControl", p => p.CanDelete);

        // 🗂 MASTER DATA › Customer / Supplier Information (SystemID MasterData)
        //    VIEW = ดู · ADD = เพิ่ม · EDIT = แก้ไข / ACTIVE-INACTIVE · DEL = ลบ (เฉพาะรหัสที่ยังไม่มีสินค้าใช้)
        // Machine / Mold and Zone & Workstation have their own key; MasterData still grants them (existing users keep working)
        private bool Md(string id, Func<UserPermission, bool> f) => P(id, p => p.CanView) && P(id, f);
        public bool CanViewEquipment => CanViewMasterData || P("MD_EQUIPMENT", p => p.CanView);
        public bool CanAddEquipment => CanAddMasterData || Md("MD_EQUIPMENT", p => p.CanAdd);
        public bool CanEditEquipment => CanEditMasterData || Md("MD_EQUIPMENT", p => p.CanEdit);
        public bool CanDeleteEquipment => CanDeleteMasterData || Md("MD_EQUIPMENT", p => p.CanDelete);
        public bool CanViewZone => CanViewMasterData || P("MD_ZONE", p => p.CanView);
        public bool CanAddZone => CanAddMasterData || Md("MD_ZONE", p => p.CanAdd);
        public bool CanEditZone => CanEditMasterData || Md("MD_ZONE", p => p.CanEdit);
        public bool CanDeleteZone => CanDeleteMasterData || Md("MD_ZONE", p => p.CanDelete);
        public bool CanViewMasterData => P("MasterData", p => p.CanView);
        public bool CanAddMasterData => CanViewMasterData && P("MasterData", p => p.CanAdd);
        public bool CanEditMasterData => CanViewMasterData && P("MasterData", p => p.CanEdit);
        public bool CanDeleteMasterData => CanViewMasterData && P("MasterData", p => p.CanDelete);

        // 🏭 EDP PLANNING (schema EDP · ระบบวางแผนผลิต EDP)
        //    EdpSubmission  : VIEW = หน้า Plan Submission · EDIT = MARK SUCCESS / แก้ไขการ์ด / ลากสลับ / ปิดกะ
        //    EdpPlanning    : VIEW = หน้า EDP Planning + Export · EDIT = Operator / Remark / Done
        //    EdpPlanSetting : VIEW = หน้า Plan Setting · ADD = บันทึกแผน / แม่แบบ · EDIT = ใช้แม่แบบ / คัดลอกแผน · DEL = ล้างแผน / ลบแม่แบบ
        //    EdpGraph       : VIEW = กราฟผลผลิต
        public bool CanViewEdpSubmit => P("EdpSubmission", p => p.CanView);
        public bool CanEditEdpSubmit => CanViewEdpSubmit && P("EdpSubmission", p => p.CanEdit);
        public bool CanViewEdpPlanning => P("EdpPlanning", p => p.CanView);
        public bool CanEditEdpPlanning => CanViewEdpPlanning && P("EdpPlanning", p => p.CanEdit);
        public bool CanViewEdpSetting => P("EdpPlanSetting", p => p.CanView);
        public bool CanAddEdpSetting => CanViewEdpSetting && P("EdpPlanSetting", p => p.CanAdd);
        public bool CanEditEdpSetting => CanViewEdpSetting && P("EdpPlanSetting", p => p.CanEdit);
        public bool CanDeleteEdpSetting => CanViewEdpSetting && P("EdpPlanSetting", p => p.CanDelete);
        public bool CanViewEdpGraph => P("EdpGraph", p => p.CanView);
        public bool CanViewEdpAny => CanViewEdpSubmit || CanViewEdpPlanning || CanViewEdpSetting || CanViewEdpGraph;

        // 📈 PRODUCTION PLAN (schema ProductionPlan · Capacity Planning)
        //    PpDashboard : VIEW = หน้า Dashboard (ทุกเครื่อง · Condition M/C · กราฟ)
        //    PpCapacity  : VIEW = หน้า Capacity (รายเครื่อง) · EDIT = บันทึก M/C Actual (Working hour / Stroke / Man)
        //    PpSetup     : MASTER DATA › Production Plan (STD) · VIEW = ดู · ADD = เพิ่มเครื่อง / Product · EDIT = แก้ STD / Plan SPH / Product · DEL = ลบ
        public bool CanViewPpDashboard => P("PpDashboard", p => p.CanView);
        public bool CanViewPpCapacity => P("PpCapacity", p => p.CanView);
        public bool CanEditPpCapacity => CanViewPpCapacity && P("PpCapacity", p => p.CanEdit);
        public bool CanViewPpSetup => P("PpSetup", p => p.CanView);
        public bool CanAddPpSetup => CanViewPpSetup && P("PpSetup", p => p.CanAdd);
        public bool CanEditPpSetup => CanViewPpSetup && P("PpSetup", p => p.CanEdit);
        public bool CanDeletePpSetup => CanViewPpSetup && P("PpSetup", p => p.CanDelete);
        // PP_ORDER : PRODUCTION PLAN › Production Order · VIEW = open · ADD = new order · EDIT = edit / RELEASE / CANCEL (no delete: orders are cancelled)
        public bool CanViewPpOrder => P("PP_ORDER", p => p.CanView);
        public bool CanAddPpOrder => CanViewPpOrder && P("PP_ORDER", p => p.CanAdd);
        public bool CanEditPpOrder => CanViewPpOrder && P("PP_ORDER", p => p.CanEdit);
        public bool CanViewPpAny => CanViewPpDashboard || CanViewPpCapacity || CanViewPpSetup || CanViewPpOrder;

        // WORK ORDER FOLLOW (schema PC) - PC_WOF : VIEW = open + read · ADD = create sheet · APPROVE = sign as APPROVE (editing = sheet owner / editors / Level 1)
        public bool CanViewPcWof => P("PC_WOF", p => p.CanView);
        public bool CanAddPcWof => CanViewPcWof && P("PC_WOF", p => p.CanAdd);
        public bool CanApprovePcWof => CanViewPcWof && P("PC_WOF", p => p.CanApprove);
        // PC › MIFC (schema Mifc, script 106) - PC_MIFC : VIEW = charts / tools / guide · ADD = new chart · EDIT = edit / save chart, manage tools · DEL = delete chart / tool
        public bool CanViewMifc => P("PC_MIFC", p => p.CanView);
        public bool CanAddMifc => CanViewMifc && P("PC_MIFC", p => p.CanAdd);
        public bool CanEditMifc => CanViewMifc && P("PC_MIFC", p => p.CanEdit);
        public bool CanDeleteMifc => CanViewMifc && P("PC_MIFC", p => p.CanDelete);
        // PC › TP-MAN ROUTE (schema PC, script 200) - PC_TPROUTE : VIEW = list · ADD = new route · EDIT = save route / stops · DEL = delete route
        public bool CanViewTpRoute => P("PC_TPROUTE", p => p.CanView);
        public bool CanAddTpRoute => CanViewTpRoute && P("PC_TPROUTE", p => p.CanAdd);
        public bool CanEditTpRoute => CanViewTpRoute && P("PC_TPROUTE", p => p.CanEdit);
        public bool CanDeleteTpRoute => CanViewTpRoute && P("PC_TPROUTE", p => p.CanDelete);

        // DELIVERY & LOGISTICS › DELIVERY SCHEDULE (schema LG) - LG_DELIVERY : VIEW = open / export · ADD = import
        public bool CanViewLgDelivery => P("LG_DELIVERY", p => p.CanView);
        public bool CanAddLgDelivery => CanViewLgDelivery && P("LG_DELIVERY", p => p.CanAdd);

        // CIMS › PALLET CONTROL (schema Pallet, script 156) - PalletControl : VIEW = open / dashboard / list · EDIT = add / import / SYNC
        public bool CanViewPallet => P("PalletControl", p => p.CanView);
        public bool CanEditPallet => CanViewPallet && P("PalletControl", p => p.CanEdit);
        // CIMS › Check Pallet (Multi-Scanner) - PalletScan : VIEW = CHECK PALLET button + scan IN / OUT / REPAIR + scan history (also needs MultiScanner VIEW)
        public bool CanPalletScan => CanViewScannerMenu && P("PalletScan", p => p.CanView);
        // CIMS › Ready Out (Multi-Scanner) - ReadyOut : VIEW = READY OUT button (send STORE-OUTS "พร้อมใช้งาน" on to a stock; target stock TBD by นนท์)
        public bool CanReadyOut => CanViewScannerMenu && P("ReadyOut", p => p.CanView);

        // MANUFACTURING › KANBAN CONTROL (schema Kanban, script 72) - MFG_KANBAN
        //   VIEW = dashboard + pages · ADD = set kanban / add scan / receive / order · EDIT = edit kanban / set flow / target + auto · DEL = delete kanban / scan / order / return
        public bool CanViewKanban => P("MFG_KANBAN", p => p.CanView);
        public bool CanAddKanban => CanViewKanban && P("MFG_KANBAN", p => p.CanAdd);
        public bool CanEditKanban => CanViewKanban && P("MFG_KANBAN", p => p.CanEdit);
        public bool CanDeleteKanban => CanViewKanban && P("MFG_KANBAN", p => p.CanDelete);
        // KANBAN › WORKSTATION (หน้างาน, script 105) - MFG_WORKSTATION : VIEW = open · ADD = start / update FG NG / break / repair / changeover
        public bool CanViewWorkstation => IsStation || P("MFG_WORKSTATION", p => p.CanView);
        public bool CanUseWorkstation => IsStation || (CanViewWorkstation && P("MFG_WORKSTATION", p => p.CanAdd));
        // PRODUCTION › สั่งผลิต (script 120) - MFG_KANBAN_ASSIGN : ADD = send a waiting Kanban card from the buffer to the next point
        public bool CanAssignKanban => P("MFG_KANBAN_ASSIGN", p => p.CanAdd);
        // PRODUCTION DASHBOARD (read-only) - MFG_DASHBOARD : VIEW = open · old MFG_KANBAN viewers keep it (old flag OR new key)
        public bool CanViewMfgDashboard => CanViewKanban || CanAssignKanban || P("MFG_DASHBOARD", p => p.CanView);
        // MFG_KANBAN_ASSIGN DEL = RECALL (เรียกกลับ) a dispatched card · old ASSIGN (ADD) users keep it (old flag OR new key)
        public bool CanRecallKanban => CanAssignKanban || P("MFG_KANBAN_ASSIGN", p => p.CanDelete);
        // KANBAN BOARD - MFG_KANBAN_BOARD : VIEW = open the board · old MFG_KANBAN viewers + หัวหน้า Control (ASSIGN, dispatches from the board) keep it
        public bool CanViewKanbanBoard => CanViewKanban || CanAssignKanban || P("MFG_KANBAN_BOARD", p => p.CanView);
        // สะสมยอด / รับยอด - MFG_KANBAN_ACC : VIEW = open · ADD = manual ADD + รับยอด · DEL = CLEAR + delete a scan row + คืนยอด
        //   old: MFG_KANBAN ADD keeps ADD + CLEAR, MFG_KANBAN DEL keeps delete scan / คืนยอด
        public bool CanViewKanbanAcc => CanViewKanban || P("MFG_KANBAN_ACC", p => p.CanView);
        public bool CanAddKanbanAcc => CanAddKanban || (CanViewKanbanAcc && P("MFG_KANBAN_ACC", p => p.CanAdd));
        public bool CanClearKanbanAcc => CanAddKanban || (CanViewKanbanAcc && P("MFG_KANBAN_ACC", p => p.CanDelete));
        public bool CanDeleteKanbanAcc => CanDeleteKanban || (CanViewKanbanAcc && P("MFG_KANBAN_ACC", p => p.CanDelete));
        // PRODUCTION PLANNING SYSTEM - MFG_PLANNING : VIEW = Gantt dashboard + Plan Status · ADD / EDIT / DEL = Work Order + Machine Downtime + Plan Status edit
        //   these pages were open to everyone before: anyone with an MFG right except หน้างาน-only keeps VIEW (station accounts stay station-only);
        //   หัวหน้า Control (ASSIGN) keeps ADD / EDIT / DEL
        public bool CanViewMfgPlanning => CanViewMfgDashboard || P("MFG_PLANNING", p => p.CanView);
        public bool CanAddMfgPlanning => CanViewMfgPlanning && (CanAssignKanban || P("MFG_PLANNING", p => p.CanAdd));
        public bool CanEditMfgPlanning => CanViewMfgPlanning && (CanAssignKanban || P("MFG_PLANNING", p => p.CanEdit));
        public bool CanDeleteMfgPlanning => CanViewMfgPlanning && (CanAssignKanban || P("MFG_PLANNING", p => p.CanDelete));
        // สร้างเครื่องหน้างาน (STATION ACCOUNTS, PLAN-1207 S) - MFG_STATION : VIEW = open · ADD = create · EDIT = name / password / point / lock · DEL = lock + unlink
        //   fallback (old flag OR new key): master admin + whoever manages workstation points today (Zone & Workstation EDIT = STATION LOGIN)
        private bool StationOld => !IsStation && (IsMasterAdmin || CanEditZone);
        public bool CanViewStationAcc => StationOld || P("MFG_STATION", p => p.CanView);
        public bool CanAddStationAcc => StationOld || (CanViewStationAcc && P("MFG_STATION", p => p.CanAdd));
        public bool CanEditStationAcc => StationOld || (CanViewStationAcc && P("MFG_STATION", p => p.CanEdit));
        public bool CanDeleteStationAcc => StationOld || (CanViewStationAcc && P("MFG_STATION", p => p.CanDelete));
        // PROBLEM CHECK LIST (Kanban.ProblemReasons, PLAN-1207 P) - MFG_PROBLEMS : VIEW = open · ADD / EDIT · DEL = deactivate (delete only when never used) · master admin = all
        private bool ProblemsOld => !IsStation && IsMasterAdmin;
        public bool CanViewProblems => ProblemsOld || P("MFG_PROBLEMS", p => p.CanView);
        public bool CanAddProblems => ProblemsOld || (CanViewProblems && P("MFG_PROBLEMS", p => p.CanAdd));
        public bool CanEditProblems => ProblemsOld || (CanViewProblems && P("MFG_PROBLEMS", p => p.CanEdit));
        public bool CanDeleteProblems => ProblemsOld || (CanViewProblems && P("MFG_PROBLEMS", p => p.CanDelete));

        // NPI (schema NPI, PLAN-npi) - NpiProject VIEW/ADD/EDIT · NpiApprove VIEW · NpiAdmin VIEW
        public bool CanViewNpi => P("NpiProject", p => p.CanView);
        public bool CanAddNpi => CanViewNpi && P("NpiProject", p => p.CanAdd);
        public bool CanEditNpi => CanViewNpi && P("NpiProject", p => p.CanEdit);
        public bool CanDeleteNpi => CanViewNpi && P("NpiProject", p => p.CanDelete);
        public bool CanApproveNpi => P("NpiApprove", p => p.CanView);
        public bool CanAdminNpi => P("NpiAdmin", p => p.CanView);

        // 🧪 CHEMICAL CONTROL (schema ChemControl · ควบคุมคุณภาพน้ำยาเคมี)
        //    ChemRecord : VIEW = Dashboard / แผนภูมิควบคุม / Export · ADD = บันทึกผลการตรวจวัด + บันทึกการแก้ไข + ส่งอนุมัติ
        //                 EDIT = แก้ / ลบผลการตรวจวัดของผู้อื่น + แก้ / ลบบันทึกการแก้ไข
        //    ChemSetup  : VIEW = ดูพารามิเตอร์ควบคุม · ADD = เพิ่มรายการตรวจวัดใหม่ · EDIT = แก้ค่ามาตรฐาน / ขีดจำกัด / เวลา · DEL = ลบ
        //    ลงลายเซ็น = ตาม FLOW (User Management › SETUP › SIGN FLOW › CHEMICAL CONTROL)
        public bool CanViewChemRecord => P("ChemRecord", p => p.CanView);
        public bool CanAddChemRecord => CanViewChemRecord && P("ChemRecord", p => p.CanAdd);
        public bool CanEditChemRecord => CanViewChemRecord && P("ChemRecord", p => p.CanEdit);
        public bool CanViewChemSetup => P("ChemSetup", p => p.CanView);
        public bool CanAddChemSetup => CanViewChemSetup && P("ChemSetup", p => p.CanAdd);
        public bool CanEditChemSetup => CanViewChemSetup && P("ChemSetup", p => p.CanEdit);
        public bool CanDeleteChemSetup => CanViewChemSetup && P("ChemSetup", p => p.CanDelete);

        // ⚙️ OEE (Overall Equipment Effectiveness · data mirrored from G'TEK FiSMaC into CHR-Nexus OEE.*)
        public bool CanViewOee => P("OeeView", p => p.CanView);


        // 📍 LAYOUT SETUP (ตำแหน่งจัดเก็บ) อยู่ที่ User Management › SETUP = Admin Level 1 (P() ให้ Level 1 ผ่านเสมอ · ไม่มีแถวสิทธิ์แยก)
        public bool CanViewLayout => P("LayoutSetup", p => p.CanView);
        public bool CanAddLayout => CanViewLayout && P("LayoutSetup", p => p.CanAdd);
        public bool CanEditLayout => CanViewLayout && P("LayoutSetup", p => p.CanEdit);
        public bool CanDeleteLayout => CanViewLayout && P("LayoutSetup", p => p.CanDelete);

        // 📦 Pick List: VIEW
        public bool CanViewPackingCard => P("PackingCard", p => p.CanView);

        // 🧾 PR: VIEW = เมนู + รายการ + APPROVED LIST / ADD = SUBMIT PR
        //    EDIT = EDIT ใน APPROVED LIST + PR SETTINGS / DEL = DEL ใน APPROVED LIST / APPROVE = APPROVE + REJECT + EXPORT
        public bool CanViewPR => P("PR", p => p.CanView);
        public bool CanSubmitPR => CanViewPR && P("PR", p => p.CanAdd);
        public bool CanEditPR => CanViewPR && P("PR", p => p.CanEdit);
        public bool CanDeletePR => CanViewPR && P("PR", p => p.CanDelete);
        public bool CanApprovePR => CanViewPR && P("PR", p => p.CanApprove);
        // ⚙ PR SETTINGS (คลังที่เก็บ PR + Export Path) อยู่หน้า User Management - Admin (Level 1) เท่านั้น
        public bool CanManagePrSettings => UserLevel == 1;

        // 📐 Max-Min Calculator: VIEW / EDIT (แก้ไข / Import / คำนวณ / สูตร)
        public bool CanViewMaxMinCalc => P("MAXMINCALC", p => p.CanView);
        public bool CanEditMaxMinCalc => CanViewMaxMinCalc && P("MAXMINCALC", p => p.CanEdit);

        // 📊 Forecast / Order / Delivery: VIEW = เมนู + ดู + Export / ADD = Import
        public bool CanViewForecastOrder => P("ForecastOrder", p => p.CanView);
        public bool CanImportForecastOrder => CanViewForecastOrder && P("ForecastOrder", p => p.CanAdd);

        // 🕘 Activity Log: VIEW
        public bool CanViewActivityLog => P("ACTIVITYLOG", p => p.CanView);

        // 👥 User Management: Level 1 / Master admin = ทำได้ทุกอย่าง / คนอื่นตามสิทธิ์ UserManagement
        //    VIEW = เปิดหน้า, ADD = เพิ่ม, EDIT = แก้ไข, DEL = ลบ, APPROVE = กำหนดสิทธิ์
        private bool UserMgmt(Func<UserPermission, bool> check) => (IsMasterAdmin && !IsStation) || P("UserManagement", check);
        public bool CanViewUserMgmt => UserMgmt(p => p.CanView);
        public bool CanAddUser => CanViewUserMgmt && UserMgmt(p => p.CanAdd);
        public bool CanEditUser => CanViewUserMgmt && UserMgmt(p => p.CanEdit);
        public bool CanDeleteUser => CanViewUserMgmt && UserMgmt(p => p.CanDelete);
        public bool CanSetPermissions => CanViewUserMgmt && UserMgmt(p => p.CanApprove);

        // =========================================================================
        // 🏬 หน้า Store (Max-Min) (SystemID StoreMaxMin)
        //   VIEW = เมนู + เข้าดูคลัง / EDIT = แก้รูปแบบบาร์โค้ด + ตั้งค่าคลัง
        //   ADD  = เพิ่มรูปแบบบาร์โค้ด + เพิ่มคลัง / DEL = ลบคลัง
        // ภายในแต่ละคลัง (SystemID = รหัสคลัง รวมคลังหลัก)
        //   VIEW = เห็นคลัง (ดูอย่างเดียว พิมพ์ REMARK ได้) / EDIT = แก้ MAX / MIN / QTY / STOCK(BOX) / STOCK(PCS)
        //   ADD  = IMPORT EXCEL
        // =========================================================================
        public bool CanViewStore => P("StoreMaxMin", p => p.CanView);
        public bool CanAddStore => CanViewStore && P("StoreMaxMin", p => p.CanAdd);
        public bool CanEditStore => CanViewStore && P("StoreMaxMin", p => p.CanEdit);
        public bool CanDeleteStore => CanViewStore && P("StoreMaxMin", p => p.CanDelete);

        // ปุ่ม BARCODE FORMATS เห็นเมื่อแก้ไขหรือเพิ่มได้
        public bool CanManageFormats => CanEditStore || CanAddStore;
        public bool CanCreateStock => CanAddStore;

        public bool CanViewStock(StockModel s) => s != null && P(s.PermSysId, p => p.CanView);
        // แก้ตัวเลขในตารางของคลัง (MAX / MIN / QTY / STOCK BOX / STOCK PCS)
        public bool CanEditStock(StockModel s) => s != null && CanViewStock(s) && P(s.PermSysId, p => p.CanEdit);
        // stock quantity (QTY / STOCK BOX / STOCK PCS) = EDIT + APPROVE of that stock · EDIT alone = MAX / MIN only
        public bool CanEditStockQty(StockModel s) => CanEditStock(s) && P(s.PermSysId, p => p.CanApprove);
        // ลบคลัง (คลังหลักลบไม่ได้)
        public bool CanDeleteStock(StockModel s) => s != null && !s.IsMain && CanDeleteStore;
        // DEL ของคลัง (ติ๊ก DEL ที่สิทธิ์คลังนั้น) = ลบสินค้าในคลังนั้นจากหน้า Product Control ได้
        public bool CanDeleteInStock(StockModel s) => s != null && CanViewStock(s) && P(s.PermSysId, p => p.CanDelete);
        // Product Control: ติ๊กสินค้าใหม่เข้าคลังได้ = คลังที่มีสิทธิ์ VIEW (สิทธิ์ ADD ของหน้า Product Control ตรวจแยกที่ CanAddProduct)
        public bool CanAddInStock(StockModel s) => s != null && CanViewStock(s);
        public bool CanImportStock(StockModel s) => s != null && s.InExcel && CanViewStock(s) && P(s.PermSysId, p => p.CanAdd && p.CanApprove);   // import writes stock quantity = APPROVE too
        // 🧲 ปุ่ม MANAGE STOCK (คลังที่นับ Coil / ประเภท Material): EDIT + APPROVE ของคลังนั้น (สิทธิ์ซ้อนอีกชั้นจาก EDIT)
        //    เพิ่ม Master Coil / Number Coil · แก้ไข · โอนย้าย · ปรับปรุงยอด · ประวัติ
        public bool CanManageCoils(StockModel s) => s != null && s.CountCoil && !s.IsLiveView && CanEditStock(s) && P(s.PermSysId, p => p.CanApprove);

        // แก้รหัสคลังแล้ว ชื่อสิทธิ์ในฐานข้อมูลเปลี่ยนตาม -> เปลี่ยนในข้อมูลผู้ใช้ที่ Login อยู่ด้วย ไม่ต้อง Login ใหม่
        public void RenameStockPermission(string oldSysId, string newSysId)
        {
            if (string.IsNullOrEmpty(oldSysId) || oldSysId == newSysId) return;
            foreach (var p in Permissions.Where(p => string.Equals(p.SystemId, oldSysId, StringComparison.OrdinalIgnoreCase))) p.SystemId = newSysId;
        }

        // หลังสร้างคลังใหม่ ให้สิทธิ์ของผู้ใช้ที่ Login อยู่ตรงกับที่ฐานข้อมูลให้ทันที (Nexus.sp_Stock_GrantViewAll: ทุกคนได้ VIEW อย่างเดียว)
        public void GrantViewInSession(StockModel s)
        {
            if (s == null || Permissions.Any(p => string.Equals(p.SystemId, s.PermSysId, StringComparison.OrdinalIgnoreCase))) return;
            Permissions.Add(new UserPermission { SystemId = s.PermSysId, CanView = true });
        }
    }

}
