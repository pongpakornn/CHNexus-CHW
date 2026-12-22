-- ============================================================================
-- 120_Station_Login_Box_Count_rollback.sql : undo 120 (CHR-Nexus only)
--   drops the 4 new tables and the added columns / indexes. Station logins, operator sessions, box counters
--   and the operator columns of WorkLogs / CardMoves are lost (the rows of WorkLogs / CardMoves themselves stay).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.StationAccounts', N'U') IS NOT NULL DROP TABLE Kanban.StationAccounts;
IF OBJECT_ID(N'Kanban.StationSessions', N'U') IS NOT NULL DROP TABLE Kanban.StationSessions;
IF OBJECT_ID(N'Kanban.PointState', N'U') IS NOT NULL DROP TABLE Kanban.PointState;
IF OBJECT_ID(N'Kanban.CardStepPcs', N'U') IS NOT NULL DROP TABLE Kanban.CardStepPcs;
GO
IF COL_LENGTH(N'Kanban.Cards', N'Released') IS NOT NULL
BEGIN
    ALTER TABLE Kanban.Cards DROP CONSTRAINT DF_Cards_Released;
    ALTER TABLE Kanban.Cards DROP COLUMN Released;
END
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_WorkLogs_Point' AND object_id = OBJECT_ID(N'Kanban.WorkLogs')) DROP INDEX IX_WorkLogs_Point ON Kanban.WorkLogs;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CardMoves_Point' AND object_id = OBJECT_ID(N'Kanban.CardMoves')) DROP INDEX IX_CardMoves_Point ON Kanban.CardMoves;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CardMoves_ReqKey' AND object_id = OBJECT_ID(N'Kanban.CardMoves')) DROP INDEX IX_CardMoves_ReqKey ON Kanban.CardMoves;
GO
IF COL_LENGTH(N'Kanban.WorkLogs', N'PointCode') IS NOT NULL ALTER TABLE Kanban.WorkLogs DROP COLUMN PointCode, OperatorID, StationUserID;
IF COL_LENGTH(N'Kanban.CardMoves', N'PointCode') IS NOT NULL ALTER TABLE Kanban.CardMoves DROP COLUMN PointCode, OperatorID, StationUserID, ReqKey;
GO
SET NOEXEC OFF;
GO
