-- ============================================================================
-- 160_Clear_StoreOuts_Test_Scans_2.sql : delete นนท์'s 2nd round of TEST scans at STORE-OUTS (2026-12-10, admin6)  (CHR-Nexus only)
--   9 rows of Nexus.ScanTransactions (IDs below): BJ12 (EX) IN/OUT/RETURN 88 x2 + B224-00030 IN/OUT/RETURN 18.
--   + PartStocks of B224-00030 at STORE-OUTS 18 / 1 box -> 0 / 0 (left by the MAX/MIN view bug). This replaces script 159 (never run).
--   Backups first: Nexus.Bak_ScanTx_160 (scan rows) + Nexus.Bak_PartStocks_160 (old stock row). @Commit = 0 -> dry-run.
-- Rollback: 160_Clear_StoreOuts_Test_Scans_2_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @stk INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
DECLARE @pt INT = (SELECT PartID FROM Nexus.Parts WHERE PartB = N'B224-00030');
DECLARE @ids TABLE (id INT PRIMARY KEY);
INSERT @ids VALUES (15274),(15275),(15276),(15277),(15278),(15279),(15448),(15449),(15450);

BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Bak_ScanTx_160', N'U') IS NULL
    SELECT t.* INTO Nexus.Bak_ScanTx_160 FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids);
IF OBJECT_ID(N'Nexus.Bak_PartStocks_160', N'U') IS NULL
    SELECT ps.StockID, ps.PartID, ps.Quantity, ps.BoxQuantity INTO Nexus.Bak_PartStocks_160 FROM Nexus.PartStocks ps
    WHERE ps.StockID = @stk AND ps.PartID = @pt AND ps.Quantity = 18;

DELETE t FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids)
    AND t.TransactionID IN (SELECT TransactionID FROM Nexus.Bak_ScanTx_160);
DECLARE @n INT = @@ROWCOUNT;
UPDATE ps SET Quantity = 0, BoxQuantity = 0 FROM Nexus.PartStocks ps
WHERE ps.StockID = @stk AND ps.PartID = @pt AND ps.Quantity = 18 AND EXISTS (SELECT 1 FROM Nexus.Bak_PartStocks_160);
DECLARE @s INT = @@ROWCOUNT;
DECLARE @left INT = (SELECT COUNT(*) FROM Nexus.ScanTransactions WHERE StockID = @stk), @sum DECIMAL(18,3) = (SELECT ISNULL(SUM(Quantity), 0) FROM Nexus.PartStocks WHERE StockID = @stk);
PRINT CONCAT('Deleted test scans: ', @n, ' (expected 9 on first run, 0 on re-run) | stock rows reset: ', @s);
PRINT CONCAT('Left at STORE-OUTS: ', @left, ' scans | stock total: ', @sum);
IF @n > 0 OR @s > 0
    INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES ('2124', 'SCRIPT_160', CONCAT(N'Deleted ', @n, N' TEST scans at STORE-OUTS, reset ', @s, N' stock row (B224-00030 18 -> 0) (backup Nexus.Bak_ScanTx_160 / Bak_PartStocks_160)'), 'STORE-OUTS', SYSDATETIME());

IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
