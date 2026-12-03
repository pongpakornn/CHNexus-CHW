-- 123 rollback: put back MAX / MIN from Nexus.PartStocks_Bak123 (CHR-Nexus only)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.PartStocks_Bak123', N'U') IS NULL BEGIN RAISERROR(N'No backup table - nothing to roll back', 16, 1); RETURN; END
UPDATE ps SET MaxQuantity = b.MaxQuantity, MinQuantity = b.MinQuantity, UpdatedDate = GETDATE()
FROM Nexus.PartStocks ps JOIN Nexus.PartStocks_Bak123 b ON b.StockID = ps.StockID AND b.PartID = ps.PartID;
SELECT Restored = @@ROWCOUNT;
GO
SET NOEXEC OFF;
GO
