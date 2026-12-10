/* Rollback 152: put back the 22 WORKLOAD ref rows of 11-12/2026 from ProductionPlan.WorkloadRef_Bak152 */
SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET XACT_ABORT ON; SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1); RETURN; END;
IF OBJECT_ID(N'ProductionPlan.WorkloadRef_Bak152') IS NULL BEGIN RAISERROR(N'Nothing to roll back (no WorkloadRef_Bak152).', 16, 1); RETURN; END;
BEGIN TRAN;
UPDATE w SET Pdt = b.Pdt, Direct = b.Direct, Production = b.Production, FileName = b.FileName, FileMonth = b.FileMonth, UpdatedBy = b.UpdatedBy, UpdatedAt = b.UpdatedAt
FROM ProductionPlan.WorkloadRef w JOIN ProductionPlan.WorkloadRef_Bak152 b ON b.MonthStart = w.MonthStart AND b.RowKey = w.RowKey;
SELECT Restored = @@ROWCOUNT;
DROP TABLE ProductionPlan.WorkloadRef_Bak152;
COMMIT;
