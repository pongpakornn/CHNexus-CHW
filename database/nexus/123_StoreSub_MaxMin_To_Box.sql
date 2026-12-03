-- ============================================================================
-- 123_StoreSub_MaxMin_To_Box.sql : STORE-SUB MAX / MIN stored in PCS -> BOX  (CHR-Nexus only)
--   นนท์ 2026-12-03 (asked): STORE-SUB compares MAX / MIN in BOX (MaxMinBasis = BOX) but 4 parts hold PCS
--   (B124-00075 4482/1350 · B129-00006 5600/1600 · B229-00003 1440/360 · B229-00004 1440/360, all = box x PackSize)
--   -> STOCK (BOX) 8 vs MIN 1600 = always red. Fix: MAX / MIN / PackSize for exactly these parts (both divide evenly).
--   Backup: Nexus.PartStocks_Bak123 (Max / Min before). Rollback: 123_StoreSub_MaxMin_To_Box_rollback.sql · re-runnable.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @sub INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB' AND MaxMinBasis = 'BOX');
IF @sub IS NULL BEGIN RAISERROR(N'STORE-SUB (MAX/MIN in BOX) not found - nothing was changed', 16, 1); RETURN; END
IF OBJECT_ID(N'Nexus.PartStocks_Bak123', N'U') IS NULL
    CREATE TABLE Nexus.PartStocks_Bak123 (StockID INT NOT NULL, PartID INT NOT NULL, MaxQuantity DECIMAL(18,3) NULL, MinQuantity DECIMAL(18,3) NULL, BackupDate DATETIME NOT NULL DEFAULT (GETDATE()), CONSTRAINT PK_PartStocks_Bak123 PRIMARY KEY (StockID, PartID));
DECLARE @t TABLE (PartID INT PRIMARY KEY, Pack INT);
INSERT INTO @t
SELECT p.PartID, TRY_CAST(p.PackSize AS INT) FROM Nexus.Parts p JOIN Nexus.PartStocks ps ON ps.PartID = p.PartID AND ps.StockID = @sub
WHERE p.PartB IN ('B124-00075', 'B129-00006', 'B229-00003', 'B229-00004')
  AND TRY_CAST(p.PackSize AS INT) > 1
  AND ps.MaxQuantity >= TRY_CAST(p.PackSize AS INT) AND ps.MaxQuantity % TRY_CAST(p.PackSize AS INT) = 0 AND ps.MinQuantity % TRY_CAST(p.PackSize AS INT) = 0;
BEGIN TRAN;
    INSERT INTO Nexus.PartStocks_Bak123 (StockID, PartID, MaxQuantity, MinQuantity)
    SELECT ps.StockID, ps.PartID, ps.MaxQuantity, ps.MinQuantity FROM Nexus.PartStocks ps JOIN @t t ON t.PartID = ps.PartID
    WHERE ps.StockID = @sub AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks_Bak123 b WHERE b.StockID = ps.StockID AND b.PartID = ps.PartID);
    UPDATE ps SET MaxQuantity = ps.MaxQuantity / t.Pack, MinQuantity = ps.MinQuantity / t.Pack, UpdatedDate = GETDATE()
    FROM Nexus.PartStocks ps JOIN @t t ON t.PartID = ps.PartID
    WHERE ps.StockID = @sub;
    DECLARE @n INT = @@ROWCOUNT;
    INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    SELECT '2124', 'STOCK_MAXMIN_FIX', N'STORE-SUB: MAX / MIN จาก PCS เป็น BOX (÷ PackSize) ' + CAST(@n AS NVARCHAR(10)) + N' รายการ · script 123', 'STORE-SUB', GETDATE() WHERE @n > 0;
COMMIT;
SELECT Converted = @n;
SELECT p.PartB, p.PackSize, ps.MaxQuantity, ps.MinQuantity, ps.BoxQuantity FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID
WHERE ps.StockID = @sub AND p.PartB IN ('B124-00075', 'B129-00006', 'B229-00003', 'B229-00004');
GO
SET NOEXEC OFF;
GO
