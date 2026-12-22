-- 163 rollback: STORE-OUTS back to the PART B column (old ColumnOrder from the SCRIPT_163 log row)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE s SET ColumnOrder = l.Reference, ShowColPartB = 1
FROM Nexus.Stocks s CROSS APPLY (SELECT TOP 1 Reference FROM Nexus.SystemLogs WHERE ActionType = 'SCRIPT_163' ORDER BY LogID DESC) l
WHERE s.StockCode = N'STORE-OUTS' AND l.Reference IS NOT NULL;
PRINT CONCAT('rows restored: ', @@ROWCOUNT);
GO
