-- ============================================================================
-- 135_Kanban_Type_Setup.sql : KANBAN TYPE SETUP  (CHR-Nexus only)
--   นนท์ 2026-12-06 (PLAN-1206 W): new Kanban type SETUP = สั่ง Setup เครื่องจักร
--   workstation time on a SETUP card is logged as CHANGEOVER (not RUN) · STORE-FG OUT scans never add to a SETUP Kanban
--   Add-only (one lookup row), safe to re-run. Rollback: 135_Kanban_Type_Setup_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Kanban.KanbanTypes', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 117_Kanban_Types.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
INSERT Kanban.KanbanTypes (Code, NameTh, SortOrder)
SELECT N'SETUP', N'สั่ง Setup เครื่องจักร', 30
WHERE NOT EXISTS (SELECT 1 FROM Kanban.KanbanTypes WHERE Code = N'SETUP');
PRINT CONCAT(N'KanbanTypes SETUP inserted: ', @@ROWCOUNT);
GO
SELECT t.Code, t.NameTh, t.SortOrder, t.IsActive, (SELECT COUNT(1) FROM Kanban.Kanbans k WHERE k.KanbanType = t.Code) AS Kanbans FROM Kanban.KanbanTypes t ORDER BY t.SortOrder;
GO
SET NOEXEC OFF;
GO
