-- 159 rollback: STORE-OUTS stock of B224-00030 back to 18 (only if still 0)  (CHR-Nexus only)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE ps SET Quantity = 18 FROM Nexus.PartStocks ps
WHERE ps.StockID = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS')
  AND ps.PartID = (SELECT PartID FROM Nexus.Parts WHERE PartB = N'B224-00030') AND ps.Quantity = 0;
PRINT CONCAT(N'rows restored: ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
