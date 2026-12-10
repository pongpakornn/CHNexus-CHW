-- ============================================================================
-- 151_Packing_Barcode_Format_rollback.sql : undo 151  (CHR-Nexus only)
--   removes the StorePacking / StorePackingB formats made by SCRIPT151 and their stock links. No other row is touched.
--   Printed packing cards can no longer be scanned after this.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    DECLARE @ids TABLE (FormatID INT);
    INSERT INTO @ids SELECT FormatID FROM Nexus.BarcodeFormats WHERE FormatName IN (N'StorePacking', N'StorePackingB') AND CreatedBy = N'SCRIPT151';
    DELETE FROM Nexus.StockBarcodeFormats WHERE FormatID IN (SELECT FormatID FROM @ids);   PRINT CONCAT('Links removed   ', @@ROWCOUNT);
    DELETE FROM Nexus.BarcodeFormats WHERE FormatID IN (SELECT FormatID FROM @ids);        PRINT CONCAT('Formats removed ', @@ROWCOUNT);
COMMIT;
GO
SET NOEXEC OFF;
GO
