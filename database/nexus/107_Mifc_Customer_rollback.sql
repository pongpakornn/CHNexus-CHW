-- ============================================================================
-- 107_Mifc_Customer_rollback.sql : undo 107  (CHR-Nexus only) - drops Mifc.Charts.Customer (customers picked on charts are lost)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Mifc.Charts', N'Customer') IS NOT NULL ALTER TABLE Mifc.Charts DROP COLUMN Customer;
GO
SET NOEXEC OFF;
GO
