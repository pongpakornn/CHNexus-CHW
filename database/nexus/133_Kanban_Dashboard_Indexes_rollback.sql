/* CHR-Nexus 133 rollback: drop the dashboard date indexes (data is not touched). */
SET NOCOUNT ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database.', 16, 1); RETURN; END;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'Kanban.WorkLogs') AND name = N'IX_WorkLogs_CreatedAt') DROP INDEX IX_WorkLogs_CreatedAt ON Kanban.WorkLogs;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'Kanban.CardMoves') AND name = N'IX_CardMoves_CreatedAt') DROP INDEX IX_CardMoves_CreatedAt ON Kanban.CardMoves;
PRINT N'133 rollback done';
