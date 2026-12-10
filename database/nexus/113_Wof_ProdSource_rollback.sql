-- 113_Wof_ProdSource_rollback.sql : remove PC.WoPlans.ProdSource (plans go back to EDP-for-all). CHR-Nexus only.
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.CK_WoPlans_ProdSource', N'C') IS NOT NULL ALTER TABLE PC.WoPlans DROP CONSTRAINT CK_WoPlans_ProdSource;
IF OBJECT_ID(N'PC.DF_WoPlans_ProdSource', N'D') IS NOT NULL ALTER TABLE PC.WoPlans DROP CONSTRAINT DF_WoPlans_ProdSource;
GO
IF COL_LENGTH(N'PC.WoPlans', N'ProdSource') IS NOT NULL ALTER TABLE PC.WoPlans DROP COLUMN ProdSource;
GO
