-- ============================================================================
-- 122_Card_Assigned_Point.sql : supervisor picks the machine / point of a Kanban card  (CHR-Nexus only)
--   นนท์ 2026-12-03 "ต้องการให้หัวหน้าเลือกเครื่องเอง" · Kanban.Cards + AssignedPoint, AssignedBy, AssignedAt (all NULL)
--   NULL = the step's own fixed point (a flow step on one workstation) · a step on ALL stations needs an assignment (MFG_KANBAN_ASSIGN)
--   add-only · existing cards stay NULL (they keep working at their fixed point) · safe to re-run. Rollback: 122_Card_Assigned_Point_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.Cards', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 72 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.Cards', N'AssignedPoint') IS NULL
    ALTER TABLE Kanban.Cards ADD AssignedPoint NVARCHAR(100) NULL, AssignedBy NVARCHAR(50) NULL, AssignedAt DATETIME NULL;
GO
SELECT COUNT(1) AS Cards, SUM(CASE WHEN AssignedPoint IS NULL THEN 1 ELSE 0 END) AS Unassigned FROM Kanban.Cards;
GO
SET NOEXEC OFF;
GO
