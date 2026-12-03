-- ============================================================================
-- 128_Kanban_Problem_Reasons_rollback.sql : undo 128 (CHR-Nexus only) - reason links on NG / mode logs are lost (text in Reason / ActivityLog stays)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.CardMoves', N'ReasonID') IS NOT NULL ALTER TABLE Kanban.CardMoves DROP COLUMN ReasonID;
IF COL_LENGTH(N'Kanban.WorkLogs', N'ReasonID') IS NOT NULL ALTER TABLE Kanban.WorkLogs DROP COLUMN ReasonID;
IF COL_LENGTH(N'Kanban.PointState', N'ReasonID') IS NOT NULL ALTER TABLE Kanban.PointState DROP COLUMN ReasonID;
IF OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NOT NULL DROP TABLE Kanban.ProblemReasons;
GO
SET NOEXEC OFF;
GO
