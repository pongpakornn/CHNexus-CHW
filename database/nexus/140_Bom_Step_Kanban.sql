-- ============================================================================
-- 140_Bom_Step_Kanban.sql : each BOM ROUTING step picks an existing Kanban  (CHR-Nexus only)
--   นนท์: the FLOW stays in Kanban Management; BOM = process details + which Kanban (of the step's KANBAN TYPE) the cards belong to.
--   Bom.Steps + KanbanID INT NULL (FK Kanban.Kanbans, no cascade) + index
--   add-only. Script 139 columns (ZoneID / StationID / FinalID / NextZoneID / Kanbans.BomID) are left in place, just no longer used by routing.
--   Safe to re-run. Rollback: 140_Bom_Step_Kanban_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Bom.Steps', N'U') IS NULL OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after scripts 72 / 138 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Bom.Steps', N'KanbanID') IS NULL
    ALTER TABLE Bom.Steps ADD KanbanID INT NULL CONSTRAINT FK_Bom_Steps_Kanban FOREIGN KEY REFERENCES Kanban.Kanbans (KanbanID);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Bom_Steps_Kanban' AND object_id = OBJECT_ID(N'Bom.Steps'))
    CREATE INDEX IX_Bom_Steps_Kanban ON Bom.Steps (KanbanID);
GO
SELECT (SELECT COUNT(1) FROM Bom.Steps) AS BomSteps, (SELECT COUNT(1) FROM Bom.Steps WHERE KanbanID IS NOT NULL) AS StepsWithKanban;
GO
SET NOEXEC OFF;
GO
