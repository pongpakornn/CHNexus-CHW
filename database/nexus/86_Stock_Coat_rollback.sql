-- rollback 86: remove STORE-COAT only while it is still empty (no part, scan, coil, PR or import uses it)
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @coat INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-COAT' AND CreatedBy = 'SCRIPT86');
IF @coat IS NULL BEGIN SELECT Result = N'STORE-COAT (SCRIPT86) not found - nothing to roll back'; RETURN; END
IF EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @coat) OR EXISTS (SELECT 1 FROM Nexus.ScanTransactions WHERE StockID = @coat)
   OR EXISTS (SELECT 1 FROM Nexus.Coils WHERE StockID = @coat) OR EXISTS (SELECT 1 FROM Nexus.PRHeaders WHERE StockID = @coat)
   OR EXISTS (SELECT 1 FROM Nexus.StockImports WHERE StockID = @coat)
BEGIN RAISERROR(N'STORE-COAT is already in use - delete it from the Store page (ALL STOCKS) instead', 16, 1); RETURN; END
BEGIN TRAN;
    DELETE FROM Nexus.StockBarcodeFormats WHERE StockID = @coat;
    DELETE FROM Nexus.ProductControlSettings WHERE StockID = @coat;
    DELETE FROM Nexus.Stocks WHERE StockID = @coat;
COMMIT;
SELECT Removed = N'STORE-COAT';
GO
SET NOEXEC OFF;
