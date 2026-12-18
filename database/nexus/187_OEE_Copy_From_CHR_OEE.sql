-- ============================================================================
-- 187_OEE_Copy_From_CHR_OEE.sql : คัดลอกประวัติ OEE จากฐาน CHR-OEE (dbo.*) -> CHR-Nexus OEE.* - SLICE 2 (ฐานหลัก .56 เท่านั้น)
--   นนท์ ขอ (2026-12-18): ให้ข้อมูล OEE อัพเดท real-time ที่ CHR-Nexus ก้อนเดียว · ฐาน CHR-OEE เก็บไว้เหมือนเดิม (อ่านอย่างเดียว ไม่ลบ ไม่แก้)
--   ทำอะไร (ADD-only, เขียนเฉพาะตาราง OEE.* ที่สคริปต์ 186 สร้างไว้ - ว่างอยู่):
--     ทุกตารางใน OEE.ColumnMaps (26 ตาราง mirror รวมตาราง map/dimension) : INSERT ... SELECT จาก [CHR-OEE].dbo.<ชื่อเดิม>
--       ชื่อคอลัมน์ใหม่ <- ชื่อเดิม ตาม OEE.ColumnMaps (ไม่มีชื่อคอลัมน์เขียนตายในสคริปต์ = map เดียวกับ poller)
--       ทีละ 100,000 แถวตามคีย์ (IndexNo / ID / Code), COMMIT ทุกชุด, PRINT ความคืบหน้า
--       ทำต่อได้ (resumable): เริ่มหลัง MAX(คีย์) ที่มีแล้วในปลายทาง -> หยุดกลางทาง / รันซ้ำ = คัดลอกเฉพาะที่ยังไม่มี
--       OEE.SysStatus (ไม่มีคีย์): คัดลอกเมื่อปลายทางยังว่างเท่านั้น
--     OEE.Notices : คัดลอกแถวที่ยังไม่มี (กันแจ้งเตือนซ้ำหลังย้าย)
--     OEE.SyncStates : ไม่คัดลอก (poller ตั้งค่าเองจาก MAX(IndexNo) ตอนเริ่ม)
--   CHR-OEE ยังโตต่อระหว่าง/หลังคัดลอก (poller เดิมยังเขียน) = ปกติ แถวใหม่ poller ตัวใหม่ดึงจาก MySQL เองหลัง release
--   วิธีใช้ซ้ำ: รันบนฐานหลัก CHR-Nexus (.56 - ต้องอยู่ server เดียวกับ CHR-OEE) · ฐานเทส (Local) ใช้ py script ของ slice 3 แทน
--     @Commit = 0 -> dry-run: แสดงจำนวนต้นทาง / ปลายทาง / ที่จะคัดลอก ต่อตาราง + ทดลองคัดลอก 1,000 แถวแรกต่อตารางใน BEGIN TRAN ... ROLLBACK
--     @Commit = 1 -> คัดลอกจริง (ทีละชุด COMMIT) · @Batch = ขนาดชุด
--   ย้อนกลับ: 187_OEE_Copy_From_CHR_OEE_rollback.sql (ลบแถวที่คัดลอก - ใช้ได้เฉพาะก่อน poller ตัวใหม่เริ่มเขียน OEE.*)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
DECLARE @Commit BIT = 0;      -- 0 = dry-run (counts + 1,000-row trial per table, rolled back), 1 = copy for real
DECLARE @Batch  INT = 100000; -- rows per committed batch

IF DB_NAME() <> N'CHR-Nexus' OR DB_ID(N'CHR-OEE') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus (.56, same server as CHR-OEE) only - nothing was changed', 16, 1); RETURN; END
IF OBJECT_ID(N'OEE.ColumnMaps', N'U') IS NULL
BEGIN RAISERROR(N'Run script 186 first (OEE.ColumnMaps missing) - nothing was changed', 16, 1); RETURN; END

