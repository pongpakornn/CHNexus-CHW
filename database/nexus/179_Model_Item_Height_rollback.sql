-- ============================================================================
-- 179_Model_Item_Height_rollback.sql : removes the column script 179 added (CHR-Nexus only)
--   Safe to re-run. Heights are LOST: everything that stood on a stack is back on the floor at the same X / Z. No rows are deleted. @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'Y') IS NULL
BEGIN PRINT N'179 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @lost INT;
BEGIN TRAN;
EXEC sp_executesql N'SELECT @n = COUNT(*) FROM Master.ModelItems WHERE Y <> 0;', N'@n INT OUTPUT', @n = @lost OUTPUT;
ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_Y, DF_ModelItems_Y;
ALTER TABLE Master.ModelItems DROP COLUMN Y;
SELECT @lost AS heights_lost, (SELECT COUNT(*) FROM Master.ModelItems) AS items_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'179 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'179 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
