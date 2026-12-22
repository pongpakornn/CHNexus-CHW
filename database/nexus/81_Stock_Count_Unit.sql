-- ============================================================================
-- 81_Stock_Count_Unit.sql : name of the coil-count unit per stock  (CHR-Nexus only)
--   Nexus.Stocks.CountUnit  NULL = COIL (as before) · LOT · TAG
--   Stocks that count coils (STOCK (COIL), MAX / MIN in COIL) show MAX (LOT) / MIN (LOT) / STOCK (LOT) instead.
--   Only the name changes: 1 = 1 label in the coil register (coil / slit coil / sheet bundle), numbers and
--   receive / issue unchanged. A rack holds many lots, so RACK is not a count unit.
--   นนท์ 2026-11-28: STORE-MAT and STORE-PANTA -> LOT. Safe to re-run (sets LOT only where still NULL).
-- Rollback: 81_Stock_Count_Unit_rollback.sql
-- ============================================================================
SET NOCOUNT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Stocks', N'CountUnit') IS NULL
    ALTER TABLE Nexus.Stocks ADD CountUnit NVARCHAR(10) NULL CONSTRAINT CK_Stocks_CountUnit CHECK (CountUnit IN (N'LOT', N'TAG'));
GO
UPDATE Nexus.Stocks SET CountUnit = N'LOT' WHERE StockCode IN ('STORE-MAT', 'STORE-PANTA') AND CountUnit IS NULL;
PRINT CONCAT(N'stocks set to LOT: ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
