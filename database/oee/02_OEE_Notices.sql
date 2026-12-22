/* ============================================================================
   02_OEE_Notices.sql : ตาราง OEE.Notices (ฐาน CHR-OEE เท่านั้น) - นนท์ ขอ 2026-12-13
   นนท์ขออะไร : ส่งแจ้งเตือน OEE ให้ User ที่เป็น Admin (แชท + Toast + กระดิ่ง) พร้อมปุ่มกดไปดู
                1) RELEASE  = deploy OEE รุ่นใหม่ -> สรุปสิ่งที่เปลี่ยน 1 ข้อความ / Admin / รุ่น
                2) เครื่องจักร = BREAK DOWN (code 1) / หยุดที่ไม่ได้วางแผน >= 30 นาที / OEE SYNC ค้าง > 5 นาที (+ กลับมาปกติ)
   ตารางนี้ทำอะไร : "จอง" การแจ้งแต่ละเรื่องก่อนส่ง (INSERT แถวเดียวต่อ NoticeKey ที่ไม่ซ้ำ)
                API 2 ตัว (เครื่อง dev + .56) เจอเหตุการณ์เดียวกัน -> ตัวที่ INSERT ได้ก่อนเป็นคนส่ง อีกตัวข้าม = ไม่แจ้งซ้ำ
                NoticeKey = Kind|MachineKey|เวลาเริ่มเหตุการณ์ (yyyyMMddHHmmss) · RELEASE = RELEASE|<version>
   เพิ่มอย่างเดียว (ADD-only): สร้าง schema OEE + ตาราง OEE.Notices ถ้ายังไม่มี · ไม่แตะตาราง mirror ของ FiSMaC (dbo.*)
   วิธีใช้ซ้ำ : รันบนฐาน CHR-OEE (ConnectionStrings:OeeDest) · รันซ้ำได้ (มีแล้ว = ข้าม)
                @Commit = 0 -> dry-run (BEGIN TRAN ... ROLLBACK แสดงจำนวน) · @Commit = 1 -> สร้างจริง
                ถอนคืน : 02_OEE_Notices_rollback.sql (DROP ตาราง - ประวัติการแจ้งหาย, การแจ้งที่ส่งไปแล้วจะถูกส่งซ้ำได้)
   ============================================================================ */
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-OEE'
BEGIN RAISERROR(N'Run on CHR-OEE only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;   -- 0 = dry-run, 1 = create for real

BEGIN TRAN;
    IF SCHEMA_ID(N'OEE') IS NULL EXEC (N'CREATE SCHEMA OEE AUTHORIZATION dbo');

    IF OBJECT_ID(N'OEE.Notices', N'U') IS NULL
        EXEC (N'CREATE TABLE OEE.Notices (
            NoticeKey   VARCHAR(100)   NOT NULL CONSTRAINT PK_OeeNotices PRIMARY KEY,
            Kind        VARCHAR(20)    NOT NULL CONSTRAINT CK_OeeNotices_Kind CHECK (Kind IN (''RELEASE'', ''BREAKDOWN'', ''STOP'', ''SYNC'', ''SYNCOK'')),
            MachineKey  VARCHAR(20)    NULL,
            EventStart  DATETIME2(0)   NULL,
            Title       NVARCHAR(400)  NOT NULL,
            Recipients  INT            NOT NULL CONSTRAINT DF_OeeNotices_Recipients DEFAULT (0),
            CreatedBy   VARCHAR(20)    NOT NULL CONSTRAINT DF_OeeNotices_CreatedBy DEFAULT (''SYSTEM''),
            CreatedDate DATETIME2(0)   NOT NULL CONSTRAINT DF_OeeNotices_CreatedDate DEFAULT (SYSDATETIME())
        )');

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OeeNotices_Kind' AND object_id = OBJECT_ID(N'OEE.Notices'))
        EXEC (N'CREATE INDEX IX_OeeNotices_Kind ON OEE.Notices (Kind, CreatedDate DESC) INCLUDE (EventStart, MachineKey)');

    SELECT [schema OEE] = CASE WHEN SCHEMA_ID(N'OEE') IS NULL THEN 0 ELSE 1 END,
           [table OEE.Notices] = CASE WHEN OBJECT_ID(N'OEE.Notices', N'U') IS NULL THEN 0 ELSE 1 END,
           [rows] = (SELECT ISNULL(SUM(rows), 0) FROM sys.partitions WHERE object_id = OBJECT_ID(N'OEE.Notices') AND index_id IN (0, 1)),
           [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (rolled back)' END;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
GO
SET NOEXEC OFF;
GO
