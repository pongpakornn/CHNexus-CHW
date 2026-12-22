-- ============================================================================
-- 171_Model_Line_Master.sql : MASTER DATA > MODEL LINE - zones, groups, machines, points of use and flows on the plant model  (CHR-Nexus only)
--   นนท์ ขอ: เปลี่ยน Zone & Station เป็น MODEL LINE ให้เป็น Master ตัวเดียวของทั้งระบบ · กำหนด Zone / Group บนโมเดลแล้วรู้ว่ามีเครื่องไหนบ้าง
--            ปักจุดการใช้งาน (Point) และลากเส้น Flow (ทึบ = งานหลัก, ประ = ทางเสริม / ส่งกลับ / Kanban) · ระบบอื่นดึงไปใช้ในรูปแบบของตัวเอง ไม่แย่งกัน
--   เปลี่ยนอะไร: ตารางใหม่ 6 ตาราง (schema Master) · add-only ไม่ INSERT / UPDATE / DELETE แถวเดิม
--            ZONE / WORKSTATION / FINAL เดิม (script 74) ใช้ต่อเหมือนเดิม รหัสไม่เปลี่ยน · Master.Machines.MachineZone ไม่ถูกแตะ
--     Master.ZoneModels      1 แถวต่อ Zone ที่กำหนดบนโมเดลแล้ว · Revision +1 ทุกครั้งที่บันทึก (กันแก้ทับกัน)
--     Master.ZoneAreas       กรอบพื้นที่บนพื้น (เมตร) · StationID = Group (WORKSTATION เดิม) ไม่มี = ทั้ง Zone
--     Master.ZoneMachines    เครื่องใน Zone · ModelID = id ในโมเดล · Source AREA (อยู่ในกรอบ) / ADD (เพิ่มเอง) / REMOVE (เอาออกจากกรอบ) · 1 เครื่อง = 1 Zone
--     Master.ZonePoints      จุดการใช้งานที่ปักบนพื้น (WORK / IN / OUT / STORE / QC / FINAL / OTHER)
--     Master.ZoneFlows       เส้น Flow ของ Zone (SOLID / DASH + สี) · Master.ZoneFlowPoints = จุดตามลำดับของเส้น (จุดที่เป็นเครื่องเก็บ ModelID)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ตารางที่มีแล้วข้าม)
--            @Commit = 0 -> dry-run (สร้างแล้ว ROLLBACK แสดงจำนวนตาราง) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = สร้างจริง
--   Rollback: 171_Model_Line_Master_rollback.sql (ทิ้งเฉพาะ 6 ตารางนี้ = พื้นที่ / จุด / Flow ที่วาดไว้หาย · Zone และ Workstation เดิมอยู่ครบ)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Master.ProductionZones', N'U') IS NULL OR OBJECT_ID(N'Master.Workstations', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 74 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @before INT = (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'Master') AND name IN (N'ZoneModels', N'ZoneAreas', N'ZoneMachines', N'ZonePoints', N'ZoneFlows', N'ZoneFlowPoints'));
BEGIN TRAN;

IF OBJECT_ID(N'Master.ZoneModels', N'U') IS NULL
    CREATE TABLE Master.ZoneModels
    (
        ZoneID      INT           NOT NULL CONSTRAINT PK_ZoneModels PRIMARY KEY
                                           CONSTRAINT FK_ZoneModels_Zone REFERENCES Master.ProductionZones (ZoneID) ON DELETE CASCADE,
        Revision    INT           NOT NULL CONSTRAINT DF_ZoneModels_Revision DEFAULT (1) CONSTRAINT CK_ZoneModels_Revision CHECK (Revision >= 1),
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneModels_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneModels_Updated DEFAULT (GETDATE())
    );

-- one cascade path per table: ProductionZones > ZoneModels > child (Workstations has no cascade from its zone, so SET NULL from it is allowed)
IF OBJECT_ID(N'Master.ZoneAreas', N'U') IS NULL
    CREATE TABLE Master.ZoneAreas
    (
        AreaID      INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ZoneAreas PRIMARY KEY,
        ZoneID      INT           NOT NULL CONSTRAINT FK_ZoneAreas_Model REFERENCES Master.ZoneModels (ZoneID) ON DELETE CASCADE,
        StationID   INT           NULL CONSTRAINT FK_ZoneAreas_Station REFERENCES Master.Workstations (StationID) ON DELETE SET NULL,
        X0          FLOAT         NOT NULL,          -- metres, +X = true west, +Z = true north (model-line/catalog.ts)
        X1          FLOAT         NOT NULL,
        Z0          FLOAT         NOT NULL,
        Z1          FLOAT         NOT NULL,
        SortNo      INT           NOT NULL CONSTRAINT DF_ZoneAreas_Sort DEFAULT (0),
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneAreas_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneAreas_Updated DEFAULT (GETDATE()),
        CONSTRAINT CK_ZoneAreas_Box CHECK (X0 < X1 AND Z0 < Z1)
    );
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ZoneAreas_Zone' AND object_id = OBJECT_ID(N'Master.ZoneAreas'))
    CREATE INDEX IX_ZoneAreas_Zone ON Master.ZoneAreas (ZoneID);

