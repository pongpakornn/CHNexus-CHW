-- rollback 80: remove the STORE-CPN rows and the parts script 80 added - only when nothing was done with them yet
--   CPN row removed: hidden, 0 qty / 0 box, no MAX / MIN · part removed: Category H, created by 80 (QR = code, Bin N/A,
--   not shown in STORE-MAT, 0 stock), no other stock row, no coil, no scan, no PR line
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @cpn INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-CPN');
BEGIN TRAN;
    DELETE s FROM Nexus.PartStocks s JOIN Nexus.Parts p ON p.PartID = s.PartID
    WHERE s.StockID = @cpn AND s.IsShow = 0 AND ISNULL(s.Quantity, 0) = 0 AND ISNULL(s.BoxQuantity, 0) = 0 AND ISNULL(s.MaxQuantity, 0) = 0 AND ISNULL(s.MinQuantity, 0) = 0
      AND p.PartCode LIKE 'H%' AND EXISTS (SELECT 1 FROM Nexus.SystemLogs l WHERE l.ActionType = 'ERP_SYNC_COMPONENT');
    DECLARE @rows INT = @@ROWCOUNT;
    DELETE p FROM Nexus.Parts p
    WHERE p.PartCode LIKE 'H%' AND p.Category = N'H' AND p.QRCode = p.PartCode AND p.Bin = N'N/A' AND p.IsShowInMaster = 0 AND ISNULL(p.StockQuantity, 0) = 0
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks s WHERE s.PartID = p.PartID)
      AND NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = p.PartID)
      AND (OBJECT_ID('Nexus.ScanTransactions') IS NULL OR NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.PartID = p.PartID))
      AND (OBJECT_ID('Nexus.PRDetails') IS NULL OR NOT EXISTS (SELECT 1 FROM Nexus.PRDetails d WHERE d.PartID = p.PartID));
    SELECT CpnRowsRemoved = @rows, PartsRemoved = @@ROWCOUNT;
COMMIT;
GO
SET NOEXEC OFF;
