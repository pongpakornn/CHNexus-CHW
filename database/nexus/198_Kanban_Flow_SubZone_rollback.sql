-- ============================================================================
-- 198_Kanban_Flow_SubZone_rollback.sql : ถอย 198 - ลบคอลัมน์ SubZone / MapPoint ของ Kanban.FlowSteps (CHR-Nexus only)
--   ค่า SUB ZONE / จุดที่เลือกไว้จะหาย · FLOW เดิม (Zone / Point) ไม่กระทบ · รันซ้ำได้
--   @Commit = 0 -> dry-run · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ทำจริง
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'Kanban.FlowSteps', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;
IF COL_LENGTH(N'Kanban.FlowSteps', N'SubZone') IS NOT NULL ALTER TABLE Kanban.FlowSteps DROP COLUMN SubZone;
IF COL_LENGTH(N'Kanban.FlowSteps', N'MapPoint') IS NOT NULL ALTER TABLE Kanban.FlowSteps DROP COLUMN MapPoint;
IF @Commit = 1 BEGIN COMMIT; PRINT N'198 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'198 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
