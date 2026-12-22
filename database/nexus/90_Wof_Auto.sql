-- ============================================================================
-- 90_Wof_Auto.sql : WORK ORDER FOLLOW AUTO rows  (CHR-Nexus only)
--   Allow RowKey 'ST' (stock = daily scan IN) in PC.WoCells. The per-user AUTO switch lives in Nexus.UserSettings (SettingKey WOF_AUTO), no new table.
--   Only widens a CHECK constraint (existing rows already satisfy it). Safe to re-run.
-- Rollback: 90_Wof_Auto_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.WoCells', N'U') IS NOT NULL AND OBJECT_DEFINITION(OBJECT_ID(N'PC.CK_WoCells_Row')) NOT LIKE N'%''ST''%'
BEGIN
    ALTER TABLE PC.WoCells DROP CONSTRAINT CK_WoCells_Row;
    ALTER TABLE PC.WoCells WITH CHECK ADD CONSTRAINT CK_WoCells_Row CHECK (RowKey IN ('PL','OR','WO','ORDER','PROD_D','PROD_N','DEL','ST'));
END
SELECT Def = OBJECT_DEFINITION(OBJECT_ID(N'PC.CK_WoCells_Row'));
GO
SET NOEXEC OFF;
