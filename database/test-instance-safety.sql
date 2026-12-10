-- =====================================================================================================
-- CHR-Nexus : ทำให้ "ฐานทดสอบ" ปลอดภัยก่อนเปิดอินสแตนซ์ทดสอบ (npm run dev:test)
--
--   รันไฟล์นี้ใน SSMS โดยต่อไปที่ *ฐานทดสอบ* เท่านั้น  ห้ามรันบนฐานจริง
--   ไฟล์นี้ไม่แก้ schema แก้เฉพาะค่าตั้งค่าที่ทำให้ตัวทดสอบไปยุ่งกับระบบจริง
--
--   ทำไมต้องรัน: ฐานทดสอบที่ restore มาจากของจริงจะมีค่า Stocks.LiveSource = 'StorePC' ติดมาด้วย
--   คำสั่ง StorePC.dbo.* ในโค้ดเป็นชื่อ 3 ส่วน = วิ่งไปที่ SQL instance เดียวกับ ConnectionStrings:Main
--   ถ้าฐานทดสอบอยู่เซิร์ฟเวอร์เดียวกับของจริง การสแกนในตัวทดสอบจะไปตัดสต็อก StorePC ของจริง
--   (โค้ดมีกันอีกชั้นแล้วที่ Program.cs -> StorePcWrite.Disabled เมื่อ ASPNETCORE_ENVIRONMENT=Test
--    แต่ชั้นนี้กันที่ข้อมูล เผื่อมีคนรันตัวทดสอบด้วย environment อื่น)
-- =====================================================================================================
USE [CHR-Nexus-Test];   -- ชื่อฐานทดสอบ (แก้ตรงนี้ถ้าใช้ชื่ออื่น)
GO

SET NOCOUNT ON;

-- 🔒 กันรันผิดฐาน: ฐานทดสอบต้องชื่อขึ้นต้น CHR-Nexus และ *ไม่ใช่* ชื่อ CHR-Nexus เปล่า ๆ (= ฐานจริง)
DECLARE @db sysname = DB_NAME();   -- RAISERROR รับได้เฉพาะตัวแปร/ค่าคงที่ ใส่ DB_NAME() ตรง ๆ ไม่ได้
IF @db = N'CHR-Nexus' OR @db NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'หยุด: ต้องรันบนฐานทดสอบ (ชื่อขึ้นต้น CHR-Nexus แต่ไม่ใช่ CHR-Nexus) - ตอนนี้อยู่ที่ [%s]', 16, 1, @db);
    SET NOEXEC ON;
END
GO

BEGIN TRANSACTION;

-- 1) ปิด live view ที่เขียนกลับฐาน StorePC ของจริง
UPDATE Nexus.Stocks
SET    LiveSource = NULL
WHERE  LiveSource IS NOT NULL;
PRINT N'ปิด LiveSource แล้ว ' + CAST(@@ROWCOUNT AS NVARCHAR(10)) + N' คลัง';

COMMIT;
GO

-- 2) ตรวจผล (ต้องไม่เหลือแถวไหนที่ LiveSource ไม่เป็น NULL)
SELECT StockID, StockCode, LiveSource FROM Nexus.Stocks WHERE LiveSource IS NOT NULL;
GO

-- =====================================================================================================
-- ยังต้องทำเองนอกไฟล์นี้ (ไม่ใช่ SQL):
--   * appsettings.Test.Local.json : ConnectionStrings:Main (ฐานทดสอบ) + Jwt:Key คนละค่ากับของจริง
--   * ConnectionStrings:Erp ปล่อยว่างไว้
--   * Storage:* ชี้ C:\CHR-Nexus-Test\... (ตั้งไว้แล้วใน appsettings.Test.json) และ DirectExcelRoots ต้องว่าง
-- =====================================================================================================
