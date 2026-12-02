-- ============================================================================
-- 112_StoreSUB_Show_Scanned.sql : show in STORE-SUB every part already scanned IN there  (CHR-Nexus only)
--   นนท์ 2026-12-02: "Multi-Scanner ของ Store-Sub ที่มีการแสกนรับเข้ามา ... ปรับเป็นสถานะ Show ให้ไปแสดงที่ Store-Sub"
--   Only PartStocks.IsShow 0 -> 1 for STORE-SUB rows with a non-cancelled IN scan. Max / Min / Qty untouched.
--   Re-runnable (picks up parts scanned later). Backup: Nexus.PartStocks_Bak112 (rows changed, each run appended).
--   Rollback: 112_StoreSUB_Show_Scanned_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR NOT EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB')
BEGIN RAISERROR(N'Run on CHR-Nexus (STORE-SUB must exist) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @sub INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB');
IF OBJECT_ID(N'Nexus.PartStocks_Bak112', N'U') IS NULL
    SELECT TOP 0 PartID, StockID, IsShow, GETDATE() AS BackupDate INTO Nexus.PartStocks_Bak112 FROM Nexus.PartStocks;
BEGIN TRAN;
INSERT INTO Nexus.PartStocks_Bak112 (PartID, StockID, IsShow, BackupDate)
SELECT ps.PartID, ps.StockID, ps.IsShow, GETDATE() FROM Nexus.PartStocks ps
WHERE ps.StockID = @sub AND ISNULL(ps.IsShow, 0) = 0
  AND EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.PartID = ps.PartID AND t.StockID = @sub AND t.TransactionType = 'IN' AND ISNULL(t.IsCancelled, 0) = 0);
UPDATE ps SET IsShow = 1 FROM Nexus.PartStocks ps
WHERE ps.StockID = @sub AND ISNULL(ps.IsShow, 0) = 0
  AND EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.PartID = ps.PartID AND t.StockID = @sub AND t.TransactionType = 'IN' AND ISNULL(t.IsCancelled, 0) = 0);
SELECT Shown = @@ROWCOUNT;
COMMIT;
SELECT ShownInSubNow = COUNT(*) FROM Nexus.PartStocks WHERE StockID = @sub AND IsShow = 1;
GO
SET NOEXEC OFF;
