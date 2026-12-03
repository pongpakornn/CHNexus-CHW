/* ============================================================================
   CHR-Nexus 132: clear the shop-floor TEST data again (นนท์ approved 2026-12-05)
   1) Kanban run data: Orders, Cards, CardMoves, CardStepPcs, OrderSteps, WorkLogs, StationState, StationSessions, PointState,
      Receipts, Scans, AccClears. KEPT: Kanbans, FlowSteps, Formulas, KanbanTypes, Rules, StationAccounts, ProblemReasons.
   2) Test scans of STORE-COAT / STORE-ZINC / STORE-OUTS (Nexus.ScanTransactions) + their balances set to 0.
   Every row is copied first to <Table>_Bak132 (rollback: 132_Clear_Test_Runs_And_Outs_Scans_rollback.sql).
   ONE-TIME: ran 2026-12-05. A second run stops (backup tables exist) - after that date the tables hold real production data.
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

IF OBJECT_ID(N'Kanban.Cards_Bak132') IS NOT NULL OR OBJECT_ID(N'Nexus.ScanTransactions_Bak132') IS NOT NULL
BEGIN
    RAISERROR(N'132 already ran (backup tables exist). It deletes ALL Kanban run data - do not run it on real production data.', 16, 1);
    RETURN;
END;

BEGIN TRAN;

-- 1) Kanban runs: backup (once) then delete, children first
DECLARE @t SYSNAME, @sql NVARCHAR(MAX), @n INT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT v FROM (VALUES (1, N'CardStepPcs'), (2, N'StationState'), (3, N'WorkLogs'), (4, N'CardMoves'), (5, N'Cards'), (6, N'OrderSteps'),
                          (7, N'Receipts'), (8, N'Orders'), (9, N'Scans'), (10, N'AccClears'), (11, N'StationSessions'), (12, N'PointState')) x(o, v)
    WHERE OBJECT_ID(N'Kanban.' + v) IS NOT NULL ORDER BY o;
OPEN c; FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = CASE WHEN OBJECT_ID(N'Kanban.' + @t + N'_Bak132') IS NULL
                    THEN N'SELECT * INTO Kanban.' + QUOTENAME(@t + N'_Bak132') + N' FROM Kanban.' + QUOTENAME(@t) + N';'
                    ELSE N'INSERT INTO Kanban.' + QUOTENAME(@t + N'_Bak132') + N' SELECT * FROM Kanban.' + QUOTENAME(@t) + N' EXCEPT SELECT * FROM Kanban.' + QUOTENAME(@t + N'_Bak132') + N';' END
             + N' DELETE FROM Kanban.' + QUOTENAME(@t) + N'; SET @n = @@ROWCOUNT;';
    EXEC sp_executesql @sql, N'@n INT OUTPUT', @n OUTPUT;
    PRINT @t + N' deleted ' + CAST(@n AS NVARCHAR(20));
    FETCH NEXT FROM c INTO @t;
END;
CLOSE c; DEALLOCATE c;

-- 2) test scans + balances of the subcontract stores
DECLARE @stk TABLE (StockID INT PRIMARY KEY);
INSERT INTO @stk SELECT StockID FROM Nexus.Stocks WHERE StockCode IN (N'STORE-COAT', N'STORE-ZINC', N'STORE-OUTS');

IF OBJECT_ID(N'Nexus.ScanTransactions_Bak132') IS NULL
    SELECT * INTO Nexus.ScanTransactions_Bak132 FROM Nexus.ScanTransactions WHERE StockID IN (SELECT StockID FROM @stk);
ELSE
    INSERT INTO Nexus.ScanTransactions_Bak132 SELECT * FROM Nexus.ScanTransactions t
    WHERE t.StockID IN (SELECT StockID FROM @stk) AND NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions_Bak132 b WHERE b.TransactionID = t.TransactionID);
DELETE FROM Nexus.ScanTransactions WHERE StockID IN (SELECT StockID FROM @stk);
PRINT N'ScanTransactions (COAT + ZINC + OUTS) deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

IF OBJECT_ID(N'Nexus.PartStocks_Bak132') IS NULL
    SELECT StockID, PartID, Quantity, BoxQuantity, GETDATE() AS BackupAt INTO Nexus.PartStocks_Bak132
    FROM Nexus.PartStocks WHERE StockID IN (SELECT StockID FROM @stk) AND (Quantity <> 0 OR BoxQuantity <> 0);
UPDATE Nexus.PartStocks SET Quantity = 0, BoxQuantity = 0, UpdatedDate = GETDATE()
WHERE StockID IN (SELECT StockID FROM @stk) AND (Quantity <> 0 OR BoxQuantity <> 0);
PRINT N'PartStocks (COAT + ZINC + OUTS) set to 0: ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
VALUES (N'2124', N'KANBAN_CLEAR_TEST', N'Script 132: Kanban test runs + COAT/ZINC/OUTS test scans cleared (backup *_Bak132)', N'132', GETDATE(), N'SCRIPT');

COMMIT;
PRINT N'132 done';
