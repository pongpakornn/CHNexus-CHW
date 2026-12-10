-- rollback 87: drop Nexus.Stocks.StockGroup
SET NOCOUNT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.CK_Stocks_StockGroup') IS NOT NULL ALTER TABLE Nexus.Stocks DROP CONSTRAINT CK_Stocks_StockGroup;
IF COL_LENGTH(N'Nexus.Stocks', N'StockGroup') IS NOT NULL ALTER TABLE Nexus.Stocks DROP COLUMN StockGroup;
GO
SET NOEXEC OFF;
