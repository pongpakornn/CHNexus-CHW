using Nexus.Core;
using Microsoft.Data.SqlClient;
using System;

namespace Nexus.Helpers
{
    // ตรวจว่าฐานข้อมูลรัน Script อัพเดทแล้วหรือยัง (เช็กครั้งเดียวต่อการเปิดโปรแกรม)
    // ยังไม่รัน -> โปรแกรมเวอร์ชันใหม่ยังเปิดใช้กับฐานเดิมได้ (ฟีเจอร์ใหม่ปิดไว้ก่อน) แทนที่จะ Error ทั้งโปรแกรม
    public static class DbSchema
    {
        private static bool? _allowDecimal;
        private static bool? _liveSource;
        private static bool? _countCoil;
        private static bool? _columnOrder;
        private static bool? _coilRegister;

        // Update_20261015.sql: Nexus.UserScanStocks (คลังสแกนที่ Admin กำหนดให้แต่ละ UserID) / Nexus.AdminContacts (ผู้ติดต่อ Admin)
        private static bool? _userScanStocks, _adminContacts;
        public static bool HasUserScanStocks => _userScanStocks ?? (_userScanStocks = TableExists("Nexus.UserScanStocks")) ?? false;
        public static bool HasAdminContacts => _adminContacts ?? (_adminContacts = TableExists("Nexus.AdminContacts")) ?? false;

        // database/nexus/03_Add_Support.sql: แชทแจ้ง Admin (Nexus.SupportThreads + Nexus.SupportMessages)
        private static bool? _support;
        public static bool HasSupport => _support ?? (_support = TableExists("Nexus.SupportMessages") == true && MsgEditExists()) ?? false;

        // database/nexus/04_Add_Chat.sql: แชทระหว่างผู้ใช้ (Nexus.ChatMessages)
        private static bool? _chat;
        public static bool HasChat => _chat ?? (_chat = TableExists("Nexus.ChatMessages") == true && MsgEditExists()) ?? false;

        // database/nexus/05_Chat_EditDelete.sql + 06_Chat_Attach_React.sql: แก้ไข / ลบ / แนบไฟล์ / อีโมจิ (ต้องมีก่อนเปิดแชท / แจ้ง Admin)
        private static bool MsgEditExists()
        {
            try
            {
                using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.ChatMessages', 'EditedAt') IS NOT NULL AND COL_LENGTH('Nexus.SupportMessages', 'EditedAt') IS NOT NULL AND COL_LENGTH('Nexus.ChatMessages', 'AttachName') IS NOT NULL AND COL_LENGTH('Nexus.SupportMessages', 'AttachName') IS NOT NULL AND OBJECT_ID('Nexus.ChatReactions', 'U') IS NOT NULL THEN 1 ELSE 0 END", conn))
                {
                    conn.Open();
                    return Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                }
            }
            catch { return false; }
        }

        // Update_20261016.sql: Nexus.UserScanStocks.ShowDeduct (ปุ่ม DEDUCTED / NOT DEDUCTED ตาม UserID + คลัง)
        private static bool? _scanDeduct;
        public static bool HasScanDeduct
        {
            get
            {
                if (_scanDeduct.HasValue) return _scanDeduct.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.UserScanStocks', 'ShowDeduct') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _scanDeduct = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _scanDeduct.Value;
            }
        }

        // Update_20261016b.sql: Nexus.DeductMisses.Status (PENDING = ยังไม่รับเข้า รอ APPROVE / RECEIVED / APPROVED / REGISTERED)
        private static bool? _missStatus;
        public static bool HasMissStatus
        {
            get
            {
                if (_missStatus.HasValue) return _missStatus.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.DeductMisses', 'Status') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _missStatus = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _missStatus.Value;
            }
        }

        // Update_20261016c.sql: Nexus.Parts.PartB + Nexus.Stocks.ShowColPartB (PART B) / Nexus.ProductControlSettings (ตารางหน้า Inventory Registration + QR ต่อคลัง)
        private static bool? _partB, _pcSettings;
        public static bool HasPartB
        {
            get
            {
                if (_partB.HasValue) return _partB.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.Parts', 'PartB') IS NOT NULL AND COL_LENGTH('Nexus.Stocks', 'ShowColPartB') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _partB = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _partB.Value;
            }
        }
        // Update_20261017.sql: PR ตามคลัง (Nexus.PRHeaders.StockID / PRDetails.PartID / Stocks.PRExportPath)
        private static bool? _prStock;
        public static bool HasPrStock
        {
            get
            {
                if (_prStock.HasValue) return _prStock.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.PRHeaders', 'StockID') IS NOT NULL AND COL_LENGTH('Nexus.PRDetails', 'PartID') IS NOT NULL AND COL_LENGTH('Nexus.Stocks', 'PRExportPath') IS NOT NULL AND COL_LENGTH('Nexus.Stocks', 'PRExcelMap') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _prStock = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _prStock.Value;
            }
        }

        public static bool HasProductControlSettings => _pcSettings ?? (_pcSettings = TableExists("Nexus.ProductControlSettings")) ?? false;

        // Update_20261017b.sql: Nexus.ProductControlSettings.QrFields / QrLabel (QR รูปแบบที่ 1 ข้อความใต้ QR / รูปแบบที่ 2 สิ่งที่อยู่ใน QR)
        private static bool? _qrFields;
        public static bool HasQrFields
        {
            get
            {
                if (_qrFields.HasValue) return _qrFields.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.ProductControlSettings', 'QrFields') IS NOT NULL AND COL_LENGTH('Nexus.ProductControlSettings', 'QrLabel') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _qrFields = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _qrFields.Value;
            }
        }

