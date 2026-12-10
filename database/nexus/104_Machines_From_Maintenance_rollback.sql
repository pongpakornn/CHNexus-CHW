-- ============================================================================
-- 104_Machines_From_Maintenance_rollback.sql : undo 104  (CHR-Nexus only)
--   Removes the machines script 104 added (CreatedBy SCRIPT104) that nothing uses yet (no workstation / kanban flow points at them).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DELETE m FROM Master.Machines m
WHERE m.CreatedBy = N'SCRIPT104'
  AND NOT EXISTS (SELECT 1 FROM Master.Workstations w WHERE w.MachineCode = m.MachineCode);
SELECT Removed = @@ROWCOUNT;
GO
SET NOEXEC OFF;
GO
