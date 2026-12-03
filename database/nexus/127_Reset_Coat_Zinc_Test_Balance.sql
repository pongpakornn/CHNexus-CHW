/* ============================================================================
   CHR-Nexus 127: reset the TEST balances of STORE-COAT / STORE-ZINC to 0 (นนท์ 2026-12-03, after script 126 cleared their test scans)
   Only Quantity / BoxQuantity of rows that are not 0 change; MAX / MIN / REMARK / IsShow stay. Other stocks untouched.
   Old values are copied first to Nexus.PartStocks_Bak127 (rollback: 127_Reset_Coat_Zinc_Test_Balance_rollback.sql).
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;

BEGIN TRAN;
DECLARE @coat INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-COAT'),
        @zinc INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-ZINC');
IF @coat IS NULL OR @zinc IS NULL
BEGIN
    RAISERROR(N'STORE-COAT / STORE-ZINC not found.', 16, 1);
    ROLLBACK;
    RETURN;
END;

IF OBJECT_ID(N'Nexus.PartStocks_Bak127') IS NULL
    SELECT StockID, PartID, Quantity, BoxQuantity, GETDATE() AS BackupAt INTO Nexus.PartStocks_Bak127
    FROM Nexus.PartStocks WHERE StockID IN (@coat, @zinc) AND (ISNULL(Quantity, 0) <> 0 OR ISNULL(BoxQuantity, 0) <> 0);

UPDATE Nexus.PartStocks SET Quantity = 0, BoxQuantity = 0, UpdatedDate = GETDATE()
WHERE StockID IN (@coat, @zinc) AND (ISNULL(Quantity, 0) <> 0 OR ISNULL(BoxQuantity, 0) <> 0);
PRINT N'PartStocks (COAT + ZINC) reset ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
VALUES (N'2124', N'STOCK_RESET_TEST', N'Script 127: STORE-COAT / STORE-ZINC test balances set to 0 (backup Nexus.PartStocks_Bak127)', N'127', GETDATE(), N'SCRIPT');
COMMIT;
PRINT N'127 done';