        // database/nexus/16_Qr_Separator.sql: Nexus.ProductControlSettings.QrSep (ตัวคั่นช่องใน QR ระบบ ตั้งเองต่อคลัง)
        private static bool? _qrSep;
        public static bool HasQrSep
        {
            get
            {
                if (_qrSep.HasValue) return _qrSep.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.ProductControlSettings', 'QrSep') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _qrSep = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _qrSep.Value;
            }
        }

        // Update_20261020b.sql: EMPLOYEE ID / DEPARTMENT ที่หน้า Multi-Scanner (Nexus.UserScanStocks.AskEmployee / AskDepartment +
        //   Nexus.ScanTransactions.EmployeeID / Department) · Nexus.ScanDepartments (Dropdown แผนก) · Nexus.ScanRpaLayouts (EXPORT RPA)
        private static bool? _scanWho, _scanDepartments, _scanRpa;
        // database/nexus/07_Coil_Remark.sql: Nexus.Coils.Remark (หมายเหตุของ Coil ลูก)
        private static bool? _coilRemark;
        public static bool HasCoilRemark => _coilRemark ?? (_coilRemark = ColumnIn("Nexus.Coils", "Remark")) ?? false;
        // database/nexus/09_ProductControl_FormFields.sql: ช่องกรอกลงทะเบียนตามคลัง + น้ำหนักสินค้า (Nexus.Parts.WeightKG)
        private static bool? _formFields, _partWeight;
        public static bool HasFormFields => _formFields ?? (_formFields = ColumnIn("Nexus.ProductControlSettings", "FormFields")) ?? false;
        public static bool HasPartWeight => _partWeight ?? (_partWeight = ColumnIn("Nexus.Parts", "WeightKG")) ?? false;
        // database/nexus/147_Panta_Picklist.sql: Nexus.ProductControlSettings.PantaQrFields / PantaQrSep (PICKLIST PANTA card QR layout)
        private static bool? _pantaQr;
        public static bool HasPantaQr => _pantaQr ?? (_pantaQr = ColumnIn("Nexus.ProductControlSettings", "PantaQrFields")) ?? false;
        // database/nexus/148_Panta_MasterCoil.sql: Nexus.Coils.LabelName (Penta MAT_SPEC + DESCRIPTION, filled by IMPORT PENTA STOCK)
        private static bool? _coilLabel;
        public static bool HasCoilLabel => _coilLabel ?? (_coilLabel = ColumnIn("Nexus.Coils", "LabelName")) ?? false;
        // database/nexus/78_Customers_Thai_From_ERP.sql: Master.Customers.CustomerNameThai
        private static bool? _customerThai;
        public static bool HasCustomerThai => _customerThai ?? (_customerThai = ColumnIn("Master.Customers", "CustomerNameThai")) ?? false;
        // database/nexus/77_Steel_Form.sql: Nexus.Parts.SteelForm (M = COIL · S = SLIT · C = SHEET)
        private static bool? _steelForm;
        public static bool HasSteelForm => _steelForm ?? (_steelForm = ColumnIn("Nexus.Parts", "SteelForm")) ?? false;
        public static bool HasScanWho => _scanWho ?? (_scanWho = ColumnIn("Nexus.ScanTransactions", "EmployeeID")) ?? false;
        public static bool HasScanDepartments => _scanDepartments ?? (_scanDepartments = TableExists("Nexus.ScanDepartments")) ?? false;
        // database/nexus/43_User_Org_Options.sql: ตัวเลือก POSITION / ฝ่าย / แผนก / หน่วยงาน ของฟอร์มผู้ใช้
        private static bool _userOrg;
        public static bool HasUserOrg => _userOrg || (_userOrg = TableExists("Nexus.UserOrgOptions") == true);
        public static bool HasScanRpa => _scanRpa ?? (_scanRpa = TableExists("Nexus.ScanRpaLayouts")) ?? false;
        // database/nexus/17_Scan_Qr_Suffix.sql: ต่อท้าย QR ตอนสแกนรับเข้า (DATE / REF / RUNNING ต่อ UserID + คลัง) + เลขรันนิ่งรายวันของคลัง
        private static bool? _scanQrSuffix;
        public static bool HasScanQrSuffix => _scanQrSuffix ?? (_scanQrSuffix = ColumnIn("Nexus.UserScanStocks", "QrRunStart") is bool c && TableExists("Nexus.ScanQrRunning") is bool t ? c && t : (bool?)null) ?? false;

        // database/nexus/18_Coil_Manage.sql: ประวัติ MANAGE STOCK ของคลัง Coil (ยังไม่รัน = ถามใหม่ทุกครั้ง รันแล้วใช้ได้ทันทีไม่ต้อง Restart)
        private static bool _coilManage;
        public static bool HasCoilManageLog => _coilManage || (_coilManage = TableExists("Nexus.CoilManageLog") ?? false);

        // database/nexus/19_Min_Report.sql: 📋 MIN REPORT (ค้างที่ MIN นานเกินกำหนด -> แจ้งเตือน + รายงานสาเหตุ)
        private static bool _minReport;
        public static bool HasMinReport => _minReport || (_minReport = TableExists("Nexus.MinReports") == true && TableExists("Nexus.MinWatch") == true && TableExists("Nexus.MinReportSettings") == true);

        // 📈 MIN TRACKING (47_Min_Tracking.sql): Nexus.MinWatchDays (ยอดรายวันช่วงใต้ MIN) · MinWatch.ResolvedQty
        private static bool _minTrack;
        public static bool HasMinTracking => _minTrack || (_minTrack = HasMinReport && TableExists("Nexus.MinWatchDays") == true && ColumnIn("Nexus.MinWatch", "ResolvedQty") == true);

        // 🔁 MIN REPORT เวลาที่ยอดเปลี่ยนล่าสุด (49_Min_Last_Move.sql): Nexus.MinWatch.LastMoveAt
        private static bool _minMove;
        public static bool HasMinMove => _minMove || (_minMove = HasMinTracking && ColumnIn("Nexus.MinWatch", "LastMoveAt") == true);

