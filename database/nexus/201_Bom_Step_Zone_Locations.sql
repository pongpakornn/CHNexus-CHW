-- ============================================================================
-- 201_Bom_Step_Zone_Locations.sql : BOM ROUTING step gets ZONE / CUSTOMER / QC POINT + OUTSOURCE locations  (CHR-Nexus only)
--   นนท์ ขอ: ขั้นตอนใน ROUTING เก็บ ZONE ของขั้นตอน, รหัสลูกค้า (ส่งลูกค้า / เบิก FG), จุดตรวจ QC (placeholder)
--            และ OUTSOURCE ระบุ "สถานที่" ได้ 0-10 แห่ง (ZONE + STORE ต่อแห่ง) เก็บในตารางใหม่ Bom.StepLocations
--   Bom.Steps + ZoneCode NVARCHAR(50) / CustomerCode NVARCHAR(20) / PointCode NVARCHAR(100)  (ทุกคอลัมน์ NULL ได้)
--   ตารางใหม่ Bom.StepLocations (StepLocationID PK, StepID FK -> Bom.Steps ON DELETE CASCADE, SeqNo, ZoneCode, StockID NULL FK Nexus.Stocks, CreatedBy, CreatedDate)
--   add-only: ไม่ UPDATE / DELETE แถวเดิม · ขั้นตอนเดิมที่ไม่มีค่าเหล่านี้ยังใช้ได้ตามปกติ
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ข้ามสิ่งที่มีแล้ว) · dry-run: ครอบด้วย BEGIN TRAN ... ROLLBACK
--   Rollback: 201_Bom_Step_Zone_Locations_rollback.sql (ลบตาราง + คอลัมน์ที่สคริปต์นี้เพิ่ม)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Bom.Steps', N'U') IS NULL OR OBJECT_ID(N'Nexus.Stocks', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 138 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Bom.Steps', N'ZoneCode') IS NULL ALTER TABLE Bom.Steps ADD ZoneCode NVARCHAR(50) NULL;
IF COL_LENGTH(N'Bom.Steps', N'CustomerCode') IS NULL ALTER TABLE Bom.Steps ADD CustomerCode NVARCHAR(20) NULL;
IF COL_LENGTH(N'Bom.Steps', N'PointCode') IS NULL ALTER TABLE Bom.Steps ADD PointCode NVARCHAR(100) NULL;
GO
IF OBJECT_ID(N'Bom.StepLocations', N'U') IS NULL
    CREATE TABLE Bom.StepLocations
    (
        StepLocationID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Bom_StepLocations PRIMARY KEY,
        StepID         INT NOT NULL CONSTRAINT FK_Bom_StepLocations_Step FOREIGN KEY REFERENCES Bom.Steps (StepID) ON DELETE CASCADE,
        SeqNo          INT NOT NULL,
        ZoneCode       NVARCHAR(50) NOT NULL,
        StockID        INT NULL CONSTRAINT FK_Bom_StepLocations_Stock FOREIGN KEY REFERENCES Nexus.Stocks (StockID),
        CreatedBy      NVARCHAR(50) NULL,
        CreatedDate    DATETIME NOT NULL CONSTRAINT DF_Bom_StepLocations_Created DEFAULT GETDATE()
    );
GO
IF OBJECT_ID(N'Bom.StepLocations', N'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'Bom.StepLocations') AND name = N'IX_Bom_StepLocations_Step')
    CREATE INDEX IX_Bom_StepLocations_Step ON Bom.StepLocations (StepID, SeqNo);
GO
SELECT (SELECT COUNT(1) FROM sys.columns WHERE object_id = OBJECT_ID(N'Bom.Steps')) AS BomStepsColumns, (SELECT COUNT(1) FROM Bom.Steps) AS BomSteps,
       (SELECT COUNT(1) FROM Bom.StepLocations) AS BomStepLocations;
GO
SET NOEXEC OFF;
GO
