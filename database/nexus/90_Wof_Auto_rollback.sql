-- rollback 90: RowKey 'ST' no longer allowed. Stored ST cells are deleted first (auto-generated; AUTO rebuilds them if 90 is re-run).
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.WoCells', N'U') IS NOT NULL
BEGIN
    DELETE FROM PC.WoCells WHERE RowKey = 'ST';
    IF OBJECT_ID(N'PC.CK_WoCells_Row') IS NOT NULL ALTER TABLE PC.WoCells DROP CONSTRAINT CK_WoCells_Row;
    ALTER TABLE PC.WoCells WITH CHECK ADD CONSTRAINT CK_WoCells_Row CHECK (RowKey IN ('PL','OR','WO','ORDER','PROD_D','PROD_N','DEL'));
END
GO
SET NOEXEC OFF;
