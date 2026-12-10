-- rollback 89: drop Nexus.Stocks.FlowTo (the flow chips on the Store page disappear; no other data is touched)
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Stocks', N'FlowTo') IS NOT NULL EXEC (N'ALTER TABLE Nexus.Stocks DROP COLUMN FlowTo');
SELECT Removed = N'Nexus.Stocks.FlowTo';
GO
SET NOEXEC OFF;
