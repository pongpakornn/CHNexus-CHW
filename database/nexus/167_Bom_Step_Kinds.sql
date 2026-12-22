-- ============================================================================
-- 167_Bom_Step_Kinds.sql : BOM ROUTING step type + process data (PLAN-bom-structure slices 1-2)  (CHR-Nexus only)
--   นนท์ ขอ: ให้แต่ละขั้นตอนใน ROUTING เลือก "ชนิดขั้นตอน" ได้ (เบิกเหล็ก > PART B > STORE > PART A > ผู้รับจ้าง > ประกอบ > QI > SHIPPING > ส่งลูกค้า)
--            และเก็บข้อมูลกระบวนการ (ระยะทาง, cycle time, ไดส์, WI, จำนวนต่อกล่อง, STOCK, ผู้รับจ้าง, lead time, ผู้รับผิดชอบ)
--            เพื่อให้หน้า BOM วาด process flow ตั้งแต่เบิกเหล็กถึงส่งลูกค้า. Kanban ของแต่ละขั้น (KanbanType / KanbanID) ยังเหมือนเดิม ไม่แตะ
--   Bom.Steps + StepKind / DistanceM / CycleSec / DieNo / WiNo / BoxQty / StockID / Supplier / LeadDays / OwnerUser (ทุกคอลัมน์ NULL ได้)
--   add-only: ไม่ UPDATE / DELETE แถวเดิม · Nexus.Permissions ไม่ถูกแตะ
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ข้ามคอลัมน์ที่มีแล้ว) · dry-run: ครอบด้วย BEGIN TRAN ... ROLLBACK
--   Rollback: 167_Bom_Step_Kinds_rollback.sql (ลบเฉพาะ constraint + คอลัมน์ที่สคริปต์นี้เพิ่ม)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Bom.Steps', N'U') IS NULL OR OBJECT_ID(N'Nexus.Stocks', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 138 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Bom.Steps', N'StepKind') IS NULL
    ALTER TABLE Bom.Steps ADD StepKind VARCHAR(12) NULL CONSTRAINT CK_Bom_Steps_StepKind
        CHECK (StepKind IN ('WITHDRAW', 'PARTB', 'STORE', 'PARTA', 'SUBCON', 'ASSY', 'QI', 'SHIPPING', 'DELIVERY'));
IF COL_LENGTH(N'Bom.Steps', N'DistanceM') IS NULL
    ALTER TABLE Bom.Steps ADD DistanceM DECIMAL(9,2) NULL CONSTRAINT CK_Bom_Steps_DistanceM CHECK (DistanceM >= 0);
IF COL_LENGTH(N'Bom.Steps', N'CycleSec') IS NULL
    ALTER TABLE Bom.Steps ADD CycleSec DECIMAL(9,2) NULL CONSTRAINT CK_Bom_Steps_CycleSec CHECK (CycleSec >= 0);
IF COL_LENGTH(N'Bom.Steps', N'DieNo') IS NULL ALTER TABLE Bom.Steps ADD DieNo NVARCHAR(50) NULL;
IF COL_LENGTH(N'Bom.Steps', N'WiNo') IS NULL ALTER TABLE Bom.Steps ADD WiNo NVARCHAR(50) NULL;
IF COL_LENGTH(N'Bom.Steps', N'BoxQty') IS NULL
    ALTER TABLE Bom.Steps ADD BoxQty INT NULL CONSTRAINT CK_Bom_Steps_BoxQty CHECK (BoxQty > 0);
IF COL_LENGTH(N'Bom.Steps', N'StockID') IS NULL
    ALTER TABLE Bom.Steps ADD StockID INT NULL CONSTRAINT FK_Bom_Steps_Stock FOREIGN KEY REFERENCES Nexus.Stocks (StockID);
IF COL_LENGTH(N'Bom.Steps', N'Supplier') IS NULL ALTER TABLE Bom.Steps ADD Supplier NVARCHAR(100) NULL;
IF COL_LENGTH(N'Bom.Steps', N'LeadDays') IS NULL
    ALTER TABLE Bom.Steps ADD LeadDays DECIMAL(6,1) NULL CONSTRAINT CK_Bom_Steps_LeadDays CHECK (LeadDays >= 0);
IF COL_LENGTH(N'Bom.Steps', N'OwnerUser') IS NULL ALTER TABLE Bom.Steps ADD OwnerUser NVARCHAR(50) NULL;   -- Nexus.Users.UserID (checked by the API)
GO
SELECT (SELECT COUNT(1) FROM sys.columns WHERE object_id = OBJECT_ID(N'Bom.Steps')) AS BomStepsColumns, (SELECT COUNT(1) FROM Bom.Steps) AS BomSteps;
GO
SET NOEXEC OFF;
GO
