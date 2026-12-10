-- =====================================================================================================
-- CHR-Nexus : สร้าง SQL Login ของ "ชุดฐานทดสอบ" และผูกเข้าเฉพาะฐานทดสอบ
--
--   วิธีใช้: เปิดใน SSMS -> ต่อ SQL ตัวเดียวกับฐานจริง ด้วย Login ที่เป็น sysadmin
--            -> ใส่รหัสผ่าน 2 ช่องข้างล่าง (เฉพาะตอนที่ยังไม่มี login) -> Execute ทั้งไฟล์
--
--   2 login (เข้าได้เฉพาะฐานในตาราง @dbs ไม่มีสิทธิ์ในฐานจริง / CIMS / StorePC ของจริง):
--     chrnexus_test_app   db_owner      = ให้โปรแกรม (npm run dev:test) ใช้ อ่าน+เขียนได้
--     chrnexus_test_read  db_datareader = ไว้เปิดดูข้อมูลอย่างเดียว แก้อะไรไม่ได้
--
--   รันซ้ำได้: มี login อยู่แล้ว = ข้ามการสร้าง (ไม่เปลี่ยนรหัสผ่าน) แล้วไปผูก user + ให้สิทธิ์ต่อ
--   ⚠ ห้าม Save ไฟล์นี้ทับหลังใส่รหัสจริง - ไฟล์นี้อยู่ใน git
-- =====================================================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE master;

-- ░░ ใส่รหัสผ่านตรงนี้ (เฉพาะตอนสร้างครั้งแรก) ░░ --------------------------------------------------
DECLARE @appPwd  nvarchar(128) = N'<รหัสผ่านของ chrnexus_test_app>';
DECLARE @readPwd nvarchar(128) = N'<รหัสผ่านของ chrnexus_test_read>';
-- -------------------------------------------------------------------------------------------------

-- ฐานที่ให้สิทธิ์ (ต้องเป็นฐานทดสอบทั้งหมด - สคริปต์ปฏิเสธชื่อที่ไม่ลงท้าย -Test)
DECLARE @dbs TABLE (seq int IDENTITY(1,1), db sysname);
INSERT INTO @dbs (db) VALUES (N'CHR-Nexus-Test'), (N'StorePC-Test'), (N'StoreSP-Test'), (N'StoreWIP-Test');

DECLARE @appLogin sysname = N'chrnexus_test_app', @readLogin sysname = N'chrnexus_test_read';
DECLARE @home sysname = N'CHR-Nexus-Test';
DECLARE @sql nvarchar(max);

IF DB_ID(@home) IS NULL
BEGIN
    RAISERROR(N'หยุด: ไม่พบฐาน [%s] - สร้างชุดฐานทดสอบก่อน (test-instance-create.sql)', 16, 1, @home);
    RETURN;
END

