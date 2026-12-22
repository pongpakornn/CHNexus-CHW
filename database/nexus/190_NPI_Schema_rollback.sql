-- ============================================================================
-- 190_NPI_Schema_rollback.sql : ลบ schema NPI ที่ script 190 สร้าง (CHR-Nexus only)
--   ข้อมูลโครงการ NPI ทั้งหมดหาย (โครงการ / งาน / ประวัติ / ชิ้นงาน / ปัญหา / รายการไฟล์) - BACKUP ก่อนถ้ามีข้อมูลจริง
--   ไฟล์ที่อัปโหลดใน "NPI Files" ไม่ถูกลบ (ลบเองถ้าต้องการ) · รันซ้ำได้ · @Commit = 0 -> dry-run
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR SCHEMA_ID(N'NPI') IS NULL
BEGIN PRINT N'190 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
SELECT t.name AS npi_table, SUM(p.rows) AS rows_lost
FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0,1)
WHERE t.schema_id = SCHEMA_ID(N'NPI') GROUP BY t.name ORDER BY t.name;
BEGIN TRAN;
-- children first (FK order)
DROP TABLE IF EXISTS NPI.Files;
DROP TABLE IF EXISTS NPI.Problems;
DROP TABLE IF EXISTS NPI.AccuracyChecks;
DROP TABLE IF EXISTS NPI.PrepItems;
DROP TABLE IF EXISTS NPI.TaskHistory;
DROP TABLE IF EXISTS NPI.Tasks;
DROP TABLE IF EXISTS NPI.Parts;
DROP TABLE IF EXISTS NPI.TaskTemplates;
DROP TABLE IF EXISTS NPI.ProjectMembers;
DROP TABLE IF EXISTS NPI.Projects;
DROP TABLE IF EXISTS NPI.StatusSymbols;
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'NPI')) EXEC (N'DROP SCHEMA NPI');
SELECT CASE WHEN SCHEMA_ID(N'NPI') IS NULL THEN 'dropped' ELSE 'still there' END AS npi_schema;
IF @Commit = 1 BEGIN COMMIT; PRINT N'190 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'190 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
