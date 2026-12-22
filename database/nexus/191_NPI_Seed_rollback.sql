-- ============================================================================
-- 191_NPI_Seed_rollback.sql : ลบค่าเริ่มต้นที่ script 191 ใส่ (CHR-Nexus only)
--   ลบแม่แบบงาน (CreatedBy = script191) เฉพาะที่ยังไม่ถูกคัดลอกไปเป็นงานของโครงการ + สัญลักษณ์สถานะทั้ง 5 (สีที่ตั้งไว้หาย)
--   รันซ้ำได้ · @Commit = 0 -> dry-run
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'NPI.TaskTemplates', N'U') IS NULL
BEGIN PRINT N'191 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @tpl INT, @sym INT;
BEGIN TRAN;
DELETE t FROM NPI.TaskTemplates t
WHERE t.CreatedBy = N'script191' AND NOT EXISTS (SELECT 1 FROM NPI.Tasks k WHERE k.TemplateID = t.TemplateID);
SET @tpl = @@ROWCOUNT;
DELETE FROM NPI.StatusSymbols;
SET @sym = @@ROWCOUNT;
SELECT @tpl AS templates_deleted, (SELECT COUNT(*) FROM NPI.TaskTemplates) AS templates_left_in_use, @sym AS symbols_deleted;
IF @Commit = 1 BEGIN COMMIT; PRINT N'191 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'191 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
