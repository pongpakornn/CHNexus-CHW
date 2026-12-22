-- 205 rollback: คืน Kanban Setup ที่ลบไปจาก dbo.Bak_Kanban_SetupKanbans_20261221 + การผูกใน FLOW จาก dbo.Bak_Kanban_SetupLinks_20261221
--   ข้ามแถวที่มีอยู่แล้ว · การผูกคืนเฉพาะจุดที่ยังมีอยู่ใน Kanban.FlowSteps · ไม่ DROP ตาราง Bak_
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF UPPER(DB_NAME()) <> N'CHR-NEXUS' OR OBJECT_ID(N'dbo.Bak_Kanban_SetupKanbans_20261221', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus with the 205 backup table - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @cols NVARCHAR(MAX) = (SELECT STRING_AGG(QUOTENAME(c.name), ',') WITHIN GROUP (ORDER BY c.column_id) FROM sys.columns c
    WHERE c.object_id = OBJECT_ID(N'Kanban.Kanbans') AND c.is_computed = 0
      AND EXISTS (SELECT 1 FROM sys.columns b WHERE b.object_id = OBJECT_ID(N'dbo.Bak_Kanban_SetupKanbans_20261221') AND b.name = c.name));
BEGIN TRAN;
EXEC (N'SET IDENTITY_INSERT Kanban.Kanbans ON; INSERT Kanban.Kanbans (' + @cols + N') SELECT ' + @cols + N' FROM dbo.Bak_Kanban_SetupKanbans_20261221 b WHERE NOT EXISTS (SELECT 1 FROM Kanban.Kanbans k WHERE k.KanbanID = b.KanbanID); PRINT CONCAT(N''kanbans restored: '', @@ROWCOUNT); SET IDENTITY_INSERT Kanban.Kanbans OFF;');
IF OBJECT_ID(N'dbo.Bak_Kanban_SetupLinks_20261221', N'U') IS NOT NULL AND OBJECT_ID(N'Kanban.FlowStepKanbans', N'U') IS NOT NULL
BEGIN
    INSERT Kanban.FlowStepKanbans SELECT b.* FROM dbo.Bak_Kanban_SetupLinks_20261221 b
    WHERE EXISTS (SELECT 1 FROM Kanban.FlowSteps s WHERE s.KanbanID = b.KanbanID AND s.Seq = b.Seq)
      AND NOT EXISTS (SELECT 1 FROM Kanban.FlowStepKanbans f WHERE f.KanbanID = b.KanbanID AND f.Seq = b.Seq AND f.SubKanbanID = b.SubKanbanID);
    PRINT CONCAT(N'flow links restored: ', @@ROWCOUNT);
END
COMMIT;
GO
SET NOEXEC OFF;
