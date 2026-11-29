-- ============================================================================
-- 98_Delete_Suspect_Scans_Cons_rollback.sql : put the 3 deleted scans back from Nexus.ScanTransactions_Deleted98  (CHR-Nexus only)
--   Same TransactionID as before (IDENTITY_INSERT). Skips rows that already exist. Safe to re-run.
--   The backup table is kept (drop it by hand only when no longer needed).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.ScanTransactions_Deleted98', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 98_Delete_Suspect_Scans_Cons.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
SET IDENTITY_INSERT Nexus.ScanTransactions ON;
INSERT Nexus.ScanTransactions (TransactionID, UserID, PartID, PartACode, ReferenceNo, Quantity, TransactionType, BalanceAfter, TransactionDate, StockID, BoxChange, IsCancelled, AdjustNote, EmployeeID, Department, Layout)
SELECT b.TransactionID, b.UserID, b.PartID, b.PartACode, b.ReferenceNo, b.Quantity, b.TransactionType, b.BalanceAfter, b.TransactionDate, b.StockID, b.BoxChange, b.IsCancelled, b.AdjustNote, b.EmployeeID, b.Department, b.Layout
FROM Nexus.ScanTransactions_Deleted98 b
WHERE NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.TransactionID = b.TransactionID);
PRINT CONCAT(N'restored ', @@ROWCOUNT);
SET IDENTITY_INSERT Nexus.ScanTransactions OFF;
COMMIT;
GO
SET NOEXEC OFF;
GO
