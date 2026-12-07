-- rollback 145: put back the layout script 144 copied (only when nobody changed it after 145)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @pipe INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-PIPE');
UPDATE Nexus.ProductControlSettings
SET ColumnOrder = 'IMAGE,MODEL,CODE,NAME,PACKSIZE', FormFields = 'IMAGE,SUPPLIER,CATEGORY,CODE,NAME,PACKSIZE', UpdatedBy = 'SCRIPT144', UpdatedDate = GETDATE()
WHERE StockID = @pipe AND UpdatedBy = 'SCRIPT145';
SELECT Restored = @@ROWCOUNT;
GO
SET NOEXEC OFF;
