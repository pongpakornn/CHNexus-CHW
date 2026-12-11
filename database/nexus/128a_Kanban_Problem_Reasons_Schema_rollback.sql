-- ============================================================================
-- 128a_Kanban_Problem_Reasons_Schema_rollback.sql : undo 128a (non-CHR DBs). REFUSES if any reason row or any ReasonID value exists - never loses data.
-- Do NOT run on CHR-Nexus (use 128_..._rollback.sql there).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @n INT = 0, @t INT;
IF OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NOT NULL
BEGIN EXEC sp_executesql N'SELECT @c = COUNT(1) FROM Kanban.ProblemReasons', N'@c INT OUTPUT', @c = @t OUTPUT; SET @n += @t; END
IF COL_LENGTH(N'Kanban.CardMoves', N'ReasonID') IS NOT NULL
BEGIN EXEC sp_executesql N'SELECT @c = COUNT(1) FROM Kanban.CardMoves WHERE ReasonID IS NOT NULL', N'@c INT OUTPUT', @c = @t OUTPUT; SET @n += @t; END
IF COL_LENGTH(N'Kanban.WorkLogs', N'ReasonID') IS NOT NULL
BEGIN EXEC sp_executesql N'SELECT @c = COUNT(1) FROM Kanban.WorkLogs WHERE ReasonID IS NOT NULL', N'@c INT OUTPUT', @c = @t OUTPUT; SET @n += @t; END
IF COL_LENGTH(N'Kanban.PointState', N'ReasonID') IS NOT NULL
BEGIN EXEC sp_executesql N'SELECT @c = COUNT(1) FROM Kanban.PointState WHERE ReasonID IS NOT NULL', N'@c INT OUTPUT', @c = @t OUTPUT; SET @n += @t; END
IF @n > 0
BEGIN RAISERROR(N'ProblemReasons has rows or ReasonID is in use - nothing was changed (refusing to lose data)', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name IN (N'IX_WorkLogs_CreatedAt', N'IX_CardMoves_CreatedAt') AND object_id IN (OBJECT_ID(N'Kanban.WorkLogs'), OBJECT_ID(N'Kanban.CardMoves')))
BEGIN RAISERROR(N'Roll back 133 first (its indexes include ReasonID) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.CardMoves', N'ReasonID') IS NOT NULL ALTER TABLE Kanban.CardMoves DROP COLUMN ReasonID;
IF COL_LENGTH(N'Kanban.WorkLogs', N'ReasonID') IS NOT NULL ALTER TABLE Kanban.WorkLogs DROP COLUMN ReasonID;
IF COL_LENGTH(N'Kanban.PointState', N'ReasonID') IS NOT NULL ALTER TABLE Kanban.PointState DROP COLUMN ReasonID;
IF OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NOT NULL DROP TABLE Kanban.ProblemReasons;
GO
SET NOEXEC OFF;
GO
