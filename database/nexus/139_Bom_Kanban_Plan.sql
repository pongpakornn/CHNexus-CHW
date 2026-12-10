-- ============================================================================
-- 139_Bom_Kanban_Plan.sql : BOM drives Kanban + PRODUCTION ORDER (PLAN-1209)  (CHR-Nexus only)
--   Bom.Steps      + WithdrawKind / ItemPartID / MotherCoil / CoilNo / Qty / QtyMode / MachineType / ZoneID / StationID
--   Bom.Products   + PerBox (override, NULL = Nexus.Parts.PackSize) / FinalID (FINAL / FG store)
--   Master.Workstations + NextZoneID (a station may hand over to another zone)
--   Kanban.Kanbans + BomID (marks a master auto-made from a BOM) + index
--   ProductionPlan.ProdOrders / ProdOrderKanbans : new tables
--   add-only: no existing row is changed or deleted. Nexus.Permissions is NOT touched (SystemID PP_ORDER is code-registered).
--   Safe to re-run. Rollback: 139_Bom_Kanban_Plan_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Bom.Steps', N'U') IS NULL OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL
   OR OBJECT_ID(N'Master.Workstations', N'U') IS NULL OR OBJECT_ID(N'Master.LineSideStores', N'U') IS NULL OR SCHEMA_ID(N'ProductionPlan') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after scripts 33 / 72 / 74 / 138 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
-- ---------------------------------------------------------------- Bom.Steps
IF COL_LENGTH(N'Bom.Steps', N'WithdrawKind') IS NULL
    ALTER TABLE Bom.Steps ADD WithdrawKind VARCHAR(10) NULL CONSTRAINT CK_Bom_Steps_WKind CHECK (WithdrawKind IN ('MAT', 'COMPONENT', 'SUB', 'FG'));
IF COL_LENGTH(N'Bom.Steps', N'ItemPartID') IS NULL
    ALTER TABLE Bom.Steps ADD ItemPartID INT NULL CONSTRAINT FK_Bom_Steps_ItemPart FOREIGN KEY REFERENCES Nexus.Parts (PartID);
IF COL_LENGTH(N'Bom.Steps', N'MotherCoil') IS NULL ALTER TABLE Bom.Steps ADD MotherCoil NVARCHAR(50) NULL;
IF COL_LENGTH(N'Bom.Steps', N'CoilNo') IS NULL ALTER TABLE Bom.Steps ADD CoilNo NVARCHAR(50) NULL;
IF COL_LENGTH(N'Bom.Steps', N'Qty') IS NULL ALTER TABLE Bom.Steps ADD Qty DECIMAL(18,3) NULL;
IF COL_LENGTH(N'Bom.Steps', N'QtyMode') IS NULL
    ALTER TABLE Bom.Steps ADD QtyMode VARCHAR(10) NULL CONSTRAINT CK_Bom_Steps_QtyMode CHECK (QtyMode IN ('STD', 'CUSTOM'));
IF COL_LENGTH(N'Bom.Steps', N'MachineType') IS NULL ALTER TABLE Bom.Steps ADD MachineType NVARCHAR(50) NULL;
IF COL_LENGTH(N'Bom.Steps', N'ZoneID') IS NULL
    ALTER TABLE Bom.Steps ADD ZoneID INT NULL CONSTRAINT FK_Bom_Steps_Zone FOREIGN KEY REFERENCES Master.ProductionZones (ZoneID);
IF COL_LENGTH(N'Bom.Steps', N'StationID') IS NULL
    ALTER TABLE Bom.Steps ADD StationID INT NULL CONSTRAINT FK_Bom_Steps_Station FOREIGN KEY REFERENCES Master.Workstations (StationID);
GO
-- ---------------------------------------------------------------- Bom.Products
IF COL_LENGTH(N'Bom.Products', N'PerBox') IS NULL
    ALTER TABLE Bom.Products ADD PerBox INT NULL CONSTRAINT CK_Bom_Products_PerBox CHECK (PerBox > 0);
IF COL_LENGTH(N'Bom.Products', N'FinalID') IS NULL
    ALTER TABLE Bom.Products ADD FinalID INT NULL CONSTRAINT FK_Bom_Products_Final FOREIGN KEY REFERENCES Master.LineSideStores (StoreID);
GO
-- ---------------------------------------------------------------- Master.Workstations.NextZoneID
IF COL_LENGTH(N'Master.Workstations', N'NextZoneID') IS NULL
    ALTER TABLE Master.Workstations ADD NextZoneID INT NULL CONSTRAINT FK_Workstations_NextZone FOREIGN KEY REFERENCES Master.ProductionZones (ZoneID);
