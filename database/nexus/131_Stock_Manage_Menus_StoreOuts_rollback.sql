-- rollback 131: remove STORE-OUTS while still empty (no products / scans), then drop Nexus.Stocks.ManageMenus
--   STORE-OUTS already in use -> delete it from the Store page (ALL STOCKS) instead; ManageMenus is dropped anyway (= every stock back to default)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @outs INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-OUTS' AND CreatedBy = 'SCRIPT131');
IF @outs IS NOT NULL AND (EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @outs) OR EXISTS (SELECT 1 FROM Nexus.ScanTransactions WHERE StockID = @outs))
BEGIN RAISERROR(N'STORE-OUTS is already in use - delete it from the Store page (ALL STOCKS) instead', 16, 1); RETURN; END
BEGIN TRAN;
    IF @outs IS NOT NULL
    BEGIN
        DELETE FROM Nexus.StockBarcodeFormats WHERE StockID = @outs;
        DELETE FROM Nexus.ProductControlSettings WHERE StockID = @outs;
        DELETE FROM Nexus.Stocks WHERE StockID = @outs;
    END
    IF COL_LENGTH(N'Nexus.Stocks', N'ManageMenus') IS NOT NULL EXEC (N'ALTER TABLE Nexus.Stocks DROP COLUMN ManageMenus');
COMMIT;
SELECT Removed = N'STORE-OUTS + ManageMenus';
GO
SET NOEXEC OFF;
