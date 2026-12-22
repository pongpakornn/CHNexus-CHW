-- ============================================================================
-- 162_Clear_StoreOuts_Test_Scans_4.sql : delete นนท์'s 4th round of TEST scans at STORE-OUTS (2026-12-10 22:53-22:57, admin6)  (CHR-Nexus only)
--   15 rows of Nexus.ScanTransactions (IDs below): B224-00026 / B224-00030 IN/OUT/RETURN + 3 READYOUT (PRODUCTION, no dest IN).
--   PartStocks of STORE-OUTS are already 0 (no stock change). Backup first: Nexus.Bak_ScanTx_162. @Commit = 0 -> dry-run.
-- Rollback: 162_Clear_StoreOuts_Test_Scans_4_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @stk INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
DECLARE @ids TABLE (id INT PRIMARY KEY);
INSERT @ids VALUES (15463),(15464),(15465),(15466),(15467),(15468),(15469),(15470),(15471),(15472),(15473),(15474),(15475),(15476),(15477);

BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Bak_ScanTx_162', N'U') IS NULL   -- fixed ID list: the first run backs up all of them
    SELECT t.* INTO Nexus.Bak_ScanTx_162 FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids);
DELETE t FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids)
    AND t.TransactionID IN (SELECT TransactionID FROM Nexus.Bak_ScanTx_162);
DECLARE @n INT = @@ROWCOUNT;
DECLARE @left INT = (SELECT COUNT(*) FROM Nexus.ScanTransactions WHERE StockID = @stk), @sum DECIMAL(18,3) = (SELECT ISNULL(SUM(Quantity), 0) FROM Nexus.PartStocks WHERE StockID = @stk);
PRINT CONCAT('Deleted test scans: ', @n, ' (expected 15 on first run, 0 on re-run)');
PRINT CONCAT('Left at STORE-OUTS: ', @left, ' scans | stock total: ', @sum);
IF @n > 0
    INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES ('2124', 'SCRIPT_162', CONCAT(N'Deleted ', @n, N' TEST scans at STORE-OUTS (backup Nexus.Bak_ScanTx_162)'), 'STORE-OUTS', SYSDATETIME());
IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
