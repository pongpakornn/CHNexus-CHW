-- ============================================================================
-- 168_Mcs_Foundation.sql : MCS (Material & Costing System) slice 1 - material master + "FG ใช้วัสดุเท่าไร" + ค่าคงที่  (CHR-Nexus only)
--   นนท์ ขอ: ย้ายรายงาน MRP / ต้นทุน Excel ของฝ่ายจัดซื้อ (7 กลุ่ม) เข้า CHR-Nexus เป็นระบบ MCS
--            slice แรก = ทะเบียนวัสดุ (MCS.Materials) + รายการ FG ที่ใช้วัสดุนั้น (MCS.MaterialUses: qty/FG, น้ำหนัก blank, ความยาวท่อ, lifetime)
--            + ค่าคงที่ที่ Excel พิมพ์ไว้ในชีต (MCS.Settings: Stock days 20, วันทำงาน 25, buffer 3 วัน, ปัดหลอด 50, VAT 1.05, ค่าธรรมเนียม 1.03, อัตราแลกเปลี่ยน)
--   ตารางใหม่ 3 ตาราง (schema MCS) · add-only: ไม่แตะ / ไม่ UPDATE / DELETE ข้อมูลเดิม · Nexus.Permissions ไม่ถูกแตะ
--   ยังไม่สร้าง Receipts / Counts / Snapshots (ใส่ใน slice ถัดไป เมื่อทำรายงานแรก)
--   ค่าเริ่มต้นของ MCS.Settings เติมเฉพาะ Key ที่ยังไม่มี (รันซ้ำไม่ทับค่าที่ Admin แก้แล้ว)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ · dry-run: ครอบด้วย BEGIN TRAN ... ROLLBACK
--   Rollback: 168_Mcs_Foundation_rollback.sql (DROP ตาราง MCS ที่สคริปต์นี้สร้าง - ข้อมูลที่นำเข้า / คีย์ไว้จะหาย)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.Parts', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF SCHEMA_ID(N'MCS') IS NULL EXEC (N'CREATE SCHEMA MCS');
GO
IF OBJECT_ID(N'MCS.Materials', N'U') IS NULL
CREATE TABLE MCS.Materials (
    MaterialID    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MCS_Materials PRIMARY KEY,
    Family        VARCHAR(6)     NOT NULL,
    PartID        INT            NULL,                       -- Nexus.Parts when the material code exists in our stores
    MaterialCode  NVARCHAR(60)   NOT NULL,
    MaterialName  NVARCHAR(200)  NULL,
    Spec          NVARCHAR(100)  NULL,
    Unit          NVARCHAR(20)   NULL,
    OD            DECIMAL(9,3)   NULL,
    ID            DECIMAL(9,3)   NULL,
    T             DECIMAL(9,3)   NULL,
    WidthMm       DECIMAL(9,2)   NULL,
    StickLengthMm DECIMAL(9,1)   NULL,
    KgPerStick    DECIMAL(12,4)  NULL,
    Category      NVARCHAR(30)   NULL,                       -- HR / CR / GA / EG / SUS (coil) · item group (others)
    Origin        VARCHAR(6)     NULL,
    SupplierCode  NVARCHAR(50)   NULL,
    PriceTHB      DECIMAL(18,4)  NULL,
    PriceUSD      DECIMAL(18,4)  NULL,
    LotSize       DECIMAL(18,3)  NULL,
    BoxQty        DECIMAL(18,3)  NULL,
    MinLotKg      DECIMAL(18,3)  NULL,
    StockDays     DECIMAL(6,1)   NULL,
    StorageMonths DECIMAL(6,1)   NULL,
    LeadDays      DECIMAL(6,1)   NULL,
    GroupName     NVARCHAR(100)  NULL,
    SortNo        INT            NOT NULL CONSTRAINT DF_MCS_Materials_Sort DEFAULT 0,
    Remark        NVARCHAR(500)  NULL,
    IsActive      BIT            NOT NULL CONSTRAINT DF_MCS_Materials_Active DEFAULT 1,
    CreatedBy     NVARCHAR(50)   NULL,
    CreatedDate   DATETIME       NOT NULL CONSTRAINT DF_MCS_Materials_Created DEFAULT GETDATE(),
    UpdatedBy     NVARCHAR(50)   NULL,
    UpdatedDate   DATETIME       NULL,
    CONSTRAINT CK_MCS_Materials_Family CHECK (Family IN ('CPN','COIL','PIPE','SUS','SUBCON','FSUP','GSUP')),
    CONSTRAINT CK_MCS_Materials_Origin CHECK (Origin IS NULL OR Origin IN ('IMPORT','LOCAL')),
    CONSTRAINT CK_MCS_Materials_Qty CHECK (ISNULL(PriceTHB,0) >= 0 AND ISNULL(PriceUSD,0) >= 0 AND ISNULL(LotSize,0) >= 0 AND ISNULL(BoxQty,0) >= 0
                                           AND ISNULL(MinLotKg,0) >= 0 AND ISNULL(StockDays,0) >= 0 AND ISNULL(StorageMonths,0) >= 0 AND ISNULL(LeadDays,0) >= 0),
    CONSTRAINT FK_MCS_Materials_Part FOREIGN KEY (PartID) REFERENCES Nexus.Parts (PartID),
    CONSTRAINT UQ_MCS_Materials_Code UNIQUE (Family, MaterialCode)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MCS_Materials_Part' AND object_id = OBJECT_ID(N'MCS.Materials'))
    CREATE INDEX IX_MCS_Materials_Part ON MCS.Materials (PartID) WHERE PartID IS NOT NULL;
GO
IF OBJECT_ID(N'MCS.MaterialUses', N'U') IS NULL
CREATE TABLE MCS.MaterialUses (
    UseID       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MCS_MaterialUses PRIMARY KEY,
    MaterialID  INT            NOT NULL,
    FgPartID    INT            NULL,                          -- Nexus.Parts (FG, matched by PART A / customer part no.)
    FgCode      NVARCHAR(60)   NOT NULL,                      -- PART A (or customer part no. for subcontract / supplies) as typed in the Excel
    QtyPerFg    DECIMAL(18,6)  NOT NULL CONSTRAINT DF_MCS_MaterialUses_Qty DEFAULT 1,
    BlankKg     DECIMAL(18,6)  NULL,                          -- coil / sheet: blank weight per piece
    LengthMm    DECIMAL(18,3)  NULL,                          -- pipe: part length
    LifetimeQty DECIMAL(18,3)  NULL,                          -- supplies: pieces made per 1 unit of the consumable
    SortNo      INT            NOT NULL CONSTRAINT DF_MCS_MaterialUses_Sort DEFAULT 0,
    IsActive    BIT            NOT NULL CONSTRAINT DF_MCS_MaterialUses_Active DEFAULT 1,
    CreatedBy   NVARCHAR(50)   NULL,
    CreatedDate DATETIME       NOT NULL CONSTRAINT DF_MCS_MaterialUses_Created DEFAULT GETDATE(),
    UpdatedBy   NVARCHAR(50)   NULL,
    UpdatedDate DATETIME       NULL,
    CONSTRAINT CK_MCS_MaterialUses_Qty CHECK (QtyPerFg >= 0 AND ISNULL(BlankKg,0) >= 0 AND ISNULL(LengthMm,0) >= 0 AND ISNULL(LifetimeQty,0) >= 0),
    CONSTRAINT FK_MCS_MaterialUses_Material FOREIGN KEY (MaterialID) REFERENCES MCS.Materials (MaterialID),
    CONSTRAINT FK_MCS_MaterialUses_Part FOREIGN KEY (FgPartID) REFERENCES Nexus.Parts (PartID),
    CONSTRAINT UQ_MCS_MaterialUses UNIQUE (MaterialID, FgCode)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MCS_MaterialUses_FgPart' AND object_id = OBJECT_ID(N'MCS.MaterialUses'))
    CREATE INDEX IX_MCS_MaterialUses_FgPart ON MCS.MaterialUses (FgPartID) WHERE FgPartID IS NOT NULL;
GO
IF OBJECT_ID(N'MCS.Settings', N'U') IS NULL
CREATE TABLE MCS.Settings (
    SettingKey  NVARCHAR(50)   NOT NULL CONSTRAINT PK_MCS_Settings PRIMARY KEY,
    Value       DECIMAL(18,6)  NOT NULL,
    Description NVARCHAR(200)  NULL,
    CreatedBy   NVARCHAR(50)   NULL,
    CreatedDate DATETIME       NOT NULL CONSTRAINT DF_MCS_Settings_Created DEFAULT GETDATE(),
    UpdatedBy   NVARCHAR(50)   NULL,
    UpdatedDate DATETIME       NULL,
    CONSTRAINT CK_MCS_Settings_Value CHECK (Value >= 0)
);
GO
-- defaults: only keys that do not exist yet
INSERT MCS.Settings (SettingKey, Value, Description, CreatedBy)
SELECT v.K, v.V, v.D, N'script168'
FROM (VALUES
    (N'StockDays',  CAST(20 AS DECIMAL(18,6)),   N'วัน Stock มาตรฐาน (Stock days)'),
    (N'WorkDays',   CAST(25 AS DECIMAL(18,6)),   N'วันทำงานต่อเดือน'),
    (N'BufferDays', CAST(3 AS DECIMAL(18,6)),    N'วัน buffer ของงานจ้างทำ'),
    (N'SusRound',   CAST(50 AS DECIMAL(18,6)),   N'ปัดจำนวนหลอด Stainless เป็นทีละ (หลอด)'),
    (N'ImportVat',  CAST(1.05 AS DECIMAL(18,6)), N'VAT นำเข้า (คูณราคา)'),
    (N'ImportFee',  CAST(1.03 AS DECIMAL(18,6)), N'ค่าธรรมเนียมนำเข้า (คูณราคา)'),
    (N'UsdRate',    CAST(35.5 AS DECIMAL(18,6)), N'อัตราแลกเปลี่ยน USD -> THB (Excel ท่อเหล็ก 35.5 / Stainless 33) Admin ปรับได้')
) v (K, V, D)
WHERE NOT EXISTS (SELECT 1 FROM MCS.Settings s WHERE s.SettingKey = v.K);
GO
SELECT (SELECT COUNT(1) FROM MCS.Materials) AS Materials, (SELECT COUNT(1) FROM MCS.MaterialUses) AS MaterialUses, (SELECT COUNT(1) FROM MCS.Settings) AS Settings;
GO
SET NOEXEC OFF;
GO
