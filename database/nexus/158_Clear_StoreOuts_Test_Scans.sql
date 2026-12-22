-- ============================================================================
-- 158_Clear_StoreOuts_Test_Scans.sql : delete นนท์'s TEST scans at STORE-OUTS (2026-12-10, admin6)  (CHR-Nexus only)
--   Exactly 7 rows of Nexus.ScanTransactions (IDs below, StockID of STORE-OUTS). Clears SENT / READY on Multi-Scanner + Store (Max-Min).
--   PartStocks of STORE-OUTS are already 0 (no stock change). No other table references these rows.
--   Backup first: Nexus.Bak_ScanTx_158 (full rows). @Commit = 0 -> dry-run (prints counts, rolls back).
-- Rollback: 158_Clear_StoreOuts_Test_Scans_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @stk INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
DECLARE @ids TABLE (id INT PRIMARY KEY);
INSERT @ids VALUES (15154),(15155),(15156),(15157),(15164),(15165),(15166);

BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Bak_ScanTx_158', N'U') IS NULL
    SELECT t.* INTO Nexus.Bak_ScanTx_158 FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids);
ELSE
    INSERT Nexus.Bak_ScanTx_158 SELECT t.* FROM Nexus.ScanTransactions t
    WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids) AND t.TransactionID NOT IN (SELECT TransactionID FROM Nexus.Bak_ScanTx_158);

DELETE t FROM Nexus.ScanTransactions t WHERE t.StockID = @stk AND t.TransactionID IN (SELECT id FROM @ids)
    AND t.TransactionID IN (SELECT TransactionID FROM Nexus.Bak_ScanTx_158);
DECLARE @n INT = @@ROWCOUNT;
PRINT CONCAT('Deleted test scans: ', @n, ' (expected 7 on first run, 0 on re-run)');
DECLARE @left INT = (SELECT COUNT(*) FROM Nexus.ScanTransactions WHERE StockID = @stk), @bak INT = (SELECT COUNT(*) FROM Nexus.Bak_ScanTx_158);
PRINT CONCAT('Left at STORE-OUTS: ', @left);
PRINT CONCAT('Backup rows: ', @bak);
IF @n > 0
    INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES ('2124', 'SCRIPT_158', CONCAT(N'Deleted ', @n, N' TEST scans at STORE-OUTS (backup Nexus.Bak_ScanTx_158)'), 'STORE-OUTS', SYSDATETIME());

IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
