-- ============================================================================
-- 141_Kanban_Type_Fields.sql : KANBAN TYPE forms - extra Kanban.Kanbans columns  (CHR-Nexus only)
--   WITHDRAWAL (สั่งเบิก) : WithdrawKind MAT / COMPONENT / SUB / FG · QtyMode STD / CUSTOM · StdQty (CUSTOM qty). The item = the Kanban's PartID / PartA / PartNo / KanbanName.
--   SETUP (สั่ง Setup เครื่องจักร) : MachineType · MachineCode (Master.Machines, STD setup time is read from the machine)
--   add-only, all NULL (existing Kanbans unchanged). Safe to re-run. Rollback: 141_Kanban_Type_Fields_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 72 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.Kanbans', N'WithdrawKind') IS NULL
    ALTER TABLE Kanban.Kanbans ADD WithdrawKind VARCHAR(10) NULL CONSTRAINT CK_Kanbans_WithdrawKind CHECK (WithdrawKind IN ('MAT', 'COMPONENT', 'SUB', 'FG'));
IF COL_LENGTH(N'Kanban.Kanbans', N'QtyMode') IS NULL
    ALTER TABLE Kanban.Kanbans ADD QtyMode VARCHAR(10) NULL CONSTRAINT CK_Kanbans_QtyMode CHECK (QtyMode IN ('STD', 'CUSTOM'));
IF COL_LENGTH(N'Kanban.Kanbans', N'StdQty') IS NULL ALTER TABLE Kanban.Kanbans ADD StdQty DECIMAL(18,3) NULL;
IF COL_LENGTH(N'Kanban.Kanbans', N'MachineType') IS NULL ALTER TABLE Kanban.Kanbans ADD MachineType NVARCHAR(50) NULL;
IF COL_LENGTH(N'Kanban.Kanbans', N'MachineCode') IS NULL ALTER TABLE Kanban.Kanbans ADD MachineCode NVARCHAR(50) NULL;
GO
SELECT (SELECT COUNT(1) FROM Kanban.Kanbans) AS Kanbans, (SELECT COUNT(1) FROM Kanban.Kanbans WHERE WithdrawKind IS NOT NULL) AS WithWithdrawKind,
       (SELECT COUNT(1) FROM Kanban.Kanbans WHERE MachineCode IS NOT NULL) AS WithMachine;
GO
SET NOEXEC OFF;
GO
