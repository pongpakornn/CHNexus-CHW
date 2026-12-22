-- ============================================================================
-- 171_Model_Line_Master_rollback.sql : removes only the 6 tables script 171 added (CHR-Nexus only)
--   Safe to re-run. Drawn areas, machines in zones, points of use and flows are LOST (back up Master.Zone* first if any row count below is not 0).
--   Zones, workstations, FINAL points, machines and every Kanban / BOM row stay as they are. @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
SELECT t.name AS table_to_drop, SUM(p.rows) AS rows_lost
FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
WHERE t.schema_id = SCHEMA_ID(N'Master') AND t.name IN (N'ZoneModels', N'ZoneAreas', N'ZoneMachines', N'ZonePoints', N'ZoneFlows', N'ZoneFlowPoints')
GROUP BY t.name;
BEGIN TRAN;
DROP TABLE IF EXISTS Master.ZoneFlowPoints;
DROP TABLE IF EXISTS Master.ZoneFlows;
DROP TABLE IF EXISTS Master.ZonePoints;
DROP TABLE IF EXISTS Master.ZoneMachines;
DROP TABLE IF EXISTS Master.ZoneAreas;
DROP TABLE IF EXISTS Master.ZoneModels;
IF @Commit = 1 BEGIN COMMIT; PRINT N'171 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'171 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
