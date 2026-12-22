-- ============================================================================
-- 204_Kanban_SubZone_rollback.sql : removes only what script 204 added (CHR-Nexus only)
--   Safe to re-run. SUB ZONE values saved on Kanban.Kanbans are lost.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.Kanbans', N'SubZone') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP COLUMN SubZone;
GO
PRINT N'204 rolled back';
GO
SET NOEXEC OFF;
GO
