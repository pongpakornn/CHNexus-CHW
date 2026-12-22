-- ============================================================================
-- 197_Model_Line_Structures_rollback.sql : removes what script 197 added (CHR-Nexus only)
--   Safe to re-run. @Commit = 0 -> dry-run.
--   LOST: every LineStyle / Scale / Layer / H value. MEZZANINE.glb / STAIRS.glb rows STAY but lose their height H (hide / delete them in LAYOUT first).
--   BEFORE USE: drops columns with data -> ask นนท์ first and run the BACKUP script (Bak_ModelItems_<yyyymmdd>); restart the API afterwards (column check is cached).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'LineStyle') IS NULL
BEGIN PRINT N'197 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @used INT = 0;
BEGIN TRAN;
EXEC sp_executesql N'SELECT @n = COUNT(*) FROM Master.ModelItems WHERE LineStyle IS NOT NULL OR Scale IS NOT NULL OR Layer IS NOT NULL OR H IS NOT NULL;', N'@n INT OUTPUT', @n = @used OUTPUT;
ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_LineStyle, CK_ModelItems_Scale, CK_ModelItems_Layer, CK_ModelItems_H;
ALTER TABLE Master.ModelItems DROP COLUMN LineStyle, Scale, Layer, H;
SELECT @used AS items_with_values_lost, (SELECT COUNT(*) FROM Master.ModelItems) AS items_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'197 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'197 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
