-- ============================================================================
-- 136_Problem_Reason_Kind.sql : PROBLEM CHECK LIST (PLAN-1207 P) - which หน้างาน action uses a reason  (CHR-Nexus only)
--   Kanban.ProblemReasons + Kind NVARCHAR(20) NULL : NG / REPAIR / BREAK / CHANGEOVER / ALL · NULL = ALL (existing rows unchanged, every picker still shows them)
--   add-only: one nullable column + CHECK, no existing value changes. Nexus.Permissions is NOT touched (MFG_PROBLEMS / MFG_STATION registered in code).
--   Station accounts (PLAN-1207 S) need no schema: Nexus.Users.Department = 'STATION' + Kanban.StationAccounts (script 120).
--   Safe to re-run. Rollback: 136_Problem_Reason_Kind_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 128 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.ProblemReasons', N'Kind') IS NULL ALTER TABLE Kanban.ProblemReasons ADD Kind NVARCHAR(20) NULL;
GO
IF OBJECT_ID(N'Kanban.CK_ProblemReasons_Kind', N'C') IS NULL
    ALTER TABLE Kanban.ProblemReasons ADD CONSTRAINT CK_ProblemReasons_Kind CHECK (Kind IS NULL OR Kind IN (N'NG', N'REPAIR', N'BREAK', N'CHANGEOVER', N'ALL'));
GO
SELECT ISNULL(Kind, N'(NULL = ALL)') AS Kind, COUNT(1) AS Reasons FROM Kanban.ProblemReasons GROUP BY Kind;
GO
SET NOEXEC OFF;
GO
