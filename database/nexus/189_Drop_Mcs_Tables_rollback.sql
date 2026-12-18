-- ============================================================================
-- 189_Drop_Mcs_Tables_rollback.sql : เอาตาราง MCS กลับมาพร้อมข้อมูลเดิม
--   ขั้นตอน: 1) รัน 168_Mcs_Foundation.sql แล้ว 169_Mcs_Erp_Copy.sql (สร้าง schema / ตาราง / FK กลับมา)
--            2) รันไฟล์นี้: ล้างแถวตั้งต้นที่ 168/169 ใส่ แล้วเติมข้อมูลจาก dbo.Bak_Mcs_*_20261218 (คง ID เดิม)
--   ต้องมีตาราง Bak_Mcs_* อยู่ (อย่าลบก่อนแน่ใจ) · @Commit = 0 = dry-run
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;
IF OBJECT_ID(N'MCS.Materials', N'U') IS NULL BEGIN RAISERROR(N'Run 168 + 169 first', 16, 1); RETURN; END

BEGIN TRAN;
DELETE MCS.MaterialUses; DELETE MCS.Materials; DELETE MCS.Settings;
DELETE MCS.ErpPoLines; DELETE MCS.ErpPrices; DELETE MCS.ErpBalances; DELETE MCS.ErpMoves;
DECLARE @t sysname, @cols nvarchar(max), @sql nvarchar(max), @n int;
DECLARE @r TABLE (Tbl sysname, Restored int);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
  SELECT v.t FROM (VALUES (1,N'Materials'),(2,N'MaterialUses'),(3,N'Settings'),(4,N'ErpPoLines'),(5,N'ErpPrices'),(6,N'ErpBalances'),(7,N'ErpMoves')) v(o,t) ORDER BY v.o;
OPEN c; FETCH c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
  SELECT @cols = STRING_AGG(QUOTENAME(c.name), N', ') FROM sys.columns c
   WHERE c.object_id = OBJECT_ID(N'MCS.' + @t) AND c.is_computed = 0 AND c.system_type_id <> 189
     AND EXISTS (SELECT 1 FROM sys.columns b WHERE b.object_id = OBJECT_ID(N'dbo.Bak_Mcs_' + @t + N'_20261218') AND b.name = c.name);
  SET @sql = CASE WHEN OBJECTPROPERTY(OBJECT_ID(N'MCS.' + @t), 'TableHasIdentity') = 1 THEN N'SET IDENTITY_INSERT MCS.' + QUOTENAME(@t) + N' ON; ' ELSE N'' END
    + N'INSERT MCS.' + QUOTENAME(@t) + N' (' + @cols + N') SELECT ' + @cols + N' FROM dbo.' + QUOTENAME(N'Bak_Mcs_' + @t + N'_20261218') + N'; SET @n = @@ROWCOUNT; '
    + CASE WHEN OBJECTPROPERTY(OBJECT_ID(N'MCS.' + @t), 'TableHasIdentity') = 1 THEN N'SET IDENTITY_INSERT MCS.' + QUOTENAME(@t) + N' OFF;' ELSE N'' END;
  EXEC sp_executesql @sql, N'@n int OUTPUT', @n OUTPUT;
  INSERT @r VALUES (@t, @n);
  FETCH c INTO @t;
END
CLOSE c; DEALLOCATE c;
SELECT * FROM @r;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN: rolled back' END;
