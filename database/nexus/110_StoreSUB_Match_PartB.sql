-- ============================================================================
-- 110_StoreSUB_Match_PartB.sql : StoreSUB barcode format looks parts up by PART B  (CHR-Nexus only)
--   SUB labels carry the PART B code (|2B229-00004 ...); SUB parts have PartCode '-', so MatchBy CODE
--   (PartCode / PartA / PartNumber / QR) never found them. Touches only the row script 109 created today.
--   Rollback: 110_StoreSUB_Match_PartB_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE Nexus.BarcodeFormats SET MatchBy = N'PARTB', UpdatedBy = N'SCRIPT110', UpdatedDate = GETDATE()
WHERE FormatName = N'StoreSUB' AND CreatedBy = N'SCRIPT109' AND MatchBy = N'CODE';
SELECT Updated = @@ROWCOUNT;
SELECT FormatID, FormatName, MatchBy FROM Nexus.BarcodeFormats WHERE FormatName = N'StoreSUB';
GO
SET NOEXEC OFF;
