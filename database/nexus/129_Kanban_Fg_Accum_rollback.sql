-- ============================================================================
-- 129_Kanban_Fg_Accum_rollback.sql : undo 129 (CHR-Nexus only)
--   CLEAR markers are dropped (totals go back to before the clears) · SCAN rows stay as plain accumulated rows (source / scan link lost)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.AccClears', N'U') IS NOT NULL DROP TABLE Kanban.AccClears;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Scans_ScanTx' AND object_id = OBJECT_ID(N'Kanban.Scans')) DROP INDEX IX_Scans_ScanTx ON Kanban.Scans;
IF OBJECT_ID(N'Kanban.CK_Scans_Source', N'C') IS NOT NULL ALTER TABLE Kanban.Scans DROP CONSTRAINT CK_Scans_Source;
IF COL_LENGTH(N'Kanban.Scans', N'Source') IS NOT NULL ALTER TABLE Kanban.Scans DROP COLUMN Source;
IF COL_LENGTH(N'Kanban.Scans', N'ScanTransactionID') IS NOT NULL ALTER TABLE Kanban.Scans DROP COLUMN ScanTransactionID;
GO
SET NOEXEC OFF;
GO
