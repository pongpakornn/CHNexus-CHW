-- 00_create_db.sql  creates an EMPTY CHR-Nexus database on the server you are connected to.
--   sqlcmd -S <server> -b -v DbName="CHR-Nexus-CHW" -i 00_create_db.sql
-- Refuses (non-zero exit) when the name does not start with CHR-Nexus, has odd characters, or the DB already exists.
-- No file paths: the server default data/log folders are used. Collation: server default.
:on error exit
SET NOCOUNT ON;
GO
DECLARE @n sysname = N'$(DbName)';
IF @n IS NULL OR LEN(@n) > 100 OR LEFT(@n, 9) COLLATE Latin1_General_BIN2 <> N'CHR-Nexus'
   OR @n LIKE N'%[^-A-Za-z0-9_]%' COLLATE Latin1_General_BIN2
BEGIN
    RAISERROR(N'Refused: DbName must start with CHR-Nexus and use only letters, digits, _ and -.', 16, 1);
    RETURN;
END
IF DB_ID(@n) IS NOT NULL
BEGIN
    RAISERROR(N'Refused: database already exists. Drop it yourself first if you really want to start over.', 16, 1);
    RETURN;
END
DECLARE @sql nvarchar(max) = N'CREATE DATABASE ' + QUOTENAME(@n) + N';';
EXEC (@sql);
-- 150 = SQL Server 2019 level; the schema uses nothing newer (tested on 2022). Lower only if a 2017 host is needed.
SET @sql = N'ALTER DATABASE ' + QUOTENAME(@n) + N' SET COMPATIBILITY_LEVEL = 150;';
EXEC (@sql);
PRINT N'Created database ' + @n;
GO