DECLARE @report TABLE (TableName NVARCHAR(64), SourceRows BIGINT, TargetBefore BIGINT, Copied BIGINT, TargetAfter BIGINT);
DECLARE @src VARCHAR(64), @dst NVARCHAR(64), @key VARCHAR(64), @dkey NVARCHAR(64), @scols NVARCHAR(MAX), @dcols NVARCHAR(MAX),
        @sql NVARCHAR(MAX), @done BIGINT, @srcMax BIGINT, @srcRows BIGINT, @srcMin BIGINT, @hi BIGINT, @before BIGINT, @n BIGINT, @copied BIGINT, @msg NVARCHAR(400);

DECLARE t CURSOR LOCAL FAST_FORWARD FOR
    SELECT SourceTable, MIN(TableName),
           MAX(CASE WHEN IsKey = 1 THEN SourceColumn END), MAX(CASE WHEN IsKey = 1 THEN ColumnName END),
           STRING_AGG(CONVERT(NVARCHAR(MAX), QUOTENAME(SourceColumn)), N',') WITHIN GROUP (ORDER BY SourceColumn) + N',[SyncedAt]',
           STRING_AGG(CONVERT(NVARCHAR(MAX), QUOTENAME(ColumnName)),   N',') WITHIN GROUP (ORDER BY SourceColumn) + N',[SyncedAt]'   -- SyncedAt: keep the original mirror time
    FROM OEE.ColumnMaps GROUP BY SourceTable ORDER BY SourceTable;
OPEN t; FETCH NEXT FROM t INTO @src, @dst, @key, @dkey, @scols, @dcols;
WHILE @@FETCH_STATUS = 0
BEGIN
    -- names come from OEE.ColumnMaps (script 186 seed), always QUOTENAME'd
    SET @sql = N'SELECT @r = COUNT_BIG(*)' + CASE WHEN @key IS NULL THEN N', @m = NULL, @lo = NULL' ELSE N', @m = MAX(' + QUOTENAME(@key) + N'), @lo = MIN(' + QUOTENAME(@key) + N')' END
             + N' FROM [CHR-OEE].dbo.' + QUOTENAME(@src);
    EXEC sp_executesql @sql, N'@r BIGINT OUTPUT, @m BIGINT OUTPUT, @lo BIGINT OUTPUT', @srcRows OUTPUT, @srcMax OUTPUT, @srcMin OUTPUT;
    SET @sql = N'SELECT @r = COUNT_BIG(*)' + CASE WHEN @dkey IS NULL THEN N', @m = NULL' ELSE N', @m = MAX(' + QUOTENAME(@dkey) + N')' END
             + N' FROM OEE.' + QUOTENAME(@dst);
    EXEC sp_executesql @sql, N'@r BIGINT OUTPUT, @m BIGINT OUTPUT', @before OUTPUT, @done OUTPUT;
    SET @copied = 0;

    IF @Commit = 0
    BEGIN   -- trial: first 1,000 not-yet-copied rows, proves every mapped column / type fits, then rolled back
        BEGIN TRAN;
            SET @sql = N'INSERT INTO OEE.' + QUOTENAME(@dst) + N' (' + @dcols + N') SELECT TOP (1000) ' + @scols
                     + N' FROM [CHR-OEE].dbo.' + QUOTENAME(@src)
                     + CASE WHEN @key IS NULL THEN N' WHERE NOT EXISTS (SELECT 1 FROM OEE.' + QUOTENAME(@dst) + N')'
                            ELSE N' WHERE ' + QUOTENAME(@key) + N' > ISNULL(@done, -2147483649) ORDER BY ' + QUOTENAME(@key) END;
            EXEC sp_executesql @sql, N'@done BIGINT', @done;
            SET @copied = @@ROWCOUNT;
        ROLLBACK;
    END
    ELSE IF @key IS NULL
    BEGIN   -- heap without key (sys_status): copy once, only into an empty target
        IF @before = 0
        BEGIN
            BEGIN TRAN;
                SET @sql = N'INSERT INTO OEE.' + QUOTENAME(@dst) + N' (' + @dcols + N') SELECT ' + @scols + N' FROM [CHR-OEE].dbo.' + QUOTENAME(@src);
                EXEC sp_executesql @sql;
                SET @copied = @@ROWCOUNT;
            COMMIT;
        END
    END
    ELSE
    BEGIN   -- keyed: batches by key range after what the target already has (resumable)
        SET @done = ISNULL(@done, ISNULL(@srcMin, 0) - 1);   -- empty target: start just below the first source key
        WHILE @done < ISNULL(@srcMax, -2147483649)
        BEGIN
            SET @hi = @done + @Batch;
            BEGIN TRAN;
                SET @sql = N'INSERT INTO OEE.' + QUOTENAME(@dst) + N' WITH (TABLOCK) (' + @dcols + N') SELECT ' + @scols
                         + N' FROM [CHR-OEE].dbo.' + QUOTENAME(@src)
                         + N' WHERE ' + QUOTENAME(@key) + N' > @lo AND ' + QUOTENAME(@key) + N' <= @hi ORDER BY ' + QUOTENAME(@key);
                EXEC sp_executesql @sql, N'@lo BIGINT, @hi BIGINT', @done, @hi;
                SET @n = @@ROWCOUNT;
            COMMIT;
            SET @copied += @n; SET @done = @hi;
            SET @msg = CONCAT(N'  ', @dst, N': +', @n, N' (total ', @copied, N', key <= ', @hi, N' of ', @srcMax, N') ', CONVERT(VARCHAR(8), SYSDATETIME(), 108));
            RAISERROR(@msg, 0, 1) WITH NOWAIT;
        END
    END

    INSERT INTO @report (TableName, SourceRows, TargetBefore, Copied) VALUES (@dst, @srcRows, @before, @copied);
    FETCH NEXT FROM t INTO @src, @dst, @key, @dkey, @scols, @dcols;