        // ✍ MIN REPORT (21_Min_Report_Sign.sql): รูปแบบการแสดงสินค้าต่อคลัง + FLOW ลายเซ็น Prepared / Checked / Checked / Approved
        private static bool _minSign;
        public static bool HasMinSign => _minSign || (_minSign = HasMinReport && TableExists("Nexus.MinReportDisplay") == true && TableExists("Nexus.MinReportFlow") == true
                                                                 && TableExists("Nexus.MinReportSigns") == true && ColumnIn("Nexus.MinReports", "DoneAt") == true);

        // 📋 MIN REPORT ตัวเลือกหมายเหตุ (23_Min_Report_Reasons.sql): SETUP › MIN REASONS
        private static bool _minReason;
        public static bool HasMinReason => _minReason || (_minReason = TableExists("Nexus.MinReportReasons") == true);

        // 68_Min_Reason_Groups.sql: reasons grouped (CIMS = the original list), each group shown in chosen stocks
        private static bool _minReasonGroup;
        public static bool HasMinReasonGroup => _minReasonGroup || (_minReasonGroup = HasMinReason && TableExists("Nexus.MinReasonGroups") == true && ColumnIn("Nexus.MinReportReasons", "GroupID") == true);

        // database/nexus/62_PC_WorkOrderFollow_v2.sql + 63_PC_WoItems_Months.sql: WORK ORDER FOLLOW (schema PC)
        private static bool _pcWof;
        public static bool HasPcWof => _pcWof || (_pcWof = TableExists("PC.WoPlans") == true && TableExists("PC.WoEditors") == true && TableExists("PC.WoItems") == true
                                                       && TableExists("PC.WoMonths") == true && TableExists("PC.WoCells") == true && TableExists("PC.Flows") == true
                                                       && TableExists("PC.WoApprovals") == true
                                                       && ColumnIn("PC.WoItems", "ToMonth") == true
                                                       && ColumnIn("PC.WoCells", "IsManual") == true && ColumnIn("PC.WoMonths", "WoSeq") == true);   // + 92_Wof_Stock_Manual_MultiWo.sql

        // database/nexus/91_Lg_Delivery_Schedule.sql: Delivery & Logistics > DELIVERY SCHEDULE (schema LG)
        private static bool _lgDelivery;
        public static bool HasLgDelivery => _lgDelivery || (_lgDelivery = TableExists("LG.DsFiles") == true && TableExists("LG.DsRows") == true);
        // database/nexus/156_Pallet_Control.sql: PALLET CONTROL (schema Pallet)
        private static bool _pallet;
        public static bool HasPallet => _pallet || (_pallet = TableExists("Pallet.Pallets") == true);
        // database/nexus/190_NPI_Schema.sql: NPI • New Product Introduction (schema NPI)
        private static bool _npi;
        public static bool HasNpi => _npi || (_npi = TableExists("NPI.Projects") == true && TableExists("NPI.Tasks") == true && TableExists("NPI.Files") == true
                                                   && ColumnIn("NPI.Files", "CheckID") == true);
        // 157_Pallet_Master_Scan.sql: LocalUpdatedAt column + Pallet.PalletMoves
        private static bool _palletMaster;
        public static bool HasPalletMaster => _palletMaster || (_palletMaster = HasPallet && PalletMasterReady());
        private static bool PalletMasterReady()
        {
            try
            {
                using var conn = new SqlConnection(GlobalConfig.ConnStr);
                using var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Pallet.Pallets', 'LocalUpdatedAt') IS NOT NULL AND OBJECT_ID('Pallet.PalletMoves', 'U') IS NOT NULL THEN 1 ELSE 0 END", conn);
                conn.Open();
                return Convert.ToInt32(cmd.ExecuteScalar()) == 1;
            }
            catch { return false; }
        }

        // 🗂 MASTER DATA (24_Master_Data.sql): Master.Customers / Master.Suppliers (Schema ของระบบ)
        private static bool _master;
        public static bool HasMasterData => _master || (_master = TableExists("Master.Customers") == true && TableExists("Master.Suppliers") == true);

