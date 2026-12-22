/* ============================================================================
   03_OEE_Notices_CT_rollback.sql : ถอน 'CT' ออกจาก CHECK ของ OEE.Notices (ฐาน CHR-OEE เท่านั้น)
   ลบแถว Kind = 'CT' (ประวัติการแจ้ง CT) ก่อน แล้วคืน CHECK เดิม 5 ชนิด -> การแจ้ง CT ที่ส่งไปแล้วจะไม่ถูกจำ
   ลบข้อมูล = ต้องขออนุมัตินนท์ก่อนรัน @Commit = 1 · @Commit = 0 -> dry-run แสดงจำนวนที่จะลบ
   ============================================================================ */
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-OEE'
BEGIN RAISERROR(N'Run on CHR-OEE only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;

BEGIN TRAN;
    DECLARE @n INT = (SELECT COUNT(*) FROM OEE.Notices WHERE Kind = 'CT');
    DELETE OEE.Notices WHERE Kind = 'CT';
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OeeNotices_Kind')
        ALTER TABLE OEE.Notices DROP CONSTRAINT CK_OeeNotices_Kind;
    ALTER TABLE OEE.Notices WITH CHECK ADD CONSTRAINT CK_OeeNotices_Kind
        CHECK (Kind IN ('RELEASE', 'BREAKDOWN', 'STOP', 'SYNC', 'SYNCOK'));
    SELECT [deleted CT rows] = @n, [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (rolled back)' END;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
GO
