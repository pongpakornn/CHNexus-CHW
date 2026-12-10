-- rollback 88: remove STORE-ZINC while still empty, then drop Nexus.Stocks.SharePartsFrom
--   parts linked to STORE-COAT by scans stay (they hold scan history); remove them in Product Control if needed
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @zinc INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-ZINC' AND CreatedBy = 'SCRIPT88');
IF @zinc IS NOT NULL AND (EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @zinc) OR EXISTS (SELECT 1 FROM Nexus.ScanTransactions WHERE StockID = @zinc))
BEGIN RAISERROR(N'STORE-ZINC is already in use - delete it from the Store page (ALL STOCKS) instead', 16, 1); RETURN; END
BEGIN TRAN;
    IF @zinc IS NOT NULL
    BEGIN
        DELETE FROM Nexus.StockBarcodeFormats WHERE StockID = @zinc;
        DELETE FROM Nexus.ProductControlSettings WHERE StockID = @zinc;
        DELETE FROM Nexus.Stocks WHERE StockID = @zinc;
    END
    IF COL_LENGTH(N'Nexus.Stocks', N'SharePartsFrom') IS NOT NULL EXEC (N'ALTER TABLE Nexus.Stocks DROP COLUMN SharePartsFrom');
COMMIT;
SELECT Removed = N'STORE-ZINC + SharePartsFrom';
GO
SET NOEXEC OFF;
