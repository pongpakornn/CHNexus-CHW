-- ============================================================================
-- 187_OEE_Copy_From_CHR_OEE_rollback.sql : ถอนสคริปต์ 187 = ลบข้อมูลที่คัดลอกจาก CHR-OEE ออกจาก OEE.* (CHR-Nexus)
--   ใช้ได้เฉพาะก่อน poller ตัวใหม่เริ่มเขียน OEE.* (OEE.SyncStates ยังว่าง) · poller เริ่มแล้ว = หยุดเอง ไม่เปลี่ยนอะไร
--   ลบทุกแถวในตาราง mirror ที่อยู่ใน OEE.ColumnMaps (ทีละ 100,000 แถว COMMIT ทุกชุด) + OEE.Notices ทั้งหมด (SyncStates ว่าง = API ตัวใหม่ยังไม่เคยรัน แถวทั้งหมดมาจากการคัดลอก) · ใช้ได้ทั้ง Main และ Local (ถอน slice 3)
--   ไม่แตะ CHR-OEE (ประวัติยังอยู่ครบที่นั่น) · ไม่ลบ OEE.ColumnMaps / โครงตาราง (ถอนโครงตาราง = 186_rollback)
--   @Commit = 0 = dry-run (แสดงจำนวนที่จะลบ), 1 = ลบจริง
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
DECLARE @Commit BIT = 0;   -- 0 = dry-run, 1 = delete for real

IF DB_NAME() NOT IN (N'CHR-Nexus', N'CHR-NEXUS') OR OBJECT_ID(N'OEE.ColumnMaps', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus with OEE.ColumnMaps only - nothing was changed', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM OEE.SyncStates)
BEGIN RAISERROR(N'The new poller already writes OEE.* (OEE.SyncStates has rows) - nothing was changed', 16, 1); RETURN; END

DECLARE @report TABLE (TableName NVARCHAR(64), RowsBefore BIGINT, Deleted BIGINT);
DECLARE @dst NVARCHAR(64), @sql NVARCHAR(MAX), @n BIGINT;
DECLARE t CURSOR LOCAL FAST_FORWARD FOR SELECT DISTINCT TableName FROM OEE.ColumnMaps ORDER BY TableName;
OPEN t; FETCH NEXT FROM t INTO @dst;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'SELECT @r = COUNT_BIG(*) FROM OEE.' + QUOTENAME(@dst);   -- name from OEE.ColumnMaps
    EXEC sp_executesql @sql, N'@r BIGINT OUTPUT', @n OUTPUT;
    IF @Commit = 1
        WHILE 1 = 1
        BEGIN
            SET @sql = N'DELETE TOP (100000) FROM OEE.' + QUOTENAME(@dst);
            EXEC sp_executesql @sql;
            IF @@ROWCOUNT = 0 BREAK;
        END
    INSERT INTO @report VALUES (@dst, @n, CASE WHEN @Commit = 1 THEN @n ELSE 0 END);
    FETCH NEXT FROM t INTO @dst;
END
CLOSE t; DEALLOCATE t;

-- SyncStates empty = the new API never ran here -> every Notices row came from the copy (187 on Main / slice-3 py on Local)
SELECT @n = COUNT_BIG(*) FROM OEE.Notices;
IF @Commit = 1
    DELETE FROM OEE.Notices;
INSERT INTO @report VALUES (N'Notices', @n, CASE WHEN @Commit = 1 THEN @n ELSE 0 END);

SELECT TableName, RowsBefore, Deleted, [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (nothing deleted)' END
FROM @report ORDER BY TableName;
