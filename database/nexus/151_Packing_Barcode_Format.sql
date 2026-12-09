-- ============================================================================
-- 151_Packing_Barcode_Format.sql : Barcode Formats for MANAGE STOCK > PRINT PACKING cards  (CHR-Nexus only, INSERT only)
--   นนท์ 2026-12-09: packing card QR = CHR box-tag look (StoreFG columns) without W/O lot / running no.
--   QR text = backend Services/Store/PackingQr.cs (tests: CHR.Nexus.Api.Tests/PackingQrTests.cs):
--     "PK:<PART A>  <PART B>  <CUSTOMER>  <QTY>  <QTY>  piece"  -> StorePacking  (MatchBy PARTA)
--     "PB:<PART B>  <PART B>  <CUSTOMER>  <QTY>  <QTY>  piece"  -> StorePackingB (MatchBy PARTB, parts whose PART A is "-" like STORE-WIP)
--   always 6 fields: StoreFG (MinFields 8) / StoreWIP (7) never read a packing card, and MatchStart PK: / PB: keeps the new
--   formats off FG / WIP labels -> existing labels resolve exactly as before. No existing BarcodeFormats row is changed.
--   Links: every stock linked to StoreFG or StoreWIP gets the new formats too (more stocks: link them on the BARCODE FORMAT screen).
--   Safe to re-run. Rollback: 151_Packing_Barcode_Format_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.BarcodeFormats', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @added INT = 0, @linked INT = 0;
BEGIN TRAN;
    IF NOT EXISTS (SELECT 1 FROM Nexus.BarcodeFormats WHERE FormatName = N'StorePacking')
    BEGIN
        INSERT INTO Nexus.BarcodeFormats (FormatName, Delimiter, DelimiterMode, TrimChars, CodePosition, AltCodePosition, QuantityPosition, MinFields,
                                          SampleText, IsActive, CreatedBy, CreatedDate, SourceStockID, CodePrefix, CodeCut, MatchStart, MatchEnd,
                                          MatchBy, NameFields, CoilNoPosition, MotherCoilPosition)
        VALUES (N'StorePacking', N' ', 'SPACES', N'|', 1, NULL, 4, 6,
                N'PK:A250-00017             0P37              TOYOTA            24.00          24.00       piece', 1, 'SCRIPT151', GETDATE(), NULL, 'CUT', 3, N'PK:', NULL,
                'PARTA', NULL, NULL, NULL);
        SET @added += @@ROWCOUNT;
    END
    IF NOT EXISTS (SELECT 1 FROM Nexus.BarcodeFormats WHERE FormatName = N'StorePackingB')
    BEGIN
        INSERT INTO Nexus.BarcodeFormats (FormatName, Delimiter, DelimiterMode, TrimChars, CodePosition, AltCodePosition, QuantityPosition, MinFields,
                                          SampleText, IsActive, CreatedBy, CreatedDate, SourceStockID, CodePrefix, CodeCut, MatchStart, MatchEnd,
                                          MatchBy, NameFields, CoilNoPosition, MotherCoilPosition)
        VALUES (N'StorePackingB', N' ', 'SPACES', N'|', 1, NULL, 4, 6,
                N'PB:B229-00003             B229-00003        -                 60.00          60.00       piece', 1, 'SCRIPT151', GETDATE(), NULL, 'CUT', 3, N'PB:', NULL,
                'PARTB', NULL, NULL, NULL);
        SET @added += @@ROWCOUNT;
    END
    INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID)
    SELECT DISTINCT l.StockID, n.FormatID
    FROM Nexus.StockBarcodeFormats l
    JOIN Nexus.BarcodeFormats o ON o.FormatID = l.FormatID AND o.FormatName IN (N'StoreFG', N'StoreWIP')
    CROSS JOIN Nexus.BarcodeFormats n
    WHERE n.FormatName IN (N'StorePacking', N'StorePackingB')
      AND NOT EXISTS (SELECT 1 FROM Nexus.StockBarcodeFormats x WHERE x.StockID = l.StockID AND x.FormatID = n.FormatID);
    SET @linked = @@ROWCOUNT;
COMMIT;
SELECT FormatsAdded = @added, LinksAdded = @linked;
SELECT FormatID, FormatName, DelimiterMode, CodePosition, QuantityPosition, MinFields, CodePrefix, CodeCut, MatchStart, MatchBy, IsActive
FROM Nexus.BarcodeFormats WHERE FormatName IN (N'StoreFG', N'StoreWIP', N'StorePacking', N'StorePackingB') ORDER BY FormatName;
SELECT s.StockCode, f.FormatName FROM Nexus.StockBarcodeFormats l JOIN Nexus.Stocks s ON s.StockID = l.StockID JOIN Nexus.BarcodeFormats f ON f.FormatID = l.FormatID
WHERE f.FormatName IN (N'StorePacking', N'StorePackingB') ORDER BY s.StockCode, f.FormatName;
GO
SET NOEXEC OFF;
GO
