-- ============================================================================
-- 138_Bom_Routing.sql : MASTER DATA > PRODUCT STRUCTURE (BOM) v1 - one BOM per part with an ordered ROUTING  (CHR-Nexus only)
--   Bom.Products  : one row per Nexus.Parts part (PartID UNIQUE)
--   Bom.Steps     : routing steps (SeqNo order) - KanbanType / Machine / Material / PartB / Process / Output WIP|FG / Condition
--   Bom.StepLines : detail lines per step
--   add-only: new schema + 3 new tables, no existing object is changed. Nexus.Permissions is NOT touched (rights = PpSetup).
--   Safe to re-run. Rollback: 138_Bom_Routing_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Nexus.Parts', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF SCHEMA_ID(N'Bom') IS NULL EXEC (N'CREATE SCHEMA Bom');
GO
IF OBJECT_ID(N'Bom.Products', N'U') IS NULL
BEGIN
    CREATE TABLE Bom.Products (
        BomID     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Bom_Products PRIMARY KEY,
        PartID    INT NOT NULL CONSTRAINT UQ_Bom_Products_Part UNIQUE,
        Customer  NVARCHAR(50)  NULL,
        Remark    NVARCHAR(500) NULL,
        IsActive  BIT NOT NULL CONSTRAINT DF_Bom_Products_Active DEFAULT 1,
        CreatedBy NVARCHAR(50) NULL,
        CreatedAt DATETIME NOT NULL CONSTRAINT DF_Bom_Products_Created DEFAULT GETDATE(),
        UpdatedBy NVARCHAR(50) NULL,
        UpdatedAt DATETIME NULL,
        CONSTRAINT FK_Bom_Products_Part FOREIGN KEY (PartID) REFERENCES Nexus.Parts (PartID)
    );
    PRINT N'Bom.Products created';
END
GO
IF OBJECT_ID(N'Bom.Steps', N'U') IS NULL
BEGIN
    CREATE TABLE Bom.Steps (
        StepID     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Bom_Steps PRIMARY KEY,
        BomID      INT NOT NULL,
        SeqNo      INT NOT NULL,
        KanbanType VARCHAR(20)    NULL,
        Machine    NVARCHAR(100)  NULL,
        Material   NVARCHAR(100)  NULL,
        PartB      NVARCHAR(100)  NULL,
        Process    NVARCHAR(100)  NULL,
        Output     VARCHAR(10) NOT NULL CONSTRAINT DF_Bom_Steps_Output DEFAULT 'WIP',
        Condition  NVARCHAR(1000) NULL,
        Remark     NVARCHAR(500)  NULL,
        CONSTRAINT FK_Bom_Steps_Product FOREIGN KEY (BomID) REFERENCES Bom.Products (BomID) ON DELETE CASCADE,
        CONSTRAINT CK_Bom_Steps_Output CHECK (Output IN ('WIP', 'FG'))
    );
    CREATE INDEX IX_Bom_Steps_Bom ON Bom.Steps (BomID, SeqNo);
    PRINT N'Bom.Steps created';
END
GO
IF OBJECT_ID(N'Bom.StepLines', N'U') IS NULL
BEGIN
    CREATE TABLE Bom.StepLines (
        LineID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Bom_StepLines PRIMARY KEY,
        StepID INT NOT NULL,
        SeqNo  INT NOT NULL,
        Detail NVARCHAR(500) NOT NULL,
        CONSTRAINT FK_Bom_StepLines_Step FOREIGN KEY (StepID) REFERENCES Bom.Steps (StepID) ON DELETE CASCADE
    );
    CREATE INDEX IX_Bom_StepLines_Step ON Bom.StepLines (StepID, SeqNo);
    PRINT N'Bom.StepLines created';
END
GO
SELECT (SELECT COUNT(1) FROM Bom.Products) AS Products, (SELECT COUNT(1) FROM Bom.Steps) AS Steps, (SELECT COUNT(1) FROM Bom.StepLines) AS Lines;
GO
SET NOEXEC OFF;
GO
