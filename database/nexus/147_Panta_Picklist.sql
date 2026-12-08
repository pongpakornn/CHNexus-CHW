-- ============================================================================
-- 147_Panta_Picklist.sql : PICKLIST PANTA (CHR-Nexus only) - additive, safe to re-run
--   1) Nexus.ProductControlSettings + PantaQrFields / PantaQrSep (QR layout of the PICKLIST PANTA card per stock, NULL = default)
--   2) new Barcode Format "Picklist-Panta" = the DEFAULT card layout CODE;NAME;MOTHER;COILNO;DATE;COIL;WEIGHT
--      MatchBy NAME on field 2 (card NAME = MAT_SPEC + DESCRIPTION of the Penta row = what Panta-2 reads from fields 6,7)
--      -> a card finds the same STORE-MAT part a Panta-2 label finds · QTY = WEIGHT (7) · MASTER COIL 3 · NUMBER COIL 4
--      no ALT CODE: the card CODE is the STORE-PANTA part, it must never be received into STORE-MAT by code
--      SourceStockID = STORE-PANTA (receive STORE-MAT, deduct STORE-PANTA like Panta-2)
--   3) link STORE-MAT -> Picklist-Panta
--   Existing formats / rows are not touched. Rollback: 147_Panta_Picklist_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH('Nexus.ProductControlSettings', 'PantaQrFields') IS NULL
    ALTER TABLE Nexus.ProductControlSettings ADD PantaQrFields NVARCHAR(400) NULL;
IF COL_LENGTH('Nexus.ProductControlSettings', 'PantaQrSep') IS NULL
    ALTER TABLE Nexus.ProductControlSettings ADD PantaQrSep NVARCHAR(5) NULL;
GO
DECLARE @mat INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-MAT'),
        @panta INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-PANTA');
IF @mat IS NULL OR @panta IS NULL
BEGIN RAISERROR(N'STORE-MAT / STORE-PANTA not found - format not added', 16, 1); RETURN; END
DECLARE @added INT = 0, @linked INT = 0;
BEGIN TRAN;
    IF NOT EXISTS (SELECT 1 FROM Nexus.BarcodeFormats WHERE FormatName = N'Picklist-Panta')
    BEGIN
        INSERT INTO Nexus.BarcodeFormats (FormatName, DELIMITER, DelimiterMode, CodePosition, AltCodePosition, QuantityPosition, MinFields,
                                          SampleText, IsActive, CreatedBy, CreatedDate, SourceStockID, CodePrefix, CodeCut,
                                          MatchBy, NameFields, CoilNoPosition, MotherCoilPosition)
        VALUES (N'Picklist-Panta', N';', 'CHAR', 1, NULL, 7, 7,
                N'CE02-1000-0056;SCGA270C-45 1.000 X 1320.00 X COIL;26355891501;26355891501-010;08/12/2026;1;729', 1, 'SYSTEM', GETDATE(), @panta, 'NONE', NULL,
                'NAME', '2', 4, 3);
        SET @added = @@ROWCOUNT;
    END
    DECLARE @fmt INT = (SELECT FormatID FROM Nexus.BarcodeFormats WHERE FormatName = N'Picklist-Panta');
    IF NOT EXISTS (SELECT 1 FROM Nexus.StockBarcodeFormats WHERE StockID = @mat AND FormatID = @fmt)
    BEGIN
        INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) VALUES (@mat, @fmt);
        SET @linked = @@ROWCOUNT;
    END
COMMIT;
SELECT FormatsAdded = @added, LinksAdded = @linked;
SELECT FormatID, FormatName, DELIMITER, CodePosition, AltCodePosition, QuantityPosition, MinFields, MatchBy, NameFields,
       MotherCoilPosition, CoilNoPosition, SourceStockID, IsActive FROM Nexus.BarcodeFormats WHERE FormatName = N'Picklist-Panta';
SELECT StockID, FormatID FROM Nexus.StockBarcodeFormats WHERE FormatID = @fmt;
GO
SET NOEXEC OFF;
GO
