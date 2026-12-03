/* CHR-Nexus 127 rollback: put the old COAT / ZINC balances back from Nexus.PartStocks_Bak127. Run only on CHR-Nexus. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.PartStocks_Bak127') IS NULL
BEGIN
    RAISERROR(N'Run on CHR-Nexus after script 127 only.', 16, 1);
    RETURN;
END;
BEGIN TRAN;
UPDATE ps SET ps.Quantity = b.Quantity, ps.BoxQuantity = b.BoxQuantity, ps.UpdatedDate = GETDATE()
FROM Nexus.PartStocks ps JOIN Nexus.PartStocks_Bak127 b ON b.StockID = ps.StockID AND b.PartID = ps.PartID;
PRINT CAST(@@ROWCOUNT AS NVARCHAR(20)) + N' balances restored';
COMMIT;
PRINT N'127 rollback done (backup table kept)';
