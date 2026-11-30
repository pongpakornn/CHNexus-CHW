-- ============================================================================
-- 103_Station_Store_Final_Cards.sql : workstation -> LINE-SIDE STORE + FINAL · stock cards for SIDELINE / FINAL  (CHR-Nexus only)
--   นนท์ 2026-11-30: "Store Side Line และ Final มาจาก WORKSTATION แต่ละ Station มีไม่เหมือนกัน"
--                    "Group Store Side Line / Final ที่ Store (Max-Min) ... เหมือน COATING"
--   1) Master.Workstations: StoreID (its LINE-SIDE STORE) + FinalID (its FINAL), both optional - new columns
--   2) Nexus.Stocks.StockGroup check widened: COATING / SIDELINE / FINAL (FINAL = new group on Store Max-Min)
--   3) a stock card for every LINE-SIDE STORE already registered (code = store code, group SIDELINE),
--      set up like STORE-COAT: every setting, barcode formats and Product Control layout copied from STORE-COAT
--      (parts shared from STORE-SUB / STORE-FG -> not listed in Master Data). Only codes not yet in Nexus.Stocks.
--      NOT copied: parts, quantities, scans, user rights (Nexus.Permissions is shared with CIMS -> ACCESS CONTROL;
--      Admin level 1 sees the stock at once). New LINE-SIDE STORE / FINAL registered later get their card from the API.
--   Add-only, safe to re-run. Rollback: 103_Station_Store_Final_Cards_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH(N'Master.LineSideStores', N'StoreType') IS NULL OR COL_LENGTH(N'Nexus.Stocks', N'StockGroup') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 102_Store_Chain_Final_FG.sql and 87_Stock_Group.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Master.Workstations', N'StoreID') IS NULL
    ALTER TABLE Master.Workstations ADD StoreID INT NULL CONSTRAINT FK_Workstations_Store REFERENCES Master.LineSideStores (StoreID);
GO
IF COL_LENGTH(N'Master.Workstations', N'FinalID') IS NULL
    ALTER TABLE Master.Workstations ADD FinalID INT NULL CONSTRAINT FK_Workstations_Final REFERENCES Master.LineSideStores (StoreID);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Stocks_StockGroup' AND definition LIKE N'%FINAL%')
BEGIN
    IF OBJECT_ID(N'Nexus.CK_Stocks_StockGroup', N'C') IS NOT NULL ALTER TABLE Nexus.Stocks DROP CONSTRAINT CK_Stocks_StockGroup;
    ALTER TABLE Nexus.Stocks ADD CONSTRAINT CK_Stocks_StockGroup CHECK (StockGroup IN (N'COATING', N'SIDELINE', N'FINAL'));
END
GO
DECLARE @src INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-COAT');
IF @src IS NULL BEGIN RAISERROR(N'STORE-COAT not found (template) - no stock cards made', 16, 1); RETURN; END

DECLARE @cols NVARCHAR(MAX) = (
    SELECT STRING_AGG(QUOTENAME(c.name), ', ')
    FROM sys.columns c
    WHERE c.object_id = OBJECT_ID(N'Nexus.Stocks') AND c.is_identity = 0 AND c.is_computed = 0
      AND c.name NOT IN (N'StockCode', N'StockName', N'SortNo', N'CreatedBy', N'CreatedDate', N'UpdatedBy', N'UpdatedDate', N'IsMain',
                         N'PRExportPath', N'PRExcelMap', N'PRExcelStartRow', N'StockGroup', N'FlowTo'));
DECLARE @sql NVARCHAR(MAX) = N'
INSERT INTO Nexus.Stocks (StockCode, StockName, SortNo, CreatedBy, IsMain, StockGroup, FlowTo, ' + @cols + N')
SELECT @code, @name, (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM Nexus.Stocks), N''SCRIPT103'', 0, N''SIDELINE'', NULL, ' + @cols + N'
FROM Nexus.Stocks WHERE StockID = @src;
SELECT @id = CAST(SCOPE_IDENTITY() AS INT);';

DECLARE @todo TABLE (Code NVARCHAR(30) PRIMARY KEY, Name NVARCHAR(200) NOT NULL);
INSERT INTO @todo SELECT s.StoreCode, ISNULL(NULLIF(s.StoreName, N''), s.StoreCode)
FROM Master.LineSideStores s
WHERE s.StoreType = N'LINESIDE' AND LEN(s.StoreCode) <= 30 AND NOT EXISTS (SELECT 1 FROM Nexus.Stocks k WHERE k.StockCode = s.StoreCode);

DECLARE @made TABLE (StockID INT, StockCode NVARCHAR(30));
BEGIN TRAN;
    DECLARE @code NVARCHAR(30), @name NVARCHAR(200), @id INT;
    DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT Code, Name FROM @todo;
    OPEN c; FETCH NEXT FROM c INTO @code, @name;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC sp_executesql @sql, N'@src INT, @code NVARCHAR(30), @name NVARCHAR(200), @id INT OUTPUT', @src = @src, @code = @code, @name = @name, @id = @id OUTPUT;
        INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) SELECT @id, FormatID FROM Nexus.StockBarcodeFormats WHERE StockID = @src;
        INSERT INTO Nexus.ProductControlSettings (StockID, ColumnOrder, GroupBy, QrContent, UpdatedBy, UpdatedDate, QrFields, QrLabel, FormFields, QrSep)
        SELECT @id, ColumnOrder, GroupBy, QrContent, N'SCRIPT103', GETDATE(), QrFields, QrLabel, FormFields, QrSep FROM Nexus.ProductControlSettings WHERE StockID = @src;
        INSERT INTO @made VALUES (@id, @code);
        FETCH NEXT FROM c INTO @code, @name;
    END
    CLOSE c; DEALLOCATE c;
COMMIT;
SELECT StockID, StockCode, N'SIDELINE' AS StockGroup FROM @made;
GO
SET NOEXEC OFF;
GO