        // 71_Master_Machine_Mold_Breaks.sql: Master.Machines / Master.Molds · Master.CompanyBreaks
        private static bool _equip, _breaks, _zones;
        public static bool HasEquipment => _equip || (_equip = HasMasterData && TableExists("Master.Machines") == true && TableExists("Master.Molds") == true);
        // 72_Mfg_Kanban.sql: MANUFACTURING › KANBAN CONTROL (schema Kanban)
        private static bool _kanban;
        // + script 73: Kanban.Kanbans.PartID / PartA / PartNo (Kanban Management picks the part from Part Information)
        // + script 75: Kanban.Formulas + Kanbans.FormulaID (card formula picked per Kanban)
        public static bool HasKanban => _kanban || (_kanban = TableExists("Kanban.Kanbans") == true && TableExists("Kanban.Receipts") == true && TableExists("Kanban.Cards") == true
                                                              && TableExists("Kanban.Formulas") == true
                                                              && ScalarTrue("SELECT CASE WHEN COL_LENGTH('Kanban.Kanbans', 'PartNo') IS NOT NULL AND COL_LENGTH('Kanban.Kanbans', 'FormulaID') IS NOT NULL THEN 1 ELSE 0 END"));
        private static bool ScalarTrue(string sql)
        {
            try
            {
                using var conn = new SqlConnection(GlobalConfig.ConnStr);
                using var cmd = new SqlCommand(sql, conn);
                conn.Open();
                return Convert.ToInt32(cmd.ExecuteScalar()) == 1;
            }
            catch { return false; }   // can't reach the DB = ask again next time
        }
        // script 105: Kanban › Workstation (StationState / WorkLogs / CardMoves)
        private static bool _workstation;
        public static bool HasWorkstation => _workstation || (_workstation = HasKanban && TableExists("Kanban.StationState") == true && TableExists("Kanban.WorkLogs") == true && TableExists("Kanban.CardMoves") == true);
        // script 120: station login + box counting (StationAccounts / StationSessions / PointState / CardStepPcs)
        private static bool _stationFloor;
        public static bool HasStationFloor => _stationFloor || (_stationFloor = HasWorkstation && TableExists("Kanban.PointState") == true && TableExists("Kanban.StationAccounts") == true
                                                                              && TableExists("Kanban.StationSessions") == true && TableExists("Kanban.CardStepPcs") == true);
        // script 122: Kanban.Cards.AssignedPoint (supervisor picks the machine)
        private static bool? _cardAssign;
        public static bool HasCardAssign => _cardAssign ?? (_cardAssign = ColumnIn("Kanban.Cards", "AssignedPoint")) ?? false;
        // script 121: employee card version (Nexus.EmployeeCards)
        private static bool _empCards;
        public static bool HasEmployeeCards => _empCards || (_empCards = TableExists("Nexus.EmployeeCards") == true);
        // script 106: PC › MIFC (Mifc.Charts / ChartHistories / Tools)
        private static bool _tpRoutes;
        public static bool HasTpRoutes => _tpRoutes || (_tpRoutes = TableExists("PC.TpRoutes") == true && TableExists("PC.TpRouteStops") == true);   // script 200
        private static bool _mifc;
        public static bool HasMifc => _mifc || (_mifc = TableExists("Mifc.Charts") == true && TableExists("Mifc.ChartHistories") == true && TableExists("Mifc.Tools") == true);
        // script 107: Mifc.Charts.Customer
        private static bool? _mifcCustomer;
        public static bool HasMifcCustomer => _mifcCustomer ?? (_mifcCustomer = ColumnIn("Mifc.Charts", "Customer")) ?? false;
        public static bool HasCompanyBreaks => _breaks || (_breaks = TableExists("Master.CompanyBreaks") == true);
        // script 181: Master.CompanyShifts (DAY / NIGHT hours of the OEE dashboard)
        private static bool _shifts;
        public static bool HasCompanyShifts => _shifts || (_shifts = TableExists("Master.CompanyShifts") == true);
        // script 74: Master Data › Model Line, zones + workstations (Master.ProductionZones / Workstations / LineSideStores)
        public static bool HasZones => _zones || (_zones = TableExists("Master.ProductionZones") == true && TableExists("Master.Workstations") == true && TableExists("Master.LineSideStores") == true);
        // script 171: Model Line master (areas / machines / points of use / flows of a zone on the plant model)
        private static bool _zoneModel;
        public static bool HasZoneModel => _zoneModel || (_zoneModel = HasZones && TableExists("Master.ZoneModels") == true && TableExists("Master.ZoneAreas") == true && TableExists("Master.ZoneMachines") == true
                                                                       && TableExists("Master.ZonePoints") == true && TableExists("Master.ZoneFlows") == true && TableExists("Master.ZoneFlowPoints") == true);
        // script 175: Master.ZoneAreas.Name (named area = sub zone)
        private static bool _subZones;
        public static bool HasSubZones => _subZones || (_subZones = ColumnIn("Master.ZoneAreas", "Name") == true);
        // script 178: Master.ZoneAreas.Shape (slanted / curved / turned areas)
        private static bool _zoneShapes;
        public static bool HasZoneShapes => _zoneShapes || (_zoneShapes = ColumnIn("Master.ZoneAreas", "Shape") == true);
        // script 172: Master.SystemPins (system pins on the MD LINE - SYSTEM page)
        private static bool _systemPins;
        public static bool HasSystemPins => _systemPins || (_systemPins = TableExists("Master.SystemPins") == true);
        // script 174: Master.ModelItems (moved / hidden / added items on the plant model)
        private static bool _modelItems;
        public static bool HasModelItems => _modelItems || (_modelItems = TableExists("Master.ModelItems") == true);
        // script 179: Master.ModelItems.Y (height of an item that stands on a stack)
        private static bool _itemHeight;
        public static bool HasItemHeight => _itemHeight || (_itemHeight = ColumnIn("Master.ModelItems", "Y") == true);
        // script 194: Master.ModelItems.W / D / LineW / Color (floor frames and lines) + Master.ModelTools (imported / saved toolbox tools)
        private static bool _modelFlex;
        public static bool HasModelFlex => _modelFlex || (_modelFlex = ColumnIn("Master.ModelItems", "LineW") == true && TableExists("Master.ModelTools") == true);
        // script 195: Master.ModelItems.GroupID / IsLocked / Label + Color BLACK / GREY
        private static bool _modelGroup;
        public static bool HasModelGroup => _modelGroup || (_modelGroup = HasModelFlex && ColumnIn("Master.ModelItems", "IsLocked") == true);
        // script 196: Color CHECK accepts WALKWAY (floor fill)
        private static bool _modelWalkway;
        public static bool HasModelWalkway => _modelWalkway || (_modelWalkway = ViewHas("Master.CK_ModelItems_Color", "'WALKWAY'") == true);
        // script 197: Master.ModelItems.LineStyle / Scale / Layer / H (line styles, scale, floor layer, mezzanine + stairs)
        private static bool _modelStructures;
        public static bool HasModelStructures => _modelStructures || (_modelStructures = ColumnIn("Master.ModelItems", "LineStyle") == true && ColumnIn("Master.ModelItems", "H") == true);
        // script 82: Master.ProductionZones.Division (แผนก of the Workload unit) + SortNo
        private static bool? _zoneDivision;
        public static bool HasZoneDivision => _zoneDivision ?? (_zoneDivision = ColumnIn("Master.ProductionZones", "Division")) ?? false;
        // script 102: Master.LineSideStores.StoreType (LINESIDE / FINAL / FG) + NextStoreID (LINE-SIDE -> FINAL -> STORE FG)
        private static bool? _storeChain;
        // script 103: Master.Workstations.StoreID / FinalID (each workstation's LINE-SIDE STORE + FINAL)
        private static bool? _stationStores;
        public static bool HasStationStores => _stationStores ?? (_stationStores = ColumnIn("Master.Workstations", "FinalID")) ?? false;
        public static bool HasStoreChain => _storeChain ?? (_storeChain = ColumnIn("Master.LineSideStores", "NextStoreID")) ?? false;
        // script 117: Kanban.Kanbans.KanbanType + lookup Kanban.KanbanTypes (PRODUCTION / WITHDRAWAL)
        private static bool _kanbanType;
        public static bool HasKanbanType => _kanbanType || (_kanbanType = ColumnIn("Kanban.Kanbans", "KanbanType") == true);

