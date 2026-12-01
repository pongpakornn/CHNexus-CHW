-- ============================================================================
-- 108_Hide_Sub_No_MaxMin_rollback.sql : undo 108  (CHR-Nexus only) - IsShow back from Nexus.PartStocks_Bak108
--   only rows still hidden (a part shown again by hand is left as is)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.PartStocks_Bak108', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 108 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE ps SET IsShow = b.IsShow, UpdatedDate = GETDATE()
FROM Nexus.PartStocks ps JOIN Nexus.PartStocks_Bak108 b ON b.StockID = ps.StockID AND b.PartID = ps.PartID
WHERE ps.IsShow = 0;
SELECT Restored = @@ROWCOUNT;
GO
SET NOEXEC OFF;
GO
