-- ============================================================================
-- 201_Bom_Step_Zone_Locations_rollback.sql : removes only what script 201 added (CHR-Nexus only)
--   Safe to re-run. Bom.StepLocations rows and the ZoneCode / CustomerCode / PointCode values are lost on rollback.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Bom.StepLocations', N'U') IS NOT NULL DROP TABLE Bom.StepLocations;
IF COL_LENGTH(N'Bom.Steps', N'PointCode') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN PointCode;
IF COL_LENGTH(N'Bom.Steps', N'CustomerCode') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN CustomerCode;
IF COL_LENGTH(N'Bom.Steps', N'ZoneCode') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN ZoneCode;
GO
PRINT N'201 rolled back';
GO
SET NOEXEC OFF;
GO
