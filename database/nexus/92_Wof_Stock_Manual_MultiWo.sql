-- ============================================================================
-- 92_Wof_Stock_Manual_MultiWo.sql : WORK ORDER FOLLOW  (CHR-Nexus only)
--   A. PC.WoCells.IsManual BIT NOT NULL DEFAULT 0  (Stock row typed by a user = 1; AUTO never overwrites it)
--   B. WoSeq TINYINT NOT NULL DEFAULT 1 on PC.WoMonths / PC.WoCells / PC.WoApprovals (several W/O per plan-month).
--      Existing rows become W/O #1 (no data change).
--   C. Primary keys / FK rebuilt to include WoSeq (one transaction).
--   D. ST BACKFILL (CHANGES DATA): non-manual ST cells of W/O #1 are deleted and rebuilt from daily scan IN of stock STORE-FG,
--      for every plan-month (any month with a W/O row or any cell) of plans not deleted. Prints counts before / after.
--   Run AFTER 62, 63, 90. Safe to re-run (A-C skip when done; D recomputes again and keeps IsManual = 1 cells).
--   Dry-run: wrap section D in BEGIN TRAN ... ROLLBACK (or run the whole file inside one) and read the printed counts.
-- Rollback: 92_Wof_Stock_Manual_MultiWo_rollback.sql (refuses while any W/O #2+ exists; section D is not undone)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.WoCells', N'U') IS NULL OR OBJECT_ID(N'PC.WoMonths', N'U') IS NULL OR OBJECT_ID(N'PC.WoApprovals', N'U') IS NULL
   OR ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'PC.CK_WoCells_Row')), N'') NOT LIKE N'%''ST''%'
BEGIN RAISERROR(N'Run 62_PC_WorkOrderFollow_v2.sql, 63_PC_WoItems_Months.sql and 90_Wof_Auto.sql first - nothing was changed', 16, 1); SET NOEXEC ON; END
GO

-- ---------------------------------------------------------------- A. IsManual
IF COL_LENGTH(N'PC.WoCells', N'IsManual') IS NULL
    ALTER TABLE PC.WoCells ADD IsManual BIT NOT NULL CONSTRAINT DF_WoCells_Manual DEFAULT (0);
GO

-- ---------------------------------------------------------------- B. WoSeq columns (existing rows = 1)
IF COL_LENGTH(N'PC.WoMonths', N'WoSeq') IS NULL
    ALTER TABLE PC.WoMonths ADD WoSeq TINYINT NOT NULL CONSTRAINT DF_WoMonths_Seq DEFAULT (1) CONSTRAINT CK_WoMonths_Seq CHECK (WoSeq >= 1);
IF COL_LENGTH(N'PC.WoCells', N'WoSeq') IS NULL
    ALTER TABLE PC.WoCells ADD WoSeq TINYINT NOT NULL CONSTRAINT DF_WoCells_Seq DEFAULT (1) CONSTRAINT CK_WoCells_Seq CHECK (WoSeq >= 1);
IF COL_LENGTH(N'PC.WoApprovals', N'WoSeq') IS NULL
    ALTER TABLE PC.WoApprovals ADD WoSeq TINYINT NOT NULL CONSTRAINT DF_WoApprovals_Seq DEFAULT (1) CONSTRAINT CK_WoApprovals_Seq CHECK (WoSeq >= 1);
GO

-- ---------------------------------------------------------------- C. keys with WoSeq (skipped when the PK already has WoSeq)
DECLARE @n SYSNAME, @s NVARCHAR(400);
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints k JOIN sys.index_columns ic ON ic.object_id = k.parent_object_id AND ic.index_id = k.unique_index_id
               JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
               WHERE k.parent_object_id = OBJECT_ID(N'PC.WoMonths') AND k.[type] = 'PK' AND c.name = N'WoSeq')
