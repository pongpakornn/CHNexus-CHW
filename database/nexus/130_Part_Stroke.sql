/* ============================================================================
   CHR-Nexus 130: PART INFORMATION - press STROKE and STROKE PCS
   Nexus.Parts.Stroke / StrokePcs (nullable, positive INT): Stroke = 1, StrokePcs = 2 -> one press stroke makes 2 pieces.
   Read later by Production Planning. Add-only (no UPDATE/DELETE) · re-runnable
   Rollback: 130_Part_Stroke_rollback.sql
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO

IF COL_LENGTH(N'Nexus.Parts', N'Stroke') IS NULL
    ALTER TABLE Nexus.Parts ADD Stroke INT NULL;
GO
IF COL_LENGTH(N'Nexus.Parts', N'StrokePcs') IS NULL
    ALTER TABLE Nexus.Parts ADD StrokePcs INT NULL;
GO
DECLARE @c INT = (SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.Parts') AND name IN (N'Stroke', N'StrokePcs'));
PRINT N'130 done: Nexus.Parts stroke columns present = ' + CAST(@c AS NVARCHAR(10)) + N' of 2';
GO
