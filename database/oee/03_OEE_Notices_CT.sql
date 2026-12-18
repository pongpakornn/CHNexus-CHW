/* ============================================================================
   03_OEE_Notices_CT.sql : ให้ OEE.Notices รับการแจ้งชนิด CT (ฐาน CHR-OEE เท่านั้น) - นนท์ ขอ 2026-12-18
   นนท์ขออะไร : P ของ OEE ใช้ CT ของ Master Data › Production Plan › Machine Products · จุดไหนยังไม่มี / ไม่ตรง
                ให้ระบบส่งแชทแจ้ง Admin ว่าต้องไปอัพเดทค่าอะไร ที่ไหน (พร้อมปุ่มไปหน้าเพิ่มค่า)
   สคริปต์นี้ทำอะไร : เปลี่ยน CHECK CK_OeeNotices_Kind ให้รับ 'CT' เพิ่ม (ค่าเดิมทั้งหมดยังใช้ได้ ไม่แตะข้อมูล)
                ยังไม่รัน = API ข้ามการแจ้ง CT เอง (log เตือน 1 ครั้ง) การแจ้งอื่นทำงานปกติ
   วิธีใช้ซ้ำ : รันบนฐาน CHR-OEE (ConnectionStrings:OeeDest) · รันซ้ำได้ (มี 'CT' แล้ว = ข้าม)
                @Commit = 0 -> dry-run (BEGIN TRAN ... ROLLBACK แสดงผล) · @Commit = 1 -> เปลี่ยนจริง
                ถอนคืน : 03_OEE_Notices_CT_rollback.sql (ต้องลบแถว Kind = 'CT' ก่อน = ขออนุมัติ)
   ============================================================================ */
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-OEE'
BEGIN RAISERROR(N'Run on CHR-OEE only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;   -- 0 = dry-run, 1 = change for real

BEGIN TRAN;
    IF OBJECT_ID(N'OEE.Notices', N'U') IS NULL THROW 50000, N'ไม่มีตาราง OEE.Notices - รัน 02_OEE_Notices.sql ก่อน', 1;

    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OeeNotices_Kind' AND definition LIKE N'%''CT''%')
    BEGIN
        IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OeeNotices_Kind')
            ALTER TABLE OEE.Notices DROP CONSTRAINT CK_OeeNotices_Kind;
        ALTER TABLE OEE.Notices WITH CHECK ADD CONSTRAINT CK_OeeNotices_Kind
            CHECK (Kind IN ('RELEASE', 'BREAKDOWN', 'STOP', 'SYNC', 'SYNCOK', 'CT'));
    END

    SELECT [check] = (SELECT definition FROM sys.check_constraints WHERE name = N'CK_OeeNotices_Kind'),
           [rows] = (SELECT COUNT(*) FROM OEE.Notices),
           [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (rolled back)' END;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
GO