BEGIN
    BEGIN TRAN;
    SELECT @n = name FROM sys.foreign_keys WHERE parent_object_id = OBJECT_ID(N'PC.WoApprovals') AND referenced_object_id = OBJECT_ID(N'PC.WoMonths');
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoApprovals DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    SET @n = NULL; SELECT @n = name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoApprovals') AND [type] = 'PK';
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoApprovals DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    SET @n = NULL; SELECT @n = name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoMonths') AND [type] = 'PK';
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoMonths DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    ALTER TABLE PC.WoMonths ADD CONSTRAINT PK_WoMonths PRIMARY KEY (PlanID, MonthStart, WoSeq);
    ALTER TABLE PC.WoApprovals ADD CONSTRAINT PK_WoApprovals PRIMARY KEY (PlanID, MonthStart, WoSeq, StepNo);
    ALTER TABLE PC.WoApprovals WITH CHECK ADD CONSTRAINT FK_WoApprovals_Month FOREIGN KEY (PlanID, MonthStart, WoSeq) REFERENCES PC.WoMonths (PlanID, MonthStart, WoSeq);
    COMMIT;
END
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints k JOIN sys.index_columns ic ON ic.object_id = k.parent_object_id AND ic.index_id = k.unique_index_id
               JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
               WHERE k.parent_object_id = OBJECT_ID(N'PC.WoCells') AND k.[type] = 'PK' AND c.name = N'WoSeq')
BEGIN
    BEGIN TRAN;
    SET @n = NULL; SELECT @n = name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoCells') AND [type] = 'PK';
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoCells DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    ALTER TABLE PC.WoCells ADD CONSTRAINT PK_WoCells PRIMARY KEY (ItemID, MonthStart, WoSeq, RowKey, [Day]);
    COMMIT;
END
SELECT t.name AS [Table], k.name AS PK,
       STUFF((SELECT N', ' + c.name FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
              WHERE ic.object_id = k.parent_object_id AND ic.index_id = k.unique_index_id ORDER BY ic.key_ordinal FOR XML PATH('')), 1, 2, N'') AS PkColumns
FROM sys.key_constraints k JOIN sys.tables t ON t.object_id = k.parent_object_id
WHERE k.[type] = 'PK' AND k.parent_object_id IN (OBJECT_ID(N'PC.WoMonths'), OBJECT_ID(N'PC.WoCells'), OBJECT_ID(N'PC.WoApprovals'));
GO

