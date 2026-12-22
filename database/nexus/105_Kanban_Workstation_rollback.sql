-- ============================================================================
-- 105_Kanban_Workstation_rollback.sql : undo 105  (CHR-Nexus only)
--   Drops Kanban.CardMoves / WorkLogs / StationState. Their rows (station timers, FG / NG history) are LOST;
--   Kanban.Cards keep the steps they already passed. Back the tables up first if the history is needed.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.CardMoves', N'U') IS NOT NULL DROP TABLE Kanban.CardMoves;
GO
IF OBJECT_ID(N'Kanban.WorkLogs', N'U') IS NOT NULL DROP TABLE Kanban.WorkLogs;
GO
IF OBJECT_ID(N'Kanban.StationState', N'U') IS NOT NULL DROP TABLE Kanban.StationState;
GO
SET NOEXEC OFF;
GO
