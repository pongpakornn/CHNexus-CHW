-- rollback 135: remove KANBAN TYPE SETUP only when no Kanban uses it (else nothing is changed - change those Kanbans' type first)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Kanban.KanbanTypes', N'U') IS NULL BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM Kanban.Kanbans WHERE KanbanType = N'SETUP')
    RAISERROR(N'SETUP is used by Kanbans - nothing was changed', 16, 1);
ELSE
BEGIN
    DELETE FROM Kanban.KanbanTypes WHERE Code = N'SETUP';
    PRINT CONCAT(N'KanbanTypes SETUP deleted: ', @@ROWCOUNT);
END
GO
SET NOEXEC OFF;
GO
