-- ============================================================================
-- 203_Kanban_Main_rollback.sql : removes only what script 203 added (CHR-Nexus only)
--   Safe to re-run. Kanban.FlowStepKanbans rows (sub kanbans bound to main flow steps) are lost.
--   The MAIN type row is deleted only when no Kanban uses it (delete the MAIN kanbans first, else it is kept and a warning is printed).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.FlowStepKanbans', N'U') IS NOT NULL DROP TABLE Kanban.FlowStepKanbans;
IF OBJECT_ID(N'Kanban.KanbanTypes', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'Kanban.Kanbans', N'KanbanType') IS NOT NULL AND EXISTS (SELECT 1 FROM Kanban.Kanbans WHERE KanbanType = N'MAIN')
        PRINT N'WARNING: MAIN kanbans still exist - type MAIN kept';
    ELSE
    BEGIN
        DELETE FROM Kanban.KanbanTypes WHERE Code = N'MAIN';
        PRINT CONCAT(N'KanbanTypes MAIN deleted: ', @@ROWCOUNT);
    END
END
GO
PRINT N'203 rolled back';
GO
SET NOEXEC OFF;
GO
