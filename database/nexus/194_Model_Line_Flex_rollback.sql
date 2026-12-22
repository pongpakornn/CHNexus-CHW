-- ============================================================================
-- 194_Model_Line_Flex_rollback.sql : removes what script 194 added (CHR-Nexus only)
--   Safe to re-run. @Commit = 0 -> dry-run.
--   LOST: every floor frame / floor line on the plant (rows FLOOR_FRAME.glb / FLOOR_LINE.glb are deleted: without their size they cannot be drawn),
--         every custom tool (Master.ModelTools). Items on the plant that use an imported tool (TL_*.glb) keep their row but are no longer drawn.
--   NOT removed: the uploaded files TL_*.glb in the "3D Machine Model" folder (delete them by hand if wanted).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR (COL_LENGTH(N'Master.ModelItems', N'LineW') IS NULL AND OBJECT_ID(N'Master.ModelTools', N'U') IS NULL)
BEGIN PRINT N'194 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @floor INT = 0, @tools INT = 0;
BEGIN TRAN;
IF COL_LENGTH(N'Master.ModelItems', N'LineW') IS NOT NULL
BEGIN
    DELETE FROM Master.ModelItems WHERE FileName IN (N'FLOOR_FRAME.glb', N'FLOOR_LINE.glb');
    SET @floor = @@ROWCOUNT;
    ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_W, CK_ModelItems_D, CK_ModelItems_LineW, CK_ModelItems_Color;
    ALTER TABLE Master.ModelItems DROP COLUMN W, D, LineW, Color;
END
IF OBJECT_ID(N'Master.ModelTools', N'U') IS NOT NULL
BEGIN
    EXEC sp_executesql N'SELECT @n = COUNT(*) FROM Master.ModelTools;', N'@n INT OUTPUT', @n = @tools OUTPUT;
    DROP TABLE Master.ModelTools;
END
SELECT @floor AS floor_items_deleted, @tools AS tools_lost, (SELECT COUNT(*) FROM Master.ModelItems) AS items_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'194 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'194 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