-- 1) Login ระดับเซิร์ฟเวอร์ (ยังไม่มีสิทธิ์ในฐานไหนเลย)
IF SUSER_ID(@appLogin) IS NULL
BEGIN
    IF @appPwd LIKE N'<%'
    BEGIN
        RAISERROR(N'หยุด: ต้องสร้าง login %s แต่ยังไม่ได้ใส่รหัสผ่านที่ @appPwd ด้านบน', 16, 1, @appLogin);
        RETURN;
    END
    SET @sql = N'CREATE LOGIN ' + QUOTENAME(@appLogin) + N' WITH PASSWORD = N'''
             + REPLACE(@appPwd, N'''', N'''''') + N''', DEFAULT_DATABASE = ' + QUOTENAME(@home) + N', CHECK_POLICY = ON;';
    EXEC sys.sp_executesql @sql;
    PRINT N'สร้าง login ' + @appLogin;
END
ELSE PRINT N'มี login ' + @appLogin + N' อยู่แล้ว - ข้าม (ไม่เปลี่ยนรหัสผ่านให้)';

IF SUSER_ID(@readLogin) IS NULL
BEGIN
    IF @readPwd LIKE N'<%'
    BEGIN
        RAISERROR(N'หยุด: ต้องสร้าง login %s แต่ยังไม่ได้ใส่รหัสผ่านที่ @readPwd ด้านบน', 16, 1, @readLogin);
        RETURN;
    END
    SET @sql = N'CREATE LOGIN ' + QUOTENAME(@readLogin) + N' WITH PASSWORD = N'''
             + REPLACE(@readPwd, N'''', N'''''') + N''', DEFAULT_DATABASE = ' + QUOTENAME(@home) + N', CHECK_POLICY = ON;';
    EXEC sys.sp_executesql @sql;
    PRINT N'สร้าง login ' + @readLogin;
END
ELSE PRINT N'มี login ' + @readLogin + N' อยู่แล้ว - ข้าม (ไม่เปลี่ยนรหัสผ่านให้)';

-- 2) ผูก user + ให้สิทธิ์ ทีละฐานทดสอบ
DECLARE @i int = 1, @n int = (SELECT COUNT(*) FROM @dbs), @db sysname, @exec nvarchar(400);
WHILE @i <= @n
BEGIN
    SELECT @db = db FROM @dbs WHERE seq = @i;
    SET @i += 1;

    IF @db NOT LIKE N'%-Test'
    BEGIN
        PRINT N'ข้าม [' + @db + N']: ชื่อฐานต้องลงท้ายด้วย -Test (กันให้สิทธิ์ฐานจริงโดยไม่ตั้งใจ)';
        CONTINUE;
    END
    IF DB_ID(@db) IS NULL
    BEGIN
        PRINT N'ข้าม: ไม่พบฐาน [' + @db + N']';
        CONTINUE;
    END

    SET @sql = N'IF DATABASE_PRINCIPAL_ID(N''' + REPLACE(@appLogin,  N'''', N'''''') + N''') IS NULL CREATE USER ' + QUOTENAME(@appLogin)  + N' FOR LOGIN ' + QUOTENAME(@appLogin)  + N';'
             + N' IF DATABASE_PRINCIPAL_ID(N''' + REPLACE(@readLogin, N'''', N'''''') + N''') IS NULL CREATE USER ' + QUOTENAME(@readLogin) + N' FOR LOGIN ' + QUOTENAME(@readLogin) + N';'
             + N' ALTER ROLE db_owner      ADD MEMBER ' + QUOTENAME(@appLogin)  + N';'
             + N' ALTER ROLE db_datareader ADD MEMBER ' + QUOTENAME(@readLogin) + N';';
    SET @exec = QUOTENAME(@db) + N'.sys.sp_executesql';
    EXEC @exec @sql;
    PRINT N'ผูก user + ให้สิทธิ์ใน [' + @db + N'] แล้ว';
END

-- 3) ตรวจผล
SET @sql = N'SELECT DB_NAME() AS [db], dp.name AS [user], ISNULL(r.name, N''(ไม่มี role)'') AS [role]
             FROM sys.database_principals dp
             LEFT JOIN sys.database_role_members m ON m.member_principal_id = dp.principal_id
             LEFT JOIN sys.database_principals r   ON r.principal_id = m.role_principal_id
             WHERE dp.name IN (N''' + REPLACE(@appLogin, N'''', N'''''') + N''', N''' + REPLACE(@readLogin, N'''', N'''''') + N''');';
SET @i = 1;
WHILE @i <= @n
BEGIN
    SELECT @db = db FROM @dbs WHERE seq = @i;
    SET @i += 1;
    IF DB_ID(@db) IS NULL OR @db NOT LIKE N'%-Test' CONTINUE;
    SET @exec = QUOTENAME(@db) + N'.sys.sp_executesql';
    EXEC @exec @sql;
END

PRINT N'เสร็จ: ใช้ chrnexus_test_app ใน appsettings.Test.Local.json และ chrnexus_test_read ไว้เปิดดูข้อมูลใน SSMS';
