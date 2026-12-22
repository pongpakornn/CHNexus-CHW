-- ============================================================================
-- 200_PC_Tp_Routes.sql : PC DIGITAL WORKSPACE > TP-MAN ROUTE (Milk Run Material Delivery Route)  (CHR-Nexus only)
--   นนท์ขอ (2026-12-21): การ์ดระบบ TP-MAN ROUTE กดแล้วเห็น Model Line, ADD ROUTE, เลือกรถ 3 แบบ
--     FORKLIFT / TUGGER 1 CART / TUGGER 2 CARTS (PLAN-tp-route.md)
--   สคริปต์นี้ "เพิ่มอย่างเดียว" (ไม่แก้ / ไม่ลบข้อมูลเดิม):
--     PC.TpRoutes      1 แถว = 1 เส้นทาง (รหัส TR-001.., ชื่อ, รถ, สี, Cycle นาที, หมายเหตุ) ลบ = IsActive 0 (soft)
--     PC.TpRouteStops  จุดจอดของเส้นทาง (Seq, ชื่อ, X/Z เมตรบน Model Line, MapPoint "ZONE/POINT", DwellSec)
--   วิธีใช้ซ้ำ: รันได้ซ้ำ (IF NOT EXISTS) · @Commit = 0 -> dry-run (แสดงผลแล้ว ROLLBACK) · @Commit = 1 -> สร้างจริง
--     รันบน CHR-Nexus ทั้ง .56 และ local (DESKTOP-TJ7525D\SQLEXPRESS)
--   สิทธิ์: SystemID PC_TPROUTE (กำหนดใน PermissionModal กลุ่ม PC DIGITAL WORKSPACE)
--   Rollback: 200_PC_Tp_Routes_rollback.sql (DROP ตาราง -> ข้อมูลหาย: ถามนนท์ + BACKUP ก่อน)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET ANSI_PADDING ON; SET ANSI_WARNINGS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;   -- 0 = dry-run, 1 = apply
BEGIN TRAN;
IF SCHEMA_ID(N'PC') IS NULL EXEC (N'CREATE SCHEMA PC AUTHORIZATION dbo');

IF OBJECT_ID(N'PC.TpRoutes', N'U') IS NULL
    CREATE TABLE PC.TpRoutes
    (
        RouteID     INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_PcTpRoutes PRIMARY KEY,
        RouteCode   NVARCHAR(20)  NOT NULL CONSTRAINT UQ_PcTpRoutes_Code UNIQUE,
        RouteName   NVARCHAR(100) NOT NULL,
        Vehicle     NVARCHAR(10)  NOT NULL CONSTRAINT CK_PcTpRoutes_Vehicle CHECK (Vehicle IN (N'FORKLIFT', N'TUGGER1', N'TUGGER2')),
        Color       NVARCHAR(7)   NOT NULL CONSTRAINT DF_PcTpRoutes_Color DEFAULT (N'#2563eb')
                                  CONSTRAINT CK_PcTpRoutes_Color CHECK (Color LIKE N'#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
        CycleMin    INT           NULL CONSTRAINT CK_PcTpRoutes_Cycle CHECK (CycleMin IS NULL OR CycleMin BETWEEN 1 AND 480),
        Note        NVARCHAR(400) NULL,
        IsActive    BIT           NOT NULL CONSTRAINT DF_PcTpRoutes_IsActive DEFAULT (1),
        CreatedBy   NVARCHAR(50)  NOT NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_PcTpRoutes_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NOT NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_PcTpRoutes_Updated DEFAULT (GETDATE())
    );

IF OBJECT_ID(N'PC.TpRouteStops', N'U') IS NULL
    CREATE TABLE PC.TpRouteStops
    (
        StopID      INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_PcTpRouteStops PRIMARY KEY,
        RouteID     INT           NOT NULL CONSTRAINT FK_PcTpRouteStops_Route REFERENCES PC.TpRoutes (RouteID) ON DELETE CASCADE,
        Seq         INT           NOT NULL,
        StopName    NVARCHAR(60)  NOT NULL,
        X           FLOAT         NOT NULL,
        Z           FLOAT         NOT NULL,
        MapPoint    NVARCHAR(120) NULL,
        DwellSec    INT           NULL CONSTRAINT CK_PcTpRouteStops_Dwell CHECK (DwellSec IS NULL OR DwellSec BETWEEN 0 AND 3600),
        CreatedBy   NVARCHAR(50)  NOT NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_PcTpRouteStops_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NOT NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_PcTpRouteStops_Updated DEFAULT (GETDATE()),
        CONSTRAINT UQ_PcTpRouteStops_Seq UNIQUE (RouteID, Seq)
    );

SELECT N'PC.TpRoutes' AS TableName, OBJECT_ID(N'PC.TpRoutes', N'U') AS ObjId UNION ALL SELECT N'PC.TpRouteStops', OBJECT_ID(N'PC.TpRouteStops', N'U');
IF @Commit = 1 BEGIN COMMIT; PRINT N'200 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'200 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
