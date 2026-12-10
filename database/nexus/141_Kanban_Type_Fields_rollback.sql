-- ============================================================================
-- 141_Kanban_Type_Fields_rollback.sql : removes the script 141 columns from Kanban.Kanbans (CHR-Nexus only)
--   WARNING: forgets the WITHDRAWAL kind / qty mode and the SETUP machine of every Kanban. Safe to re-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.Kanbans', N'MachineCode') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP COLUMN MachineCode;
IF COL_LENGTH(N'Kanban.Kanbans', N'MachineType') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP COLUMN MachineType;
IF COL_LENGTH(N'Kanban.Kanbans', N'StdQty') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP COLUMN StdQty;
IF COL_LENGTH(N'Kanban.Kanbans', N'QtyMode') IS NOT NULL
BEGIN IF OBJECT_ID(N'Kanban.CK_Kanbans_QtyMode') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP CONSTRAINT CK_Kanbans_QtyMode; ALTER TABLE Kanban.Kanbans DROP COLUMN QtyMode; END
IF COL_LENGTH(N'Kanban.Kanbans', N'WithdrawKind') IS NOT NULL
BEGIN IF OBJECT_ID(N'Kanban.CK_Kanbans_WithdrawKind') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP CONSTRAINT CK_Kanbans_WithdrawKind; ALTER TABLE Kanban.Kanbans DROP COLUMN WithdrawKind; END
GO
PRINT N'141 rolled back';
GO
SET NOEXEC OFF;
GO
