-- ============================================================================
-- 189_Drop_Mcs_Tables.sql : ลบตารางของระบบ MCS (Material & Costing) ออกจาก CHR-Nexus
--   นนท์ 2026-12-18 ขอ: ผู้บริหารให้เอาระบบ MCS ออก (โค้ดย้ายไป repo Finance-Cost-Management แล้ว)
--   จึงลบตาราง schema MCS ทั้ง 7 ตาราง + schema MCS
--   ก่อนลบ: copy ทุกตารางไว้เป็น dbo.Bak_Mcs_<Table>_20261218 (ใช้กับ rollback) · ระบบอื่นไม่ได้อ้างถึง MCS (ตรวจ FK / view / proc แล้ว)
--   ไม่แตะ Nexus.Parts / Nexus.Permissions (สิทธิ์ McsView/Edit/Admin เดิมคงไว้ ไม่มีผล)
-- วิธีใช้ซ้ำ: @Commit = 0 = dry-run (นับแถว แล้ว ROLLBACK) · 1 = ทำจริง · รันซ้ำได้ (ถ้า MCS ไม่มีแล้วจะไม่ทำอะไร)
--   รันทั้งฐานหลัก (.56) และ Local · ลบ Bak_Mcs_* ทิ้งเมื่อมั่นใจแล้ว (DROP TABLE dbo.Bak_Mcs_..._20261218)
-- Rollback: 189_Drop_Mcs_Tables_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;

BEGIN TRAN;
DECLARE @t sysname, @sql nvarchar(max), @src int, @bak int;
DECLARE @r TABLE (Tbl sysname, SourceRows int, BackupRows int);
-- children first (MaterialUses -> Materials FK)
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
  SELECT v.t FROM (VALUES (1,N'MaterialUses'),(2,N'Materials'),(3,N'Settings'),(4,N'ErpPoLines'),(5,N'ErpPrices'),(6,N'ErpBalances'),(7,N'ErpMoves')) v(o,t)
  WHERE OBJECT_ID(N'MCS.' + v.t, N'U') IS NOT NULL ORDER BY v.o;
OPEN c; FETCH c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
  DECLARE @b sysname = N'Bak_Mcs_' + @t + N'_20261218';
  IF OBJECT_ID(N'dbo.' + @b, N'U') IS NULL
  BEGIN
    SET @sql = N'SELECT * INTO dbo.' + QUOTENAME(@b) + N' FROM MCS.' + QUOTENAME(@t) + N';';
    EXEC (@sql);
  END
  SET @sql = N'SELECT @s = (SELECT COUNT(*) FROM MCS.' + QUOTENAME(@t) + N'), @k = (SELECT COUNT(*) FROM dbo.' + QUOTENAME(@b) + N');';
  EXEC sp_executesql @sql, N'@s int OUTPUT, @k int OUTPUT', @src OUTPUT, @bak OUTPUT;
  IF @src <> @bak BEGIN DECLARE @m nvarchar(200) = N'Backup row count differs for ' + @t + N' - stopped, nothing dropped'; THROW 50001, @m, 1; END
  INSERT @r VALUES (@t, @src, @bak);
  SET @sql = N'DROP TABLE MCS.' + QUOTENAME(@t) + N';';
  EXEC (@sql);
  FETCH c INTO @t;
END
CLOSE c; DEALLOCATE c;
IF SCHEMA_ID(N'MCS') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'MCS'))
  EXEC (N'DROP SCHEMA MCS');

SELECT Tbl, SourceRows, BackupRows FROM @r;
SELECT (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'MCS')) AS McsTablesLeft,
       CASE WHEN SCHEMA_ID(N'MCS') IS NULL THEN N'dropped' ELSE N'still there' END AS McsSchema,
       (SELECT COUNT(*) FROM sys.tables WHERE name LIKE N'Bak[_]Mcs[_]%[_]20261218') AS BackupTables;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN: rolled back' END;
