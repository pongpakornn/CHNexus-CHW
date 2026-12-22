-- ============================================================================
-- 199_NPI_Clear_Test_Projects_rollback.sql : ใส่โปรเจกต์ NPI ที่ล้างไปกลับคืนจาก dbo.Bak_NPI_*_20261221 (ID เดิม)
--   ใช้เมื่อ: ลบผิด · ต้องยังมีตาราง Bak_ อยู่ · @Commit = 0 dry-run, 1 = ทำจริง
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF UPPER(DB_NAME()) <> N'CHR-NEXUS' OR OBJECT_ID(N'dbo.Bak_NPI_Projects_20261221', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus with dbo.Bak_NPI_*_20261221 present - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @t TABLE (n INT IDENTITY, tbl SYSNAME, idc SYSNAME NULL);
INSERT @t (tbl, idc) VALUES (N'Projects', N'ProjectID'), (N'ProjectMembers', NULL), (N'Parts', N'NpiPartID'), (N'Tasks', N'TaskID'), (N'PrepItems', N'PrepItemID'),
  (N'AccuracyChecks', N'CheckID'), (N'TaskHistory', N'HistoryID'), (N'Problems', N'ProblemID'), (N'Files', N'FileID');
BEGIN TRAN;
DECLARE @i INT = 1, @tbl SYSNAME, @idc SYSNAME, @cols NVARCHAR(MAX), @sql NVARCHAR(MAX);
WHILE @i <= 9
BEGIN
  SELECT @tbl = tbl, @idc = idc FROM @t WHERE n = @i;
  SELECT @cols = STRING_AGG(QUOTENAME(c.name), N',') FROM sys.columns c WHERE c.object_id = OBJECT_ID(N'NPI.' + @tbl) AND c.is_computed = 0
    AND EXISTS (SELECT 1 FROM sys.columns b WHERE b.object_id = OBJECT_ID(N'dbo.Bak_NPI_' + @tbl + N'_20261221') AND b.name = c.name);
  SET @sql = CASE WHEN @idc IS NOT NULL THEN N'SET IDENTITY_INSERT NPI.' + QUOTENAME(@tbl) + N' ON; ' ELSE N'' END
    + N'INSERT NPI.' + QUOTENAME(@tbl) + N' (' + @cols + N') SELECT ' + @cols + N' FROM dbo.' + QUOTENAME(N'Bak_NPI_' + @tbl + N'_20261221') + N'; PRINT N''' + @tbl + N' '' + CAST(@@ROWCOUNT AS NVARCHAR(10)); '
    + CASE WHEN @idc IS NOT NULL THEN N'SET IDENTITY_INSERT NPI.' + QUOTENAME(@tbl) + N' OFF;' ELSE N'' END;
  EXEC (@sql);
  SET @i += 1;
END
IF @Commit = 1 BEGIN COMMIT; PRINT N'199 rollback applied'; END
ELSE BEGIN ROLLBACK; PRINT N'199 rollback DRY-RUN - nothing was changed'; END
GO
SET NOEXEC OFF;
GO