        // database/nexus/198_Kanban_Flow_SubZone.sql: Kanban.FlowSteps.SubZone / MapPoint (flow step bound to a Model Line sub zone / point)
        private static bool _flowSubZone;
        public static bool HasFlowSubZone => _flowSubZone || (_flowSubZone = ColumnIn("Kanban.FlowSteps", "SubZone") == true && ColumnIn("Kanban.FlowSteps", "MapPoint") == true);

        // database/nexus/204_Kanban_SubZone.sql: Kanban.Kanbans.SubZone (sub kanban bound to a Model Line sub zone)
        private static bool _kanbanSubZone;
        public static bool HasKanbanSubZone => _kanbanSubZone || (_kanbanSubZone = ColumnIn("Kanban.Kanbans", "SubZone") == true);

        // database/nexus/203_Kanban_Main.sql: Kanban.FlowStepKanbans (sub kanbans bound to each step of a MAIN kanban flow)
        private static bool _flowStepKanbans;
        public static bool HasFlowStepKanbans => _flowStepKanbans || (_flowStepKanbans = TableExists("Kanban.FlowStepKanbans") == true);

        // script 138: Bom.Products / Bom.Steps / Bom.StepLines (MASTER DATA › BOM)
        private static bool _bom;
        public static bool HasBom => _bom || (_bom = TableExists("Bom.Products") == true && TableExists("Bom.Steps") == true && TableExists("Bom.StepLines") == true);

        // script 139: BOM drives Kanban (Bom.Steps new columns, Bom.Products.PerBox/FinalID, Kanban.Kanbans.BomID) + PRODUCTION ORDER tables
        private static bool _bomPlan;
        public static bool HasBomPlan => _bomPlan || (_bomPlan = HasBom && ColumnIn("Bom.Steps", "WithdrawKind") == true && ColumnIn("Bom.Products", "FinalID") == true
                                                         && ColumnIn("Kanban.Kanbans", "BomID") == true && TableExists("ProductionPlan.ProdOrders") == true && TableExists("ProductionPlan.ProdOrderKanbans") == true);
        // script 141: Kanban.Kanbans type-form columns (WithdrawKind / QtyMode / StdQty / MachineType / MachineCode)
        private static bool _kanbanTypeFields;
        public static bool HasKanbanTypeFields => _kanbanTypeFields || (_kanbanTypeFields = ColumnIn("Kanban.Kanbans", "MachineCode") == true);
        // script 140: Bom.Steps.KanbanID (each routing step picks a manual Kanban)
        private static bool _bomStepKanban;
        public static bool HasBomStepKanban => _bomStepKanban || (_bomStepKanban = ColumnIn("Bom.Steps", "KanbanID") == true);
        // script 167: Bom.Steps step type + process data (StepKind ...)
        private static bool _bomStepKind;
        public static bool HasBomStepKind => _bomStepKind || (_bomStepKind = ColumnIn("Bom.Steps", "StepKind") == true);
        // script 201: Bom.Steps ZoneCode / CustomerCode / PointCode + Bom.StepLocations
        private static bool _bomStepZone;
        public static bool HasBomStepZone => _bomStepZone || (_bomStepZone = ColumnIn("Bom.Steps", "ZoneCode") == true && TableExists("Bom.StepLocations") == true);
        // Part Information custom fields (CT (SEC) lives in Nexus.PartFieldValues)
        private static bool _partFields;
        public static bool HasPartFields => _partFields || (_partFields = TableExists("Nexus.PartFieldDefs") == true && TableExists("Nexus.PartFieldValues") == true);
        // script 139: Master.Workstations.NextZoneID
        private static bool _nextZone;
        public static bool HasNextZone => _nextZone || (_nextZone = ColumnIn("Master.Workstations", "NextZoneID") == true);

        // 🏭 EDP PLANNING (26_EDP_Planning.sql): EDP.PlanHeaders / EDP.PlanCards / EDP.vw_Parts (view)
        private static bool _edp;
        public static bool HasEdp => _edp || (_edp = TableExists("EDP.PlanCards") == true && TableExists("EDP.PlanTemplates") == true);

        // 📈 PRODUCTION PLAN (33_Production_Plan.sql): ProductionPlan.Machines / MachineParts / DailyActuals
        private static bool _pp;
        public static bool HasProductionPlan => _pp || (_pp = TableExists("ProductionPlan.Machines") == true && TableExists("ProductionPlan.MachineParts") == true
                                                             && TableExists("ProductionPlan.DailyActuals") == true && TableExists("ProductionPlan.ShiftHours") == true
                                                             && ColumnIn("ProductionPlan.Machines", "StrokeByPcs") == true);

        // 📅 ช่วงเดือนที่เครื่อง / ไลน์ใช้งาน (50_Production_Plan_History_2026.sql): ProductionPlan.Machines.FromMonth / ToMonth
        private static bool _ppRange;
        public static bool HasPpMachineRange => _ppRange || (_ppRange = HasProductionPlan && ColumnIn("ProductionPlan.Machines", "FromMonth") == true
                                                                               && ColumnIn("ProductionPlan.MachineParts", "FromMonth") == true);

