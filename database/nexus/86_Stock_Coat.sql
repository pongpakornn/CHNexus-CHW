-- ============================================================================
-- 86_Stock_Coat.sql : new stock STORE-COAT "Coated Work-In-Process Store" set up like STORE-SUB  (CHR-Nexus only)
--   นนท์ 2026-11-28: Coating stock to see which PART B are at Coating · scan Barcode Format same as STORE-SUB.
--   Copied from STORE-SUB: every Nexus.Stocks setting (columns, scan channels, MAX-MIN, card style, ...) except
--   code / name / sort / audit / PR Excel file; its Barcode Formats (Nexus.StockBarcodeFormats);
--   its Product Control layout (Nexus.ProductControlSettings).
--   NOT copied: parts, quantities, scans, custom fields, user rights (Nexus.Permissions is shared with CIMS -> give
--   rights in ACCESS CONTROL; Admin level 1 sees the stock at once). Store Sideline: later (per zone).
--   Add-only, safe to re-run (does nothing if STORE-COAT exists). Rollback: 86_Stock_Coat_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @sub INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB');
IF @sub IS NULL BEGIN RAISERROR(N'STORE-SUB not found - nothing was changed', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockCode = 'STORE-COAT') BEGIN SELECT Result = N'STORE-COAT already exists - nothing changed'; RETURN; END

-- every copyable column of Nexus.Stocks (identity / code / name / sort / audit / PR Excel file are set or left out)
DECLARE @cols NVARCHAR(MAX) = (
    SELECT STRING_AGG(QUOTENAME(c.name), ', ')
    FROM sys.columns c
    WHERE c.object_id = OBJECT_ID(N'Nexus.Stocks') AND c.is_identity = 0 AND c.is_computed = 0
      AND c.name NOT IN (N'StockCode', N'StockName', N'SortNo', N'CreatedBy', N'CreatedDate', N'UpdatedBy', N'UpdatedDate', N'IsMain',
                         N'PRExportPath', N'PRExcelMap', N'PRExcelStartRow'));
DECLARE @sql NVARCHAR(MAX) = N'
INSERT INTO Nexus.Stocks (StockCode, StockName, SortNo, CreatedBy, IsMain, ' + @cols + N')
SELECT N''STORE-COAT'', N''Coated Work-In-Process Store'', (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM Nexus.Stocks), N''SCRIPT86'', 0, ' + @cols + N'
FROM Nexus.Stocks WHERE StockID = @sub;
SELECT @id = CAST(SCOPE_IDENTITY() AS INT);';

BEGIN TRAN;
    DECLARE @coat INT;
    EXEC sp_executesql @sql, N'@sub INT, @id INT OUTPUT', @sub = @sub, @id = @coat OUTPUT;

    INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) SELECT @coat, FormatID FROM Nexus.StockBarcodeFormats WHERE StockID = @sub;
    DECLARE @fmts INT = @@ROWCOUNT;

    INSERT INTO Nexus.ProductControlSettings (StockID, ColumnOrder, GroupBy, QrContent, UpdatedBy, UpdatedDate, QrFields, QrLabel, FormFields, QrSep)
    SELECT @coat, ColumnOrder, GroupBy, QrContent, N'SCRIPT86', GETDATE(), QrFields, QrLabel, FormFields, QrSep FROM Nexus.ProductControlSettings WHERE StockID = @sub;
    DECLARE @layout INT = @@ROWCOUNT;
COMMIT;
SELECT StockID = @coat, StockCode = N'STORE-COAT', BarcodeFormats = @fmts, ProductControlLayout = @layout;
GO
SET NOEXEC OFF;
