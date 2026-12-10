/* CHR-Nexus 125 rollback: put the cleared Kanban test runs back from Kanban.*_Bak125 (parents first, IDENTITY kept).
   Only rows whose key is not there yet are restored. Run only on CHR-Nexus. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Kanban.Orders_Bak125') IS NULL
BEGIN
    RAISERROR(N'Run on CHR-Nexus after script 125 only.', 16, 1);
    RETURN;
END;

BEGIN TRAN;
DECLARE @t SYSNAME, @cols NVARCHAR(MAX), @sql NVARCHAR(MAX), @id SYSNAME, @hasId BIT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT v FROM (VALUES (1, N'Orders'), (2, N'Scans'), (3, N'StationSessions'), (4, N'PointState'), (5, N'Receipts'), (6, N'OrderSteps'),
                          (7, N'Cards'), (8, N'CardMoves'), (9, N'WorkLogs'), (10, N'StationState'), (11, N'CardStepPcs')) x(o, v) ORDER BY o;
OPEN c; FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SELECT @cols = STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id)
    FROM sys.columns WHERE object_id = OBJECT_ID(N'Kanban.' + @t) AND is_computed = 0;
    SET @hasId = CASE WHEN EXISTS (SELECT 1 FROM sys.identity_columns WHERE object_id = OBJECT_ID(N'Kanban.' + @t)) THEN 1 ELSE 0 END;
    SET @sql = CASE WHEN @hasId = 1 THEN N'SET IDENTITY_INSERT Kanban.' + QUOTENAME(@t) + N' ON; ' ELSE N'' END
             + N'INSERT INTO Kanban.' + QUOTENAME(@t) + N' (' + @cols + N') SELECT ' + @cols + N' FROM Kanban.' + QUOTENAME(@t + N'_Bak125') + N' b'
             + N' EXCEPT SELECT ' + @cols + N' FROM Kanban.' + QUOTENAME(@t) + N'; '
             + CASE WHEN @hasId = 1 THEN N'SET IDENTITY_INSERT Kanban.' + QUOTENAME(@t) + N' OFF;' ELSE N'' END;
    EXEC sp_executesql @sql;
    PRINT @t + N' restored';
    FETCH NEXT FROM c INTO @t;
END;
CLOSE c; DEALLOCATE c;
COMMIT;
PRINT N'125 rollback done (backup tables kept)';
