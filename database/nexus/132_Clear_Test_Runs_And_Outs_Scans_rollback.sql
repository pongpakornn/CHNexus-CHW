/* CHR-Nexus 132 rollback: put the cleared rows back from *_Bak132 (parents first, IDENTITY kept, only missing rows). Run only on CHR-Nexus. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Kanban.Orders_Bak132') IS NULL
BEGIN
    RAISERROR(N'Run on CHR-Nexus after script 132 only.', 16, 1);
    RETURN;
END;

BEGIN TRAN;
DECLARE @t SYSNAME, @full NVARCHAR(300), @cols NVARCHAR(MAX), @sql NVARCHAR(MAX), @hasId BIT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT v FROM (VALUES (1, N'Kanban.Orders'), (2, N'Kanban.Scans'), (3, N'Kanban.AccClears'), (4, N'Kanban.StationSessions'), (5, N'Kanban.PointState'),
                          (6, N'Kanban.Receipts'), (7, N'Kanban.OrderSteps'), (8, N'Kanban.Cards'), (9, N'Kanban.CardMoves'), (10, N'Kanban.WorkLogs'),
                          (11, N'Kanban.StationState'), (12, N'Kanban.CardStepPcs'), (13, N'Nexus.ScanTransactions')) x(o, v)
    WHERE OBJECT_ID(v + N'_Bak132') IS NOT NULL ORDER BY o;
OPEN c; FETCH NEXT FROM c INTO @full;
WHILE @@FETCH_STATUS = 0
BEGIN
    SELECT @cols = STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id)
    FROM sys.columns WHERE object_id = OBJECT_ID(@full) AND is_computed = 0;
    SET @hasId = CASE WHEN EXISTS (SELECT 1 FROM sys.identity_columns WHERE object_id = OBJECT_ID(@full)) THEN 1 ELSE 0 END;
    SET @sql = CASE WHEN @hasId = 1 THEN N'SET IDENTITY_INSERT ' + @full + N' ON; ' ELSE N'' END
             + N'INSERT INTO ' + @full + N' (' + @cols + N') SELECT ' + @cols + N' FROM ' + @full + N'_Bak132'
             + N' EXCEPT SELECT ' + @cols + N' FROM ' + @full + N'; '
             + CASE WHEN @hasId = 1 THEN N'SET IDENTITY_INSERT ' + @full + N' OFF;' ELSE N'' END;
    EXEC sp_executesql @sql;
    PRINT @full + N' restored';
    FETCH NEXT FROM c INTO @full;
END;
CLOSE c; DEALLOCATE c;

IF OBJECT_ID(N'Nexus.PartStocks_Bak132') IS NOT NULL
    UPDATE p SET Quantity = b.Quantity, BoxQuantity = b.BoxQuantity, UpdatedDate = GETDATE()
    FROM Nexus.PartStocks p JOIN Nexus.PartStocks_Bak132 b ON b.StockID = p.StockID AND b.PartID = p.PartID;
COMMIT;
PRINT N'132 rollback done (backup tables kept)';
