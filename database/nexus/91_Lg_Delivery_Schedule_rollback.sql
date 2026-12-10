-- rollback 91: drops the LG Delivery Schedule tables (ALL imported schedule data is lost) and the LG schema if empty.
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'LG.DsRows', N'U') IS NOT NULL DROP TABLE LG.DsRows;
IF OBJECT_ID(N'LG.DsFiles', N'U') IS NOT NULL DROP TABLE LG.DsFiles;
IF SCHEMA_ID(N'LG') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'LG')) EXEC (N'DROP SCHEMA LG');
GO
SET NOEXEC OFF;
