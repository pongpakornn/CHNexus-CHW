-- ============================================================================
-- 91_Lg_Delivery_Schedule.sql : DELIVERY & LOGISTICS > DELIVERY SCHEDULE  (CHR-Nexus only, add-only)
--   LG.DsFiles = one row per import · LG.DsRows = sales Delivery Schedule cells (customer = sheet, 4 kinds PLAN/ACTL/BAL/STOCK, day 1..31)
--   Permission SystemID LG_DELIVERY is code-registered (no rows added to Nexus.Permissions). Safe to re-run.
-- Rollback: 91_Lg_Delivery_Schedule_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF SCHEMA_ID(N'LG') IS NULL EXEC (N'CREATE SCHEMA LG');
GO
IF OBJECT_ID(N'LG.DsFiles', N'U') IS NULL
CREATE TABLE LG.DsFiles (
    FileID       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LG_DsFiles PRIMARY KEY,
    MonthRef     DATE          NOT NULL,
    FileName     NVARCHAR(260) NOT NULL,
    Sheets       NVARCHAR(MAX) NULL,
    Parts        INT           NOT NULL CONSTRAINT DF_LG_DsFiles_Parts DEFAULT 0,
    Cells        INT           NOT NULL CONSTRAINT DF_LG_DsFiles_Cells DEFAULT 0,
    ImportedBy   NVARCHAR(50)  NOT NULL,
    ImportedDate DATETIME      NOT NULL CONSTRAINT DF_LG_DsFiles_Date DEFAULT GETDATE()
);
GO
IF OBJECT_ID(N'LG.DsRows', N'U') IS NULL
CREATE TABLE LG.DsRows (
    MonthRef  DATE          NOT NULL,
    Customer  NVARCHAR(100) NOT NULL,
    PartNo    NVARCHAR(60)  NOT NULL,
    RowKind   VARCHAR(5)    NOT NULL CONSTRAINT CK_LG_DsRows_Kind CHECK (RowKind IN ('PLAN','ACTL','BAL','STOCK')),
    [Day]     TINYINT       NOT NULL CONSTRAINT CK_LG_DsRows_Day CHECK ([Day] BETWEEN 1 AND 31),
    Qty       DECIMAL(18,2) NOT NULL,
    PO        NVARCHAR(60)  NULL,
    OrderQty  DECIMAL(18,2) NULL,
    SortNo    INT           NOT NULL CONSTRAINT DF_LG_DsRows_Sort DEFAULT 0,
    FileID    INT           NOT NULL CONSTRAINT FK_LG_DsRows_File REFERENCES LG.DsFiles(FileID),
    CONSTRAINT PK_LG_DsRows PRIMARY KEY (MonthRef, Customer, SortNo, RowKind, [Day])
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LG_DsFiles_Month' AND object_id = OBJECT_ID(N'LG.DsFiles'))
    CREATE INDEX IX_LG_DsFiles_Month ON LG.DsFiles (MonthRef, FileID DESC);
GO
SELECT DsFiles = OBJECT_ID(N'LG.DsFiles'), DsRows = OBJECT_ID(N'LG.DsRows');
GO
SET NOEXEC OFF;
