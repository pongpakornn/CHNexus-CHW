-- =====================================================================================================
-- CHR-Nexus : สร้าง / รีเฟรช "ชุดฐานทดสอบ" จากฐานจริง  (ใช้กับ npm run dev:test)
--
--   วิธีใช้: เปิดไฟล์นี้ใน SSMS -> ต่อ SQL ตัวเดียวกับฐานจริง ด้วย Login ที่เป็น sysadmin
--            -> ตั้ง @refresh ตามต้องการ -> Execute ทั้งไฟล์ (ไม่ต้อง USE ฐานไหนก่อน)
--
--   ลอกทีละฐานด้วย BACKUP ... WITH COPY_ONLY -> RESTORE เป็นชื่อใหม่ (ไฟล์ .mdf / .ldf แยกจากของจริง)
--   ฐานจริงถูกอ่านอย่างเดียว ใช้งานต่อได้ตามปกติ ไม่กระทบลำดับ Backup
--
--   คู่ฐานที่จะลอก (แก้รายการในตาราง @pair ด้านล่างได้):
--     CHR-Nexus -> CHR-Nexus-Test   ฐานหลักของเว็บ
--     StorePC   -> StorePC-Test     ฐานโปรแกรมเดิม (Nexus.vw_StorePcLive + Scanner STORE-FG อ่าน/เขียน)
--     StoreSP   -> StoreSP-Test     (เว็บนี้ยังไม่ได้ใช้ ลอกไว้ให้ครบชุดทดสอบ)
--     StoreWIP  -> StoreWIP-Test    (เว็บนี้ยังไม่ได้ใช้ ลอกไว้ให้ครบชุดทดสอบ)
--
--   หลังรันไฟล์นี้ ต้องรันต่อ:
--     test-instance-storepc.sql   ชี้ Nexus.vw_StorePcLive ไปที่ StorePC-Test (หรือทำเป็น view ว่าง)
--     test-instance-logins.sql    สร้าง / ผูก login ของชุดทดสอบเข้าทุกฐาน
-- =====================================================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE master;

-- ░░ ตั้งค่าตรงนี้ ░░ ------------------------------------------------------------------------------
DECLARE @refresh bit = 0;   -- 0 = สร้างใหม่ (ฐานปลายทางที่มีอยู่แล้ว = ข้าม) · 1 = DROP ของเดิมแล้วลอกใหม่
-- -------------------------------------------------------------------------------------------------

DECLARE @pair TABLE (seq int IDENTITY(1,1), src sysname, dst sysname);
INSERT INTO @pair (src, dst) VALUES
    (N'CHR-Nexus', N'CHR-Nexus-Test'),
    (N'StorePC',   N'StorePC-Test'),
    (N'StoreSP',   N'StoreSP-Test'),
    (N'StoreWIP',  N'StoreWIP-Test');

DECLARE @bakDir  nvarchar(400) = CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS nvarchar(400));
DECLARE @dataDir nvarchar(400) = CAST(SERVERPROPERTY('InstanceDefaultDataPath')   AS nvarchar(400));
DECLARE @logDir  nvarchar(400) = CAST(SERVERPROPERTY('InstanceDefaultLogPath')    AS nvarchar(400));
IF @bakDir IS NULL SET @bakDir = @dataDir;
IF RIGHT(@bakDir, 1)  <> '\' SET @bakDir  += '\';
IF RIGHT(@dataDir, 1) <> '\' SET @dataDir += '\';
IF RIGHT(@logDir, 1)  <> '\' SET @logDir  += '\';

DECLARE @i int = 1, @n int = (SELECT COUNT(*) FROM @pair);
DECLARE @src sysname, @dst sysname, @sql nvarchar(max), @bak nvarchar(500);

