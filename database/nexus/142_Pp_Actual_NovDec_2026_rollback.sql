/* Rollback of 142: restore the backed-up days, remove the days 142 added (UpdatedBy XLS1207, not in backup). CHR-Nexus only. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
IF DB_NAME() <> N'CHR-Nexus' THROW 50000, N'Run this script on CHR-Nexus only', 1;
IF OBJECT_ID('ProductionPlan.DailyActuals_Bak142', 'U') IS NULL THROW 50001, N'Backup table ProductionPlan.DailyActuals_Bak142 not found', 1;
BEGIN TRAN;
DELETE d FROM ProductionPlan.DailyActuals d
WHERE d.UpdatedBy = N'XLS1207' AND d.WorkDate >= '2026-11-01' AND d.WorkDate < '2027-01-01'
  AND NOT EXISTS (SELECT 1 FROM ProductionPlan.DailyActuals_Bak142 b WHERE b.MachineID = d.MachineID AND b.WorkDate = d.WorkDate);
PRINT N'removed added days: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
UPDATE d SET WorkHours = b.WorkHours, Stroke = b.Stroke, Man = b.Man, UpdatedBy = b.UpdatedBy, UpdatedAt = b.UpdatedAt
FROM ProductionPlan.DailyActuals d JOIN ProductionPlan.DailyActuals_Bak142 b ON b.MachineID = d.MachineID AND b.WorkDate = d.WorkDate;
PRINT N'restored days: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
COMMIT;
GO
