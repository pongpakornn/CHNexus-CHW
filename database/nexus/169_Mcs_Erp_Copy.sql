-- ============================================================================
-- 169_Mcs_Erp_Copy.sql : MCS slice 2 - สำเนาข้อมูล ERP .10 (อ่านอย่างเดียว) สำหรับรายงาน MCS  (CHR-Nexus only)
--   นนท์ ขอ: ให้ตัวเลขรายงาน MCS ตรงกับ Excel ของฝ่ายจัดซื้อ ซึ่งดึงบางส่วนจาก ERP .10 (PO ค้างรับ, ราคา, ยอดคงเหลือ, รับ/จ่ายรายเดือน)
--   สร้างตารางใหม่ 4 ตาราง (schema MCS) ให้ตัวซิงก์ของ API (McsErpSync) เติม/อัปเดตเอง:
--     MCS.ErpPoLines  = บรรทัด PO (UD12POR1/UD12POR2) 18 เดือนล่าสุด + ยอดรับแล้ว (SD22FDLY รหัส 11 ตาม PO) -> ยอดค้างรับ OpenQty
--     MCS.ErpPrices   = ราคามาตรฐาน (SD05PDDS.FSTDPRICE) + ราคา PO ล่าสุด (สกุลเงิน / อัตราแลกเปลี่ยน) + Lead time ต่อรหัส
--     MCS.ErpBalances = ยอดคงเหลือปัจจุบันต่อรหัส (ผลรวม SD24STRG.FQEOH) + หน่วย ERP
--     MCS.ErpMoves    = รับ / จ่าย / คงเหลือสิ้นเดือน ต่อรหัส ต่อเดือน (SD22FDLY 13 เดือนล่าสุด)
--   + ค่าตั้งต้นใหม่ใน MCS.Settings (เติมเฉพาะ key ที่ยังไม่มี ไม่ทับค่าเดิม):
--     StockSource_<กลุ่ม> 1 = ยอด STOCK จาก ERP, 0 = จากคลัง CHR-Nexus (ค่าเริ่ม 1 = ERP เพราะคลังยังไม่ live ตัวเลขจะตรง Excel)
--     DensityPipe 0.02466 / DensitySus 0.02491 (สูตร kg ท่อ), ErpSyncMinutes 60 (รอบซิงก์อัตโนมัติ)
--   add-only: ไม่แตะ / ไม่ UPDATE / DELETE ข้อมูลเดิม · ERP .10 ไม่ถูกเขียน (API อ่าน SELECT ผ่าน ErpReadOnly เท่านั้น)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ · dry-run: ครอบด้วย BEGIN TRAN ... ROLLBACK
--   Rollback: 169_Mcs_Erp_Copy_rollback.sql (DROP 4 ตาราง Erp* + ลบเฉพาะ Settings key ที่สคริปต์นี้เพิ่ม; ข้อมูลสำเนา ERP ซิงก์ใหม่ได้)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'MCS.Materials', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after script 168 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'MCS.ErpPoLines', N'U') IS NULL
CREATE TABLE MCS.ErpPoLines (
    PoNo         VARCHAR(20)    NOT NULL,
    ItemNo       VARCHAR(10)    NOT NULL,
    PdCode       NVARCHAR(60)   NOT NULL,
    PoDate       DATE           NULL,
    DueDate      DATE           NULL,                        -- UD12POR2.FDDATE (else UD12POR1.FDUEDATE)
    SupplierCode NVARCHAR(20)   NULL,
    Qty          DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpPoLines_Qty DEFAULT 0,
    VoidQty      DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpPoLines_Void DEFAULT 0,
    ReceivedQty  DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpPoLines_Rec DEFAULT 0,
    OpenQty      DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpPoLines_Open DEFAULT 0,   -- MAX(0, Qty - VoidQty - ReceivedQty)
    UnitPrice    DECIMAL(18,6)  NULL,                        -- in Currency
    Currency     VARCHAR(5)     NULL,                        -- NULL / '' = THB
    ExRate       DECIMAL(18,6)  NULL,
    Unit         NVARCHAR(20)   NULL,
    SyncedAt     DATETIME       NOT NULL CONSTRAINT DF_MCS_ErpPoLines_Synced DEFAULT GETDATE(),
    CONSTRAINT PK_MCS_ErpPoLines PRIMARY KEY (PoNo, ItemNo)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MCS_ErpPoLines_Pd' AND object_id = OBJECT_ID(N'MCS.ErpPoLines'))
    CREATE INDEX IX_MCS_ErpPoLines_Pd ON MCS.ErpPoLines (PdCode, DueDate) INCLUDE (OpenQty, UnitPrice, Currency, ExRate);
GO
IF OBJECT_ID(N'MCS.ErpPrices', N'U') IS NULL
CREATE TABLE MCS.ErpPrices (
    PdCode         NVARCHAR(60)   NOT NULL CONSTRAINT PK_MCS_ErpPrices PRIMARY KEY,
    StdPrice       DECIMAL(18,6)  NULL,                      -- SD05PDDS.FSTDPRICE (THB)
    LastPoPrice    DECIMAL(18,6)  NULL,                      -- UD12POR2.FUP of the newest PO, in LastPoCurrency
    LastPoCurrency VARCHAR(5)     NULL,
    LastPoExRate   DECIMAL(18,6)  NULL,
    LastPoDate     DATE           NULL,
    LeadDays       DECIMAL(9,1)   NULL,                      -- SD05PDDS.FLEADTIME
    SyncedAt       DATETIME       NOT NULL CONSTRAINT DF_MCS_ErpPrices_Synced DEFAULT GETDATE()
);
GO
IF OBJECT_ID(N'MCS.ErpBalances', N'U') IS NULL
CREATE TABLE MCS.ErpBalances (
    PdCode   NVARCHAR(60)   NOT NULL CONSTRAINT PK_MCS_ErpBalances PRIMARY KEY,
    OnHand   DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpBalances_Qty DEFAULT 0,   -- SUM(SD24STRG.FQEOH), all warehouses
    Unit     NVARCHAR(20)   NULL,                                                    -- SD05PDDS.FUNITM (Piece / Kgs. ...)
    SyncedAt DATETIME       NOT NULL CONSTRAINT DF_MCS_ErpBalances_Synced DEFAULT GETDATE()
);
GO
IF OBJECT_ID(N'MCS.ErpMoves', N'U') IS NULL
CREATE TABLE MCS.ErpMoves (
    PdCode   NVARCHAR(60)   NOT NULL,
    MonthRef DATE           NOT NULL,                        -- 1st of month
    RecQty   DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpMoves_Rec DEFAULT 0,   -- move codes 1x (receipts)
    IssueQty DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpMoves_Iss DEFAULT 0,   -- move codes 4x (issues)
    EndQty   DECIMAL(18,4)  NOT NULL CONSTRAINT DF_MCS_ErpMoves_End DEFAULT 0,   -- balance at month end (OnHand - net moves after the month)
    SyncedAt DATETIME       NOT NULL CONSTRAINT DF_MCS_ErpMoves_Synced DEFAULT GETDATE(),
    CONSTRAINT PK_MCS_ErpMoves PRIMARY KEY (PdCode, MonthRef)
);
GO
-- new settings: only keys that do not exist yet
INSERT MCS.Settings (SettingKey, Value, Description, CreatedBy)
SELECT v.K, v.V, v.D, N'script169'
FROM (VALUES
    (N'StockSource_CPN',    CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK COMPONENT PART: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'StockSource_COIL',   CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK STEEL COIL / SHEET: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'StockSource_PIPE',   CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK STEEL PIPE: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'StockSource_SUS',    CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK STAINLESS: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'StockSource_SUBCON', CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK SUBCONTRACT: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'StockSource_FSUP',   CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK FACTORY SUPPLIES: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'StockSource_GSUP',   CAST(1 AS DECIMAL(18,6)), N'ยอด STOCK GENERAL SUPPLIES: 1 = ERP, 0 = คลัง CHR-Nexus'),
    (N'DensityPipe',        CAST(0.02466 AS DECIMAL(18,6)), N'ค่าคงที่ kg ท่อเหล็ก (OD-T) x T x L x ค่านี้ / 1000'),
    (N'DensitySus',         CAST(0.02491 AS DECIMAL(18,6)), N'ค่าคงที่ kg ท่อสแตนเลส (OD-T) x T x L x ค่านี้ / 1000'),
    (N'ErpSyncMinutes',     CAST(60 AS DECIMAL(18,6)),      N'ซิงก์สำเนา ERP อัตโนมัติทุกกี่นาที (0 = ปิด ใช้ปุ่ม SYNC ERP)')
) v (K, V, D)
WHERE NOT EXISTS (SELECT 1 FROM MCS.Settings s WHERE s.SettingKey = v.K);
GO
SELECT (SELECT COUNT(1) FROM MCS.ErpPoLines) AS ErpPoLines, (SELECT COUNT(1) FROM MCS.ErpPrices) AS ErpPrices, (SELECT COUNT(1) FROM MCS.ErpBalances) AS ErpBalances,
       (SELECT COUNT(1) FROM MCS.ErpMoves) AS ErpMoves, (SELECT COUNT(1) FROM MCS.Settings) AS Settings;
GO
SET NOEXEC OFF;
GO