IF OBJECT_ID(N'Master.ZoneMachines', N'U') IS NULL
    CREATE TABLE Master.ZoneMachines
    (
        ZoneMachineID INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ZoneMachines PRIMARY KEY,
        ZoneID      INT           NOT NULL CONSTRAINT FK_ZoneMachines_Model REFERENCES Master.ZoneModels (ZoneID) ON DELETE CASCADE,
        StationID   INT           NULL CONSTRAINT FK_ZoneMachines_Station REFERENCES Master.Workstations (StationID) ON DELETE SET NULL,
        ModelID     NVARCHAR(80)  NOT NULL,          -- machine id in the plant model
        MachineCode NVARCHAR(50)  NULL,              -- Master.Machines code, NULL = not registered there
        Source      NVARCHAR(10)  NOT NULL CONSTRAINT CK_ZoneMachines_Source CHECK (Source IN (N'AREA', N'ADD', N'REMOVE')),
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneMachines_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneMachines_Updated DEFAULT (GETDATE()),
        CONSTRAINT UX_ZoneMachines_ZoneModel UNIQUE (ZoneID, ModelID)
    );
-- 1 machine = 1 zone (REMOVE rows only say "not in this zone")
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_ZoneMachines_Model' AND object_id = OBJECT_ID(N'Master.ZoneMachines'))
    CREATE UNIQUE INDEX UX_ZoneMachines_Model ON Master.ZoneMachines (ModelID) WHERE Source <> N'REMOVE';

IF OBJECT_ID(N'Master.ZonePoints', N'U') IS NULL
    CREATE TABLE Master.ZonePoints
    (
        PointID     INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ZonePoints PRIMARY KEY,
        ZoneID      INT           NOT NULL CONSTRAINT FK_ZonePoints_Model REFERENCES Master.ZoneModels (ZoneID) ON DELETE CASCADE,
        StationID   INT           NULL CONSTRAINT FK_ZonePoints_Station REFERENCES Master.Workstations (StationID) ON DELETE SET NULL,
        PointName   NVARCHAR(100) NOT NULL,
        PointType   NVARCHAR(10)  NOT NULL CONSTRAINT CK_ZonePoints_Type CHECK (PointType IN (N'WORK', N'IN', N'OUT', N'STORE', N'QC', N'FINAL', N'OTHER')),
        X           FLOAT         NOT NULL,
        Z           FLOAT         NOT NULL,
        SortNo      INT           NOT NULL CONSTRAINT DF_ZonePoints_Sort DEFAULT (0),
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ZonePoints_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ZonePoints_Updated DEFAULT (GETDATE())
    );
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ZonePoints_Zone' AND object_id = OBJECT_ID(N'Master.ZonePoints'))
    CREATE INDEX IX_ZonePoints_Zone ON Master.ZonePoints (ZoneID);

IF OBJECT_ID(N'Master.ZoneFlows', N'U') IS NULL
    CREATE TABLE Master.ZoneFlows
    (
        FlowID      INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ZoneFlows PRIMARY KEY,
        ZoneID      INT           NOT NULL CONSTRAINT FK_ZoneFlows_Model REFERENCES Master.ZoneModels (ZoneID) ON DELETE CASCADE,
        FlowName    NVARCHAR(100) NOT NULL,
        LineStyle   NVARCHAR(10)  NOT NULL CONSTRAINT DF_ZoneFlows_Style DEFAULT (N'SOLID') CONSTRAINT CK_ZoneFlows_Style CHECK (LineStyle IN (N'SOLID', N'DASH')),
        Color       NVARCHAR(7)   NOT NULL CONSTRAINT CK_ZoneFlows_Color CHECK (Color LIKE N'#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
        SortNo      INT           NOT NULL,
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneFlows_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneFlows_Updated DEFAULT (GETDATE()),
        CONSTRAINT UX_ZoneFlows_Sort UNIQUE (ZoneID, SortNo)
    );

IF OBJECT_ID(N'Master.ZoneFlowPoints', N'U') IS NULL
    CREATE TABLE Master.ZoneFlowPoints
    (
        FlowPointID INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ZoneFlowPoints PRIMARY KEY,
        FlowID      INT           NOT NULL CONSTRAINT FK_ZoneFlowPoints_Flow REFERENCES Master.ZoneFlows (FlowID) ON DELETE CASCADE,
        Seq         INT           NOT NULL,
        ModelID     NVARCHAR(80)  NULL,              -- set = the point sits on this machine (follows it when it moves)
        X           FLOAT         NOT NULL,
        Z           FLOAT         NOT NULL,
        Label       NVARCHAR(100) NULL,
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneFlowPoints_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ZoneFlowPoints_Updated DEFAULT (GETDATE()),
        CONSTRAINT UX_ZoneFlowPoints_Seq UNIQUE (FlowID, Seq)
    );

SELECT @before AS tables_before, COUNT(*) AS tables_after,
       (SELECT COUNT(*) FROM Master.ProductionZones) AS zones_unchanged, (SELECT COUNT(*) FROM Master.Workstations) AS stations_unchanged
FROM sys.tables WHERE schema_id = SCHEMA_ID(N'Master') AND name IN (N'ZoneModels', N'ZoneAreas', N'ZoneMachines', N'ZonePoints', N'ZoneFlows', N'ZoneFlowPoints');
-- the API saves with OPENJSON (needs compatibility level 130 or higher)
SELECT compatibility_level AS compat_level_need_130 FROM sys.databases WHERE database_id = DB_ID();

IF @Commit = 1 BEGIN COMMIT; PRINT N'171 COMMITTED: Model Line master tables ready'; END
ELSE BEGIN ROLLBACK; PRINT N'171 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