END
CLOSE t; DEALLOCATE t;

-- OEE.Notices: alert claims (keeps "already sent" so no alert is sent twice after the move)
SELECT @srcRows = COUNT_BIG(*) FROM [CHR-OEE].OEE.Notices;
SELECT @before = COUNT_BIG(*) FROM OEE.Notices;
BEGIN TRAN;
    INSERT INTO OEE.Notices (NoticeKey, Kind, MachineKey, EventStart, Title, Recipients, CreatedBy, CreatedDate)
    SELECT s.NoticeKey, s.Kind, s.MachineKey, s.EventStart, s.Title, s.Recipients, s.CreatedBy, s.CreatedDate
    FROM [CHR-OEE].OEE.Notices s WHERE NOT EXISTS (SELECT 1 FROM OEE.Notices d WHERE d.NoticeKey = s.NoticeKey);
    SET @copied = @@ROWCOUNT;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
INSERT INTO @report (TableName, SourceRows, TargetBefore, Copied) VALUES (N'Notices', @srcRows, @before, @copied);

-- final target counts (dry-run: unchanged)
DECLARE r CURSOR LOCAL FAST_FORWARD FOR SELECT TableName FROM @report;
OPEN r; FETCH NEXT FROM r INTO @dst;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'SELECT @r = COUNT_BIG(*) FROM OEE.' + QUOTENAME(@dst);
    EXEC sp_executesql @sql, N'@r BIGINT OUTPUT', @n OUTPUT;
    UPDATE @report SET TargetAfter = @n WHERE TableName = @dst;
    FETCH NEXT FROM r INTO @dst;
END
CLOSE r; DEALLOCATE r;

SELECT TableName, SourceRows, TargetBefore, Copied, TargetAfter,
       [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (trial 1,000 rows/table, rolled back)' END
FROM @report ORDER BY TableName;