        // 📸 แผนรายเดือนตาม Excel ของหน่วยงาน (50_Production_Plan_History_2026.sql): ProductionPlan.MonthPlans (P1 / C3 / C2 / C4 / P7 ต่อเครื่อง × เดือน)
        private static bool _ppSnap;
        public static bool HasPpMonthPlan => _ppSnap || (_ppSnap = HasProductionPlan && TableExists("ProductionPlan.MonthPlans") == true);

        // 👥 PRODUCTION PLAN › WORKLOAD (38_Production_Plan_Workload.sql): คนที่มีจริงต่อเดือน (Direct / Ind1 / Ind2)
        private static bool _ppWl;
        public static bool HasPpWorkload => _ppWl || (_ppWl = HasProductionPlan && TableExists("ProductionPlan.WorkloadHeads") == true);

        // 👥 WORKLOAD เทียบไฟล์ Excel Work load (41_Production_Plan_Workload_Excel.sql): ProductionPlan.WorkloadRef / WorkloadNotes
        private static bool _ppWlRef;
        public static bool HasPpWorkloadRef => _ppWlRef || (_ppWlRef = HasPpWorkload && TableExists("ProductionPlan.WorkloadRef") == true && TableExists("ProductionPlan.WorkloadNotes") == true);

        // 📈 PRODUCTION PLAN › PCS ที่กำหนดเองรายเดือน + 📊 FORECAST SUMMARY DIFF (2) / (3) (39_Production_Plan_Pcs_Override_Forecast_Summary.sql)
        private static bool _ppOv, _fcSum;
        public static bool HasPpPcsOverride => _ppOv || (_ppOv = HasProductionPlan && TableExists("ProductionPlan.PcsOverrides") == true);
        public static bool HasForecastSummary => _fcSum || (_fcSum = TableExists("Nexus.ForecastSummary") == true);

        // 🧪 CHEMICAL CONTROL (37_Chemical_Control.sql): ChemControl.Parameters / Readings / Sheets / SignFlow
        private static bool _chem;
        public static bool HasChemControl => _chem || (_chem = TableExists("ChemControl.Parameters") == true && TableExists("ChemControl.Readings") == true
                                                                && TableExists("ChemControl.Sheets") == true && TableExists("ChemControl.SignFlow") == true && TableExists("ChemControl.Signs") == true);

        // 📅 EDP แม่แบบประจำวัน (44_EDP_Daily_Template.sql): EDP.PlanTemplates.IS_DAILY
        private static bool _edpDaily;
        public static bool HasEdpDaily => _edpDaily || (_edpDaily = HasEdp && ColumnIn("EDP.PlanTemplates", "IS_DAILY") == true);

        // 📅 รอบที่ตั้งใจให้ว่าง (46_EDP_Daily_Skip.sql): EDP.PlanDailySkips
        private static bool _edpSkip;
        public static bool HasEdpDailySkip => _edpSkip || (_edpSkip = HasEdpDaily && TableExists("EDP.PlanDailySkips") == true);

        // 👷 EDP OPERATOR ต่อกะ (59_EDP_Shift_Operator.sql): EDP.ShiftOperators
        private static bool _edpOperator;
        public static bool HasEdpOperator => _edpOperator || (_edpOperator = HasEdp && TableExists("EDP.ShiftOperators") == true);

        // ⏰ EDP ALERT (29_EDP_Alert.sql): EDP.AlertSettings (แจ้งเตือนการ์ดเลยเวลา)
        private static bool _edpAlert;
        public static bool HasEdpAlert => _edpAlert || (_edpAlert = HasEdp && TableExists("EDP.AlertSettings") == true);

        // 🔊 EDP ALERT เสียง + ผู้รับแจ้งเตือน (40_EDP_Alert_Sound_Users.sql): EDP.AlertSettings.MsgMy · EDP.AlertVoices
        private static bool _edpSound;
        public static bool HasEdpAlertSound => _edpSound || (_edpSound = HasEdpAlert && ColumnIn("EDP.AlertSettings", "MsgMy") == true && TableExists("EDP.AlertVoices") == true);

        // 📋 MIN REPORT ผู้รับแจ้งเตือนรายคลัง (32_Min_Report_Alert_Users.sql): Nexus.MinReportStocks.AlertUsers
        private static bool _minUsers;
        public static bool HasMinAlertUsers => _minUsers || (_minUsers = HasMinReport && ColumnIn("Nexus.MinReportStocks", "AlertUsers") == true);

        // 🔐 รหัสผ่านแบบ Hash (22_User_Password_Hash.sql): Nexus.Users.PasswordHash
        private static bool _pwHash;
        public static bool HasPasswordHash => _pwHash || (_pwHash = ColumnIn("Nexus.Users", "PasswordHash") == true);

        // 📍 LAYOUT จัดเก็บ (20_Storage_Layout.sql): ตำแหน่ง (ประเภท + ชื่อ) + สิทธิ์ LAYOUT ต่อคลังของ Multi-Scanner + ตำแหน่งที่บันทึกกับแถวสแกน
        private static bool _layout;
        public static bool HasLayout => _layout || (_layout = TableExists("Nexus.LayoutTypes") == true && TableExists("Nexus.LayoutLocations") == true && TableExists("Nexus.LayoutSettings") == true
                                                             && ColumnIn("Nexus.UserScanStocks", "AskLayout") == true && ColumnIn("Nexus.ScanTransactions", "Layout") == true);

        private static bool? ColumnIn(string table, string column)
        {
            try
            {
                using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH(@t, @c) IS NOT NULL THEN 1 ELSE 0 END", conn))
                {
                    cmd.Parameters.AddWithValue("@t", table);
                    cmd.Parameters.AddWithValue("@c", column);
                    conn.Open();
                    return Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                }
            }
            catch { return null; }
        }

