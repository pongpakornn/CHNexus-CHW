-- ============================================================================
-- 167_Bom_Step_Kinds_rollback.sql : removes only what script 167 added to Bom.Steps (CHR-Nexus only)
--   Safe to re-run. The new columns hold step type / process data only: they are lost on rollback.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Bom.Steps', N'OwnerUser') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN OwnerUser;
IF COL_LENGTH(N'Bom.Steps', N'LeadDays') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_LeadDays') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_LeadDays; ALTER TABLE Bom.Steps DROP COLUMN LeadDays; END
IF COL_LENGTH(N'Bom.Steps', N'Supplier') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN Supplier;
IF COL_LENGTH(N'Bom.Steps', N'StockID') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.FK_Bom_Steps_Stock') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT FK_Bom_Steps_Stock; ALTER TABLE Bom.Steps DROP COLUMN StockID; END
IF COL_LENGTH(N'Bom.Steps', N'BoxQty') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_BoxQty') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_BoxQty; ALTER TABLE Bom.Steps DROP COLUMN BoxQty; END
IF COL_LENGTH(N'Bom.Steps', N'WiNo') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN WiNo;
IF COL_LENGTH(N'Bom.Steps', N'DieNo') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN DieNo;
IF COL_LENGTH(N'Bom.Steps', N'CycleSec') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_CycleSec') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_CycleSec; ALTER TABLE Bom.Steps DROP COLUMN CycleSec; END
IF COL_LENGTH(N'Bom.Steps', N'DistanceM') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_DistanceM') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_DistanceM; ALTER TABLE Bom.Steps DROP COLUMN DistanceM; END
IF COL_LENGTH(N'Bom.Steps', N'StepKind') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_StepKind') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_StepKind; ALTER TABLE Bom.Steps DROP COLUMN StepKind; END
GO
PRINT N'167 rolled back';
GO
SET NOEXEC OFF;
GO
