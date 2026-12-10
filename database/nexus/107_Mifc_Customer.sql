-- ============================================================================
-- 107_Mifc_Customer.sql : customer of a MIFC chart  (CHR-Nexus only)
--   นนท์ 2026-12-01: ADD MIFC picks CUSTOMER -> PART NO / PRODUCT NAME (STORE-FG + STORE-SUB parts) fill each other.
--   Mifc.Charts.Customer NVARCHAR(50) NULL - new column, existing charts stay NULL.
--   Safe to re-run. Rollback: 107_Mifc_Customer_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Mifc.Charts', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 106_Mifc.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Mifc.Charts', N'Customer') IS NULL ALTER TABLE Mifc.Charts ADD Customer NVARCHAR(50) NULL;
GO
SELECT COL_LENGTH(N'Mifc.Charts', N'Customer') AS CustomerColumnBytes;
GO
SET NOEXEC OFF;
GO
