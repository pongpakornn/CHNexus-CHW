-- ============================================================================
-- 99_Steel_Form_From_ERP_rollback.sql : put back the steel type saved by 99_Steel_Form_From_ERP.sql  (CHR-Nexus only)
--   Restores Nexus.Parts.SteelForm from Nexus.Parts_Bak99 (backup table is kept). Safe to re-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.Parts_Bak99', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 99_Steel_Form_From_ERP.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE p SET SteelForm = b.SteelForm FROM Nexus.Parts p JOIN Nexus.Parts_Bak99 b ON b.PartID = p.PartID;
PRINT CONCAT(N'restored ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
GO
