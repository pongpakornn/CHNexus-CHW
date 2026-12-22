-- ============================================================================
-- 122_Card_Assigned_Point_rollback.sql : undo 122 (CHR-Nexus only) - machine assignments of cards are lost
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.Cards', N'AssignedPoint') IS NOT NULL ALTER TABLE Kanban.Cards DROP COLUMN AssignedPoint, AssignedBy, AssignedAt;
GO
SET NOEXEC OFF;
GO
