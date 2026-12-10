-- ============================================================================
-- 82_Zones_From_Workload.sql : Zone master = the units of PRODUCTION PLAN > WORKLOAD  (CHR-Nexus only)
--   นนท์ 2026-11-28: Zone comes from Capacity / Workload (หน่วยงาน = Zone, grouped by แผนก) and is the central
--   master for the production-order process (Kanban flows use the zone code).
--   1) Master.ProductionZones + Division (แผนก) + SortNo
--   2) 11 zones = Workload rows (frontend/src/app/(app)/pp/capacity/workload/wl.ts WL_ROWS), code = Workload key
--   3) the 61 machine-group zones of script 76 (DEPT-GROUP, e.g. PRESS1-GROUP 1) become WORKSTATIONS of their
--      department zone (code and sub-group name kept), then those old zones are removed
--      - only zones created by SCRIPT76 that have no workstation and no Kanban flow / order step
--      - checked 2026-11-28: none of them was used (0 workstations, 0 flow steps, 0 order steps)
--   Safe to re-run.
-- Rollback: 82_Zones_From_Workload_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Master.ProductionZones', N'Division') IS NULL ALTER TABLE Master.ProductionZones ADD Division NVARCHAR(100) NULL;
IF COL_LENGTH(N'Master.ProductionZones', N'SortNo') IS NULL ALTER TABLE Master.ProductionZones ADD SortNo INT NULL;
GO
DECLARE @z TABLE (Code NVARCHAR(50), Name NVARCHAR(200), Division NVARCHAR(100), SortNo INT);
INSERT INTO @z VALUES
 (N'TPS',       N'วางแผนการผลิตและTPS',   N'แผนกบริหารการผลิตและโลจิสติกส์', 10),
 (N'DELIVERY',  N'จัดส่งและส่งมอบ',         N'แผนกบริหารการผลิตและโลจิสติกส์', 20),
 (N'QA',        N'ประกันคุณภาพและมาตรฐาน', N'แผนกบริหารคุณภาพ',              30),
 (N'QC',        N'ควบคุมคุณภาพ',           N'แผนกบริหารคุณภาพ',              40),
 (N'PRESS1',    N'ปั๊ม 1',                  N'แผนกผลิต 1',                    50),
 (N'PRESS2',    N'ปั๊ม 2',                  N'แผนกผลิต 1',                    60),
 (N'ASSEMBLY',  N'ประกอบ',                 N'แผนกผลิต 1',                    70),
 (N'DIE',       N'บำรุงรักษาแม่พิมพ์',      N'แผนกผลิต 1',                    80),
 (N'PIPEPART',  N'ชิ้นส่วนท่อ',              N'แผนกผลิต 2',                    90),
 (N'PIPEASSY',  N'ประกอบท่อ',               N'แผนกผลิต 2',                   100),
 (N'PAINTPART', N'ชิ้นส่วนสี',               N'แผนกผลิต 2',                   110);

BEGIN TRAN;
    -- 1) Workload units as zones (existing code = keep its name, fill only an empty division / sort)
    INSERT INTO Master.ProductionZones (ZoneCode, ZoneName, Division, SortNo, Status, CreatedBy, UpdatedBy)
    SELECT x.Code, x.Name, x.Division, x.SortNo, N'ACTIVE', N'SCRIPT82', N'SCRIPT82'
    FROM @z x WHERE NOT EXISTS (SELECT 1 FROM Master.ProductionZones p WHERE p.ZoneCode = x.Code);
    DECLARE @zones INT = @@ROWCOUNT;
    UPDATE p SET Division = x.Division, SortNo = x.SortNo
    FROM Master.ProductionZones p JOIN @z x ON x.Code = p.ZoneCode WHERE p.Division IS NULL;

    -- 2) machine groups (script 76 zones DEPT-GROUP) -> workstations of the DEPT zone
    INSERT INTO Master.Workstations (ZoneID, StationCode, StationName, MachineCode, Operators, Status, CreatedBy, UpdatedBy)
    SELECT d.ZoneID, o.ZoneCode, o.ZoneName, NULL, 1, o.Status, N'SCRIPT82', N'SCRIPT82'
    FROM Master.ProductionZones o
    JOIN Master.ProductionZones d ON d.ZoneCode = LEFT(o.ZoneCode, CHARINDEX(N'-', o.ZoneCode) - 1)
    WHERE o.CreatedBy = N'SCRIPT76' AND CHARINDEX(N'-', o.ZoneCode) > 1
      AND NOT EXISTS (SELECT 1 FROM Master.Workstations w WHERE w.StationCode = o.ZoneCode);
    DECLARE @stations INT = @@ROWCOUNT;

    -- 3) remove the old group zones that were moved and are not used anywhere
    DELETE o FROM Master.ProductionZones o
    WHERE o.CreatedBy = N'SCRIPT76'
      AND EXISTS (SELECT 1 FROM Master.Workstations w WHERE w.StationCode = o.ZoneCode AND w.ZoneID <> o.ZoneID)
      AND NOT EXISTS (SELECT 1 FROM Master.Workstations w WHERE w.ZoneID = o.ZoneID)
      AND (OBJECT_ID(N'Kanban.FlowSteps') IS NULL OR NOT EXISTS (SELECT 1 FROM Kanban.FlowSteps f WHERE f.Zone = o.ZoneCode))
      AND (OBJECT_ID(N'Kanban.OrderSteps') IS NULL OR NOT EXISTS (SELECT 1 FROM Kanban.OrderSteps s WHERE s.Zone = o.ZoneCode));
    DECLARE @removed INT = @@ROWCOUNT;
COMMIT;
SELECT ZonesAdded = @zones, WorkstationsFromGroups = @stations, OldGroupZonesRemoved = @removed;
GO
SET NOEXEC OFF;
