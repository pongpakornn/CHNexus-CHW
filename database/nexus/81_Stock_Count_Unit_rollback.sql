-- rollback 81: back to COIL everywhere (drop Nexus.Stocks.CountUnit)
SET NOCOUNT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.CK_Stocks_CountUnit') IS NOT NULL ALTER TABLE Nexus.Stocks DROP CONSTRAINT CK_Stocks_CountUnit;
IF COL_LENGTH(N'Nexus.Stocks', N'CountUnit') IS NOT NULL ALTER TABLE Nexus.Stocks DROP COLUMN CountUnit;
GO
SET NOEXEC OFF;
