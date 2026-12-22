-- 99_verify.sql  self-check, run AFTER 30_seed.sql (and again any time before first real use).
--   sqlcmd -S <server> -b -v DbName="CHR-Nexus-CHW" -i 99_verify.sql
-- Run right after install (before any stock is created): the Permissions check below is deliberately strict.
-- Exits non-zero (RAISERROR) when anything is off. Prints PASS lines otherwise.
:on error exit
SET NOCOUNT ON;
GO
USE [$(DbName)];
GO
IF DB_NAME() COLLATE Latin1_General_BIN2 NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Refused: this script only runs in a database named CHR-Nexus*.', 16, 1); END
GO
DECLARE @bad int = 0;
DECLARE @exp TABLE (t nvarchar(60) COLLATE Latin1_General_CI_AS_KS_WS, n int); -- sys.objects.type_desc collation
INSERT @exp VALUES (N'USER_TABLE',138),(N'VIEW',10),(N'SQL_STORED_PROCEDURE',9),(N'SQL_SCALAR_FUNCTION',1),(N'SQL_TRIGGER',6),(N'SYNONYM',73),
                   (N'FOREIGN_KEY_CONSTRAINT',75),(N'PRIMARY_KEY_CONSTRAINT',138),(N'UNIQUE_CONSTRAINT',28),(N'CHECK_CONSTRAINT',83),(N'DEFAULT_CONSTRAINT',354);
-- 1. object counts by type (a type missing from the database counts as 0)
DECLARE @t nvarchar(60), @n int, @got int;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT t, n FROM @exp;
OPEN c; FETCH NEXT FROM c INTO @t, @n;
WHILE @@FETCH_STATUS = 0
BEGIN
    SELECT @got = COUNT(*) FROM sys.objects WHERE is_ms_shipped = 0 AND type_desc = @t COLLATE Latin1_General_CI_AS_KS_WS;
    IF @got <> @n BEGIN SET @bad += 1; PRINT N'FAIL object count ' + @t + N': expected ' + CAST(@n AS nvarchar(10)) + N', found ' + CAST(@got AS nvarchar(10)); END
    FETCH NEXT FROM c INTO @t, @n;
END
CLOSE c; DEALLOCATE c;
IF EXISTS (SELECT 1 FROM sys.objects WHERE is_ms_shipped = 0 AND type_desc NOT IN (SELECT t FROM @exp))
BEGIN SET @bad += 1; SELECT N'FAIL unexpected object type present: ' + ISNULL(CAST((SELECT TOP 1 type_desc FROM sys.objects WHERE is_ms_shipped = 0 AND type_desc NOT IN (SELECT t FROM @exp)) AS nvarchar(300)), N'?') AS failure; END

-- 2. every table is empty, except Users (the admin) and Permissions (the trigger row)
CREATE TABLE #rows (tbl nvarchar(300), n bigint);
DECLARE @sql nvarchar(max) = N'';
SELECT @sql += N'INSERT #rows SELECT N' + QUOTENAME(s.name + N'.' + t.name, '''') + N', COUNT_BIG(*) FROM ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N';'
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE t.is_ms_shipped = 0;
EXEC (@sql);
IF EXISTS (SELECT 1 FROM #rows WHERE n > 0 AND tbl NOT IN (N'Nexus.Users', N'Nexus.Permissions'))
BEGIN SET @bad += 1; SELECT N'FAIL non-empty table: ' + ISNULL(CAST((SELECT TOP 1 tbl FROM #rows WHERE n > 0 AND tbl NOT IN (N'Nexus.Users', N'Nexus.Permissions')) AS nvarchar(300)), N'?') AS failure; END
IF (SELECT n FROM #rows WHERE tbl = N'Nexus.Users') <> 1 BEGIN SET @bad += 1; PRINT N'FAIL Nexus.Users must hold exactly the admin'; END
IF EXISTS (SELECT 1 FROM Nexus.Users WHERE UserLevel <> 1 OR IsMasterAdmin <> 1 OR IsLocked <> 0) BEGIN SET @bad += 1; PRINT N'FAIL admin flags'; END
IF EXISTS (SELECT 1 FROM Nexus.Permissions WHERE SystemID <> 'StoreMaxMin') BEGIN SET @bad += 1; PRINT N'FAIL Permissions holds more than the trigger row'; END
DROP TABLE #rows;

-- 3. no synonym (or other dependency) points at another database or server
IF EXISTS (SELECT 1 FROM sys.synonyms WHERE PARSENAME(base_object_name, 3) IS NOT NULL OR PARSENAME(base_object_name, 4) IS NOT NULL)
BEGIN SET @bad += 1; DECLARE @syn nvarchar(400) = (SELECT TOP 1 base_object_name FROM sys.synonyms WHERE PARSENAME(base_object_name, 3) IS NOT NULL OR PARSENAME(base_object_name, 4) IS NOT NULL); PRINT N'FAIL synonym points at another database: ' + ISNULL(@syn, N'?'); END
IF EXISTS (SELECT 1 FROM sys.sql_expression_dependencies WHERE referenced_database_name IS NOT NULL OR referenced_server_name IS NOT NULL)
BEGIN SET @bad += 1; PRINT N'FAIL an object references another database/server'; END

-- 4. no leaked environment text in any module, default or check constraint, or object name
DECLARE @pat TABLE (p nvarchar(40));
INSERT @pat VALUES (N'%Pallet%'),(N'%192.168%'),(N'%\\%'),(N'%Stock-CHR%'),(N'%PRESS1%'),(N'%ED PAINT%');
DECLARE @leak nvarchar(300) = (
    SELECT TOP 1 x.src FROM (
        SELECT N'module ' + OBJECT_NAME(m.object_id) AS src, m.definition AS d FROM sys.sql_modules m
        UNION ALL SELECT N'default ' + name, definition FROM sys.default_constraints
        UNION ALL SELECT N'check ' + name, definition FROM sys.check_constraints
        UNION ALL SELECT N'name ' + name, name FROM sys.objects WHERE is_ms_shipped = 0
        UNION ALL SELECT N'schema ' + name, name FROM sys.schemas
    ) x JOIN @pat ON x.d COLLATE DATABASE_DEFAULT LIKE p);
IF @leak IS NOT NULL BEGIN SET @bad += 1; PRINT N'FAIL leaked text (Pallet, 192.168, \\ path, Stock-CHR, PRESS1, ED PAINT) in: ' + @leak; END

IF @bad > 0 BEGIN RAISERROR(N'99_verify: %d check(s) FAILED (see FAIL lines above).', 16, 1, @bad); RETURN; END
PRINT N'99_verify: PASS (counts, empty tables, no cross-database references, no leaked text).';
GO
