/* ============================================================================
   CHR-Nexus 126: clear the TEST scan history of STORE-COAT (35) and STORE-ZINC (37) (นนท์ 2026-12-03)
   Deletes Nexus.ScanTransactions rows of these two stocks only. Balances (Nexus.PartStocks) are NOT changed.
   ScanTransactions triggers fire on INSERT only; no FK / StockTransfers / ScanAdjustments point at these rows (checked).
   Rows are copied first to Nexus.ScanTransactions_Bak126 (rollback: 126_Clear_Coat_Zinc_Scans_rollback.sql).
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

BEGIN TRAN;
DECLARE @coat INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-COAT'),
        @zinc INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-ZINC');
IF @coat IS NULL OR @zinc IS NULL
BEGIN
    RAISERROR(N'STORE-COAT / STORE-ZINC not found.', 16, 1);
    ROLLBACK;
    RETURN;
END;

IF OBJECT_ID(N'Nexus.ScanTransactions_Bak126') IS NULL
    SELECT * INTO Nexus.ScanTransactions_Bak126 FROM Nexus.ScanTransactions WHERE StockID IN (@coat, @zinc);
ELSE
    INSERT INTO Nexus.ScanTransactions_Bak126 SELECT * FROM Nexus.ScanTransactions t
    WHERE t.StockID IN (@coat, @zinc) AND NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions_Bak126 b WHERE b.TransactionID = t.TransactionID);

DELETE FROM Nexus.ScanTransactions WHERE StockID IN (@coat, @zinc);
PRINT N'ScanTransactions (COAT + ZINC) deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
VALUES (N'2124', N'SCAN_CLEAR_TEST', N'Script 126: STORE-COAT / STORE-ZINC test scans cleared (backup Nexus.ScanTransactions_Bak126)', N'126', GETDATE(), N'SCRIPT');
COMMIT;
PRINT N'126 done';