GO
-- ---------------------------------------------------------------- Kanban.Kanbans.BomID
IF COL_LENGTH(N'Kanban.Kanbans', N'BomID') IS NULL
    ALTER TABLE Kanban.Kanbans ADD BomID INT NULL CONSTRAINT FK_Kanbans_Bom FOREIGN KEY REFERENCES Bom.Products (BomID);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Kanbans_Bom' AND object_id = OBJECT_ID(N'Kanban.Kanbans'))
    CREATE INDEX IX_Kanbans_Bom ON Kanban.Kanbans (BomID);
GO
-- ---------------------------------------------------------------- ProductionPlan.ProdOrders
IF OBJECT_ID(N'ProductionPlan.ProdOrders', N'U') IS NULL
BEGIN
    CREATE TABLE ProductionPlan.ProdOrders (
        OrderID     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ProdOrders PRIMARY KEY,
        OrderNo     NVARCHAR(20) NOT NULL CONSTRAINT UQ_ProdOrders_No UNIQUE,
        BomID       INT NOT NULL CONSTRAINT FK_ProdOrders_Bom FOREIGN KEY REFERENCES Bom.Products (BomID),
        PartID      INT NOT NULL,
        MachineCode NVARCHAR(50) NULL,
        PlanDate    DATE NOT NULL,
        Shift       NVARCHAR(10) NULL CONSTRAINT CK_ProdOrders_Shift CHECK (Shift IN (N'DAY', N'NIGHT')),
        Qty         INT NOT NULL CONSTRAINT CK_ProdOrders_Qty CHECK (Qty > 0),
        PerBox      INT NOT NULL CONSTRAINT CK_ProdOrders_PerBox CHECK (PerBox > 0),
        Status      VARCHAR(12) NOT NULL CONSTRAINT DF_ProdOrders_Status DEFAULT 'PLANNED'
                    CONSTRAINT CK_ProdOrders_Status CHECK (Status IN ('PLANNED', 'RELEASED', 'DONE', 'CANCELLED')),
        Remark      NVARCHAR(300) NULL,
        CreatedBy   NVARCHAR(50) NULL,
        CreatedAt   DATETIME NOT NULL CONSTRAINT DF_ProdOrders_Created DEFAULT GETDATE(),
        UpdatedBy   NVARCHAR(50) NULL,
        UpdatedAt   DATETIME NULL,
        ReleasedBy  NVARCHAR(50) NULL,
        ReleasedAt  DATETIME NULL
    );
    CREATE INDEX IX_ProdOrders_Date ON ProductionPlan.ProdOrders (PlanDate, MachineCode);
    PRINT N'ProductionPlan.ProdOrders created';
END
GO
IF OBJECT_ID(N'ProductionPlan.ProdOrderKanbans', N'U') IS NULL
BEGIN
    CREATE TABLE ProductionPlan.ProdOrderKanbans (
        OrderID       INT NOT NULL CONSTRAINT FK_ProdOrderKanbans_Order FOREIGN KEY REFERENCES ProductionPlan.ProdOrders (OrderID),
        KanbanOrderID INT NOT NULL CONSTRAINT FK_ProdOrderKanbans_KOrder FOREIGN KEY REFERENCES Kanban.Orders (OrderID),
        StepSeq       INT NOT NULL,
        Kind          VARCHAR(4) NOT NULL CONSTRAINT CK_ProdOrderKanbans_Kind CHECK (Kind IN ('PI', 'PW')),
        CONSTRAINT PK_ProdOrderKanbans PRIMARY KEY (OrderID, KanbanOrderID)
    );
    PRINT N'ProductionPlan.ProdOrderKanbans created';
END
GO
SELECT (SELECT COUNT(1) FROM Bom.Steps) AS BomSteps, (SELECT COUNT(1) FROM Bom.Products) AS BomProducts,
       (SELECT COUNT(1) FROM Master.Workstations) AS Stations, (SELECT COUNT(1) FROM Kanban.Kanbans WHERE BomID IS NOT NULL) AS BomKanbans,
       (SELECT COUNT(1) FROM ProductionPlan.ProdOrders) AS ProdOrders, (SELECT COUNT(1) FROM ProductionPlan.ProdOrderKanbans) AS ProdOrderKanbans;
GO
SET NOEXEC OFF;
GO
