-- =====================================================================================================
-- CHR-Nexus : ตัด / ย้าย view ที่อ่านข้ามไปฐาน StorePC  (รันบน *ฐานทดสอบ* เท่านั้น)
--
--   ปัญหา: View  Nexus.vw_StorePcLive     อ่าน StorePC.dbo.MST_PART (ชื่อ 3 ส่วน = SQL instance เดียวกัน)
--          View  Nexus.vw_StockMonitoring อ้าง vw_StorePcLive ต่ออีกชั้น และโค้ดเกือบทุกหน้าถาม view นี้
--          -> ฐานทดสอบที่ไม่มีสิทธิ์ใน StorePC จะพังทุกหน้า
--             "The server principal ... is not able to access the database StorePC"
--
--   2 โหมด เลือกที่ @storePcDb:
--     N'StorePC-Test'  = ชี้ไปฐานสำเนา (ต้องลอกมาก่อนด้วย test-instance-create.sql)
--     NULL             = ทำ view ให้ว่าง ไม่แตะ StorePC เลย (ใช้กับบริษัทที่ไม่มีฐาน StorePC)
--
--   ⚠ รันบนฐานที่เพิ่ง RESTORE มาใหม่ เพราะสคริปต์อ่านนิยามเดิมของ view มาดัดแปลง
--     ถ้าเคยรันไปแล้วและอยากเปลี่ยนโหมด ให้ลอกฐานใหม่ก่อน (test-instance-create.sql ด้วย @refresh = 1)
-- =====================================================================================================
USE [CHR-Nexus-Test];   -- ░░ ชื่อฐานทดสอบ (แก้ตรงนี้ถ้าใช้ชื่ออื่น) ░░
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

-- ░░ ตั้งค่าตรงนี้ ░░ ------------------------------------------------------------------------------
DECLARE @storePcDb sysname = N'StorePC-Test';   -- หรือ NULL = ทำ view ว่าง
-- -------------------------------------------------------------------------------------------------

DECLARE @db sysname = DB_NAME();
IF @db = N'CHR-Nexus' OR @db NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'หยุด: ต้องรันบนฐานทดสอบ (ชื่อขึ้นต้น CHR-Nexus แต่ไม่ใช่ CHR-Nexus) - ตอนนี้อยู่ที่ [%s]', 16, 1, @db);
    SET NOEXEC ON; RETURN;
END
IF @storePcDb = N'StorePC'
BEGIN
    RAISERROR(N'หยุด: ห้ามชี้ฐานทดสอบไปที่ StorePC ของจริง - ใช้สำเนา (StorePC-Test) หรือใส่ NULL', 16, 1);
    SET NOEXEC ON; RETURN;
END
IF @storePcDb IS NOT NULL AND DB_ID(@storePcDb) IS NULL
BEGIN
    RAISERROR(N'หยุด: ไม่พบฐาน [%s] - ลอกมาก่อนด้วย test-instance-create.sql', 16, 1, @storePcDb);
    SET NOEXEC ON; RETURN;
END
IF OBJECT_ID(N'Nexus.vw_StorePcLive') IS NULL
BEGIN
    RAISERROR(N'หยุด: ไม่พบ view Nexus.vw_StorePcLive ในฐานนี้', 16, 1);
    SET NOEXEC ON; RETURN;
END

DECLARE @sql nvarchar(max);

IF @storePcDb IS NULL
BEGIN
    -- โหมด "view ว่าง": คอลัมน์ 19 ช่อง ชนิดเดียวกับของเดิมเป๊ะ เพื่อให้ vw_StockMonitoring ยังทำงานได้
    SET @sql = N'ALTER VIEW Nexus.vw_StorePcLive AS
SELECT CAST(NULL AS INT)             AS PartID,
       CAST(NULL AS INT)             AS PT_ID,
       CAST(NULL AS DECIMAL(18,3))   AS QMAX,
       CAST(NULL AS DECIMAL(18,3))   AS QMIN,
       CAST(NULL AS DECIMAL(18,3))   AS Quantity,
       CAST(NULL AS NVARCHAR(MAX))   AS RMK,
       CAST(NULL AS INT)             AS BOXQ,
       CAST(NULL AS NVARCHAR(50))    AS Category,
       CAST(NULL AS NVARCHAR(MAX))   AS Supplier,
       CAST(NULL AS NVARCHAR(MAX))   AS ImageFileName,
       CAST(NULL AS VARCHAR(50))     AS PartCode,
       CAST(NULL AS NVARCHAR(200))   AS Description,
       CAST(NULL AS INT)             AS PackSize,
       CAST(NULL AS INT)             AS Status,
       CAST(NULL AS NVARCHAR(50))    AS Bin,
       CAST(NULL AS NVARCHAR(MAX))   AS Customer,
       CAST(NULL AS NVARCHAR(100))   AS PartA,
       CAST(NULL AS NVARCHAR(MAX))   AS PartNumber,
       CAST(NULL AS NVARCHAR(MAX))   AS Model
WHERE 1 = 0;';
    PRINT N'โหมด: view ว่าง (ไม่แตะ StorePC เลย)';
END
ELSE
BEGIN
    -- โหมด "ชี้ไปสำเนา": เอานิยามเดิมมาเปลี่ยนชื่อฐานอย่างเดียว ไม่แตะ logic อื่น
    DECLARE @def nvarchar(max) = (SELECT m.definition FROM sys.sql_modules m WHERE m.object_id = OBJECT_ID(N'Nexus.vw_StorePcLive'));
    IF @def NOT LIKE N'%StorePC.dbo.%' AND @def NOT LIKE N'%[[]StorePC].dbo.%'
    BEGIN
        RAISERROR(N'หยุด: นิยามของ vw_StorePcLive ไม่ได้อ้าง StorePC.dbo. แล้ว (เคยแก้ไปก่อนหน้านี้?) - ลอกฐานใหม่ด้วย test-instance-create.sql @refresh = 1 ก่อน', 16, 1);
        SET NOEXEC ON; RETURN;
    END
    SET @def = REPLACE(@def, N'[StorePC].dbo.', QUOTENAME(@storePcDb) + N'.dbo.');
    SET @def = REPLACE(@def, N'StorePC.dbo.',   QUOTENAME(@storePcDb) + N'.dbo.');
    -- CREATE VIEW -> ALTER VIEW (นิยามที่ SQL Server เก็บไว้ขึ้นต้นด้วย CREATE เสมอ)
    SET @sql = STUFF(@def, CHARINDEX(N'CREATE', @def), 6, N'ALTER');
    PRINT N'โหมด: ชี้ Nexus.vw_StorePcLive ไปที่ ' + QUOTENAME(@storePcDb);
END

EXEC sys.sp_executesql @sql;
GO

-- ตรวจผล: ต้องอ่านได้ ไม่มี error เรื่องสิทธิ์ StorePC อีก
SELECT COUNT(*) AS rows_in_vw_StorePcLive FROM Nexus.vw_StorePcLive;
SELECT TOP 1 'vw_StockMonitoring อ่านได้แล้ว' AS ok FROM Nexus.vw_StockMonitoring;
GO

SET NOEXEC OFF;
GO
