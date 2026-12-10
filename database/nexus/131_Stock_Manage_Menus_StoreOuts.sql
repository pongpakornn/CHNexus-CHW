-- ============================================================================
-- 131_Stock_Manage_Menus_StoreOuts.sql  (CHR-Nexus only)  - PLAN-1204 S7 + S8
--   1) Nexus.Stocks.ManageMenus NVARCHAR(100) NULL = MANAGE STOCK menus a stock uses (ADD,ADJUST,HIDE,HISTORY)
--      NULL = as before (coil stock STORE-MAT / STORE-PANTA: every menu · other stocks: none). Set in EDIT STOCK.
--   2) New stock STORE-OUTS "Store Out Source" (group COATING = SUBCONTRACT STORE), copied from STORE-COAT
--      (settings, SharePartsFrom, Barcode Formats, Product Control settings), FlowTo = 'STORE-OUTS' = one-stock flow:
--      scan IN = รอส่ง · OUT = ส่งออก (sent) · RETURN at STORE-OUTS = พร้อมใช้งาน (flow ends).
--   Add-only (new column + new row), STORE-COAT / STORE-ZINC untouched, safe to re-run.
--   Rights of STORE-OUTS (SystemID = STORE-OUTS) are NOT scripted (Nexus.Permissions shared with CIMS): tick them in ACCESS CONTROL.
-- Rollback: 131_Stock_Manage_Menus_StoreOuts_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Stocks', N'ManageMenus') IS NULL ALTER TABLE Nexus.Stocks ADD ManageMenus NVARCHAR(100) NULL;
GO
DECLARE @coat INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-COAT');
IF @coat IS NULL BEGIN RAISERROR(N'STORE-COAT not found - nothing was changed', 16, 1); RETURN; END
DECLARE @outs INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-OUTS');
DECLARE @added INT = 0, @fmts INT = 0, @pcs INT = 0;

BEGIN TRAN;
    IF @outs IS NULL
    BEGIN
        DECLARE @cols NVARCHAR(MAX) = (
            SELECT STRING_AGG(QUOTENAME(c.name), ', ')
            FROM sys.columns c
            WHERE c.object_id = OBJECT_ID(N'Nexus.Stocks') AND c.is_identity = 0 AND c.is_computed = 0
              AND c.name NOT IN (N'StockCode', N'StockName', N'SortNo', N'CreatedBy', N'CreatedDate', N'UpdatedBy', N'UpdatedDate', N'IsMain',
                                 N'PRExportPath', N'PRExcelMap', N'PRExcelStartRow', N'FlowTo', N'ManageMenus'));
        DECLARE @sql NVARCHAR(MAX) = N'
        INSERT INTO Nexus.Stocks (StockCode, StockName, SortNo, CreatedBy, IsMain, FlowTo, ' + @cols + N')
        SELECT N''STORE-OUTS'', N''Store Out Source'', (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM Nexus.Stocks), N''SCRIPT131'', 0, N''STORE-OUTS'', ' + @cols + N'
        FROM Nexus.Stocks WHERE StockID = @src;
        SELECT @id = CAST(SCOPE_IDENTITY() AS INT);';
        EXEC sp_executesql @sql, N'@src INT, @id INT OUTPUT', @src = @coat, @id = @outs OUTPUT;
        SET @added = 1;

        INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) SELECT @outs, FormatID FROM Nexus.StockBarcodeFormats WHERE StockID = @coat;
        SET @fmts = @@ROWCOUNT;

        DECLARE @pc NVARCHAR(MAX) = (
            SELECT STRING_AGG(QUOTENAME(c.name), ', ')
            FROM sys.columns c
            WHERE c.object_id = OBJECT_ID(N'Nexus.ProductControlSettings') AND c.is_identity = 0 AND c.is_computed = 0
              AND c.name NOT IN (N'StockID', N'UpdatedBy', N'UpdatedDate'));
        SET @sql = N'INSERT INTO Nexus.ProductControlSettings (StockID, UpdatedBy, UpdatedDate, ' + @pc + N')
                     SELECT @id, N''SCRIPT131'', GETDATE(), ' + @pc + N' FROM Nexus.ProductControlSettings WHERE StockID = @src;
                     SELECT @n = @@ROWCOUNT;';
        EXEC sp_executesql @sql, N'@src INT, @id INT, @n INT OUTPUT', @src = @coat, @id = @outs, @n = @pcs OUTPUT;
    END
COMMIT;
SELECT AddedStock = @added, BarcodeFormats = @fmts, ProductControlSettings = @pcs;
SELECT StockID, StockCode, StockName, StockGroup, SharePartsFrom, FlowTo, ManageMenus FROM Nexus.Stocks WHERE StockCode IN ('STORE-COAT', 'STORE-ZINC', 'STORE-OUTS');
GO
SET NOEXEC OFF;
