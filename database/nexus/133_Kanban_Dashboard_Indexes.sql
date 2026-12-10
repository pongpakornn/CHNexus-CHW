/* ============================================================================
   CHR-Nexus 133: date indexes for the MANUFACTURING dashboard (Kanban.WorkLogs / Kanban.CardMoves are read by CreatedAt range)
   Add-only, re-runnable. Rollback: 133_Kanban_Dashboard_Indexes_rollback.sql
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'Kanban.WorkLogs') AND name = N'IX_WorkLogs_CreatedAt')
    CREATE INDEX IX_WorkLogs_CreatedAt ON Kanban.WorkLogs (CreatedAt) INCLUDE (PointCode, Kind, Seconds, ReasonID, Reason, OrderID, CardID, OperatorID);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'Kanban.CardMoves') AND name = N'IX_CardMoves_CreatedAt')
    CREATE INDEX IX_CardMoves_CreatedAt ON Kanban.CardMoves (CreatedAt) INCLUDE (PointCode, Result, ReasonID, OrderID, CardID, StepSeq, OperatorID);

SELECT name FROM sys.indexes WHERE name IN (N'IX_WorkLogs_CreatedAt', N'IX_CardMoves_CreatedAt');
PRINT N'133 done';
