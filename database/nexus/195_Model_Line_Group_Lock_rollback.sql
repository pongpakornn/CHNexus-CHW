-- ============================================================================
-- 195_Model_Line_Group_Lock_rollback.sql : removes what script 195 added (CHR-Nexus only)
--   Safe to re-run. @Commit = 0 -> dry-run.
--   LOST: every group / lock / label set in LAYOUT (columns GroupID, IsLocked, Label are dropped).
--   CHANGED: items coloured BLACK / GREY go back to no colour (NULL) so the old 7-value CHECK can return;
--            floor frames / lines among them (Color is required there) become YELLOW.
--   NOT removed: thumbnail files TL_*.png in the "3D Machine Model" folder (delete them by hand if wanted).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'Color') IS NULL
   OR (COL_LENGTH(N'Master.ModelItems', N'IsLocked') IS NULL AND NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ModelItems_Color' AND definition LIKE N'%GREY%'))
BEGIN PRINT N'195 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @recolored INT = 0, @grouped INT = 0;
BEGIN TRAN;
IF COL_LENGTH(N'Master.ModelItems', N'IsLocked') IS NOT NULL
BEGIN
    EXEC sp_executesql N'SELECT @n = COUNT(*) FROM Master.ModelItems WHERE GroupID IS NOT NULL OR IsLocked = 1 OR Label IS NOT NULL;', N'@n INT OUTPUT', @n = @grouped OUTPUT;
    ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_GroupID, DF_ModelItems_IsLocked, CK_ModelItems_Label;
    ALTER TABLE Master.ModelItems DROP COLUMN GroupID, IsLocked, Label;
END
UPDATE Master.ModelItems SET Color = CASE WHEN FileName IN (N'FLOOR_FRAME.glb', N'FLOOR_LINE.glb') THEN N'YELLOW' ELSE NULL END
WHERE Color IN (N'BLACK', N'GREY');
SET @recolored = @@ROWCOUNT;
IF OBJECT_ID(N'Master.CK_ModelItems_Color', N'C') IS NOT NULL ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_Color;
ALTER TABLE Master.ModelItems ADD CONSTRAINT CK_ModelItems_Color
    CHECK (Color IN (N'YELLOW', N'ORANGE', N'WHITE', N'RED', N'BLUE', N'GREEN', N'HAZARD'));
SELECT @grouped AS items_with_group_lock_label_lost, @recolored AS items_recolored, (SELECT COUNT(*) FROM Master.ModelItems) AS items_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'195 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'195 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
