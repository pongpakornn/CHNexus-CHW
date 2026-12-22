-- rollback 117: drop KANBAN TYPE (Kanban.Kanbans.KanbanType values are lost, Kanbans stay)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.FK_Kanbans_Type', N'F') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP CONSTRAINT FK_Kanbans_Type;
IF OBJECT_ID(N'Kanban.DF_Kanbans_Type', N'D') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP CONSTRAINT DF_Kanbans_Type;
IF COL_LENGTH(N'Kanban.Kanbans', N'KanbanType') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP COLUMN KanbanType;
IF OBJECT_ID(N'Kanban.KanbanTypes', N'U') IS NOT NULL DROP TABLE Kanban.KanbanTypes;
GO
SET NOEXEC OFF;
GO
