-- ============================================================================
-- 159_Fix_StoreOuts_B224_Stock.sql : STORE-OUTS stock of B224-00030 back to 0  (CHR-Nexus only)
--   Scans IN 18 -> OUT 18 -> RETURN 18 (2026-12-10 21:38-21:40) leave 0 at STORE-OUTS, but editing MAX/MIN in the SENT OUT view
--   (21:40:00) also saved the view amount 18 as QTY (bug fixed in the same release). Only this one PartStocks row changes, only if it is still 18.
--   Old value goes to SystemLogs (Reference = old qty). @Commit = 0 -> dry-run (prints counts, rolls back).
-- Rollback: 159_Fix_StoreOuts_B224_Stock_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @stk INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
DECLARE @pt INT = (SELECT PartID FROM Nexus.Parts WHERE PartB = N'B224-00030');
DECLARE @n INT;
BEGIN TRAN;
UPDATE Nexus.PartStocks SET Quantity = 0 WHERE StockID = @stk AND PartID = @pt AND Quantity = 18;
SET @n = @@ROWCOUNT;
IF @n = 1 INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES (N'2124', N'DB_SCRIPT_159', N'| Stock: STORE-OUTS | B224-00030 STOCK 18 -> 0 (view QTY saved by MAX/MIN edit)', N'18', GETDATE());
DECLARE @now DECIMAL(18,3) = (SELECT Quantity FROM Nexus.PartStocks WHERE StockID = @stk AND PartID = @pt);
PRINT CONCAT(N'rows updated: ', @n, N' | stock now: ', @now);
IF @Commit = 1 COMMIT ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN: rolled back'; END
GO
SET NOEXEC OFF;
