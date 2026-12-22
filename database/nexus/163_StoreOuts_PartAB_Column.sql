-- ============================================================================
-- 163_StoreOuts_PartAB_Column.sql : STORE-OUTS table shows PART A / B instead of PART B (นนท์ 2026-12-10)  (CHR-Nexus only)
--   Nexus.Stocks row of STORE-OUTS: ColumnOrder PARTB -> PARTAB (same place), ShowColPartB 1 -> 0. Only when PARTB is still there.
--   Old ColumnOrder goes to SystemLogs (Reference) for rollback. @Commit = 0 -> dry-run.
-- Rollback: 163_StoreOuts_PartAB_Column_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @old NVARCHAR(500) = (SELECT ColumnOrder FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
BEGIN TRAN;
UPDATE Nexus.Stocks
SET ColumnOrder = STUFF(',' + ColumnOrder + ',', CHARINDEX(',PARTB,', ',' + ColumnOrder + ','), 7, ',PARTAB,'), ShowColPartB = 0
WHERE StockCode = N'STORE-OUTS' AND CHARINDEX(',PARTB,', ',' + ColumnOrder + ',') > 0;
DECLARE @n INT = @@ROWCOUNT;
UPDATE Nexus.Stocks SET ColumnOrder = SUBSTRING(ColumnOrder, 2, LEN(ColumnOrder) - 2) WHERE @n = 1 AND StockCode = N'STORE-OUTS';
IF @n = 1 INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES ('2124', 'SCRIPT_163', N'| Stock: STORE-OUTS | column PART B -> PART A / B', @old, SYSDATETIME());
DECLARE @now NVARCHAR(500) = (SELECT ColumnOrder FROM Nexus.Stocks WHERE StockCode = N'STORE-OUTS');
PRINT CONCAT('rows: ', @n, ' | old: ', @old);
PRINT CONCAT('new: ', @now);
IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
