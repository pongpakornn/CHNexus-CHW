-- ============================================================================
-- 178_Zone_Area_Shape_rollback.sql : removes the column script 178 added (CHR-Nexus only)
--   Safe to re-run. Shapes are LOST: every area becomes the plain rectangle X0..Z1 (the box that was kept around its shape). No rows are deleted. @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ZoneAreas', N'Shape') IS NULL
BEGIN PRINT N'178 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @lost INT;
BEGIN TRAN;
EXEC sp_executesql N'SELECT @n = COUNT(*) FROM Master.ZoneAreas WHERE Shape IS NOT NULL;', N'@n INT OUTPUT', @n = @lost OUTPUT;
ALTER TABLE Master.ZoneAreas DROP COLUMN Shape;
SELECT @lost AS shapes_lost, (SELECT COUNT(*) FROM Master.ZoneAreas) AS areas_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'178 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'178 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
