-- rollback 136: drop Kanban.ProblemReasons.Kind (+ its CHECK) · the reason rows stay
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NULL BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.CK_ProblemReasons_Kind', N'C') IS NOT NULL ALTER TABLE Kanban.ProblemReasons DROP CONSTRAINT CK_ProblemReasons_Kind;
IF COL_LENGTH(N'Kanban.ProblemReasons', N'Kind') IS NOT NULL ALTER TABLE Kanban.ProblemReasons DROP COLUMN Kind;
PRINT N'Kanban.ProblemReasons.Kind removed';
GO
SET NOEXEC OFF;
GO
