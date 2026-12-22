-- ============================================================================
-- 106_Mifc.sql : PC DIGITAL WORKSPACE > MIFC (Material & Information Flow Chart)  (CHR-Nexus only)
--   PLAN-mifc.md: port of the CHR-MIFC demo. New schema Mifc + 3 new tables, nothing existing changes:
--     Mifc.Charts          one chart (metadata + FlowJson owned by the web canvas), soft delete (IsDeleted)
--     Mifc.ChartHistories  one row per write (created / updated / flowSaved / deleted), flowSaved keeps a FlowJson snapshot
--     Mifc.Tools           TOOLS page rows: override of a built-in symbol / line type (IsBuiltIn = 1) or a custom one
--   CreatedBy / UpdatedBy / ChangedBy = Nexus.Users.UserID (the API shows FullName).
--   Safe to re-run. Rollback: 106_Mifc_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET ANSI_PADDING ON; SET ANSI_WARNINGS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF SCHEMA_ID(N'Mifc') IS NULL EXEC (N'CREATE SCHEMA Mifc AUTHORIZATION dbo');
GO
IF OBJECT_ID(N'Mifc.Charts', N'U') IS NULL
    CREATE TABLE Mifc.Charts
    (
        Id          INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_MifcCharts PRIMARY KEY,
        Code        NVARCHAR(50)   NOT NULL,
        Name        NVARCHAR(200)  NOT NULL,
        LineName    NVARCHAR(200)  NULL,
        PartNo      NVARCHAR(200)  NULL,
        PartName    NVARCHAR(200)  NULL,
        ChartType   NVARCHAR(20)   NOT NULL CONSTRAINT DF_MifcCharts_ChartType DEFAULT (N'Initial')
                                   CONSTRAINT CK_MifcCharts_ChartType CHECK (ChartType IN (N'Initial', N'Before', N'After', N'Future')),
        Status      NVARCHAR(20)   NOT NULL CONSTRAINT DF_MifcCharts_Status DEFAULT (N'Draft')
                                   CONSTRAINT CK_MifcCharts_Status CHECK (Status IN (N'Draft', N'Active')),
        Description NVARCHAR(1000) NULL,
        FlowJson    NVARCHAR(MAX)  NULL,
        NodeCount   INT            NOT NULL CONSTRAINT DF_MifcCharts_NodeCount DEFAULT (0),
        EdgeCount   INT            NOT NULL CONSTRAINT DF_MifcCharts_EdgeCount DEFAULT (0),
        Version     INT            NOT NULL CONSTRAINT DF_MifcCharts_Version DEFAULT (1),
        CreatedBy   NVARCHAR(50)   NOT NULL,
        CreatedAt   DATETIME       NOT NULL CONSTRAINT DF_MifcCharts_CreatedAt DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)   NOT NULL,
        UpdatedAt   DATETIME       NOT NULL CONSTRAINT DF_MifcCharts_UpdatedAt DEFAULT (GETDATE()),
        IsDeleted   BIT            NOT NULL CONSTRAINT DF_MifcCharts_IsDeleted DEFAULT (0)
    );
GO
-- Code is unique among non-deleted charts (soft delete frees the code)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MifcCharts_Code' AND object_id = OBJECT_ID(N'Mifc.Charts'))
    CREATE UNIQUE INDEX UX_MifcCharts_Code ON Mifc.Charts (Code) WHERE IsDeleted = 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MifcCharts_UpdatedAt' AND object_id = OBJECT_ID(N'Mifc.Charts'))
    CREATE INDEX IX_MifcCharts_UpdatedAt ON Mifc.Charts (UpdatedAt DESC) WHERE IsDeleted = 0;
GO
IF OBJECT_ID(N'Mifc.ChartHistories', N'U') IS NULL
    CREATE TABLE Mifc.ChartHistories
    (
        Id        INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_MifcChartHistories PRIMARY KEY,
        ChartId   INT           NOT NULL CONSTRAINT FK_MifcChartHistories_Chart REFERENCES Mifc.Charts (Id) ON DELETE CASCADE,
        Version   INT           NOT NULL,
        Action    NVARCHAR(20)  NOT NULL CONSTRAINT CK_MifcChartHistories_Action CHECK (Action IN (N'created', N'updated', N'flowSaved', N'deleted')),
        FlowJson  NVARCHAR(MAX) NULL,
        ChangedBy NVARCHAR(50)  NOT NULL,
        ChangedAt DATETIME      NOT NULL CONSTRAINT DF_MifcChartHistories_At DEFAULT (GETDATE())
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MifcChartHistories_Chart' AND object_id = OBJECT_ID(N'Mifc.ChartHistories'))
    CREATE INDEX IX_MifcChartHistories_Chart ON Mifc.ChartHistories (ChartId, Id DESC);
GO
IF OBJECT_ID(N'Mifc.Tools', N'U') IS NULL
    CREATE TABLE Mifc.Tools
    (
        Id        INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_MifcTools PRIMARY KEY,
        Kind      NVARCHAR(10)  NOT NULL CONSTRAINT CK_MifcTools_Kind CHECK (Kind IN (N'SYMBOL', N'LINE')),
        ToolKey   NVARCHAR(80)  NOT NULL,
        Name      NVARCHAR(100) NOT NULL,
        Category  NVARCHAR(60)  NULL,
        ImageFile NVARCHAR(100) NULL,
        Props     NVARCHAR(MAX) NULL CONSTRAINT CK_MifcTools_Props CHECK (Props IS NULL OR ISJSON(Props) = 1),
        IsBuiltIn BIT           NOT NULL CONSTRAINT DF_MifcTools_IsBuiltIn DEFAULT (0),
        IsActive  BIT           NOT NULL CONSTRAINT DF_MifcTools_IsActive DEFAULT (1),
        SortNo    INT           NOT NULL CONSTRAINT DF_MifcTools_SortNo DEFAULT (0),
        CreatedBy NVARCHAR(50)  NOT NULL,
        CreatedAt DATETIME      NOT NULL CONSTRAINT DF_MifcTools_CreatedAt DEFAULT (GETDATE()),
        UpdatedBy NVARCHAR(50)  NOT NULL,
        UpdatedAt DATETIME      NOT NULL CONSTRAINT DF_MifcTools_UpdatedAt DEFAULT (GETDATE())
    );
GO
-- one row per key and kind (a symbol and a line type may share a built-in key)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MifcTools_Key' AND object_id = OBJECT_ID(N'Mifc.Tools'))
    CREATE UNIQUE INDEX UX_MifcTools_Key ON Mifc.Tools (Kind, ToolKey);
GO
SELECT s.name AS [Schema], t.name AS [Table], p.rows AS [Rows]
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id
JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
WHERE s.name = N'Mifc' ORDER BY t.name;
GO
SET NOEXEC OFF;
GO
