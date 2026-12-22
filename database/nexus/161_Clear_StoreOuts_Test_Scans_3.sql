-- ============================================================================
-- 161_Clear_StoreOuts_Test_Scans_3.sql : delete นนท์'s 3rd round of TEST scans at STORE-OUTS (2026-12-10 22:18-22:22, admin6)  (CHR-Nexus only)
--   12 rows of Nexus.ScanTransactions (IDs below): B224-00030 IN/OUT/RETURN 18 x2 + B224-00026 IN/OUT/RETURN 36 x2.
--   PartStocks of STORE-OUTS are already 0 (no stock change). Backup first: Nexus.Bak_ScanTx_161. @Commit = 0 -> dry-run.
-- Rollback: 161_Clear_StoreOuts_Test_Scans_3_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @stk INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
DECLARE @ids TABLE (id INT PRIMARY KEY);
INSERT @ids VALUES (15451),(15452),(15453),(15454),(15455),(15456),(15457),(15458),(15459),(15460),(15461),(15462);

BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Bak_ScanTx_161', N'U') IS NULL   -- fixed ID list: the first run backs up all of them
    SELECT t.* INTO Nexus.Bak_ScanTx_161 FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids);
DELETE t FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids)
    AND t.TransactionID IN (SELECT TransactionID FROM Nexus.Bak_ScanTx_161);
DECLARE @n INT = @@ROWCOUNT;
DECLARE @left INT = (SELECT COUNT(*) FROM Nexus.ScanTransactions WHERE StockID = @stk), @sum DECIMAL(18,3) = (SELECT ISNULL(SUM(Quantity), 0) FROM Nexus.PartStocks WHERE StockID = @stk);
PRINT CONCAT('Deleted test scans: ', @n, ' (expected 12 on first run, 0 on re-run)');
PRINT CONCAT('Left at STORE-OUTS: ', @left, ' scans | stock total: ', @sum);
IF @n > 0
    INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES ('2124', 'SCRIPT_161', CONCAT(N'Deleted ', @n, N' TEST scans at STORE-OUTS (backup Nexus.Bak_ScanTx_161)'), 'STORE-OUTS', SYSDATETIME());
IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