        // Store GROUP BY MATERIAL (70_Store_Group_Material.sql): the Store view knows the MATERIAL group
        private static bool _groupMaterial;
        public static bool HasStoreGroupMaterial => _groupMaterial || (_groupMaterial = ViewHas("Nexus.vw_StockMonitoring", "'MATERIAL'") == true);

        // 101_Steel_Group_Unit.sql: GROUP BY 'STEEL' in the Store view + Nexus.Parts.Unit (also exposed by the view as Unit)
        private static bool _groupSteel, _partUnit;
        public static bool HasStoreGroupSteel => _groupSteel || (_groupSteel = ViewHas("Nexus.vw_StockMonitoring", "'STEEL'") == true);
        public static bool HasPartUnit => _partUnit || (_partUnit = ColumnIn("Nexus.Parts", "Unit") == true && ViewHas("Nexus.vw_StockMonitoring", "AS Unit") == true);

        // 130_Part_Stroke.sql: Nexus.Parts.Stroke / StrokePcs (press stroke -> pieces per stroke)
        private static bool _partStroke;
        public static bool HasPartStroke => _partStroke || (_partStroke = ColumnIn("Nexus.Parts", "StrokePcs") == true && ColumnIn("Nexus.Parts", "Stroke") == true);

        private static bool? ViewHas(string view, string text)
        {
            try
            {
                using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                using (var cmd = new SqlCommand("SELECT CASE WHEN CHARINDEX(@t, OBJECT_DEFINITION(OBJECT_ID(@n))) > 0 THEN 1 ELSE 0 END", conn))
                {
                    cmd.Parameters.AddWithValue("@n", view);
                    cmd.Parameters.AddWithValue("@t", text);
                    conn.Open();
                    return Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                }
            }
            catch { return null; }
        }

