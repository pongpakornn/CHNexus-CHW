-- rollback 77: Store view back to script 70 (MATERIAL = grade only), then drop Nexus.Parts.SteelForm
-- run 70_Store_Group_Material.sql FIRST (it re-creates the view without SteelForm), then this file
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'CK_Parts_SteelForm') IS NOT NULL ALTER TABLE Nexus.Parts DROP CONSTRAINT CK_Parts_SteelForm;
IF COL_LENGTH(N'Nexus.Parts', N'SteelForm') IS NOT NULL ALTER TABLE Nexus.Parts DROP COLUMN SteelForm;
GO
SET NOEXEC OFF;