-- ================================================================ D. ST BACKFILL (changes data: deletes + inserts ST cells of W/O #1)
--   Stock row = daily scan IN (not cancelled) of stock STORE-FG only, items with PartID, visible in that month. Manual ST cells (IsManual = 1) are kept.
PRINT N'--- D. ST BACKFILL from STORE-FG scan IN ---';
DECLARE @fg INT = (SELECT TOP (1) StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-FG');
IF @fg IS NULL
    RAISERROR(N'Stock STORE-FG not found - ST backfill skipped (sections A-C are done)', 10, 1);
ELSE
BEGIN
    DECLARE @before INT, @deleted INT, @inserted INT;
    SELECT @before = COUNT(*) FROM PC.WoCells WHERE RowKey = 'ST';
    SELECT N'BEFORE' AS [Step], ISNULL(m.[Status], 'DRAFT (no W/O row)') AS MonthStatus, COUNT(*) AS StCells, SUM(CAST(k.IsManual AS INT)) AS ManualCells, SUM(k.Qty) AS StQty
    FROM PC.WoCells k JOIN PC.WoItems i ON i.ItemID = k.ItemID
    LEFT JOIN PC.WoMonths m ON m.PlanID = i.PlanID AND m.MonthStart = k.MonthStart AND m.WoSeq = k.WoSeq
    WHERE k.RowKey = 'ST' GROUP BY m.[Status];

    -- plan-months taken BEFORE the delete (a month whose only cells were ST must still be rebuilt)
    SELECT m.PlanID, m.MonthStart INTO #pm FROM PC.WoMonths m
    UNION SELECT i.PlanID, k.MonthStart FROM PC.WoCells k JOIN PC.WoItems i ON i.ItemID = k.ItemID;

    BEGIN TRAN;
    DELETE k FROM PC.WoCells k
    JOIN PC.WoItems i ON i.ItemID = k.ItemID JOIN PC.WoPlans p ON p.PlanID = i.PlanID AND p.IsDeleted = 0
    WHERE k.RowKey = 'ST' AND k.WoSeq = 1 AND k.IsManual = 0
      AND NOT EXISTS (SELECT 1 FROM PC.WoMonths sm WHERE sm.PlanID = i.PlanID AND sm.MonthStart = k.MonthStart AND sm.WoSeq = 1 AND sm.[Status] IN ('SENT','APPROVED'));  -- signed W/Os keep their figures
    SET @deleted = @@ROWCOUNT;

    INSERT INTO PC.WoCells (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual)
    SELECT i.ItemID, pm.MonthStart, 1, 'ST', DAY(s.D), s.Q, 0
    FROM #pm pm
    JOIN PC.WoPlans p ON p.PlanID = pm.PlanID AND p.IsDeleted = 0
    JOIN PC.WoItems i ON i.PlanID = pm.PlanID AND i.PartID IS NOT NULL
                     AND (i.FromMonth IS NULL OR i.FromMonth <= pm.MonthStart) AND (i.ToMonth IS NULL OR i.ToMonth >= pm.MonthStart)
    CROSS APPLY (
        SELECT CAST(t.TransactionDate AS DATE) AS D, SUM(t.Quantity) AS Q
        FROM Nexus.ScanTransactions t WITH (NOLOCK)
        WHERE t.PartID = i.PartID AND t.StockID = @fg AND t.TransactionType = 'IN' AND ISNULL(t.IsCancelled, 0) = 0
          AND t.TransactionDate >= pm.MonthStart AND t.TransactionDate < DATEADD(MONTH, 1, pm.MonthStart)
        GROUP BY CAST(t.TransactionDate AS DATE)
        HAVING SUM(t.Quantity) > 0
    ) s
    WHERE 1 = 1 AND NOT EXISTS (SELECT 1 FROM PC.WoMonths sm WHERE sm.PlanID = i.PlanID AND sm.MonthStart = pm.MonthStart AND sm.WoSeq = 1 AND sm.[Status] IN ('SENT','APPROVED'))
      AND NOT EXISTS (SELECT 1 FROM PC.WoCells x WHERE x.ItemID = i.ItemID AND x.MonthStart = pm.MonthStart AND x.WoSeq = 1 AND x.RowKey = 'ST' AND x.[Day] = DAY(s.D));
    SET @inserted = @@ROWCOUNT;
    COMMIT;

    SELECT N'COUNTS' AS [Step], @fg AS StoreFgStockID, @before AS StCellsBefore, @deleted AS AutoStDeleted, @inserted AS StInsertedFromFg,
           (SELECT COUNT(*) FROM PC.WoCells WHERE RowKey = 'ST') AS StCellsAfter;
    SELECT N'AFTER' AS [Step], ISNULL(m.[Status], 'DRAFT (no W/O row)') AS MonthStatus, COUNT(*) AS StCells, SUM(CAST(k.IsManual AS INT)) AS ManualCells, SUM(k.Qty) AS StQty
    FROM PC.WoCells k JOIN PC.WoItems i ON i.ItemID = k.ItemID
    LEFT JOIN PC.WoMonths m ON m.PlanID = i.PlanID AND m.MonthStart = k.MonthStart AND m.WoSeq = k.WoSeq
    WHERE k.RowKey = 'ST' GROUP BY m.[Status];
    DROP TABLE #pm;
END
GO
SET NOEXEC OFF;
GO
