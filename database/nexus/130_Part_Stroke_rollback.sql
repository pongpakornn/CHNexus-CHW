/* CHR-Nexus 130 rollback: drop Nexus.Parts.Stroke / StrokePcs (values in them are lost) */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO
IF COL_LENGTH(N'Nexus.Parts', N'StrokePcs') IS NOT NULL ALTER TABLE Nexus.Parts DROP COLUMN StrokePcs;
GO
IF COL_LENGTH(N'Nexus.Parts', N'Stroke') IS NOT NULL ALTER TABLE Nexus.Parts DROP COLUMN Stroke;
GO
PRINT N'130 rollback done';
GO
