-- ============================================================================
-- 103_Station_Store_Final_Cards_rollback.sql : undo 103  (CHR-Nexus only)
--   Removes the stock cards made by script 103 (CreatedBy SCRIPT103) only while they have no parts and no scans,
--   drops Master.Workstations.StoreID / FinalID and puts the StockGroup check back to COATING / SIDELINE
--   (stops if a stock still uses group FINAL). Cards made later from the ZONE page are deleted on the Store page.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockGroup = N'FINAL')
BEGIN RAISERROR(N'Stocks in group FINAL still exist - delete them on the Store page first. Nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    DECLARE @ids TABLE (StockID INT PRIMARY KEY);
    INSERT INTO @ids SELECT s.StockID FROM Nexus.Stocks s
    WHERE s.CreatedBy = N'SCRIPT103'
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks i WHERE i.StockID = s.StockID)
      AND NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.StockID = s.StockID);
    DELETE FROM Nexus.ProductControlSettings WHERE StockID IN (SELECT StockID FROM @ids);
    DELETE FROM Nexus.StockBarcodeFormats WHERE StockID IN (SELECT StockID FROM @ids);
    DELETE FROM Nexus.Stocks WHERE StockID IN (SELECT StockID FROM @ids);
    SELECT RemovedCards = @@ROWCOUNT;
COMMIT;
GO
IF COL_LENGTH(N'Master.Workstations', N'FinalID') IS NOT NULL
BEGIN ALTER TABLE Master.Workstations DROP CONSTRAINT FK_Workstations_Final; ALTER TABLE Master.Workstations DROP COLUMN FinalID; END
GO
IF COL_LENGTH(N'Master.Workstations', N'StoreID') IS NOT NULL
BEGIN ALTER TABLE Master.Workstations DROP CONSTRAINT FK_Workstations_Store; ALTER TABLE Master.Workstations DROP COLUMN StoreID; END
GO
IF OBJECT_ID(N'Nexus.CK_Stocks_StockGroup', N'C') IS NOT NULL ALTER TABLE Nexus.Stocks DROP CONSTRAINT CK_Stocks_StockGroup;
ALTER TABLE Nexus.Stocks ADD CONSTRAINT CK_Stocks_StockGroup CHECK (StockGroup IN (N'COATING', N'SIDELINE'));
GO
SET NOEXEC OFF;
GO
