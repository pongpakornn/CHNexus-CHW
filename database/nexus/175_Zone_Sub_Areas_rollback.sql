-- ============================================================================
-- 175_Zone_Sub_Areas_rollback.sql : removes the sub zones and the column script 175 added (CHR-Nexus only)
--   Safe to re-run. SUB ZONE boxes (Name set) are DELETED first: without a name they would turn into normal zone areas. Zone areas stay. @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ZoneAreas', N'Name') IS NULL
BEGIN PRINT N'175 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @lost INT;
BEGIN TRAN;
EXEC sp_executesql N'DELETE FROM Master.ZoneAreas WHERE Name IS NOT NULL; SET @n = @@ROWCOUNT;', N'@n INT OUTPUT', @n = @lost OUTPUT;
ALTER TABLE Master.ZoneAreas DROP COLUMN Name;
SELECT @lost AS sub_zones_lost, (SELECT COUNT(*) FROM Master.ZoneAreas) AS areas_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'175 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'175 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
