-- ============================================================================
-- 140_Bom_Step_Kanban_rollback.sql : removes Bom.Steps.KanbanID (CHR-Nexus only)
--   WARNING: forgets which Kanban every routing step used. Safe to re-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Bom_Steps_Kanban' AND object_id = OBJECT_ID(N'Bom.Steps')) DROP INDEX IX_Bom_Steps_Kanban ON Bom.Steps;
IF COL_LENGTH(N'Bom.Steps', N'KanbanID') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'Bom.FK_Bom_Steps_Kanban') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT FK_Bom_Steps_Kanban;
    ALTER TABLE Bom.Steps DROP COLUMN KanbanID;
END
GO
PRINT N'140 rolled back';
GO
SET NOEXEC OFF;
GO
