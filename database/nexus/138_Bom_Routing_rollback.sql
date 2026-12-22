-- ============================================================================
-- 138_Bom_Routing_rollback.sql : drops Bom.StepLines / Bom.Steps / Bom.Products and schema Bom (CHR-Nexus only)
--   WARNING: deletes every BOM + routing entered since script 138. Safe to re-run (only drops what exists).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Bom.StepLines', N'U') IS NOT NULL DROP TABLE Bom.StepLines;
IF OBJECT_ID(N'Bom.Steps', N'U') IS NOT NULL DROP TABLE Bom.Steps;
IF OBJECT_ID(N'Bom.Products', N'U') IS NOT NULL DROP TABLE Bom.Products;
GO
IF SCHEMA_ID(N'Bom') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'Bom')) EXEC (N'DROP SCHEMA Bom');
GO
PRINT N'138 rolled back';
GO
SET NOEXEC OFF;
GO