WHILE @i <= @n
BEGIN
    SELECT @src = src, @dst = dst FROM @pair WHERE seq = @i;
    SET @i += 1;

    -- 🔒 กันทับฐานจริง: ปลายทางต้องขึ้นต้นด้วยชื่อต้นทาง และต้องไม่ใช่ชื่อเดียวกัน (StorePC -> StorePC-Test)
    IF @dst = @src OR @dst NOT LIKE REPLACE(REPLACE(REPLACE(@src, N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'_%'
    BEGIN
        PRINT N'ข้าม [' + @src + N']: ชื่อปลายทาง "' + @dst + N'" ต้องขึ้นต้นด้วยชื่อฐานต้นทางและห้ามซ้ำกัน';
        CONTINUE;
    END
    IF DB_ID(@src) IS NULL
    BEGIN
        PRINT N'ข้าม: ไม่พบฐานต้นทาง [' + @src + N'] บนเซิร์ฟเวอร์นี้';
        CONTINUE;
    END
    IF DB_ID(@dst) IS NOT NULL AND @refresh = 0
    BEGIN
        PRINT N'ข้าม: มีฐาน [' + @dst + N'] อยู่แล้ว (ตั้ง @refresh = 1 ถ้าจะลอกข้อมูลใหม่ทับ)';
        CONTINUE;
    END

    -- 1) สำเนาจากฐานจริง (อ่านอย่างเดียว ไม่แตะข้อมูล)
    SET @bak = @bakDir + @dst + N'.bak';
    PRINT N'── ' + @src + N' -> ' + @dst;
    PRINT N'   1) BACKUP (COPY_ONLY) -> ' + @bak;
    SET @sql = N'BACKUP DATABASE ' + QUOTENAME(@src) + N' TO DISK = N''' + REPLACE(@bak, '''', '''''')
             + N''' WITH COPY_ONLY, INIT, CHECKSUM, STATS = 25;';
    EXEC sys.sp_executesql @sql;

    -- 2) ฐานปลายทางเดิม (ถ้าสั่งรีเฟรช) = ทิ้ง
    IF DB_ID(@dst) IS NOT NULL
    BEGIN
        PRINT N'   2) DROP ฐานเดิม ' + QUOTENAME(@dst);
        SET @sql = N'ALTER DATABASE ' + QUOTENAME(@dst) + N' SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ' + QUOTENAME(@dst) + N';';
        EXEC sys.sp_executesql @sql;
    END

    -- 3) RESTORE เป็นฐานทดสอบ (ชื่อไฟล์ใหม่ อิง Logical name เดิมของฐานต้นทาง)
    DECLARE @move nvarchar(max) = N'', @k int = 0, @name sysname, @type tinyint;
    DECLARE f CURSOR LOCAL FAST_FORWARD FOR
        SELECT name, type FROM sys.master_files WHERE database_id = DB_ID(@src) ORDER BY type, file_id;
    OPEN f;
    FETCH NEXT FROM f INTO @name, @type;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        IF @type NOT IN (0, 1)
        BEGIN
            RAISERROR(N'หยุด: ฐาน [%s] มีไฟล์ชนิดที่สคริปต์นี้ไม่รองรับ (FILESTREAM / Full-text)', 16, 1, @src);
            CLOSE f; DEALLOCATE f;
            RETURN;
        END
        SET @k += 1;
        SET @move += N', MOVE N''' + REPLACE(@name, '''', '''''') + N''' TO N'''
                   + CASE @type WHEN 0 THEN @dataDir + @dst + CASE WHEN @k = 1 THEN N'.mdf' ELSE N'_' + CAST(@k AS nvarchar(10)) + N'.ndf' END
                                ELSE @logDir + @dst + N'_log' + CASE WHEN @k = 2 THEN N'' ELSE CAST(@k AS nvarchar(10)) END + N'.ldf' END
                   + N'''';
        FETCH NEXT FROM f INTO @name, @type;
    END
    CLOSE f; DEALLOCATE f;

    SET @sql = N'RESTORE DATABASE ' + QUOTENAME(@dst) + N' FROM DISK = N''' + REPLACE(@bak, '''', '''''')
             + N''' WITH RECOVERY, CHECKSUM, STATS = 25' + @move;
    PRINT N'   3) RESTORE -> ' + QUOTENAME(@dst);
    EXEC sys.sp_executesql @sql;
    SET @move = N'';

    -- 4) ถ้าเป็นฐานของเว็บ (มีตาราง Nexus.Stocks) -> ปิด live view ที่ชี้ไปฐาน StorePC
    --    (test-instance-storepc.sql จะมาจัดการ view vw_StorePcLive ต่ออีกที)
    SET @sql = N'IF OBJECT_ID(N''Nexus.Stocks'') IS NOT NULL
                 BEGIN
                     UPDATE Nexus.Stocks SET LiveSource = NULL WHERE LiveSource IS NOT NULL;
                     PRINT N''   4) ปิด LiveSource แล้ว '' + CAST(@@ROWCOUNT AS NVARCHAR(10)) + N'' คลัง'';
                 END';
    DECLARE @exec nvarchar(400) = QUOTENAME(@dst) + N'.sys.sp_executesql';
    EXEC @exec @sql;
END

PRINT N'';
PRINT N'เสร็จ. ขั้นต่อไป: test-instance-storepc.sql แล้วก็ test-instance-logins.sql';
