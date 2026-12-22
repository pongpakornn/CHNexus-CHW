-- rollback 96: drops LG.DsCells + LG.DsItems (items / quantities typed or imported after 96 are lost). LG.DsRows / LG.DsFiles (91) are untouched.
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;  -- filtered indexes need these
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'LG.DsCells', N'U') IS NOT NULL DROP TABLE LG.DsCells;
IF OBJECT_ID(N'LG.DsItems', N'U') IS NOT NULL DROP TABLE LG.DsItems;
GO
SET NOEXEC OFF;
