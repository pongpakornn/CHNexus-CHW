-- rollback 144: remove STORE-PIPE and the parts script 144 added - only when nothing was done with them yet
--   rows removed: STORE-PIPE rows still hidden with 0 qty / box / MAX / MIN · parts: created by 144 (QR = code, Bin N/A, Category DK/DH/EM,
--   not shown in STORE-MAT, 0 stock), no other stock row, no coil, no scan, no PR line · the stock: only when it has no rows left
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @pipe INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-PIPE' AND CreatedBy = 'SCRIPT144');
BEGIN TRAN;
    DELETE s FROM Nexus.PartStocks s
    WHERE s.StockID = @pipe AND s.IsShow = 0 AND ISNULL(s.Quantity, 0) = 0 AND ISNULL(s.BoxQuantity, 0) = 0 AND ISNULL(s.MaxQuantity, 0) = 0 AND ISNULL(s.MinQuantity, 0) = 0;
    DECLARE @rows INT = @@ROWCOUNT;
    DELETE p FROM Nexus.Parts p
    WHERE (p.PartCode LIKE 'DK%' OR p.PartCode LIKE 'DH%' OR p.PartCode LIKE 'EM%') AND p.Category = LEFT(p.PartCode, 2) AND p.QRCode = p.PartCode
      AND p.Bin = N'N/A' AND p.IsShowInMaster = 0 AND ISNULL(p.StockQuantity, 0) = 0
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks s WHERE s.PartID = p.PartID)
      AND NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = p.PartID)
      AND (OBJECT_ID('Nexus.ScanTransactions') IS NULL OR NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.PartID = p.PartID))
      AND (OBJECT_ID('Nexus.PRDetails') IS NULL OR NOT EXISTS (SELECT 1 FROM Nexus.PRDetails d WHERE d.PartID = p.PartID));
    DECLARE @parts INT = @@ROWCOUNT, @stk INT = 0;
    IF @pipe IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @pipe)
    BEGIN
        DELETE FROM Nexus.ProductControlSettings WHERE StockID = @pipe;
        DELETE FROM Nexus.StockBarcodeFormats WHERE StockID = @pipe;
        DELETE FROM Nexus.Stocks WHERE StockID = @pipe;
        SET @stk = @@ROWCOUNT;
    END
    SELECT PipeRowsRemoved = @rows, PartsRemoved = @parts, StockRemoved = @stk;
COMMIT;
GO
SET NOEXEC OFF;
