-- ============================================================================
-- 146_Store_Sub_Restore_MaxMin_Show.sql : undo the wrong IMPORT MAX-MIN on STORE-SUB (2026-12-08 10:45, admin7,
--   old file STORE-SUB_Template_Max-Min_02-12-2026-16.29.14.xlsx)  (CHR-Nexus only)
--   Source of the old values = backup CHR-Nexus_20261207_200001.bak restored as [CHR-Nexus-Restore-20261207]
--   (the import was the only STORE-SUB change between the backup and the import).
--   Restores ONLY MaxQuantity, MinQuantity, IsShow of STORE-SUB (StockID 28). Stock quantity is NOT touched.
--   Current values are copied first to Nexus.Bak_PartStocks_SUB_20261208. Safe to re-run (only rows that differ).
-- Rollback: 146_Store_Sub_Restore_MaxMin_Show_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
IF DB_ID(N'CHR-Nexus-Restore-20261207') IS NULL BEGIN RAISERROR(N'Restore DB CHR-Nexus-Restore-20261207 missing - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @stk INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-SUB');
IF @stk IS NULL OR @stk <> 28 BEGIN RAISERROR(N'STORE-SUB is not StockID 28 - nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Bak_PartStocks_SUB_20261208') IS NULL
    SELECT n.StockID, n.PartID, n.MaxQuantity, n.MinQuantity, n.IsShow, n.UpdatedDate, GETDATE() AS BackupDate
    INTO Nexus.Bak_PartStocks_SUB_20261208
    FROM Nexus.PartStocks n
    JOIN [CHR-Nexus-Restore-20261207].Nexus.PartStocks o ON o.StockID = n.StockID AND o.PartID = n.PartID
    WHERE n.StockID = @stk
      AND (ISNULL(o.MaxQuantity, -1) <> ISNULL(n.MaxQuantity, -1) OR ISNULL(o.MinQuantity, -1) <> ISNULL(n.MinQuantity, -1)
           OR ISNULL(o.IsShow, 0) <> ISNULL(n.IsShow, 0));
DECLARE @n INT = (SELECT COUNT(*) FROM Nexus.Bak_PartStocks_SUB_20261208); PRINT CONCAT('Backup rows: ', @n);
SET @n = (SELECT COUNT(*) FROM Nexus.Bak_PartStocks_SUB_20261208 WHERE UpdatedDate > '2026-12-08 10:46'); PRINT CONCAT('Edited after the import (info): ', @n);

UPDATE n SET MaxQuantity = o.MaxQuantity, MinQuantity = o.MinQuantity, IsShow = o.IsShow, UpdatedDate = GETDATE()
FROM Nexus.PartStocks n
JOIN [CHR-Nexus-Restore-20261207].Nexus.PartStocks o ON o.StockID = n.StockID AND o.PartID = n.PartID
WHERE n.StockID = @stk
  AND (ISNULL(o.MaxQuantity, -1) <> ISNULL(n.MaxQuantity, -1) OR ISNULL(o.MinQuantity, -1) <> ISNULL(n.MinQuantity, -1)
       OR ISNULL(o.IsShow, 0) <> ISNULL(n.IsShow, 0));
PRINT CONCAT('Restored rows: ', @@ROWCOUNT);
SET @n = (SELECT COUNT(*) FROM Nexus.PartStocks WHERE StockID = @stk AND IsShow = 1); PRINT CONCAT('STORE-SUB shown now: ', @n);

INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES (N'2124', N'STOCK_MAXMIN_FIX', N'STORE-SUB: restore MAX / MIN / SHOW from backup 2026-12-07 20:00 (undo wrong import 2026-12-08 10:45) - script 146', N'STORE-SUB', GETDATE());
COMMIT;
GO
SET NOEXEC OFF;
GO
