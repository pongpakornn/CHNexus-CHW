/* ============================================================================
   CHR-Nexus 137 rollback: put the 2026-12-06 import rows back exactly as they were before 137
   (from ProductionPlan.WorkloadRef_Bak137), then drop the backup table.
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
IF OBJECT_ID(N'ProductionPlan.WorkloadRef_Bak137') IS NULL
BEGIN
    RAISERROR(N'Nothing to roll back (ProductionPlan.WorkloadRef_Bak137 not found).', 16, 1);
    RETURN;
END;

BEGIN TRAN;

UPDATE w SET Pdt = b.Pdt, Direct = b.Direct, Production = b.Production, FileName = b.FileName,
             FileMonth = b.FileMonth, UpdatedBy = b.UpdatedBy, UpdatedAt = b.UpdatedAt
FROM ProductionPlan.WorkloadRef w
JOIN ProductionPlan.WorkloadRef_Bak137 b ON b.MonthStart = w.MonthStart AND b.RowKey = w.RowKey;
PRINT CONCAT('reverted: ', @@ROWCOUNT);

INSERT INTO ProductionPlan.WorkloadRef (MonthStart, RowKey, Pdt, Direct, Production, FileName, FileMonth, UpdatedBy, UpdatedAt)
SELECT b.MonthStart, b.RowKey, b.Pdt, b.Direct, b.Production, b.FileName, b.FileMonth, b.UpdatedBy, b.UpdatedAt
FROM ProductionPlan.WorkloadRef_Bak137 b
WHERE NOT EXISTS (SELECT 1 FROM ProductionPlan.WorkloadRef w WHERE w.MonthStart = b.MonthStart AND w.RowKey = b.RowKey);
PRINT CONCAT('re-inserted: ', @@ROWCOUNT);

DROP TABLE ProductionPlan.WorkloadRef_Bak137;
COMMIT;
