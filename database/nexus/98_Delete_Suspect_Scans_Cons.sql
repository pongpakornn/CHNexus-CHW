-- ============================================================================
-- 98_Delete_Suspect_Scans_Cons.sql : delete the 3 mis-scans of LW33-03002 in STORE-CONS  (CHR-Nexus only)
--   นนท์ 2026-11-30: barcode scanned into the qty box on 10 Nov (JANJIRA) -> IN 33,030,021 / IN 30,030,023 / OUT 63,060,047.
--   STORE-CONS is not in use yet, so the rows are deleted (asked by นนท์).
--   Rows are copied to Nexus.ScanTransactions_Deleted98 first (backup, used by the rollback script).
--   Only TransactionID 1788 / 1789 / 1790 AND StockID 29 AND Quantity >= 100000 are touched. PartStocks is NOT changed.
--   Triggers on ScanTransactions fire on INSERT only (checked), so DELETE runs nothing else.
--   @Commit = 0 -> dry-run (prints counts, rolls back). Safe to re-run.
-- Rollback: 98_Delete_Suspect_Scans_Cons_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;

BEGIN TRAN;

IF OBJECT_ID(N'Nexus.ScanTransactions_Deleted98', N'U') IS NULL
    SELECT TOP 0 * INTO Nexus.ScanTransactions_Deleted98 FROM Nexus.ScanTransactions;  -- same columns (TransactionID keeps identity here, fine for a backup)

DECLARE @ids TABLE (TransactionID int PRIMARY KEY);
INSERT @ids SELECT TransactionID FROM Nexus.ScanTransactions
WHERE TransactionID IN (1788, 1789, 1790) AND StockID = 29 AND Quantity >= 100000;

SET IDENTITY_INSERT Nexus.ScanTransactions_Deleted98 ON;
INSERT Nexus.ScanTransactions_Deleted98 (TransactionID, UserID, PartID, PartACode, ReferenceNo, Quantity, TransactionType, BalanceAfter, TransactionDate, StockID, BoxChange, IsCancelled, AdjustNote, EmployeeID, Department, Layout)
SELECT t.TransactionID, t.UserID, t.PartID, t.PartACode, t.ReferenceNo, t.Quantity, t.TransactionType, t.BalanceAfter, t.TransactionDate, t.StockID, t.BoxChange, t.IsCancelled, t.AdjustNote, t.EmployeeID, t.Department, t.Layout
FROM Nexus.ScanTransactions t JOIN @ids i ON i.TransactionID = t.TransactionID
WHERE NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions_Deleted98 b WHERE b.TransactionID = t.TransactionID);
DECLARE @backed int = @@ROWCOUNT;
SET IDENTITY_INSERT Nexus.ScanTransactions_Deleted98 OFF;

DELETE t FROM Nexus.ScanTransactions t JOIN @ids i ON i.TransactionID = t.TransactionID;
DECLARE @deleted int = @@ROWCOUNT;

SELECT @backed AS BackedUp, @deleted AS Deleted,
       (SELECT COUNT(*) FROM Nexus.ScanTransactions WHERE Quantity >= 100000) AS SuspectLeft;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN rolled back' END;
GO
SET NOEXEC OFF;
GO
