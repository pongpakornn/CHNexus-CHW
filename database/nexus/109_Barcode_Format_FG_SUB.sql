-- ============================================================================
-- 109_Barcode_Format_FG_SUB.sql : restore STORE-FG barcode format + add a STORE-SUB format  (CHR-Nexus only)
--   นนท์ 2026-12-01: "เผลอแก้ FG ไป เอากลับมา แล้วเพิ่ม StoreSUB"
--   FormatID 2 was renamed "StoreFG" -> "StoreSUB" and its sample replaced by a SUB label (admin4, 2026-12-01 14:31);
--   every parsing setting was unchanged. Values before = copy CHR-Nexus-Test (cloned 2026-12-01 ~01:00).
--   1) FormatID 2 back to name "StoreFG" + its FG sample (8 fields, QTY = field 6)
--   2) new format "StoreSUB" = same settings, QTY = field 5, MIN FIELDS 7, sample = the SUB label typed today
--      (SUB label: |CODE  W/O  ZONE  RUNNING  QTY  QTY  Piece = 7 fields)
--   3) STORE-SUB uses the new format too (FG format stays linked)
--   Scanner tries formats in name order (StoreFG before StoreSUB): FG labels keep field 6, SUB labels (7 fields) fail
--   the FG format (needs 8) and use StoreSUB.  Backup: Nexus.BarcodeFormats_Bak109. Rollback: 109_..._rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR NOT EXISTS (SELECT 1 FROM Nexus.BarcodeFormats WHERE FormatID = 2)
BEGIN RAISERROR(N'Run on CHR-Nexus (FormatID 2 must exist) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM Nexus.BarcodeFormats WHERE FormatName = N'StoreSUB' AND FormatID <> 2)
BEGIN SELECT Result = N'StoreSUB format already exists - nothing changed'; SET NOEXEC ON; END
GO
DECLARE @sub INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB');
IF OBJECT_ID(N'Nexus.BarcodeFormats_Bak109', N'U') IS NULL
    SELECT *, GETDATE() AS BackupDate INTO Nexus.BarcodeFormats_Bak109 FROM Nexus.BarcodeFormats WHERE FormatID = 2;
DECLARE @cols NVARCHAR(MAX) = (
    SELECT STRING_AGG(QUOTENAME(c.name), ', ') FROM sys.columns c
    WHERE c.object_id = OBJECT_ID(N'Nexus.BarcodeFormats') AND c.is_identity = 0 AND c.is_computed = 0
      AND c.name NOT IN (N'FormatName', N'QuantityPosition', N'MinFields', N'SampleText', N'CreatedBy', N'CreatedDate', N'UpdatedBy', N'UpdatedDate'));
DECLARE @sql NVARCHAR(MAX) = N'
INSERT INTO Nexus.BarcodeFormats (FormatName, QuantityPosition, MinFields, SampleText, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate, ' + @cols + N')
SELECT N''StoreSUB'', 5, 7, @s, N''SCRIPT109'', GETDATE(), N''SCRIPT109'', GETDATE(), ' + @cols + N' FROM Nexus.BarcodeFormats WHERE FormatID = 2;
SELECT @id = CAST(SCOPE_IDENTITY() AS INT);';
DECLARE @subSample NVARCHAR(MAX) = (SELECT SampleText FROM Nexus.BarcodeFormats WHERE FormatID = 2);   -- the SUB label typed today
BEGIN TRAN;
    UPDATE Nexus.BarcodeFormats SET FormatName = N'StoreFG',
           SampleText = N'|2A250-00017               0p37              26wo0106080062    zf02     00056    24.00          24.00       piece',
           UpdatedBy = N'SCRIPT109', UpdatedDate = GETDATE()
    WHERE FormatID = 2;
    DECLARE @newId INT;
    EXEC sp_executesql @sql, N'@s NVARCHAR(MAX), @id INT OUTPUT', @s = @subSample, @id = @newId OUTPUT;
    IF @sub IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Nexus.StockBarcodeFormats WHERE StockID = @sub AND FormatID = @newId)
        INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) VALUES (@sub, @newId);
COMMIT;
SELECT FormatID, FormatName, QuantityPosition, MinFields, LEFT(SampleText, 60) AS Sample FROM Nexus.BarcodeFormats WHERE FormatID IN (2, @newId);
GO
SET NOEXEC OFF;
GO
