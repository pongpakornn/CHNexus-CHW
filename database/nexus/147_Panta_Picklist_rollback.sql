-- ============================================================================
-- 147_Panta_Picklist_rollback.sql : undo 147 (CHR-Nexus only)
--   removes only the "Picklist-Panta" format made by 147 (CreatedBy SYSTEM) + its stock links,
--   then drops ProductControlSettings.PantaQrFields / PantaQrSep (saved PICKLIST PANTA layouts are lost)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    DECLARE @ids TABLE (FormatID INT);
    INSERT INTO @ids SELECT FormatID FROM Nexus.BarcodeFormats WHERE FormatName = N'Picklist-Panta' AND CreatedBy = 'SYSTEM';
    DELETE FROM Nexus.StockBarcodeFormats WHERE FormatID IN (SELECT FormatID FROM @ids);
    SELECT LinksRemoved = @@ROWCOUNT;
    DELETE FROM Nexus.BarcodeFormats WHERE FormatID IN (SELECT FormatID FROM @ids);
    SELECT FormatsRemoved = @@ROWCOUNT;
COMMIT;
GO
IF COL_LENGTH('Nexus.ProductControlSettings', 'PantaQrFields') IS NOT NULL
    ALTER TABLE Nexus.ProductControlSettings DROP COLUMN PantaQrFields;
IF COL_LENGTH('Nexus.ProductControlSettings', 'PantaQrSep') IS NOT NULL
    ALTER TABLE Nexus.ProductControlSettings DROP COLUMN PantaQrSep;
GO
SET NOEXEC OFF;
GO
