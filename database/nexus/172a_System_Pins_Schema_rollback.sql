-- ============================================================================
-- 172a_System_Pins_Schema_rollback.sql : undo 172a (non-CHR DBs). REFUSES if Master.SystemPins has any row - never loses data.
-- Do NOT run on CHR-Nexus (use 172_System_Pins_rollback.sql there). @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @t INT = 0;
IF OBJECT_ID(N'Master.SystemPins', N'U') IS NOT NULL
    EXEC sp_executesql N'SELECT @c = COUNT(1) FROM Master.SystemPins', N'@c INT OUTPUT', @c = @t OUTPUT;
IF @t > 0
BEGIN RAISERROR(N'Master.SystemPins has rows - nothing was changed (refusing to lose data)', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;
DROP TABLE IF EXISTS Master.SystemPins;
IF @Commit = 1 BEGIN COMMIT; PRINT N'172a rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'172a rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
