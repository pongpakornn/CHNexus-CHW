-- ============================================================================
-- 146_Store_Sub_Restore_MaxMin_Show_rollback.sql : put STORE-SUB MAX / MIN / SHOW back to the values saved by script 146
--   (Nexus.Bak_PartStocks_SUB_20261208). Stock quantity is not touched. The backup table is kept.  (CHR-Nexus only)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.Bak_PartStocks_SUB_20261208') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after script 146 only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE n SET MaxQuantity = b.MaxQuantity, MinQuantity = b.MinQuantity, IsShow = b.IsShow, UpdatedDate = GETDATE()
FROM Nexus.PartStocks n JOIN Nexus.Bak_PartStocks_SUB_20261208 b ON b.StockID = n.StockID AND b.PartID = n.PartID;
PRINT CONCAT('Rolled back rows: ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
GO
