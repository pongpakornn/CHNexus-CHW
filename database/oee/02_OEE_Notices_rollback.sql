/* ============================================================================
   02_OEE_Notices_rollback.sql : ถอน 02_OEE_Notices.sql (ฐาน CHR-OEE เท่านั้น)
   ลบตาราง OEE.Notices (ประวัติการแจ้งเตือน OEE) + schema OEE ถ้าว่าง
   ผลข้างเคียง : API จะหยุดแจ้ง (ไม่มีตารางจอง) · สร้างใหม่ภายหลัง = เหตุการณ์ที่ยังเปิดอยู่ถูกแจ้งอีกครั้ง
   @Commit = 0 -> dry-run · @Commit = 1 -> ลบจริง (ต้องให้ นนท์ อนุมัติก่อน - เป็นการลบ)
   ============================================================================ */
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-OEE'
BEGIN RAISERROR(N'Run on CHR-OEE only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;

BEGIN TRAN;
    SELECT [rows to drop] = (SELECT ISNULL(SUM(rows), 0) FROM sys.partitions WHERE object_id = OBJECT_ID(N'OEE.Notices') AND index_id IN (0, 1));
    IF OBJECT_ID(N'OEE.Notices', N'U') IS NOT NULL DROP TABLE OEE.Notices;
    IF SCHEMA_ID(N'OEE') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'OEE')) EXEC (N'DROP SCHEMA OEE');
    SELECT [table left] = CASE WHEN OBJECT_ID(N'OEE.Notices', N'U') IS NULL THEN 0 ELSE 1 END,
           [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (rolled back)' END;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
GO
SET NOEXEC OFF;
GO
