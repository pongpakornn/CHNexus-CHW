-- ============================================================================
-- 170_Oee_Alert_Settings_rollback.sql : removes only what script 170 added (CHR-Nexus only)
--   Safe to re-run. The saved position choice is lost = alerts go back to the default (Admin + all heads with OEE access).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.OeeAlertSettings', N'U') IS NOT NULL DROP TABLE Nexus.OeeAlertSettings;
GO
PRINT N'170 rolled back';
GO
SET NOEXEC OFF;
GO
