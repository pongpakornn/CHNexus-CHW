-- ============================================================================
-- 174_Model_Items_rollback.sql : removes only the table script 174 added (CHR-Nexus only)
--   Safe to re-run. Every move / added item on the MD LINE - MODEL page is LOST (note the row count below first). @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
SELECT t.name AS table_to_drop, SUM(p.rows) AS rows_lost
FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
WHERE t.schema_id = SCHEMA_ID(N'Master') AND t.name = N'ModelItems'
GROUP BY t.name;
BEGIN TRAN;
DROP TABLE IF EXISTS Master.ModelItems;
IF @Commit = 1 BEGIN COMMIT; PRINT N'174 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'174 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
