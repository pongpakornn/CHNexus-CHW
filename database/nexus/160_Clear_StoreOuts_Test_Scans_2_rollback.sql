-- 160 rollback: put the deleted STORE-OUTS test scans back (same TransactionIDs) + the old stock of B224-00030
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.Bak_ScanTx_160', N'U') IS NULL BEGIN RAISERROR(N'No backup table - nothing to restore', 16, 1); SET NOEXEC ON; END
GO
DECLARE @cols NVARCHAR(MAX) = STUFF((SELECT ',' + QUOTENAME(name) FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.ScanTransactions') AND is_computed = 0 ORDER BY column_id FOR XML PATH('')), 1, 1, '');
DECLARE @sql NVARCHAR(MAX) = N'SET IDENTITY_INSERT Nexus.ScanTransactions ON;
INSERT Nexus.ScanTransactions (' + @cols + N') SELECT ' + @cols + N' FROM Nexus.Bak_ScanTx_160 b WHERE NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.TransactionID = b.TransactionID);
PRINT CONCAT(''Restored scans: '', @@ROWCOUNT);
SET IDENTITY_INSERT Nexus.ScanTransactions OFF;';
EXEC (@sql);
IF OBJECT_ID(N'Nexus.Bak_PartStocks_160', N'U') IS NOT NULL
    UPDATE ps SET Quantity = b.Quantity, BoxQuantity = b.BoxQuantity FROM Nexus.PartStocks ps
    JOIN Nexus.Bak_PartStocks_160 b ON b.StockID = ps.StockID AND b.PartID = ps.PartID;
GO