        private static bool? TableExists(string name)
        {
            try
            {
                using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                using (var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID(@n, 'U') IS NOT NULL THEN 1 ELSE 0 END", conn))
                {
                    cmd.Parameters.AddWithValue("@n", name);
                    conn.Open();
                    return Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                }
            }
            catch { return null; }   // ต่อฐานไม่ได้ = ถามใหม่รอบหน้า
        }

        // Update_20261014.sql: Nexus.PickListPrintLogs.PrintCount / LastPrintedBy / LastPrintedDate (นับการพิมพ์ซ้ำ)
        private static bool? _printCount;
        public static bool HasPickListPrintCount
        {
            get
            {
                if (_printCount.HasValue) return _printCount.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.PickListPrintLogs', 'PrintCount') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _printCount = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _printCount.Value;
            }
        }

        // Update_20261013.sql: Nexus.UserScanDisplays (DISPLAY ของหน้าสแกน แยกตามผู้ใช้)
        private static bool? _userScanDisplays;
        public static bool HasUserScanDisplays
        {
            get
            {
                if (_userScanDisplays.HasValue) return _userScanDisplays.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID('Nexus.UserScanDisplays', 'U') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _userScanDisplays = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _userScanDisplays.Value;
            }
        }

        // 65_CoilMoves_Layout.sql: Nexus.CoilMoves.Layout (MOVE LOCATION ของ Multi-Scanner) - ยังไม่รัน = ปุ่ม MOVE LOCATION ใช้ไม่ได้ ส่วนอื่นทำงานเหมือนเดิม
        private static bool _coilMoveLayout;
        public static bool HasCoilMoveLayout => _coilMoveLayout || (_coilMoveLayout = HasCoilRegister && ColumnIn("Nexus.CoilMoves", "Layout") == true);

        // Update_20261008.sql: ทะเบียน Coil (Nexus.Coils / Nexus.CoilMoves + BarcodeFormats.CoilNoPosition)
        public static bool HasCoilRegister
        {
            get
            {
                if (_coilRegister.HasValue) return _coilRegister.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID('Nexus.Coils', 'U') IS NOT NULL AND COL_LENGTH('Nexus.BarcodeFormats', 'CoilNoPosition') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _coilRegister = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _coilRegister.Value;
            }
        }

        // Update_20261010b.sql: Nexus.DeductMisses (ป้ายที่รับเข้าแล้วแต่ตัดคลังต้นทางไม่ได้ / ได้ไม่ครบ)
        private static bool? _deductMisses;
        public static bool HasDeductMisses
        {
            get
            {
                if (_deductMisses.HasValue) return _deductMisses.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID('Nexus.DeductMisses', 'U') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _deductMisses = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _deductMisses.Value;
            }
        }

        // Update_20261010c.sql: Nexus.StockTransfers.ScanTransactionID (รายการ DEDUCTED ผูกกับรายการแสกน)
        private static bool? _transferScanTx;
        public static bool HasTransferScanTx
        {
            get
            {
                if (_transferScanTx.HasValue) return _transferScanTx.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('Nexus.StockTransfers', 'ScanTransactionID') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _transferScanTx = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _transferScanTx.Value;
            }
        }

        // database/nexus/02_Add_StockType.sql: Nexus.Stocks.StockType (ประเภทคลัง = ไอคอนบนเว็บ)
        private static bool? _stockType;
        public static bool HasStockType => _stockType ?? (_stockType = ColumnExists("StockType")) ?? false;

        // database/nexus/56_Stock_SupplierImport.sql: Nexus.Stocks.InSupplierImport (IMPORT PENTA STOCK in the EXCEL menu)
        private static bool? _supplierImport;
        public static bool HasSupplierImport => _supplierImport ?? (_supplierImport = ColumnExists("InSupplierImport")) ?? false;

        // database/nexus/57_Stock_ShowManage.sql: Nexus.Stocks.ShowManageStock (MANAGE STOCK button shown for everyone)
        private static bool? _showManage;
        public static bool HasShowManageStock => _showManage ?? (_showManage = ColumnExists("ShowManageStock")) ?? false;

        // database/nexus/60_Stock_PentaPicking.sql: Nexus.Stocks.PentaPicking (QR PICK LIST in the Penta review)
        private static bool? _pentaPicking;
        public static bool HasPentaPicking => _pentaPicking ?? (_pentaPicking = ColumnExists("PentaPicking")) ?? false;

        // database/nexus/81_Stock_Count_Unit.sql: Nexus.Stocks.CountUnit (name of the coil count: COIL / LOT / TAG)
        private static bool? _countUnit;
        public static bool HasCountUnit => _countUnit ?? (_countUnit = ColumnExists("CountUnit")) ?? false;

        // database/nexus/87_Stock_Group.sql: Nexus.Stocks.StockGroup (ALL STOCKS section: NULL / COATING / SIDELINE)
        private static bool? _stockGroup;
        public static bool HasStockGroup => _stockGroup ?? (_stockGroup = ColumnExists("StockGroup")) ?? false;
        // database/nexus/88_Stock_Zinc_Share_Parts.sql: Nexus.Stocks.SharePartsFrom (stock codes whose parts a scan IN may take)
        private static bool? _shareParts;
        public static bool HasSharePartsFrom => _shareParts ?? (_shareParts = ColumnExists("SharePartsFrom")) ?? false;
        // database/nexus/89_Stock_Flow_To.sql: Nexus.Stocks.FlowTo (code of the next stock in a flow: STORE-COAT -> STORE-ZINC)
        private static bool? _flowTo;
        public static bool HasFlowTo => _flowTo ?? (_flowTo = ColumnExists("FlowTo")) ?? false;
        // database/nexus/131_Stock_Manage_Menus_StoreOuts.sql: Nexus.Stocks.ManageMenus (MANAGE STOCK menus per stock, NULL = default)
        private static bool? _manageMenus;
        public static bool HasManageMenus => _manageMenus ?? (_manageMenus = ColumnExists("ManageMenus")) ?? false;

        // database/nexus/58_PR_Department_Users.sql: Nexus.DepartmentUsers (UserID -> PR department)
        private static bool? _deptUsers;
        public static bool HasDepartmentUsers => _deptUsers ?? (_deptUsers = TableExists("Nexus.DepartmentUsers")) ?? false;

        // Update_20261010d.sql: Nexus.Stocks.CardStyle (การ์ดสินค้า มีรูป / ไม่มีรูป / ปิด)
        private static bool? _cardStyle;
        public static bool HasCardStyle => _cardStyle ?? (_cardStyle = ColumnExists("CardStyle")) ?? false;

        // Update_20261020.sql: Nexus.Stocks.NotSetButton (ปุ่มสถานะที่ 3 = MAX-MIN NOT SET / NO ORDER)
        private static bool? _notSetButton;
        public static bool HasNotSetButton => _notSetButton ?? (_notSetButton = ColumnExists("NotSetButton")) ?? false;

        // Update_20261009.sql: Nexus.Stocks.MaxMinDecimal (MAX / MIN แสดง / เก็บทศนิยม แยกจาก DECIMAL QTY)
        private static bool? _maxMinDecimal;
        public static bool HasMaxMinDecimal => _maxMinDecimal ?? (_maxMinDecimal = ColumnExists("MaxMinDecimal")) ?? false;

        // Update_20261008b.sql: Nexus.Stocks.ShowCoilRows (กด PD CODE แล้วแสดงแถว Coil ย่อย - ตั้งได้ตอนสร้าง / แก้คลัง)
        private static bool? _coilRows;
        public static bool HasCoilRows => _coilRows ?? (_coilRows = ColumnExists("ShowCoilRows")) ?? false;

        // Update_20261006d.sql: Nexus.Stocks.ColumnOrder (ลำดับคอลัมน์ตามที่ติ๊กเลือก)
        public static bool HasColumnOrder => _columnOrder ?? (_columnOrder = ColumnExists("ColumnOrder")) ?? false;

        // Update_20261006c.sql: Nexus.Stocks.CountCoil + Nexus.Parts.CoilQuantity (QTY (COIL) ของคลัง KG)
        public static bool HasCountCoil => _countCoil ?? (_countCoil = ColumnExists("CountCoil")) ?? false;

        // Update_20261006b.sql: Nexus.Stocks.LiveSource (คลังที่แสดงข้อมูลสดจาก StorePC ชั่วคราว)
        public static bool HasLiveSource => _liveSource ?? (_liveSource = ColumnExists("LiveSource")) ?? false;

        private static bool? ColumnExists(string column)
        {
            try
            {
                using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                using (var cmd = new SqlCommand("SELECT COL_LENGTH('Nexus.Stocks', @c)", conn))
                {
                    cmd.Parameters.AddWithValue("@c", column);
                    conn.Open();
                    object v = cmd.ExecuteScalar();
                    return v != null && v != DBNull.Value;
                }
            }
            catch { return null; }   // ต่อฐานไม่ได้ตอนนี้ -> ลองใหม่ครั้งหน้า
        }

        // Update_20261006.sql: Nexus.Stocks.AllowDecimal (DECIMAL QTY) - ไม่มี = ทุกคลังเป็นจำนวนเต็มเหมือนเดิม
        public static bool HasAllowDecimal
        {
            get
            {
                if (_allowDecimal.HasValue) return _allowDecimal.Value;
                try
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("SELECT COL_LENGTH('Nexus.Stocks', 'AllowDecimal')", conn))
                    {
                        conn.Open();
                        object v = cmd.ExecuteScalar();
                        _allowDecimal = v != null && v != DBNull.Value;
                    }
                }
                catch { return false; }   // ต่อฐานไม่ได้ตอนนี้ -> ลองใหม่ครั้งหน้า
                return _allowDecimal.Value;
            }
        }
    }
}
