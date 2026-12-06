/* ============================================================================
   CHR-Nexus 137: undo the WORK LOAD EXCEL import of 2026-12-06 20:05:21 (นนท์ imported the wrong file)
   File "12. ... Work load December 26.xlsx" changed 47 rows of ProductionPlan.WorkloadRef (10/2026 - 03/2027):
     - 36 existing rows overwritten  -> values put back from CHR-Nexus-Test (copied 2026-11-26, after the last
                                        import 2026-11-12; the 129 untouched rows match it exactly)
     - 11 new rows (03/2027) inserted -> removed (they did not exist before)
   Only rows still stamped by that import are touched. Every touched row is copied first to
   ProductionPlan.WorkloadRef_Bak137 (rollback: 137_Workload_Undo_Import_1206_rollback.sql).
   CHR-Nexus-Test is only read. ONE-TIME: a second run stops (backup table exists).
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
IF OBJECT_ID(N'ProductionPlan.WorkloadRef_Bak137') IS NOT NULL
BEGIN
    RAISERROR(N'137 already ran (ProductionPlan.WorkloadRef_Bak137 exists).', 16, 1);
    RETURN;
END;

BEGIN TRAN;

-- 1) backup the rows written by the wrong import
SELECT * INTO ProductionPlan.WorkloadRef_Bak137
FROM ProductionPlan.WorkloadRef
WHERE UpdatedAt >= '2026-12-06T20:05:21' AND UpdatedAt < '2026-12-06T20:05:22'
  AND FileMonth = '2026-12-01';
PRINT CONCAT('backed up: ', @@ROWCOUNT);

-- 2) overwritten rows: put back the values from before the import
UPDATE w SET Pdt = t.Pdt, Direct = t.Direct, Production = t.Production, FileName = t.FileName,
             FileMonth = t.FileMonth, UpdatedBy = t.UpdatedBy, UpdatedAt = t.UpdatedAt
FROM ProductionPlan.WorkloadRef w
JOIN ProductionPlan.WorkloadRef_Bak137 b ON b.MonthStart = w.MonthStart AND b.RowKey = w.RowKey
JOIN [CHR-Nexus-Test].ProductionPlan.WorkloadRef t ON t.MonthStart = w.MonthStart AND t.RowKey = w.RowKey;
PRINT CONCAT('restored: ', @@ROWCOUNT);

-- 3) rows the import created: remove
DELETE w
FROM ProductionPlan.WorkloadRef w
JOIN ProductionPlan.WorkloadRef_Bak137 b ON b.MonthStart = w.MonthStart AND b.RowKey = w.RowKey
WHERE NOT EXISTS (SELECT 1 FROM [CHR-Nexus-Test].ProductionPlan.WorkloadRef t WHERE t.MonthStart = w.MonthStart AND t.RowKey = w.RowKey);
PRINT CONCAT('removed (new rows): ', @@ROWCOUNT);

-- 4) check: no row of that import left
DECLARE @left INT = (SELECT COUNT(*) FROM ProductionPlan.WorkloadRef WHERE FileMonth = '2026-12-01' AND UpdatedAt >= '2026-12-06T20:05:21' AND UpdatedAt < '2026-12-06T20:05:22');
PRINT CONCAT('rows of the wrong import left: ', @left);
IF @left <> 0 BEGIN ROLLBACK; RAISERROR(N'137: rows left - rolled back.', 16, 1); RETURN; END;

COMMIT;
