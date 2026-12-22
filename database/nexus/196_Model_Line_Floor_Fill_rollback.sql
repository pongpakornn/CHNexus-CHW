-- ============================================================================
-- 196_Model_Line_Floor_Fill_rollback.sql : removes what script 196 added (CHR-Nexus only)
--   Safe to re-run. @Commit = 0 -> dry-run.
--   CHANGED: items coloured WALKWAY go back to YELLOW (floor items need a colour) so the 9-value CHECK can return.
--   BEFORE USE: changes existing rows -> ask นนท์ first and run the BACKUP script (Bak_ModelItems_<yyyymmdd>); FLOOR_FILL.glb rows stay (hide them in LAYOUT); restart the API afterwards (WALKWAY check is cached).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'Color') IS NULL
   OR NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ModelItems_Color' AND definition LIKE N'%WALKWAY%')
BEGIN PRINT N'196 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @recolored INT = 0;
BEGIN TRAN;
UPDATE Master.ModelItems SET Color = N'YELLOW' WHERE Color = N'WALKWAY';
SET @recolored = @@ROWCOUNT;
IF OBJECT_ID(N'Master.CK_ModelItems_Color', N'C') IS NOT NULL ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_Color;
ALTER TABLE Master.ModelItems ADD CONSTRAINT CK_ModelItems_Color
    CHECK (Color IN (N'YELLOW', N'ORANGE', N'WHITE', N'RED', N'BLUE', N'GREEN', N'HAZARD', N'BLACK', N'GREY'));
SELECT @recolored AS items_recolored, (SELECT COUNT(*) FROM Master.ModelItems) AS items_left;
IF @Commit = 1 BEGIN COMMIT; PRINT N'196 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'196 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
