-- ============================================================================
-- 88_Stock_Zinc_Share_Parts.sql : Coating flow, part 2  (CHR-Nexus only)
--   นนท์ 2026-11-28: 2 stocks for coating - STORE-COAT = sent to / at coating (stock there = not back yet),
--   STORE-ZINC = "Store After Zinc Coating" (หน้างานเรียก Store หลัง Zinc) = coating done, returned.
--   Both use the parts already in STORE-SUB / STORE-FG (no new master data).
--   1) Nexus.Stocks.SharePartsFrom NVARCHAR(200) NULL = comma-separated stock codes whose parts this stock may receive:
--      a scan IN of a part that is in one of those stocks links the part to this stock automatically.
--   2) STORE-ZINC created like STORE-COAT (settings, Barcode Formats, Product Control layout, group COATING).
--   3) STORE-COAT and STORE-ZINC: SharePartsFrom = 'STORE-SUB,STORE-FG'.
--   Add-only (new column / new stock / value on the 2 coating stocks), safe to re-run.
-- Rollback: 88_Stock_Zinc_Share_Parts_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Stocks', N'SharePartsFrom') IS NULL ALTER TABLE Nexus.Stocks ADD SharePartsFrom NVARCHAR(200) NULL;
GO
DECLARE @coat INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-COAT');
IF @coat IS NULL BEGIN RAISERROR(N'STORE-COAT not found (run 86 first) - nothing was changed', 16, 1); RETURN; END
DECLARE @zinc INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-ZINC');

BEGIN TRAN;
    IF @zinc IS NULL
    BEGIN
        DECLARE @cols NVARCHAR(MAX) = (
            SELECT STRING_AGG(QUOTENAME(c.name), ', ')
            FROM sys.columns c
            WHERE c.object_id = OBJECT_ID(N'Nexus.Stocks') AND c.is_identity = 0 AND c.is_computed = 0
              AND c.name NOT IN (N'StockCode', N'StockName', N'SortNo', N'CreatedBy', N'CreatedDate', N'UpdatedBy', N'UpdatedDate', N'IsMain',
                                 N'PRExportPath', N'PRExcelMap', N'PRExcelStartRow'));
        DECLARE @sql NVARCHAR(MAX) = N'
        INSERT INTO Nexus.Stocks (StockCode, StockName, SortNo, CreatedBy, IsMain, ' + @cols + N')
        SELECT N''STORE-ZINC'', N''Store After Zinc Coating'', (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM Nexus.Stocks), N''SCRIPT88'', 0, ' + @cols + N'
        FROM Nexus.Stocks WHERE StockID = @src;
        SELECT @id = CAST(SCOPE_IDENTITY() AS INT);';
        EXEC sp_executesql @sql, N'@src INT, @id INT OUTPUT', @src = @coat, @id = @zinc OUTPUT;
        INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) SELECT @zinc, FormatID FROM Nexus.StockBarcodeFormats WHERE StockID = @coat;
        INSERT INTO Nexus.ProductControlSettings (StockID, ColumnOrder, GroupBy, QrContent, UpdatedBy, UpdatedDate, QrFields, QrLabel, FormFields, QrSep)
        SELECT @zinc, ColumnOrder, GroupBy, QrContent, N'SCRIPT88', GETDATE(), QrFields, QrLabel, FormFields, QrSep FROM Nexus.ProductControlSettings WHERE StockID = @coat;
    END

    UPDATE Nexus.Stocks SET SharePartsFrom = N'STORE-SUB,STORE-FG' WHERE StockID IN (@coat, @zinc) AND SharePartsFrom IS NULL;
    IF COL_LENGTH(N'Nexus.Stocks', N'StockGroup') IS NOT NULL
        EXEC sp_executesql N'UPDATE Nexus.Stocks SET StockGroup = N''COATING'' WHERE StockID = @z AND StockGroup IS NULL', N'@z INT', @z = @zinc;
COMMIT;
SELECT StockCode, StockName, SharePartsFrom FROM Nexus.Stocks WHERE StockID IN (@coat, @zinc);
GO
SET NOEXEC OFF;
