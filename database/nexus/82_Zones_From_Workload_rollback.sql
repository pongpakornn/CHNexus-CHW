-- rollback 82: back to the 61 machine-group zones of script 76
--   1) remove workstations made by 82 (only ones nobody changed into a real station: no machine)
--   2) remove the Workload zones made by 82 that have no workstation and no Kanban step
--   3) run 76_Master_Zones_From_MachineStd.sql again (re-creates the group zones), then this file drops the new columns
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    DELETE FROM Master.Workstations WHERE CreatedBy = N'SCRIPT82' AND MachineCode IS NULL;
    DECLARE @st INT = @@ROWCOUNT;
    DELETE z FROM Master.ProductionZones z
    WHERE z.CreatedBy = N'SCRIPT82'
      AND NOT EXISTS (SELECT 1 FROM Master.Workstations w WHERE w.ZoneID = z.ZoneID)
      AND (OBJECT_ID(N'Kanban.FlowSteps') IS NULL OR NOT EXISTS (SELECT 1 FROM Kanban.FlowSteps f WHERE f.Zone = z.ZoneCode))
      AND (OBJECT_ID(N'Kanban.OrderSteps') IS NULL OR NOT EXISTS (SELECT 1 FROM Kanban.OrderSteps s WHERE s.Zone = z.ZoneCode));
    SELECT WorkstationsRemoved = @st, ZonesRemoved = @@ROWCOUNT;
COMMIT;
GO
-- after re-running script 76:
-- ALTER TABLE Master.ProductionZones DROP COLUMN Division; ALTER TABLE Master.ProductionZones DROP COLUMN SortNo;
SET NOEXEC OFF;
