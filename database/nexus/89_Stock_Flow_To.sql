-- ============================================================================
-- 89_Stock_Flow_To.sql : Coating flow, part 3  (CHR-Nexus only)
--   Nexus.Stocks.FlowTo NVARCHAR(50) NULL = code of the NEXT stock in a flow (STORE-COAT -> STORE-ZINC).
--   Store page: per part  1 = at this stock · 2 = sent out, not yet scanned IN to the next stock · 3 = done (IN at the next stock).
--   STORE-COAT.FlowTo = 'STORE-ZINC' (only while still empty). Add-only, safe to re-run.
-- Rollback: 89_Stock_Flow_To_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Stocks', N'FlowTo') IS NULL ALTER TABLE Nexus.Stocks ADD FlowTo NVARCHAR(50) NULL;
GO
BEGIN TRAN;
    EXEC sp_executesql N'UPDATE Nexus.Stocks SET FlowTo = N''STORE-ZINC'' WHERE StockCode = N''STORE-COAT'' AND FlowTo IS NULL';
COMMIT;
EXEC sp_executesql N'SELECT StockCode, FlowTo FROM Nexus.Stocks WHERE StockCode IN (N''STORE-COAT'', N''STORE-ZINC'')';
GO
SET NOEXEC OFF;
