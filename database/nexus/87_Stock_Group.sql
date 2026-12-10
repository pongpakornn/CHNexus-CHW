-- ============================================================================
-- 87_Stock_Group.sql : group of each stock on the Store (Max-Min) ALL STOCKS page (sections under the normal stocks)  (CHR-Nexus only)
--   Nexus.Stocks.StockGroup  NULL = normal "STORE (MAX-MIN)" group · COATING · SIDELINE
--   STORE-COAT (86_Stock_Coat.sql) -> COATING. Safe to re-run (sets only where still NULL).
-- Rollback: 87_Stock_Group_rollback.sql
-- ============================================================================
SET NOCOUNT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Stocks', N'StockGroup') IS NULL
    ALTER TABLE Nexus.Stocks ADD StockGroup NVARCHAR(30) NULL CONSTRAINT CK_Stocks_StockGroup CHECK (StockGroup IN (N'COATING', N'SIDELINE'));
GO
UPDATE Nexus.Stocks SET StockGroup = N'COATING' WHERE StockCode = 'STORE-COAT' AND StockGroup IS NULL;
PRINT CONCAT(N'stocks set to COATING: ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
