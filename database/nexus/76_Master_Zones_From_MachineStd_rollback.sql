/* CHR-Nexus 76 rollback: delete the zones script 76 added that nothing uses yet (no workstation, no Kanban flow step) */
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
DELETE z FROM Master.ProductionZones z
WHERE z.CreatedBy = N'SCRIPT76'
  AND NOT EXISTS (SELECT 1 FROM Master.Workstations w WHERE w.ZoneID = z.ZoneID)
  AND (OBJECT_ID(N'Kanban.FlowSteps', N'U') IS NULL OR NOT EXISTS (SELECT 1 FROM Kanban.FlowSteps f WHERE f.Zone = z.ZoneCode))
  AND (OBJECT_ID(N'Kanban.OrderSteps', N'U') IS NULL OR NOT EXISTS (SELECT 1 FROM Kanban.OrderSteps o WHERE o.Zone = z.ZoneCode));
PRINT CONCAT(N'zones removed: ', @@ROWCOUNT);
GO
