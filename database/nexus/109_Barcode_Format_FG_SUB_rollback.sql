-- ============================================================================
-- 109_Barcode_Format_FG_SUB_rollback.sql : undo 109  (CHR-Nexus only)
--   removes the "StoreSUB" format made by SCRIPT109 (+ its stock links) and puts FormatID 2 back as backed up
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.BarcodeFormats_Bak109', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 109 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    DECLARE @ids TABLE (FormatID INT);
    INSERT INTO @ids SELECT FormatID FROM Nexus.BarcodeFormats WHERE FormatName = N'StoreSUB' AND CreatedBy = N'SCRIPT109';
    DELETE FROM Nexus.StockBarcodeFormats WHERE FormatID IN (SELECT FormatID FROM @ids);
    DELETE FROM Nexus.BarcodeFormats WHERE FormatID IN (SELECT FormatID FROM @ids);
    UPDATE f SET FormatName = b.FormatName, SampleText = b.SampleText, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate
    FROM Nexus.BarcodeFormats f JOIN Nexus.BarcodeFormats_Bak109 b ON b.FormatID = f.FormatID;
COMMIT;
GO
SET NOEXEC OFF;
GO
